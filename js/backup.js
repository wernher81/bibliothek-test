'use strict';
// Backup-Datei, Prüfung beim Zurückspielen und interne Sicherungen (ohne Bilder).
const BACKUP_FORMAT=2; // 2: weitere Fotos je Exemplar
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async v=>hex(await crypto.subtle.digest('SHA-256',typeof v==='string'?new TextEncoder().encode(v):v));
function toB64(buf){const a=new Uint8Array(buf);let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(s)}
function fromB64(s){const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer}
const snapshotData=()=>Object.fromEntries(TABLES.map(t=>[t,[...D[t].values()]]));
const usedImages=data=>new Set([...data.exemplare,...data.orte].filter(r=>!r.geloescht).flatMap(r=>[r.bildId,...(r.fotos||[]).map(f=>f.bildId)]).filter(Boolean));
const countData=data=>({buecher:data.exemplare.filter(r=>!r.geloescht).length,orte:data.orte.filter(r=>!r.geloescht).length,lesungen:data.lesungen.filter(r=>!r.geloescht).length});
async function createBackup(mitBildern){
  const data=snapshotData(),text=JSON.stringify(data),n=META.offen||0,parts=[];
  let anzahl=0;const pruef=[];
  if(mitBildern)for(const id of usedImages(data)){
    const b=await loadImage(id);if(!b?.daten)continue;
    const h=await sha(b.daten);pruef.push(id+':'+h);
    parts.push((anzahl++?',':'')+JSON.stringify({id,typ:b.typ,quelle:b.quelle||'',geaendert:b.geaendert,sha256:h,daten:toB64(b.daten)}));
  }
  const kopf={app:'bibliothek',format:BACKUP_FORMAT,version:APP_VERSION,erstellt:new Date().toISOString(),mitBildern,bilderAnzahl:anzahl,...countData(data)};
  kopf.pruefsumme=await sha(JSON.stringify(kopf)+text+pruef.join('\n'));
  const blob=new Blob(['{"kopf":'+JSON.stringify(kopf)+',"daten":'+JSON.stringify(text)+',"bilder":[',...parts,']}'],{type:'application/json'});
  const z=new Date(),p=v=>String(v).padStart(2,'0');
  return {blob,kopf,stand:n,name:`Bibliothek_Backup_${z.getFullYear()}-${p(z.getMonth()+1)}-${p(z.getDate())}_${p(z.getHours())}${p(z.getMinutes())}${mitBildern?'':'_ohne-Bilder'}.json`};
}
async function readBackup(file){
  let j;try{j=JSON.parse(await file.text())}catch{throw Error('Die Datei ist kein lesbares Backup.')}
  if(j?.kopf?.app!=='bibliothek'||typeof j.daten!=='string'||!Array.isArray(j.bilder))throw Error('Die Datei ist kein Backup dieser App.');
  if(j.kopf.format>BACKUP_FORMAT)throw Error('Das Backup stammt aus einer neueren App-Version. Aktualisiere zuerst die App.');
  const {pruefsumme,...kopf}=j.kopf,pruef=[],bilder=[];
  for(const b of j.bilder){const daten=fromB64(b.daten),h=await sha(daten);if(h!==b.sha256)throw Error('Ein Bild im Backup ist beschädigt. Es wurde nichts geändert.');pruef.push(b.id+':'+h);bilder.push({id:b.id,typ:b.typ,quelle:b.quelle,geaendert:b.geaendert,daten})}
  if(await sha(JSON.stringify(kopf)+j.daten+pruef.join('\n'))!==pruefsumme)throw Error('Die Prüfsumme stimmt nicht, das Backup ist beschädigt. Es wurde nichts geändert.');
  const data=JSON.parse(j.daten);checkData(data);
  return {kopf:j.kopf,data,bilder};
}
function checkData(data){
  for(const t of TABLES)if(!Array.isArray(data?.[t])||data[t].some(r=>!r||typeof r.id!=='string'))throw Error('Das Backup ist unvollständig. Es wurde nichts geändert.');
  const ok=Object.fromEntries(TABLES.map(t=>[t,new Set(data[t].filter(r=>!r.geloescht).map(r=>r.id))]));
  const refs=[['exemplare','titelId','titel'],['exemplare','ortId','orte'],['exemplare','eigentuemerId','personen'],['orte','elternId','orte'],['lesungen','titelId','titel'],['lesungen','personId','personen']];
  for(const [t,f,z] of refs)for(const r of data[t])if(!r.geloescht&&r[f]&&!ok[z].has(r[f]))throw Error('Das Backup enthält ungültige Verknüpfungen. Es wurde nichts geändert.');
}
async function replaceAll(data,bilder){
  const tx=dbh.transaction([...TABLES,'bilder','meta'],'readwrite');
  for(const t of TABLES){const s=tx.objectStore(t);s.clear();for(const r of data[t])s.put(r)}
  for(const b of bilder)tx.objectStore('bilder').put(b);
  tx.objectStore('meta').put({id:'offen',wert:1});
  await finish(tx);dropUrls();await loadAll();channel?.postMessage('neu');
}
// Acht bleiben. Muss eine weichen, trifft es zuerst überzählige Update-Sicherungen, damit viele Updates an einem Tag nicht die täglichen verdrängen.
function trimInternal(list){
  const keep=[...list],weg=[];
  while(keep.length>8){const up=keep.filter(s=>s.anlass==='Vor Update'),x=up.length>3?up[up.length-1]:keep[keep.length-1];keep.splice(keep.indexOf(x),1);weg.push(x)}
  return {keep,weg};
}
async function internalBackup(anlass){
  const data=snapshotData();if(!TABLES.some(t=>data[t].length))return;
  let tx=dbh.transaction('sicherungen','readwrite');tx.objectStore('sicherungen').put({id:uid(),erstellt:new Date().toISOString(),anlass,...countData(data),daten:JSON.stringify(data)});await finish(tx);
  const {keep,weg}=trimInternal(await internalList());
  tx=dbh.transaction('sicherungen','readwrite');for(const s of weg)tx.objectStore('sicherungen').delete(s.id);await finish(tx);
  // Bilder erst entfernen, wenn weder Bestand noch eine interne Sicherung sie braucht.
  const need=usedImages(data);for(const s of keep)for(const id of usedImages(JSON.parse(s.daten)))need.add(id);
  tx=dbh.transaction('bilder','readwrite');const st=tx.objectStore('bilder'),grenze=new Date(Date.now()-864e5).toISOString();
  st.openCursor().onsuccess=e=>{const c=e.target.result;if(!c)return;if(!need.has(c.key)&&(c.value.geaendert||'')<grenze)c.delete();c.continue()};
  await finish(tx);
}
const internalList=async()=>(await wait(dbh.transaction('sicherungen').objectStore('sicherungen').getAll())).sort((a,b)=>b.erstellt.localeCompare(a.erstellt));
async function shareFile(blob,name){
  const f=new File([blob],name,{type:blob.type});
  if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return true;
}

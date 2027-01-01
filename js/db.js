'use strict';
// Datenhaltung: jeder Datensatz einzeln in IndexedDB, Texte zusätzlich im Speicher (D). Bilder nur bei Bedarf.
const DB_NAME='bibliothek-test',TABLES=['titel','exemplare','orte','personen','lesungen','ausleihen'];
const D=Object.fromEntries(TABLES.map(t=>[t,new Map()])),META={};
let dbh=null;const channel='BroadcastChannel' in window?new BroadcastChannel(DB_NAME):null;
const uid=()=>crypto.randomUUID?crypto.randomUUID():[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
const live=t=>[...D[t].values()].filter(r=>!r.geloescht);
const get=(t,id)=>{const r=id&&D[t].get(id);return r&&!r.geloescht?r:null};
const wait=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const finish=t=>new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onabort=()=>no(t.error||Error('Speichern abgebrochen'));t.onerror=()=>{}});
async function openDb(){
  const q=indexedDB.open(DB_NAME,1);
  q.onupgradeneeded=()=>{for(const t of [...TABLES,'bilder','meta','sicherungen'])q.result.createObjectStore(t,{keyPath:'id'})};
  dbh=await wait(q);dbh.onversionchange=()=>dbh.close();
  await loadAll();
  if(!META.geraet)await setMeta('geraet',uid());
}
async function loadAll(){
  const tx=dbh.transaction([...TABLES,'meta']),all=await Promise.all([...TABLES,'meta'].map(t=>wait(tx.objectStore(t).getAll())));
  TABLES.forEach((t,i)=>{D[t]=new Map(all[i].map(r=>[r.id,r]))});
  for(const k in META)delete META[k];for(const m of all.at(-1))META[m.id]=m.wert;
}
async function setMeta(id,wert){const tx=dbh.transaction('meta','readwrite');tx.objectStore('meta').put({id,wert});await finish(tx);META[id]=wert}
// ops: [[Tabelle, Datensatz], …]; alles oder nichts.
async function save(ops){
  const now=new Date().toISOString(),rows=ops.map(([t,r])=>[t,{...r,id:r.id||uid(),geaendert:now,geraet:META.geraet}]);
  const tx=dbh.transaction([...new Set(rows.map(r=>r[0])),'meta'],'readwrite');
  for(const [t,r] of rows)tx.objectStore(t).put(r);
  const n=(META.offen||0)+rows.length;tx.objectStore('meta').put({id:'offen',wert:n});
  await finish(tx);META.offen=n;
  for(const [t,r] of rows)if(t!=='bilder')D[t].set(r.id,r);
  channel?.postMessage('neu');
  return rows.map(r=>r[1]);
}
const gone=r=>({id:r.id,geloescht:true}); // Löschvermerk für den späteren Abgleich zwischen Geräten
const loadImage=id=>wait(dbh.transaction('bilder').objectStore('bilder').get(id));
const urls=new Map();
async function imageUrl(id){
  if(urls.has(id))return urls.get(id);
  const b=await loadImage(id);if(!b?.daten)return '';
  const u=URL.createObjectURL(new Blob([b.daten],{type:b.typ}));urls.set(id,u);return u;
}
function dropUrls(){for(const u of urls.values())URL.revokeObjectURL(u);urls.clear()}

// Auswertungen über den Bestand
const copiesOf=id=>live('exemplare').filter(e=>e.titelId===id);
const readsOf=id=>live('lesungen').filter(l=>l.titelId===id).sort((a,b)=>String(b.datum).localeCompare(String(a.datum)));
const byOrder=(a,b)=>(a.reihenfolge??0)-(b.reihenfolge??0)||a.name.localeCompare(b.name,'de',{numeric:true});
const childrenOf=id=>live('orte').filter(o=>(o.elternId||'')===(id||'')).sort(byOrder);
function pathOf(id){const p=[],seen=new Set();for(let o=get('orte',id);o&&!seen.has(o.id);o=get('orte',o.elternId)){seen.add(o.id);p.unshift(o.name)}return p.join(' › ')}
// Auswahlfelder schneiden hinten ab, daher das Fach zuerst
const pathBack=id=>pathOf(id).split(' › ').reverse().join(' · ');
// Für Listen: ohne Raum, außer das Regal gibt es unter demselben Namen auch in einem anderen Raum
function pathShort(id){
  const ids=[],seen=new Set();for(let o=get('orte',id);o&&!seen.has(o.id);o=get('orte',o.elternId)){seen.add(o.id);ids.unshift(o)}
  if(ids.length<2||live('orte').some(o=>o.art===ids[1].art&&o.id!==ids[1].id&&fold(o.name)===fold(ids[1].name)))return pathOf(id);
  return ids.slice(1).map(o=>o.name).join(' › ');
}
function withChildren(id,set=new Set()){if(set.has(id))return set;set.add(id);for(const c of childrenOf(id))withChildren(c.id,set);return set}
function placeList(parent='',depth=0){return childrenOf(parent).flatMap(o=>[{o,depth},...placeList(o.id,depth+1)])}
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLowerCase();

'use strict';
// Fotos von Räumen, Schränken und Fächern. Namen und Datum liegen als Ebene darüber und werden erst beim Teilen eingezeichnet.
// Datensatz am Ort: fotos:[{bildId,datum:'JJJJ-MM-TT',marken:{ortId:[x,y]},schnitt:{viertel,ecken}}].
// Gespeichert ist immer das Original. Der Zuschnitt wird beim Anzeigen gerechnet, marken beziehen sich auf das Original (Anteile von Breite und Höhe).
const OHNE={viertel:0,ecken:null},schnittVon=f=>f.schnitt||OHNE,klemm=v=>Math.min(.98,Math.max(.02,v)),runde=v=>Math.round(v*1e4)/1e4;
const markeZeig=(f,p)=>punktNeu(p,schnittVon(f)).map(klemm),markeOrig=(f,p)=>punktAlt(p,schnittVon(f)).map(runde);
async function fotoCanvas(f,max){
  const b=await loadImage(f.bildId);if(!b?.daten)return null;const s=f.schnitt;let c=await fileToCanvas(new Blob([b.daten],{type:b.typ}),s?.ecken?Math.min(2600,Math.round(max*1.5)):max);
  if(s?.viertel)c=drehen(c,s.viertel*90);return s?.ecken?straighten(c,s.ecken,max):c;
}
// Zugeschnittene Bilder nur im Arbeitsspeicher, eines nach dem anderen
const schnittUrls=new Map();let schnittReihe=Promise.resolve();
function fotoUrlOrt(f,max=1600){
  return f.schnitt?merkUrl(f.bildId+JSON.stringify(f.schnitt)+max,()=>fotoCanvas(f,max)):imageUrl(f.bildId);
}
function merkUrl(k,mach){
  if(!schnittUrls.has(k)){
    const p=schnittReihe.then(async()=>{const c=await mach();if(!c)return '';const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.86));return b?URL.createObjectURL(b):''});
    schnittReihe=p.catch(()=>{});p.catch(()=>schnittUrls.delete(k));schnittUrls.set(k,p);
    if(schnittUrls.size>40){const [a,x]=schnittUrls.entries().next().value;schnittUrls.delete(a);x.then(u=>u&&setTimeout(()=>URL.revokeObjectURL(u),5000)).catch(()=>{})}
  }
  return schnittUrls.get(k);
}
const heute=()=>new Date().toLocaleDateString('sv-SE');
// Aufnahmedatum aus den EXIF-Angaben eines JPEG, sonst ''
function exifDatum(buf){
  try{
    const v=new DataView(buf);if(v.getUint16(0)!==0xffd8)return '';
    for(let p=2;p+4<v.byteLength;){
      const m=v.getUint16(p),n=v.getUint16(p+2);if(m>>8!==0xff||m===0xffda)return '';
      if(m===0xffe1&&v.getUint32(p+4)===0x45786966){
        const t=p+10,le=v.getUint16(t)===0x4949,ifd=o=>{const r={},k=v.getUint16(t+o,le);for(let i=0;i<k;i++){const a=t+o+2+i*12;r[v.getUint16(a,le)]=v.getUint32(a+8,le)}return r};
        const text=o=>{let s='';for(let i=0;i<10;i++)s+=String.fromCharCode(v.getUint8(t+o+i));return /^(19|20)\d\d:\d\d:\d\d$/.test(s)?s.replace(/:/g,'-'):''};
        const a=ifd(v.getUint32(t+4,le)),b=a[0x8769]?ifd(a[0x8769]):{};
        return b[0x9003]&&text(b[0x9003])||b[0x9004]&&text(b[0x9004])||a[0x132]&&text(a[0x132])||'';
      }
      p+=2+n;
    }
  }catch{}
  return '';
}
const ortFotos=o=>[...(o?.fotos||[])].sort((a,b)=>String(b.datum).localeCompare(String(a.datum)));
// Gesamtfoto eines Fachs (gesamt:true): Es ist dann das Bild des Fachs. Einzelfotos dienen nur noch zum Lesen der Buchrücken.
const gesamtFoto=o=>o?.art==='fach'?ortFotos({fotos:[...(o.fotos||[])].reverse()}).find(f=>f.gesamt)||null:null;
const einzelFotos=o=>o?.art==='fach'?ortFotos(o).filter(f=>!f.gesamt):ortFotos(o);
const hauptFoto=o=>gesamtFoto(o)||ortFotos(o)[0];
// Alles, was unter einem Ort liegt und auf seinem Foto stehen kann
const ortDrunter=id=>[...withChildren(id)].filter(x=>x!==id&&get('orte',x));
const markenText=(id,von)=>{const p=[];for(let o=get('orte',id),i=0;o&&o.id!==von&&i<5;o=get('orte',o.elternId),i++)p.unshift(o.name);return p.join(' › ')};
// Startlage: Fächer untereinander, Schränke nebeneinander
function markenStart(o){const k=childrenOf(o.id);return Object.fromEntries(k.map((c,i)=>{const a=Math.round((i+.5)/k.length*1000)/1000;return [c.id,c.art==='fach'?[.5,a]:[a,.08]]}))}
const ortFotoSave=(id,fn)=>{const o=get('orte',id);if(!o)throw Error('Der Ort ist nicht mehr vorhanden.');return save([['orte',{...o,fotos:fn([...(o.fotos||[])])}]])};
// Namen so setzen, dass keiner über den Bildrand ragt. Maßgeblich ist der breiteste, damit eine gemeinsame Linie gerade bleibt.
function markenSetzen(bild,lage){
  const l=[...bild.querySelectorAll('.marke')],W=bild.clientWidth,H=bild.clientHeight,b=Math.min(W/2,Math.max(0,...l.map(m=>m.offsetWidth))/2+4),h2=Math.min(H/2,Math.max(0,...l.map(m=>m.offsetHeight))/2+4);
  for(const m of l){const p=lage(m.dataset.ort);if(!p)continue;m.style.left=W&&b?Math.min(W-b,Math.max(b,p[0]*W))+'px':p[0]*100+'%';m.style.top=H&&h2?Math.min(H-h2,Math.max(h2,p[1]*H))+'px':p[1]*100+'%'}
}
async function addOrtFotos(id,files){
  const neu=[];let schnitt=null,ganz;
  // Ein einzelnes Foto gleich zuschneiden, mehrere erst einmal ganz übernehmen
  if(files.length===1){const c=await working('Foto wird geladen …',()=>fileToCanvas(files[0],2600));schnitt=c&&await cropDialog(c,2600,true);if(!schnitt)return;
    if(get('orte',id)?.art==='fach'){const a=await ask('Was zeigt das Foto?','Ein Foto vom ganzen Fach wird als Bild des Fachs gezeigt. Ausschnitte helfen beim Erkennen der Bücher.',[['Ganzes Fach','ganz','main'],['Nur einen Ausschnitt','teil'],['Abbrechen',null]]);if(!a)return;ganz=a==='ganz'}}
  const ok=await working('Foto wird geladen …',async()=>{
    for(const [i,f] of files.entries()){
      if(files.length>1)busy('Foto '+(i+1)+' von '+files.length+' wird geladen …');
      const tag=exifDatum(await f.slice(0,262144).arrayBuffer()),bild=await canvasToImage(await fileToCanvas(f,2600),'Foto vom Ort',2600);
      neu.push({bild,tag});
    }
    const o=get('orte',id);if(!o)throw Error('Der Ort ist nicht mehr vorhanden.');
    // Steht der Schrank schon auf einem älteren Foto, bleibt die Anordnung der Namen erhalten.
    const alt=ortFotos(o)[0],s=schnitt&&(schnitt.viertel||schnitt.ecken)?{schnitt}:{},zeig=alt?Object.fromEntries(Object.entries(alt.marken||{}).map(([k,p])=>[k,markeZeig(alt,p)])):markenStart(o),marken=Object.fromEntries(Object.entries(zeig).map(([k,p])=>[k,markeOrig(s,p)]));
    await save([...neu.map(n=>['bilder',n.bild]),['orte',{...o,fotos:[...(o.fotos||[]),...neu.map(n=>({bildId:n.bild.id,datum:n.tag||heute(),marken:{...marken},...s,...(ganz===undefined?{}:{gesamt:ganz,gp:2})}))]}]]);return true;
  });
  if(!ok)return;render(true);
  const ohne=neu.filter(n=>!n.tag).length;toast(ohne?'Gespeichert. '+(neu.length===1?'Das Foto enthält':ohne+' Fotos enthalten')+' kein Aufnahmedatum, eingetragen ist heute.':plural(neu.length,'Foto','Fotos')+' gespeichert.');
}
// Foto mit eingeblendetem Ort, Datum und Namen. Im Anordnen-Modus lassen sich die Namen verschieben.
function ortFoto(o,f){
  const bild=h('div',{class:'ortbild'}),rahmen=h('div',{class:'ortrahmen'},bild),leiste=h('div',{class:'ortleiste'},h('strong',{},pathOf(o.id)),h('span',{},fmt(f.datum)));const linien=[h('i',{class:'hilfslinie senk',hidden:true}),h('i',{class:'hilfslinie waag',hidden:true})];let edit=false,marken=Object.fromEntries(Object.entries(f.marken||{}).map(([k,p])=>[k,markeZeig(f,p)]));const bewegt=new Set();let zuletzt='';
  const sichtbar=()=>Object.keys(marken).filter(id=>get('orte',id)&&withChildren(o.id).has(id));
  // Nahe an der Mitte eines anderen Namens einrasten und die gemeinsame Linie zeigen
  const rasten=(id,p,r)=>p.map((v,k)=>{const groesse=k?r.height:r.width,ziel=sichtbar().filter(x=>x!==id).map(x=>marken[x][k]).sort((a,b)=>Math.abs(a-v)-Math.abs(b-v))[0],an=ziel!==undefined&&Math.abs(ziel-v)*groesse<9;linien[k].hidden=!an;if(an)linien[k].style[k?'top':'left']=ziel*100+'%';return an?ziel:v});
  const setze=()=>markenSetzen(bild,id=>marken[id]),male=()=>{bild.querySelectorAll('.marke').forEach(x=>x.remove());
    for(const id of sichtbar()){const [x,y]=marken[id],m=h('button',{type:'button',class:'marke'+(edit&&id===zuletzt?' zuletzt':''),'data-ort':id,style:`left:${x*100}%;top:${y*100}%`,'aria-label':markenText(id,o.id)+(edit?' verschieben':' öffnen'),onclick:()=>{if(!edit)go('#/ort/'+id)}},markenText(id,o.id));
      m.onpointerdown=e=>{if(!edit)return;e.preventDefault();m.setPointerCapture(e.pointerId);zuletzt=id;bild.querySelectorAll('.marke').forEach(z=>z.classList.toggle('zuletzt',z===m));const r=bild.getBoundingClientRect(),q=m.getBoundingClientRect(),gr=v=>Math.round(Math.min(.98,Math.max(.02,v))*1000)/1000,dx=e.clientX-(q.left+q.width/2),dy=e.clientY-(q.top+q.height/2);
        m.onpointermove=w=>{bewegt.add(id);marken[id]=rasten(id,[gr((w.clientX-dx-r.left)/r.width),gr((w.clientY-dy-r.top)/r.height)],r);setze()};
        m.onpointerup=m.onpointercancel=()=>{m.onpointermove=null;for(const l of linien)l.hidden=true}};
      bild.append(m)}setze()};
  fotoUrlOrt(f).then(u=>{bild.prepend(u?h('img',{onclick:()=>{if(!edit)vollansicht(o,f)},src:u,alt:'Foto von '+pathOf(o.id)+' vom '+fmt(f.datum)}):h('p',{class:'muted',style:'padding:16px;margin:0'},'Das Foto ist nicht vorhanden. Es steckt nur in Backups mit Bildern.'))}).catch(()=>{});
  bild.append(...linien);male();new ResizeObserver(()=>setze()).observe(bild);
  // Alle auf die Linie des zuletzt bewegten Namens: Fächer untereinander, Schränke nebeneinander
  const ausrichten=()=>{
    const z=sichtbar().includes(zuletzt)?get('orte',zuletzt):null,l=sichtbar().filter(i=>!z||get('orte',i).elternId===z.elternId);if(l.length<2)return;
    const k=l.every(i=>get('orte',i).art==='regal')?1:0,m=z?marken[z.id][k]:l.map(i=>marken[i][k]).sort((a,b)=>a-b)[l.length>>1];for(const i of l){bewegt.add(i);marken[i]=marken[i].map((v,j)=>j===k?m:v)}male()};
  const wahl=h('div',{class:'chips'}),hilfe=h('div',{hidden:true},h('p',{class:'muted small',style:'margin:10px 0 0'},'Ziehe die Namen an ihren Platz, sie rasten an einer gemeinsamen Linie ein. „Alle auf eine Linie“ richtet sich nach dem zuletzt bewegten Namen (umrandet). Tippe unten an, welche zu sehen sind.'),wahl,h('button',{type:'button',onclick:ausrichten},'Alle auf eine Linie'));
  const zeigWahl=()=>wahl.replaceChildren(...ortDrunter(o.id).map(id=>h('button',{type:'button','aria-pressed':String(!!marken[id]),onclick:()=>{if(marken[id])delete marken[id];else{marken[id]=[.5,.5];bewegt.add(id)}male();zeigWahl()}},markenText(id,o.id))));
  const ordnen=h('button',{type:'button',onclick:async()=>{
    if(edit){const neu=Object.fromEntries(Object.entries(marken).map(([k,p])=>[k,bewegt.has(k)||!f.marken?.[k]?markeOrig(f,p):f.marken[k]]));await ortFotoSave(o.id,l=>l.map(x=>x.bildId===f.bildId?{...x,marken:neu}:x));f.marken=neu;toast('Anordnung gespeichert.')}
    edit=!edit;rahmen.classList.toggle('ordnen',edit);hilfe.hidden=!edit;ordnen.textContent=edit?'Anordnung speichern':'Namen anordnen';male();zeigWahl()}},'Namen anordnen');
  const zoom=h('button',{type:'button',onclick:()=>vollansicht(o,f)},'Vergrößern');
  return h('section',{class:'ortfoto'},leiste,rahmen,hilfe,h('div',{class:'two'},zoom,ortDrunter(o.id).length?ordnen:h('button',{type:'button',onclick:()=>teileFotos([[o,f]])},'Teilen')),
    h('details',{style:'margin:4px 0 0'},h('summary',{},'Weitere Aktionen'),ortDrunter(o.id).length>0&&h('button',{type:'button',onclick:()=>teileFotos([[o,f]])},'Foto teilen'),h('button',{type:'button',onclick:()=>ortFotoSchnitt(o,f)},'Zuschneiden oder drehen'),o.art==='fach'&&h('button',{type:'button',onclick:()=>gesamtSetzen(o,f,!f.gesamt)},f.gesamt?'Nur als Einzelfoto verwenden':'Als Gesamtfoto verwenden'),f.schnitt&&h('button',{type:'button',onclick:()=>schnittSetzen(o,f,OHNE)},'Zuschnitt aufheben'),h('button',{type:'button',onclick:()=>fotoDatum(o,f)},'Datum ändern'),
      h('button',{type:'button',class:'danger',onclick:async()=>{if(!await ask('Foto löschen?','Das Foto von „'+o.name+'“ vom '+fmt(f.datum)+' wird entfernt. Die Bücher bleiben.',[['Löschen',true,'danger'],['Abbrechen',null]]))return;await working('Wird gelöscht …',async()=>{await internalBackup('Vor Löschen');await ortFotoSave(o.id,l=>l.filter(x=>x.bildId!==f.bildId))});render(true)}},'Foto löschen')));
}
async function gesamtSetzen(o,f,an){
  await ortFotoSave(o.id,l=>l.map(x=>x.bildId===f.bildId?{...x,gesamt:an,gp:2}:x.datum===f.datum?{...x,gesamt:an?false:x.gesamt,gp:2}:x));render(true);toast(an?'Dieses Foto zeigt jetzt das ganze Fach.':'Das Foto gilt jetzt als Einzelfoto.');
}
async function ortFotoSchnitt(o,f){
  const c=await working('Foto wird geladen …',()=>fotoCanvas({bildId:f.bildId},2600));if(!c){if(c===null)toast('Das Foto ist nicht vorhanden.');return}
  const s=await cropDialog(c,2600,true,f.schnitt);if(s)await schnittSetzen(o,f,s);
}
async function schnittSetzen(o,f,s){
  await ortFotoSave(o.id,l=>l.map(x=>{if(x.bildId!==f.bildId)return x;const y={...x};delete y.schnitt;if(s.viertel||s.ecken)y.schnitt=s;return y}));render(true);toast(s.ecken?'Zuschnitt gespeichert. Das Original bleibt erhalten.':'Das ganze Foto wird wieder gezeigt.');
}
// Fotos, die kein Ort mehr verwendet: gelöschte und mit 0.4.1 noch fest zugeschnittene. Sie bleiben mindestens einen Tag gespeichert.
async function ortFotosFrei(){
  const weg=usedImages(snapshotData()),out=[];
  await new Promise((ok,no)=>{const q=dbh.transaction('bilder').objectStore('bilder').openCursor();q.onerror=()=>no(q.error);q.onsuccess=()=>{const c=q.result;if(!c)return ok();if(c.value.quelle==='Foto vom Ort'&&c.value.daten&&!weg.has(c.key))out.push({bildId:c.key,zeit:c.value.geaendert||''});c.continue()}});
  return out.sort((a,b)=>b.zeit.localeCompare(a.zeit));
}
async function fotosZurueck(o){
  const l=await working('Frühere Fotos werden gesucht …',ortFotosFrei);if(!l)return;if(!l.length){toast('Es sind keine früheren Fotos mehr gespeichert.');return}
  const d=dialog('Frühere Fotos',[h('p',{class:'muted small'},'Tippe das Foto an, das wieder zu „'+o.name+'“ gehören soll. Ein falsch zugeschnittenes Foto kannst du danach löschen.'),h('div',{class:'frueher'},l.slice(0,30).map(x=>{const b=h('button',{type:'button','aria-label':'Foto vom '+stamp(x.zeit)+' zurückholen',onclick:async()=>{
    const jetzt=get('orte',o.id);await ortFotoSave(o.id,f=>[...f,{bildId:x.bildId,datum:x.zeit?new Date(x.zeit).toLocaleDateString('sv-SE'):heute(),marken:markenStart(jetzt)}]);d.close();render(true);toast('Foto zurückgeholt.')}},h('span',{class:'small'},stamp(x.zeit)));
    imageUrl(x.bildId).then(u=>u&&b.prepend(h('img',{src:u,alt:''})));return b}))],[['Schließen',()=>{}]]);
}
function fotoDatum(o,f){
  const i=h('input',{type:'date',value:f.datum,max:heute()});
  dialog('Datum des Fotos',[field('Aufgenommen am',i)],[['Speichern',async()=>{if(!i.value){toast('Wähle ein Datum.');return false}await ortFotoSave(o.id,l=>l.map(x=>x.bildId===f.bildId?{...x,datum:i.value}:x));render(true)},'main'],['Abbrechen',()=>{}]]);
}
// Foto in voller Bildschirmhöhe, seitlich wischen. Fotos desselben Tages hängen aneinander, etwa linke und rechte Hälfte eines Fachs.
function vollansicht(o,f){
  // Fach mit mehreren Fotos: das zusammengesetzte Bild
  const alle=f.gesamt?[f]:(get('orte',o.id)?.fotos||[]).filter(x=>x.datum===f.datum&&!x.gesamt),ganz=o.art==='fach'&&alle.length>1&&!nahtFehlt(alle),l=ganz?[alle[0]]:alle,roll=h('div',{class:'vollroll',tabindex:0}),d=h('dialog',{class:'voll','aria-label':'Foto von '+o.name},
    h('div',{class:'vollkopf'},h('div',{},h('strong',{},pathOf(o.id)),h('span',{},fmt(f.datum))),h('button',{type:'button',onclick:()=>d.close()},'Schließen')),roll);
  const teile=l.map(x=>{const t=h('div',{class:'vollteil'});return {x,t}});roll.append(...teile.map(x=>x.t));let bereit=false;
  const mass=()=>{const hh=roll.clientHeight;for(const {t} of teile){const i=t.querySelector('img');if(i)i.style.height=hh+'px'}for(const {x,t} of teile)if(t.clientWidth)markenSetzen(t,id=>x.marken?.[id]&&markeZeig(x,x.marken[id]))},ro=new ResizeObserver(mass);
  d.onclose=()=>{ro.disconnect();d.remove()};document.body.append(d);d.showModal();ro.observe(roll);
  Promise.all(teile.map(async({x,t})=>{const u=await (ganz?gesamtUrl(alle):fotoUrlOrt(x,2400));if(!u){t.append(h('p',{},'Das Foto ist nicht vorhanden.'));return}
    const i=h('img',{src:u,alt:'Foto von '+pathOf(o.id)+' vom '+fmt(x.datum),draggable:'false'});t.append(i);await i.decode().catch(()=>{});
    for(const [id,p] of Object.entries(x.marken||{})){const [a,b]=markeZeig(x,p);if(get('orte',id)&&withChildren(o.id).has(id))t.append(h('button',{type:'button',class:'marke','data-ort':id,style:`left:${a*100}%;top:${b*100}%`,'aria-label':markenText(id,o.id)+' öffnen',onclick:()=>{d.close();go('#/ort/'+id)}},markenText(id,o.id)))}}))
    .then(()=>{mass();if(!bereit){bereit=true;roll.scrollLeft=teile.find(z=>z.x.bildId===f.bildId)?.t.offsetLeft||0}}).catch(()=>toast('Das Foto konnte nicht geladen werden.'));
}
// Zum Teilen: Kopfzeile über dem Foto, damit kein Buch verdeckt wird
async function fotoMitNamen(o,f,bild,guete=.85){
  const q=await (bild?bild():fotoCanvas(f,2600));if(!q)return null;
  const g=Math.round(Math.max(q.width,q.height)/46),k=Math.round(g*2.2),c=document.createElement('canvas');c.width=q.width;c.height=q.height+k;
  const x=c.getContext('2d'),schrift=(n,w=600)=>{x.font=w+' '+n+'px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'};x.fillStyle='#202039';x.fillRect(0,0,c.width,k);x.drawImage(q,0,k);x.textBaseline='middle';
  schrift(g,400);const tag=fmt(f.datum),tw=x.measureText(tag).width;x.fillStyle='#ffb547';x.textAlign='right';x.fillText(tag,c.width-g*.8,k/2);
  const name=pathOf(o.id),platz=c.width-tw-g*2.6;schrift(g);const nw=x.measureText(name).width;if(nw>platz)schrift(Math.floor(g*platz/nw));x.fillStyle='#fff';x.textAlign='left';x.fillText(name,g*.8,k/2);
  schrift(g);x.textAlign='center';
  for(const [id,p] of Object.entries(f.marken||{})){const [mx,my]=markeZeig(f,p);if(!get('orte',id)||!withChildren(o.id).has(id))continue;const t=markenText(id,o.id),w=x.measureText(t).width+g*1.2,hh=g*1.8,px=Math.min(c.width-w/2,Math.max(w/2,mx*q.width)),py=k+Math.min(q.height-hh/2,Math.max(hh/2,my*q.height));x.fillStyle='rgba(32,32,57,.85)';x.fillRect(px-w/2,py-hh/2,w,hh);x.fillStyle='#fff';x.fillText(t,px,py)}
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',guete));if(!blob)throw Error('Das Bild konnte nicht verarbeitet werden.');
  return new File([blob],(name+' '+f.datum).replace(/[^\p{L}\p{N}]+/gu,'_')+'.jpg',{type:'image/jpeg'});
}
async function teileFotos(liste){
  const files=await working('Fotos werden vorbereitet …',async()=>{const l=[];for(const [i,[o,f,bild]] of liste.entries()){if(liste.length>1)busy('Foto '+(i+1)+' von '+liste.length+' wird vorbereitet …');const x=await fotoMitNamen(o,f,bild);if(x)l.push(x)}return l});
  if(!files)return;if(!files.length){toast('Die Fotos sind auf diesem Gerät nicht vorhanden.');return}
  // Gleiche Namen, etwa zwei Fotos vom selben Tag, unterscheidbar machen
  const zahl={};for(const [i,f] of files.entries()){const n=zahl[f.name]=(zahl[f.name]||0)+1;if(n>1)files[i]=new File([f],f.name.replace(/\.jpg$/,'_'+n+'.jpg'),{type:f.type})}
  const mb=files.reduce((s,f)=>s+f.size,0)/1048576;
  // Das iPhone öffnet das Teilen-Menü nur direkt nach einem Tipp, daher der eigene Dialog.
  dialog(files.length===1?'Foto ist bereit':'Fotos sind bereit',[h('p',{},plural(files.length,'Foto','Fotos')+' mit eingeblendetem Ort und Datum, '+mb.toFixed(1).replace('.',',')+' MB.'),files.length>20&&h('p',{class:'hinweis'},'Das sind viele Fotos auf einmal. Teile sie eher Schrank für Schrank.')],[['Sichern oder teilen',async()=>{
    if(navigator.canShare?.({files})){try{await navigator.share({files});return true}catch(e){if(e.name==='AbortError')return false}}
    for(const f of files){const a=h('a',{href:URL.createObjectURL(f),download:f.name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);await new Promise(r=>setTimeout(r,250))}return true},'main'],['Schließen',()=>{}]]);
}
// Nur der neueste Fototag je Ort: dieser Ort zuerst, dann die Fächer der Reihe nach
function fotosZumTeilen(id){return [get('orte',id),...placeList(id).map(x=>x.o)].filter(Boolean).flatMap(o=>{const g=gesamtFoto(o),l=einzelFotos(o);return [...(g?[g]:[]),...l.filter(f=>f.datum===l[0].datum)].map(f=>[o,f])})}
function viewOrt(id){
  const o=get('orte',id);if(!o)return [h('h1',{},'Ort nicht gefunden'),h('a',{class:'btn',href:'#/orte'},'Zu den Orten')];
  const s=withChildren(id),n=live('exemplare').filter(e=>s.has(e.ortId)).length,ganzes=gesamtFoto(o),l=ganzes?[ganzes,...ortFotos(o).filter(f=>f!==ganzes)]:ortFotos(o),teile=ganzes?einzelFotos(o).filter((f,i,a)=>f.datum===a[0].datum):[],neu=ganzes?[ganzes,...teile]:l.filter(f=>f.datum===l[0].datum),alt=l.filter(f=>!neu.includes(f)),kinder=childrenOf(id),teil=fotosZumTeilen(id),eltern=get('orte',o.elternId),offen=kinder.filter(k=>!k.fotos?.length);
  const frueher=h('button',{hidden:true,onclick:()=>fotosZurueck(o)},'Frühere Fotos zurückholen');ortFotosFrei().then(x=>{frueher.hidden=!x.length}).catch(()=>{});
  const geschw=childrenOf(o.elternId).filter(x=>x.art===o.art),i=geschw.findIndex(x=>x.id===id),nach=geschw[i+1];
  return [h('p',{class:'small',style:'margin:0 0 4px'},o.art==='fach'?h('a',{href:'#/ort/'+id},'‹ '+pathOf(id)):h('a',{href:eltern?'#/ort/'+eltern.id:'#/orte'},'‹ '+(eltern?pathOf(eltern.id):'Alle Orte'))),h('h1',{},o.art==='fach'?'Fotos von '+o.name:o.name),
    o.art!=='fach'&&h('div',{class:'two'},h('button',{onclick:()=>{F.ort=id;F.q='';listScroll=0;go('#/')}},plural(n,'Buch','Bücher')+'\u00a0›'),h('button',{onclick:()=>placeDialog(o)},'Name ändern')),
    h('div',{style:'height:14px'}),
    o.art==='regal'&&neu.length>1&&h('section',{class:'verteilen'},h('h2',{},neu.length+' Fotos sind noch nicht verteilt'),h('p',{},'Die App sucht das Foto vom ganzen Schrank, erkennt die Fächer und schlägt für jedes Foto das passende vor.'),h('button',{class:'main',onclick:()=>schrankVerteilen(o)},'Fotos auf die Fächer verteilen')),
    l.length?[ganzes?[ortFoto(o,ganzes),teile.length>0&&h('details',{class:'einzeln'},h('summary',{},'Einzelne Fotos zur Bucherkennung ('+teile.length+')'),teile.map(f=>ortFoto(o,f)))]:o.art==='fach'&&neu.length>1?[ortGesamt(o,neu),h('details',{class:'einzeln'},h('summary',{},'Einzelne Fotos ('+neu.length+')'),h('p',{class:'muted small'},'Zuschneiden, Datum ändern oder löschen. Das Gesamtbild passt sich an.'),neu.map(f=>ortFoto(o,f)))]:neu.map(f=>ortFoto(o,f)),alt.length>0&&h('details',{style:'margin:0 0 14px'},h('summary',{},'Ältere Fotos ('+alt.length+')'),alt.map(f=>ortFoto(o,f)))]:h('section',{},h('p',{class:'muted',style:'margin:0'},o.art==='fach'?'Noch kein Foto. Am besten gerade und aus der Nähe, sodass die Buchrücken lesbar sind. Dazu passt ein Foto vom ganzen Fach.':o.art==='digital'?'Noch kein eigenes Bild. Du kannst ein Foto oder ein Bildschirmfoto verwenden.':'Noch kein Foto. Fotografiere alles auf einmal, die Namen der Fächer blendet die App ein.')),
    h('section',{},h('h2',{},'Foto hinzufügen'),ortFotoKnoepfe(id),o.art==='regal'&&h('p',{class:'muted small'},'Du kannst alle Fotos auf einmal wählen, in beliebiger Reihenfolge. Die App verteilt sie auf die Fächer.'),frueher),
    o.art==='regal'&&kinder.length>0&&claudeKarte(o),
    kinder.length>0&&h('section',{},h('h2',{},o.art==='raum'?'Schränke und Regale':'Fächer'),offen.length>0&&h('p',{class:'muted small'},plural(offen.length,'hat','haben')+' noch kein Foto.'),kinder.map(k=>h('div',{class:'place'},ortKnopf(k),h('a',{href:'#/ort/'+k.id},h('strong',{style:'font-weight:500'},k.name),h('span',{class:'small muted'},k.fotos?.length?'Foto vom '+fmt(hauptFoto(k).datum):'Noch kein Foto'))))),
    nach&&o.art!=='fach'&&h('a',{class:'btn',href:'#/ort/'+nach.id},'Weiter zu '+nach.name),
    teil.length>1&&h('button',{class:'main',onclick:()=>teileFotos(teil)},'Alle '+teil.length+' Fotos teilen')];
}
function ortFotoKnoepfe(id){
  const mk=(label,cam)=>{const fid='datei'+(++fileNo);return h('div',{},h('input',{type:'file',id:fid,class:'hide',accept:'image/*',capture:cam?'environment':null,multiple:!cam,onchange:e=>{const f=[...e.target.files];e.target.value='';if(!f.length)return;const o=get('orte',id);if(o?.art==='regal'&&f.length>1)schrankVerteilen(o,f);else addOrtFotos(id,f)}}),h('label',{class:'btn'+(cam?' main':''),for:fid},label))};
  return h('div',{class:'two'},mk('Aufnehmen',true),mk('Aus Galerie',false));
}
// Bild eines Ortes: eigenes Foto, sonst ein Vorschlag aus den Fotos darunter, den Titelbildern oder einem Zeichen
const ORTZEICHEN={
  foto:'<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/>',
  hoerbuch:'<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.6"/>',
  ebook:'<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8.5 7h7M8.5 10.5h7M8.5 14h4"/>',
  wolke:'<path d="M7 19a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.6 4.7 4.7 0 0 1 17.3 19z"/>'};
const ortTitelbilder=o=>{const s=withChildren(o.id);return [...new Set(live('exemplare').filter(e=>s.has(e.ortId)&&e.bildId).map(e=>e.bildId))].slice(0,4)};
function ortZeichen(o){
  if(o.art!=='digital')return 'foto';
  const z={hoerbuch:0,ebook:0},s=withChildren(o.id);for(const e of live('exemplare'))if(s.has(e.ortId)&&e.art in z)z[e.art]++;
  if(z.hoerbuch||z.ebook)return z.hoerbuch>=z.ebook?'hoerbuch':'ebook';
  return /audi|hör|hoer|spotify|podcast/i.test(o.name)?'hoerbuch':/tolino|kindle|kobo|book|reader|onleihe|pocket/i.test(o.name)?'ebook':'wolke';
}
const fotoDarunter=o=>{for(const k of childrenOf(o.id)){const f=hauptFoto(k)||fotoDarunter(k);if(f)return f}return null};
// Vorschlag der App, solange nichts gewählt ist
function ortBildArt(o){
  if(o.bildwahl&&(o.bildwahl!=='titel'||ortTitelbilder(o).length)&&(o.bildwahl!=='eigen'||hauptFoto(o)))return o.bildwahl;
  return hauptFoto(o)?'eigen':fotoDarunter(o)?'darunter':ortTitelbilder(o).length?'titel':ortZeichen(o);
}
function ortBild(b,o,art=ortBildArt(o)){
  const f=art==='eigen'?hauptFoto(o):art==='darunter'?fotoDarunter(o):null;
  if(art==='titel'){const l=ortTitelbilder(o);b.classList.add('mosaik','n'+l.length);b.append(...l.map(id=>{const c=h('span',{'data-bild':id});seen.observe(c);return c}));return b}
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+(ORTZEICHEN[art]||ORTZEICHEN.foto)+'</svg>';
  if(f){b.bildUrl=()=>fotoUrlOrt(f,320);seen.observe(b)}return b;
}
function ortBildDialog(o){
  const jetzt=ortBildArt(o),arten=[...(hauptFoto(o)?[['eigen','Eigenes Foto']]:[]),...(ortTitelbilder(o).length?[['titel','Titelbilder']]:[]),['hoerbuch','Kopfhörer'],['ebook','E-Reader'],['wolke','Wolke']];
  const d=dialog('Bild für '+o.name,[h('div',{class:'bildwahl'},arten.map(([a,t])=>h('button',{type:'button','aria-pressed':String(a===jetzt),onclick:async()=>{try{await save([['orte',{...get('orte',o.id),bildwahl:a}]]);d.close();render(true)}catch(x){toast(x.message)}}},ortBild(h('span',{class:'ortmini'}),o,a),h('span',{},t))))],
    [[hauptFoto(o)?'Eigenes Foto ändern':'Eigenes Foto verwenden',async()=>{await save([['orte',{...get('orte',o.id),bildwahl:'eigen'}]]);setTimeout(()=>go('#/ort/'+o.id))}],['Schließen',()=>{}]]);
}
// Kleines Vorschaubild, führt zu den Fotos des Ortes, bei digitalen Orten zur Bildauswahl
function ortKnopf(o){
  const digital=o.art==='digital';
  return ortBild(h('button',{type:'button',class:'ortmini','aria-label':(digital?'Bild für ':'Fotos von ')+o.name,onclick:()=>digital?ortBildDialog(o):go('#/ort/'+o.id)}),o);
}

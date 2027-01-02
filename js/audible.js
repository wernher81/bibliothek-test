'use strict';
// Hörbücher aus Bildschirmfotos der Audible-App übernehmen. Alles wird am Gerät gelesen.
// Lageangaben sind Anteile der Bildbreite und -höhe (iPhone, Ansicht Bibliothek › Hörbücher).
const AUD={x:.258,b:.49,y:.174,h:.73,leiste:.812,cover:[.037,.1915],quelle:'Audible-Bildschirmfoto'};
const audKurz=s=>/(…|\.{2,})\s*$/.test(s||''),audKey=s=>fold(s).replace(/l/g,'i').replace(/[^a-z0-9]/g,''); // l und I sehen in der Texterkennung gleich aus
// Auslassungspunkte vereinheitlichen, „A und B“ in zwei Autoren trennen
const audTitel=s=>s.replace(/^[„"',.…\s]*[.…]+\s*(?=\S)/,'… ').replace(/\s*(…|\.{2,})\s*$/,'…').replace(/\s+/g,' ').trim(),audAutoren=s=>s.replace(/(\s*,|\s+und)\s*(…|\.{2,})\s*$/,'').split(/\s*,\s*|\s+und\s+/).map(x=>x.replace(/\s*(…|\.{2,})\s*$/,'…').trim()).filter(Boolean);
function audText(c){
  const W=900,k=document.createElement('canvas');k.width=W;k.height=Math.round(W*c.height*AUD.h/(c.width*AUD.b));
  const x=k.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(c,c.width*AUD.x,c.height*AUD.y,c.width*AUD.b,c.height*AUD.h,0,0,W,k.height);
  const im=x.getImageData(0,0,W,k.height),p=im.data;let s=0;for(let i=0;i<p.length;i+=400)s+=p[i+1];const hell=s/(p.length/400)>128;
  for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=hell?Math.min(p[i],p[i+1],p[i+2]):255-Math.max(p[i],p[i+1],p[i+2]);x.putImageData(im,0,0);return k;
}
// Zeilen {text,y,conf} mit y als Anteil der Bildhöhe in Hörbücher zerlegen. Anker ist die Zeile „Autor: …“.
function audParse(zeilen){
  let l=[...zeilen].sort((a,b)=>a.y-b.y);const spieler=l.find(z=>z.y>.8&&/verbleib|rschau|remaining/i.test(z.text));if(spieler)l=l.filter(z=>z.y<Math.min(AUD.leiste,spieler.y-.02)+.001);
  const teilen=t=>/TE[I1l]?LEN\b/.test(t),fertig=t=>/^\W*beendet/i.test(t),zeit=t=>/\d+\s*(h|std|min|m|sek|s)\b/i.test(t)||/verbl/i.test(t),autor=/^\W*Autor(?:in|en|innen)?\s*[:;.]\s*(.+)$/i,out=[];
  l.forEach((z,i)=>{
    const m=z.text.match(autor);if(!m)return;let a=m[1],status='',ende=false;
    for(let j=i+1;j<l.length&&j<i+4&&l[j].y-l[j-1].y<.036;j++){const t=l[j].text;if(teilen(t)||autor.test(t))break;if(fertig(t)){status='gelesen';ende=true;break}if(zeit(t)){status=/verbl|^\W*noch\b/i.test(t)?'begonnen':'';ende=true;break}if(/,\s*$/.test(a))a+=' '+t}
    const ti=[];for(let j=i-1;j>=0&&l[j+1].y-l[j].y<.036;j--){const t=l[j].text;if(teilen(t)||fertig(t)||autor.test(t)||zeit(t)&&!ti.length&&/^\W*\d/.test(t)&&t.length<16)break;ti.unshift(l[j])}
    if(!ti.length)return;
    out.push({titel:audTitel(ti.map(t=>t.text).join(' ')),autoren:audAutoren(a),status,ende,y:ti[0].y,
      // Direkt am oberen Rand kann eine Titelzeile verdeckt sein
      unsicher:ti[0].y<.203,conf:Math.min(z.conf,...ti.map(t=>t.conf))});
  });
  return out;
}
function audNah(a,b){ // Abstand höchstens 2 Zeichen
  if(Math.abs(a.length-b.length)>2)return false;let v=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(v[j]+1,n[j-1]+1,v[j-1]+(a[i-1]===b[j-1]?0:1));v=n}return v[b.length]<=2}
// Überlappende Bilder zusammenführen
function audMerge(alle){
  const out=[],k=s=>fold(s).replace(/[^a-z0-9]/g,''),zahl=s=>(s.match(/\d+|\b[IVX]+\b/g)||[]).join();
  for(const e of [...alle].sort((a,b)=>a.unsicher-b.unsicher||b.conf-a.conf)){
    const t=k(e.titel),a=k(e.autoren[0]||''),da=out.find(o=>{const ot=k(o.titel),oa=k(o.autoren[0]||'');if(!(oa===a||audNah(oa,a)))return false;
      return ot===t||e.unsicher&&t.length>3&&ot.endsWith(t)||Math.min(e.conf,o.conf)<88&&t.length>8&&zahl(e.titel)===zahl(o.titel)&&audNah(ot,t)});
    if(da){if(!da.ende&&e.ende){da.status=e.status;da.ende=true}da.bild||=e.bild}else out.push({...e});
  }
  return out.sort((a,b)=>a.nr-b.nr);
}
// Titelbild am Rand gegen den Hintergrund finden. Liefert {bild} oder {oben:true}, wenn es oben abgeschnitten ist.
function audCover(c,y){
  const W=c.width,H=c.height,s=Math.round(W*AUD.cover[1]),x0=Math.round(W*AUD.cover[0]),g=c.getContext('2d',{willReadFrequently:true}),von=Math.round(H*AUD.y),bis=Math.min(H,Math.round(y*H)+s+40),n=bis-von,xa=Math.round(W*.055),breite=Math.round(W*.205)-xa,d=g.getImageData(xa,von,breite,n).data,bg=g.getImageData(Math.round(W*.246),von,1,n).data;
  const leer=r=>{if(r<0||r>=n)return false;let z=0;for(let i=0;i<breite;i+=3){const j=(r*breite+i)*4,k=r*4;if(Math.abs(d[j]-bg[k])+Math.abs(d[j+1]-bg[k+1])+Math.abs(d[j+2]-bg[k+2])<14)z++}return z>breite/3*.96};
  const mitte=Math.round(y*H)-von+Math.round(s*.15);let oben=-1;
  // Nach oben gehen, bis mehrere Zeilen nur Hintergrund sind. Dunkle Umschläge: das Ende unten muss dazu passen.
  const passt=o=>{let z=0;for(let r=o+s+3;r<o+s+9;r++)if(r>=n||leer(r))z++;return z>=4};
  // Der Rand liegt höchstens 2 % der Bildhöhe über der Titelzeile. Weiter oben stünde schon das Bild des Vorgängers.
  const grenze=Math.max(3,Math.round((y-.02)*H)-von);
  for(let r=mitte;r>=grenze;r--){if(leer(r)&&leer(r-1)&&leer(r-2)&&leer(r-3)){if(passt(r+1)){oben=r+1;break}if(oben<0)oben=r+1}}
  if(oben<0)return grenze<=3?{oben:true}:{};
  const top=von+oben;if(top+s>H*AUD.leiste)return {};
  const o=document.createElement('canvas');o.width=o.height=s;o.getContext('2d').drawImage(c,x0,top,s,s,0,0,s,s);return {bild:o};
}
// Von Audible gekürzte Titel und Autoren über die Nationalbibliothek vervollständigen
async function audVoll(e){
  const kurz=audKurz(e.titel),teil=e.autoren.filter(audKurz);if(!kurz&&!teil.length)return false;
  const ganz=e.autoren.filter(a=>!audKurz(a)),roh=e.titel.replace(/…/g,' ').trim(),basis=kurz?roh.replace(/\s*\S+$/,''):roh,k=audKey(roh);let neu=false;
  for(const q of new Set([basis,basis.split(/ [-–] |: /).pop()])){
    const l=await dnbSearch(q,ganz[0]||'');
    const voll=l.flatMap(d=>[[d,d.titel],...(d.untertitel?[[d,d.titel+': '+d.untertitel]]:[])]).filter(([,t])=>kurz?audKey(t).startsWith(k):audKey(t).includes(audKey(q))||audKey(q).includes(audKey(t)));
    if(!voll.length)continue;
    if(kurz){e.titel=voll.map(v=>v[1].replace(/\s+/g,' ').trim()).sort((a,b)=>a.length-b.length)[0];neu=true}
    for(const t of teil){const p=audKey(t),a=voll.flatMap(([d])=>d.autoren).map(nameVor).find(a=>p.length>1&&audKey(a).startsWith(p));if(a){e.autoren=e.autoren.map(x=>x===t?a:x);neu=true}}
    break;
  }
  return neu;
}
// Dasselbe Hörbuch im Bestand, auch wenn es dort gekürzt gespeichert ist
function audDa(e){
  const gleich=(a,b)=>{const x=audKey(a),y=audKey(b);return !!x&&!!y&&(x===y||audKurz(a)&&x.length>1&&y.startsWith(x)||audKurz(b)&&y.length>1&&x.startsWith(y))};
  // Oben abgeschnitten gespeichert: nur das Ende des Titels ist da. Solche Einträge haben nie ein Titelbild.
  const ende=(kurz,lang)=>{const k=fold(kurz).trim(),l=fold(lang).trim();return k.length>3&&l.endsWith(' '+k)};
  for(const t of live('titel').sort((a,b)=>gleich(b.titel,e.titel)-gleich(a.titel,e.titel))){const voll=gleich(t.titel,e.titel),rest=!voll&&!e.unsicher&&ende(t.titel,e.titel),neu=!voll&&e.unsicher&&ende(e.titel,t.titel);if(!voll&&!rest&&!neu)continue;const a=audAutoren((t.autoren||[]).map(nameVor).join(', '));if(a.length&&e.autoren.length&&!a.some(x=>e.autoren.some(y=>gleich(x,y))))continue;
    const ex=copiesOf(t.id).find(x=>x.art==='hoerbuch');if(ex&&!(rest&&ex.bildId))return {t,ex,rest}}
  return null;
}
// Was ein neues Bildschirmfoto an einem vorhandenen Hörbuch ergänzt: Titelbild, gekürzte Angaben, Lesestatus
async function audErgaenzen(liste,leser,cover){
  const ops=[],z={bilder:0,titel:0,status:0,namen:[]};
  for(const e of liste){
    const {t,ex,rest}=e.da;let n=0;
    const ta=(t.autoren||[]).map(nameVor),altKurz=audKurz(t.titel)||/^[„"',.]*\.{2}/.test(t.titel),neuT=(altKurz||rest)&&!audKurz(e.titel)?e.titel:t.titel,neuA=ta.some(audKurz)&&!e.autoren.some(audKurz)?e.autoren:t.autoren;
    if(neuT!==t.titel||neuA!==t.autoren){ops.push(['titel',{...t,titel:neuT,autoren:neuA}]);z.titel++;n++}
    if(cover&&e.bild){const b=ex.bildId?await loadImage(ex.bildId):null;if(!b||b.quelle==='Audible'){ops.push(['bilder',e.bild],['exemplare',{...ex,bildId:e.bild.id}]);z.bilder++;n++}}
    if(leser&&e.status){const l=readsOf(t.id).find(x=>x.personId===leser);if(!l||e.status==='gelesen'&&l.status!=='gelesen'){ops.push(['lesungen',{...(l||{id:uid(),titelId:t.id,personId:leser,datum:'',bewertung:0}),status:e.status}]);z.status++;n++}}
    if(n)z.namen.push(neuT);
  }
  return {ops,z};
}
// Schon gespeicherte, gekürzte Hörbücher nachträglich vervollständigen
const audOffen=()=>live('titel').filter(t=>!t.kurzOk&&(audKurz(t.titel)||(t.autoren||[]).some(audKurz))&&copiesOf(t.id).some(e=>e.art==='hoerbuch'));
async function audNachtragen(){
  const offen=audOffen(),liste=[];
  const ok=await working('Nationalbibliothek wird gefragt …',async()=>{for(const [i,t] of offen.entries()){busy('Titel '+(i+1)+' von '+offen.length+' wird gesucht …');const alt=(t.autoren||[]).map(nameVor),e={titel:t.titel,autoren:audAutoren(alt.join(', '))};const neu=await audVoll(e)||e.autoren.join('|')!==alt.join('|');
    liste.push({t,e,an:true,voll:neu&&!audKurz(e.titel)&&!e.autoren.some(audKurz)})}return true});if(!ok)return;
  const gut=liste.filter(x=>x.voll),rest=liste.filter(x=>!x.voll);let weg=true;
  dialog('Gekürzte Titel',[gut.length>0&&[h('p',{},h('strong',{},plural(gut.length,'Titel','Titel')+' ergänzt.'),' Nimm den Haken weg, wo es nicht passt.'),h('div',{class:'audliste'},gut.map(x=>h('label',{class:'place'},h('input',{type:'checkbox',checked:true,onchange:e=>{x.an=e.target.checked}}),h('div',{style:'flex:1;min-width:0;padding:8px 0'},h('strong',{},x.e.titel),h('p',{class:'muted small',style:'margin:0'},x.e.autoren.join(', ')),h('p',{class:'muted small',style:'margin:0'},'Bisher: '+x.t.titel+(x.t.autoren?.length?', '+namen(x.t.autoren):''))))))],
    rest.length>0&&[h('p',{style:'margin-top:14px'},h('strong',{},plural(rest.length,'Titel wurde','Titel wurden')+' nicht vollständig gefunden.'),' Du kannst sie hier ausschreiben.'),h('div',{class:'audliste'},rest.map(x=>h('div',{class:'nach'},field('Titel',h('input',{value:x.e.titel,oninput:e=>{x.e.titel=e.target.value}})),field('Autoren (mit ; trennen)',h('input',{value:x.e.autoren.join('; '),oninput:e=>{x.e.autoren=splitList(e.target.value)}}))))),
      h('label',{class:'check'},h('input',{type:'checkbox',checked:true,onchange:e=>{weg=e.target.checked}}),'Was gekürzt bleibt, nicht mehr anzeigen')]],[
    ['Übernehmen',async()=>{const ops=[];let n=0;
      for(const x of liste){const t=get('titel',x.t.id);if(!t)continue;const titel=x.e.titel.trim()||t.titel,neu=x.an&&(titel!==t.titel||x.e.autoren.join('|')!==(t.autoren||[]).map(nameVor).join('|')),r=neu?{...t,titel,autoren:x.e.autoren}:{...t},kurz=audKurz(r.titel)||(r.autoren||[]).some(audKurz);
        if(neu)n++;if(kurz&&weg&&!x.voll)r.kurzOk=true;if(neu||r.kurzOk)ops.push(['titel',r])}
      if(ops.length)await save(ops);render(true);toast(n?plural(n,'Titel','Titel')+' ergänzt.':'Die Titel bleiben, wie sie sind.')},'main'],['Abbrechen',()=>{}]]);
}
async function importAudible(files){
  const fotos=[...files],alle=[];let leer=0,nr=0;
  const ok=await working('Bilder werden gelesen …',async()=>{
    for(const [i,f] of fotos.entries()){
      const sag=p=>busy('Bild '+(i+1)+' von '+fotos.length+' wird gelesen …');sag();
      const c=await fileToCanvas(f,3200),k=audText(c),r=await ocr(k,sag,false,'6'),l=audParse(r.zeilen.map(z=>({text:z.text,conf:z.conf,y:AUD.y+AUD.h*z.y/k.height})));if(!l.length)leer++;
      for(const e of l){const b=audCover(c,e.y);e.unsicher=e.unsicher&&!!b.oben;alle.push({...e,nr:nr++,bild:b.bild?await canvasToImage(b.bild,AUD.quelle,320):null})}
    }
    return true;
  });
  if(!ok)return;
  const ganz=audMerge(alle);
  if(!ganz.length){await ask('Keine Hörbücher gefunden','Öffne in Audible „Bibliothek“ und dann „Hörbücher“. Mache dort Bildschirmfotos, auf denen Titel und „Autor: …“ zu sehen sind, und wähle sie ungeschnitten aus.',[['Verstanden',1,'main']]);return}
  // Was schon da ist, wird ergänzt statt neu angelegt. Gekürzte Angaben zuerst vervollständigen, ohne Verbindung bleiben sie, wie sie sind.
  await working('Gekürzte Titel werden gesucht …',async()=>{try{for(const e of ganz){const da=audDa(e);if(!da||audKurz(da.t.titel)||(da.t.autoren||[]).some(audKurz))await audVoll(e)}}catch(x){console.warn(x)}});
  for(const e of ganz)e.da=audDa(e);
  const alt=ganz.filter(e=>e.da),liste=ganz.filter(e=>!e.da);let plus={ops:[],z:{bilder:0,titel:0,status:0,namen:[]}},lauf=0;
  const ort=live('orte').find(o=>o.art==='digital'&&fold(o.name).includes('audible')),opt={doppelte:false,ort:ort?.id||'neu',leser:get('personen',META.leser)?META.leser:''};let cover=true,plan;
  const info=h('div',{role:'status'}),person=h('select',{value:opt.leser,onchange:e=>{opt.leser=e.target.value;zeig()}},h('option',{value:''},'Nicht übernehmen'),live('personen').sort((a,b)=>a.name.localeCompare(b.name,'de')).map(p=>h('option',{value:p.id},p.name)));
  const zeig=async()=>{
    const nr=++lauf,p2=await audErgaenzen(alt,opt.leser,cover);if(nr!==lauf)return;plus=p2;
    const an=liste.filter(e=>!e.aus&&e.titel.trim()),name=get('personen',opt.leser)?.name;
    plan=csvPlan(an.map(e=>[e.titel.trim(),e.autoren.join('; '),'Hörbuch',opt.ort==='neu'?'Audible':'',name&&e.status?name+': '+STATUS[e.status]:'']),{titel:0,autoren:1,art:2,digital:3,gelesen:4},{...opt,ort:opt.ort==='neu'?'':opt.ort,bilder:cover?an.map(e=>e.bild):[]});
    const z=plan.z,u=liste.filter(e=>e.unsicher&&!e.aus).length;
    info.replaceChildren(...[h('p',{},h('strong',{},plural(z.neu,'neues Hörbuch','neue Hörbücher')),' aus '+plural(fotos.length,'Bild','Bildern')+', '+plural(alt.length,'war','waren')+' schon da.'),
      plus.z.namen.length&&h('p',{},h('strong',{},plural(plus.z.namen.length,'vorhandenes wird','vorhandene werden')+' ergänzt: '),[plus.z.bilder&&plural(plus.z.bilder,'Titelbild','Titelbilder'),plus.z.titel&&plural(plus.z.titel,'gekürzte Angabe','gekürzte Angaben'),plus.z.status&&plural(plus.z.status,'Lesestatus','Lesestatus')].filter(Boolean).join(', ')+'.'),
      z.da&&h('p',{},plural(z.da,'Hörbuch ist','Hörbücher sind')+' schon vorhanden und '+(z.da===1?'wird':'werden')+' übersprungen.'),
      z.andereArt&&h('p',{},plural(z.andereArt,'Titel gibt','Titel gibt')+' es schon in anderer Form, zum Beispiel als Buch. Das Hörbuch kommt dort dazu.'),
      u&&h('p',{class:'hinweis'},plural(u,'Titel ist','Titel sind')+' vielleicht unvollständig, weil '+(u===1?'er':'sie')+' am Bildrand '+(u===1?'stand':'standen')+'. '+(u===1?'Er ist':'Sie sind')+' unten markiert.'),
      leer&&h('p',{},'Auf '+plural(leer,'Bild','Bildern')+' war kein Hörbuch zu erkennen.')].filter(Boolean))};
  const zeile=e=>{
    const text=h('div',{style:'flex:1;min-width:0;padding:8px 0'}),neu=()=>text.replaceChildren(h('strong',{},e.titel),h('p',{class:'muted small',style:'margin:0'},[e.autoren.join(', '),e.status&&STATUS[e.status]].filter(Boolean).join(' · ')),e.unsicher?h('p',{class:'small',style:'margin:0;color:var(--acc)'},'Titel prüfen'):'');neu();
    const t=h('input',{value:e.titel,oninput:x=>{e.titel=x.target.value;e.unsicher=false}}),a=h('input',{value:e.autoren.join('; '),oninput:x=>{e.autoren=splitList(x.target.value)}}),s=h('select',{value:e.status,onchange:x=>{e.status=x.target.value}},h('option',{value:''},'Kein Status'),Object.entries(STATUS).map(([k,v])=>h('option',{value:k},v)));
    const form=h('div',{hidden:true,style:'padding-bottom:12px'},field('Titel',t),field('Autoren (mit ; trennen)',a),field('Status',s)),b=h('button',{type:'button','aria-label':e.titel+' ändern',onclick:()=>{form.hidden=!form.hidden;b.textContent=form.hidden?'Ändern':'Fertig';if(form.hidden){neu();zeig()}}},'Ändern');
    return h('div',{},h('div',{class:'place'},h('input',{type:'checkbox',checked:true,'aria-label':e.titel+' übernehmen',style:'flex:none',onchange:x=>{e.aus=!x.target.checked;zeig()}}),text,b),form)};
  await zeig();
  dialog('Hörbücher übernehmen',[info,h('div',{class:'two'},field('Gehört von',person),field('Ort',h('select',{value:opt.ort,onchange:e=>{opt.ort=e.target.value;zeig()}},!ort&&h('option',{value:'neu'},'Audible (neu)'),placeOptions('Kein Ort')))),
    h('label',{class:'check'},h('input',{type:'checkbox',checked:true,onchange:e=>{cover=e.target.checked;zeig()}}),'Kleine Titelbilder übernehmen'),liste.length?h('div',{class:'audliste'},[...liste].sort((a,b)=>b.unsicher-a.unsicher).map(zeile)):null],[
    ['Übernehmen',async()=>{await zeig();const n=plan.z.neu,m=plus.z.namen.length;if(!n&&!m){toast('Es gibt nichts zu übernehmen.');return false}
      if(!await working('Hörbücher werden gespeichert …',async()=>{await internalBackup('Vor Import');await save([...plan.ops,...plus.ops]);return true}))return false;go('#/');toast([n&&plural(n,'Hörbuch','Hörbücher')+' übernommen',m&&m+' ergänzt'].filter(Boolean).join(', ')+'.')},'main'],['Abbrechen',()=>{}]]);
}

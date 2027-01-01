'use strict';
// Hörbücher aus Bildschirmfotos der Audible-App übernehmen. Alles wird am Gerät gelesen.
// Lageangaben sind Anteile der Bildbreite und -höhe (iPhone, Ansicht Bibliothek › Hörbücher).
const AUD={x:.258,b:.49,y:.174,h:.73,leiste:.812,cover:[.037,.192]};
function audText(c){
  const W=900,k=document.createElement('canvas');k.width=W;k.height=Math.round(W*c.height*AUD.h/(c.width*AUD.b));
  const x=k.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(c,c.width*AUD.x,c.height*AUD.y,c.width*AUD.b,c.height*AUD.h,0,0,W,k.height);
  const im=x.getImageData(0,0,W,k.height),p=im.data;let s=0;for(let i=0;i<p.length;i+=400)s+=p[i+1];const hell=s/(p.length/400)>128;
  for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=hell?Math.min(p[i],p[i+1],p[i+2]):255-Math.max(p[i],p[i+1],p[i+2]);x.putImageData(im,0,0);return k;
}
// Zeilen {text,y,conf} mit y als Anteil der Bildhöhe in Hörbücher zerlegen. Anker ist die Zeile „Autor: …“.
function audParse(zeilen){
  let l=[...zeilen].sort((a,b)=>a.y-b.y);const spieler=l.find(z=>z.y>.8&&/verbleib|rschau|remaining/i.test(z.text));if(spieler)l=l.filter(z=>z.y<Math.min(AUD.leiste,spieler.y-.02));
  const teilen=t=>/TE[I1l]?LEN\b/.test(t),fertig=t=>/^\W*beendet/i.test(t),zeit=t=>/\d+\s*(h|std|min|m|sek|s)\b/i.test(t)||/verbleib/i.test(t),autor=/^\W*Autor(?:in|en|innen)?\s*[:;.]\s*(.+)$/i,out=[];
  l.forEach((z,i)=>{
    const m=z.text.match(autor);if(!m)return;let a=m[1],status='',ende=false;
    for(let j=i+1;j<l.length&&j<i+4&&l[j].y-l[j-1].y<.036;j++){const t=l[j].text;if(teilen(t)||autor.test(t))break;if(fertig(t)){status='gelesen';ende=true;break}if(zeit(t)){status=/verbleib|^\W*noch\b/i.test(t)?'begonnen':'';ende=true;break}if(/,\s*$/.test(a))a+=' '+t}
    const ti=[];for(let j=i-1;j>=0&&l[j+1].y-l[j].y<.036;j--){const t=l[j].text;if(teilen(t)||fertig(t)||autor.test(t)||zeit(t)&&!ti.length&&/^\W*\d/.test(t)&&t.length<16)break;ti.unshift(l[j])}
    if(!ti.length)return;
    out.push({titel:ti.map(t=>t.text).join(' ').replace(/\s+/g,' ').trim(),autoren:a.split(/\s*,\s*/).map(x=>x.trim()).filter(Boolean),status,ende,y:ti[0].y,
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
function audCover(c,y){
  const [x,b]=AUD.cover,s=c.width*b,o=document.createElement('canvas'),top=(y-.004)*c.height;if(top+s>c.height*AUD.leiste||top<c.height*AUD.y)return null;
  o.width=o.height=Math.round(s);o.getContext('2d').drawImage(c,c.width*x,top,s,s,0,0,o.width,o.height);return o;
}
async function importAudible(files){
  const fotos=[...files],alle=[];let leer=0,nr=0;
  const ok=await working('Bilder werden gelesen …',async()=>{
    for(const [i,f] of fotos.entries()){
      const sag=p=>busy('Bild '+(i+1)+' von '+fotos.length+' wird gelesen …');sag();
      const c=await fileToCanvas(f,3200),k=audText(c),r=await ocr(k,sag,false,'6'),l=audParse(r.zeilen.map(z=>({text:z.text,conf:z.conf,y:AUD.y+AUD.h*z.y/k.height})));if(!l.length)leer++;
      for(const e of l){const b=e.unsicher?null:audCover(c,e.y);alle.push({...e,nr:nr++,bild:b&&await canvasToImage(b,'Audible',320)})}
    }
    return true;
  });
  if(!ok)return;
  const liste=audMerge(alle);
  if(!liste.length){await ask('Keine Hörbücher gefunden','Öffne in Audible „Bibliothek“ und dann „Hörbücher“. Mache dort Bildschirmfotos, auf denen Titel und „Autor: …“ zu sehen sind, und wähle sie ungeschnitten aus.',[['Verstanden',1,'main']]);return}
  const ort=live('orte').find(o=>o.art==='digital'&&fold(o.name).includes('audible')),opt={doppelte:false,ort:ort?.id||'neu',leser:get('personen',META.leser)?META.leser:''};let cover=true,plan;
  const info=h('div',{role:'status'}),person=h('select',{value:opt.leser,onchange:e=>{opt.leser=e.target.value;zeig()}},h('option',{value:''},'Nicht übernehmen'),live('personen').sort((a,b)=>a.name.localeCompare(b.name,'de')).map(p=>h('option',{value:p.id},p.name)));
  const zeig=()=>{
    const an=liste.filter(e=>!e.aus&&e.titel.trim()),name=get('personen',opt.leser)?.name;
    plan=csvPlan(an.map(e=>[e.titel.trim(),e.autoren.join('; '),'Hörbuch',opt.ort==='neu'?'Audible':'',name&&e.status?name+': '+STATUS[e.status]:'']),{titel:0,autoren:1,art:2,digital:3,gelesen:4},{...opt,ort:opt.ort==='neu'?'':opt.ort,bilder:cover?an.map(e=>e.bild):[]});
    const z=plan.z,u=liste.filter(e=>e.unsicher&&!e.aus).length;
    info.replaceChildren(...[h('p',{},h('strong',{},plural(z.neu,'Hörbuch wird','Hörbücher werden')+' angelegt'),', gelesen aus '+plural(fotos.length,'Bild','Bildern')+'.'),
      z.da&&h('p',{},plural(z.da,'Hörbuch ist','Hörbücher sind')+' schon vorhanden und '+(z.da===1?'wird':'werden')+' übersprungen.'),
      z.andereArt&&h('p',{},plural(z.andereArt,'Titel gibt','Titel gibt')+' es schon in anderer Form, zum Beispiel als Buch. Das Hörbuch kommt dort dazu.'),
      u&&h('p',{class:'hinweis'},plural(u,'Titel ist','Titel sind')+' vielleicht unvollständig, weil '+(u===1?'er':'sie')+' am Bildrand '+(u===1?'stand':'standen')+'. '+(u===1?'Er ist':'Sie sind')+' unten markiert.'),
      leer&&h('p',{},'Auf '+plural(leer,'Bild','Bildern')+' war kein Hörbuch zu erkennen.')].filter(Boolean))};
  const zeile=e=>{
    const text=h('div',{style:'flex:1;min-width:0;padding:8px 0'}),neu=()=>text.replaceChildren(h('strong',{},e.titel),h('p',{class:'muted small',style:'margin:0'},[e.autoren.join(', '),e.status&&STATUS[e.status]].filter(Boolean).join(' · ')),e.unsicher?h('p',{class:'small',style:'margin:0;color:var(--acc)'},'Titel prüfen'):'');neu();
    const t=h('input',{value:e.titel,oninput:x=>{e.titel=x.target.value;e.unsicher=false}}),a=h('input',{value:e.autoren.join('; '),oninput:x=>{e.autoren=splitList(x.target.value)}}),s=h('select',{value:e.status,onchange:x=>{e.status=x.target.value}},h('option',{value:''},'Kein Status'),Object.entries(STATUS).map(([k,v])=>h('option',{value:k},v)));
    const form=h('div',{hidden:true,style:'padding-bottom:12px'},field('Titel',t),field('Autoren (mit ; trennen)',a),field('Status',s)),b=h('button',{type:'button','aria-label':e.titel+' ändern',onclick:()=>{form.hidden=!form.hidden;b.textContent=form.hidden?'Ändern':'Fertig';if(form.hidden){neu();zeig()}}},'Ändern');
    return h('div',{},h('div',{class:'place'},h('input',{type:'checkbox',checked:true,'aria-label':e.titel+' übernehmen',style:'flex:none',onchange:x=>{e.aus=!x.target.checked;zeig()}}),text,b),form)};
  zeig();
  dialog('Hörbücher übernehmen',[info,h('div',{class:'two'},field('Gehört von',person),field('Ort',h('select',{value:opt.ort,onchange:e=>{opt.ort=e.target.value;zeig()}},!ort&&h('option',{value:'neu'},'Audible (neu)'),placeOptions('Kein Ort')))),
    h('label',{class:'check'},h('input',{type:'checkbox',checked:true,onchange:e=>{cover=e.target.checked;zeig()}}),'Kleine Titelbilder übernehmen'),h('div',{class:'audliste'},[...liste].sort((a,b)=>b.unsicher-a.unsicher).map(zeile))],[
    ['Übernehmen',async()=>{zeig();if(!plan.z.neu){toast('Es gibt nichts zu übernehmen.');return false}const n=plan.z.neu;
      if(!await working('Hörbücher werden gespeichert …',async()=>{await internalBackup('Vor Import');await save(plan.ops);return true}))return false;go('#/');toast(plural(n,'Hörbuch','Hörbücher')+' übernommen.')},'main'],['Abbrechen',()=>{}]]);
}

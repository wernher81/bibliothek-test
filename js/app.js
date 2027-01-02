'use strict';
const APP_VERSION='0.5.1';
const SPRACHEN={ger:'Deutsch',eng:'Englisch',fre:'Französisch',ita:'Italienisch',spa:'Spanisch',dut:'Niederländisch',cze:'Tschechisch',hun:'Ungarisch',lat:'Latein'};
const $=id=>document.getElementById(id),main=$('main');
const ARTEN={buch:'Buch',hoerbuch:'Hörbuch',ebook:'E-Book'},ORT={raum:'Raum',regal:'Regal',fach:'Fach',digital:'Digitaler Ort'},FOTO={ruecken:'Buchrücken',hinten:'Rückseite',titelseite:'Titelseite',weiteres:'Weiteres Foto'},STATUS={gelesen:'Gelesen',nicht:'Nicht gelesen',begonnen:'Begonnen',geplant:'Geplant'};
const GENRES=['Roman','Krimi','Fantasy','Science-Fiction','Kinderbuch','Jugendbuch','Biografie','Geschichte','Sachbuch','Ratgeber','Kochbuch','Reise','Lyrik','Comic','Schulbuch'];
function h(tag,attrs,...kids){
  const e=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k.startsWith('on'))e[k]=v;else if(k==='value')e.value=v;else if(k==='checked')e.checked=true;else e.setAttribute(k,v===true?'':v)}
  e.append(...kids.flat(9).filter(k=>k!=null&&k!==false&&k!==''));if(tag==='select'&&attrs?.value!=null)e.value=attrs.value;return e;
}
function dialog(title,content,buttons,onclose){
  const d=h('dialog',{'aria-label':title},h('h2',{},title),content,buttons.map(([t,fn,cls])=>h('button',{type:'button',class:cls,onclick:async e=>{e.target.disabled=true;try{if(await fn()!==false)d.close()}catch(x){toast(x.message||'Das hat nicht geklappt.')}finally{e.target.disabled=false}}},t)));
  d.onclose=()=>{if(d.contains(toastEl))document.body.append(toastEl);d.remove();onclose?.()};document.body.append(d);d.showModal();return d;
}
const ask=(title,text,buttons)=>new Promise(ok=>{let r=null;dialog(title,[].concat(text).map(t=>h('p',{},t)),buttons.map(([t,v,c])=>[t,()=>{r=v},c]),()=>ok(r))});
// Meldungen gehören in den obersten Dialog, sonst verdeckt er sie.
const toastEl=$('toast');let toastT;
function toast(t){clearTimeout(toastT);([...document.querySelectorAll('dialog[open]')].pop()||document.body).append(toastEl);toastEl.textContent=t;toastEl.hidden=false;toastT=setTimeout(()=>{toastEl.hidden=true},4500)}
function busy(t){$('busy').hidden=!t;$('busy').firstChild.textContent=t||''}
async function working(text,fn){busy(text);try{return await fn()}catch(e){console.error(e);toast(e.message||'Das hat nicht geklappt.');return undefined}finally{busy('')}}
const go=x=>{if(location.hash===x)render();else location.hash=x};
const field=(label,input)=>h('label',{class:'f'},label,input);
const fmt=v=>/^\d{4}-\d\d-\d\d$/.test(v)?v.split('-').reverse().join('.'):v||'';
const stamp=v=>v?new Date(v).toLocaleString('de-AT',{dateStyle:'medium',timeStyle:'short'}):'noch nie';
const plural=(n,a,b)=>n+' '+(n===1?a:b);
let fileNo=0;
// Zwei Wege zum Bild: Kamera oder Galerie
function photoButtons(fn,a='Foto aufnehmen',b='Aus Galerie',primary=false){
  const mk=(label,cam)=>{const id='datei'+(++fileNo);return [h('input',{type:'file',id,class:'hide',accept:'image/*',capture:cam?'environment':null,onchange:e=>{const f=e.target.files[0];e.target.value='';if(f)fn(f)}}),h('label',{class:'btn'+(cam&&primary?' main':''),for:id},label)]};
  return h('div',{class:'two'},h('div',{},mk(a,true)),h('div',{},mk(b,false)));
}
const seen=new IntersectionObserver(es=>{for(const x of es)if(x.isIntersecting){seen.unobserve(x.target);(x.target.bildUrl?x.target.bildUrl():imageUrl(x.target.dataset.bild)).then(u=>{if(u)x.target.replaceChildren(h('img',{src:u,alt:''}))}).catch(()=>{})}},{rootMargin:'300px'});
function thumb(bildId,titel,big){const e=h('div',{class:'thumb'+(big?' big':''),'aria-hidden':'true'},(titel||'?').trim()[0]?.toUpperCase());if(bildId){e.dataset.bild=bildId;seen.observe(e)}return e}

/* Bücherliste */
const F={q:'',ort:'',art:'',genre:'',lesen:'',sort:'ort'};
let listScroll=0;
function placeOptions(leer){return [h('option',{value:''},leer),...placeList().map(({o})=>h('option',{value:o.id},pathBack(o.id)))]}
function filtered(){
  const words=fold(F.q).split(/\s+/).filter(Boolean),orte=F.ort&&F.ort!=='-'?withChildren(F.ort):null,by=new Map(),reads=new Map();
  for(const e of live('exemplare'))by.set(e.titelId,[...(by.get(e.titelId)||[]),e]);
  for(const l of live('lesungen'))reads.set(l.titelId,[...(reads.get(l.titelId)||[]),l]);
  const rows=live('titel').map(t=>({t,ex:by.get(t.id)||[],le:reads.get(t.id)||[]})).filter(({t,ex,le})=>{
    if(orte&&!ex.some(e=>orte.has(e.ortId))||F.ort==='-'&&!ex.some(e=>!get('orte',e.ortId)))return false;
    if(F.art&&!ex.some(e=>e.art===F.art)||F.genre&&!t.genre?.includes(F.genre))return false;
    if(F.lesen==='leer'?le.length:F.lesen==='ungelesen'?le.some(l=>l.status==='gelesen'):F.lesen&&!le.some(l=>l.status===F.lesen))return false;
    if(!words.length)return true;
    const hay=fold([t.titel,t.untertitel,t.autoren?.join(' '),namen(t.autoren),t.reihe,t.genre?.join(' '),t.schlagwoerter?.join(' '),t.notiz,...ex.map(e=>[e.isbn,e.verlag,pathOf(e.ortId)].join(' '))].join(' '));
    return words.every(w=>hay.includes(w));
  });
  const newest=r=>r.ex.reduce((m,e)=>(e.erfasst||'')>m?e.erfasst:m,''),cmp=(a,b)=>a.localeCompare(b,'de',{numeric:true,sensitivity:'base'});
  const sorts={neu:(a,b)=>newest(b).localeCompare(newest(a)),titel:(a,b)=>cmp(a.t.titel,b.t.titel),autor:(a,b)=>cmp(nameSort(a.t.autoren?.[0])||'\uffff',nameSort(b.t.autoren?.[0])||'\uffff')||cmp(a.t.titel,b.t.titel),ort:(a,b)=>a.rang-b.rang};
  // Mehrere Exemplare: es zählt das erste, das zum gewählten Ort gehört
  if(F.sort==='ort'){const r=ortRang();for(const x of rows){const l=x.ex.filter(e=>orte?orte.has(e.ortId):F.ort!=='-'||!get('orte',e.ortId)).sort((a,b)=>r.get(a.id)-r.get(b.id));x.rang=l.length?r.get(l[0].id):1e9;x.ort=l[0]?.ortId;x.exId=l[0]?.id}}
  return rows.sort(sorts[F.sort]);
}
function viewBooks(){
  if(['ort','neu','titel','autor'].includes(META.sortierung))F.sort=META.sortierung;
  const hinweis=h('p',{class:'muted small',hidden:true},'Zum Umordnen im Fach lange auf ein Buch drücken und ziehen.'),list=h('ul',{class:'list'}),count=h('p',{class:'muted',role:'status'}),total=live('titel').length;
  const fill=()=>{
    const r=filtered();count.textContent=r.length===total?plural(total,'Titel','Titel'):r.length+' von '+total+' Titeln';
    let vor=null;const status=META.zeigeStatus||!!F.lesen;
    list.replaceChildren(...r.flatMap(({t,ex,le,ort,exId})=>{const wo=get('orte',ort)?ort:'',kopf=F.sort==='ort'&&wo!==vor?h('li',{class:'ortkopf'},wo?pathOf(wo):'Ohne Ort'):null;vor=wo;const wer=s=>[...new Set(le.filter(l=>l.status===s).map(l=>get('personen',l.personId)?.name).filter(Boolean))],read=wer('gelesen'),
      // Der Ort steht schon in der Überschrift, darunter nur weitere Exemplare und andere Arten
      orte=[...new Set(ex.filter(e=>!(F.sort==='ort'&&e.id===exId&&e.art==='buch')).map(e=>(e.art!=='buch'?ARTEN[e.art]+', ':'')+(pathShort(e.ortId)||'ohne Ort')))];
      const li=h('li',{'data-id':exId},h('a',{class:'item',draggable:'false',href:'#/buch/'+t.id},thumb(ex.find(e=>e.bildId)?.bildId,t.titel),h('div',{},h('h3',{},t.titel),h('p',{class:'muted'},namen(t.autoren)),orte.length?h('p',{},orte.join(' · ')):null,status&&read.length?h('p',{class:'muted'},'Gelesen: '+[...new Set(read)].join(', ')):null,status&&wer('begonnen').length?h('p',{class:'muted'},'Begonnen: '+wer('begonnen').join(', ')):null)));
      if(F.sort==='ort'&&mitPlatz(wo)){const nb=x=>x&&!x.classList.contains('ortkopf')?x.dataset.id:'';ziehbar(li,t.titel,()=>buchPlatz(exId,nb(li.previousElementSibling),nb(li.nextElementSibling)).catch(e=>toast(e.message)),x=>!x.classList.contains('ortkopf'))}
      return [kopf,li].filter(Boolean)}));
    hinweis.hidden=!list.querySelector('.ziehbar');
  };
  const sel=(k,opts)=>h('select',{value:F[k],onchange:e=>{F[k]=e.target.value;if(k==='sort')setMeta('sortierung',F.sort).catch(()=>{});fill();mark()}},opts),o=(v,t)=>h('option',{value:v},t);
  const sum=h('summary',{}),mark=()=>{const n=['ort','art','genre','lesen'].filter(k=>F[k]).length;sum.textContent='Filter und Sortierung'+(n?' ('+n+' aktiv)':'');reset.hidden=!n;chip.hidden=!F.ort;chip.textContent=F.ort==='-'?'✕  Ohne Ort':'✕  '+pathBack(F.ort)};
  const chip=h('button',{type:'button',class:'ortchip','aria-label':'Ortsfilter aufheben',onclick:()=>{F.ort='';render()}});
  const reset=h('button',{type:'button',onclick:()=>{F.ort=F.art=F.genre=F.lesen='';render()}},'Filter zurücksetzen');
  if(F.ort&&F.ort!=='-'&&!get('orte',F.ort))F.ort='';
  const out=[h('h1',{},'Bücher')];
  if((META.offen||0)>=20)out.push(h('section',{},h('p',{},META.letztesBackup?'Seit dem letzten Backup gibt es '+META.offen+' Änderungen.':'Du hast noch kein Backup deiner Bibliothek.'),h('a',{class:'btn',href:'#/mehr'},'Backup erstellen')));
  if(!total)return [...out,h('section',{},h('h2',{},'Noch keine Bücher'),h('p',{},'Lege zuerst Räume und Regale an, dann weiß die App beim Scannen gleich, wo das Buch steht.'),h('a',{class:'btn main',href:'#/orte'},'Orte anlegen'),h('a',{class:'btn',href:'#/neu'},'Erstes Buch erfassen'))];
  const genres=[...new Set(live('titel').flatMap(t=>t.genre||[]))].sort((a,b)=>a.localeCompare(b,'de'));
  out.push(h('input',{type:'search',placeholder:'Titel, Autor, ISBN, Ort …','aria-label':'Bücher suchen',value:F.q,oninput:e=>{F.q=e.target.value;fill()}}),
    chip,h('details',{open:!!(F.art||F.genre||F.lesen)},sum,h('div',{class:'two'},
      field('Ort',sel('ort',[...placeOptions('Alle Orte'),o('-','Ohne Ort')])),field('Art',sel('art',[o('','Alle'),...Object.entries(ARTEN).map(([k,v])=>o(k,v))])),
      field('Genre',sel('genre',[o('','Alle'),...genres.map(g=>o(g,g))])),field('Gelesen',sel('lesen',[o('','Alle'),o('gelesen','Gelesen'),o('nicht','Nicht gelesen'),o('begonnen','Begonnen'),o('geplant','Geplant'),o('leer','Nichts eingetragen'),o('ungelesen','Alle ungelesenen')]))),
      field('Sortierung',sel('sort',[o('ort','Wie im Regal'),o('neu','Zuletzt erfasst'),o('titel','Titel'),o('autor','Autor (Nachname)')])),h('label',{class:'check'},h('input',{type:'checkbox',checked:!!META.zeigeStatus,onchange:e=>{setMeta('zeigeStatus',e.target.checked).then(fill)}}),'Lesestatus in der Liste anzeigen'),reset),count,
hinweis,list);
  mark();fill();return out;
}

/* Erfassen */
let draft=null;
const blankT=()=>({titel:'',untertitel:'',autoren:[],reihe:'',band:'',genre:[],sprache:'',schlagwoerter:[],notiz:''});
const blankE=()=>({art:'buch',isbn:'',verlag:'',jahr:'',umfang:'',ortId:get('orte',META.standort)?META.standort:'',bildId:'',eigentuemerId:'',zustand:'',freigabe:false});
const pickT=d=>({titel:d.titel||'',untertitel:d.untertitel||'',autoren:d.autoren||[],reihe:d.reihe||'',band:d.band||'',genre:d.genre||[],sprache:d.sprache||''});
const pickE=d=>({verlag:d.verlag||'',jahr:d.jahr||'',umfang:d.umfang||''});
function openDraft(x){draft={neu:true,t:blankT(),e:blankE(),bild:null,...x};go('#/form')}
function viewAdd(){
  const isbn=h('input',{autocomplete:'off',placeholder:'978 …','aria-label':'ISBN'});
  return [h('h1',{},'Erfassen'),
    draft&&h('section',{},h('p',{},'Angefangen: '+(draft.t.titel||'Buch ohne Titel')),h('a',{class:'btn',href:'#/form'},'Fortsetzen'),h('button',{onclick:()=>{draft=null;render()}},'Verwerfen')),
    h('section',{},field('Neue Bücher stehen in',h('select',{value:get('orte',META.standort)?META.standort:'',onchange:e=>setMeta('standort',e.target.value)},placeOptions('Kein Ort gewählt'))),
      h('button',{class:'main',onclick:startScan},'Strichcode scannen'),
      photoButtons(isbnPhoto,'ISBN fotografieren','ISBN aus Galerie'),
      h('form',{onsubmit:e=>{e.preventDefault();const i=normalizeIsbn(isbn.value);if(!i){toast('Diese ISBN ist nicht gültig. Prüfe die Ziffern.');return}gotIsbn(i)}},field('ISBN eintippen',isbn),h('button',{},'Buch suchen'))),
    h('section',{},h('h2',{},'Buch ohne ISBN'),h('p',{class:'muted'},'Fotografiere den Umschlag oder die Titelseite. Die App liest den Text, du tippst Titel und Autor an.'),
      photoButtons(noIsbnPhoto),h('button',{onclick:()=>openDraft({})},'Ganz von Hand eingeben')),
    h('section',{},h('h2',{},'Viele Bücher auf einmal'),h('p',{class:'muted'},'Fotografiere Schrank und Fächer unter „Orte“ und teile die Fotos mit Claude. Die Liste, die du zurückbekommst, fügst du hier ein.'),h('button',{onclick:listeEinfuegen},'Liste einfügen'),nachOffen().length>0&&h('button',{onclick:nachladen},'Buchdaten nachladen ('+nachOffen().length+' ohne ISBN)'),bildOffen().length>0&&h('button',{onclick:bilderLaden},'Titelbilder laden ('+bildOffen().length+')')),
    h('section',{},h('h2',{},'Hörbücher aus Audible'),h('p',{class:'muted'},'Öffne in Audible „Bibliothek“ › „Hörbücher“ und mache beim Scrollen Bildschirmfotos, die sich etwas überlappen. Wähle sie dann hier aus. Bei vorhandenen Hörbüchern ergänzt die App fehlende Titelbilder und den Lesestatus.'),h('input',{type:'file',id:'audiblefotos',class:'hide',accept:'image/*',multiple:true,onchange:e=>{const f=[...e.target.files];e.target.value='';if(f.length)importAudible(f)}}),h('label',{class:'btn',for:'audiblefotos'},'Bildschirmfotos wählen'),audOffen().length>0&&h('button',{onclick:audNachtragen},'Gekürzte Titel ergänzen ('+audOffen().length+')'))];
}
async function startScan(){const r=await scanCamera();if(r?.isbns)await gotIsbns(r.isbns);else if(r?.foto)await isbnPhoto(r.foto)}
async function isbnPhoto(file){
  const r=await working('Foto wird geprüft …',async()=>{const c=await fileToCanvas(file,3200);return {c,isbns:await isbnsFromCanvas(c,busy)}});
  if(!r)return;if(r.isbns.length)return gotIsbns(r.isbns);
  const a=await ask('Keine ISBN gefunden','Fotografiere näher und gerade, oder erfasse das Buch ohne ISBN.',[['Ohne ISBN weiter','ohne','main'],['Schließen',null]]);
  if(a==='ohne')await noIsbnCanvas(r.c);
}
// Kleben mehrere Strichcodes am Buch, zählt jener, zu dem es Buchdaten gibt. Sonst entscheidet der Nutzer.
async function pickIsbn(isbns){
  if(isbns.length<2)return {isbn:isbns[0]||''};
  const l=await working('Mehrere Strichcodes werden geprüft …',()=>Promise.all(isbns.slice(0,4).map(async isbn=>({isbn,daten:await lookupIsbn(isbn)}))));
  const ok=l?.filter(x=>x.daten.status==='ok')||[];if(ok.length===1)return ok[0];
  const wahl=ok.length?ok:isbns.map(isbn=>({isbn}));
  return await ask('Mehrere Strichcodes gefunden','Welcher gehört zum Buch? Aufkleber tragen oft eine eigene Nummer, die ISBN ist meist direkt aufgedruckt.',[...wahl.map(x=>[x.isbn+(x.daten?.daten?': '+x.daten.daten.titel:''),x]),['Abbrechen',null]])||{isbn:''};
}
async function gotIsbns(isbns){const x=await pickIsbn(isbns);if(x.isbn)await gotIsbn(x.isbn,x.daten)}
async function gotIsbn(isbn,fertig){
  const da=live('exemplare').filter(e=>e.isbn===isbn);
  if(da.length){
    const t=get('titel',da[0].titelId),a=await ask('Schon vorhanden',[t.titel,'Ort: '+(da.map(e=>pathOf(e.ortId)||'ohne Ort').join(' · '))],[['Buch anzeigen','zeigen','main'],['Weiteres Exemplar anlegen','neu'],['Abbrechen',null]]);
    if(a==='zeigen')go('#/buch/'+t.id);
    if(a==='neu')openDraft({t:{...t},titelId:t.id,e:{...blankE(),isbn,verlag:da[0].verlag,jahr:da[0].jahr,umfang:da[0].umfang,bildId:da[0].bildId},scan:true});
    return;
  }
  const r=await working('Buchdaten werden geladen …',async()=>{const l=fertig||await lookupIsbn(isbn);let bild=null;if(l.cover)try{bild=await blobToImage(l.cover,'Open Library')}catch{}return {...l,bild}});
  if(!r)return;
  openDraft({t:{...blankT(),...(r.daten?pickT(r.daten):{})},e:{...blankE(),isbn,...(r.daten?pickE(r.daten):{})},bild:r.bild,scan:true,
    hinweis:r.status==='offline'?'Keine Verbindung. Du kannst das Buch jetzt speichern und die Daten später laden.':r.status==='none'?'Zur Nummer '+isbn+' wurden keine Daten gefunden. Klebt ein Aufkleber am Buch, suche den aufgedruckten Strichcode. Sonst trage den Titel ein.':r.bild?'':'Es gibt kein Titelbild. Nimm eines auf oder wähle es aus der Galerie.'});
}
async function noIsbnPhoto(file){const c=await working('Foto wird geladen …',()=>fileToCanvas(file));if(c)await noIsbnCanvas(c)}
async function noIsbnCanvas(c){
  const cut=await cropDialog(c);if(!cut)return;
  const bild=await working('Bild wird gespeichert …',()=>canvasToImage(cut,'Eigenes Foto'));if(!bild)return;
  const text=await working('Text wird gelesen …',()=>ocr(draw(cut,cut.width,cut.height,2000),busy,true));
  const isbn=text&&findIsbn(text.text);
  if(isbn&&await ask('ISBN gefunden','Auf dem Foto steht die ISBN '+isbn+'. Sollen die Buchdaten geladen werden?',[['Daten laden',true,'main'],['Ohne ISBN weiter',false]]))return gotIsbn(isbn);
  const p=text?.zeilen.length?await assignLines(text.zeilen):null;
  const t=blankT(),e=blankE();if(p)applyText(t,e,p);
  openDraft({t,e,bild,ohneIsbn:true,hinweis:p?'':'Es wurde kein brauchbarer Text gewählt. Trage den Titel ein oder füge unten ein weiteres Foto hinzu, zum Beispiel vom Buchrücken.'});
}
// Erkannte Zeilen den Feldern zuordnen
const ZIELE={titel:'Titel',autor:'Autor',untertitel:'Untertitel',verlag:'Verlag',notiz:'Notiz'};
function assignLines(zeilen,hinweis=''){
  return new Promise(done=>{
    let ziel='titel',out=null;const gross=Math.max(...zeilen.map(z=>z.h)),top=zeilen.filter(z=>(z.text.match(/\p{L}/gu)||[]).length>2||z.h>gross*.5).sort((a,b)=>b.h-a.h).slice(0,14).sort((a,b)=>a.y-b.y),wahl={},val={},feld={},tabs={};
    for(const [k,t] of Object.entries(ZIELE)){wahl[k]=[];val[k]=h('input',{'aria-label':t,placeholder:t});feld[k]=field(t,val[k]);tabs[k]=h('button',{type:'button',onclick:()=>{ziel=k;paint()}},t)}
    const btns=top.map(z=>h('button',{type:'button',onclick:()=>{const da=wahl[ziel].includes(z);for(const k in wahl)if(wahl[k].includes(z)){wahl[k]=wahl[k].filter(x=>x!==z);fuell(k)}if(!da){wahl[ziel].push(z);fuell(ziel)}paint()}},z.text));
    const fuell=k=>{val[k].value=wahl[k].map(x=>x.text).join(k==='autor'?'; ':' ')};
    // Titel und Autor sind immer zu sehen, die anderen Felder nur bei Bedarf.
    const paint=()=>{for(const k in tabs){tabs[k].setAttribute('aria-pressed',k===ziel);feld[k].hidden=!(k==='titel'||k==='autor'||k===ziel||val[k].value)}btns.forEach((b,i)=>b.setAttribute('aria-pressed',wahl[ziel].includes(top[i])))};
    paint();
    dialog('Text zuordnen',[hinweis&&h('p',{class:'hinweis'},hinweis),h('p',{class:'muted'},'Wähle ein Feld und tippe die passenden Zeilen an. Lesefehler kannst du gleich ausbessern.'),h('div',{class:'chips'},Object.values(tabs)),h('div',{class:'lines',style:'margin-top:10px'},btns),Object.values(feld)],
      [['Übernehmen',()=>{out=Object.fromEntries(Object.keys(ZIELE).map(k=>[k,val[k].value.trim()]))},'main'],['Nichts übernehmen',()=>{}]],()=>done(out&&Object.values(out).some(Boolean)?out:null));
  });
}
// Nur ausgefüllte Felder ändern, Notizen anhängen.
function applyText(t,e,p){
  for(const k of ['titel','untertitel'])if(p[k])t[k]=p[k];
  if(p.autor)t.autoren=splitList(p.autor);if(p.verlag)e.verlag=p.verlag;if(p.notiz)t.notiz=[t.notiz,p.notiz].filter(Boolean).join('\n');
}
/* Weitere Fotos: Buchrücken, Rückseite, Titelseite */
const fotoUrl=async f=>f.bild?f.url||=URL.createObjectURL(new Blob([f.bild.daten],{type:f.bild.typ})):imageUrl(f.bildId);
const fotosOf=d=>d.fotos||=(d.e.fotos||[]).map(f=>({...f}));
async function addPhoto(file){
  const d=draft;loadZxing();const c=await working('Foto wird geladen …',()=>fileToCanvas(file,3200)),cut=c&&await cropDialog(c,3200);if(!cut||draft!==d)return;
  const bild=await working('Bild wird gespeichert …',()=>canvasToImage(cut,'Eigenes Foto',1800));if(!bild)return;
  const l=fotosOf(d),art=['ruecken','hinten','titelseite'].find(k=>!l.some(f=>f.art===k))||'weiteres',f={bildId:bild.id,art:Math.max(cut.width,cut.height)>3*Math.min(cut.width,cut.height)?'ruecken':art==='ruecken'?'hinten':art,bild};
  l.push(f);render(true);
  if(!d.e.isbn)await photoText(cut);
}
async function readPhoto(f){
  const c=await working('Foto wird geladen …',async()=>{const b=f.bild||await loadImage(f.bildId);if(!b?.daten)throw Error('Das Foto ist nicht vorhanden.');return fileToCanvas(new Blob([b.daten],{type:b.typ}))});
  if(c)await photoText(c);
}
// Weicht der Titel zur ISBN ab, war womöglich das falsche Buch offen.
function otherTitle(a,b){const k=s=>fold(s).replace(/[^\p{L}\p{N}]/gu,'');a=k(a);b=k(b);return !!a&&!!b&&!a.includes(b)&&!b.includes(a)}
// Aus dem weiteren Exemplar ein eigenes Buch machen. Fotos, Ort und ISBN bleiben.
function detach(d){
  const alt=d.titelId&&copiesOf(d.titelId).some(x=>x.bildId&&x.bildId===d.e.bildId);d.titelId='';d.t=blankT();
  Object.assign(d.e,pickE({}));if(alt)d.e.bildId='';
}
// Bereits Eingetragenes bleibt stehen, nur leere Felder werden ergänzt. Ausnahme: Die ISBN gehört zu einem anderen Titel.
async function fillFrom(l,d){
  let n=0;
  if(l.daten&&otherTitle(d.t.titel,l.daten.titel)){
    const kopie=d.neu&&d.titelId,a=await ask('Anderer Titel',['Die ISBN gehört zu „'+l.daten.titel+'“'+(l.daten.autoren?.length?' von '+namen(l.daten.autoren):'')+'. Eingetragen ist „'+d.t.titel+'“.'],[[kopie?'Als neues Buch erfassen':'Angaben ersetzen','ersetzen','main'],['Titel behalten, nur Leeres ergänzen','leer']]);
    if(a==='ersetzen'){
      if(kopie)detach(d);
      for(const [o,neu] of [[d.t,pickT(l.daten)],[d.e,pickE(l.daten)]])for(const k in neu)if(k!=='genre'||neu.genre.length)o[k]=neu[k];
      if(l.cover&&!d.bild&&!d.e.bildId){d.bild=await blobToImage(l.cover,'Open Library').catch(()=>null);d.bildUrl=null}
      d.hinweis='Die Angaben zur ISBN wurden übernommen. Prüfe sie.';return;
    }
  }
  const {t,e}=d;
  if(l.daten)for(const [o,neu] of [[t,pickT(l.daten)],[e,pickE(l.daten)]])for(const k in neu)if(neu[k]?.length&&!o[k]?.length){o[k]=neu[k];n++}
  if(l.cover&&!d.bild&&!e.bildId){d.bild=await blobToImage(l.cover,'Open Library').catch(()=>null);d.bildUrl=null}
  d.hinweis=l.daten?n?'Leere Felder wurden ergänzt. Prüfe die Angaben.':'Die Buchdaten bringen nichts Neues, alle Felder sind schon ausgefüllt.':l.status==='offline'?'Keine Verbindung zu den Buchdatenbanken. Die ISBN ist eingetragen, lade die Daten später.':'Zur Nummer '+e.isbn+' wurden keine Daten gefunden. Prüfe die ISBN, oder suche mit Titel und Autor.';
}
async function loadForIsbn(){
  const d=draft,i=normalizeIsbn(d.e.isbn);if(!i){toast('Trage zuerst eine gültige ISBN ein.');return}
  d.e.isbn=i;const l=await working('Buchdaten werden geladen …',()=>lookupIsbn(i));if(!l||draft!==d)return;
  await fillFrom(l,d);render(true);toast(d.hinweis);
}
// Strichcodes und Text eines Fotos auswerten und in das offene Formular übernehmen.
async function photoText(c){
  const d=draft,{t,e}=d;
  const nimm=async x=>{
    if(!x.isbn||x.isbn===normalizeIsbn(e.isbn))return false;
    const da=live('exemplare').some(y=>y.isbn===x.isbn&&y.id!==d.exemplarId);
    if(!await ask('ISBN gefunden',['Auf dem Foto steht die ISBN '+x.isbn+(e.isbn?'. Eingetragen ist bisher '+e.isbn+'. Soll sie ersetzt und leere Felder ergänzt werden?':'. Sollen die Buchdaten dazu geladen werden?')+' Deine Fotos bleiben erhalten.',...(da?['Ein Buch mit dieser ISBN ist schon erfasst.']:[])],[[e.isbn?'Ersetzen und laden':'Daten laden',true,'main'],['Nein',false]]))return false;
    const l=x.daten||await working('Buchdaten werden geladen …',()=>lookupIsbn(x.isbn));if(!l||draft!==d)return true;
    e.isbn=x.isbn;await fillFrom(l,d);render(true);toast(d.hinweis);return true;
  };
  const codes=await working('Strichcode wird gesucht …',()=>codesFromCanvas(c));if(!codes||draft!==d)return;
  if(codes.length&&await nimm(await pickIsbn(codes)))return;
  const r=await working('Text wird gelesen …',async()=>{const o=await ocrGedreht(c,busy);return {...o,isbn:codes.length?'':findIsbn(o.text)||(Math.max(c.width,c.height)<2.2*Math.min(c.width,c.height)?await printedIsbn(c,busy):'')}});if(!r||draft!==d)return;
  if(await nimm({isbn:r.isbn}))return;
  const ohne=codes.length||r.isbn||e.isbn?'':'Auf diesem Foto wurde keine ISBN gefunden.';
  if(!r.zeilen.length){toast(ohne||'Auf dem Foto wurde kein Text erkannt.');return}
  const p=await assignLines(r.zeilen,ohne&&ohne+' Steht eine drauf, fotografiere sie näher. Sonst sieh vorne im Buch bei Verlag und Copyright nach. Buchclub-Ausgaben haben oft keine ISBN.');if(p&&draft===d){applyText(t,e,p);d.hinweis='';render(true)}
}
// Unveränderte Namen behalten ihre gespeicherte Form, damit der Nachname sicher bekannt bleibt.
function autorFeld(t){const alt=[...(t.autoren||[])];return h('input',{value:namen(alt),oninput:e=>{t.autoren=splitList(e.target.value).map(n=>alt.find(a=>nameVor(a)===n)||n)}})}
function photoSection(){
  const l=fotosOf(draft);
  return h('section',{},h('h2',{},'Weitere Fotos'),h('p',{class:'muted small'},'Zum Beispiel Buchrücken, Rückseite oder Titelseite. Text und ISBN darauf liest die App aus.'),
    l.map(f=>{const bild=h('button',{type:'button',class:'thumb','aria-label':FOTO[f.art]+' groß anzeigen',onclick:()=>showPhoto(f)});fotoUrl(f).then(u=>u&&bild.replaceChildren(h('img',{src:u,alt:''})));
      return h('div',{class:'foto'},bild,h('div',{},h('select',{'aria-label':'Art des Fotos',value:f.art,onchange:ev=>{f.art=ev.target.value}},Object.entries(FOTO).map(([k,v])=>h('option',{value:k},v))),
        h('div',{class:'two'},h('button',{type:'button',onclick:()=>readPhoto(f)},'Text lesen'),h('button',{type:'button',class:'danger',onclick:()=>{if(f.url)URL.revokeObjectURL(f.url);l.splice(l.indexOf(f),1);render(true)}},'Entfernen'))))}),
    photoButtons(addPhoto,'Foto hinzufügen','Aus Galerie'));
}
async function showPhoto(f){const u=await fotoUrl(f);if(u)dialog(FOTO[f.art]||'Foto',h('img',{src:u,alt:FOTO[f.art]||'Foto',class:'gross'}),[['Schließen',()=>{}]]);else toast('Das Foto ist nicht vorhanden.')}
const splitList=(s,re=/;/)=>s.split(re).map(x=>x.trim()).filter(Boolean);

/* Formular */
function personSelect(value,leer,fn){
  const s=h('select',{onchange:async()=>{if(s.value!=='+'){fn(s.value);return}s.value=value||'';const p=await personDialog();if(p){fill(p.id);fn(p.id)}}});
  const fill=v=>{value=v;s.replaceChildren(h('option',{value:''},leer),...live('personen').sort((a,b)=>a.name.localeCompare(b.name,'de')).map(p=>h('option',{value:p.id},p.name)),h('option',{value:'+'},'Neue Person …'));s.value=v||''};
  fill(value);return s;
}
function viewForm(){
  if(!draft){location.replace('#/neu');return []}
  const {t,e}=draft,inp=(o,k,x={})=>h('input',{value:o[k]||'',autocomplete:'off',oninput:ev=>{o[k]=ev.target.value},...x}),lst=(o,k,re)=>h('input',{value:(o[k]||[]).join('; '),autocomplete:'off',oninput:ev=>{o[k]=splitList(ev.target.value,re)}});
  const cover=h('div',{class:'thumb big'},'?');
  if(draft.bild)cover.replaceChildren(h('img',{alt:'Titelbild',src:draft.bildUrl||=URL.createObjectURL(new Blob([draft.bild.daten],{type:draft.bild.typ}))}));else if(e.bildId)imageUrl(e.bildId).then(u=>u&&cover.replaceChildren(h('img',{alt:'Titelbild',src:u})));else cover.textContent='Kein Bild',cover.style.fontSize='calc(14px*var(--z))';
  const hasPic=draft.bild||e.bildId;
  const setPic=async f=>{const c=await working('Bild wird geladen …',()=>fileToCanvas(f)),cut=c&&await cropDialog(c);if(!cut)return;const b=await working('Bild wird verkleinert …',()=>canvasToImage(cut,'Eigenes Foto'));if(b){draft.bild=b;draft.bildUrl=null;draft.hinweis='';render(true)}};
  const genreBox=h('div',{class:'chips'}),paintG=()=>{const all=[...new Set([...(t.genre||[]),...GENRES,...live('titel').flatMap(x=>x.genre||[])])];genreBox.replaceChildren(...all.map(g=>h('button',{type:'button','aria-pressed':String(!!t.genre?.includes(g)),onclick:()=>{t.genre=t.genre?.includes(g)?t.genre.filter(x=>x!==g):[...(t.genre||[]),g];paintG()}},g)),h('button',{type:'button',onclick:async()=>{const g=await promptText('Neues Genre','Bezeichnung');if(g){t.genre=[...new Set([...(t.genre||[]),g])];paintG()}}},'+ Neues Genre'))};paintG();
  const submit=async weiter=>{if(await saveDraft())if(weiter){go('#/neu');startScan()}};
  return [h('h1',{},draft.neu?draft.titelId?'Zweites Exemplar':'Neues Buch':'Buch bearbeiten'),draft.hinweis&&h('section',{},h('p',{style:'margin:0'},draft.hinweis)),
    draft.neu&&draft.titelId&&h('section',{},h('p',{},'Du erfasst „'+(get('titel',draft.titelId)?.titel||t.titel)+'“ ein zweites Mal, etwa als andere Ausgabe oder Hörbuch.'),h('button',{type:'button',onclick:()=>{detach(draft);draft.hinweis='';render(true)}},'Nein, das ist ein anderes Buch')),
    h('form',{onsubmit:ev=>{ev.preventDefault();submit(false)}},
    h('section',{},h('div',{class:'head'},cover,h('div',{},h('h2',{},'Titelbild'),h('p',{class:'muted small'},hasPic?'Du kannst es jederzeit ersetzen.':'Foto vom Umschlag aufnehmen oder aus der Galerie wählen.'))),photoButtons(setPic),hasPic&&h('button',{type:'button',onclick:()=>{draft.bild=null;draft.bildUrl=null;e.bildId='';render(true)}},'Bild entfernen')),
    photoSection(),
    h('section',{},field('Titel',inp(t,'titel',{required:true})),field('Untertitel',inp(t,'untertitel')),field('Autoren (mit ; trennen)',autorFeld(t)),
      field('ISBN',inp(e,'isbn')),h('button',{type:'button',onclick:loadForIsbn},'Buchdaten zur ISBN laden'),
      h('button',{type:'button',onclick:()=>searchDialog(t,e)},'Mit Titel und Autor suchen')),
    h('section',{},field('Art',h('select',{value:e.art,onchange:ev=>{e.art=ev.target.value}},Object.entries(ARTEN).map(([k,v])=>h('option',{value:k},v)))),field('Ort',h('select',{value:get('orte',e.ortId)?e.ortId:'',onchange:ev=>{e.ortId=ev.target.value}},placeOptions('Kein Ort'))),
      field('Eigentümer',personSelect(e.eigentuemerId,'Haushalt',v=>{e.eigentuemerId=v})),h('p',{class:'f muted small',style:'margin:14px 0 0'},'Genre'),genreBox),
    h('section',{},h('details',{style:'margin:0'},h('summary',{},'Weitere Angaben'),h('div',{class:'two'},field('Verlag',inp(e,'verlag')),field('Jahr',inp(e,'jahr',{inputmode:'numeric'})),field('Seiten oder Dauer',inp(e,'umfang')),field('Sprache',inp(t,'sprache')),field('Reihe',inp(t,'reihe')),field('Band',inp(t,'band'))),
      field('Zustand',inp(e,'zustand')),field('Schlagwörter (mit ; trennen)',lst(t,'schlagwoerter',/;/)),field('Notiz',h('textarea',{oninput:ev=>{t.notiz=ev.target.value}},t.notiz||'')),h('label',{class:'check'},h('input',{type:'checkbox',checked:!!e.freigabe,onchange:ev=>{e.freigabe=ev.target.checked}}),'Später für andere Nutzer freigeben'))),
    h('button',{class:'main'},'Speichern'),draft.scan&&h('button',{type:'button',onclick:()=>submit(true)},'Speichern und weiter scannen'),h('button',{type:'button',onclick:()=>{const id=draft.neu?'':draft.titelId;draft=null;go(id?'#/buch/'+id:'#/neu')}},'Abbrechen'))];
}
function promptText(title,label,value=''){return new Promise(ok=>{let out='';const i=h('input',{value});dialog(title,[field(label,i)],[['Speichern',()=>{out=i.value.trim();if(!out){toast('Bitte etwas eingeben.');return false}},'main'],['Abbrechen',()=>{out=''}]],()=>ok(out))})}
function searchDialog(t,e){
  const ti=h('input',{value:t.titel}),au=h('input',{value:namen(t.autoren)}),ja=h('input',{value:e.jahr||'',inputmode:'numeric',placeholder:'z. B. 1965'}),res=h('div',{class:'lines',style:'margin-top:12px'});
  const d=dialog('Nationalbibliothek durchsuchen',[field('Titel',ti),field('Autor',au),field('Erscheinungsjahr (optional)',ja),res],[['Suchen',async()=>{
    res.replaceChildren(h('p',{class:'muted'},'Suche läuft …'));
    let l;try{l=await dnbSearch(ti.value,au.value,ja.value.trim())}catch{res.replaceChildren(h('p',{class:'err'},'Die Nationalbibliothek ist gerade nicht erreichbar.'));return false}
    res.replaceChildren(...(l.length?l.map(x=>h('button',{type:'button',onclick:()=>{Object.assign(t,pickT(x));Object.assign(e,pickE(x));d.close();draft.hinweis='Prüfe die übernommenen Angaben.';render(true)}},h('strong',{},x.titel),h('br'),[namen(x.autoren),x.verlag,x.jahr].filter(Boolean).join(', '))):[h('p',{},'Nichts gefunden. Weniger Wörter oder kein Jahr helfen oft.')]));return false},'main'],['Schließen',()=>{}]]);
}
async function saveDraft(){
  const {t,e}=draft;t.titel=t.titel.trim();if(!t.titel){toast('Trage zuerst einen Titel ein.');return false}
  if(e.isbn){const i=normalizeIsbn(e.isbn);if(!i){toast('Die ISBN ist nicht gültig. Korrigiere sie oder lass das Feld leer.');return false}e.isbn=i}
  if(draft.neu&&!draft.titelId){
    const same=live('titel').find(x=>fold(x.titel)===fold(t.titel)&&fold(nameSort(x.autoren?.[0]))===fold(nameSort(t.autoren?.[0])));
    if(same){const a=await ask('Titel schon vorhanden','„'+same.titel+'“ ist bereits erfasst. Ist das ein weiteres Exemplar, etwa eine andere Ausgabe oder ein Hörbuch?',[['Weiteres Exemplar','ja','main'],['Eigener Titel','nein'],['Abbrechen',null]]);if(!a)return false;if(a==='ja'){draft.titelId=same.id;Object.assign(t,{...same})}}
  }
  const tid=draft.titelId||uid(),ops=[],ex={...e,id:draft.exemplarId||uid(),titelId:tid,erfasst:e.erfasst||new Date().toISOString()};
  if(draft.bild){ops.push(['bilder',draft.bild]);ex.bildId=draft.bild.id}
  if(draft.fotos){ex.fotos=draft.fotos.map(({bildId,art})=>({bildId,art}));for(const f of draft.fotos)if(f.bild)ops.push(['bilder',f.bild])}
  // Neu im Fach: ans rechte Ende
  if(mitPlatz(ex.ortId)&&get('exemplare',ex.id)?.ortId!==ex.ortId){const l=fachFolge(ex.ortId).filter(x=>x.id!==ex.id);ops.push(...folgeOps(l));ex.platz=l.length+1}
  ops.push(['titel',{...t,id:tid}],['exemplare',ex]);
  const ok=await working('Wird gespeichert …',()=>save(ops));if(!ok){return false}
  if(draft.bildUrl)URL.revokeObjectURL(draft.bildUrl);for(const f of draft.fotos||[])if(f.url)URL.revokeObjectURL(f.url);
  draft=null;toast('„'+t.titel+'“ gespeichert.');go('#/buch/'+tid);return true;
}

/* Buchseite */
function viewBook(id){
  const t=get('titel',id);if(!t)return [h('h1',{},'Buch nicht gefunden'),h('a',{class:'btn',href:'#/'},'Zur Liste')];
  const ex=copiesOf(id),le=readsOf(id),row=(k,v)=>v?[h('dt',{},k),h('dd',{},v)]:[];
  return [h('div',{class:'head'},thumb(ex.find(e=>e.bildId)?.bildId,t.titel,true),h('div',{},h('h1',{style:'font-size:calc(23px*var(--z));margin-bottom:6px'},t.titel),t.untertitel&&h('p',{},t.untertitel),h('p',{class:'muted'},namen(t.autoren)),t.genre?.length?h('p',{class:'small'},t.genre.join(', ')):null)),
    ...ex.map(e=>h('section',{},h('h2',{},ARTEN[e.art]+(ex.length>1&&e.jahr?' ('+e.jahr+')':'')),h('dl',{},row('Ort',get('orte',e.ortId)&&get('orte',e.ortId).art!=='digital'?h('a',{href:'#/ort/'+e.ortId},pathOf(e.ortId)):pathOf(e.ortId)||'ohne Ort'),row('Eigentümer',get('personen',e.eigentuemerId)?.name),row('Verlag',[e.verlag,e.jahr].filter(Boolean).join(', ')),row('Umfang',e.umfang),row('ISBN',e.isbn),row('Zustand',e.zustand)),
      e.fotos?.length?h('div',{class:'fotos'},e.fotos.map(f=>{const b=h('button',{class:'thumb','aria-label':FOTO[f.art]+' groß anzeigen',onclick:()=>showPhoto(f)});imageUrl(f.bildId).then(u=>u&&b.replaceChildren(h('img',{src:u,alt:''})));return h('div',{},b,h('span',{},FOTO[f.art]))})):null,
      h('div',{class:'two'},h('button',{onclick:()=>{draft={neu:false,titelId:id,exemplarId:e.id,t:{...t,autoren:[...(t.autoren||[])]},e:{...e},bild:null};go('#/form')}},'Bearbeiten'),h('button',{onclick:()=>moveDialog(e)},'Umstellen')))),
    h('section',{},h('h2',{},'Gelesen'),le.length?h('ul',{class:'list',style:'margin:0'},le.map(l=>h('li',{},h('div',{class:'place',style:'border:0'},h('p',{style:'flex:1;margin:10px 0'},(get('personen',l.personId)?.name||'Unbekannt')+': '+STATUS[l.status]+(l.datum?', '+fmt(l.datum):'')+(l.bewertung?', '+l.bewertung+' von 5 Sternen':'')),h('button',{onclick:()=>readDialog(id,l)},'Ändern'))))):h('p',{class:'muted'},'Nichts eingetragen.'),h('button',{onclick:()=>readDialog(id)},'Lesen eintragen')),
    (t.reihe||t.schlagwoerter?.length||t.notiz||t.sprache)&&h('section',{},h('dl',{},row('Reihe',[t.reihe,t.band].filter(Boolean).join(', ')),row('Sprache',SPRACHEN[t.sprache]||t.sprache),row('Schlagwörter',t.schlagwoerter?.join(', ')),row('Notiz',t.notiz))),
    h('button',{onclick:()=>openDraft({t:{...t},titelId:id})},'Weiteres Exemplar erfassen'),h('button',{class:'danger',onclick:()=>deleteBook(t,ex)},'Löschen')];
}
function moveDialog(e){const s=h('select',{value:get('orte',e.ortId)?e.ortId:''},placeOptions('Kein Ort')),p=h('select',{}),pf=field('Steht dort',p);
  const zeig=()=>{const l=mitPlatz(s.value)?fachFolge(s.value):[],i=l.findIndex(x=>x.id===e.id),rest=l.filter(x=>x.id!==e.id);pf.hidden=!rest.length;p.replaceChildren(h('option',{value:0},'Ganz links'),...rest.map((x,k)=>h('option',{value:k+1},(k===rest.length-1?'Ganz rechts, nach „':'Nach „')+(get('titel',x.titelId)?.titel||'?')+'“')));p.value=String(i<0?rest.length:i)};s.onchange=zeig;zeig();
  dialog('Buch umstellen',[field('Ort',s),pf],[['Speichern',async()=>{const neu={...e,ortId:s.value};if(mitPlatz(s.value)){const l=fachFolge(s.value).filter(x=>x.id!==e.id);l.splice(Number(p.value),0,neu);const o=folgeOps(l);if(!o.some(x=>x[1].id===e.id))o.push(['exemplare',neu]);await save(o)}else{delete neu.platz;await save([['exemplare',neu]])}render()},'main'],['Abbrechen',()=>{}]])}
async function deleteBook(t,ex){
  let weg=ex;
  if(ex.length>1){const a=await ask('Was soll gelöscht werden?',t.titel,[...ex.map(e=>[ARTEN[e.art]+': '+(pathOf(e.ortId)||'ohne Ort')+(e.jahr?' ('+e.jahr+')':''),e.id]),['Alles','alles','danger'],['Abbrechen',null]]);if(!a)return;if(a!=='alles')weg=ex.filter(e=>e.id===a)}
  if(!await ask('Wirklich löschen?','„'+t.titel+'“ wird '+(weg.length<ex.length?'als dieses Exemplar':'mit allen Leseangaben')+' gelöscht. Vorher legt die App eine interne Sicherung an.',[['Löschen',true,'danger'],['Abbrechen',null]]))return;
  await working('Wird gelöscht …',async()=>{await internalBackup('Vor Löschen');await save([...weg.map(e=>['exemplare',gone(e)]),...(weg.length<ex.length?[]:[['titel',gone(t)],...readsOf(t.id).map(l=>['lesungen',gone(l)])])])});
  if(get('titel',t.id))render();else go('#/');
}
function readDialog(titelId,l){
  let person=l?.personId||META.leser||'';const st=h('select',{value:l?.status||'gelesen'},h('option',{value:''},'Nichts eingetragen'),Object.entries(STATUS).map(([k,v])=>h('option',{value:k},v)));
  const jahr=h('input',{inputmode:'numeric',maxlength:4,placeholder:'z. B. '+new Date().getFullYear(),value:l?.datum?.slice(0,4)||''}),tag=h('input',{type:'date',value:l?.datum?.length===10?l.datum:'',onchange:()=>{if(tag.value)jahr.value=tag.value.slice(0,4)}});
  const sterne=h('select',{value:String(l?.bewertung||'')},h('option',{value:''},'Keine Bewertung'),[1,2,3,4,5].map(n=>h('option',{value:n},n+' von 5')));
  if(!get('personen',person))person='';
  // Jahr und Bewertung passen nur, wenn gelesen wurde oder wird.
  const mehr=h('div',{},h('div',{class:'two'},field('Jahr (optional)',jahr),field('Genaues Datum',tag)),field('Bewertung (optional)',sterne)),zeig=()=>{mehr.hidden=!st.value||st.value==='nicht'};st.onchange=zeig;zeig();
  dialog(l?'Leseangabe ändern':'Lesen eintragen',[field('Person',personSelect(person,'Bitte wählen',v=>{person=v})),field('Status',st),mehr],[
    ['Speichern',async()=>{if(!st.value){if(l){await save([['lesungen',gone(l)]]);render()}return}
      if(!person){toast('Wähle zuerst eine Person.');return false}const nicht=st.value==='nicht',andere=readsOf(titelId).filter(x=>x.personId===person&&x.id!==l?.id);
      if(nicht&&andere.length){toast('Für '+get('personen',person).name+' gibt es schon einen Eintrag. Ändere diesen.');return false}
      const j=nicht?'':jahr.value.trim();if(j&&!/^\d{4}$/.test(j)){toast('Das Jahr braucht vier Ziffern.');return false}
      const datum=j&&tag.value.startsWith(j)?tag.value:j,alt=l||andere.find(x=>x.status==='nicht');await save([['lesungen',{...(alt||{}),titelId,personId:person,status:st.value,datum,bewertung:nicht?0:Number(sterne.value)||0}]]);await setMeta('leser',person);render()},'main'],
    ...(l?[['Eintrag löschen',async()=>{await save([['lesungen',gone(l)]]);render()},'danger']]:[]),['Abbrechen',()=>{}]]);
}

/* Reihenfolge ändern wie am iPhone: lange drücken, dann ziehen. */
// Ein li seiner Liste beweglich machen. darf(nachbar) begrenzt den Bereich, fertig läuft nach dem Loslassen an neuer Stelle.
function ziehbar(li,name,fertig,darf=()=>true){
  const vor=()=>{const v=li.previousElementSibling;return v&&darf(v)?v:null},nach=()=>{const n=li.nextElementSibling;return n&&darf(n)?n:null};
  // Verschoben werden die Nachbarn, nicht das gezogene Element: sonst verliert der Browser den Finger.
  const hoch=()=>{const v=vor();v&&li.after(v);return !!v},runter=()=>{const n=nach();n&&li.before(n);return !!n};
  let warte=0,x0=0,y0=0,y=0,griff=0,start=null,zug=false;
  const lage=()=>{li.style.transform='';li.style.transform='translateY('+(y-griff-li.getBoundingClientRect().top)+'px) scale(1.02)'};
  const pruef=()=>{
    for(let i=0;i<99;i++){const v=vor()?.getBoundingClientRect(),n=nach()?.getBoundingClientRect(),oben=y-griff;
      // Getauscht wird, wenn die Kante die Mitte des Nachbarn erreicht
      if(v&&oben<v.top+v.height/2&&hoch())continue;if(n&&oben+li.offsetHeight>n.top+n.height/2&&runter())continue;break}lage()};
  // Am oberen und unteren Rand mitlaufen
  const roll=()=>{if(!zug)return;const box=li.closest('.fachliste'),r=box?.getBoundingClientRect(),d=y<(r?r.top+50:110)?-9:y>(r?r.bottom-50:innerHeight-130)?9:0;if(d&&Math.abs(y-y0)>8){(box||window).scrollBy(0,d);pruef()}requestAnimationFrame(roll)};
  const halt=()=>{clearTimeout(warte);warte=0};
  const an=(x,yy)=>{halt();x0=x;y0=y=yy;warte=setTimeout(()=>{warte=0;zug=true;start=li.previousElementSibling;griff=y-li.getBoundingClientRect().top;li.classList.add('zieht');getSelection()?.removeAllRanges();lage();navigator.vibrate?.(12);requestAnimationFrame(roll)},380)};
  // true, solange gezogen wird. Bewegt sich der Finger vorher, ist es Scrollen.
  const zu=(x,yy)=>{if(zug){y=yy;pruef();return true}if(warte&&Math.hypot(x-x0,yy-y0)>9)halt();return false};
  const ab=()=>{halt();if(!zug)return false;zug=false;li.classList.remove('zieht');li.style.transform='';if(li.previousElementSibling!==start)fertig();
    const stopp=e=>{e.preventDefault();e.stopPropagation()};addEventListener('click',stopp,{capture:true,once:true});setTimeout(()=>removeEventListener('click',stopp,{capture:true}),60);return true};
  // Innen liegende Listen zuerst: ein Fach zieht nicht gleich den ganzen Schrank
  li.addEventListener('touchstart',e=>{if(e.zieh)return;e.zieh=true;if(e.touches.length>1)return ab();an(e.touches[0].clientX,e.touches[0].clientY)},{passive:true});
  li.addEventListener('touchmove',e=>{if((warte||zug)&&zu(e.touches[0].clientX,e.touches[0].clientY)&&e.cancelable)e.preventDefault()},{passive:false});
  li.addEventListener('touchend',e=>{if(ab()&&e.cancelable)e.preventDefault()});li.addEventListener('touchcancel',ab);
  li.addEventListener('mousedown',e=>{if(e.zieh||e.button)return;e.zieh=true;an(e.clientX,e.clientY);const m=w=>zu(w.clientX,w.clientY),u=()=>{removeEventListener('mousemove',m);removeEventListener('mouseup',u);ab()};addEventListener('mousemove',m);addEventListener('mouseup',u)});
  li.addEventListener('contextmenu',e=>e.preventDefault());li.addEventListener('dragstart',e=>e.preventDefault());
  // Ersatz für die Tastatur
  li.addEventListener('keydown',e=>{const f=e.altKey&&{ArrowUp:hoch,ArrowDown:runter}[e.key];if(!f||e.zieh)return;e.zieh=true;e.preventDefault();const a=document.activeElement;if(f()){fertig();a?.focus()}});
  li.classList.add('ziehbar');li.dataset.name=name;return li;
}
// Ein Buch im Fach an die Stelle setzen, an der es in der Liste jetzt steht. Ausgeblendete Bücher behalten ihren Platz.
async function buchPlatz(id,vorher,nachher){
  const e=get('exemplare',id);if(!e)return;const l=fachFolge(e.ortId).filter(x=>x.id!==id),v=l.findIndex(x=>x.id===vorher),n=l.findIndex(x=>x.id===nachher);
  l.splice(v>=0?v+1:n>=0?n:0,0,e);const o=folgeOps(l);if(o.length)await save(o);
}
/* Orte */
function viewPlaces(){
  const ex=live('exemplare'),n=id=>{const s=withChildren(id);return ex.filter(e=>s.has(e.ortId)).length},ohne=ex.filter(e=>!get('orte',e.ortId)).length;
  const next={raum:'Regal',regal:'Fach'};
  // Räume sind anfangs offen, Schränke zu. Was der Nutzer ändert, bleibt gemerkt.
  const auf=o=>META.orteOffen?.[o.id]??o.art==='raum',mitKind=live('orte').filter(o=>childrenOf(o.id).length),alleAuf=mitKind.every(auf);
  const klapp=async(l,an)=>{await setMeta('orteOffen',{...(META.orteOffen||{}),...Object.fromEntries(l.map(o=>[o.id,an]))});render(true)};
  const plus=(o,depth)=>h('div',{class:'place',style:'padding-left:'+(depth*12+28)+'px'},h('button',{class:'plus','aria-label':next[o.art]+' in '+o.name+' anlegen',onclick:()=>placeDialog(null,o)},'+ '+next[o.art]+' anlegen'));
  const zeile=(o,depth)=>{const k=childrenOf(o.id).length,offen=auf(o);return h('div',{class:'place',style:'padding-left:'+depth*12+'px'},k?h('button',{class:'klapp','aria-expanded':String(offen),'aria-label':o.name+(offen?' zuklappen':' aufklappen'),onclick:()=>klapp([o],!offen)},h('span',{},'›')):mitKind.length>0&&h('i',{class:'klapp'}),ortKnopf(o),
    h('a',{href:'#/',draggable:'false',onclick:()=>{F.ort=o.id;F.q='';listScroll=0}},h('strong',{style:depth?'font-weight:500':''},o.name),h('span',{class:'small ortlink'},plural(n(o.id),'Buch','Bücher')+(k&&!offen?' in '+plural(k,...(o.art==='raum'?['Schrank','Schränken']:['Fach','Fächern'])):'')+'\u00a0›')),h('button',{'aria-label':o.name+' bearbeiten',onclick:()=>placeDialog(o)},'Ändern'))};
  const liste=(eltern='',depth=0)=>{const ul=h('ul',{class:'ortliste'}),l=childrenOf(eltern),fertig=()=>save([...ul.children].flatMap((li,i)=>{const o=get('orte',li.dataset.id);return o&&o.reihenfolge!==i+1?[['orte',{...o,reihenfolge:i+1}]]:[]})).catch(e=>toast(e.message));
    ul.append(...l.map(o=>{const k=childrenOf(o.id).length,li=h('li',{'data-id':o.id},zeile(o,depth),k>0&&auf(o)&&liste(o.id,depth+1),next[o.art]&&(auf(o)||!k)&&plus(o,depth+1));return l.length>1?ziehbar(li,o.name,fertig):li}));return ul};
  return [h('h1',{},'Orte'),h('section',{},!live('orte').length&&h('p',{},'Lege zuerst einen Raum an, dann Regale und bei Bedarf Fächer. Für E-Books und Hörbücher gibt es digitale Orte.'),
    mitKind.length>1&&h('button',{class:'allesauf',onclick:()=>klapp(mitKind,!alleAuf)},alleAuf?'Alles zuklappen':'Alles aufklappen'),
    liste(),
    ohne>0&&h('div',{class:'place'},h('a',{href:'#/',onclick:()=>{F.ort='-';F.q=''}},'Ohne Ort',h('span',{class:'small ortlink'},plural(ohne,'Buch','Bücher')+' ansehen ›')))),
    live('orte').length>1&&h('p',{class:'muted small',style:'text-align:center'},'Zum Umordnen lange drücken und ziehen.'),h('button',{class:'main',onclick:()=>SW?go('#/schrank'):schrankNeu()},SW?'Schrank aus Fotos fortsetzen':'Schrank aus Fotos anlegen'),h('button',{onclick:()=>placeDialog(null,null,'raum')},'Raum anlegen'),h('button',{onclick:()=>placeDialog(null,null,'digital')},'Digitalen Ort anlegen')];
}
function placeDialog(o,eltern,art){
  art=o?.art||art||{raum:'regal',regal:'fach'}[eltern.art];
  const name=h('input',{value:o?.name||(eltern&&art==='fach'?'Fach '+(childrenOf(eltern.id).length+1):''),placeholder:{raum:'z. B. Wohnzimmer',regal:'z. B. Regal links',fach:'z. B. Fach 1',digital:'z. B. Tolino oder Audible'}[art]});
  const zahl=!o&&art==='regal'?h('input',{type:'number',min:0,max:40,value:0,inputmode:'numeric'}):null,upArt={regal:'raum',fach:'regal'}[art];
  const up=o&&upArt?h('select',{value:o.elternId},live('orte').filter(x=>x.art===upArt).sort(byOrder).map(x=>h('option',{value:x.id},pathOf(x.id)))):null;
  dialog(o?ORT[art]+' ändern':ORT[art]+' anlegen',[eltern&&h('p',{class:'muted'},'In: '+pathOf(eltern.id)),field('Name',name),up&&field('Gehört zu',up),zahl&&field('Anzahl der Fächer (von oben nach unten)',zahl)],[
    ['Speichern',async()=>{const nm=name.value.trim(),elternId=up?up.value:o?.elternId||eltern?.id||'';if(!nm){toast('Bitte einen Namen eingeben.');return false}
      if(childrenOf(elternId).some(x=>x.id!==o?.id&&fold(x.name)===fold(nm))){toast('Diesen Namen gibt es hier schon.');return false}
      const id=o?.id||uid(),ops=[['orte',{...(o||{}),id,name:nm,art,elternId,reihenfolge:o?.reihenfolge??childrenOf(elternId).reduce((m,x)=>Math.max(m,x.reihenfolge??0),0)+1}]];
      const k=Math.min(40,Math.max(0,Math.floor(Number(zahl?.value)||0)));for(let i=1;i<=k;i++)ops.push(['orte',{name:'Fach '+i,art:'fach',elternId:id,reihenfolge:i}]);
      await save(ops);if(!o&&elternId)await setMeta('orteOffen',{...(META.orteOffen||{}),[elternId]:true});render()},'main'],
    ...(o?.art==='digital'?[['Bild wählen',()=>{setTimeout(()=>ortBildDialog(get('orte',o.id)))}]]:[]),
    ...(o?[['Ort löschen',async()=>{
      const alle=withChildren(o.id),unter=[...alle].map(x=>get('orte',x)).filter(x=>x&&x.id!==o.id),drin=live('exemplare').filter(e=>alle.has(e.ortId)),ziel=get('orte',o.elternId);
      const nf=[o,...unter].reduce((n,x)=>n+(x.fotos?.length||0),0);if((drin.length||nf||unter.length)&&!await ask('„'+o.name+'“ löschen?',[unter.length&&plural(unter.length,'Ort darin wird','Orte darin werden')+' mitgelöscht: '+unter.slice(0,8).map(x=>x.name).join(', ')+(unter.length>8?' …':'')+'.',drin.length&&plural(drin.length,'Buch kommt','Bücher kommen')+(ziel?' zu „'+pathOf(ziel.id)+'“.':' zu „Ohne Ort“.'),nf&&plural(nf,'Foto wird','Fotos werden')+' entfernt.'].filter(Boolean),[['Löschen',true,'danger'],['Abbrechen',null]]))return false;
      if(nf||unter.length)await internalBackup('Vor Löschen');await save([...[o,...unter].map(x=>['orte',gone(x)]),...drin.map(e=>['exemplare',{...e,ortId:ziel?.id||''}])]);if(location.hash.startsWith('#/ort'))go('#/orte');else render()},'danger']]:[]),['Abbrechen',()=>{}]]);
}

/* Personen */
function personDialog(p){return new Promise(ok=>{let out=null;const n=h('input',{value:p?.name||''}),hh=h('input',{type:'checkbox',checked:p?.haushalt??true});
  dialog(p?'Person ändern':'Neue Person',[field('Name',n),h('label',{class:'check'},hh,'Gehört zum Haushalt')],[['Speichern',async()=>{const name=n.value.trim();if(!name){toast('Bitte einen Namen eingeben.');return false}if(live('personen').some(x=>x.id!==p?.id&&fold(x.name)===fold(name))){toast('Diese Person gibt es schon.');return false}[out]=await save([['personen',{...(p||{}),name,haushalt:hh.checked}]])},'main'],
    ...(p?[['Person löschen',async()=>{if(live('lesungen').some(l=>l.personId===p.id)||live('exemplare').some(e=>e.eigentuemerId===p.id)){toast('Zu dieser Person gibt es noch Bücher oder Leseangaben.');return false}await save([['personen',gone(p)]]);out=p},'danger']]:[]),['Abbrechen',()=>{}]],()=>ok(out))})}

/* Mehr */
function viewMore(){
  const intern=h('div',{class:'muted'},'Wird geladen …'),kopf=h('summary',{},'Interne Sicherungen'),platz=h('p',{class:'muted small'}),c=countData(snapshotData());
  internalList().then(l=>{kopf.textContent='Interne Sicherungen ('+l.length+')';intern.replaceChildren(...(l.length?l.map(s=>h('div',{class:'place'},h('div',{style:'flex:1;margin:8px 0'},h('p',{style:'margin:0;color:var(--ink)'},stamp(s.erstellt)),h('p',{class:'small',style:'margin:0'},s.anlass+' · '+plural(s.buecher,'Buch','Bücher'))),h('button',{onclick:()=>restore({kopf:s,data:JSON.parse(s.daten),bilder:[]},'interne Sicherung')},'Verwenden'))):['Noch keine vorhanden.']))}).catch(()=>{});
  navigator.storage?.estimate?.().then(e=>{platz.textContent='Belegter Speicher unter dieser Adresse: '+(e.usage/1048576).toFixed(1).replace('.',',')+' MB (samt App und Texterkennung).'}).catch(()=>{});
  const pick=h('input',{type:'file',id:'backupdatei',class:'hide',accept:'.json,application/json',onchange:async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const b=await working('Backup wird geprüft …',()=>readBackup(f));if(b)restore(b,'Backup')}});
  return [h('h1',{},'Mehr'),
    h('section',{},h('h2',{},'Backup'),h('p',{},'Letztes Backup: '+stamp(META.letztesBackup)+(META.offen?'. '+plural(META.offen,'Änderung ist','Änderungen sind')+' noch nicht gesichert.':'')),h('button',{class:'main',onclick:()=>makeBackup(true)},'Backup mit Bildern erstellen'),pick,h('div',{class:'two'},h('button',{onclick:()=>makeBackup(false)},'Ohne Bilder'),h('label',{class:'btn',for:'backupdatei'},'Zurückspielen')),h('p',{class:'muted small',style:'margin-top:10px'},'Speichere Backups außerhalb der App, zum Beispiel in iCloud Drive.'),
      h('details',{},kopf,h('p',{class:'muted small'},'Entstehen täglich sowie vor Löschen, Importieren, Zurückspielen und Updates. Sie schützen nicht, wenn die App oder ihre Daten entfernt werden.'),intern)),
    h('section',{},h('h2',{},'Bücherliste (CSV)'),h('p',{class:'muted small'},'Für Excel, Numbers oder andere Bücher-Apps. Ohne Fotos.'),h('input',{type:'file',id:'csvdatei',class:'hide',accept:'.csv,.txt,.tsv,text/csv,text/plain',onchange:e=>{const f=e.target.files[0];e.target.value='';if(f)importCsv(f)}}),h('div',{class:'two'},h('button',{onclick:exportCsv},'Exportieren'),h('label',{class:'btn',for:'csvdatei'},'Importieren'))),
    h('section',{},h('h2',{},'Personen'),live('personen').sort((a,b)=>a.name.localeCompare(b.name,'de')).map(p=>h('div',{class:'place'},h('p',{style:'flex:1;margin:10px 0'},p.name,!p.haushalt&&h('span',{class:'muted small'},' (nicht im Haushalt)')),h('button',{onclick:async()=>{if(await personDialog(p))render()}},'Ändern'))),h('button',{onclick:async()=>{if(await personDialog())render()}},'Person anlegen')),
    h('section',{},h('h2',{},'Darstellung'),h('div',{class:'two'},field('Farben',h('select',{value:ANSICHT.thema,onchange:e=>applyAnsicht({thema:e.target.value})},[['auto','Wie am Gerät'],['hell','Hell'],['dunkel','Dunkel']].map(([k,v])=>h('option',{value:k},v)))),field('Schriftgröße',h('select',{value:ANSICHT.schrift,onchange:e=>applyAnsicht({schrift:e.target.value})},[['normal','Normal'],['gross','Groß'],['sehrgross','Sehr groß']].map(([k,v])=>h('option',{value:k},v)))))),
    h('section',{},h('h2',{},'Über die App'),h('p',{},'Bibliothek '+APP_VERSION+' TEST. '+plural(c.buecher,'Buch','Bücher')+', '+plural(c.orte,'Ort','Orte')+'.'),platz,h('details',{style:'margin:0'},h('summary',{},'Datenschutz und Quellen'),h('p',{class:'muted small'},'Alle Daten und Fotos bleiben auf diesem Gerät. An Nationalbibliothek und Open Library gehen nur ISBN oder Suchwörter. Der zweite Strichcode-Leser (zxing) kommt beim ersten Scan von jsdelivr.net.')),h('button',{onclick:checkUpdate},'Nach Update suchen'))];
}
async function makeBackup(bilder){
  const b=await working('Backup wird erstellt …',()=>createBackup(bilder));if(!b)return;
  dialog('Backup ist bereit',[h('p',{},plural(b.kopf.buecher,'Buch','Bücher')+', '+plural(b.kopf.orte,'Ort','Orte')+(bilder?', '+plural(b.kopf.bilderAnzahl,'Bild','Bilder'):', ohne Bilder')+'. Größe: '+(b.blob.size/1048576).toFixed(1).replace('.',',')+' MB.')],[['Sichern oder teilen',async()=>{
    if(!await shareFile(b.blob,b.name))return false;
    if(await ask('Wurde die Datei gespeichert?','Prüfe, ob sie am gewählten Ort liegt.',[['Ja, gespeichert',true,'main'],['Nein',false]])){await setMeta('letztesBackup',new Date().toISOString());await setMeta('offen',Math.max(0,(META.offen||0)-b.stand));render()}else return false},'main'],['Schließen',()=>{}]]);
}
async function restore(b,was){
  const jetzt=countData(snapshotData());
  if(!await ask('Bestand ersetzen?',['Aus der Sicherung vom '+stamp(b.kopf.erstellt)+': '+plural(b.kopf.buecher,'Buch','Bücher')+', '+plural(b.kopf.orte,'Ort','Orte')+(b.bilder.length?', '+plural(b.bilder.length,'Bild','Bilder'):'')+'.','Jetzt in der App: '+plural(jetzt.buecher,'Buch','Bücher')+', '+plural(jetzt.orte,'Ort','Orte')+'. Dieser Bestand wird vollständig ersetzt, vorher legt die App eine interne Sicherung an.'],[['Ersetzen',true,'danger'],['Abbrechen',null]]))return;
  const fehlt=await working('Wird zurückgespielt …',async()=>{checkData(b.data);await internalBackup('Vor Zurückspielen');await replaceAll(b.data,b.bilder);draft=null;const da=new Set(await wait(dbh.transaction('bilder').objectStore('bilder').getAllKeys()));return [...usedImages(b.data)].filter(id=>!da.has(id)).length});
  if(fehlt===undefined)return;
  toast('Bestand aus '+(was==='Backup'?'dem Backup':'der internen Sicherung')+' übernommen.'+(fehlt?' '+plural(fehlt,'Bild fehlt','Bilder fehlen')+'.':''));render();
}

/* Update und Start */
let reg=null;
// Die wartende Version nennt ihre Nummer selbst. Antwortet sie nicht, bleibt der Hinweis ohne Nummer.
const swVersion=w=>new Promise(ok=>{if(!w)return ok('');const c=new MessageChannel();c.port1.onmessage=e=>ok(String(e.data||''));setTimeout(()=>ok(''),1500);w.postMessage('version',[c.port2])});
async function offerUpdate(){
  const w=reg?.waiting;if(!w){$('update').hidden=true;return ''}
  const v=await swVersion(w);$('updateText').replaceChildren(h('strong',{},v?'Version '+v+' bereit':'Neue Version bereit'),h('span',{class:'small'},'Installiert: '+APP_VERSION));$('update').hidden=!reg.waiting;return v;
}
async function checkUpdate(){if(!reg){toast('Updates sind hier nicht verfügbar.');return}try{await reg.update();setTimeout(async()=>{const v=await offerUpdate();toast(v?'Version '+v+' ist bereit.':reg.waiting||reg.installing?'Neue Version wird bereitgestellt.':'Du hast die neueste Version ('+APP_VERSION+').')},800)}catch{toast('Keine Verbindung.')}}
$('doUpdate').onclick=()=>working('App wird aktualisiert …',async()=>{await internalBackup('Vor Update');let once=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!once){once=true;location.reload()}});reg.waiting.postMessage('aktualisieren');await new Promise(r=>setTimeout(r,8000))});
async function initSw(){
  if(!('serviceWorker' in navigator))return;
  reg=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});
  reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)offerUpdate()})});
  if(navigator.serviceWorker.controller)offerUpdate();
}
let last='';
function render(keep){
  const hash=location.hash||'#/',[,page,id]=hash.split('/'),y=scrollY;
  if(last==='#/'&&hash!=='#/')listScroll=y;
  const views={'':viewBooks,neu:viewAdd,form:viewForm,buch:()=>viewBook(id),orte:viewPlaces,ort:()=>get('orte',id)?.art==='fach'?viewFach(get('orte',id)):viewOrt(id),fotos:()=>viewOrt(id),schrank:viewSchrank,mehr:viewMore},v=views[page||'']||viewBooks;
  const fach=page==='ort'&&get('orte',id)?.art==='fach';$('kopf').hidden=page==='form'||page==='buch'||fach;document.body.classList.toggle('fest',fach);if(fach)document.documentElement.style.setProperty('--nav',document.querySelector('nav').offsetHeight+'px');
  main.replaceChildren(...v().flat(9).filter(x=>x!=null&&x!==false&&x!==''));
  document.querySelectorAll('nav a').forEach(a=>{const p=a.getAttribute('href').slice(2);if(p===({form:'neu',buch:'',ort:'orte',fotos:'orte',schrank:'orte'}[page]??(page||'')))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  if(keep===true||last===hash)scrollTo(0,y);else{scrollTo(0,hash==='#/'?listScroll:0);main.focus({preventScroll:true})}
  last=hash;
}
addEventListener('hashchange',()=>{if(last==='#/')listScroll=scrollY;render()});
(async()=>{
  try{await openDb()}catch(e){console.error(e);main.replaceChildren(h('h1',{},'Bibliothek'),h('p',{class:'err'},'Der Datenspeicher konnte nicht geöffnet werden. Schließe andere Tabs mit dieser App und lade neu.'));return}
  render();
  if(channel)channel.onmessage=async()=>{await loadAll();if(!document.querySelector('dialog')&&last!=='#/form')render(true)};
  const heute=new Date().toISOString().slice(0,10);
  if(META.tagessicherung!==heute)internalBackup('Täglich').then(()=>setMeta('tagessicherung',heute)).catch(console.error);
  navigator.storage?.persist?.().catch(()=>{});
  initSw().catch(console.error);
})();

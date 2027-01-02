'use strict';
// Bücherliste als CSV aus- und einlesen. Eine Zeile je Exemplar, Bilder sind nicht enthalten (dafür gibt es das Backup).
const CSVFELDER={titel:['Titel','title','buchtitel','name'],untertitel:['Untertitel','subtitle'],autoren:['Autoren','autor','autor in','autorin','verfasser','author','authors','primary author','creators'],isbn:['ISBN','isbn13','isbn 13','ean','isbns'],art:['Art','medienart','format','binding','einband'],verlag:['Verlag','publisher','publication'],jahr:['Jahr','erscheinungsjahr','year','year published','published','publish date','date published'],umfang:['Umfang','seiten','seitenzahl','pages','number of pages','page count'],
  genre:['Genre','genres','kategorie','kategorien','category','categories'],reihe:['Reihe','serie','series'],band:['Band','bandnummer','volume'],sprache:['Sprache','language','languages'],raum:['Raum','zimmer','room'],regal:['Regal','shelf','schrank'],fach:['Fach','compartment'],digital:['Digitaler Ort'],eigentuemer:['Eigentümer','besitzer','owner'],zustand:['Zustand','condition'],schlagwoerter:['Schlagwörter','stichwörter','tags','keywords'],notiz:['Notiz','notizen','notes','bemerkung','kommentar','private notes'],gelesen:['Gelesen','lesestatus','exclusive shelf','read','status'],erfasst:['Erfasst','date added','hinzugefügt']};
const csvKey=s=>fold(s).replace(/[^a-z0-9]+/g,' ').trim();

/* Export */
function csvCell(v){let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s; // sonst hielte Excel den Text für eine Formel
  return /[";\n\r]/.test(s)||s!==s.trim()?'"'+s.replace(/"/g,'""')+'"':s}
function readsText(id){return readsOf(id).map(l=>{const p=get('personen',l.personId);return p&&p.name+': '+[STATUS[l.status]||l.status,l.datum,l.bewertung?l.bewertung+' von 5':''].filter(Boolean).join(', ')}).filter(Boolean).join(' | ')}
function csvText(){
  const keys=Object.keys(CSVFELDER),rows=[keys.map(k=>CSVFELDER[k][0])],cmp=(a,b)=>a.localeCompare(b,'de',{numeric:true,sensitivity:'base'});
  const rang=ortRang();
  // Reihenfolge wie im Regal, damit sie beim Zurücklesen erhalten bleibt
  for(const e of live('exemplare').sort((a,b)=>rang.get(a.id)-rang.get(b.id))){const t=get('titel',e.titelId);if(!t)continue;
    const o={};for(let x=get('orte',e.ortId),n=0;x&&n<9;x=get('orte',x.elternId),n++)o[x.art]=x.name;
    const w={...t,...e,...o,autoren:(t.autoren||[]).map(nameSort).join('; '),genre:(t.genre||[]).join('; '),schlagwoerter:(t.schlagwoerter||[]).join('; '),sprache:SPRACHEN[t.sprache]||t.sprache,
      // Mit Bindestrich, sonst macht Excel daraus 9,78E+12
      isbn:e.isbn?.length===13?e.isbn.slice(0,3)+'-'+e.isbn.slice(3):e.isbn,art:ARTEN[e.art],eigentuemer:get('personen',e.eigentuemerId)?.name,gelesen:readsText(t.id),erfasst:(e.erfasst||'').slice(0,10)};
    rows.push(keys.map(k=>w[k]));
  }
  return '\ufeff'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n')+'\r\n';
}
async function exportCsv(){
  const n=live('exemplare').length;if(!n){toast('Es gibt noch keine Bücher zum Exportieren.');return}
  const blob=new Blob([csvText()],{type:'text/csv'}),name='Bibliothek_'+new Date().toLocaleDateString('sv-SE')+'.csv';
  dialog('Liste ist bereit',[h('p',{},plural(n,'Buch','Bücher')+' als CSV, zum Beispiel für Excel oder Numbers. Fotos sind nicht enthalten, das ersetzt also kein Backup.')],[['Sichern oder teilen',async()=>shareFile(blob,name),'main'],['Schließen',()=>{}]]);
}

/* Import */
async function csvDecode(file){
  const b=new Uint8Array(await file.arrayBuffer());
  if(b[0]===0x50&&b[1]===0x4b)throw Error('Das ist eine Excel-Datei. Speichere sie in Excel zuerst als CSV.');
  if(b[0]===0xff&&b[1]===0xfe)return new TextDecoder('utf-16le').decode(b);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('windows-1252').decode(b)}
}
function csvParse(text){
  text=text.replace(/^\ufeff/,'');let sep='';const s=text.match(/^"?sep=(.)"?\r?\n/i);if(s){sep=s[1];text=text.slice(s[0].length)}
  if(!sep){const n={';':0,',':0,'\t':0};let q=false;for(const c of text){if(c==='"')q=!q;else if(!q&&c==='\n')break;else if(!q&&c in n)n[c]++}sep=Object.keys(n).sort((a,b)=>n[b]-n[a])[0]}
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"'&&!cell.trim())(q=true,cell='');else if(c===sep){row.push(cell);cell=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=c}
  if(cell||row.length){row.push(cell);rows.push(row)}
  return rows.map(r=>r.map(v=>v.trim().replace(/^="(.*)"$/,'$1').replace(/^'(?=[=+\-@])/,''))).filter(r=>r.some(Boolean));
}
function csvMap(kopf){
  const k=kopf.map(csvKey),map={},used=new Set();
  // Genauere Bezeichnungen stehen vorne. ISBN13 hat Vorrang vor ISBN.
  for(const [f,namen] of Object.entries(CSVFELDER)){const l=f==='isbn'?['isbn13','isbn 13',...namen]:namen;for(const n of l){const i=k.indexOf(csvKey(n));if(i>=0&&!used.has(i)){map[f]=i;used.add(i);break}}}
  return map;
}
const csvListe=v=>(v.includes(';')?v.split(';'):v.split(',')).map(x=>x.trim()).filter(Boolean);
function csvDatum(v){let m;if(m=v.match(/^(\d{4})[-/](\d\d?)[-/](\d\d?)/))return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');if(m=v.match(/^(\d\d?)\.\s?(\d\d?)\.\s?(\d{4})/))return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');return v.match(/^\d{4}$/)?v:''}
function csvStatus(v){const s=csvKey(v);for(const [k,t] of Object.entries(STATUS))if(s===csvKey(t))return k;return {ja:'gelesen',yes:'gelesen',x:'gelesen',read:'gelesen',true:'gelesen',nein:'nicht',no:'nicht',false:'nicht',ungelesen:'nicht',unread:'nicht','to read':'geplant','currently reading':'begonnen'}[s]||''}
// Plant den Import, ohne etwas zu speichern. Liefert Datensätze und eine Übersicht.
function csvPlan(rows,map,opt){
  const ops=[],z={neu:0,da:0,andereArt:0,ohneTitel:0,isbnFalsch:0,ortNeu:0,folge:0,umzug:[],orte:[],personen:[],leser:0},val=(r,f)=>map[f]===undefined?'':r[map[f]]||'',key=(t,a)=>csvKey(t)+'|'+fold(nameSort(a));
  const isbns=new Map(live('exemplare').filter(e=>e.isbn).map(e=>[e.isbn,e.titelId])),titel=new Map(live('titel').map(t=>[key(t.titel,t.autoren?.[0]),t.id])),neue=new Map();
  const orte=live('orte').map(o=>({...o})),pers=live('personen').map(p=>({...p})),reads=new Set(live('lesungen').map(l=>[l.titelId,l.personId,l.status,l.datum].join('|')));
  const ort=(eltern,art,name)=>{let o=orte.find(x=>(x.elternId||'')===eltern&&fold(x.name)===fold(name));if(!o){o={id:uid(),name,art,elternId:eltern,reihenfolge:orte.filter(x=>(x.elternId||'')===eltern).reduce((m,x)=>Math.max(m,x.reihenfolge??0),0)+1};orte.push(o);ops.push(['orte',o]);z.orte.push(name)}return o.id};
  const person=name=>{let p=pers.find(x=>fold(x.name)===fold(name));if(!p){p={id:uid(),name,haushalt:true};pers.push(p);ops.push(['personen',p]);z.personen.push(name)}return p.id};
  const jetzt=Date.now(),ortVon=r=>{let id='';const wege=['raum','regal','fach'].map(f=>val(r,f)).filter(Boolean),dig=val(r,'digital');if(dig)return ort('','digital',dig);wege.forEach((n,i)=>{id=ort(id,['raum','regal','fach'][i],n)});return id||opt.ort||''};
  // Vorhandene Bücher ohne Ort bekommen den Ort aus der Liste
  const reihen=new Map(),merke=(id,e)=>{if(!id||orte.find(o=>o.id===id)?.art==='digital')return;reihen.has(id)?reihen.get(id).push(e):reihen.set(id,[e])};
  const fertig=new Set(),ortNach=(r,tid,art,isbn)=>{const e=copiesOf(tid).find(x=>x.art===art&&!get('orte',x.ortId)&&!fertig.has(x.id)&&(!isbn||!x.isbn||x.isbn===isbn));if(!e){const hat=['raum','regal','fach'].some(f=>val(r,f))&&ortVon(r),da=hat&&copiesOf(tid).find(x=>x.art===art&&x.ortId===hat&&!fertig.has(x.id));if(da){fertig.add(da.id);merke(hat,da);return}
    // Steht das einzige Exemplar laut App woanders als laut Liste, wird es auf Wunsch umgestellt.
    const alle=hat?copiesOf(tid).filter(x=>x.art===art):[];if(alle.length===1&&!fertig.has(alle[0].id)){fertig.add(alle[0].id);z.umzug.push(get('titel',tid).titel);if(opt.umzug!==false){const x={...alle[0],ortId:hat};delete x.platz;ops.push(['exemplare',x]);merke(hat,x)}}return}const id=ortVon(r);if(!id)return;fertig.add(e.id);const x={...e,ortId:id};delete x.platz;ops.push(['exemplare',x]);merke(id,x);z.ortNeu++};
  rows.forEach((r,nr)=>{
    const name=val(r,'titel');if(!name){z.ohneTitel++;return}
    const roh=val(r,'isbn'),isbn=normalizeIsbn(roh);if(roh&&!isbn)z.isbnFalsch++;
    const autoren=splitList(val(r,'autoren')),k=key(name,autoren[0]),kt=titel.get(k),
      // Mehrbändige Werke teilen sich oft eine ISBN, dann entscheidet der Titel
      alt=isbn&&kt&&copiesOf(kt).some(e=>e.isbn===isbn)?kt:(isbn&&isbns.get(isbn))||kt;
    const a=fold(val(r,'art')),art=/hor|audio/.test(a)?'hoerbuch':/e-?book|ebook|kindle|epub/.test(a)?'ebook':'buch';
    // Dasselbe Werk in anderer Form (Buch und Hörbuch) ist keine Dublette, sondern ein weiteres Exemplar.
    if(alt){if(!(isbn&&isbns.has(isbn))&&!copiesOf(alt).some(e=>e.art===art))z.andereArt++;else{z.da++;if(!opt.doppelte){ortNach(r,alt,art,isbn);return}}}
    let tid=alt||neue.get(k);
    if(!tid){tid=uid();neue.set(k,tid);const sp=val(r,'sprache'),code=Object.keys(SPRACHEN).find(c=>c===sp||fold(SPRACHEN[c])===fold(sp));
      ops.push(['titel',{...blankT(),id:tid,titel:name,untertitel:val(r,'untertitel'),autoren,reihe:val(r,'reihe'),band:val(r,'band'),genre:csvListe(val(r,'genre')),sprache:code||sp,schlagwoerter:csvListe(val(r,'schlagwoerter')),notiz:val(r,'notiz')}])}
    const ortId=ortVon(r);
    const eig=val(r,'eigentuemer'),tag=csvDatum(val(r,'erfasst'));
    const bild=opt.bilder?.[nr];if(bild)ops.push(['bilder',bild]);
    const ex={...blankE(),id:uid(),titelId:tid,bildId:bild?.id||'',isbn,art,verlag:val(r,'verlag'),jahr:val(r,'jahr').match(/\d{4}/)?.[0]||'',umfang:/^\d+$/.test(val(r,'umfang'))?val(r,'umfang')+' Seiten':val(r,'umfang'),ortId,zustand:val(r,'zustand'),eigentuemerId:eig?person(eig):'',
      // Reihenfolge der Datei in „Zuletzt erfasst“ beibehalten
      erfasst:tag.length===10?tag+'T00:00:00.000Z':new Date(jetzt-nr).toISOString()};ops.push(['exemplare',ex]);merke(ortId,ex);z.neu++;
    for(const teil of val(r,'gelesen').split('|').map(x=>x.trim()).filter(Boolean)){
      const m=teil.match(/^([^:]+):\s*(.+)$/),[stT,...rest]=(m?m[2]:teil).split(',').map(x=>x.trim()),status=csvStatus(stT);if(!status)continue;
      const pid=m?person(m[1].trim()):opt.leser;if(!pid){z.leser++;continue}
      const datum=rest.map(csvDatum).find(Boolean)||'',key2=[tid,pid,status,datum].join('|');if(reads.has(key2))continue;reads.add(key2);
      ops.push(['lesungen',{id:uid(),titelId:tid,personId:pid,status,datum,bewertung:Number(rest.find(x=>/^[1-5] von 5$/.test(x))?.[0])||0}]);
    }
  });
  // Platz im Fach: Die Liste gilt von links nach rechts. Kommt nichts Bekanntes vor, schließt sie rechts an.
  // Wer in ein anderes Fach umzieht, zählt am alten Platz nicht mehr mit
  const weg=new Set(ops.filter(o=>o[0]==='exemplare'&&get('exemplare',o[1].id)&&get('exemplare',o[1].id).ortId!==o[1].ortId).map(o=>o[1].id));
  const neuEx=new Set(ops.filter(o=>o[0]==='exemplare').map(o=>o[1]));
  for(const [id,l] of reihen){
    const ids=new Set(l.map(e=>e.id)),rest=fachFolge(id).filter(e=>!ids.has(e.id)&&!weg.has(e.id)),kennt=l.some(e=>get('exemplare',e.id)?.ortId===id);
    const alle=kennt?[...l,...rest]:[...rest,...l],gleich=fachFolge(id).filter(e=>!weg.has(e.id)).map(e=>e.id).join()===alle.filter(e=>get('exemplare',e.id)?.ortId===id).map(e=>e.id).join();if(gleich&&!l.some(e=>neuEx.has(e)))continue;
    for(const [i,e] of alle.entries()){if(e.platz===i+1)continue;
      if(neuEx.has(e))e.platz=i+1;else{ops.push(['exemplare',{...e,platz:i+1}]);if(!gleich)z.folge++}}
  }
  return {ops,z};
}
async function importCsv(file){
  const rows=await working('Datei wird gelesen …',async()=>{const r=csvParse(await csvDecode(file));if(r.length<2)throw Error('Die Datei enthält keine Bücher. In der ersten Zeile müssen die Spaltennamen stehen.');return r});if(!rows)return;
  const kopf=rows[0],daten=rows.slice(1),map=csvMap(kopf),opt={doppelte:false,ort:'',leser:META.leser&&get('personen',META.leser)?META.leser:''};let plan;
  const um=h('label',{class:'check',hidden:true},h('input',{type:'checkbox',checked:true,onchange:e=>{opt.umzug=e.target.checked;zeig()}}),'In das Fach aus der Liste umstellen');
  const info=h('div',{role:'status'}),spalten=Object.keys(CSVFELDER).map(f=>field(CSVFELDER[f][0],h('select',{value:String(map[f]??''),onchange:e=>{if(e.target.value==='')delete map[f];else map[f]=Number(e.target.value);zeig()}},h('option',{value:''},'Keine'),kopf.map((k,i)=>h('option',{value:i},k||'Spalte '+(i+1))))));
  const zeig=()=>{plan=csvPlan(daten,map,opt);um.hidden=!plan.z.umzug.length;const z=plan.z,bsp=plan.ops.filter(o=>o[0]==='titel').slice(0,3).map(o=>'„'+o[1].titel+'“'+(o[1].autoren.length?' von '+namen(o[1].autoren):'')),kurz=l=>l.slice(0,4).join(', ')+(l.length>4?' und '+(l.length-4)+' weitere':'');
    info.replaceChildren(...[h('p',{},h('strong',{},plural(z.neu,'Buch wird','Bücher werden')+' angelegt.'),bsp.length?' Zum Beispiel '+bsp.join(', ')+'.':''),
      map.titel===undefined&&h('p',{class:'hinweis'},'Es wurde keine Spalte für den Titel gefunden. Ordne sie unten zu.'),
      z.da&&h('p',{},plural(z.da,'Buch ist','Bücher sind')+' schon vorhanden und '+(opt.doppelte?(z.da===1?'kommt':'kommen')+' als weiteres Exemplar dazu.':(z.da===1?'wird':'werden')+' übersprungen.')),
      z.ortNeu&&h('p',{},(z.ortNeu===1?'Ein vorhandenes Buch bekommt':z.ortNeu+' vorhandene Bücher bekommen')+' den Ort aus der Liste, weil bisher keiner eingetragen ist.'),
      z.umzug.length>0&&h('p',{},plural(z.umzug.length,'vorhandenes Buch steht','vorhandene Bücher stehen')+' laut Liste in einem anderen Fach als in der App: '+kurz(z.umzug)+'.'),
      z.folge>0&&h('p',{},'Die Reihenfolge im Fach wird bei '+plural(z.folge,'vorhandenen Buch','vorhandenen Büchern')+' angepasst.'),
      z.andereArt&&h('p',{},z.andereArt+' Titel gibt es schon in anderer Form, zum Beispiel als Hörbuch. Das neue Exemplar kommt dort dazu.'),
      z.orte.length&&h('p',{},'Neue Orte: '+kurz(z.orte)+'.'),z.personen.length&&h('p',{},'Neue Personen: '+kurz(z.personen)+'.'),
      z.isbnFalsch&&h('p',{},plural(z.isbnFalsch,'ISBN ist','ISBN sind')+' ungültig und '+(z.isbnFalsch===1?'bleibt':'bleiben')+' leer. Oft hat Excel die lange Nummer gekürzt.'),
      z.ohneTitel&&h('p',{},plural(z.ohneTitel,'Zeile','Zeilen')+' ohne Titel '+(z.ohneTitel===1?'wird':'werden')+' ausgelassen.'),
      z.leser&&h('p',{},'Bei '+plural(z.leser,'Leseangabe','Leseangaben')+' fehlt die Person, '+(z.leser===1?'sie wird':'sie werden')+' ausgelassen.')].filter(Boolean))};
  zeig();
  dialog('Liste importieren',[info,um,field('Schon vorhandene Bücher',h('select',{value:'',onchange:e=>{opt.doppelte=!!e.target.value;zeig()}},h('option',{value:''},'Überspringen'),h('option',{value:'1'},'Als weiteres Exemplar anlegen'))),
    field('Bücher ohne Ortsangabe kommen nach',h('select',{value:'',onchange:e=>{opt.ort=e.target.value;zeig()}},placeOptions('Kein Ort'))),
    h('details',{open:map.titel===undefined},h('summary',{},'Spalten zuordnen'),h('div',{class:'two'},spalten))],[
    ['Importieren',async()=>{const n=plan.z.neu,m=plan.z.ortNeu,u=opt.umzug===false?0:plan.z.umzug.length;if(!n&&!m&&!u&&!plan.z.folge){toast('Es gibt nichts zu importieren.');return false}
      const ok=await working('Bücher werden importiert …',async()=>{await internalBackup('Vor Import');await save(plan.ops);return true});if(!ok)return false;render();toast([n&&plural(n,'Buch','Bücher')+' importiert',m&&plural(m,'Ort','Orte')+' ergänzt',u&&plural(u,'Buch','Bücher')+' umgestellt',!n&&!m&&!u&&'Reihenfolge übernommen'].filter(Boolean).join(', ')+'. Rückgängig geht es über „Interne Sicherungen“.')},'main'],['Abbrechen',()=>{}]]);
}

// Liste aus der Zwischenablage, etwa aus einer Antwort von Claude
function listeEinfuegen(){
  const t=h('textarea',{rows:8,placeholder:'Titel;Autoren;Raum;Regal;Fach','aria-label':'Bücherliste',autocapitalize:'off',spellcheck:'false'});
  dialog('Liste einfügen',[h('p',{class:'muted small'},'Kopiere die ganze Liste samt erster Zeile mit den Spaltennamen und füge sie hier ein.'),t],[
    ['Weiter',()=>{const s=t.value.split(/\r?\n/).filter(z=>!/^\s*```/.test(z)).join('\n').trim();if(!s){toast('Füge zuerst die Liste ein.');return false}setTimeout(()=>importCsv(new Blob([s])))},'main'],
    navigator.clipboard?.readText?['Aus Zwischenablage holen',async()=>{try{t.value=await navigator.clipboard.readText()}catch{toast('Tippe in das Feld und wähle „Einsetzen“.')}return false}]:null,['Abbrechen',()=>{}]].filter(Boolean));
}

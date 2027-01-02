'use strict';
// Zu vielen Büchern ohne ISBN die Angaben aus der Nationalbibliothek nachladen.
const NACH_MAX=40;
const nachOffen=()=>live('exemplare').filter(e=>e.art==='buch'&&!e.isbn&&get('titel',e.titelId));
const nachKey=s=>fold(String(s||'').replace(/\([^)]*\)/g,' ')).replace(/[^a-z0-9]+/g,' ').trim();
const nachName=a=>nachKey(nameSort(a).split(',')[0]);
function verlagPasst(a,b){
  a=nachKey(a);b=nachKey(b);if(!a||!b)return false;
  const fest={dtv:/\bdtv\b|taschenbuch verl/,rowohlt:/rowohlt|rororo/,'kiepenheuer witsch':/kiepenheuer|kiwi/};
  const w=a.split(' ').find(x=>x.length>2&&!/^(verlag|der|die|das)$/.test(x));return !!w&&(fest[a]?.test(b)||(' '+b+' ').includes(' '+w+' '));
}
// Zuerst mit Verlag suchen: Zu bekannten Titeln gibt es Hunderte Einträge, samt Übersetzungen und Lernhilfen.
async function nachSuche(t,e){
  const w=s=>String(s||'').normalize('NFC').replace(/\([^)]*\)/g,' ').replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(x=>x.length>1&&!/^(and|or|not)$/i.test(x)).slice(0,8);
  const basis=[...w(t.titel).map(x=>'tit='+x),...w(nameVor(t.autoren?.[0])).map(x=>'per='+x)].join(' and '),v=w(e.verlag).find(x=>x.length>2&&!/^(verlag|der|die|das)$/i.test(x));if(!basis)return {l:[],ganz:true};
  const hole=async q=>{const a=await timedFetch(DNB_URL+'&maximumRecords=50&query='+encodeURIComponent(q),20000);if(!a.ok)throw Error('DNB');const x=await a.text();return {l:parseDnb(x),ganz:Number(x.match(/numberOfRecords>(\d+)</)?.[1]||0)<=50}};
  if(v){const a=await hole(basis+' and '+(/^dtv$/i.test(v)?'(vlg=dtv or vlg=taschenbuch)':'vlg='+v));if(a.l.length)return a}
  return hole(basis);
}
// Passende gedruckte Ausgaben: Titel gleich (Lernhilfen beginnen oft nur so), Nachname des Autors muss vorkommen.
function nachTreffer(t,e,{l,ganz:alles}){
  const k=nachKey(t.titel),a=t.autoren?.[0]?nachName(t.autoren[0]):'',gesehen=new Set();
  const alle=l.filter(d=>{
    if(!d.isbns.length||/\b(CD|CDs|DVD|MP3|Audio|Kassetten?|Online|Min|Std|Sek)\b/i.test(d.umfang))return false;
    const dk=nachKey(d.titel),ganz=nachKey(d.titel+' '+d.untertitel);if(!(dk===k||ganz===k||a&&k.startsWith(dk+' ')&&ganz.startsWith(k)))return false;
    // Ohne Autor ist der Titel allein zu wenig, dann muss der Verlag stimmen.
    return a?d.autoren.some(x=>nachName(x)===a||nachKey(x).split(' ').includes(a.split(' ').pop())):verlagPasst(e.verlag,d.verlag);
  });
  // Nachdrucke teilen sich die ISBN. Welches Jahr im Regal steht, ist dann offen.
  const r=alle.filter(d=>gesehen.has(d.isbns[0])?false:gesehen.add(d.isbns[0])).map(d=>alle.some(x=>x.isbns[0]===d.isbns[0]&&x.jahr!==d.jahr)?{...d,jahr:''}:d);
  const m=d=>verlagPasst(e.verlag,d.verlag);r.sort((x,y)=>m(y)-m(x)||Number(y.jahr)-Number(x.jahr));
  const eng=r.filter(m),jahr=e.jahr?eng.filter(d=>d.jahr===e.jahr):[];
  // Nur eine eindeutige Ausgabe wird vorgeschlagen. Sonst bleibt sie offen, raten würde falsche ISBN eintragen.
  return {liste:r,wahl:!alles?-1:jahr.length===1?r.indexOf(jahr[0]):eng.length===1?0:!e.verlag&&r.length===1?0:-1};
}
async function nachladen(){
  let alle=nachOffen(),l=alle.filter(e=>!e.gesucht);
  if(!l.length){if(!await ask('Schon alles gesucht','Zu '+plural(alle.length,'Buch','Büchern')+' fehlt noch die ISBN, sie wurden aber schon einmal gesucht.',[['Noch einmal suchen',true,'main'],['Schließen',null]]))return;l=alle}
  l=l.sort((a,b)=>String(b.erfasst).localeCompare(String(a.erfasst))).slice(0,NACH_MAX);
  const out=[];let fehler=0,fertig=0;
  const ok=await working('Nationalbibliothek wird gefragt …',async()=>{
    const warte=[...l],lauf=async()=>{for(let e;(e=warte.shift());){const t=get('titel',e.titelId);
      try{out.push({e,t,...nachTreffer(t,e,await nachSuche(t,e))});}catch{fehler++;if(fehler>5)return}
      busy('Buch '+(++fertig)+' von '+l.length+' wird gesucht …')}};
    await Promise.all([lauf(),lauf(),lauf()]);if(!out.length)throw Error('Die Nationalbibliothek ist gerade nicht erreichbar.');return true});
  if(!ok)return;
  const mit=out.filter(x=>x.liste.length),ohne=out.filter(x=>!x.liste.length),info=h('div',{role:'status'});let cover=true;
  for(const x of mit)x.an=true;
  const zeig=()=>{const a=mit.filter(x=>x.an),f=a.filter(x=>x.wahl>=0).length;info.replaceChildren(h('p',{},h('strong',{},plural(f,'Ausgabe','Ausgaben')+' gewählt'),', bei '+(a.length-f)+' ist sie noch offen.'+(ohne.length?' '+plural(ohne.length,'Buch wurde','Bücher wurden')+' nicht gefunden.':'')+(fehler?' Bei '+fehler+' gab es keine Antwort.':'')))};
  const text=d=>[d.verlag,d.jahr,d.umfang,d.isbns[0]].filter(Boolean).join(', ');
  const zeile=x=>h('div',{class:'nach'},h('label',{class:'check',style:'margin:0'},h('input',{type:'checkbox',checked:true,onchange:e=>{x.an=e.target.checked;zeig()}}),h('span',{},h('strong',{},x.t.titel),h('span',{class:'muted small',style:'display:block'},[namen(x.t.autoren),x.e.verlag].filter(Boolean).join(' · ')))),
    h('select',{'aria-label':'Ausgabe von '+x.t.titel,value:String(x.wahl),onchange:e=>{x.wahl=Number(e.target.value);zeig()}},h('option',{value:'-1'},'Ausgabe offen ('+plural(x.liste.length,'Vorschlag','Vorschläge')+')'),x.liste.map((d,i)=>h('option',{value:i},text(d)))));
  zeig();
  dialog('Buchdaten nachladen',[info,h('p',{class:'muted small'},'Vorgewählt ist eine Ausgabe nur, wenn sie eindeutig zum Verlag passt. Bleibt sie offen, ergänzt die App nur Angaben, die für jede Ausgabe gelten. Die ISBN steht hinten am Buch.'),
    h('label',{class:'check'},h('input',{type:'checkbox',checked:true,onchange:e=>{cover=e.target.checked}}),'Titelbilder mitladen, wo vorhanden'),h('div',{class:'audliste'},[...mit].sort((a,b)=>(a.wahl>=0)-(b.wahl>=0)).map(zeile)),
    ohne.length>0&&h('details',{},h('summary',{},'Nicht gefunden ('+ohne.length+')'),h('p',{class:'small'},ohne.map(x=>x.t.titel).join(' · ')))],[
    ['Übernehmen',async()=>{let n=0,b=0;
      const gut=await working('Angaben werden gespeichert …',async()=>{
        const bilder=new Map(),holen=cover?mit.filter(x=>x.an&&x.wahl>=0&&!x.e.bildId):[];let i=0;
        const lauf=async()=>{for(let x;(x=holen.shift());){busy('Titelbild '+(++i)+' wird geladen …');const c=await olCover(x.liste[x.wahl].isbns[0]);if(c)try{bilder.set(x.e.id,await blobToImage(c,'Open Library'))}catch{}}};await Promise.all([lauf(),lauf(),lauf()]);
        await internalBackup('Vor Nachladen');const ops=[],titel=new Map();
        for(const x of out){const e={...get('exemplare',x.e.id)||{}};if(!e.id)continue;e.gesucht=heute();const d=x.an&&x.liste[x.wahl>=0?x.wahl:0];
          if(d){const t={...(titel.get(x.t.id)||get('titel',x.t.id)||x.t)},fest=x.wahl>=0,neu=pickT(d);
            for(const k of fest?['untertitel','autoren','reihe','band','genre','sprache']:['genre','sprache'])if(neu[k]?.length&&!t[k]?.length)t[k]=neu[k];titel.set(t.id,t);
            if(fest){Object.assign(e,{isbn:d.isbns[0]});for(const [k,v] of Object.entries(pickE(d)))if(v&&!e[k])e[k]=v;const c=bilder.get(e.id);if(c){ops.push(['bilder',c]);e.bildId=c.id;b++}n++}}
          ops.push(['exemplare',e])}
        for(const t of titel.values())ops.push(['titel',t]);await save(ops);return true});
      if(!gut)return false;render(true);const rest=nachOffen().filter(e=>!e.gesucht).length;toast(plural(n,'Ausgabe','Ausgaben')+' eingetragen, '+plural(b,'Titelbild','Titelbilder')+' geladen.'+(rest?' Noch '+rest+' zu suchen.':''))},'main'],['Abbrechen',()=>{}]]);
}

// Bücher mit ISBN, aber ohne Titelbild: Bild und leere Felder ohne Rückfrage holen, die Ausgabe steht ja fest.
const bildOffen=()=>live('exemplare').filter(e=>e.isbn&&!e.bildId&&!e.bildGesucht&&get('titel',e.titelId));
async function bilderLaden(){
  const l=bildOffen().slice(0,60);let n=0,da=0,weg=0,fremd=0;
  const ok=await working('Titelbilder werden geladen …',async()=>{
    const warte=[...l],ops=[],titel=new Map();
    const lauf=async()=>{for(let e;(e=warte.shift());){busy('Titelbild '+(++n)+' von '+l.length+' …');const r=await lookupIsbn(e.isbn);if(r.status==='offline'){weg++;continue}
      const x={...(get('exemplare',e.id)||e),bildGesucht:heute()},t={...(titel.get(e.titelId)||get('titel',e.titelId))};
      if(r.daten&&otherTitle(t.titel.replace(/\([^)]*\)/g,' ').replace(/,? Band \d+$/,''),r.daten.titel)){fremd++;ops.push(['exemplare',x]);continue}
      if(r.daten){for(const [o,neu] of [[t,pickT(r.daten)],[x,pickE(r.daten)]])for(const k in neu)if(neu[k]?.length&&!o[k]?.length)o[k]=neu[k];titel.set(t.id,t)}
      if(r.cover)try{const b=await blobToImage(r.cover,'Open Library');ops.push(['bilder',b]);x.bildId=b.id;da++}catch{}
      ops.push(['exemplare',x])}};
    await Promise.all([lauf(),lauf(),lauf()]);if(weg===l.length)throw Error('Keine Verbindung zu den Buchdatenbanken.');
    await internalBackup('Vor Nachladen');await save([...ops,...[...titel.values()].map(t=>['titel',t])]);return true});
  if(!ok)return;render(true);
  await ask('Titelbilder geladen',[plural(da,'Titelbild','Titelbilder')+' für '+plural(l.length-weg,'Buch','Bücher')+' gefunden.'+(da<l.length-weg?' Für die übrigen hat Open Library kein Bild. Dort hilft ein Foto vom Umschlag.':''),...(fremd?['Bei '+plural(fremd,'Buch passt','Büchern passt')+' die ISBN nicht zum Titel. Prüfe sie beim Buch.']:[])],[['Verstanden',1,'main']]);
}

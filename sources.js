'use strict';
// Abfragen der Buchdatenbanken. Gesendet wird ausschließlich die ISBN.
const LABEL={ok:'Treffer',none:'nicht gefunden',blocked:'vom Browser blockiert',offline:'nicht erreichbar',limit:'Limit erreicht',error:'Fehler'};
const clean=v=>String(v||'').replace(/[\u0098\u009c]/g,'').normalize('NFC').replace(/\s+/g,' ').replace(/\s*[\/:;,=]\s*$/,'').trim();
async function timedFetch(url,ms=12000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{return await fetch(url,{signal:c.signal,referrerPolicy:'no-referrer'})}finally{clearTimeout(t)}}
async function ask(url,read){
  const start=performance.now(),done=(status,data)=>({status,ms:Math.round(performance.now()-start),data});
  let r;
  try{r=await timedFetch(url)}
  catch{
    // Kommt die gleiche Adresse ohne Lesezugriff durch, sperrt nur die CORS-Regel des Browsers.
    try{const c=new AbortController(),t=setTimeout(()=>c.abort(),8000);try{await fetch(url,{mode:'no-cors',signal:c.signal})}finally{clearTimeout(t)}return done('blocked')}catch{return done('offline')}
  }
  if(r.status===429||r.status===403)return done('limit');
  if(r.status===404)return done('none');
  if(!r.ok)return done('error');
  try{const d=await read(r);return done(d?'ok':'none',d||undefined)}catch{return done('error')}
}
function parseDnb(xml,isbn){
  const doc=new DOMParser().parseFromString(xml,'text/xml');
  if(doc.getElementsByTagName('parsererror').length)throw Error('XML');
  const recs=[...doc.getElementsByTagNameNS('*','record')].filter(r=>[...r.children].some(c=>c.localName==='datafield'));
  if(!recs.length)return null;
  const get=(r,tag,codes)=>[...r.children].filter(c=>c.localName==='datafield'&&c.getAttribute('tag')===tag).map(f=>[...f.children].filter(s=>codes.includes(s.getAttribute('code'))).map(s=>clean(s.textContent)).filter(Boolean));
  const first=(r,tag,codes)=>(get(r,tag,codes)[0]||[]).join(' ');
  const own=r=>get(r,'020','a').flat().some(v=>normalizeIsbn(v)===isbn);
  const r=recs.find(own)||recs[0];
  const authors=[...get(r,'100','a'),...get(r,'700','a')].flat();
  return {title:first(r,'245','a'),subtitle:first(r,'245','b'),authors:[...new Set(authors)].slice(0,4),
    publisher:first(r,'264','b')||first(r,'260','b'),year:(first(r,'264','c')||first(r,'260','c')).match(/\d{4}/)?.[0]||'',
    pages:first(r,'300','a'),series:first(r,'490','av')||first(r,'830','av'),language:first(r,'041','a').split(' ')[0]||'',
    genre:[...new Set(get(r,'655','a').flat())].slice(0,3),hits:recs.length};
}
const SOURCES=[
  {id:'dnb',name:'Nationalbibliothek',run:i=>ask('https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&query=num%3D'+i+'&recordSchema=MARC21-xml&maximumRecords=5',async r=>parseDnb(await r.text(),i))},
  {id:'ol',name:'Open Library',run:i=>ask('https://openlibrary.org/api/books?bibkeys=ISBN:'+i+'&format=json&jscmd=data',async r=>{const b=(await r.json())['ISBN:'+i];return b&&{title:clean(b.title),subtitle:clean(b.subtitle),authors:(b.authors||[]).map(a=>clean(a.name)),publisher:clean(b.publishers?.[0]?.name),year:String(b.publish_date||'').match(/\d{4}/)?.[0]||'',pages:b.number_of_pages?b.number_of_pages+' Seiten':'',genre:[]}})},
  {id:'gb',name:'Google Books',run:i=>ask('https://www.googleapis.com/books/v1/volumes?q=isbn:'+i,async r=>{const v=(await r.json()).items?.[0]?.volumeInfo;return v&&{title:clean(v.title),subtitle:clean(v.subtitle),authors:v.authors||[],publisher:clean(v.publisher),year:String(v.publishedDate||'').slice(0,4),pages:v.pageCount?v.pageCount+' Seiten':'',genre:v.categories||[],image:v.imageLinks?.thumbnail?.replace(/^http:/,'https:')||''}})}
];
const shows=url=>new Promise(res=>{const i=new Image(),t=setTimeout(()=>res(false),10000);i.referrerPolicy='no-referrer';i.onload=()=>{clearTimeout(t);res(i.naturalWidth>20)};i.onerror=()=>{clearTimeout(t);res(false)};i.src=url});
async function cover(url){
  // "save": Bild kann in der App gespeichert werden. "show": nur anzeigen, offline also nicht verfügbar.
  if(!url)return {status:'none'};
  try{const r=await timedFetch(url);if(r.status===404)return {status:'none'};if(r.ok){const b=await r.blob();if(b.size>500&&b.type.startsWith('image/'))return {status:'save',kb:Math.round(b.size/1024),url}}}catch{}
  return await shows(url)?{status:'show',url}:{status:'none'};
}
async function lookup(isbn){
  const olCover=cover('https://covers.openlibrary.org/b/isbn/'+isbn+'-L.jpg?default=false');
  const list=await Promise.all(SOURCES.map(s=>s.run(isbn)));
  const src=Object.fromEntries(SOURCES.map((s,i)=>[s.id,list[i]]));
  return {src,covers:{ol:await olCover,gb:await cover(src.gb.data?.image)}};
}

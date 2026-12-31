'use strict';
// Buchdatenbanken. Gesendet werden nur ISBN oder die eingegebenen Suchwörter.
const DNB_URL='https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&recordSchema=MARC21-xml';
const clean=v=>String(v||'').replace(/[\u0098\u009c]/g,'').normalize('NFC').replace(/\s+/g,' ').replace(/\s*[\/:;,=]\s*$/,'').trim();
async function timedFetch(url,ms=12000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{return await fetch(url,{signal:c.signal,referrerPolicy:'no-referrer'})}finally{clearTimeout(t)}}
function parseDnb(xml){
  const doc=new DOMParser().parseFromString(xml,'text/xml');
  if(doc.getElementsByTagName('parsererror').length)throw Error('XML');
  return [...doc.getElementsByTagNameNS('*','record')].filter(r=>[...r.children].some(c=>c.localName==='datafield')).map(r=>{
    const fields=tag=>[...r.children].filter(c=>c.localName==='datafield'&&c.getAttribute('tag')===tag);
    const sub=(f,codes)=>[...f.children].filter(s=>codes.includes(s.getAttribute('code'))).map(s=>clean(s.textContent)).filter(Boolean);
    const first=(tag,codes)=>{const f=fields(tag)[0];return f?sub(f,codes).join(' '):''};
    const person=f=>sub(f,'a')[0];
    let autoren=[...fields('100'),...fields('700').filter(f=>sub(f,'4').includes('aut'))].map(person);
    if(!autoren.length)autoren=fields('700').map(person).slice(0,3);
    const reihe=fields('490')[0]||fields('830')[0],teil=sub(fields('245')[0]||r,'np').join(' ');
    const isbns=fields('020').flatMap(f=>sub(f,'a')).map(normalizeIsbn).filter(Boolean);
    return {titel:clean(first('245','a')+(teil?'. '+teil:'')),untertitel:first('245','b'),autoren:[...new Set(autoren.filter(Boolean))].slice(0,5),
      verlag:first('264','b')||first('260','b'),jahr:(first('264','c')||first('260','c')).match(/\d{4}/)?.[0]||'',umfang:first('300','a'),
      reihe:reihe?sub(reihe,'a')[0]||'':'',band:reihe?sub(reihe,'v')[0]||'':'',sprache:first('041','a').split(' ')[0],
      genre:[...new Set(fields('655').flatMap(f=>sub(f,'a')))].filter(g=>!/^(Fiktionale Darstellung|Hochschulschrift)$/i.test(g)).slice(0,3),isbns};
  }).filter(d=>d.titel);
}
async function dnb(query,max){const r=await timedFetch(DNB_URL+'&maximumRecords='+max+'&query='+encodeURIComponent(query));if(!r.ok)throw Error('DNB');return parseDnb(await r.text())}
async function dnbIsbn(isbn){const l=await dnb('num='+isbn,5);return l.find(d=>d.isbns.includes(isbn))||l[0]||null}
async function dnbSearch(titel,autor,jahr){
  const words=s=>String(s||'').normalize('NFC').replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(w=>w.length>1&&!/^(and|or|not)$/i.test(w)).slice(0,8);
  const parts=[...words(titel).map(w=>'tit='+w),...words(String(autor||'').split(/[;,]/)[0]).map(w=>'per='+w)];
  if(/^\d{4}$/.test(jahr||''))parts.push('jhr='+jahr);
  if(!parts.length)return [];
  const seen=new Set();
  return (await dnb(parts.join(' and '),25)).filter(d=>{const k=[d.titel,d.autoren[0],d.verlag,d.jahr].join('|');return seen.has(k)?false:seen.add(k)});
}
async function openLibrary(isbn){
  const r=await timedFetch('https://openlibrary.org/api/books?bibkeys=ISBN:'+isbn+'&format=json&jscmd=data');if(!r.ok)throw Error('OL');
  const b=(await r.json())['ISBN:'+isbn];
  return b?{titel:clean(b.title),untertitel:clean(b.subtitle),autoren:(b.authors||[]).map(a=>clean(a.name)),verlag:clean(b.publishers?.[0]?.name),jahr:String(b.publish_date||'').match(/\d{4}/)?.[0]||'',umfang:b.number_of_pages?b.number_of_pages+' Seiten':'',genre:[]}:null;
}
async function olCover(isbn){
  try{const r=await timedFetch('https://covers.openlibrary.org/b/isbn/'+isbn+'-L.jpg?default=false');if(!r.ok)return null;const b=await r.blob();return b.size>500&&b.type.startsWith('image/')?b:null}catch{return null}
}
async function lookupIsbn(isbn){
  // status: ok = Daten da, none = unbekannt, offline = keine Quelle erreichbar
  const cover=olCover(isbn),res=await Promise.allSettled([dnbIsbn(isbn),openLibrary(isbn)]);
  const daten=res.map(r=>r.value).find(d=>d?.titel)||null;
  return {status:daten?'ok':res.every(r=>r.status==='rejected')?'offline':'none',daten,cover:await cover};
}

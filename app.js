'use strict';
const $=id=>document.getElementById(id),KEY='bibliothek-test-v1',GOAL=20;
const el=(t,text,cls)=>{const e=document.createElement(t);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const say=t=>{$('status').textContent=t};
let books=[];try{books=JSON.parse(localStorage.getItem(KEY))||[]}catch{}
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(books))}catch{say('Das Ergebnis konnte nicht gespeichert werden.')}};
const HOW={live:'Kamera',photo:'Strichcode im Foto',ocr:'Texterkennung',manual:'eingetippt'};
const RATE={good:'Stimmt',part:'Teilweise',bad:'Falsch'},COVER={save:'speicherbar',show:'nur anzeigbar',none:'keines'};
let stream=null,scanning=0,busy=false,zx=null,zxAsked=false,worker=null;

// Zweiter Leser (zxing). Fehlt er, arbeitet die Seite nur mit dem eigenen.
function loadZxing(){
  if(zxAsked)return;zxAsked=true;
  const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/barcode-detector@3/dist/iife/ponyfill.min.js';
  s.onload=()=>{try{zx=new window.BarcodeDetectionAPI.BarcodeDetector({formats:['ean_13']})}catch{zx=null}};document.head.append(s);
}
async function readZxing(img){if(!zx)return '';try{for(const c of await zx.detect(img)){const i=normalizeIsbn(c.rawValue);if(i)return i}}catch{zx=null}return ''}
function draw(src,sw,sh,max,crop=[0,0,1,1]){
  const w=sw*crop[2],h=sh*crop[3],k=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');
  c.width=Math.round(w*k);c.height=Math.round(h*k);
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,sw*crop[0],sh*crop[1],w,h,0,0,c.width,c.height);return c;
}
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height);

async function startCam(){
  if(busy)return;loadZxing();
  if(!navigator.mediaDevices?.getUserMedia){say('Die Kamera ist hier nicht verfügbar. Nutze „Foto der ISBN aufnehmen“.');return}
  const run=++scanning;say('Kamera wird gestartet …');
  try{
    const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
    if(run!==scanning){s.getTracks().forEach(t=>t.stop());return}
    stream=s;$('video').srcObject=s;await $('video').play();
  }catch(e){if(run===scanning)stopCam(e.name==='NotAllowedError'?'Der Kamerazugriff wurde abgelehnt. Erlaube ihn in den Safari-Einstellungen für diese Seite oder nutze das Foto.':'Die Kamera konnte nicht gestartet werden. Nutze das Foto.');return}
  $('cam').hidden=false;$('stop').hidden=false;$('scan').hidden=true;say('Strichcode in den Rahmen halten.');
  $('cam').scrollIntoView({block:'center'});
  const began=performance.now();let hint=false;
  while(run===scanning){
    const v=$('video');
    if(v.videoWidth){
      const c=draw(v,v.videoWidth,v.videoHeight,1280,[0,.2,1,.6]);
      let isbn=eanFromImage(pixels(c)),reader='eigener Leser';
      if(!isbn){isbn=await readZxing(c);reader='zxing'}
      if(run!==scanning)return;
      if(isbn){const ms=Math.round(performance.now()-began);stopCam();await handle(isbn,'live',{ms,reader});return}
    }
    if(!hint&&performance.now()-began>10000){hint=true;say('Noch nichts erkannt. Etwas mehr Abstand hilft oft, damit das Bild scharf wird.')}
    await new Promise(r=>setTimeout(r,90));
  }
}
function stopCam(text){scanning++;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;$('cam').hidden=true;$('stop').hidden=true;$('scan').hidden=false;if(text)say(text)}

const loadScript=u=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=()=>{s.remove();no(Error('OCR'))};document.head.append(s)});
async function ocr(canvas){
  const at=p=>new URL('vendor/tesseract/'+p,location.href).href;
  if(!window.Tesseract)await loadScript(at('tesseract.min.js'));
  if(!worker)worker=await Tesseract.createWorker('eng',1,{workerPath:at('worker.min.js'),corePath:at('core/tesseract-core-lstm.wasm.js'),langPath:at('lang'),
    logger:m=>{if(busy)say(m.status==='recognizing text'?'Text wird gelesen: '+Math.round(m.progress*100)+' %':'Texterkennung wird vorbereitet …')}});
  return (await worker.recognize(canvas)).data.text;
}
async function fromPhoto(file){
  if(busy)return;stopCam();loadZxing();busy=true;say('Foto wird geprüft …');
  const start=performance.now();let isbn='',how='photo',reader='eigener Leser';
  try{
    const b=await createImageBitmap(file,{imageOrientation:'from-image'});
    await new Promise(r=>setTimeout(r,30));
    for(const max of [1600,2600,1000]){isbn=eanFromImage(pixels(draw(b,b.width,b.height,max)));if(isbn)break}
    if(!isbn){isbn=await readZxing(draw(b,b.width,b.height,2000));reader='zxing'}
    if(!isbn){how='ocr';reader='Texterkennung';isbn=findIsbn(await ocr(draw(b,b.width,b.height,2200)))}
    b.close?.();
  }catch{busy=false;say('Das Foto konnte nicht gelesen werden. Versuche es noch einmal oder tippe die ISBN ein.');return}
  busy=false;
  if(!isbn){say('Keine ISBN im Foto gefunden. Geh näher heran und fotografiere gerade, oder tippe sie ein.');return}
  await handle(isbn,how,{ms:Math.round(performance.now()-start),reader});
}
async function handle(isbn,how,read={}){
  if(busy)return;busy=true;say('ISBN '+isbn+' erkannt. Buchdaten werden geladen …');
  let res;try{res=await lookup(isbn)}finally{busy=false}
  const old=books.findIndex(b=>b.isbn===isbn),b={isbn,how,read,...res,rate:'',at:new Date().toISOString()};
  if(old>=0)books.splice(old,1);
  books.unshift(b);store();render();show(b);
  say(old>=0?'Dieses Buch war schon im Test und wurde aktualisiert.':'Fertig. Prüfe die Angaben und bewerte sie.');
  $('scan').textContent='Nächstes Buch scannen';$('result').scrollIntoView({behavior:'smooth',block:'start'});
}
const best=b=>SOURCES.map(s=>b.src[s.id].data).find(d=>d?.title);
const coverOf=b=>[b.covers.ol,b.covers.gb].find(c=>c.status==='save')||[b.covers.ol,b.covers.gb].find(c=>c.status==='show');
function show(b){
  $('result').hidden=false;const box=$('card'),d=best(b),c=coverOf(b),book=el('div',null,'book'),info=el('div');box.replaceChildren(book);
  if(c){const i=el('img');i.src=c.url;i.alt='Titelbild';i.referrerPolicy='no-referrer';book.append(i)}else book.append(el('div','Kein Titelbild','none'));
  info.append(el('h3',d?.title||'Kein Titel gefunden'));
  if(d){if(d.subtitle)info.append(el('p',d.subtitle));for(const t of [d.authors?.join('; '),[d.publisher,d.year].filter(Boolean).join(', '),d.pages,d.series,d.genre?.join(', ')])if(t)info.append(el('p',t,'muted'))}
  info.append(el('p','ISBN '+b.isbn,'muted'));book.append(info);
  const dl=el('dl'),line=(k,v,cls)=>dl.append(el('dt',k),el('dd',v,cls));
  line('Erkannt durch',HOW[b.how]+(b.read.ms?' ('+(b.read.ms/1000).toFixed(1).replace('.',',')+' s)':''));
  for(const s of SOURCES){const r=b.src[s.id];line(s.name,LABEL[r.status],r.status==='ok'?'ok':r.status==='none'?'':'bad')}
  line('Titelbild Open Library',COVER[b.covers.ol.status]);line('Titelbild Google',COVER[b.covers.gb.status]);
  box.append(dl);
  if(d){box.append(el('p','Stimmen Titel und Autor?'));const r=el('div',null,'rate');
    for(const k in RATE){const x=el('button',RATE[k]);x.type='button';x.setAttribute('aria-pressed',b.rate===k);x.onclick=()=>{b.rate=k;store();show(b);render()};r.append(x)}box.append(r)}
}
function stats(){
  const n=books.length,rows=[['Bücher getestet',n+' von '+GOAL]];
  for(const k in HOW){const c=books.filter(b=>b.how===k).length;if(c)rows.push(['Erkannt: '+HOW[k],c])}
  const zxn=books.filter(b=>b.read.reader==='zxing').length;if(zxn)rows.push(['Nur mit zxing gelesen',zxn]);
  for(const s of SOURCES){
    const st=books.map(b=>b.src[s.id]),hit=st.filter(x=>x.status==='ok'),bits=[hit.length+' Treffer'];
    for(const k of ['none','blocked','offline','limit','error']){const c=st.filter(x=>x.status===k).length;if(c)bits.push(c+' '+LABEL[k])}
    if(hit.length)bits.push('Ø '+(hit.reduce((a,x)=>a+x.ms,0)/hit.length/1000).toFixed(1).replace('.',',')+' s');
    rows.push([s.name,bits.join(', ')]);
  }
  for(const [k,name] of [['ol','Titelbilder Open Library'],['gb','Titelbilder Google']]){
    const c=books.map(b=>b.covers[k]),sv=c.filter(x=>x.status==='save');
    rows.push([name,sv.length+' speicherbar, '+c.filter(x=>x.status==='show').length+' nur anzeigbar'+(sv.length?', Ø '+Math.round(sv.reduce((a,x)=>a+x.kb,0)/sv.length)+' KB':'')]);
  }
  rows.push(['Ohne Titelbild',books.filter(b=>!coverOf(b)).length]);
  rows.push(['Angaben',Object.keys(RATE).map(k=>books.filter(b=>b.rate===k).length+' '+RATE[k].toLowerCase()).join(', ')]);
  return rows;
}
function render(){
  $('count').textContent=books.length+' von '+GOAL;$('sum').hidden=!books.length;
  const dl=el('dl');for(const [k,v] of stats())dl.append(el('dt',k),el('dd',v));$('table').replaceChildren(dl);
  $('books').replaceChildren(...books.map(b=>el('li',(best(b)?.title||'Ohne Titel')+' · '+b.isbn+(b.rate?' · '+RATE[b.rate]:''))));
}
function report(){
  return ['Bibliothek: Testergebnis',...stats().map(r=>r.join(': ')),'Gerät: '+navigator.userAgent,'',
   ...books.map(b=>[b.isbn,best(b)?.title||'-',HOW[b.how]+(b.read.reader?'/'+b.read.reader:'')+(b.read.ms?' '+b.read.ms+' ms':''),...SOURCES.map(s=>s.id+'='+b.src[s.id].status),'Bild OL='+b.covers.ol.status,'Bild GB='+b.covers.gb.status,RATE[b.rate]||'nicht bewertet'].join(' | '))].join('\n');
}
$('scan').onclick=startCam;$('stop').onclick=()=>stopCam('Kamera beendet.');
$('photo').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)fromPhoto(f)};
$('manual').onsubmit=e=>{e.preventDefault();const i=normalizeIsbn($('isbn').value);if(!i){say('Diese ISBN ist nicht gültig. Bitte prüfe die Ziffern.');return}if(busy)return;$('isbn').value='';$('isbn').blur();stopCam();handle(i,'manual')};
$('share').onclick=async()=>{
  const text=report();
  if(navigator.share){try{await navigator.share({title:'Bibliothek: Testergebnis',text});return}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(text);$('share').textContent='In die Zwischenablage kopiert'}catch{$('share').textContent='Teilen nicht möglich'}
  setTimeout(()=>{$('share').textContent='Auswertung teilen'},2500);
};
$('clear').onclick=()=>{if(confirm('Alle Testergebnisse löschen?')){books=[];store();render();$('result').hidden=true;$('scan').textContent='Kamera starten';say('Test zurückgesetzt.')}};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream)stopCam('Kamera beendet, weil die Seite verlassen wurde.')});
render();

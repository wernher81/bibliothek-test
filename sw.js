'use strict';
// Offline-Betrieb. Beim Veröffentlichen VERSION erhöhen (gleich wie APP_VERSION in js/app.js).
const VERSION='0.5.0',CACHE='bibliothek-test-'+VERSION,EXTERN='bibliothek-extern-1';
// Texterkennung (5 MB) liegt getrennt und überdauert Updates. Nummer erhöhen, wenn sich eine dieser Dateien ändert.
const OCR='bibliothek-ocr-1';
const FILES=['./','index.html','style.css','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','js/theme.js','js/isbn.js','js/barcode.js','js/sources.js','js/db.js','js/backup.js','js/images.js','js/rand.js','js/feincode.js','js/scan.js','js/csv.js','js/audible.js','js/orte.js','js/naht.js','js/fach.js','js/schrank.js','js/nachladen.js','js/app.js'];
const OCRFILES=['vendor/tesseract/tesseract.min.js','vendor/tesseract/worker.min.js','vendor/tesseract/core/tesseract-core-lstm.wasm.js','vendor/tesseract/lang/deu.traineddata.gz'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  await (await caches.open(CACHE)).addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
  const o=await caches.open(OCR);for(const f of OCRFILES)if(!await o.match(f)){
    // Beim ersten Mal aus dem Zwischenspeicher der vorigen Version übernehmen, sonst laden.
    let alt;for(const k of await caches.keys())if(k.startsWith('bibliothek-test-')&&(alt=await (await caches.open(k)).match(f)))break;
    if(alt)await o.put(f,alt);else await o.add(new Request(f,{cache:'reload'}));
  }
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  // Nur eigene Zwischenspeicher aufräumen: ProjektFinanzen liegt unter derselben Adresse.
  for(const k of await caches.keys())if((k.startsWith('bibliothek-test-')&&k!==CACHE)||(k.startsWith('bibliothek-ocr-')&&k!==OCR))await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message',e=>{if(e.data==='aktualisieren')self.skipWaiting();if(e.data==='version')e.ports[0]?.postMessage(VERSION)});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(u.origin===location.origin){
    if(!u.href.startsWith(self.registration.scope))return;
    e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(r.mode==='navigate'?'index.html':r,{ignoreSearch:true})||await (await caches.open(OCR)).match(r,{ignoreSearch:true})||fetch(r)})());
  }else if(/(^|\.)jsdelivr\.net$/.test(u.hostname)){
    e.respondWith((async()=>{const c=await caches.open(EXTERN),hit=await c.match(r);if(hit)return hit;const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n})());
  }
});

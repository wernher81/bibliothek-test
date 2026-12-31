'use strict';
// Kamera und Fotos auswerten. Ergebnis ist immer eine geprüfte ISBN.
const ZX='https://cdn.jsdelivr.net/npm/barcode-detector@3.2.6/dist/iife/ponyfill.min.js';
let zx=null,zxAsked=false;
function loadZxing(){if(zxAsked)return;zxAsked=true;loadScript(ZX,true).then(()=>{zx=new window.BarcodeDetectionAPI.BarcodeDetector({formats:['ean_13']})}).catch(()=>{zx=null;zxAsked=false})}
async function readZxing(img){if(!zx)return [];try{return (await zx.detect(img)).map(c=>normalizeIsbn(c.rawValue)).filter(Boolean)}catch{zx=null;return []}}
// Gedruckte ISBN ohne Strichcode: steht klein am Rand, daher unteres und oberes Drittel vergrößert lesen.
async function printedIsbn(c,say){
  for(const y of [.62,0]){const i=findIsbn((await ocr(draw(c,c.width,c.height,2400,[0,y,1,.38]),say,false,'11')).text);if(i)return i}
  return '';
}
// Alle Strichcodes eines Fotos, ohne Texterkennung
async function codesFromCanvas(c){
  const l=[];for(const max of [3200,2000,1300]){l.push(...eanAll(pixels(draw(c,c.width,c.height,max))));await new Promise(r=>setTimeout(r))}
  l.push(...await readZxing(c));
  // Schief fotografierte, niedrige Strichcodes: leicht gedreht nochmals suchen.
  if(!l.length){const k=draw(c,c.width,c.height,2000);for(const g of [-5,5,-10,10]){l.push(...eanAll(pixels(drehen(k,g))));if(l.length)break;await new Promise(r=>setTimeout(r))}}
  return [...new Set(l)];
}
async function isbnsFromCanvas(c,say){
  const l=await codesFromCanvas(c);if(l.length)return l;
  const i=findIsbn((await ocr(draw(c,c.width,c.height,2200),say)).text)||await printedIsbn(c,say);return i?[i]:[];
}
// Liefert {isbns} | {foto:File} | null
function scanCamera(){
  loadZxing();
  return new Promise(done=>{
    let on=true,stream=null,out=null;
    const video=h('video',{playsinline:'',muted:''}),msg=h('p',{role:'status'},'Kamera wird gestartet …');video.muted=true;
    const pick=h('input',{type:'file',accept:'image/*',capture:'environment',class:'hide',id:'scanfoto',onchange:e=>{const f=e.target.files[0];if(f){out={foto:f};d.close()}}});
    const foto=h('label',{class:'btn',for:'scanfoto'},'Foto der ISBN aufnehmen');
    const d=dialog('Strichcode scannen',[h('div',{class:'cam'},video,h('div',{class:'frame','aria-hidden':'true'})),msg,foto,pick],[['Abbrechen',()=>{}]],()=>{on=false;stream?.getTracks().forEach(t=>t.stop());document.removeEventListener('visibilitychange',hide);done(out)});
    const hide=()=>{if(document.hidden&&stream)d.close()};document.addEventListener('visibilitychange',hide);
    (async()=>{
      try{
        if(!navigator.mediaDevices?.getUserMedia)throw Error('keine');
        const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
        if(!on){s.getTracks().forEach(t=>t.stop());return}
        stream=s;video.srcObject=s;await video.play();
      }catch(e){if(on)msg.textContent=e.name==='NotAllowedError'?'Der Kamerazugriff wurde abgelehnt. Nutze das Foto oder erlaube die Kamera in den Einstellungen.':'Die Kamera ist nicht verfügbar. Nutze das Foto.';foto.classList.add('main');return}
      msg.textContent='Halte den Strichcode in den Rahmen.';const t0=performance.now();let n=0,hint=false;
      while(on){
        const w=video.videoWidth,ht=video.videoHeight;
        if(w){
          // Abwechselnd ganze Breite und vergrößerte Mitte: hilft bei kleinen Strichcodes.
          const c=n%2?draw(video,w,ht,1400,[.2,.25,.6,.5]):draw(video,w,ht,1280,[0,.2,1,.6]);
          let isbns=eanAll(pixels(c));if(!isbns.length&&n%3===0)isbns=await readZxing(c);n++;
          if(isbns.length&&on){out={isbns};navigator.vibrate?.(60);d.close();return}
        }
        if(!hint&&performance.now()-t0>5000){hint=true;foto.classList.add('main');msg.textContent='Noch nichts erkannt. Etwas mehr Abstand hilft oft, oder du fotografierst die ISBN.'}
        await new Promise(r=>setTimeout(r,70));
      }
    })();
  });
}

'use strict';
// Bilder verkleinern, zuschneiden und Text lokal erkennen.
function draw(src,sw,sh,max,crop=[0,0,1,1]){
  const w=sw*crop[2],h=sh*crop[3],k=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));
  c.getContext('2d',{willReadFrequently:true}).drawImage(src,sw*crop[0],sh*crop[1],w,h,0,0,c.width,c.height);return c;
}
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height);
async function fileToCanvas(file,max=2400){
  let b;try{b=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{
    const u=URL.createObjectURL(file);try{b=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=u});return draw(b,b.naturalWidth,b.naturalHeight,max)}finally{URL.revokeObjectURL(u)}
  }
  const c=draw(b,b.width,b.height,max);b.close?.();return c;
}
async function canvasToImage(c,quelle,max=700){
  const s=draw(c,c.width,c.height,max),blob=await new Promise(r=>s.toBlob(r,'image/jpeg',.8));
  if(!blob)throw Error('Das Bild konnte nicht verarbeitet werden.');
  return {id:uid(),typ:'image/jpeg',quelle,daten:await blob.arrayBuffer()};
}
async function blobToImage(blob,quelle){return canvasToImage(await fileToCanvas(blob,1400),quelle)}
const loadScript=(u,cors)=>new Promise((ok,no)=>{const s=document.createElement('script');if(cors)s.crossOrigin='anonymous';s.src=u;s.onload=ok;s.onerror=()=>{s.remove();no(Error('Laden fehlgeschlagen'))};document.head.append(s)});
let ocrWorker=null,ocrSay=()=>{};
async function ocr(canvas,say){
  ocrSay=say||(()=>{});const at=p=>new URL('vendor/tesseract/'+p,document.baseURI).href;
  if(!window.Tesseract)await loadScript(at('tesseract.min.js'));
  ocrWorker||=Tesseract.createWorker('deu',1,{workerPath:at('worker.min.js'),corePath:at('core/tesseract-core-lstm.wasm.js'),langPath:at('lang'),
    logger:m=>ocrSay(m.status==='recognizing text'?'Text wird gelesen: '+Math.round(m.progress*100)+' %':'Texterkennung wird vorbereitet …')}).catch(e=>{ocrWorker=null;throw e});
  const {data}=await (await ocrWorker).recognize(canvas);
  // Größte Schrift zuerst: auf dem Umschlag ist das meist der Titel.
  const zeilen=(data.lines||[]).map(l=>({text:l.text.replace(/[|_~«»<>{}\[\]\\]/g,' ').replace(/\s+/g,' ').trim(),h:l.bbox.y1-l.bbox.y0,y:l.bbox.y0,conf:l.confidence}))
    .filter(l=>l.conf>35&&(l.text.match(/\p{L}/gu)||[]).length>=2);
  return {text:data.text,zeilen};
}
// Zuschneiden mit vier Ecken. Liefert Canvas oder null bei Abbruch.
function cropDialog(src){
  return new Promise(done=>{
    let cur=src,box=[.06,.04,.88,.92],drag=null;
    const view=h('canvas',{class:'cropimg'}),frame=h('div',{class:'cropbox'}),wrap=h('div',{class:'cropwrap'},view,frame);
    const corners=['nw','ne','sw','se'].map(k=>h('i',{class:'grip '+k,'data-k':k}));frame.append(...corners);
    const paint=()=>{Object.assign(frame.style,{left:box[0]*100+'%',top:box[1]*100+'%',width:box[2]*100+'%',height:box[3]*100+'%'})};
    const show=()=>{const s=draw(cur,cur.width,cur.height,1000);view.width=s.width;view.height=s.height;view.getContext('2d').drawImage(s,0,0);wrap.style.aspectRatio=s.width+'/'+s.height;wrap.style.maxWidth='min(100%, '+(52*s.width/s.height).toFixed(1)+'vh)';paint()};
    wrap.onpointerdown=e=>{const r=wrap.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;drag={k:e.target.dataset.k||(e.target===frame?'move':''),x,y,b:[...box]};if(drag.k){wrap.setPointerCapture(e.pointerId);e.preventDefault()}else drag=null};
    wrap.onpointermove=e=>{
      if(!drag)return;const r=wrap.getBoundingClientRect(),dx=(e.clientX-r.left)/r.width-drag.x,dy=(e.clientY-r.top)/r.height-drag.y,m=.08;let [x,y,w,ht]=drag.b;
      if(drag.k==='move'){x=Math.min(1-w,Math.max(0,x+dx));y=Math.min(1-ht,Math.max(0,y+dy))}
      else{let x2=x+w,y2=y+ht;if(drag.k.includes('w'))x=Math.min(x2-m,Math.max(0,x+dx));else x2=Math.max(x+m,Math.min(1,x2+dx));if(drag.k.includes('n'))y=Math.min(y2-m,Math.max(0,y+dy));else y2=Math.max(y+m,Math.min(1,y2+dy));w=x2-x;ht=y2-y}
      box=[x,y,w,ht];paint();
    };
    wrap.onpointerup=wrap.onpointercancel=()=>{drag=null};
    const d=dialog('Bild zuschneiden',[h('p',{class:'muted'},'Ziehe die Ecken an den Rand des Umschlags.'),wrap],[
      ['Übernehmen',()=>{out=draw(cur,cur.width,cur.height,2400,box)},'main'],['Ganzes Bild',()=>{out=cur}],
      ['Drehen',()=>{const c=document.createElement('canvas');c.width=cur.height;c.height=cur.width;const x=c.getContext('2d',{willReadFrequently:true});x.translate(c.width,0);x.rotate(Math.PI/2);x.drawImage(cur,0,0);cur=c;box=[.06,.04,.88,.92];show();return false}],
      ['Abbrechen',()=>{}]],()=>done(out));
    let out=null;show();
  });
}

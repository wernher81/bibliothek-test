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
// Umschläge: Schrift örtlich vom Grund trennen und Rahmenlinien löschen, sonst liest Tesseract Kästen als Bild.
function flatten(src,hell){
  const c=draw(src,src.width,src.height,1000),x=c.getContext('2d',{willReadFrequently:true}),im=x.getImageData(0,0,c.width,c.height),d=im.data,W=c.width,H=c.height,n=W*H;
  const g=new Uint8Array(n),S=new Float64Array((W+1)*(H+1)),ink=new Uint8Array(n),weg=new Uint8Array(n),R=20;
  for(let i=0,k=0;i<n;i++,k+=4)g[i]=hell?255-Math.max(d[k],d[k+1],d[k+2]):Math.min(d[k],d[k+1],d[k+2]);
  for(let y=0;y<H;y++)for(let i=0,z=0;i<W;i++){z+=g[y*W+i];S[(y+1)*(W+1)+i+1]=S[y*(W+1)+i+1]+z}
  for(let y=0;y<H;y++)for(let i=0;i<W;i++){
    const x0=Math.max(0,i-R),x1=Math.min(W,i+R+1),y0=Math.max(0,y-R),y1=Math.min(H,y+R+1);
    ink[y*W+i]=g[y*W+i]<(S[y1*(W+1)+x1]-S[y0*(W+1)+x1]-S[y1*(W+1)+x0]+S[y0*(W+1)+x0])/((x1-x0)*(y1-y0))-12?1:0;
  }
  const min=Math.round(W/6),laeufe=(outer,inner,at)=>{for(let o=0;o<outer;o++)for(let i=0,start=0;i<=inner;i++)if(i===inner||!ink[at(o,i)]){if(i-start>=min)for(let j=start;j<i;j++)weg[at(o,j)]=1;start=i+1}};
  laeufe(H,W,(o,i)=>o*W+i);laeufe(W,H,(o,i)=>i*W+o);
  for(let y=0;y<H;y++)for(let i=0;i<W;i++)if(weg[y*W+i])for(let v=Math.max(0,y-2);v<=Math.min(H-1,y+2);v++)for(let u=Math.max(0,i-2);u<=Math.min(W-1,i+2);u++)ink[v*W+u]=0;
  for(let i=0,k=0;i<n;i++,k+=4){d[k]=d[k+1]=d[k+2]=ink[i]?0:255;d[k+3]=255}
  x.putImageData(im,0,0);return c;
}
// umschlag: mehrere Durchgänge für verstreuten Text, je Stelle bleibt die beste Lesung.
async function ocr(canvas,say,umschlag=false,modus='3'){
  let nr=1;const von=umschlag?4:1;
  ocrSay=m=>say?.(m.status==='recognizing text'?'Text wird gelesen: '+Math.round((nr-1+m.progress)/von*100)+' %':'Texterkennung wird vorbereitet …');
  const at=p=>new URL('vendor/tesseract/'+p,document.baseURI).href;
  if(!window.Tesseract)await loadScript(at('tesseract.min.js'));
  ocrWorker||=Tesseract.createWorker('deu',1,{workerPath:at('worker.min.js'),corePath:at('core/tesseract-core-lstm.wasm.js'),langPath:at('lang'),
    logger:m=>ocrSay(m)}).catch(e=>{ocrWorker=null;throw e});
  const w=await ocrWorker,alle=[];let text='';
  const lauf=async(c,psm,conf)=>{
    await w.setParameters({tessedit_pageseg_mode:psm});const {data}=await w.recognize(c),k=canvas.width/c.width;text+=data.text+'\n';
    for(const l of data.lines||[]){
      const t=l.text.replace(/[|_~«»<>{}\[\]\\]/g,' ').replace(/\s+/g,' ').trim(),b=l.bbox,n=(t.match(/\p{L}/gu)||[]).length;
      if(l.confidence>conf&&n>=2)alle.push({text:t,h:(b.y1-b.y0)*k,y:b.y0*k,y1:b.y1*k,x:b.x0*k,x1:b.x1*k,conf:l.confidence,wert:l.confidence*Math.sqrt(Math.min(n,12))});
    }
    nr++;
  };
  await lauf(canvas,modus,35);
  if(umschlag){await lauf(draw(canvas,canvas.width,canvas.height,1000),'11',60);await lauf(flatten(canvas),'11',60);await lauf(flatten(canvas,true),'11',60)}
  const zeilen=[];
  for(const l of alle.sort((a,b)=>b.wert-a.wert)){
    const da=zeilen.some(z=>Math.min(z.y1,l.y1)-Math.max(z.y,l.y)>.4*Math.min(z.h,l.h)&&Math.min(z.x1,l.x1)-Math.max(z.x,l.x)>.3*Math.min(z.x1-z.x,l.x1-l.x));
    if(!da)zeilen.push(l);
  }
  return {text,zeilen};
}
const drehen=(c,grad)=>{const q=grad%180!==0,o=document.createElement('canvas');o.width=q?c.height:c.width;o.height=q?c.width:c.height;const x=o.getContext('2d',{willReadFrequently:true});x.translate(o.width/2,o.height/2);x.rotate(grad*Math.PI/180);x.drawImage(c,-c.width/2,-c.height/2);return o};
// Schmale Fotos sind meist Buchrücken: Leserichtung in allen vier Lagen kurz probieren, dann gründlich lesen.
async function ocrGedreht(canvas,say){
  let best=canvas;
  if(Math.max(canvas.width,canvas.height)>2.2*Math.min(canvas.width,canvas.height)){
    let wert=-1;for(const g of [0,90,270,180]){
      const c=drehen(canvas,g),r=await ocr(flatten(c),()=>say?.('Leserichtung wird gesucht …'),false,'11'),n=r.zeilen.filter(z=>z.conf>60).reduce((s,z)=>s+z.wert,0);
      if(n>wert){wert=n;best=c}
    }
  }
  return ocr(draw(best,best.width,best.height,2000),say,true);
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

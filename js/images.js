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
function flatten(src,hell,max=1000){
  const c=draw(src,src.width,src.height,max),x=c.getContext('2d',{willReadFrequently:true}),im=x.getImageData(0,0,c.width,c.height),d=im.data,W=c.width,H=c.height,n=W*H;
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
  let nr=1;const von=umschlag?7:1;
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
  // Mehrere Größen: Je nach Schrift trifft einmal die eine, einmal die andere.
  if(umschlag){for(const g of [700,1000,1200,1500])await lauf(flatten(canvas,false,g),'11',55);await lauf(draw(canvas,canvas.width,canvas.height,1200),'11',60);await lauf(flatten(canvas,true),'11',60)}
  // Lesungen derselben Stelle sammeln, gleiche Texte bestärken einander.
  const stellen=[],key=t=>fold(t).replace(/[^\p{L}\p{N}]/gu,'');
  for(const l of alle.sort((a,b)=>b.wert-a.wert)){
    const da=stellen.find(([z])=>Math.min(z.y1,l.y1)-Math.max(z.y,l.y)>.4*Math.min(z.h,l.h)&&Math.min(z.x1,l.x1)-Math.max(z.x,l.x)>.3*Math.min(z.x1-z.x,l.x1-l.x));
    if(da)da.push(l);else stellen.push([l]);
  }
  const zeilen=stellen.map(g=>{const sum={};for(const l of g)sum[key(l.text)]=(sum[key(l.text)]||0)+l.wert;return g.reduce((a,b)=>sum[key(b.text)]>sum[key(a.text)]?b:a)});
  return {text,zeilen};
}
const drehen=(c,grad)=>{const q=Math.abs(grad)%180===90,o=document.createElement('canvas');o.width=q?c.height:c.width;o.height=q?c.width:c.height;const x=o.getContext('2d',{willReadFrequently:true});x.translate(o.width/2,o.height/2);x.rotate(grad*Math.PI/180);x.drawImage(c,-c.width/2,-c.height/2);return o};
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
// Buchrand vorschlagen, Ecken einzeln verschiebbar, danach entzerren. Liefert Canvas oder null bei Abbruch.
// regal: Fach oder Schrank statt Buch. Dort bliebe die Randerkennung an einzelnen Büchern hängen, der Rahmen beginnt daher beim ganzen Bild.
// Geliefert wird dann kein Bild, sondern nur der Rahmen {viertel,ecken}. start ist ein schon gespeicherter Rahmen.
function cropDialog(src,max=2400,regal=false,start=null){
  return new Promise(done=>{
    let cur=src,ecken,drag=null,out=null,viertel=0;const ganz=()=>[[0,0],[1,0],[1,1],[0,1]];
    if(start){viertel=start.viertel||0;if(viertel)cur=drehen(src,viertel*90)}let merk=start?.ecken||null;
    const view=h('canvas',{class:'cropimg'}),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),dunkel=document.createElementNS(svg.namespaceURI,'path'),linie=document.createElementNS(svg.namespaceURI,'path');
    svg.setAttribute('viewBox','0 0 1 1');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('class','cropsvg');dunkel.setAttribute('class','dunkel');linie.setAttribute('class','linie');svg.append(dunkel,linie);
    const grips=['links oben','rechts oben','rechts unten','links unten'].map((t,i)=>h('i',{class:'grip','data-k':i,'aria-label':'Ecke '+t})),lupe=h('canvas',{class:'lupe',width:240,height:240,hidden:true}),text=h('p',{class:'muted'}),wrap=h('div',{class:'cropwrap'+(regal?' regal':'')},view,svg,grips,lupe);
    const paint=()=>{const d='M'+ecken.map(e=>e.join(' ')).join('L')+'Z';dunkel.setAttribute('d','M0 0H1V1H0Z'+d);linie.setAttribute('d',d);grips.forEach((g,i)=>{g.style.left=ecken[i][0]*100+'%';g.style.top=ecken[i][1]*100+'%'})};
    const show=()=>{
      const s=draw(cur,cur.width,cur.height,1000);view.width=s.width;view.height=s.height;view.getContext('2d').drawImage(s,0,0);wrap.style.aspectRatio=s.width+'/'+s.height;wrap.style.maxWidth='min(100%, '+(52*s.width/s.height).toFixed(1)+'vh)';
      let f=null;if(!regal)try{f=findBook(cur)}catch(e){console.error(e)}
      // Etwas nach innen, damit kein Streifen vom Hintergrund bleibt
      if(f){const m=[0,1].map(k=>f.ecken.reduce((a,e)=>a+e[k],0)/4);ecken=f.ecken.map(e=>e.map((v,k)=>m[k]+(v-m[k])*.99))}else ecken=regal?merk||ganz():[[.06,.04],[.94,.04],[.94,.96],[.06,.96]];
      text.textContent=regal?'Ziehe die vier Ecken an den Rand des Fachs oder Schranks. Schräge Fotos werden dabei gerade gerückt.':f?'Buch erkannt. Passt der Rahmen nicht, ziehe die Ecken zurecht. Schräge Fotos werden gerade gerückt.':'Der Buchrand wurde nicht erkannt. Ziehe die vier Ecken an den Rand des Buchs.';paint();
    };
    // Lupe, weil der Finger die Ecke verdeckt
    const zoom=i=>{const [x,y]=ecken[i],c=lupe.getContext('2d'),r=cur.width*.07;c.fillStyle='#000';c.fillRect(0,0,240,240);
      // Ausschnitt selbst auf das Bild begrenzen: Safari verschiebt ihn sonst, sobald er über den Rand ragt.
      const k=120/r,px=x*cur.width,py=y*cur.height,l=Math.max(0,px-r),o=Math.max(0,py-r),re=Math.min(cur.width,px+r),u=Math.min(cur.height,py+r);c.drawImage(cur,l,o,re-l,u-o,(l-px+r)*k,(o-py+r)*k,(re-l)*k,(u-o)*k);
      // Die beiden Kanten des Rahmens mitzeichnen
      for(const j of [(i+1)%4,(i+3)%4]){c.strokeStyle='#ffb547';c.lineWidth=3;c.beginPath();c.moveTo(120,120);c.lineTo(120+(ecken[j][0]*cur.width-px)*k,120+(ecken[j][1]*cur.height-py)*k);c.stroke()}
      c.strokeStyle='#fff';c.lineWidth=3;c.beginPath();c.moveTo(120,95);c.lineTo(120,145);c.moveTo(95,120);c.lineTo(145,120);c.stroke();lupe.className='lupe '+(x<.5?'rechts':'links')};
    const konvex=e=>e.every((a,i)=>{const b=e[(i+1)%4],c=e[(i+2)%4];return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>.002});
    const pos=e=>{const r=wrap.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
    wrap.onpointerdown=e=>{const k=e.target.dataset?.k;if(k===undefined)return;const [x,y]=pos(e);drag={k:Number(k),dx:ecken[k][0]-x,dy:ecken[k][1]-y};wrap.setPointerCapture(e.pointerId);e.preventDefault();zoom(drag.k);lupe.hidden=false};
    wrap.onpointermove=e=>{if(!drag)return;const [x,y]=pos(e),neu=ecken.map(v=>v);neu[drag.k]=[x+drag.dx,y+drag.dy].map(v=>Math.min(1,Math.max(0,v)));if(konvex(neu)){ecken=neu;paint();zoom(drag.k)}};
    wrap.onpointerup=wrap.onpointercancel=()=>{drag=null;lupe.hidden=true};
    dialog('Bild zuschneiden',[text,wrap],[
      ['Übernehmen',()=>{const rund=v=>Math.round(v*1e4)/1e4;out=!regal?straighten(cur,ecken,max):{viertel,ecken:ecken.every((e,i)=>e.every((v,k)=>Math.abs(v-ganz()[i][k])<.004))?null:ecken.map(e=>e.map(rund))}},'main'],['Ganzes Bild',()=>{out=regal?{viertel,ecken:null}:cur}],
      ['Drehen',()=>{cur=drehen(cur,90);viertel=(viertel+1)%4;if(regal){const e=ecken.map(([x,y])=>[1-y,x]);merk=[e[3],e[0],e[1],e[2]]}show();return false}],
      ['Abbrechen',()=>{}]],()=>done(out));
    show();
  });
}

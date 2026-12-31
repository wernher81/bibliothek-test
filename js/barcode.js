'use strict';
// Eigener EAN-13-Leser für ISBN-Strichcodes. Arbeitet nur lokal auf dem Bild.
const EAN_L=[[3,2,1,1],[2,2,2,1],[2,1,2,2],[1,4,1,1],[1,1,3,2],[1,2,3,1],[1,1,1,4],[1,3,1,2],[1,2,1,3],[3,1,1,2]];
const EAN_G=EAN_L.map(p=>[...p].reverse());
const EAN_FIRST=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
function eanDigit(r,i,sets){
  const sum=r[i]+r[i+1]+r[i+2]+r[i+3];let best=9,out=null;
  for(const [name,set] of sets)for(let d=0;d<10;d++){
    let e=0;for(let k=0;k<4;k++)e+=Math.abs(r[i+k]*7/sum-set[d][k]);
    if(e<best){best=e;out=[d,name]}
  }
  return best<1.7?out:null;
}
function eanFromRuns(r,first){
  // r: Lauflängen, abwechselnd dunkel/hell; first: Index des ersten dunklen Laufs
  for(let i=first;i+59<=r.length;i+=2){
    const unit=(r[i]+r[i+1]+r[i+2])/3;
    if(Math.max(r[i],r[i+1],r[i+2])>unit*1.7||Math.min(r[i],r[i+1],r[i+2])<unit*.4)continue;
    let total=0;for(let k=0;k<59;k++)total+=r[i+k];
    if(Math.abs(total/95-unit)>unit*.45)continue;
    let ok=true,digits='',parity='',p=i+3;
    for(let k=0;k<6&&ok;k++,p+=4){const d=eanDigit(r,p,[['L',EAN_L],['G',EAN_G]]);if(!d)ok=false;else{digits+=d[0];parity+=d[1]}}
    if(!ok)continue;
    p+=5;
    for(let k=0;k<6&&ok;k++,p+=4){const d=eanDigit(r,p,[['L',EAN_L]]);if(!d)ok=false;else digits+=d[0]}
    const lead=EAN_FIRST.indexOf(parity);
    if(ok&&lead>=0&&isbn13Ok(lead+digits))return lead+digits;
  }
  return '';
}
function eanScanLine(v){
  const n=v.length,win=Math.max(12,Math.round(n/40)),lo=new Float32Array(n),hi=new Float32Array(n);
  for(let b=0;b<n;b+=win){let a=255,z=0;for(let i=Math.max(0,b-win);i<Math.min(n,b+2*win);i++){if(v[i]<a)a=v[i];if(v[i]>z)z=v[i]}for(let i=b;i<Math.min(n,b+win);i++){lo[i]=a;hi[i]=z}}
  const runs=[];let last=0,dark=null,first=0;
  for(let i=0;i<n;i++){
    const t=(lo[i]+hi[i])/2,isDark=hi[i]-lo[i]>28&&v[i]<t;
    if(dark===null){dark=isDark;first=isDark?0:1;continue}
    if(isDark!==dark){
      const a=v[i-1]-t,b=v[i]-t,x=a===b?i:i-1+Math.min(1,Math.max(0,a/(a-b)))+.5;
      runs.push(x-last);last=x;dark=isDark;
    }
  }
  runs.push(n-last);
  const hit=eanFromRuns(runs,first);if(hit)return hit;
  const back=runs.slice().reverse();
  return eanFromRuns(back,dark?0:1);
}
const eanFromImage=(img,step)=>eanScan(img,step,false)[0]||'';
const eanAll=img=>eanScan(img,0,true);
// alle: ganzes Bild absuchen, weil auf Rückseiten oft mehrere Strichcodes kleben.
function eanScan(img,step,alle){
  // Zwei übereinstimmende Zeilen nötig, damit Zufallstreffer ausscheiden.
  const {width:w,height:h,data}=img,g=new Uint8Array(w*h),votes=new Map(),hits=[];
  for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(data[j]*77+data[j+1]*150+data[j+2]*29)>>8;
  const line=(len,at)=>{const v=new Float32Array(len);for(let i=0;i<len;i++)v[i]=at(i);const c=eanScanLine(v);if(!c)return false;const n=(votes.get(c)||0)+1;votes.set(c,n);if(n===2)hits.push(c);return hits.length&&!alle};
  const s=step||Math.max(3,Math.round(h/90));
  for(let y=2;y<h-2;y+=s){const o=y*w;if(line(w,i=>(g[o-w+i]+g[o+i]+g[o+w+i])/3))return hits}
  const sx=step||Math.max(3,Math.round(w/90));
  for(let x=2;x<w-2;x+=sx){if(line(h,i=>{const o=i*w+x;return (g[o-1]+g[o]+g[o+1])/3}))return hits}
  return hits;
}

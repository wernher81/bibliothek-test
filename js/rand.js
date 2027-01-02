'use strict';
// Buchränder auf einem Foto finden und entzerren. Arbeitet nur lokal.
// Ecken sind Anteile 0..1 in der Reihenfolge links oben, rechts oben, rechts unten, links unten.
function findBook(src){
  const c=draw(src,src.width,src.height,340),W=c.width,H=c.height,p=pixels(c).data,n=W*H,B=[0,1,2].map(k=>{
    // leichtes Weichzeichnen gegen Papierstruktur und Rauschen
    const a=new Float32Array(n),b=new Float32Array(n);for(let i=0;i<n;i++)a[i]=p[i*4+k];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++)b[y*W+x]=(a[y*W+Math.max(0,x-1)]+2*a[y*W+x]+a[y*W+Math.min(W-1,x+1)])/4;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++)a[y*W+x]=(b[Math.max(0,y-1)*W+x]+2*b[y*W+x]+b[Math.min(H-1,y+1)*W+x])/4;return a});
  const at=(k,x,y)=>B[k][Math.min(H-1,Math.max(0,Math.round(y)))*W+Math.min(W-1,Math.max(0,Math.round(x)))];
  // Geraden: u = Laufrichtung, v = u*tan+b. Senkrechte: u=y, v=x. Waagrechte: u=x, v=y.
  const T=41,maxT=.42,tan=i=>(i/(T-1)*2-1)*maxT;
  const lines=quer=>{
    const U=quer?W:H,V=quer?H:W,off=Math.ceil(U*maxT),R=V+2*off,acc=new Float32Array(T*R),px=(k,u,v)=>quer?at(k,u,v):at(k,v,u);
    for(let u=2;u<U-2;u++)for(let v=2;v<V-2;v++){
      let g=0,q=0;for(let k=0;k<3;k++){const a=px(k,u,v+2)-px(k,u,v-2);if(Math.abs(a)>Math.abs(g)){g=a;q=px(k,u+2,v)-px(k,u-2,v)}}
      if(Math.abs(g)<9)continue;const s=-q/g;if(Math.abs(s)>maxT+.15)continue;
      const m=Math.min(40,Math.abs(g)),t0=Math.round((s/maxT+1)/2*(T-1));
      for(let t=Math.max(0,t0-3);t<=Math.min(T-1,t0+3);t++)acc[t*R+Math.round(v-u*tan(t))+off]+=m;
    }
    const out=[];
    for(let z=0;z<22;z++){
      let best=0,bi=-1;for(let i=0;i<acc.length;i++)if(acc[i]>best){best=acc[i];bi=i}
      if(best<U*4)break;const t=Math.floor(bi/R),b=bi%R-off,m=tan(t);out.push({m,b});
      for(let t2=0;t2<T;t2++)for(let r=0;r<R;r++){const d0=r-off-b,d1=d0+(tan(t2)-m)*U;if(Math.abs(d0+d1)/2<4&&Math.abs(d0-d1)<14)acc[t2*R+r]=0}
    }
    // Wie deutlich unterscheiden sich beide Seiten der Geraden? Dünne Zierlinien zählen dadurch kaum.
    for(const l of out){l.s=new Float32Array(U+1);for(let u=0;u<U;u++){const v=u*l.m+l.b;let d=0;
      if(v>-2&&v<V+1)for(let k=0;k<3;k++)d=Math.max(d,Math.abs((px(k,u,v+4)+px(k,u,v+6))-(px(k,u,v-4)+px(k,u,v-6)))/2);l.s[u+1]=l.s[u]+Math.min(1,d/22)}}
    // Bildrand als Notlösung, wenn das Buch hinausragt
    for(const b of [0,V-1]){const l={m:0,b,rand:true,s:new Float32Array(U+1)};for(let u=0;u<U;u++)l.s[u+1]=l.s[u]+.38;out.push(l)}
    return out;
  };
  const vs=lines(false),hs=lines(true),cut=(v,q)=>{const x=(v.m*q.b+v.b)/(1-v.m*q.m);return [x,q.m*x+q.b]};
  const mean=(l,a,b)=>{a=Math.max(0,Math.round(a));b=Math.min(l.s.length-1,Math.round(b));return b-a<10?0:(l.s[b]-l.s[a])/(b-a)};
  let top=null;
  for(const l of vs)for(const r of vs){
    if((r.m-l.m)*H/2+r.b-l.b<W*.1)continue;
    for(const o of hs)for(const u of hs){
      if((u.m-o.m)*W/2+u.b-o.b<H*.1)continue;
      const e=[cut(l,o),cut(r,o),cut(r,u),cut(l,u)];if(e.some(([x,y])=>x<-W*.03||x>W*1.03||y<-H*.03||y>H*1.03))continue;
      let area=0;for(let i=0;i<4;i++){const [a,b]=e[i],[x,y]=e[(i+1)%4];area+=a*y-x*b}area/=2*W*H;if(area<.12)continue;
      const len=(a,b)=>Math.hypot(e[a][0]-e[b][0],e[a][1]-e[b][1]),b1=len(0,1),b2=len(3,2),h1=len(0,3),h2=len(1,2);
      if(Math.min(b1,b2)/Math.max(b1,b2)<.7||Math.min(h1,h2)/Math.max(h1,h2)<.7)continue;
      const s=[mean(l,e[0][1],e[3][1]),mean(r,e[1][1],e[2][1]),mean(o,e[0][0],e[1][0]),mean(u,e[3][0],e[2][0])],lo=Math.min(...s),m=(s[0]+s[1]+s[2]+s[3])/4,rand=[l,r,o,u].filter(x=>x.rand).length;
      if(rand>2||lo<.3||m<.5)continue;
      const w=(m*.6+lo*.4)*Math.pow(area,.3);
      if(!top||w>top.w)top={w,e,m};
    }
  }
  return top&&{ecken:top.e.map(([x,y])=>[Math.min(1,Math.max(0,x/W)),Math.min(1,Math.max(0,y/H))]),guete:top.m};
}
// Wo ein Punkt des alten Bildes nach Drehen und Entzerren liegt (Anteile 0..1)
function punktNeu([x,y],{viertel,ecken}){
  for(let i=0;i<viertel;i++)[x,y]=[1-y,x];if(!ecken)return [x,y];
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=ecken,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,D=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/D,l=(dx1*dy3-dx3*dy1)/D,a=x1-x0+g*x1,b=x3-x0+l*x3,e=y1-y0+g*y1,f=y3-y0+l*y3;
  // x=(a*u+b*v+x0)/(g*u+l*v+1) nach u und v auflösen
  const A=a-g*x,B=b-l*x,C=e-g*y,E=f-l*y,P=x-x0,Q=y-y0,N=A*E-B*C;return [(P*E-B*Q)/N,(A*Q-P*C)/N];
}
// Umkehrung: Punkt des zugeschnittenen Bildes zurück auf das Original
function punktAlt([u,v],{viertel,ecken}){
  let x=u,y=v;
  if(ecken){const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=ecken,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,D=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/D,l=(dx1*dy3-dx3*dy1)/D,t=g*u+l*v+1;
    x=((x1-x0+g*x1)*u+(x3-x0+l*x3)*v+x0)/t;y=((y1-y0+g*y1)*u+(y3-y0+l*y3)*v+y0)/t}
  for(let i=0;i<viertel;i++)[x,y]=[y,1-x];return [x,y];
}
// Viereck in ein gerades Rechteck umrechnen
function straighten(src,ecken,max){
  const S=src.width,Z=src.height,q=ecken.map(([x,y])=>[x*S,y*Z]),d=(a,b)=>Math.hypot(q[a][0]-q[b][0],q[a][1]-q[b][1]);
  let w=Math.max(d(0,1),d(3,2)),h=Math.max(d(0,3),d(1,2));const k=Math.min(1,max/Math.max(w,h));w=Math.max(2,Math.round(w*k));h=Math.max(2,Math.round(h*k));
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,D=dx1*dy2-dx2*dy1,
    g=(dx3*dy2-dx2*dy3)/D,l=(dx1*dy3-dx3*dy1)/D,a=x1-x0+g*x1,b=x3-x0+l*x3,e=y1-y0+g*y1,f=y3-y0+l*y3;
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true}),out=ctx.createImageData(w,h),o=out.data,s=pixels(src).data;
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
    const u=(x+.5)/w,v=(y+.5)/h,t=g*u+l*v+1,sx=Math.min(S-1.001,Math.max(0,(a*u+b*v+x0)/t-.5)),sy=Math.min(Z-1.001,Math.max(0,(e*u+f*v+y0)/t-.5)),X=sx|0,Y=sy|0,fx=sx-X,fy=sy-Y,j=(Y*S+X)*4,m=j+S*4,A=(1-fx)*(1-fy),Bq=fx*(1-fy),C=(1-fx)*fy,E=fx*fy;
    o[i]=s[j]*A+s[j+4]*Bq+s[m]*C+s[m+4]*E;o[i+1]=s[j+1]*A+s[j+5]*Bq+s[m+1]*C+s[m+5]*E;o[i+2]=s[j+2]*A+s[j+6]*Bq+s[m+2]*C+s[m+6]*E;o[i+3]=255;
  }
  ctx.putImageData(out,0,0);return c;
}

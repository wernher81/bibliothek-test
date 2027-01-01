'use strict';
// Kleine oder unscharfe ISBN-Strichcodes: Stelle suchen, gerade drehen, vergrößern und gegen weiche Muster vergleichen.
// Genutzt wird, dass eine ISBN mit 978 oder 979 beginnt. Damit steht die Abfolge der Zeichensätze fest.
const FEIN=(()=>{
  const bits=(p,start)=>{let s='',b=start;for(const n of p){s+=String(b).repeat(n);b=1-b}return s},S=4,gauss=(a,s)=>{const r=Math.ceil(3*s),k=[];let z=0;for(let i=-r;i<=r;i++){k.push(Math.exp(-i*i/2/s/s));z+=k[i+r]}return a.map((_,i)=>k.reduce((m,w,j)=>m+w*(a[Math.min(a.length-1,Math.max(0,i+j-r))]),0)/z)};
  const norm=a=>{const m=a.reduce((x,y)=>x+y,0)/a.length,v=Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m),0))||1;return a.map(x=>(x-m)/v)};
  // Muster je Ziffer samt Nachbarstrichen, in vier Unterteilungen pro Strichbreite
  const soft=(b,vor,nach,s)=>norm(gauss([...vor+b+nach].flatMap(c=>Array(S).fill(Number(c))),s*S).slice(vor.length*S,(vor.length+7)*S));
  const sets=[.35,.7,1.05].map(s=>({L:EAN_L.map(p=>soft(bits(p,0),'01','01',s)),G:EAN_G.map(p=>soft(bits(p,0),'01','01',s)),R:EAN_L.map(p=>soft(bits(p,1),'10','10',s))}));
  const folge=EAN_FIRST[9]+'RRRRRR';
  // p: Helligkeitsprofil (dunkel = hoch), a/b: ungefährer Anfang und Ende
  function lesen(p,a,b){
    const at=x=>{const i=Math.floor(x),f=x-i;return i<0||i+1>=p.length?0:p[i]*(1-f)+p[i+1]*f},weit=b-a;let best=null;
    const probe=(x0,m,set)=>{
      let sum=0,z='',v=new Float32Array(7*S);
      for(let d=0;d<12;d++){
        const von=x0+m*(d<6?3+7*d:8+7*d);let mw=0,q=0;
        for(let i=0;i<7*S;i++){v[i]=at(von+(i+.5)*m/S);mw+=v[i]}mw/=7*S;for(let i=0;i<7*S;i++){v[i]-=mw;q+=v[i]*v[i]}q=Math.sqrt(q)||1;
        let t=-2,zi=0;const M=set[folge[d]];for(let n=0;n<10;n++){let c=0;for(let i=0;i<7*S;i++)c+=v[i]*M[n][i];if(c>t){t=c;zi=n}}
        sum+=t/q;z+=zi;if(d===3&&sum<1.6)return null;
      }
      return {r:sum/12,z:'9'+z,x0,m};
    };
    const mm=weit/95;
    for(const set of sets){
      let top=null;const nimm=r=>{if(r&&(!top||r.r>top.r))top=r};
      for(let i=-8;i<=8;i++)for(let j=-10;j<=10;j++){const m=mm*(1+i*.012);nimm(probe(a+(95*(mm-m))/2+j*m*.35,m,set))}
      if(!top)continue;const {x0,m}=top;for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)nimm(probe(x0+j*m*.1-i*.0025*m*47,m*(1+i*.0025),set));
      if(!best||top.r>best.r)best=top;
    }
    return best;
  }
  // Felder mit vielen gleich gerichteten Kanten sind Kandidaten für Strichcodes
  function suche(c,max){
    const k=draw(c,c.width,c.height,max),W=k.width,H=k.height,d=pixels(k).data,g=new Float32Array(W*H);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=d[j]*.3+d[j+1]*.59+d[j+2]*.11;
    const Z=10,w=Math.floor(W/Z),h=Math.floor(H/Z),e=new Float32Array(w*h),xx=new Float32Array(w*h),yy=new Float32Array(w*h),xy=new Float32Array(w*h);
    for(let y=1;y<h*Z-1;y++)for(let x=1;x<w*Z-1;x++){const i=y*W+x,a=g[i+1]-g[i-1],b=g[i+W]-g[i-W],q=(y/Z|0)*w+(x/Z|0);xx[q]+=a*a;yy[q]+=b*b;xy[q]+=a*b}
    const win=new Float32Array(w*h),gut=new Uint8Array(w*h);
    for(let i=0;i<w*h;i++){const s=xx[i]+yy[i],u=Math.hypot(xx[i]-yy[i],2*xy[i]);e[i]=s/(Z*Z);win[i]=Math.atan2(2*xy[i],xx[i]-yy[i])/2;gut[i]=e[i]>250&&u>.72*s?1:0}
    const weg=new Uint8Array(w*h),out=[],nah=(a,b)=>{let t=Math.abs(a-b)%Math.PI;return Math.min(t,Math.PI-t)<.2};
    for(let s=0;s<w*h;s++)if(gut[s]&&!weg[s]){
      const st=[s],l=[];weg[s]=1;while(st.length){const i=st.pop();l.push(i);const x=i%w,y=i/w|0;for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){const X=x+u,Y=y+v,j=Y*w+X;if(X>=0&&Y>=0&&X<w&&Y<h&&gut[j]&&!weg[j]&&nah(win[j],win[i])){weg[j]=1;st.push(j)}}}
      if(l.length<12)continue;
      let cs=0,sn=0,en=0;for(const i of l){cs+=Math.cos(2*win[i])*e[i];sn+=Math.sin(2*win[i])*e[i];en+=e[i]}const w0=Math.atan2(sn,cs)/2,C=Math.cos(w0),N=Math.sin(w0);
      let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(const i of l){const x=(i%w+.5)*Z,y=((i/w|0)+.5)*Z,u=x*C+y*N,v=-x*N+y*C;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)}
      u0-=Z/2;u1+=Z/2;v0-=Z/2;v1+=Z/2;const br=u1-u0,ho=v1-v0;if(br<60||ho<20||ho>br*2||l.length*Z*Z<br*ho*.45)continue;
      const mu=(u0+u1)/2,mv=(v0+v1)/2;out.push({x:(mu*C-mv*N)/W,y:(mu*N+mv*C)/H,winkel:w0,b:br/W,h:ho/W,wert:en});
    }
    return out.sort((a,b)=>b.wert-a.wert).slice(0,8);
  }
  function stellen(c){
    const l=[];for(const max of [2000,1000])for(const s of suche(c,max))if(!l.some(t=>Math.hypot(t.x-s.x,t.y-s.y)<.02&&Math.abs(t.b-s.b)<.2*s.b))l.push(s);return l;
  }
  // Die Kantenrichtung ist nur grob bekannt: Stehen die Striche genau senkrecht, ist das Zeilenmittel am schärfsten.
  function richten(c,s){
    const schaerfe=g=>{const o=ausschnitt(c,{...s,winkel:s.winkel+g},300,.1,.7),d=pixels(o).data,p=new Float32Array(300);for(let y=0;y<o.height;y++)for(let x=0,i=y*1200;x<300;x++,i+=4)p[x]+=d[i+1];let z=0;for(let x=1;x<300;x++)z+=(p[x]-p[x-1])**2;return z};
    let best=0,w=-1;for(let g=-8;g<=8;g++){const z=schaerfe(g*Math.PI/180);if(z>w){w=z;best=g}}
    const mitte=best;for(const f of [-.6,-.3,.3,.6]){const z=schaerfe((mitte+f)*Math.PI/180);if(z>w){w=z;best=mitte+f}}
    return {...s,winkel:s.winkel+best*Math.PI/180};
  }
  // Enden der Strichfolge genauer bestimmen, weil schräge Felder zu breit gemessen werden
  function enden(p,a,b){
    const n=p.length,e=new Float32Array(n),f=Math.round(n/60);let z=0;for(let x=1;x<n;x++)for(let i=Math.max(1,x-f);i<Math.min(n,x+f);i++)e[x]+=Math.abs(p[i]-p[i-1]);
    for(let x=Math.round(a+(b-a)*.25);x<a+(b-a)*.75;x++)z=Math.max(z,e[x]);let l=Math.round((a+b)/2),r=l;while(l>1&&e[l]>z*.22)l--;while(r<n-1&&e[r]>z*.22)r++;return [l+f,r-f];
  }
  // Ausschnitt gerade gedreht und vergrößert; rand in Anteilen der Breite
  function ausschnitt(c,s,breite,rand,hoch){
    const k=breite/(s.b*c.width*(1+2*rand)),o=document.createElement('canvas');o.width=breite;o.height=Math.max(8,Math.round(s.h*c.width*k*hoch));
    const x=o.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,o.width,o.height);x.imageSmoothingQuality='high';x.translate(o.width/2,o.height/2);x.rotate(-s.winkel);x.scale(k,k);x.drawImage(c,-s.x*c.width,-s.y*c.height);return o;
  }
  function codes(c,st=stellen(c)){
    const out=[];
    for(const roh of st){
      const s=richten(c,roh);
      const B=900,R=.2,o=ausschnitt(c,s,B,R,.8),d=pixels(o).data,H=o.height,a0=B*R/(1+2*R),b0=B-a0,ok={};
      const band=(von,bis)=>{const p=new Float32Array(B);for(let y=von;y<bis;y++)for(let x=0,i=y*B*4;x<B;x++,i+=4)p[x]-=d[i]*.3+d[i+1]*.59+d[i+2]*.11;return p};
      // Drei unabhängige Streifen, mindestens zwei müssen dieselbe gültige Nummer ergeben.
      for(const [v,b] of [[.04,.36],[.34,.66],[.64,.96]]){const p=band(Math.floor(H*v),Math.max(Math.floor(H*v)+1,Math.floor(H*b)));
        let r=null;for(const q of [p,p.slice().reverse()])for(const [a,b] of [[a0,b0],enden(q,a0,b0)]){if(b-a<B*.3)continue;const t=lesen(q,a,b);if(t&&(!r||t.r>r.r))r=t}
        if(r&&r.r>.8&&/^97[89]/.test(r.z)&&isbn13Ok(r.z))ok[r.z]=(ok[r.z]||0)+1}
      const z=Object.keys(ok).find(z=>ok[z]>1);if(z&&!out.includes(z))out.push(z);
    }
    return out;
  }
  return {stellen,codes,ausschnitt,lesen};
})();

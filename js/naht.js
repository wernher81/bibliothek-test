'use strict';
// Mehrere Fotos eines Fachs zu einem Bild zusammensetzen. Arbeitet nur lokal.
// Am rechten Foto steht naht:{zu,l,r,s,y}: zu = bildId des linken Fotos, l = Schnitt im linken, r = Schnitt im rechten Foto (Anteile der Breite),
// s = Größe des rechten Fotos im Verhältnis zur Höhe des linken, y = Versatz nach unten (Anteil der Höhe). gut:false heißt: nichts Passendes gefunden.
function nahtBild(c,H){const k=draw2(c,Math.max(8,Math.round(c.width*H/c.height)),H),d=pixels(k).data,n=k.width*H,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=d[i*4];a[i*3+1]=d[i*4+1];a[i*3+2]=d[i*4+2]}return {w:k.width,h:H,a}}
function draw2(c,w,h){const o=document.createElement('canvas');o.width=w;o.height=h;const x=o.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(c,0,0,w,h);return o}
// Streifen um xa im linken Bild, Vergleich mit rechtem Bild an xb: Punkt (dx,dy) links liegt rechts bei (xb+dx/s, h/2+(dy-y)/s)
function nahtStreifen(A,xa,halb,schritt){
  const p=[];let m=0;for(let y=Math.round(A.h*.12);y<A.h*.96;y+=schritt)for(let dx=-halb;dx<=halb;dx+=schritt){const x=xa+dx;if(x<0||x>=A.w)continue;const i=(y*A.w+Math.round(x))*3;for(let k=0;k<3;k++){p.push(dx,y-A.h/2,k,A.a[i+k]);m+=A.a[i+k]}}
  const n=p.length/4;m/=n;let v=0;for(let i=3;i<p.length;i+=4){p[i]-=m;v+=p[i]*p[i]}return {p:Float32Array.from(p),n,v:Math.sqrt(v)};
}
function nahtNcc(S,B,xb,s,y){
  const {p,n,v}=S,{a,w,h}=B;let sa=0,saa=0,sb=0,sbb=0,sab=0,z=0;
  for(let i=0;i<p.length;i+=4){const X=Math.round(xb+p[i]/s),Y=Math.round(h/2+(p[i+1]-y)/s);if(X<0||X>=w||Y<0||Y>=h)continue;const b=a[(Y*w+X)*3+p[i+2]];sa+=p[i+3];saa+=p[i+3]*p[i+3];sb+=b;sbb+=b*b;sab+=b*p[i+3];z++}
  if(z<n*.8||v<60)return -1;const q=(sbb-sb*sb/z)*(saa-sa*sa/z);return q>2500?(sab-sa*sb/z)/Math.sqrt(q):-1;
}
function nahtFein(Ca,Cb,t){ // t in Anteilen, Ergebnis verfeinert
  const H=300,A=nahtBild(Ca,H),B=nahtBild(Cb,H),S=nahtStreifen(A,Math.round(t.l*A.w),20,3);let b={n:-1,x:t.r*B.w,s:t.s,y:t.y*H};
  for(const [rx,ry,rs,dx,dy,ds] of [[10,10,.06,2,2,.02],[2,2,.02,1,1,.01]]){const o={...b};for(let s=o.s-rs;s<=o.s+rs+1e-6;s+=ds)for(let y=o.y-ry;y<=o.y+ry;y+=dy)for(let x=o.x-rx;x<=o.x+rx;x+=dx){const n=nahtNcc(S,B,x,s,y);if(n>b.n)b={n,x,s,y}}}
  return {l:t.l,r:b.x/B.w,s:b.s,y:b.y/H,n:b.n};
}
// Sucht die Naht. fest: vorgegebene Stelle im linken Foto (Anteil). Liefert null, wenn die Fotos nicht zusammenpassen.
async function nahtSuchen(Ca,Cb,fest){
  const H=110,A=nahtBild(Ca,H),B=nahtBild(Cb,H),tr=[];
  for(let xa=fest===undefined?12:Math.round(fest*A.w);xa<=(fest===undefined?A.w-12:Math.round(fest*A.w));xa+=5){
    const S=nahtStreifen(A,xa,10,4);let b={n:-1};await new Promise(r=>setTimeout(r)); // Oberfläche bedienbar lassen
    for(let s=.82;s<1.22;s+=.06)for(let y=-15;y<=15;y+=3)for(let x=4;x<B.w-4;x+=2){const n=nahtNcc(S,B,x,s,y);if(n>b.n)b={n,x,s,y,xa}}
    if(b.n>.45)tr.push(b);
  }
  if(!tr.length)return null;if(fest!==undefined){const b=tr[0],f=nahtFein(Ca,Cb,{l:b.xa/A.w,r:b.x/B.w,s:b.s,y:b.y/H});return f.n>.45?f:null}
  // Treffer, die zur selben Verschiebung gehören, stützen einander
  let gut=[];for(const a of tr){const g=tr.filter(b=>Math.abs((b.xa-b.x)-(a.xa-a.x))<=Math.abs(b.xa-a.xa)*.25+5&&Math.abs(b.y-a.y)<=9);if(g.length>gut.length)gut=g}
  if(gut.length<4)return null;
  // In der Mitte der Überlappung sind die Bücher auf beiden Fotos am wenigsten schräg
  const m=(gut[0].xa+gut.at(-1).xa)/2,sp=Math.max(10,gut.at(-1).xa-gut[0].xa),wahl=[...gut].sort((a,b)=>(b.n-Math.abs(b.xa-m)/sp*.5)-(a.n-Math.abs(a.xa-m)/sp*.5));
  let best=null;for(const w of wahl.slice(0,4)){const f=nahtFein(Ca,Cb,{l:w.xa/A.w,r:w.x/B.w,s:w.s,y:w.y/H});if(!best||f.n>best.n)best=f}
  return best.n>.5?{...nahtKante(Ca,best,Cb),treffer:gut.length}:null;
}
// Den Schnitt an die nächste Buchkante legen
function nahtKante(Ca,t,Cb){
  const H=300,A=nahtBild(Ca,H),x0=Math.round(t.l*A.w);let b=-1,bx=x0;
  for(let x=Math.max(2,x0-22);x<=Math.min(A.w-3,x0+22);x++){let z=0;for(let y=Math.round(H*.35);y<H*.9;y+=2){const i=(y*A.w+x)*3;z+=Math.min(60,Math.abs(A.a[i+3]-A.a[i-3])+Math.abs(A.a[i+4]-A.a[i-2])+Math.abs(A.a[i+5]-A.a[i-1]))}z*=1-Math.abs(x-x0)/70;if(z>b){b=z;bx=x}}
  // Nur innerhalb beider Fotos
  const l=bx/A.w,wb=Cb.width/Cb.height,wa=Ca.width/Ca.height;return {...t,l,r:t.r+(l-t.l)*wa/t.s/wb};
}
// Fotos mit ihren Nähten zu einem Bild zeichnen. H = Höhe des Ergebnisses
function nahtZeichnen(l,H,breit=6000){
  // Lage jedes Fotos im Maß des ersten: Größe g, linker Rand x, oberer Rand y; von/bis = sichtbarer Bereich
  const t=[];l.forEach(({c,naht},i)=>{const w=c.width/c.height;if(!i){t.push({c,g:1,x:0,y:0,w,von:0,bis:w});return}
    const v=t[i-1],n=naht||{l:1,r:0,s:1,y:0},g=v.g*n.s,schnitt=v.x+n.l*v.w*v.g;v.bis=Math.max(v.von,schnitt);const ab=v.bis+(n.gut===false?.03:0);t.push({c,g,w,x:ab-n.r*w*g,y:v.y+v.g/2+n.y*v.g-g/2,von:ab,bis:ab+(1-n.r)*w*g})});
  const oben=Math.max(...t.map(a=>a.y)),unten=Math.min(...t.map(a=>a.y+a.g)),hoch=Math.max(.2,unten-oben),ende=t.at(-1).bis,k=Math.min(H/hoch,breit/ende),o=document.createElement('canvas');o.width=Math.max(1,Math.round(ende*k));o.height=Math.max(1,Math.round(hoch*k));const x=o.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#10101c';x.fillRect(0,0,o.width,o.height);
  for(const a of t){if(a.bis-a.von<1e-4)continue;x.save();x.beginPath();x.rect(Math.round(a.von*k),0,Math.ceil((a.bis-a.von)*k)+(a===t.at(-1)||t[t.indexOf(a)+1].von-a.bis<1e-6?1:0),o.height);x.clip();x.drawImage(a.c,a.x*k,(a.y-oben)*k,a.w*a.g*k,a.g*k);x.restore()}
  o.naehte=t.slice(1).map(a=>a.von*k);return o;
}

// Sicher ist ein Treffer nur, wenn er deutlich ist und die Suche in Gegenrichtung an dieselbe Stelle führt.
// Fotos desselben Fachs sind ähnlich groß und hoch, starke Abweichungen zählen deshalb gegen den Treffer.
async function nahtSicher(a,b){
  const probe=async(x,y)=>{const t=await nahtSuchen(x,y);if(!t||t.n<.6)return null;const u=await nahtSuchen(y,x,t.r);if(!u||Math.abs(u.r-t.l)>.05||Math.abs(u.s*t.s-1)>.1||Math.abs(u.y+t.y/t.s)>.04)return null;
    const wert=Math.min(t.n,u.n)-Math.abs(Math.log(t.s))*.8-Math.abs(t.y)*1.5;return wert>.62?{...t,wert}:null};
  const t=await probe(a,b);if(t&&t.wert>.75)return t;const u=await probe(b,a);return u&&(!t||u.wert>t.wert)?nahtUm(u):t;
}
const nahtOhne={l:1,r:0,s:1,y:0,gut:false};
// Aus Sicht des anderen Fotos
const nahtUm=n=>({...n,l:n.r,r:n.l,s:1/n.s,y:-n.y/n.s});
// Gehört die gespeicherte Naht noch zu diesen zwei Fotos und ihrem Zuschnitt?
const nahtZu=(a,b)=>a.bildId+JSON.stringify(a.schnitt||0)+JSON.stringify(b.schnitt||0);
const nahtVon=(a,b)=>b.naht?.zu===nahtZu(a,b)?b.naht:null;
// Fotos, die zusammen ein Fach zeigen: gleicher Tag, in der Reihenfolge von links nach rechts
const fachGruppe=(o,f)=>o.art==='fach'?(o.fotos||[]).filter(x=>x.datum===f.datum&&!x.gesamt):[f];
// Ein Foto, das deutlich breiter ist als die anderen, zeigt das ganze Fach. Wird je Foto nur einmal geprüft (gp:2), eine eigene Wahl bleibt.
const gesamtOffen=f=>f.gp!==2&&!f.gesamt;
async function gesamtErkennen(o,g){
  const m=[];for(const f of g){const c=await fotoCanvas(f,400);if(!c)return false;m.push({f,w:c.width/c.height})}
  m.sort((a,b)=>b.w-a.w);const [x,zwei]=m,rest=m.slice(1).map(y=>y.w),mitte=rest[rest.length>>1];
  // Sehr breit, oder das einzige Querformat neben mehreren schmalen Ausschnitten
  const an=gesamtOffen(x.f)&&(x.w>=2.2&&x.w>=mitte*1.5||m.length>2&&x.w>=1.2&&x.w>=mitte*1.8&&x.w>=zwei.w*1.4)?x.f.bildId:'';
  const ids=new Set(g.map(f=>f.bildId));await ortFotoSave(o.id,l=>l.map(y=>ids.has(y.bildId)&&gesamtOffen(y)?{...y,gesamt:y.bildId===an,gp:2}:y));return !!an;
}
const nahtLaeuft=new Map();
// Bei drei und mehr Fotos zählen nur Nähte, bei denen die Reihenfolge schon geprüft ist (v:2).
const nahtFehlt=g=>g.some((f,i)=>i&&(!nahtVon(g[i-1],f)||g.length>2&&f.naht.v!==2));
// Fehlende Nähte suchen und speichern. Die Reihenfolge von links nach rechts ergibt sich aus den Überlappungen, nicht aus der Galerie.
function nahtErgaenzen(o,g){
  const k=g.map(f=>f.bildId).join();if(nahtLaeuft.has(k))return nahtLaeuft.get(k);
  const p=(async()=>{
    const c=[];for(const f of g){const x=await fotoCanvas(f,1000);if(!x)return false;c.push(x)}
    const n=g.length,w=c.map(x=>x.width/x.height),m=new Map(),gr=g.map((f,i)=>i),wurzel=i=>gr[i]===i?i:wurzel(gr[i]);
    const nimm=(a,b,t)=>{m.set(a+'>'+b,t);m.set(b+'>'+a,nahtUm(t));gr[wurzel(a)]=wurzel(b)};
    const suche=async(a,b)=>{if(m.has(a+'>'+b))return m.get(a+'>'+b);const t=await nahtSicher(c[a],c[b]);if(t)nimm(a,b,{...t,gut:true});else{m.set(a+'>'+b,null);m.set(b+'>'+a,null)}return t};
    for(let i=1;i<n;i++){const alt=nahtVon(g[i-1],g[i]);if(alt?.gut&&(n===2||alt.v===2))nimm(i-1,i,alt)}
    // Zuerst Nachbarn vergleichen, dann weitere Paare, bis alle Fotos zusammenhängen
    for(let d=1;d<n;d++)for(let i=0;i+d<n;i++)if(wurzel(i)!==wurzel(i+d))await suche(i,i+d);
    // Lage jedes Fotos: linker Rand x, Mitte y, Größe g im Maß des ersten seiner Gruppe
    const lage=[];for(let i=0;i<n;i++){if(lage[i])continue;lage[i]={x:0,y:0,g:1,t:i};const q=[i];while(q.length){const a=q.shift(),A=lage[a];for(let b=0;b<n;b++){const t=m.get(a+'>'+b);if(!t||lage[b])continue;const G=A.g*t.s;lage[b]={x:A.x+t.l*w[a]*A.g-t.r*w[b]*G,y:A.y+t.y*A.g,g:G,t:i};q.push(b)}}}
    const mitte=i=>lage[i].x+w[i]*lage[i].g/2,folge=g.map((f,i)=>i).sort((a,b)=>lage[a].t-lage[b].t||mitte(a)-mitte(b)),neu=new Map();let letzte=-1e9;neu.set(g[folge[0]].bildId,null);
    for(let i=1;i<n;i++){
      const a=folge[i-1],b=folge[i],A=lage[a],B=lage[b];let t=null;
      if(A.t===B.t){
        t=await suche(a,b);
        const X=t&&A.x+t.l*w[a]*A.g,li=Math.max(A.x,B.x,letzte),re=Math.min(A.x+w[a]*A.g,B.x+w[b]*B.g);
        // Passt der Treffer nicht zur Gesamtlage, Schnitt in die Mitte der Überlappung legen
        if((!t||X<=letzte+.03||Math.abs(t.s*A.g/B.g-1)>.2||Math.abs(A.x+t.l*w[a]*A.g-t.r*w[b]*t.s*A.g-B.x)>.25)&&re>li){const x=(li+re)/2;t={l:(x-A.x)/(w[a]*A.g),r:(x-B.x)/(w[b]*B.g),s:B.g/A.g,y:(B.y-A.y)/A.g}}
        if(t)letzte=A.x+t.l*w[a]*A.g;
      }else letzte=-1e9;
      neu.set(g[b].bildId,{...(t||nahtOhne),gut:!!t,zu:nahtZu(g[a],g[b])});
    }
    await nahtSpeichern(o.id,neu,folge.map(i=>g[i]));return true})().finally(()=>nahtLaeuft.delete(k));
  nahtLaeuft.set(k,p);return p;
}
// neu: Map bildId → Naht. folge: Fotos der Gruppe in neuer Reihenfolge
function nahtSpeichern(id,neu,folge){
  return ortFotoSave(id,l=>{const e=f=>{if(!neu.has(f.bildId))return f;const n=neu.get(f.bildId),x={...f};if(n)x.naht={zu:n.zu,l:runde(n.l),r:runde(n.r),s:runde(n.s),y:runde(n.y),gut:n.gut,v:2};else delete x.naht;return x};
    const ids=folge?.map(f=>f.bildId),rest=ids?[...ids]:null;return l.map(f=>ids?.includes(f.bildId)?l.find(x=>x.bildId===rest[0]&&rest.shift()):f).map(e)});
}
async function gesamtCanvas(g,H){const l=[];for(const [i,f] of g.entries()){const c=await fotoCanvas(f,g.length>2?1800:2600);if(!c)return null;l.push({c,naht:i?nahtVon(g[i-1],f):null})}return nahtZeichnen(l,H,5200)}
const gesamtUrl=g=>merkUrl('g'+g.map(f=>f.bildId+JSON.stringify([f.schnitt,f.naht])).join(),()=>gesamtCanvas(g,1200));
// Karte mit dem durchgehenden Bild eines Fachs
function ortGesamt(o,g){
  const bild=h('div',{class:'ortbild'},h('p',{class:'muted',style:'padding:16px;margin:0'},'Die Fotos werden zusammengesetzt …'+(g.length>2?' Bei '+g.length+' Fotos kann das beim ersten Mal eine Minute dauern.':''))),hinweis=h('p',{class:'hinweis small',hidden:true,style:'margin-top:12px;margin-bottom:0'},'Nicht alle Fotos ließen sich sicher aneinanderfügen, diese stehen mit einer Lücke nebeneinander. Mach am besten ein Foto vom ganzen Fach, oder setze die Nahtstelle unter „Weitere Aktionen“ selbst.');
  const sektion=h('section',{class:'ortfoto'},h('div',{class:'ortleiste'},h('strong',{},pathOf(o.id)),h('span',{},fmt(g[0].datum))),h('div',{class:'ortrahmen'},bild),hinweis,
    h('div',{class:'two'},h('button',{type:'button',onclick:()=>vollansicht(o,jetzt()[0])},'Vergrößern'),h('button',{type:'button',onclick:()=>teileFotos([[o,g[0],()=>gesamtCanvas(jetzt(),1700)]])},'Teilen')),
    h('details',{style:'margin:4px 0 0'},h('summary',{},'Weitere Aktionen'),h('button',{type:'button',onclick:()=>nahtDialog(o,jetzt())},'Nahtstelle anpassen')));
  const jetzt=()=>{const l=(get('orte',o.id)?.fotos||[]),ids=g.map(f=>f.bildId);return l.filter(f=>ids.includes(f.bildId))};
  (async()=>{
    if(g.some(gesamtOffen)&&await gesamtErkennen(o,g)){if(bild.isConnected){render(true);toast('Gesamtfoto erkannt. Es wird als Bild des Fachs gezeigt.')}return}
    if(nahtFehlt(g)&&!await nahtErgaenzen(o,g))return bild.replaceChildren(h('p',{class:'muted',style:'padding:16px;margin:0'},'Ein Foto ist nicht vorhanden. Es steckt nur in Backups mit Bildern.'));
    const l=jetzt(),u=await gesamtUrl(l);hinweis.hidden=!l.some((f,i)=>i&&f.naht?.gut===false);
    if(u)bild.replaceChildren(h('img',{src:u,alt:'Gesamtes Fach '+pathOf(o.id)+' vom '+fmt(g[0].datum),onclick:()=>vollansicht(o,l[0])}));
  })().catch(e=>{console.error(e);bild.replaceChildren(h('p',{class:'muted',style:'padding:16px;margin:0'},'Die Fotos konnten nicht zusammengesetzt werden.'))});
  return sektion;
}
// Naht von Hand setzen: Schnittstelle verschieben oder das rechte Foto ausrichten
async function nahtDialog(o,g,nr=1){
  const c=await working('Fotos werden geladen …',async()=>{const a=await fotoCanvas(g[nr-1],1600),b=await fotoCanvas(g[nr],1600);if(!a||!b)throw Error('Ein Foto ist nicht vorhanden.');return [a,b]});if(!c)return;
  let [a,b]=c,t={...nahtOhne,...(nahtVon(g[nr-1],g[nr])||{})},tausch=false,modus='schnitt';const wa=()=>a.width/a.height,wb=()=>b.width/b.height;
  const v=h('canvas',{class:'nahtbild',width:900,height:900}),regler=h('input',{type:'range',min:.6,max:1.6,step:.002,'aria-label':'Größe des rechten Fotos',oninput:()=>{t.s=Number(regler.value);t.gut=true;male()}}),
    groesse=h('label',{class:'f'},'Größe des rechten Fotos',regler);
  const male=()=>{const x=v.getContext('2d'),W=v.width,H=v.height,M=W/2;x.fillStyle='#10101c';x.fillRect(0,0,W,H);
    x.save();x.beginPath();x.rect(0,0,M,H);x.clip();x.drawImage(a,M-t.l*wa()*H,0,wa()*H,H);x.restore();
    x.save();x.beginPath();x.rect(M,0,W-M,H);x.clip();x.drawImage(b,M-t.r*wb()*t.s*H,(.5+t.y-t.s/2)*H,wb()*t.s*H,t.s*H);x.restore();
    x.fillStyle='#ffb547';x.fillRect(M-1.5,0,3,H*.06);x.fillRect(M-1.5,H*.94,3,H*.06);regler.value=t.s};
  const klemme=()=>{t.l=Math.min(1,Math.max(0,t.l));t.r=Math.min(1,Math.max(0,t.r));t.y=Math.min(.5,Math.max(-.5,t.y))};let px=0,py=0,an=false;
  v.onpointerdown=e=>{e.preventDefault();v.setPointerCapture(e.pointerId);px=e.clientX;py=e.clientY;an=true};
  v.onpointermove=e=>{if(!an)return;const K=v.getBoundingClientRect().height,dx=(e.clientX-px)/K,dy=(e.clientY-py)/K;px=e.clientX;py=e.clientY;
    if(modus==='schnitt'){const d=Math.max((t.l-1)*wa(),(t.r-1)*wb()*t.s,Math.min(t.l*wa(),t.r*wb()*t.s,dx));t.l-=d/wa();t.r-=d/(wb()*t.s)}else{t.r-=dx/(wb()*t.s);t.y+=dy;t.gut=true}klemme();male()};
  v.onpointerup=v.onpointercancel=async()=>{if(!an)return;an=false;if(modus!=='schnitt')return;
    // An der neuen Stelle sehen die Bücher etwas anders aus: fein nachstellen, wenn es eindeutig ist
    const l=t.l,n=await nahtSuchen(a,b,l);if(n&&n.n>.6&&t.l===l&&!an&&Math.abs(n.r-t.r)<.06){t={...t,r:n.r,s:n.s,y:n.y,gut:true};male()}};
  const arten={schnitt:'Schnittstelle',rechts:'Rechtes Foto'},chips=h('div',{class:'chips'},Object.entries(arten).map(([k,n])=>h('button',{type:'button','data-k':k,onclick:()=>{modus=k;zeig()}},n))),text=h('p',{class:'muted small',style:'margin-top:10px'});
  const zeig=()=>{chips.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.k===modus)));groesse.hidden=modus!=='rechts';text.textContent=modus==='schnitt'?'Wische das Bild nach links oder rechts, bis der Schnitt in der Mitte zwischen zwei Büchern liegt.':'Schiebe das rechte Foto, bis Bücher und Regalbrett zusammenpassen.'};
  dialog(g.length>2?'Nahtstelle '+nr+' von '+(g.length-1):'Nahtstelle anpassen',[chips,text,v,groesse],[
    ['Speichern',async()=>{const l=tausch?g.map((f,i)=>i===nr-1?g[nr]:i===nr?g[nr-1]:f):g,m=new Map([[l[nr].bildId,{...t,zu:nahtZu(l[nr-1],l[nr])}]]);if(tausch)m.set(l[nr-1].bildId,null);await nahtSpeichern(o.id,m,tausch?l:null);render(true);if(nr<g.length-1&&!tausch)nahtDialog(get('orte',o.id),fachGruppe(get('orte',o.id),g[0]),nr+1)},'main'],
    ['Automatisch suchen',async()=>{const n=await working('Nahtstelle wird gesucht …',()=>nahtSicher(a,b).then(x=>x||false));if(n){t={...n,gut:true};male()}else toast('Es wurde keine passende Stelle gefunden. Schiebe das rechte Foto von Hand.');return false}],
    ['Fotos tauschen',()=>{[a,b]=[b,a];tausch=!tausch;t=t.gut?{...nahtUm(t),gut:true}:{...nahtOhne};klemme();male();return false}],['Abbrechen',()=>{}]]);
  zeig();male();
}

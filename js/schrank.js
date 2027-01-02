'use strict';
// Ganzen Schrank aus Fotos anlegen: Schrankfoto finden, Fächer darauf erkennen, alle übrigen Fotos zuordnen. Arbeitet nur lokal.
// Rahmen sind [links,oben,rechts,unten] in Anteilen des gezeigten Schrankfotos.
const pause=()=>new Promise(r=>setTimeout(r));
// Buchreihen haben viele senkrechte Kanten, Böden und Rückwand fast keine. Daraus ergeben sich die Fächer.
function schrankFaecher(c,nah=false){
  const W=240,H=Math.max(60,Math.round(c.height*W/c.width)),p=pixels(draw2(c,W,H)).data,g=new Float32Array(W*H);
  for(let i=0;i<W*H;i++)g[i]=(p[i*4]+p[i*4+1]+p[i*4+2])/3;
  const k=(x,y)=>Math.min(40,Math.abs(g[y*W+x+1]-g[y*W+x-1])),glatt=(a,r)=>a.map((_,i)=>{let s=0,n=0;for(let j=Math.max(0,i-r);j<=Math.min(a.length-1,i+r);j++){s+=a[j];n++}return s/n});
  // Seitenwände: der längste zusammenhängende Bereich mit Büchern
  const sp=Array(W).fill(0);for(let x=1;x<W-1;x++)for(let y=0;y<H;y++)sp[x]+=k(x,y)/H;
  const sg=glatt(sp,4),sm=[...sg].sort((a,b)=>b-a)[Math.round(W*.25)]*.4;let li=0,re=W-1,a=-1,lang=0;
  for(let x=0;x<=W;x++){if(x<W&&sg[x]>sm){if(a<0)a=x}else if(a>=0){if(x-a>lang){lang=x-a;li=a;re=x-1}a=-1}}
  if(re-li<W*.35){li=Math.round(W*.05);re=Math.round(W*.95)}
  // Steht viel Wand daneben, den Schrank noch einmal größer ansehen
  if(!nah&&re-li<W*.84){const x0=Math.max(0,li/W-.01),x1=Math.min(1,(re+1)/W+.01),k=document.createElement('canvas');k.width=Math.round((x1-x0)*c.width);k.height=c.height;k.getContext('2d').drawImage(c,-Math.round(x0*c.width),0);return schrankFaecher(k,true).map(([l,o,r,u])=>[runde(x0+l*(x1-x0)),o,runde(x0+r*(x1-x0)),u])}
  // Leicht schräg aufgenommen? Die Neigung mit dem deutlichsten Wechsel zählt.
  let best=null;
  for(let t=-.08;t<=.0801;t+=.01){
    const z=Array(H).fill(0);for(let y=0;y<H;y++){let n=0;for(let x=li+2;x<re-1;x++){const yy=Math.round(y+(x-(li+re)/2)*t);if(yy<0||yy>=H)continue;z[y]+=k(x,yy);n++}z[y]/=n||1}
    let v=0;for(let y=2;y<H;y++)v+=(z[y]-z[y-2])**2;v*=1-Math.abs(t)*1.5;if(!best||v>best.v)best={v,z,t};
  }
  const z=glatt(best.z,1),s=[...z].sort((a,b)=>a-b),hoch=s[Math.round(H*.75)],tief=s[Math.round(H*.06)],grenze=tief+(hoch-tief)*.42;
  let band=[];a=-1;for(let y=0;y<=H;y++){if(y<H&&z[y]>grenze){if(a<0)a=y}else if(a>=0){band.push([a,y-1]);a=-1}}
  // Kleine Lücken innerhalb einer Buchreihe schließen, Splitter weglassen
  const fein=Math.max(2,Math.round(W*.018));band=band.reduce((l,b)=>{const v=l.at(-1);if(v&&b[0]-v[1]<=fein)v[1]=b[1];else l.push([...b]);return l},[]);
  const groesse=band.map(b=>b[1]-b[0]).sort((a,b)=>b-a),mitte=groesse[Math.floor(Math.min(groesse.length,8)/2)]||0;
  band=band.filter(b=>b[1]-b[0]>=Math.max(W*.05,mitte*.3));
  const boden=Math.round(W*.02),raster=band.length>1?(band.at(-1)[1]-band[0][1])/(band.length-1):band.length?(band[0][1]-band[0][0])*1.25:0;
  return band.map((b,i)=>[li/W,Math.max(0,i?band[i-1][1]+boden:Math.min(b[0]-1,b[1]-raster+boden))/H,(re+1)/W,Math.min(H,b[1]+2)/H].map(v=>runde(Math.min(1,Math.max(0,v)))));
}
// Sucht ein Foto im Schrankfoto. Verglichen werden mehrere Ausschnitte in vielen Größen; Helligkeit spielt keine Rolle.
function schrankVorbereiten(c){return [90,180].map(W=>{const H=Math.round(c.height*W/c.width),d=pixels(draw2(c,W,H)).data;return {W,H,d}})}
function punkteVon(c,a,w){ // Ausschnitt a auf Breite w verkleinern und ein Raster von Punkten nehmen
  const h=Math.round(w*(a[3]-a[1])*c.height/((a[2]-a[0])*c.width));if(h<8||w<8)return null;
  const k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(c,a[0]*c.width,a[1]*c.height,(a[2]-a[0])*c.width,(a[3]-a[1])*c.height,0,0,w,h);
  const d=pixels(k).data,nx=Math.min(w,18),ny=Math.min(h,12),p=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const X=Math.floor((i+.5)*w/nx),Y=Math.floor((j+.5)*h/ny),q=(Y*w+X)*4;p.push([X,Y,d[q],d[q+1],d[q+2]])}
  const n=p.length,m=[2,3,4].map(t=>p.reduce((s,a)=>s+a[t],0)/n);let v=0;for(const a of p)for(let t=0;t<3;t++){a[t+2]-=m[t];v+=a[t+2]**2}return {p,n,w,h,v:Math.sqrt(v)};
}
function punkteWert(P,S,x0,y0){
  const {p,n,v}=P,{W,d}=S;let sr=0,sg=0,sb=0,q=0,ab=0;
  for(const a of p){const i=((y0+a[1])*W+x0+a[0])*4,r=d[i],g=d[i+1],b=d[i+2];sr+=r;sg+=g;sb+=b;q+=r*r+g*g+b*b;ab+=r*a[2]+g*a[3]+b*a[4]}
  const s=q-(sr*sr+sg*sg+sb*sb)/n;return s>n*60?ab/(Math.sqrt(s)*v):-1;
}
// Ergebnis: Lage des ganzen Fotos im Schrankfoto [l,o,r,u] (kann über den Rand ragen) und Güte n
async function schrankSuche(S,c){
  const [A,B]=S,f=c.width/c.height,aus=f>1?[[.08,.25,.48,.75],[.3,.25,.7,.75],[.52,.25,.92,.75]]:[[.1,.2,.9,.55],[.1,.45,.9,.8],[.1,.32,.9,.68]],kand=[];
  for(const a of aus){const l=[];
    for(let w=12;w<=A.W*.72;w=Math.max(w+1,Math.round(w*1.09))){
      const P=punkteVon(c,a,w);if(!P||P.h>=A.H)continue;
      let b={n:-1};for(let y=0;y<A.H-P.h;y++)for(let x=0;x<A.W-P.w;x++){const n=punkteWert(P,A,x,y);if(n>b.n)b={n,x,y}}
      if(b.n>0)l.push({...b,w:P.w,h:P.h});
    }
    l.sort((x,y)=>y.n-x.n);await pause();
    for(const t of l.slice(0,5)){ // feiner nachmessen
      let b={n:-1};for(let w=Math.round(t.w*1.86);w<=Math.round(t.w*2.14);w+=w>60?2:1){const P=punkteVon(c,a,w);if(!P)continue;for(let y=Math.max(0,t.y*2-4);y<=Math.min(B.H-P.h-1,t.y*2+4);y++)for(let x=Math.max(0,t.x*2-4);x<=Math.min(B.W-P.w-1,t.x*2+4);x++){const n=punkteWert(P,B,x,y);if(n>b.n)b={n,x,y,w:P.w,h:P.h}}}
      if(b.n>0){const W=b.w/(a[2]-a[0]),H=W/f,x=b.x-a[0]*W,y=b.y-a[1]*H;kand.push({n:b.n,a,r:[x/B.W,y/B.H,(x+W)/B.W,(y+H)/B.H]})}
    }
  }
  // Ausschnitte, die dieselbe Lage ergeben, stützen einander
  let best=null;for(const k of kand){const g=(k.r[2]-k.r[0]),mit=new Set(kand.filter(j=>j.a!==k.a&&Math.abs((j.r[1]+j.r[3]-k.r[1]-k.r[3])/2)<.3*(k.r[3]-k.r[1])&&Math.abs((j.r[0]+j.r[2]-k.r[0]-k.r[2])/2)<.25*g&&Math.abs(Math.log((j.r[2]-j.r[0])/g))<.25).map(j=>j.a)).size;const w=k.n+mit*.12;if(!best||w>best.w)best={...k,w,mit}}
  return best;
}

/* Ablauf: Fotos wählen → Fächer prüfen → Zuordnung prüfen → anlegen. Gespeichert wird erst am Ende. */
// fotos: {bild,tag,klein,url,n,mit,r,fach,hand,gesamt,alt}. r = Lage im ungedrehten, unbeschnittenen Schrankfoto
let SW=null;
const schrankNeu=(o=null)=>{SW={schritt:0,schrankId:o?.id||'',raumId:o?.elternId||childrenOf('').find(x=>x.art==='raum')?.id||'',raumName:'',name:o?.name||'',fotos:[],haupt:null,schnitt:null,rahmen:[],wahl:-1,ersetzen:false};go('#/schrank')};
const schrankWeg=()=>{for(const f of SW?.fotos||[])if(f.url)URL.revokeObjectURL(f.url);SW=null};
async function schrankFotoBild(f,max,schnitt){
  const b=f.alt?await loadImage(f.alt.bildId):f.bild;if(!b?.daten)return null;let c=await fileToCanvas(new Blob([b.daten],{type:b.typ}),max);
  if(schnitt?.viertel)c=drehen(c,schnitt.viertel*90);return schnitt?.ecken?straighten(c,schnitt.ecken,max):c;
}
const alsUrl=async(c,q=.8)=>{const b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));return b?URL.createObjectURL(b):''};
async function schrankLaden(files){
  const s=SW,ok=await working('Fotos werden geladen …',async()=>{
    const alt=get('orte',s.schrankId),af=alt&&hauptFoto(alt);
    if(af&&!s.fotos.some(f=>f.alt)){const c=await schrankFotoBild({alt:af},420,null);if(c)s.fotos.push({alt:af,tag:af.datum,klein:c,url:await alsUrl(c)})}
    for(const [i,f] of files.entries()){
      busy('Foto '+(i+1)+' von '+files.length+' wird geladen …');
      const tag=exifDatum(await f.slice(0,262144).arrayBuffer()),c=await fileToCanvas(f,2600),bild=await canvasToImage(c,'Foto vom Ort',2600),klein=draw(c,c.width,c.height,420);c.width=c.height=0;
      s.fotos.push({bild,tag,klein,url:await alsUrl(klein)});await pause();
    }
    busy('Das Schrankfoto wird gesucht …');await schrankFinden(s);await schrankRechnen(s,true);s.schritt=1;return true});
  if(SW===s&&ok)render();
}
// Das Schrankfoto ist jenes, in dem die anderen Fotos verkleinert vorkommen
async function schrankFinden(s){
  const k=s.fotos.map(f=>({f,w:schrankFaecher(f.klein).length*(f.klein.height>f.klein.width?1.6:1)+(f.alt?2:0)})).sort((a,b)=>b.w-a.w).slice(0,4);
  if(s.fotos.length>2&&k.length>1)for(const x of k){
    const S=schrankVorbereiten(x.f.klein),l=s.fotos.filter(f=>f!==x.f),probe=[0,.34,.67,.99].map(q=>l[Math.floor(q*l.length)]).filter((f,i,a)=>f&&a.indexOf(f)===i);let g=0;
    for(const f of probe){const b=await schrankSuche(S,f.klein);if(b&&b.mit&&b.n>.6)g+=b.n+b.mit*.1}x.w=g/probe.length*6+x.w*.25;
  }
  s.haupt=k.sort((a,b)=>b.w-a.w)[0]?.f||null;
}
// Fächer und Lage aller Fotos neu bestimmen
async function schrankRechnen(s,suchen){
  const h=s.haupt;if(!h)return;
  if(suchen){s.schnitt=h.alt?.schnitt||null;const S=schrankVorbereiten(await schrankFotoBild(h,900,null)),l=s.fotos.filter(f=>f!==h);
    for(const [i,f] of l.entries()){busy('Foto '+(i+1)+' von '+l.length+' wird zugeordnet …');const b=await schrankSuche(S,f.klein);f.hand=false;f.n=b?.n||0;f.mit=b?.mit||0;f.r=b?.r||null}
    h.r=null;h.fach=null;h.hand=false}
  const c=await schrankFotoBild(h,1400,s.schnitt);if(!c)throw Error('Das Schrankfoto ist nicht vorhanden.');
  const alt=h.alt?.rahmen,kinder=s.schrankId?childrenOf(s.schrankId):[];
  s.rahmen=suchen&&alt&&kinder.length&&kinder.every(k=>alt[k.id])?kinder.map(k=>alt[k.id]):rahmenOrdnen(schrankFaecher(c));
  if(s.gross)URL.revokeObjectURL(s.gross);s.gross=await alsUrl(c,.86);s.wahl=-1;
}
// Nummern: Spalte für Spalte von links, darin von oben nach unten
function rahmenOrdnen(l){
  const sp=[];for(const r of [...l].sort((a,b)=>a[0]-b[0])){const m=(r[0]+r[2])/2,s=sp.find(s=>m>s.l&&m<s.r);if(s)s.x.push(r);else sp.push({l:r[0],r:r[2],x:[r]})}
  return sp.flatMap(s=>s.x.sort((a,b)=>a[1]+a[3]-b[1]-b[3]));
}
const sicher=f=>f.hand||f.n>.6&&f.mit>1||f.n>.8&&f.mit>0;
function schrankZuordnen(s){
  const S=s.schnitt||OHNE;
  for(const f of s.fotos){if(f===s.haupt||f.hand)continue;f.fach=null;f.gesamt=false;f.x=.5;if(!f.r)continue;
    const e=[[f.r[0],f.r[1]],[f.r[2],f.r[1]],[f.r[2],f.r[3]],[f.r[0],f.r[3]]].map(p=>punktNeu(p,S)),x=e.map(p=>p[0]).sort((a,b)=>a-b),y=e.map(p=>p[1]).sort((a,b)=>a-b),l=(x[0]+x[1])/2,r=(x[2]+x[3])/2,o=(y[0]+y[1])/2,u=(y[2]+y[3])/2;
    f.x=(l+r)/2;const a=o+(u-o)*.25,b=u-(u-o)*.25;let best=0;
    s.rahmen.forEach((q,i)=>{const w=Math.min(b,q[3])-Math.max(a,q[1]),t=Math.min(r,q[2])-Math.max(l,q[0]);if(w>0&&t>0&&w*t>best){best=w*t;f.fach=i}});
    const q=s.rahmen[f.fach];if(q){const t=(q[2]-q[0])*.05;f.gesamt=l<=q[0]+t&&r>=q[2]-t;f.passt=Math.abs((u-o)-(q[3]-q[1]))}
  }
  // Höchstens ein Gesamtfoto je Fach
  s.rahmen.forEach((_,i)=>{const g=s.fotos.filter(f=>f.fach===i&&f.gesamt).sort((a,b)=>(b.hand?1:0)-(a.hand?1:0)||a.passt-b.passt);g.slice(1).forEach(f=>{f.gesamt=false})});
}
const imFach=(s,i)=>s.fotos.filter(f=>f!==s.haupt&&!f.alt&&f.fach===i).sort((a,b)=>(b.gesamt?1:0)-(a.gesamt?1:0)||a.x-b.x);
const fachName=(s,i)=>(s.schrankId&&childrenOf(s.schrankId)[i]?.name)||'Fach '+(i+1);

function viewSchrank(){
  if(!SW){go('#/orte');return []}const s=SW,kopf=(t,n)=>[h('p',{class:'small muted',style:'margin:0 0 4px'},'Schritt '+n+' von 3'),h('h1',{},t)],ab=h('button',{onclick:async()=>{if(s.fotos.length&&!await ask('Abbrechen?','Die Auswahl der Fotos geht verloren. An deiner Bibliothek ändert sich nichts.',[['Ja, abbrechen',true,'danger'],['Weitermachen',null]]))return;const z=s.schrankId;schrankWeg();go(z?'#/ort/'+z:'#/orte')}},'Abbrechen');
  if(s.schritt===0){
    const fest=!!s.schrankId,raum=h('select',{value:s.raumId,onchange:e=>{s.raumId=e.target.value;neu.hidden=!!s.raumId}},childrenOf('').filter(x=>x.art==='raum').map(x=>h('option',{value:x.id},x.name)),h('option',{value:''},'Neuer Raum …')),rn=h('input',{value:s.raumName,placeholder:'z. B. Wohnzimmer',oninput:()=>{s.raumName=rn.value}}),neu=h('div',{hidden:!!s.raumId},field('Name des Raums',rn)),name=h('input',{value:s.name,placeholder:'z. B. Schrank links',oninput:()=>{s.name=name.value}}),fid='datei'+(++fileNo);
    const pruefen=()=>{if(fest)return true;if(!s.raumId&&!s.raumName.trim()){toast('Gib zuerst einen Namen für den Raum ein.');return false}if(!s.name.trim()){toast('Gib zuerst einen Namen für den Schrank ein.');return false}
      if(s.raumId&&childrenOf(s.raumId).some(x=>fold(x.name)===fold(s.name))){toast('Diesen Schrank gibt es schon. Öffne ihn und wähle dort „Fotos zuordnen“.');return false}return true};
    return [...kopf(fest?'Fotos für '+s.name:'Schrank aus Fotos anlegen',1),!fest&&h('section',{},field('Raum',raum),neu,field('Name des Schranks',name)),
      h('section',{},h('h2',{},'Fotos'),h('p',{},'Wähle alle Fotos auf einmal aus. Die Reihenfolge ist egal.'),h('ul',{class:'punkte'},h('li',{},h('strong',{},'Ein Foto vom ganzen Schrank'),fest&&hauptFoto(get('orte',s.schrankId))?', falls sich etwas geändert hat':', möglichst gerade von vorne'),h('li',{},h('strong',{},'Ein Foto je Fach'),', auf dem das ganze Fach zu sehen ist'),h('li',{},h('strong',{},'Fotos aus der Nähe'),', auf denen die Buchrücken lesbar sind')),
        h('input',{type:'file',id:fid,class:'hide',accept:'image/*',multiple:true,onclick:e=>{if(!pruefen())e.preventDefault()},onchange:e=>{const f=[...e.target.files];e.target.value='';if(f.length)schrankLaden(f)}}),h('label',{class:'btn main',for:fid},'Fotos auswählen'),h('p',{class:'muted small',style:'margin-bottom:0'},'Die App sucht danach die Fächer und ordnet die Fotos zu. Das kann bei vielen Fotos ein paar Minuten dauern. Lass sie dabei offen.')),ab];
  }
  if(s.schritt===1){
    const andere=()=>{const d=dialog('Welches Foto zeigt den ganzen Schrank?',h('div',{class:'bildwahl fotos3'},s.fotos.map((f,i)=>h('button',{type:'button','aria-label':'Foto '+(i+1),'aria-pressed':String(f===s.haupt),onclick:async()=>{d.close();if(f===s.haupt)return;s.haupt=f;await working('Fotos werden zugeordnet …',()=>schrankRechnen(s,true));render(true)}},h('img',{src:f.url,alt:''})))),[['Schließen',()=>{}]])};
    const zu=async()=>{const c=await working('Foto wird geladen …',()=>schrankFotoBild(s.haupt,2000,null)),x=c&&await cropDialog(c,2000,true,s.schnitt);if(!x)return;s.schnitt=x.viertel||x.ecken?x:null;await working('Die Fächer werden gesucht …',()=>schrankRechnen(s,false));render(true)};
    const zahl=h('p',{class:'muted small',role:'status'}),weg=h('button',{type:'button',onclick:()=>{s.rahmen.splice(s.wahl,1);s.wahl=-1;feld.male()}},'Fach entfernen'),plus=h('button',{type:'button',onclick:()=>{s.wahl=rahmenDazu(s);feld.male()}},'Fach hinzufügen');
    const feld=rahmenFeld(s,()=>{zahl.textContent=s.rahmen.length?plural(s.rahmen.length,'Fach','Fächer')+'. '+(s.wahl<0?'Tippe auf ein Fach, um seinen Rahmen zu ändern.':'Ziehe an den vier Griffen von Fach '+(s.wahl+1)+'.'):'Keine Fächer erkannt. Füge sie mit „Fach hinzufügen“ ein.';weg.disabled=s.wahl<0});
    return [...kopf('Fächer prüfen',2),zahl,feld,h('div',{class:'two'},plus,weg),h('button',{class:'main',onclick:()=>{if(!s.rahmen.length){toast('Lege mindestens ein Fach an.');return}schrankZuordnen(s);s.schritt=2;render()}},'Weiter zur Zuordnung'),
      h('details',{},h('summary',{},'Schrankfoto ändern'),h('button',{onclick:zu},'Zuschneiden oder drehen'),h('button',{onclick:andere},'Anderes Foto verwenden')),ab];
  }
  const ohne=s.fotos.filter(f=>f!==s.haupt&&!f.alt&&f.fach===null),uns=s.fotos.filter(f=>f!==s.haupt&&!f.alt&&f.fach!==null&&!sicher(f)).length,da=s.schrankId&&childrenOf(s.schrankId).some(k=>k.fotos?.length);
  const kachel=f=>h('button',{type:'button',class:'zufoto'+(sicher(f)||f.fach===null?'':' offen'),'aria-label':'Zuordnung ändern',onclick:()=>zuDialog(s,f)},h('img',{src:f.url,alt:''}),f.gesamt?h('span',{},'Ganzes Fach'):f.fach!==null&&!sicher(f)&&h('span',{},'Prüfen'));
  return [...kopf('Zuordnung prüfen',3),h('p',{class:'muted small'},(uns?plural(uns,'Foto ist','Fotos sind')+' nicht sicher zugeordnet und mit „Prüfen“ markiert. ':'')+'Tippe auf ein Foto, um es zu ändern.'),
    ohne.length>0&&h('section',{class:'zufach'},h('h2',{},'Noch ohne Fach'),h('div',{class:'zureihe'},ohne.map(kachel))),
    s.rahmen.map((_,i)=>{const l=imFach(s,i);return h('section',{class:'zufach'},h('h2',{},fachName(s,i)),l.length?h('div',{class:'zureihe'},l.map(kachel)):h('p',{class:'muted small',style:'margin:0'},'Kein neues Foto'))}),
    da&&h('label',{class:'check'},h('input',{type:'checkbox',checked:s.ersetzen,onchange:e=>{s.ersetzen=e.target.checked}}),'Bisherige Fotos dieser Fächer ersetzen'),
    h('button',{class:'main',onclick:()=>schrankSpeichern(s)},s.schrankId?'Fotos übernehmen':'Schrank anlegen'),h('button',{onclick:()=>{s.schritt=1;render()}},'Zurück zu den Fächern'),ab];
}
function zuDialog(s,f){
  const g=h('input',{type:'checkbox',checked:f.gesamt}),w=h('select',{value:f.fach===null?'':String(f.fach)},s.rahmen.map((_,i)=>h('option',{value:String(i)},fachName(s,i))),h('option',{value:''},'Nicht übernehmen'));
  dialog('Foto zuordnen',[h('img',{class:'zugross',src:f.url,alt:''}),field('Gehört zu',w),h('label',{class:'check'},g,'Zeigt das ganze Fach')],[['Übernehmen',()=>{f.hand=true;f.fach=w.value===''?null:Number(w.value);f.gesamt=f.fach!==null&&g.checked;if(f.gesamt)for(const x of s.fotos)if(x!==f&&x.fach===f.fach)x.gesamt=false;render(true)},'main'],['Abbrechen',()=>{}]]);
}
// Neuer Rahmen in der größten freien Lücke, sonst die Hälfte des gewählten oder höchsten Fachs
function rahmenDazu(s){
  const l=s.rahmen,sp=l[s.wahl]||l[0]||[.04,.04,.96,.96],x0=sp[0],x1=sp[2],m=(x0+x1)/2,y=l.filter(r=>r[0]<m&&r[2]>m).sort((a,b)=>a[1]-b[1]);let neu=null,best=.06,u=0;
  for(const r of [...y,[0,1,0,1]]){if(r[1]-u>best){best=r[1]-u;neu=[x0,u+.008,x1,r[1]-.008]}u=Math.max(u,r[3])}
  if(!neu){const r=l[s.wahl]||[...y].sort((a,b)=>b[3]-b[1]-a[3]+a[1])[0],h2=(r[1]+r[3])/2;neu=[r[0],h2+.004,r[2],r[3]];r[3]=h2-.004}
  s.rahmen=rahmenOrdnen([...l,neu]);return s.rahmen.indexOf(neu);
}
// Schrankfoto mit verschiebbaren Rahmen
function rahmenFeld(s,neu){
  const box=h('div',{class:'rahmenfeld'},h('img',{src:s.gross,alt:'Foto vom ganzen Schrank',draggable:'false'}));let zug=null;
  const lage=(e,r)=>{e.style.left=r[0]*100+'%';e.style.top=r[1]*100+'%';e.style.width=(r[2]-r[0])*100+'%';e.style.height=(r[3]-r[1])*100+'%'};
  box.male=()=>{box.querySelectorAll('.fachrahmen').forEach(e=>e.remove());s.rahmen.forEach((r,i)=>{const an=i===s.wahl,e=h('div',{class:'fachrahmen'+(an?' an':''),'data-i':i},h('button',{type:'button','aria-label':fachName(s,i)+' auswählen','aria-pressed':String(an),onclick:()=>{s.wahl=an?-1:i;box.male()}},h('span',{},fachName(s,i))),an&&[0,1,2,3].map(k=>h('i',{class:'zieh k'+k,'data-k':k})));lage(e,r);box.append(e)});neu()};
  box.onpointerdown=e=>{const k=e.target.dataset?.k;if(k===undefined)return;const b=box.getBoundingClientRect(),r=s.rahmen[s.wahl];zug={k:Number(k),r,d:r[k]-(k%2?(e.clientY-b.top)/b.height:(e.clientX-b.left)/b.width)};box.setPointerCapture(e.pointerId);e.preventDefault()};
  box.onpointermove=e=>{if(!zug)return;const {k,r,d}=zug,b=box.getBoundingClientRect(),v=(k%2?(e.clientY-b.top)/b.height:(e.clientX-b.left)/b.width)+d;r[k]=runde(k<2?Math.max(0,Math.min(r[k+2]-.03,v)):Math.min(1,Math.max(r[k-2]+.03,v)));lage(box.querySelector('.fachrahmen.an'),r)};
  box.onpointerup=box.onpointercancel=()=>{if(!zug)return;const r=zug.r;zug=null;s.rahmen=rahmenOrdnen(s.rahmen);s.wahl=s.rahmen.indexOf(r);setTimeout(()=>box.male())};
  box.male();return box;
}
async function schrankSpeichern(s){
  const weg=s.fotos.filter(f=>f!==s.haupt&&!f.alt&&f.fach===null).length,mehr=s.schrankId?childrenOf(s.schrankId).length-s.rahmen.length:0;
  if(weg&&!await ask('Ohne diese Fotos weiter?',plural(weg,'Foto hat','Fotos haben')+' kein Fach und '+(weg===1?'wird':'werden')+' nicht übernommen.',[['Weiter',true,'main'],['Zurück',null]]))return;
  const id=await working('Wird gespeichert …',async()=>{
    if(s.schrankId)await internalBackup('Vor Fotozuordnung');
    const ops=[];let raumId=s.raumId;if(!s.schrankId&&!raumId){const n=s.raumName.trim(),da=childrenOf('').find(x=>fold(x.name)===fold(n));raumId=da?.id||uid();if(!da)ops.push(['orte',{id:raumId,name:n,art:'raum',elternId:'',reihenfolge:childrenOf('').reduce((m,x)=>Math.max(m,x.reihenfolge??0),0)+1}])}
    const sid=s.schrankId||uid(),alt=get('orte',sid),kinder=alt?childrenOf(sid):[],faecher=s.rahmen.map((r,i)=>kinder[i]||{id:uid(),name:freierName(kinder,i),art:'fach',elternId:sid,reihenfolge:(kinder.at(-1)?.reihenfolge??0)+1+i});
    const nutz=s.fotos.filter(f=>f.bild&&(f===s.haupt||f.fach!==null));
    for(let i=0;i<nutz.length;i+=5)await save(nutz.slice(i,i+5).map(f=>['bilder',f.bild]));
    const S={schnitt:s.schnitt||undefined},satz=Object.fromEntries(faecher.map((f,i)=>[f.id,s.rahmen[i]])),marken=Object.fromEntries(faecher.map((f,i)=>{const r=s.rahmen[i];return [f.id,markeOrig(S,[r[0]+(r[2]-r[0])*.16,(r[1]+r[3])/2])]}));
    const a=s.haupt.alt,hf={...(a||{bildId:s.haupt.bild.id,datum:s.haupt.tag||heute()}),marken:{...(a?.marken||{}),...marken},rahmen:satz};if(s.schnitt)hf.schnitt=s.schnitt;else delete hf.schnitt;
    ops.push(['orte',{...(alt||{id:sid,name:s.name.trim(),art:'regal',elternId:raumId,reihenfolge:childrenOf(raumId).reduce((m,x)=>Math.max(m,x.reihenfolge??0),0)+1}),fotos:a?alt.fotos.map(f=>f.bildId===a.bildId?hf:f):[...(alt?.fotos||[]),hf]}]);
    faecher.forEach((f,i)=>{const neu=imFach(s,i).sort((x,y)=>x.x-y.x).map(x=>({bildId:x.bild.id,datum:x.tag||heute(),marken:{},gesamt:!!x.gesamt,gp:2}));if(neu.length||!kinder[i])ops.push(['orte',{...f,fotos:[...(s.ersetzen&&neu.length?[]:f.fotos||[]),...neu]}])});
    await save(ops);await setMeta('orteOffen',{...(META.orteOffen||{}),[raumId||alt?.elternId]:true,[sid]:true});return sid});
  if(!id)return;const n=s.rahmen.length,war=!!s.schrankId;if(s.gross)URL.revokeObjectURL(s.gross);schrankWeg();go('#/ort/'+id);toast(war?'Die Fotos sind zugeordnet.'+(mehr>0?' '+plural(mehr,'Fach war','Fächer waren')+' nicht auf dem Foto und '+(mehr===1?'bleibt':'bleiben')+' unverändert.':''):'Schrank mit '+plural(n,'Fach','Fächern')+' angelegt.');
}
const freierName=(kinder,i)=>{let n=i+1;const da=new Set(kinder.map(k=>fold(k.name)));while(da.has(fold('Fach '+n)))n++;return 'Fach '+n};

/* Übergabe an Claude: eine PDF mit Anleitung und allen Fotos, zurück kommt eine Bücherliste */
const PDFZ={'€':128,'„':132,'…':133,'‹':139,'‘':145,'’':146,'“':147,'”':148,'–':150,'—':151,'›':155};
const pdfText=s=>[...String(s)].map(z=>{const c=PDFZ[z]||z.codePointAt(0);return c>255||c>=128&&c<160&&!PDFZ[z]?'?':z==='('||z===')'||z==='\\'?'\\'+z:String.fromCharCode(c)}).join('');
// seiten: {zeilen:[{t,fett}]} oder {jpg:Uint8Array,w,h,titel}
function pdfBauen(seiten){
  const teile=[],lage=[];let n=0;const roh=s=>{const b=typeof s==='string'?Uint8Array.from(s,z=>z.charCodeAt(0)):s;teile.push(b);n+=b.length},obj=(i,...x)=>{lage[i]=n;roh(i+' 0 obj\n');x.forEach(roh);roh('\nendobj\n')},strom=(i,kopf,b)=>{const d=typeof b==='string'?Uint8Array.from(b,z=>z.charCodeAt(0)):b;obj(i,'<<'+kopf+'/Length '+d.length+'>>\nstream\n',d,'\nendstream')};
  roh('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');obj(1,'<</Type/Catalog/Pages 2 0 R>>');obj(3,'<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>');obj(4,'<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
  let i=5;const kids=[];
  for(const s of seiten){const p=i++,c=i++,W=595;kids.push(p+' 0 R');
    if(s.jpg){const x=i++,H=Math.round(W*s.h/s.w)+22;obj(p,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</A 3 0 R/B 4 0 R>>/XObject<</I ${x} 0 R>>>>/Contents ${c} 0 R>>`);strom(c,'',`BT /B 11 Tf 10 ${H-15} Td (${pdfText(s.titel)}) Tj ET q ${W} 0 0 ${H-22} 0 0 cm /I Do Q`);strom(x,`/Type/XObject/Subtype/Image/Width ${s.w}/Height ${s.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`,s.jpg)}
    else{obj(p,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</A 3 0 R/B 4 0 R>>>>/Contents ${c} 0 R>>`);let y=800;strom(c,'',s.zeilen.map(z=>{y-=15;return z.t?`BT /${z.fett?'B':'A'} 10.5 Tf 45 ${y} Td (${pdfText(z.t)}) Tj ET`:''}).join('\n'))}}
  obj(2,`<</Type/Pages/Kids[${kids.join(' ')}]/Count ${kids.length}>>`);const x=n;roh('xref\n0 '+i+'\n0000000000 65535 f \n');for(let k=1;k<i;k++)roh(String(lage[k]).padStart(10,'0')+' 00000 n \n');roh(`trailer\n<</Size ${i}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(teile,{type:'application/pdf'});
}
function claudeText(o,teil,von){
  const raum=get('orte',o.elternId)?.name||'',f=childrenOf(o.id),z=[],s=(t='',fett=false)=>{let r=t;do{let k=r.length>96?r.lastIndexOf(' ',96):r.length;if(k<40)k=Math.min(r.length,96);z.push({t:r.slice(0,k),fett});r=r.slice(k).trim()}while(r)};
  s('Bücherliste für meine Heimbibliothek',true);s();s('Die Fotos in dieser Datei zeigen den Schrank „'+o.name+'“'+(raum?' ('+raum+')':'')+' mit '+plural(f.length,'Fach','Fächern')+'. Über jedem Foto steht, zu welchem Fach es gehört.'+(von>1?' Das ist Teil '+teil+' von '+von+'.':''));s('Bitte lies die Buchrücken und erstelle daraus eine CSV-Datei, die ich in meine App einlesen kann.');
  s();s('Aufbau der Datei',true);s('Trennzeichen ist das Semikolon, Zeichensatz UTF-8. Die erste Zeile lautet genau:');s('Titel;Autoren;ISBN;Verlag;Raum;Regal;Fach');
  s();s('Regeln',true);s('- Eine Zeile je Buch. Die Fächer der Reihe nach, innerhalb eines Fachs von links nach rechts.');s('- Ein Buch kann auf mehreren Fotos desselben Fachs zu sehen sein. Es kommt trotzdem nur einmal in die Liste.');s('- Bücher aus Nachbarfächern am Bildrand gehören nicht dazu.');
  s('- Autoren als „Nachname, Vorname“. Mehrere mit Semikolon trennen und das Feld in Anführungszeichen setzen.');s('- ISBN nur eintragen, wenn sie nachgeprüft ist, sonst leer lassen.');s('- Nichts raten. Was nicht lesbar ist, kommt nicht in die Datei, sondern in deine Antwort: Fach und ungefähre Stelle.');
  s('- Raum, Regal und Fach genau so schreiben:');for(const x of f)s('   '+[raum,o.name,x.name].map(csvCell).join(';'));
  const da=f.map(x=>[x,fachFolge(x.id).map(e=>get('titel',e.titelId)?.titel).filter(Boolean)]).filter(x=>x[1].length);
  if(da.length){s();s('Schon in der App erfasst. Bitte diese Titel genau so schreiben, damit nichts doppelt angelegt wird:',true);for(const [x,l] of da)s(x.name+': '+l.join(' | '))}
  const seiten=[];for(let i=0;i<z.length;i+=50)seiten.push({zeilen:z.slice(i,i+50)});return seiten;
}
async function claudeExport(o){
  const liste=fotosZumTeilen(o.id);if(!liste.length){toast('Füge zuerst Fotos hinzu.');return}
  const dateien=await working('Die Datei für Claude wird erstellt …',async()=>{
    const [max,q]=liste.length<=14?[2600,.84]:liste.length<=30?[2200,.8]:[2000,.74],pakete=[[]];let gr=0;
    for(const [i,[x,f]] of liste.entries()){busy('Foto '+(i+1)+' von '+liste.length+' wird vorbereitet …');const c=await fotoMitNamen(x,f,()=>fotoCanvas(f,max),q);if(!c)continue;const b=new Uint8Array(await c.arrayBuffer()),m=await createImageBitmap(c);
      if(gr+b.length>27e6){pakete.push([]);gr=0}gr+=b.length;const gleich=liste.filter(l=>l[0]===x);
      pakete.at(-1).push({jpg:b,w:m.width,h:m.height,titel:pathOf(x.id)+(x.art!=='fach'?' – ganzer Schrank':f.gesamt?' – ganzes Fach':gleich.length>1?' – Ausschnitt '+(gleich.filter(l=>!l[1].gesamt).findIndex(l=>l[1]===f)+1)+' von '+gleich.filter(l=>!l[1].gesamt).length+', von links':'')});m.close?.();await pause()}
    const p=pakete.filter(l=>l.length);if(!p.length)throw Error('Die Fotos sind auf diesem Gerät nicht vorhanden.');
    return p.map((l,i)=>new File([pdfBauen([...claudeText(o,i+1,p.length),...l])],(pathOf(o.id)+(p.length>1?' Teil '+(i+1):'')).replace(/[^\p{L}\p{N}]+/gu,'_')+'.pdf',{type:'application/pdf'}))});
  if(!dateien)return;const mb=dateien.reduce((s,f)=>s+f.size,0)/1048576,auftrag='Erstelle aus '+(dateien.length>1?'den angehängten PDF-Dateien':'der angehängten PDF')+' eine Bücherliste als CSV-Datei, genau wie auf Seite 1 beschrieben.';
  dialog('Für Claude bereit',[h('ol',{class:'punkte'},h('li',{},'Kopiere den Auftrag.'),h('li',{},'Teile die PDF mit der Claude-App oder sichere sie und hänge sie in einem Chat an.'),h('li',{},'Füge den Auftrag ein und sende beides.')),h('p',{class:'hinweis small'},auftrag),h('p',{class:'muted small'},plural(liste.length,'Foto','Fotos')+' in '+plural(dateien.length,'Datei','Dateien')+', '+mb.toFixed(1).replace('.',',')+' MB. Die Fotos verlassen dein Gerät erst, wenn du sie selbst teilst.')],[
    ['Auftrag kopieren',async()=>{try{await navigator.clipboard.writeText(auftrag);toast('Auftrag kopiert.')}catch{toast('Markiere den Text und kopiere ihn.')}return false}],
    ...dateien.map((f,i)=>['PDF '+(dateien.length>1?(i+1)+' von '+dateien.length+' ':'')+'teilen',async()=>{if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name!=='AbortError')throw e}return false}const a=h('a',{href:URL.createObjectURL(f),download:f.name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return false},i?'':'main']),['Schließen',()=>{}]]);
}
function claudeKarte(o){
  const fid='datei'+(++fileNo);return h('section',{},h('h2',{},'Bücher mit Claude erfassen'),h('p',{class:'muted small'},'Die App packt alle Fotos dieses Schranks in eine PDF. Claude macht daraus eine Liste, die du hier wieder einliest.'),
    h('button',{class:'main',onclick:()=>claudeExport(o)},'1. Für Claude exportieren'),h('input',{type:'file',id:fid,class:'hide',accept:'.csv,.txt,.tsv,text/csv,text/plain',onchange:e=>{const f=e.target.files[0];e.target.value='';if(f)importCsv(f)}}),h('label',{class:'btn',for:fid},'2. Liste von Claude einlesen'),h('button',{onclick:listeEinfuegen},'Liste als Text einfügen'));
}

/* Mehrere Bücher eines Fachs auf einmal als gelesen eintragen */
function gelesenDialog(o){
  const pers=live('personen').sort((a,b)=>a.name.localeCompare(b.name,'de'));if(!pers.length){toast('Lege zuerst unter „Mehr“ eine Person an.');return}
  const l=[...new Map(fachFolge(o.id).map(e=>[e.titelId,get('titel',e.titelId)])).values()].filter(Boolean),wer=h('select',{value:META.leser&&get('personen',META.leser)?META.leser:pers[0].id,onchange:()=>zeig()},pers.map(p=>h('option',{value:p.id},p.name))),box=h('div',{class:'leseliste'});
  const zeig=()=>box.replaceChildren(...l.map(t=>{const da=readsOf(t.id).some(r=>r.personId===wer.value&&r.status==='gelesen');return h('label',{class:'check'},h('input',{type:'checkbox',value:t.id,checked:da,disabled:da}),h('span',{},t.titel))}));zeig();
  dialog('Gelesen in '+o.name,[field('Wer',wer),h('p',{class:'muted small'},'Hake an, was gelesen ist. Ändern geht beim einzelnen Buch.'),box],[['Speichern',async()=>{const n=[...box.querySelectorAll('input:checked:not(:disabled)')].map(i=>['lesungen',{id:uid(),titelId:i.value,personId:wer.value,status:'gelesen',datum:'',bewertung:0}]);if(!n.length){toast('Es ist nichts neu angehakt.');return false}await save(n);render(true);toast(plural(n.length,'Buch','Bücher')+' als gelesen eingetragen.')},'main'],['Abbrechen',()=>{}]]);
}

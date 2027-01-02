'use strict';
// Seite eines Fachs: Foto oben, darunter die Bücher von links nach rechts. Alles Weitere liegt im Menü.
const ZEICHEN={zurueck:'<path d="M15 5l-7 7 7 7"/>',mehr:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',foto:'<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/>',gross:'<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>'};
function zeichen(k){const s=document.createElement('span');s.className='zeichen';s.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+ZEICHEN[k]+'</svg>';return s}
const fachStand=new Map(); // Scrollposition der Bücher je Fach
// Fotos, aus denen das Bild des Fachs entsteht
function fachFotos(o){const g=gesamtFoto(o);if(g)return [g];const l=ortFotos(o);return l.length?fachGruppe(o,l[0]):[]}
function fotoWahl(id,label,cam,fertig,cls='btn'){
  const fid='datei'+(++fileNo);return [h('input',{type:'file',id:fid,class:'hide',accept:'image/*',capture:cam?'environment':null,multiple:!cam,onchange:e=>{const f=[...e.target.files];e.target.value='';if(f.length){fertig?.();addOrtFotos(id,f)}}}),h('label',{class:cls,for:fid,...(typeof label==='string'?{}:{'aria-label':'Foto aufnehmen',title:'Foto aufnehmen'})},label)];
}
function fachBild(o){
  const g=fachFotos(o);
  if(!g.length)return h('div',{class:'fachfoto leer'},h('p',{},'Noch kein Foto vom Fach'),h('div',{class:'two'},h('div',{},fotoWahl(o.id,'Aufnehmen',true,null,'btn main')),h('div',{},fotoWahl(o.id,'Aus Galerie',false))));
  const text=h('p',{class:'muted small',style:'padding:20px;margin:0'},g.length>1?'Die Fotos werden zusammengesetzt …'+(g.length>2?' Bei '+g.length+' Fotos kann das beim ersten Mal eine Minute dauern.':''):''),b=h('button',{type:'button',class:'fachfoto','aria-label':'Foto von '+o.name+' vom '+fmt(g[0].datum)+' vergrößern',onclick:()=>{const l=fachFotos(get('orte',o.id));if(l.length)vollansicht(get('orte',o.id),l[0])}},text,h('span',{class:'gross'},zeichen('gross')),h('span',{class:'tag'},fmt(g[0].datum)));
  (async()=>{
    let l=g,u;
    if(g.length>1){
      if(g.some(gesamtOffen)&&await gesamtErkennen(o,g)){if(b.isConnected){render(true);toast('Gesamtfoto erkannt. Es wird als Bild des Fachs gezeigt.')}return}
      if(nahtFehlt(g)&&!await nahtErgaenzen(o,g)){text.textContent='Ein Foto ist nicht vorhanden. Es steckt nur in Backups mit Bildern.';return}
      const ids=new Set(g.map(f=>f.bildId));l=(get('orte',o.id)?.fotos||[]).filter(f=>ids.has(f.bildId));u=await gesamtUrl(l);if(l.some((f,i)=>i&&f.naht?.gut===false))b.after(h('div',{class:'fachhinweis'},h('p',{},'Nicht alle Fotos passen aneinander.'),h('button',{type:'button',onclick:()=>gesamtWahl(o,l)},'Gesamtfoto wählen')));
    }else u=await fotoUrlOrt(g[0]);
    if(u)text.replaceWith(h('img',{src:u,alt:'',draggable:'false'}));else text.textContent='Das Foto ist nicht vorhanden. Es steckt nur in Backups mit Bildern.';
  })().catch(e=>{console.error(e);text.textContent='Das Foto konnte nicht gezeigt werden.'});
  return b;
}
// Selbst bestimmen, welches Foto das ganze Fach zeigt
function gesamtWahl(o,l){
  const d=dialog('Welches Foto zeigt das ganze Fach?',h('div',{class:'bildwahl fotos3'},l.map((f,i)=>{
    const b=h('button',{type:'button','aria-label':'Foto '+(i+1),onclick:()=>{d.close();gesamtSetzen(o,f,true).catch(e=>toast(e.message))}});fotoUrlOrt(f,320).then(u=>{if(u)b.append(h('img',{src:u,alt:''}))}).catch(()=>{});return b})),
    [['Keines davon',()=>{}]]);
}
function fachMenue(o){
  const g=fachFotos(o),n=(o.fotos||[]).length,teil=fotosZumTeilen(o.id);
  const zu=fn=>()=>{setTimeout(fn)};
  const d=dialog(o.name,[h('p',{class:'muted small'},pathOf(o.id)),fotoWahl(o.id,'Foto aus der Galerie',false,()=>d.close())],[
    ...(n?[['Fotos verwalten ('+n+')',zu(()=>go('#/fotos/'+o.id))]]:[]),
    ...(g.length>1?[['Gesamtfoto wählen',zu(()=>gesamtWahl(o,g))]]:[]),
    ...(g.length===1?[['Foto zuschneiden oder drehen',zu(()=>ortFotoSchnitt(o,g[0]))]]:g.length>1?[['Nahtstelle anpassen',zu(()=>nahtDialog(o,g))]]:[]),
    ...(teil.length?[[teil.length===1?'Foto teilen':'Alle '+teil.length+' Fotos teilen',zu(()=>teileFotos(teil))]]:[]),
    [META.zeigeStatus?'Lesestatus ausblenden':'Lesestatus anzeigen',async()=>{await setMeta('zeigeStatus',!META.zeigeStatus);render(true)}],
    ['Gelesen eintragen',zu(()=>gelesenDialog(o))],
    ['Buch hier erfassen',zu(async()=>{await setMeta('standort',o.id);go('#/neu')})],['Name ändern oder löschen',zu(()=>placeDialog(o))],['Schließen',()=>{}]]);
}
function viewFach(o){
  const l=fachFolge(o.id),eltern=get('orte',o.elternId),geschw=childrenOf(o.elternId).filter(x=>x.art==='fach');
  const liste=h('ul',{class:'list fachliste'},l.map(e=>{
    const t=get('titel',e.titelId)||{titel:'?'},st=[...new Set(readsOf(t.id).filter(x=>x.status==='gelesen').map(x=>get('personen',x.personId)?.name).filter(Boolean))];
    const li=h('li',{'data-id':e.id},h('a',{class:'item',draggable:'false',href:'#/buch/'+t.id},thumb(e.bildId,t.titel),h('div',{},h('h3',{},t.titel),h('p',{class:'muted'},[e.art!=='buch'&&ARTEN[e.art],namen(t.autoren)].filter(Boolean).join(' · ')),META.zeigeStatus&&st.length?h('p',{class:'muted'},'Gelesen: '+st.join(', ')):null)));
    return l.length>1?ziehbar(li,t.titel,()=>buchPlatz(e.id,li.previousElementSibling?.dataset.id,li.nextElementSibling?.dataset.id).catch(x=>toast(x.message))):li}));
  liste.onscroll=()=>fachStand.set(o.id,liste.scrollTop);
  const chips=h('div',{class:'fachchips',role:'navigation','aria-label':'Fächer'},geschw.map(x=>{const kurz=x.name.match(/^Fach\s+(\S{1,4})$/i)?.[1]||x.name;return h('a',{href:'#/ort/'+x.id,'aria-label':x.name,'aria-current':x.id===o.id?'true':null,onclick:e=>{e.preventDefault();if(x.id!==o.id)location.replace('#/ort/'+x.id)}},kurz)}));
  const seite=h('div',{class:'fachseite'},
    h('div',{class:'fachkopf'},h('a',{class:'rund',href:eltern?'#/ort/'+eltern.id:'#/orte','aria-label':'Zurück zu '+(eltern?.name||'den Orten')},zeichen('zurueck')),h('div',{},h('h1',{},o.name),h('p',{},eltern?.name||'')),fotoWahl(o.id,zeichen('foto'),true,null,'rund'),h('button',{type:'button',class:'rund','aria-label':'Weitere Aktionen',onclick:()=>fachMenue(get('orte',o.id))},zeichen('mehr'))),
    geschw.length>1&&chips,fachBild(o),
    h('div',{class:'fachzahl'},h('strong',{},plural(l.length,'Buch','Bücher')),l.length>1&&h('span',{},'von links nach rechts'),l.length>0&&h('button',{onclick:async()=>{await setMeta('standort',o.id);go('#/neu')}},'+ Buch')),
    l.length?liste:h('div',{class:'fachleer'},h('p',{class:'muted'},'In diesem Fach ist noch kein Buch erfasst.'),h('button',{class:'main',onclick:async()=>{await setMeta('standort',o.id);go('#/neu')}},'Buch hier erfassen'),h('button',{onclick:listeEinfuegen},'Liste einfügen')));
  requestAnimationFrame(()=>{liste.scrollTop=fachStand.get(o.id)||0;const a=chips.querySelector('[aria-current]');if(a)chips.scrollLeft=a.offsetLeft-chips.clientWidth/2+a.offsetWidth/2});
  return [seite];
}

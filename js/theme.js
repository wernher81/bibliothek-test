'use strict';
// Darstellung vor dem ersten Zeichnen anwenden. Eigener Schlüssel, weil ProjektFinanzen unter derselben Adresse liegt.
const ANSICHT={thema:'auto',schrift:'normal'};
try{Object.assign(ANSICHT,JSON.parse(localStorage.getItem('bibliothek-ansicht')||'{}'))}catch{}
function applyAnsicht(neu){
  if(neu){Object.assign(ANSICHT,neu);try{localStorage.setItem('bibliothek-ansicht',JSON.stringify(ANSICHT))}catch{}}
  const r=document.documentElement;r.dataset.thema=ANSICHT.thema;r.dataset.schrift=ANSICHT.schrift;
  for(const m of document.querySelectorAll('meta[name=theme-color]')){const dunkel=ANSICHT.thema==='auto'?m.media.includes('dark'):ANSICHT.thema==='dunkel';m.content=dunkel?'#10101c':'#f5f5fc'}
}
applyAnsicht();
// Start vom Home-Bildschirm: Am iPhone ist navigator.standalone verlässlicher als die CSS-Abfrage.
if(navigator.standalone||matchMedia('(display-mode:standalone)').matches)document.documentElement.dataset.app='1';

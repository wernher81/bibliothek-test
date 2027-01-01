'use strict';
// ISBN prüfen, umrechnen und aus erkanntem Text heraussuchen.
function isbn13Ok(s){return /^97[89]\d{10}$/.test(s)&&[...s].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0}
function isbn10Ok(s){return /^\d{9}[\dX]$/.test(s)&&[...s].reduce((n,c,i)=>n+(c==='X'?10:Number(c))*(10-i),0)%11===0}
function isbn10To13(s){const b='978'+s.slice(0,9),n=[...b].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0);return b+(10-n%10)%10}
function normalizeIsbn(v){const s=String(v).toUpperCase().replace(/[^\dX]/g,'');return isbn13Ok(s)?s:isbn10Ok(s)?isbn10To13(s):''}
function findIsbn(text){
  // Typische Verwechslungen der Texterkennung nur innerhalb von Zifferngruppen ersetzen.
  const t=String(text).replace(/[‐-―−]/g,'-').replace(/[OoQ](?=[\d\s-]*\d)/g,'0').replace(/[lI|](?=[\d-]*\d{2})/g,'1');
  for(const m of t.matchAll(/9\s?7\s?[89](?:[\s-]*\d){10}/g)){const s=m[0].replace(/\D/g,'');if(isbn13Ok(s))return s}
  // Zehnstellige Nummern nur hinter "ISBN", sonst wären Telefonnummern Treffer.
  for(const m of t.matchAll(/[I1l]SBN[^\d]{0,12}((?:\d[\s-]*){9}[\dXx])/gi)){const s=m[1].toUpperCase().replace(/[^\dX]/g,'');if(isbn10Ok(s))return isbn10To13(s)}
  return '';
}
// Autorennamen: Gespeichert bleibt die Form der Quelle („Bukowski, Charles“), angezeigt wird „Charles Bukowski“.
function nameVor(a){const t=String(a||'').split(',').map(x=>x.trim());return t.length===2&&t[0]&&t[1]?t[1]+' '+t[0]:String(a||'').trim()}
const namen=l=>(l||[]).map(nameVor).join('; ');
// Für Sortierung und Vergleich: Nachname zuerst, Zusätze wie „von“ zählen zum Vornamen
function nameSort(a){a=String(a||'').trim();if(!a||a.includes(','))return a;const w=a.split(/\s+/),l=w.pop();return w.length?l+', '+w.join(' '):l}

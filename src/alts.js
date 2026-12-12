import {formOf} from './arabic';

// Glyph keys: "97" is the encoded glyph for U+0061, "97.ss01" an unencoded alternate of it.
// Arabic alternates key the positional form, e.g. "65266.salt" for final yeh (U+FEF2).
const tagPattern=/^(ss(0[1-9]|1[0-9]|20)|cv(0[1-9]|[1-9][0-9])|salt|swsh|zero|onum|lnum|tnum|pnum|smcp|c2sc)$/;
export const isAltTag=t=>tagPattern.test(t);
export const glyphKey=(cp,alt)=>alt?cp+'.'+alt:String(cp);
export function parseKey(k){
  const m=/^(\d+)(?:\.([a-z0-9]{4}))?$/.exec(String(k));
  if(!m||(m[2]&&!isAltTag(m[2])))return null;
  return {cp:+m[1],alt:m[2]||''};
}
export const cpOf=k=>parseKey(k)?.cp;
export const altOf=k=>parseKey(k)?.alt||'';
export const isAltKey=k=>!!altOf(k);
export const altTagsIn=glyphs=>[...new Set(Object.keys(glyphs).filter(k=>glyphs[k]?.d).map(altOf).filter(Boolean))].sort();

const formWords={isol:'isolated',isolated:'isolated','منفصل':'isolated',init:'initial',initial:'initial','أولي':'initial',
  medi:'medial',medial:'medial','وسطي':'medial',fina:'final',final:'final','نهائي':'final'};
// One line per base: a character (or U+XXXX), an optional Arabic form, then one or more feature tags.
// Examples: "a ss01", "g ss01 salt", "0 zero", "ي final salt", "U+0643 fina ss02".
export function parseAlternates(text){
  const keys=[],errors=[];
  for(const raw of String(text||'').split(/\r?\n/)){
    const line=raw.trim();if(!line)continue;
    const parts=line.split(/\s+/),first=parts.shift();let cp;
    if(/^U\+[0-9A-F]{4,6}$/i.test(first))cp=parseInt(first.slice(2),16);
    else if([...first].length===1)cp=first.codePointAt(0);
    else{errors.push(line);continue;}
    const word=parts[0]&&formWords[parts[0].toLowerCase()];
    if(word){
      parts.shift();
      if(word!=='isolated'){const f=formOf(cp,word);if(!f){errors.push(line);continue;}cp=f;}
    }
    const tags=parts.map(t=>t.toLowerCase());
    if(!tags.length||!tags.every(isAltTag)){errors.push(line);continue;}
    for(const t of tags)keys.push(glyphKey(cp,t));
  }
  return {keys:[...new Set(keys)],errors};
}

import forms from './forms.json';
import {formOf} from './arabic';

// Ligatures ("special words"): one glyph drawn for a whole sequence, such as الله or fi.
// Each ligature is stored as an ordinary encoded glyph. Known ones use their Unicode code point
// (ﷲ U+FDF2, ﬁ U+FB01 ...). Others get a stable Private Use code point kept in p.ligatureMap.
export const KNOWN=new Map([['الله',0xfdf2],['بسم الله الرحمن الرحيم',0xfdfd],['صلى الله عليه وسلم',0xfdfa],['جل جلاله',0xfdfb],['ff',0xfb00],['fi',0xfb01],['fl',0xfb02],['ffi',0xfb03],['ffl',0xfb04],['st',0xfb06]]);
export const PUA=[0xe000,0xf8ff];
const TAGS=new Set(['liga','dlig']);
const isArabicLetter=cp=>!!forms[cp];

// Lines: "الله", "محمد dlig", "fi", or a phrase such as "بسم الله الرحمن الرحيم". Returns {list:[{text,cps,cp,tag}],map,errors}.
export function parseLigatures(text,oldMap={}){
  const list=[],errors=[],map={},used=new Set(Object.values(oldMap||{}).map(Number));
  const seen=new Set();
  for(const raw of String(text||'').split(/\r?\n/)){
    const line=raw.trim();if(!line)continue;
    const parts=line.split(/\s+/),last=parts[parts.length-1].toLowerCase(),tag=parts.length>1&&TAGS.has(last)?last:'liga';
    if(parts.length>1&&TAGS.has(last))parts.pop();
    const word=parts.join(' '),cps=[...word].map(c=>c.codePointAt(0));
    if(cps.length<2||cps.length>40||cps.some(cp=>cp===0x640||(/\s/u.test(String.fromCodePoint(cp))&&cp!==32))){errors.push(line);continue;}
    if(seen.has(word))continue;seen.add(word);
    let cp=KNOWN.get(word)??Number(oldMap?.[word]);
    if(!cp){cp=PUA[0];while(used.has(cp)||cp>=0xf600&&cp<=0xf6ff)cp++;if(cp>PUA[1]){errors.push(line);continue;}}
    used.add(cp);if(!KNOWN.has(word))map[word]=cp;
    list.push({text:word,cps,cp,tag});
  }
  return {list,map,errors};
}

// The glyph sequence a word shapes to after init/medi/fina, standing alone (no join on either side).
// Arabic words written after a non-joining letter (ا د ذ ر ز و) also stand alone, so "لله" covers "الله" and "بالله".
export function shapedSequence(cps){
  const dual=cp=>isArabicLetter(cp)&&!!formOf(cp,'initial'),right=cp=>isArabicLetter(cp)&&(!!formOf(cp,'final'));
  return cps.map((cp,i)=>{
    if(!isArabicLetter(cp))return cp;
    const prev=i>0&&dual(cps[i-1])&&right(cp),next=i<cps.length-1&&dual(cp)&&right(cps[i+1]);
    const form=prev&&next?'medial':prev?'final':next?'initial':'isolated';
    return form==='isolated'?cp:formOf(cp,form);
  });
}
export const isArabicWord=cps=>cps.some(isArabicLetter);
export function ligatureList(p){try{return parseLigatures(p?.ligatures,p?.ligatureMap).list;}catch(e){return [];}}
export function ligatureByCp(p){return new Map(ligatureList(p).map(l=>[l.cp,l]));}

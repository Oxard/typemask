import presentation from './forms.json';
// Letters Unicode gives no presentation forms get private-use slots (U+F600–F6FF) for their joining forms.
export const EXTRA_FORMS={0x695:{final:0xf600},0x6b5:{final:0xf601,initial:0xf602,medial:0xf603},0x6ce:{final:0xf604,initial:0xf605,medial:0xf606},0x6d5:{final:0xf607}};
export const EXTRA_RANGE=[0xf600,0xf6ff];
const forms={...presentation};for(const [cp,v] of Object.entries(EXTRA_FORMS))if(!forms[cp])forms[cp]=v;
export const letters='ءآأؤإئابتةثجحخدذرزسشصضطظعغـفقكلمنهوىيٱ';
export const lamPairs=[0x622,0x623,0x625,0x627];
export const marks='ًٌٍَُِّْٰٕٓٔ';
export const ligatures=Array.from({length:8},(_,i)=>0xfef5+i);
export const isMark=cp=>(cp>=0x64b&&cp<=0x65f)||cp===0x670;
export const below=cp=>[0x64d,0x650,0x655,0x656,0x65c,0x65f].includes(cp);
export const formOf=(cp,which)=>forms[cp]?.[which];
const reverse=new Map();
for(const [base,list] of Object.entries(forms))
  for(const [form,cp] of Object.entries(list))reverse.set(cp,{base:+base,form});
export function info(cp){
  if(ligatures.includes(cp))return {base:0x644,alef:lamPairs[(cp-0xfef5)>>1],form:cp%2?'isolated':'final'};
  return reverse.get(cp)||{base:cp,form:'isolated'};
}
export const isLetter=cp=>!!forms[cp]||reverse.has(cp)||letters.includes(String.fromCodePoint(cp))||ligatures.includes(cp);
export function expand(cps){
  const out=new Set();for(const cp of cps){out.add(cp);for(const f of Object.values(forms[cp]||{}))out.add(f);}
  return [...out];
}
export function anchors(cp,g,m){
  const w=isMark(cp)?0:g.width,c=isMark(cp)?256:Math.round(w/2),mark=isMark(cp),isBelow=below(cp);
  const a={top:[c,mark?(isBelow?0:160):m.top],bottom:[c,mark?(isBelow?-160:0):m.bottom],attach:[c,0],
    entry:[w,m.join],exit:[0,m.join],top2:[Math.round(w*.25),m.top],bottom2:[Math.round(w*.25),m.bottom]};
  if(ligatures.includes(cp)){a.top[0]=a.bottom[0]=Math.round(w*.75);}
  return {...a,...g.anchors};
}
export const metrics2={join:60,top:540,bottom:-100,gap:80};
export function anchorNames(cp){
  if(isMark(cp))return ['attach',below(cp)?'bottom':'top'];
  if(!isLetter(cp))return [];
  const {form}=info(cp),keys=['top','bottom'];
  if(ligatures.includes(cp))keys.push('top2','bottom2');
  if(form==='medial'||form==='final'||cp===0x640)keys.push('entry');
  if(form==='medial'||form==='initial'||cp===0x640)keys.push('exit');
  return keys;
}
export function missingForms(glyphs){
  const wanted=new Set();for(const k of Object.keys(glyphs)){
    if(!/^\d+$/.test(k))continue;
    const {base,alef}=info(+k);if(!isLetter(+k))continue;
    for(const cp of expand([base,...(alef?[alef]:[])]))if(!glyphs[cp]?.d)wanted.add(cp);
  }
  for(let i=0;i<4;i++)if(glyphs[0x644]?.d&&glyphs[lamPairs[i]]?.d)
    for(const cp of ligatures.slice(i*2,i*2+2))if(!glyphs[cp]?.d)wanted.add(cp);
  return [...wanted];
}

// Text to show for a glyph: private-use joining forms appear as their letter with tatweels (ـڵـ).
export function shown(cp){
  if(cp>=EXTRA_RANGE[0]&&cp<=EXTRA_RANGE[1]&&reverse.has(cp)){const {base,form}=reverse.get(cp),ch=String.fromCodePoint(base);
    return form==='initial'?ch+'ـ':form==='medial'?'ـ'+ch+'ـ':form==='final'?'ـ'+ch:ch;}
  return String.fromCodePoint(cp);
}

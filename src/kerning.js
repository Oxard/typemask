import {expand,isLetter,ligatures,lamPairs,formOf,info} from './arabic';

// Common proof pairs. The spacing value belongs to the designer and style.
export const latinPairs='AV VA AW WA AY YA AT TA FA LT LV LW LY PA RT RV RW RY Te To Ta Tu Ty Va Ve Vo Vu Wa We Wo Ya Ye Yo Yö Fo Pe P. T. V. W. Y. r. f)'.split(' ');
export const arabicPairs='را رو ري رب رت رد رز دا دو دي دب ذب زر زي وا ور ود وب وي أر إر آو أو اب اد ار او با بت بب بي تم سن عم كر من هو ير ١٠ ١٧ ٧١'.split(' ');
export const isArabic=cp=>isLetter(cp)||(cp>=0x600&&cp<=0x6ff);
// Arabic-Indic digit runs use left-to-right advances in a bidirectional line.
export const rtlPair=(a,b)=>isLetter(a)||isLetter(b);
export const insideLamAlef=k=>{const [a,b]=k.split(',').map(Number);return a===0x644&&lamPairs.includes(b);};
export const pairText=k=>String.fromCodePoint(...k.split(',').map(Number));
export const keyOf=text=>[...text].map(ch=>ch.codePointAt(0)).join(',');
// Tatweel picks Arabic joining forms: ـمد = medial meem + final dal, بـ ب = initial + final.
// Without a tatweel a pair applies to every form of both letters, as in V3.0.
const TATWEEL='ـ';
const joinsLeft=cp=>!!formOf(cp,'initial');
const isForm=cp=>cp>=0xfb50&&cp<=0xfeff&&!ligatures.includes(cp)&&info(cp).base!==cp;
export function resolvePair(text){
  const chars=[...String(text??'')];
  if(chars.length===2&&!chars.includes(TATWEEL))return chars.map(c=>c.codePointAt(0));
  const lead=chars[0]===TATWEEL,trail=chars.length>1&&chars[chars.length-1]===TATWEEL;
  const core=chars.filter(c=>c!==TATWEEL).map(c=>c.codePointAt(0));
  if(core.length!==2)return null;
  const [a,b]=core;
  if(!isLetter(a)||!isLetter(b)||isForm(a)||isForm(b))throw Error('Use tatweel only with Arabic base letters.');
  const fa=joinsLeft(a)?(lead?'medial':'initial'):(lead?'final':'isolated');
  const fb=joinsLeft(a)?(trail?'medial':'final'):(trail?'initial':'isolated');
  const pick=(cp,f)=>f==='isolated'?cp:formOf(cp,f);
  const out=[pick(a,fa),pick(b,fb)];
  if(out.some(cp=>!cp))throw Error('That joining form does not exist for these letters.');
  return out;
}
// Readable label for a pair key: presentation forms are written as base letters with tatweel.
export function pairLabel(key){
  const cps=key.split(',').map(Number);
  if(!cps.some(isForm))return String.fromCodePoint(...cps);
  const [a,b]=cps.map(cp=>isForm(cp)?info(cp):{base:cp,form:'isolated'});
  const joined=a.form==='initial'||a.form==='medial';
  return (a.form==='medial'||a.form==='final'?TATWEEL:'')+String.fromCodePoint(a.base)+(joined?TATWEEL:'')+String.fromCodePoint(b.base)+(b.form==='initial'||b.form==='medial'?TATWEEL:'');
}
// Text that shapes into the pair's forms, using tatweel (or beh) as the joining neighbour.
export function contextText(key,glyphs){
  const label=pairLabel(key);if(!label.includes(TATWEEL))return label;
  const joiner=glyphs[0x640]?.d?TATWEEL:'ب',chars=[...label];
  // Only an outer tatweel needs a real neighbour; an inner one just marks the join.
  return chars.map((c,i)=>c!==TATWEEL?c:i===0||i===chars.length-1?joiner:'').join('');
}
// The generic pair behind a form-specific one, for showing inherited values.
export const baseKey=key=>key.split(',').map(cp=>isForm(+cp)?info(+cp).base:+cp).join(',');
const normalized=s=>String(s??'').trim().normalize('NFC');
export function readEdit(pair,amount){
  pair=normalized(pair);amount=normalized(amount)
    .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/−/g,'-');
  if(pair==='—')pair='';
  if(amount==='—')amount='';
  if(!pair&&!amount)return null;
  const cps=pair?resolvePair(pair):null;
  if(!amount&&cps)return null;
  if(!cps||cps.some(cp=>/[\p{C}\p{M}\s]/u.test(String.fromCodePoint(cp))))throw Error('Enter two visible characters in typing order.');
  if(!/^[+-]?\d+$/.test(amount)||Math.abs(Number(amount))>8192)throw Error('Enter a whole adjustment from −8192 to 8192.');
  return {key:cps.join(','),value:Number(amount)};
}
export function sheetRows(scope,kern,blanks){
  const accepts=pair=>scope==='both'||(scope==='ar')===[...pair].some(c=>isArabic(c.codePointAt(0)));
  const pairs=new Set([...latinPairs,...arabicPairs,...Object.keys(kern).map(pairLabel)].filter(accepts));
  const rows=[...pairs].map(pair=>({pair,amount:String(kern[resolvePair(pair).join(',')]??'')}));
  return rows.concat(Array.from({length:blanks},()=>({pair:'',amount:''})));
}
export function collectEdits(rows){
  const edits=new Map(),errors=[];
  for(const row of rows){
    try{
      if(row.error)throw Error(row.error);
      const edit=readEdit(row.pair,row.amount);if(!edit)continue;
      if(edits.has(edit.key)&&edits.get(edit.key)!==edit.value)throw Error('Conflicting values for the same pair.');
      edits.set(edit.key,edit.value);
    }catch(e){errors.push(row.name+' · '+e.message);}
  }
  return {edits,errors};
}
export function fontPairs(kern,indices){
  const records=new Map();
  // Logical-character rules expand to contextual glyphs. A form-specific rule wins.
  const specificity=k=>k.split(',').reduce((n,cp)=>n+(+cp>=0xfb50&&+cp<=0xfeff),0);
  for(const [key,val] of Object.entries(kern).sort(([a],[b])=>specificity(a)-specificity(b))){
    const [a,b]=key.split(',').map(Number),rtl=rtlPair(a,b);
    const left=expand([a]),right=expand([b]);
    // A shaped lam–alef ends with alef and starts with lam.
    if(lamPairs.includes(a))left.push(...ligatures.slice(2*lamPairs.indexOf(a),2*lamPairs.indexOf(a)+2));
    if(b===0x644)right.push(...ligatures);
    for(const x of left)for(const y of right){
      if(!indices.has(x)||!indices.has(y))continue;
      const first=indices.get(x),second=indices.get(y);
      records.set(first+','+second,{first,second,val,rtl});
    }
  }
  return [...records.values()].filter(r=>r.val).sort((a,b)=>a.first-b.first||a.second-b.second);
}

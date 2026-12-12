import {expand,isLetter,ligatures,lamPairs} from './arabic';

// Common proof pairs. The spacing value belongs to the designer and style.
export const latinPairs='AV VA AW WA AY YA AT TA FA LT LV LW LY PA RT RV RW RY Te To Ta Tu Ty Va Ve Vo Vu Wa We Wo Ya Ye Yo Yö Fo Pe P. T. V. W. Y. r. f)'.split(' ');
export const arabicPairs='را رو ري رب رت رد رز دا دو دي دب ذب زر زي وا ور ود وب وي أر إر آو أو اب اد ار او با بت بب بي تم سن عم كر من هو ير ١٠ ١٧ ٧١'.split(' ');
export const isArabic=cp=>isLetter(cp)||(cp>=0x600&&cp<=0x6ff);
// Arabic-Indic digit runs use left-to-right advances in a bidirectional line.
export const rtlPair=(a,b)=>isLetter(a)||isLetter(b);
export const insideLamAlef=k=>{const [a,b]=k.split(',').map(Number);return a===0x644&&lamPairs.includes(b);};
export const pairText=k=>String.fromCodePoint(...k.split(',').map(Number));
export const keyOf=text=>[...text].map(ch=>ch.codePointAt(0)).join(',');
const normalized=s=>String(s??'').trim().normalize('NFC');
export function readEdit(pair,amount){
  pair=normalized(pair);amount=normalized(amount)
    .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/−/g,'-');
  if(pair==='—')pair='';
  if(amount==='—')amount='';
  if(!pair&&!amount)return null;
  if(!amount&&[...pair].length===2)return null;
  if([...pair].length!==2||/[\p{C}\p{M}\s]/u.test(pair))throw Error('Enter two visible characters in typing order.');
  if(!/^[+-]?\d+$/.test(amount)||Math.abs(Number(amount))>8192)throw Error('Enter a whole adjustment from −8192 to 8192.');
  return {key:keyOf(pair),value:Number(amount)};
}
export function sheetRows(scope,kern,blanks){
  const accepts=pair=>scope==='both'||(scope==='ar')===[...pair].some(c=>isArabic(c.codePointAt(0)));
  const pairs=new Set([...latinPairs,...arabicPairs,...Object.keys(kern).map(pairText)].filter(accepts));
  const rows=[...pairs].map(pair=>({pair,amount:String(kern[keyOf(pair)]??'')}));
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

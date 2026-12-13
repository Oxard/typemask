// Build accented Latin letters (é, Ç, ŵ…) from a drawn base letter and a drawn accent.
// Accents are drawn once over a lowercase letter (sitting above the x-height); on taller bases they move up.
import svgpath from 'svgpath';
import {outline,bounds,origin} from './font';
import paper from 'paper/dist/paper-core';

// Combining mark → the spacing accents a designer may have drawn instead (first drawn one wins).
export const ACCENTS={
  0x300:[0x300,0x60],0x301:[0x301,0xb4],0x302:[0x302,0x2c6,0x5e],0x303:[0x303,0x2dc,0x7e],0x304:[0x304,0xaf,0x2c9],
  0x306:[0x306,0x2d8],0x307:[0x307,0x2d9],0x308:[0x308,0xa8],0x30a:[0x30a,0x2da],0x30b:[0x30b,0x2dd],0x30c:[0x30c,0x2c7],
  0x327:[0x327,0xb8],0x328:[0x328,0x2db]
};
const BELOW=new Set([0x327,0x328]);
export const ACCENT_CHARS='`´ˆ¨˜¯˘˙˚˝ˇ¸˛ı';
// Latin-1 Supplement and Latin Extended-A letters made of one base letter and one accent.
export const TARGETS=(()=>{
  const out=[];
  for(let cp=0xc0;cp<=0x17f;cp++){
    const parts=[...String.fromCodePoint(cp).normalize('NFD')].map(c=>c.codePointAt(0));
    if(parts.length===2&&/[A-Za-z]/.test(String.fromCodePoint(parts[0]))&&ACCENTS[parts[1]])out.push({cp,base:parts[0],mark:parts[1]});
  }
  return out;
})();

function box(d){
  const p=paper.PathItem.create(d);
  try{const b=p.bounds;return {left:b.left,right:b.right,top:b.top,bottom:b.bottom};}finally{p.remove();}
}

// Returns {built:[cp], missing:[cp]}; only empty glyphs or glyphs this tool built before are (re)written.
export function buildAccents(s,{only}={}){
  const m=s.metrics,glyphs=s.glyphs,built=[],missing=[];
  const has=cp=>!!glyphs[cp]?.d;
  for(const t of TARGETS){
    if(only&&!only.has(t.cp))continue;
    const cur=glyphs[t.cp];if(cur?.d&&!cur.built)continue;
    let base=t.base;
    if((base===0x69&&!BELOW.has(t.mark))&&has(0x131))base=0x131;// í uses dotless ı
    if((base===0x6a&&!BELOW.has(t.mark))&&has(0x237))base=0x237;
    // ď ľ ť take a small apostrophe-like caron beside the stem.
    const side=t.mark===0x30c&&[0x64,0x6c,0x74].includes(t.base);
    const markCp=side?[0x2019,0x27].find(has):ACCENTS[t.mark].find(has);
    if(!has(base)||!markCp){missing.push(t.cp);continue;}
    const b=glyphs[base],a=glyphs[markCp];
    const bb=box(b.d),ab=box(a.d);
    // Font x = frame x − origin + shift. Centre the accent on the base's outline (ogonek hugs the right edge).
    const baseMid=(bb.left+bb.right)/2-origin+b.shift,accMid=(ab.left+ab.right)/2-origin+a.shift;
    let dx=baseMid-accMid,width=b.width;
    if(side){
      const baseRight=bb.right-origin+b.shift,accLeft=ab.left-origin+a.shift,accW=ab.right-ab.left;
      dx=baseRight+Math.round(accW*0.3)-accLeft;
      width=b.width+Math.round(accW*1.3);
    }
    if(t.mark===0x328)dx=(bb.right-origin+b.shift)-(ab.right-origin+a.shift)-(ab.right-ab.left)*0.1;
    // Frame y grows downward; the baseline is at y = asc. Raise above-accents by how far the base rises past x-height.
    // Above-accents keep the gap they were drawn with over x-height (30–120 units) above the base's top.
    const baseTop=m.asc-bb.top,markBottom=m.asc-ab.bottom,gap=Math.min(120,Math.max(30,markBottom-m.xh));
    const markTop=m.asc-ab.top,dy=side?-(baseTop-markTop):BELOW.has(t.mark)?0:-((baseTop+gap)-markBottom);
    const moved=svgpath(a.d).translate(dx+(a.shift-b.shift),dy).round(2).toString();
    const I=[[1,0,0],[0,1,0]];
    const d=outline([{d:b.d,rule:'NONZERO',t:I},{d:moved,rule:'NONZERO',t:I}]);
    glyphs[t.cp]={width,shift:b.shift,d,built:'accent'};
    built.push(t.cp);
  }
  return {built,missing};
}

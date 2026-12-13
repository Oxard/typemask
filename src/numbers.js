// Number styles: tabular (tnum) and old-style (onum) alternates, and Persian digits from Arabic ones.
// Everything made here is a starting point marked built:'…'; reprint the frames to refine the drawings.
import svgpath from 'svgpath';
import paper from 'paper/dist/paper-core';
import {offset as offsetPath} from 'paperjs-offset';

export const DIGIT_SETS=[[0x30,'Digits'],[0x660,'Arabic digits'],[0x6f0,'Persian digits']];
const digits=start=>Array.from({length:10},(_,i)=>start+i);
const mine=g=>g&&g.d&&!g.built;

// Every drawn digit of a set gets a ".tnum" twin on the widest digit's advance, centred.
export function makeTabular(s){
  const made=[];
  for(const [start] of DIGIT_SETS){
    const drawn=digits(start).filter(cp=>s.glyphs[cp]?.d);if(drawn.length<2)continue;
    const W=Math.max(...drawn.map(cp=>s.glyphs[cp].width));
    for(const cp of drawn){
      const k=cp+'.tnum',g=s.glyphs[cp];if(mine(s.glyphs[k]))continue;
      s.glyphs[k]={width:W,shift:g.shift+Math.round((W-g.width)/2),d:g.d,...(g.anchors?{anchors:g.anchors}:{}),built:'tnum'};made.push(k);
    }
  }
  return made;
}

function stemOf(s){
  for(const cp of [0x49,0x6c,0x31]){const g=s.glyphs[cp];if(!g?.d)continue;const p=paper.PathItem.create(g.d);const w=p.bounds.width;p.remove();if(w>10&&w<s.metrics.cap*.3)return w;}
  return Math.round(s.metrics.cap*.12);
}
// Old-style figures: 0 1 2 shrink to x-height (strokes kept), 3 4 5 7 9 drop below the baseline, 6 8 stay tall.
export function makeOldstyle(s){
  const m=s.metrics,made=[],stem=stemOf(s),scope=new paper.PaperScope();scope.setup(new scope.Size(1,1));
  try{
    for(const cp of digits(0x30)){
      const g=s.glyphs[cp],k=cp+'.onum';if(!g?.d||mine(s.glyphs[k]))continue;
      let d=g.d,width=g.width,shift=g.shift;const n=cp-0x30;
      if(n<=2){
        // Shrink, then grow the outline back so strokes keep their weight; bearings stay the same.
        const item=scope.PathItem.create(d),b=item.bounds.clone(),top=m.asc-b.top,k2=Math.min(1,m.xh/Math.max(1,top));
        item.scale(k2,k2,new scope.Point((b.left+b.right)/2,m.asc));
        const grown=offsetPath(item,stem*(1-k2)/2,{join:'round'}),nb=grown.bounds;d=grown.pathData;
        width=Math.max(0,Math.round(g.width-(b.width-nb.width)));shift=Math.round(g.shift+(b.left-nb.left));
      }else if([3,4,5,7,9].includes(n))d=svgpath(d).translate(0,m.cap-m.xh).round(2).toString();
      s.glyphs[k]={width,shift,d,built:'onum'};made.push(k);
    }
  }finally{scope.project.activeLayer.removeChildren();}
  return made;
}

// Persian ۰۱۲۳۷۸۹ share their shapes with Arabic-Indic ٠١٢٣٧٨٩; ۴۵۶ must be drawn.
export function fillPersian(s){
  const made=[];
  for(const n of [0,1,2,3,7,8,9]){
    const a=s.glyphs[0x660+n],cp=0x6f0+n;if(!a?.d||mine(s.glyphs[cp]))continue;
    s.glyphs[cp]={...a,built:'persian'};made.push(String(cp));
  }
  return made;
}
export const label=k=>{const [cp,tag]=String(k).split('.');return String.fromCodePoint(+cp)+(tag?'·'+tag:'');};

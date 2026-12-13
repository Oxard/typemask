// Make Style: derive a lighter, bolder or slanted style from a drawn one.
// Outlines are offset by `delta` units horizontally and delta*ratio vertically, then the
// vertical axis is remapped so the baseline, x-height and cap height stay where they were.
// Slant shears about the baseline (x += y·tan a). The result is a starting point to touch up.
import paper from 'paper/dist/paper-core';
import {offset as offsetPath} from 'paperjs-offset';
import {anchors,anchorNames,below,isMark,metrics2} from './arabic';
import {parseKey} from './alts';
import {ligatureByCp} from './ligs';

const arabicCp=cp=>cp>=0xf600&&cp<=0xf6ff||cp>=0x600&&cp<=0x6ff||cp>=0x750&&cp<=0x77f||cp>=0x8a0&&cp<=0x8ff||cp>=0xfb50&&cp<=0xfdff||cp>=0xfe70&&cp<=0xfeff;
const scope=(()=>{let s;return()=>{if(!s){s=new paper.PaperScope();s.setup(new s.Size(1,1));}s.activate();return s;};})();

// Font-unit Y (up from baseline) after weight change: piecewise linear through
// -dv→0, xh+dv→xh, cap+dv→cap; outside, the nearest segment's slope continues.
export function yMap(m,dv){
  const pts=[[-dv,0],[m.xh+dv,m.xh],[m.cap+dv,m.cap]];
  return y=>{
    let i=y<pts[1][0]?0:1;const [a,b]=[pts[i],pts[i+1]],t=(b[1]-a[1])/(b[0]-a[0]||1);
    return a[1]+(y-a[0])*t;
  };
}

function mapItem(item,f){
  const paths=item.className==='CompoundPath'?item.children:[item];
  for(const path of paths)for(const seg of path.segments){
    const p=seg.point.clone(),i=p.add(seg.handleIn),o=p.add(seg.handleOut),q=f(p);
    seg.point=q;seg.handleIn=f(i).subtract(q);seg.handleOut=f(o).subtract(q);
  }
}

export function transformOutline(d,{delta=0,ratio=.6,slant=0,metrics}){
  if(!d)return d;
  const sc=scope(),asc=metrics.asc,dv=delta*ratio;
  try{
    let item=sc.PathItem.create(d);
    if(delta){
      const k=ratio?1/ratio:1;
      item.scale(1,k,new sc.Point(0,asc));
      const grown=offsetPath(item,delta,{join:'round',limit:4});
      item.remove();item=grown;
      item.scale(1,1/k,new sc.Point(0,asc));
      const map=yMap(metrics,dv);
      mapItem(item,pt=>new sc.Point(pt.x,asc-map(asc-pt.y)));
    }
    if(slant){const t=Math.tan(slant*Math.PI/180);mapItem(item,pt=>new sc.Point(pt.x+(asc-pt.y)*t,pt.y));}
    if(item.className==='CompoundPath'||item.resolveCrossings)item=item.resolveCrossings().reorient(true,true);
    const out=item.pathData;
    return out.replace(/-?\d+\.\d+/g,n=>String(Math.round(+n*100)/100));
  }finally{sc.project.activeLayer.removeChildren();}
}

function prepare(p,src,opt){
  const {delta=0,ratio=.6,slant=0}=opt,m={...metrics2,...src.metrics};
  return {...opt,delta,ratio,slant,m,dv:delta*ratio,map:yMap(m,delta*ratio),t:Math.tan(slant*Math.PI/180),words:ligatureByCp(p)};
}
function makeGlyph(k,g,c,failed){
  const {delta,ratio,slant,slantArabic,m,dv,map,t,words}=c,round=Math.round;
  const {cp}=parseKey(k),mark=isMark(cp),word=words.get(cp);
  const arabic=arabicCp(cp)||!!word&&/[\u0600-\u06ff]/.test(word.text);
  const lean=slant&&(!arabic||slantArabic)?slant:0,tl=lean?t:0;
  const drawn=!!g.d,dx=drawn&&!mark?delta:0;
  let d=g.d;
  if(drawn&&c.outlines!==false)try{d=transformOutline(g.d,{delta,ratio,slant:lean,metrics:m})||g.d;}catch(e){failed.push(k);d=g.d;}
  const ng={...g,d,width:mark?0:(drawn?Math.max(0,g.width+2*delta):g.width),shift:g.shift+dx};
  const names=anchorNames(cp);
  if(names.length){
    const a=anchors(cp,g,m),out={};
    for(const n of names){
      // Keep clearance from the grown edge: upper anchors move with the top, lower with the bottom.
      const [x,y]=a[n],up=/^top/.test(n)||n==='attach'&&mark&&below(cp),down=/^bottom/.test(n)||n==='attach'&&mark&&!below(cp);
      const Y=delta?map(y+(up?dv:down?-dv:0)):y,X=x+(n==='entry'?2*dx:n==='exit'?0:dx)+Y*tl;
      out[n]=[round(X),round(Y)];
    }
    ng.anchors=out;
  }else delete ng.anchors;
  return ng;
}
function finishStyle(src,c,glyphs){
  const {m,dv,map,delta,round=Math.round}=c,metrics={...m};
  if(delta){metrics.join=round(map(m.join));metrics.top=round(map(m.top+dv));metrics.bottom=round(map(m.bottom-dv));}
  return {id:c.id,name:c.name,ps:'',weight:c.weight,italic:c.italic,...(c.slant?{italicAngle:c.slant}:src.italicAngle!==undefined?{italicAngle:src.italicAngle}:{}),widthClass:src.widthClass??5,metrics,glyphs,kern:{...src.kern},
    ...(src.nameAr!==undefined?{nameAr:src.nameAr}:{})};
}
// opt: {id,name,weight,italic,delta (units, + bolder / − lighter),ratio (vertical share, 0.6),slant (degrees),slantArabic}
export function makeStyle(p,src,opt){
  const c=prepare(p,src,opt),glyphs={},failed=[];
  for(const [k,g] of Object.entries(src.glyphs))glyphs[k]=makeGlyph(k,g,c,failed);
  return {style:finishStyle(src,c,glyphs),failed};
}
export async function makeStyleAsync(p,src,opt,progress=()=>{}){
  const c=prepare(p,src,opt),glyphs={},failed=[],list=Object.entries(src.glyphs);let last=Date.now();
  for(let i=0;i<list.length;i++){
    glyphs[list[i][0]]=makeGlyph(list[i][0],list[i][1],c,failed);
    if(Date.now()-last>60){progress(i+1,list.length);await new Promise(r=>setTimeout(r,0));last=Date.now();}
  }
  return {style:finishStyle(src,c,glyphs),failed};
}

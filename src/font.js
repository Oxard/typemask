import {fontPairs,setGroups} from './kerning';
import {shapeTables} from './layout';
import {isMark} from './arabic';
import {isAltKey,parseKey} from './alts';
import {ligatureList} from './ligs';
import * as ot from 'opentype.js';
import convert from 'fonteditor-core/lib/ttf/otf2ttfobject';
import Writer from 'fonteditor-core/lib/ttf/ttfwriter';
import cubic2quad from 'cubic2quad';
import svgpath from 'svgpath';
import paper from 'paper/dist/paper-core';
import {makeStyle} from './style';
import {gvar,fvar,STAT,varStore,addNames,masterPoints,INSTANCES} from './variable';
paper.setup(new paper.Size(1024,1024));
export const origin=64;
export function outline(parts){
  let shape;
  try{
    for(const {d,t,rule} of parts){
      const [a,b]=t;
      const data=svgpath(d).matrix([a[0],b[0],a[1],b[1],a[2],b[2]]).toString();
      let p=paper.PathItem.create(data);
      p.fillRule=rule==='EVENODD'?'evenodd':'nonzero';
      p=p.resolveCrossings().reorient(rule!=='EVENODD',true);
      shape=shape?shape.unite(p):p;
    }
    if(!shape||!shape.pathData||Math.abs(shape.area)<0.001)return '';
    return shape.reorient(true,true).pathData;
  }finally{paper.project.activeLayer.removeChildren();}
}
export function bounds(d){
  if(!d)return {left:origin,right:origin};
  const p=paper.PathItem.create(d);
  try{return {left:Math.round(p.bounds.left),right:Math.round(p.bounds.right)};}finally{p.remove();}
}
const safePS=s=>s.replace(/[^A-Za-z0-9-]/g,'').slice(0,63);
export const psName=(p,s)=>s.ps||((safePS(p.family)||'Typemask')+'-'+(safePS(s.name)||('Style'+(p.styles.indexOf(s)+1)))).slice(0,63);
export function spacing(g){
  const b=bounds(g.d);
  return {left:b.left-origin+g.shift,right:g.width-(b.right-origin+g.shift)};
}
function glyphPath(d,shift,asc,reverse){
  if(reverse){const item=paper.PathItem.create(d);item.reverse();d=item.pathData;item.remove();}
  const p=new ot.Path();
  svgpath(d).translate(shift-origin,-asc).scale(1,-1).abs().unshort().unarc().iterate(([cmd,...v],i,x,y)=>{
    switch(cmd){
      case 'M':p.moveTo(...v);break;case 'L':p.lineTo(...v);break;
      case 'H':p.lineTo(v[0],y);break;case 'V':p.lineTo(x,v[0]);break;
      case 'C':p.curveTo(...v);break;case 'Q':p.quadTo(...v);break;case 'Z':p.close();break;
      default:throw Error('Unsupported outline command '+cmd);
    }
  });
  return p;
}
function words(values){
  const data=new Uint8Array(values.length*2),v=new DataView(data.buffer);
  values.forEach((n,i)=>v.setUint16(i*2,n));return data;
}
function join(...parts){
  const data=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;
  for(const p of parts){data.set(p,at);at+=p.length;}return data;
}
const tag=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
// Big kerning tables (group pairs expand to many glyph pairs) split into several subtables by first glyph.
function pairPositions(rows,rtl){
  const out=[];let chunk=[],size=14,first=null;
  for(const r of rows){
    const add=(rtl?6:4)+(r.first!==first?6:0);
    if(chunk.length&&r.first!==first&&size+add>60000){out.push(pairPosition(chunk,rtl));chunk=[];size=14;}
    chunk.push(r);size+=add;first=r.first;
  }
  if(chunk.length)out.push(pairPosition(chunk,rtl));
  return out;
}
function pairPosition(rows,rtl){
  const groups=new Map();
  for(const {first,second,val} of rows){
    if(!groups.has(first))groups.set(first,[]);
    groups.get(first).push(...(rtl?[second,val,val]:[second,val]));
  }
  const sets=[...groups.values()].map(items=>words([items.length/(rtl?3:2),...items]));
  let offset=10+2*sets.length;
  const offsets=sets.map(set=>{const start=offset;offset+=set.length;return start;});
  if(offset+4+groups.size*2>65535)throw Error('Too many pairs in one kerning subtable.');
  return join(words([1,offset,rtl?5:4,0,sets.length,...offsets]),...sets,words([1,groups.size,...groups.keys()]));
}
function checksum(buffer){
  const view=new DataView(buffer.buffer,buffer.byteOffset);let sum=0;
  for(let i=0;i<buffer.length;i+=4){let n=0;for(let k=0;k<4;k++)n=n*256+(i+k<buffer.length?view.getUint8(i+k):0);sum=(sum+n)>>>0;}
  return sum;
}
// post format 2 keeps readable names (u61.ss01) for unencoded alternates in TrueType glyph panels.
function postNames(post,names){
  const strings=names.slice(1).map(n=>Uint8Array.from([n.length,...[...n].map(c=>c.charCodeAt(0))]));
  const head=post.slice(0,32);new DataView(head.buffer,head.byteOffset).setUint32(0,0x20000);
  return join(head,words([names.length,0,...names.slice(1).map((_,i)=>258+i)]),...strings);
}
// Master styles (anchors, widths) and per-glyph point deltas for the weight axis.
function variations(p,s,t,glyphs,indices,alts,{light=-14,bold=22,ratio=.6}){
  const masters=[light,bold].map(delta=>makeStyle(p,s,{delta,ratio,outlines:false,id:'m',name:'m',weight:400,italic:false}).style);
  const m={...s.metrics},keys=new Map();
  for(const [cp,gid] of indices)keys.set(gid,String(cp));for(const a of alts)keys.set(a.gid,a.key);
  const perGlyph=t.glyf.map((g,gid)=>{
    const key=keys.get(gid),src=key&&s.glyphs[key];
    if(!src||!src.d||!g.contours||!g.contours.length)return null;
    const cp=+key.split('.')[0],mark=isMark(cp),flat=g.contours.flat(),width=mark?0:src.width;
    return [light,bold].map((delta,i)=>{
      const pts=masterPoints(g.contours,{delta,ratio,metrics:m,mark}).flat(),w=mark?0:masters[i].glyphs[key].width;
      const dx=pts.map((q,j)=>Math.round(q.x)-flat[j].x).concat([0,w-width,0,0]),dy=pts.map((q,j)=>Math.round(q.y)-flat[j].y).concat([0,0,0,0]);
      return dx.some(Boolean)||dy.some(Boolean)?[dx,dy]:null;
    });
  });
  const base=256,names={},ids={axis:base};names[base]='Weight';
  INSTANCES.forEach(([n],i)=>{ids[n]=base+1+i;names[base+1+i]=n;});
  return {masters,store:varStore(),gvar:gvar(perGlyph),fvar:fvar(ids),STAT:STAT(ids),names};
}
function finish(buffer,pairs,s,version,indices,nameTables,alts,names,specials=[],vary=null){
  const v=new DataView(buffer),all=new Uint8Array(buffer),tables=new Map();
  for(let i=0;i<v.getUint16(4);i++){
    const at=12+i*16,off=v.getUint32(at+8);
    tables.set(String.fromCharCode(...all.slice(at,at+4)),all.slice(off,off+v.getUint32(at+12)));
  }
  for(const [tag,data] of nameTables)tables.set(tag,data);
  if(names)tables.set('post',postNames(tables.get('post'),names));
  const layout=shapeTables(indices,s,alts,[false,true].flatMap(rtl=>{const rows=pairs.filter(r=>r.rtl===rtl);return pairPositions(rows,rtl);}),specials,vary);
  if(vary)for(const k of ['gvar','fvar','STAT'])tables.set(k,vary[k]);
  for(const [name,bytes] of Object.entries(layout))if(bytes)tables.set(name,bytes);
  new DataView(tables.get('hhea').buffer).setInt16(8,s.metrics.gap);
  if(s.italic&&s.italicAngle){const h=new DataView(tables.get('hhea').buffer);h.setInt16(18,1000);h.setInt16(20,Math.round(1000*Math.tan(s.italicAngle*Math.PI/180)));}
  const os=new DataView(tables.get('OS/2').buffer);
  os.setInt16(72,s.metrics.gap);os.setUint16(6,s.widthClass||5);
  if([...indices.keys()].some(cp=>cp>=0x600&&cp<=0x6ff)&&os.byteLength>=86)os.setUint32(78,os.getUint32(78)|64);
  const head=new DataView(tables.get('head').buffer);
  head.setUint32(8,0);head.setUint16(44,(s.weight>=700?1:0)|(s.italic?2:0));
  head.setUint32(4,Math.round(Number(version)*65536));
  new DataView(tables.get('post').buffer).setInt32(4,Math.round((s.italic?-(s.italicAngle??12):0)*65536));
  const count=tables.size,exp=Math.floor(Math.log2(count)),search=16*Math.pow(2,exp);
  let offset=12+16*count,headOff;
  const out=new Uint8Array(offset+[...tables.values()].reduce((n,b)=>n+4*Math.ceil(b.length/4),0)),outView=new DataView(out.buffer);
  out.set(all.slice(0,4));out.set(words([count,search,exp,count*16-search]),4);
  [...tables.keys()].sort().forEach((name,i)=>{
    const data=tables.get(name),at=12+16*i;
    out.set(tag(name),at);outView.setUint32(at+4,checksum(data));outView.setUint32(at+8,offset);outView.setUint32(at+12,data.length);
    out.set(data,offset);if(name==='head')headOff=offset;offset+=4*Math.ceil(data.length/4);
  });
  outView.setUint32(headOff+8,(0xb1b0afba-checksum(out))>>>0);return out;
}
function quadraticGlyph(target,path){
  const contours=[];let points=[],x=0,y=0;
  let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
  function add(px,py,onCurve){
    px=Math.round(px);py=Math.round(py);
    points.push({x:px,y:py,onCurve});
    xmin=Math.min(xmin,px);xmax=Math.max(xmax,px);ymin=Math.min(ymin,py);ymax=Math.max(ymax,py);
  }
  for(const c of path.commands){
    if(c.type==='M'){points=[];contours.push(points);add(c.x,c.y,true);}
    if(c.type==='L')add(c.x,c.y,true);
    if(c.type==='Q'){add(c.x1,c.y1,false);add(c.x,c.y,true);}
    if(c.type==='C'){
      const q=cubic2quad(x,y,c.x1,c.y1,c.x2,c.y2,c.x,c.y,0.35);
      for(let i=2;i<q.length;i+=4){add(q[i],q[i+1],false);add(q[i+2],q[i+3],true);}
    }
    if(c.type==='Z'){
      const last=points[points.length-1],first=points[0];
      if(points.length>1&&last.onCurve&&last.x===first.x&&last.y===first.y)points.pop();
    }else{x=c.x;y=c.y;}
  }
  target.contours=contours;
  if(contours.length)Object.assign(target,{xMin:xmin,xMax:xmax,yMin:ymin,yMax:ymax,leftSideBearing:xmin});
}
// Alternates inherit their base glyph's kerning unless a pair already names them.
function altPairs(pairs,indices,alts){
  if(!alts.length)return pairs;
  const more=new Map();
  for(const a of alts){const base=indices.get(a.cp);if(!more.has(base))more.set(base,[]);more.get(base).push(a.gid);}
  const records=new Map(pairs.map(r=>[r.first+','+r.second,r]));
  for(const r of pairs)for(const first of [r.first,...(more.get(r.first)||[])])for(const second of [r.second,...(more.get(r.second)||[])]){
    const k=first+','+second;if(!records.has(k))records.set(k,{...r,first,second});
  }
  return [...records.values()].sort((a,b)=>a.first-b.first||a.second-b.second);
}
// opts.variable = {light, bold, ratio}: a TrueType variable font with a weight axis (300–700).
export function compile(p,s,format,opts={}){
  const variable=format==='ttf'&&opts.variable?opts.variable:null;
  setGroups(p.kernGroups);
  const m=s.metrics, glyphs=[new ot.Glyph({name:'.notdef',advanceWidth:544,path:glyphPath('M96 180H540V800H96Z M144 230V750H492V230Z',0,m.asc,format==='otf')})];
  const entries={32:{width:320,shift:0,d:''}};
  for(const [k,g] of Object.entries(s.glyphs))if(!isAltKey(k))entries[k]=g;
  const indices=new Map();
  for(const cp of Object.keys(entries).map(Number).sort((a,b)=>a-b)){
    const g=entries[cp];if(!g.d && !/^\s$/u.test(String.fromCodePoint(cp)))continue;
    const path=g.d?glyphPath(g.d,g.shift,m.asc,format==='otf'):new ot.Path();
    indices.set(cp,glyphs.length);
    glyphs.push(new ot.Glyph({name:cp===32?'space':'u'+cp.toString(16).toUpperCase(),unicode:cp,advanceWidth:isMark(cp)?0:g.width,path}));
  }
  // Unencoded alternates follow the encoded glyphs. An alternate exports only with its drawn base glyph.
  const alts=[];
  for(const k of Object.keys(s.glyphs).filter(isAltKey).sort()){
    const {cp,alt}=parseKey(k),g=s.glyphs[k];
    if(!g.d||!indices.has(cp))continue;
    alts.push({key:k,cp,alt,gid:glyphs.length});
    glyphs.push(new ot.Glyph({name:'u'+cp.toString(16).toUpperCase()+'.'+alt,advanceWidth:isMark(cp)?0:g.width,path:glyphPath(g.d,g.shift,m.asc,format==='otf')}));
  }
  if(!Object.values(s.glyphs).some(g=>g.d))throw Error('Load at least one drawn glyph before exporting.');
  for(const glyph of glyphs)glyph.leftSideBearing=Math.round(glyph.getBoundingBox().x1);
  const flags=(s.italic?1:0)|(s.weight>=700?32:0);
  const f=new ot.Font({familyName:p.family,styleName:s.name,postScriptName:psName(p,s),unitsPerEm:1024,ascender:m.asc,descender:m.asc-1024,glyphs,
    designer:p.designer,designerURL:p.website,license:p.license,copyright:p.copyright,version:'Version '+p.version,
    tables:{os2:{usWeightClass:s.weight,fsSelection:flags||64,sCapHeight:m.cap,sxHeight:m.xh,usWinAscent:Math.max(m.asc,...glyphs.map(g=>g.getBoundingBox().y2)),usWinDescent:Math.max(1024-m.asc,...glyphs.map(g=>-g.getBoundingBox().y1))}}});
  // Styles other than Regular, Bold, Italic and Bold Italic get their own legacy family ("RQ Sans Light")
  // so apps list them; the typographic family (name IDs 16/17) groups them all under the family.
  const ribbi=n=>['regular','bold','italic','bold italic'].includes(n.trim().toLowerCase());
  const legacy=(family,style)=>{
    if(ribbi(style))return {fontFamily:family,fontSubfamily:style};
    const base=style.replace(/\s*(italic|oblique|مائل)\s*/gi,' ').trim()||style;
    return {fontFamily:family+' '+base,fontSubfamily:s.italic?'Italic':'Regular'};
  };
  if(!ribbi(s.name)){
    Object.assign(f.names,Object.fromEntries(Object.entries(legacy(p.family,s.name)).map(([k,v])=>[k,{en:v}])));
    f.names.preferredFamily={en:p.family};f.names.preferredSubfamily={en:s.name};
  }
  if(p.familyAr||s.nameAr){
    const family=p.familyAr||p.family,style=s.nameAr||s.name,l=ribbi(s.name)?{fontFamily:family,fontSubfamily:style}:legacy(family,style);
    const all={...l,fullName:family+' '+style,...(ribbi(s.name)?{}:{preferredFamily:family,preferredSubfamily:style})};
    for(const [key,value] of Object.entries(all)){
      f.names[key]=f.names[key]||{};f.names[key].ar=value;f.names[key]['ar-IQ']=value;f.names[key]['ar-SA']=value;
    }
  }
  let buf=f.toArrayBuffer();
  // The TrueType converter rewrites names. Carry the original multilingual records across both exports.
  const nameTables=new Map(),v=new DataView(buf),bytes=new Uint8Array(buf);
  for(let i=0;i<v.getUint16(4);i++){const at=12+i*16,tag=String.fromCharCode(...bytes.slice(at,at+4));
    if(tag==='name'||tag==='ltag'){const off=v.getUint32(at+8);nameTables.set(tag,bytes.slice(off,off+v.getUint32(at+12)));}}

  let vary=null;
  if(format==='ttf'){const t=convert(buf,{});t.glyf.forEach((g,i)=>quadraticGlyph(g,glyphs[i].path));
    if(variable)vary=variations(p,s,t,glyphs,indices,alts,variable);
    buf=new Writer({}).write(t);}
  if(vary)nameTables.set('name',addNames(nameTables.get('name'),vary.names));
  return finish(buf,altPairs(fontPairs(s.kern,indices),indices,alts),s,p.version,indices,nameTables,alts,format==='ttf'&&(alts.length||ligatureList(p).length)?glyphs.map(g=>g.name):null,ligatureList(p),vary);
}

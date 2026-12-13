// Variable font export (TrueType): one weight axis built from the default style.
// Masters are made point by point from the final TrueType outlines (like FreeType's emboldening),
// so every weight shares the same points and interpolates cleanly. Light and Bold amounts are in units.
import {yMap} from './style';

const U16=(...v)=>{const b=new Uint8Array(2*v.length),d=new DataView(b.buffer);v.forEach((n,i)=>d.setUint16(i*2,n&0xffff));return b;};
const U32=(...v)=>{const b=new Uint8Array(4*v.length),d=new DataView(b.buffer);v.forEach((n,i)=>d.setUint32(i*4,n>>>0));return b;};
const cat=(...xs)=>{const a=new Uint8Array(xs.reduce((n,x)=>n+x.length,0));let p=0;for(const x of xs){a.set(x,p);p+=x.length;}return a;};
const fixed=n=>Math.round(n*65536);
const f2=n=>Math.round(n*16384);
const T=s=>Uint8Array.from(s,c=>c.charCodeAt(0));

export const WEIGHTS={min:300,def:400,max:700};
export const INSTANCES=[['Light',300],['Regular',400],['Medium',500],['SemiBold',600],['Bold',700]];

// Offset every point of a TrueType glyph along its miter normal: dx horizontally, dy vertically.
export function embolden(contours,dx,dy){
  let area=0;
  for(const c of contours)for(let i=0;i<c.length;i++){const a=c[i],b=c[(i+1)%c.length];area+=a.x*b.y-b.x*a.y;}
  const cw=area<0;// clockwise (TrueType outer contours) when the signed area is negative
  return contours.map(c=>{
    const n=c.length;
    const dir=(i,step)=>{for(let k=1;k<n;k++){const j=(i+step*k+n*k)%n,vx=(step>0?c[j].x-c[i].x:c[i].x-c[j].x),vy=(step>0?c[j].y-c[i].y:c[i].y-c[j].y),l=Math.hypot(vx,vy);if(l>1e-6)return [vx/l,vy/l];}return [0,0];};
    return c.map((pt,i)=>{
      const [ix,iy]=dir(i,-1),[ox,oy]=dir(i,1);
      const nIn=cw?[-iy,ix]:[iy,-ix],nOut=cw?[-oy,ox]:[oy,-ox];
      const cos=ix*ox+iy*oy;
      if(cos<-0.94)return {...pt};// hairpin: leave it
      let sx=(nIn[0]+nOut[0])/(1+cos),sy=(nIn[1]+nOut[1])/(1+cos);
      const len=Math.hypot(sx,sy);if(len>3){sx*=3/len;sy*=3/len;}
      return {...pt,x:pt.x+sx*dx,y:pt.y+sy*dy};
    });
  });
}

// One master's points (font units, y up) for a glyph of the default style.
export function masterPoints(contours,{delta,ratio,metrics,mark}){
  if(!delta)return contours;
  const dv=delta*ratio,map=yMap(metrics,dv),shift=mark?0:delta;
  return embolden(contours,delta,dv).map(c=>c.map(pt=>({...pt,x:pt.x+shift,y:map(pt.y)})));
}

function packPoints(){return Uint8Array.of(0);} // all points
function packDeltas(values){
  const out=[];let i=0;
  while(i<values.length){
    if(values[i]===0){let n=0;while(i+n<values.length&&values[i+n]===0&&n<64)n++;out.push(0x80|(n-1));i+=n;continue;}
    let n=0,words=false;
    while(i+n<values.length&&n<64&&values[i+n]!==0){if(values[i+n]<-128||values[i+n]>127)words=true;n++;}
    out.push((words?0x40:0)|(n-1));
    for(let k=0;k<n;k++){const v=values[i+k];if(words)out.push((v>>8)&255,v&255);else out.push(v&255);}
    i+=n;
  }
  return Uint8Array.from(out);
}
// glyphs: [{deltas:[[dx..],[dy..]] per master in order (light, bold)}] or null for no variation.
export function gvar(perGlyph){
  const datas=perGlyph.map(g=>{
    if(!g)return new Uint8Array(0);
    const tuples=[],bodies=[];
    g.forEach((d,ti)=>{if(!d)return;const body=cat(packDeltas(d[0]),packDeltas(d[1]));tuples.push(U16(body.length,ti));bodies.push(body);});
    if(!tuples.length)return new Uint8Array(0);
    const points=packPoints(),head=4+tuples.length*4;
    let data=cat(U16(0x8000|tuples.length,head),...tuples,points,...bodies);
    if(data.length%2)data=cat(data,Uint8Array.of(0));
    return data;
  });
  const shared=cat(U16(f2(-1)),U16(f2(1)));
  const offsets=[];let at=0;for(const d of datas){offsets.push(at);at+=d.length;}offsets.push(at);
  const headLen=20+4*offsets.length,sharedAt=headLen,dataAt=headLen+shared.length;
  return cat(U16(1,0,1,2),U32(sharedAt),U16(datas.length,1),U32(dataAt),U32(...offsets),shared,...datas);
}

export function fvar(nameIds){
  const axis=cat(T('wght'),U32(fixed(WEIGHTS.min),fixed(WEIGHTS.def),fixed(WEIGHTS.max)),U16(0,nameIds.axis));
  const inst=INSTANCES.map(([n,w])=>cat(U16(nameIds[n],0),U32(fixed(w))));
  return cat(U16(1,0,16,2,1,20,inst.length,8),axis,...inst);
}
export function avarNone(){return null;}

export function STAT(nameIds){
  const values=INSTANCES.map(([n,w])=>cat(U16(1,0,w===WEIGHTS.def?2:0,nameIds[n]),U32(fixed(w))));
  const axes=cat(T('wght'),U16(nameIds.axis,0));
  const offsets=U16(...values.map((_,i)=>values.length*2+i*12));
  return cat(U16(1,1,8,1),U32(20),U16(values.length),U32(28),U16(2),axes,offsets,...values);
}

// Item variation store with regions light (-1) and bold (+1); rows are [lightDelta, boldDelta].
export function varStore(){
  const rows=[],seen=new Map();
  return {
    index(dl,db){if(!dl&&!db)return null;const k=dl+','+db;if(!seen.has(k)){seen.set(k,rows.length);rows.push([dl,db]);}return seen.get(k);},
    get size(){return rows.length;},
    bytes(){
      const regions=cat(U16(1,2),U16(f2(-1),f2(-1),0),U16(0,f2(1),f2(1)));
      const data=cat(U16(rows.length,2,2,0,1),...rows.map(([a,b])=>U16(a,b)));
      return cat(U16(1),U32(12),U16(1),U32(12+regions.length),regions,data);
    }
  };
}

// Add Windows English name records (IDs 256+) to an existing name table.
export function addNames(name,extra){
  const v=new DataView(name.buffer,name.byteOffset,name.byteLength),count=v.getUint16(2),storage=v.getUint16(4);
  const recs=[];for(let i=0;i<count;i++){const at=6+i*12;recs.push({p:v.getUint16(at),e:v.getUint16(at+2),l:v.getUint16(at+4),id:v.getUint16(at+6),bytes:name.slice(storage+v.getUint16(at+10),storage+v.getUint16(at+10)+v.getUint16(at+8))});}
  for(const [id,text] of Object.entries(extra)){
    const b=new Uint8Array(text.length*2);for(let i=0;i<text.length;i++){b[i*2]=text.charCodeAt(i)>>8;b[i*2+1]=text.charCodeAt(i)&255;}
    recs.push({p:3,e:1,l:0x409,id:+id,bytes:b});
    const mac=Uint8Array.from(text,c=>c.charCodeAt(0)&127);recs.push({p:1,e:0,l:0,id:+id,bytes:mac});
  }
  recs.sort((a,b)=>a.p-b.p||a.e-b.e||a.l-b.l||a.id-b.id);
  let off=0;const heads=[],store=[];
  for(const r of recs){heads.push(U16(r.p,r.e,r.l,r.id,r.bytes.length,off));store.push(r.bytes);off+=r.bytes.length;}
  return cat(U16(0,recs.length,6+recs.length*12),...heads,...store);
}

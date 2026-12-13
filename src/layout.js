import {shapedSequence} from './ligs';
import {anchors,anchorNames,below,formOf,info,isLetter,isMark,lamPairs,ligatures} from './arabic';
const W=(...v)=>{const b=new Uint8Array(2*v.length),d=new DataView(b.buffer);v.forEach((n,i)=>d.setUint16(i*2,n));return b;};
const T=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const cat=(...xs)=>{const a=new Uint8Array(xs.reduce((n,x)=>n+x.length,0));let p=0;for(const x of xs){a.set(x,p);p+=x.length;}return a;};
// Offsets in OpenType layout tables are relative to their enclosing structure.
function linked(head,records){
  let off=head.length+records.reduce((n,[prefix])=>n+prefix.length+2,0);
  const fields=[],children=[];
  for(const [prefix,child] of records){
    if(child&&off>65535)throw Error('Layout table exceeds 64 KB. Reduce the pair list.');
    fields.push(prefix,W(child?off:0));if(child){off+=child.length;children.push(child);}
  }
  return cat(head,...fields,...children);
}
const list=(head,children)=>linked(head,children.map(x=>[W(),x]));
const cov=ids=>W(1,ids.length,...ids);
// A point may carry variation indices {x,y} into GDEF's item variation store (anchor format 3).
const anc=point=>{
  if(!point)return null;const v=point.v;
  if(!v||v.x==null&&v.y==null)return W(1,point[0],point[1]);
  const dev=i=>W(0,i,0x8000);let off=10;const xo=v.x!=null?off:0;if(v.x!=null)off+=6;const yo=v.y!=null?off:0;
  return cat(W(3,point[0],point[1],xo,yo),...(v.x!=null?[dev(v.x)]:[]),...(v.y!=null?[dev(v.y)]:[]));
};
const langs=indices=>W(0,65535,indices.length,...indices);
// Contextual shaping stays in the Arabic script; kerning and alternates apply to every script.
const arabicOnly=new Set(['init','medi','fina','rlig','curs','mark','mkmk']);
function layout(features,extType){
  const lookups=[],entries=[],raw=[];
  // Lookup order matters outside HarfBuzz: joining forms, then lam-alef, then word ligatures, then the rest.
  const rank=n=>({fina:0,init:0,medi:0,rlig:1,liga:2,dlig:2})[n]??3;
  for(const [name,items] of Object.entries(features).sort(([a],[b])=>rank(a)-rank(b)||(a<b?-1:1))){
    if(!items.length)continue;
    const indices=[];for(const [type,flags,sub] of items){indices.push(lookups.length);raw.push([type,flags,sub]);lookups.push(list(W(type,flags,1),[sub]));}
    entries.push([name,W(0,indices.length,...indices)]);
  }
  if(!entries.length)return null;
  const scripts=[];
  for(const script of ['DFLT','arab','latn']){
    const indices=entries.flatMap(([name],i)=>!arabicOnly.has(name)||script==='arab'?[i]:[]);
    if(indices.length)scripts.push([T(script),cat(W(4,0),langs(indices))]);
  }
  const scriptList=linked(W(scripts.length),scripts),featureList=linked(W(entries.length),entries.map(([n,b])=>[T(n),b]));
  if(lookups.reduce((n,l)=>n+l.length,0)<60000)return list(W(1,0),[scriptList,featureList,list(W(lookups.length),lookups)]);
  // Too big for 16-bit offsets: extension lookups point (32-bit) at subtables stored after the lookup list.
  const stubs=raw.map(([type,flags])=>cat(W(extType,flags,1,8),W(1,type,0,0)));
  const head=list(W(1,0),[scriptList,featureList,list(W(stubs.length),stubs)]);
  const listAt=10+scriptList.length+featureList.length,out=cat(head,...raw.map(r=>r[2])),v=new DataView(out.buffer);
  let at=head.length;
  raw.forEach(([,,sub],i)=>{const ext=listAt+2+2*stubs.length+16*i+8;v.setUint32(ext+4,at-ext);at+=sub.length;});
  return out;
}
function sub1(rows){
  const values=rows.map(r=>r[1]);return cat(W(2,6+2*rows.length,rows.length,...values),cov(rows.map(r=>r[0])));
}
// rows: [component1, component2, ..., ligature]. Longer ligatures are tried first within a set.
function ligSub(rows){
  const groups=new Map();
  for(const row of rows){
    const first=row[0],rest=row.slice(1,-1),target=row[row.length-1];
    if(!groups.has(first))groups.set(first,[]);groups.get(first).push({n:rest.length,b:W(target,rest.length+1,...rest)});
  }
  for(const [k,v] of groups)groups.set(k,v.sort((a,b)=>b.n-a.n).map(x=>x.b));
  const keys=[...groups.keys()].sort((a,b)=>a-b),sets=keys.map(k=>list(W(groups.get(k).length),groups.get(k)));
  const off=6+2*keys.length+sets.reduce((n,b)=>n+b.length,0);
  return cat(list(W(1,off,keys.length),sets),cov(keys));
}
function altSub(groups){
  const keys=[...groups.keys()].sort((a,b)=>a-b),sets=keys.map(k=>W(groups.get(k).length,...groups.get(k)));
  const off=6+2*keys.length+sets.reduce((n,b)=>n+b.length,0);
  return cat(list(W(1,off,keys.length),sets),cov(keys));
}
function markSub(markRows,baseRows,type){
  const ma=linked(W(markRows.length),markRows.map(r=>[W(0),anc(r.point)]));
  const ba=type===5?list(W(baseRows.length),baseRows.map(r=>list(W(2),r.points.map(anc)))):list(W(baseRows.length),baseRows.map(r=>anc(r.points[0])));
  const mc=cov(markRows.map(r=>r.gid)),bc=cov(baseRows.map(r=>r.gid));
  return cat(W(1,12,12+mc.length,1,12+mc.length+bc.length,12+mc.length+bc.length+ma.length),mc,bc,ma,ba);
}
function cursive(rows){
  const coverage=cov(rows.map(r=>r.gid)),data=list(W(1,0,rows.length),rows.flatMap(r=>[anc(r.entry),anc(r.exit)]));
  new DataView(data.buffer).setUint16(2,data.length);return cat(data,coverage);
}
export function shapeTables(index,s,alts,pair,words=[],vary=null){
  const gsub={init:[],medi:[],fina:[],rlig:[]},gpos={kern:pair.map(sub=>[2,8,sub]),mark:[],mkmk:[],curs:[]};
  // With vary ({masters:[light,bold],store}) every anchor gets deltas toward each master style.
  const varied=(cp,key,a)=>{
    if(!vary)return a;const ms=vary.masters.map(t=>anchors(cp,t.glyphs[key]||{width:320},t.metrics)),out={};
    for(const [n,pt] of Object.entries(a)){const q=[...pt],d=i=>ms.map(x=>Math.round(x[n][i]-pt[i]));q.v={x:vary.store.index(...d(0)),y:vary.store.index(...d(1))};out[n]=q;}
    return out;
  };
  const encoded=[...index].map(([cp,gid])=>({cp,gid,a:varied(cp,String(cp),anchors(cp,s.glyphs[cp]||{width:320},s.metrics))}));
  // Alternates take their base's anchors, joins and mark classes. Their gids follow the encoded glyphs.
  const all=encoded.concat(alts.map(x=>({cp:x.cp,gid:x.gid,a:varied(x.cp,x.key,anchors(x.cp,s.glyphs[x.key],s.metrics))})));
  for(const [feature,form] of [['init','initial'],['medi','medial'],['fina','final']]){
    const rows=encoded.filter(r=>index.has(formOf(r.cp,form))).map(r=>[r.gid,index.get(formOf(r.cp,form))]);
    if(rows.length)gsub[feature].push([1,0,sub1(rows)]);
  }
  const ligs=[];
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){
    const ids=[formOf(0x644,j?'medial':'initial'),formOf(lamPairs[i],'final'),ligatures[i*2+j]].map(k=>index.get(k));
    if(ids.every(id=>id!==undefined))ligs.push(ids);
  }
  if(ligs.length)gsub.rlig.push([4,8,ligSub(ligs)]);
  // Special words: the drawn ligature replaces the shaped letters, ignoring marks between them.
  for(const tag of ['liga','dlig']){
    const rows=words.filter(w=>w.tag===tag&&index.has(w.cp)).map(w=>shapedSequence(w.cps).map(cp=>index.get(cp)).concat(index.get(w.cp))).filter(r=>r.every(id=>id!==undefined));
    if(rows.length)gsub[tag]=[[4,8,ligSub(rows)]];
  }
  const byTag=new Map(),choices=new Map();
  for(const x of alts){
    const base=index.get(x.cp);
    if(!byTag.has(x.alt))byTag.set(x.alt,[]);byTag.get(x.alt).push([base,x.gid]);
    if(!choices.has(base))choices.set(base,[]);choices.get(base).push(x.gid);
  }
  for(const [tag,rows] of byTag)gsub[tag]=[[1,0,sub1(rows.sort((a,b)=>a[0]-b[0]))]];
  if(choices.size)gsub.aalt=[[3,0,altSub(choices)]];
  const wordCps=new Set(words.map(w=>w.cp));
  const bases=all.filter(r=>(isLetter(r.cp)||wordCps.has(r.cp))&&!ligatures.includes(r.cp)),lig=all.filter(r=>ligatures.includes(r.cp));
  const curs=all.filter(r=>anchorNames(r.cp).some(k=>k==='entry'||k==='exit')).map(r=>{
    const names=anchorNames(r.cp);return {gid:r.gid,entry:names.includes('entry')&&r.a.entry,exit:names.includes('exit')&&r.a.exit};});
  if(curs.length)gpos.curs.push([3,9,cursive(curs)]);
  for(const lower of [false,true]){
    const key=lower?'bottom':'top',marks=all.filter(r=>isMark(r.cp)&&below(r.cp)===lower);
    if(!marks.length)continue;
    const mr=marks.map(r=>({gid:r.gid,point:r.a.attach}));
    for(const [type,rows,feature] of [[4,bases,'mark'],[5,lig,'mark'],[6,marks,'mkmk']]){
      if(rows.length)gpos[feature].push([type,0,markSub(mr,rows.map(r=>({gid:r.gid,points:type===5?[r.a[key],r.a[key+'2']]:[r.a[key]]})),type)]);
    }
  }
  const classes=all.map(r=>ligatures.includes(r.cp)?2:isMark(r.cp)?3:1);
  const classDef=W(1,1,classes.length,...classes);
  const gpos2=layout(gpos,9);
  if(vary&&vary.store.size){
    const store=vary.store.bytes(),head=cat(W(1,3,18,0,0,0,0),W(0,18+classDef.length));
    return {GSUB:layout(gsub,7),GPOS:gpos2,GDEF:cat(head,classDef,store)};
  }
  return {GSUB:layout(gsub,7),GPOS:gpos2,GDEF:cat(W(1,0,12,0,0,0),classDef)};
}

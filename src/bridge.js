import {readEdit,pairLabel,parseGroups,setGroups} from './kerning';
import {spacing} from './font';
import {glyphKey,parseKey,cpOf} from './alts';
import {ligatureByCp,parseLigatures} from './ligs';
import svgpath from 'svgpath';
import {isMark,anchorNames,metrics2} from './arabic';

// File bridge: the plugin mirrors a readable snapshot into the Figma file's shared plugin data
// (namespace "typemask"). Claude, through the Figma connector, reads it and writes a
// "suggestions" record. Nothing changes in the project until the designer presses Apply.
export const README=`TypeMask file bridge (namespace "typemask" on figma.root shared plugin data).
Read: "snapshot.parts" = N, then join "snapshot.0".."snapshot.N-1" and JSON.parse.
Snapshot: {schema:"typemask-bridge",version:1,project,family,activeStyle,styles:[{id,name,metrics,glyphs:{key:{char,label,width,left,right,anchors?}},kern:{pair:value}}]}.
Glyph keys: decimal code point ("65"), or code point + "." + feature tag for alternates ("97.ss01"). Units: 1024 per em.
Kern pairs are two characters in typing order. Add tatweel for Arabic joining forms: "ـمـد" = medial meem + final dal, "بـب" = initial beh + final beh. No tatweel = all forms.
Write: set "suggestions" to JSON {schema:"typemask-suggestions",id,project,style?,note?,kern?:{pair:value},spacing?:{glyph:{left?,right?,width?,anchors?}},metrics?:{gap?,join?,top?,bottom?},kernGroups?:"name: letters\\n...",glyphs?:{char or U+XXXX:{d,width,shift?,anchors?,replace?}},words?:{word:{d,width,tag?}}}. words adds or redraws a special word (ligature); d is SVG path data in print-frame units (origin x 64, baseline y = ascender, y down).
Glyph in spacing = one character or a glyph key. Kern value 0 removes a pair. The designer reviews and applies it in the plugin, which then writes "suggestions.result".`;

export function snapshot(p,s){
  const words=ligatureByCp(p);
  return JSON.stringify({schema:'typemask-bridge',version:1,project:p.id,family:p.family,updated:new Date().toISOString(),activeStyle:s.id,
    styles:p.styles.map(t=>({id:t.id,name:t.name,metrics:t.metrics,
      glyphs:Object.fromEntries(Object.entries(t.glyphs).filter(([,g])=>g.d).map(([k,g])=>{
        const sp=spacing(g),{cp,alt}=parseKey(k);
        return [k,{char:String.fromCodePoint(cp),...(alt?{feature:alt}:{}),...(words.has(cp)?{word:words.get(cp).text}:{}),width:g.width,left:sp.left,right:sp.right,...(g.anchors?{anchors:g.anchors}:{})}];
      })),
      kern:Object.fromEntries(Object.entries(t.kern).map(([k,v])=>[pairLabel(k),v]))}))});
}

const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
function keyFor(name,style){
  name=String(name);
  if(parseKey(name))return name;
  const chars=[...name];
  if(chars.length===1)return glyphKey(chars[0].codePointAt(0));
  const u=/^U\+([0-9A-F]{4,6})(?:\.([a-z0-9]{4}))?$/i.exec(name);if(u&&parseKey(parseInt(u[1],16)+(u[2]?'.'+u[2]:'')))return parseInt(u[1],16)+(u[2]?'.'+u[2]:'');
  throw Error('Unknown glyph '+name);
}
// Turns a suggestion record into a list of checked changes, without touching the project.
export function review(raw,p,active){
  const x=JSON.parse(raw);
  if(x?.schema!=='typemask-suggestions')throw Error('Not a TypeMask suggestion.');
  if(x.project&&x.project!==p.id)throw Error('These suggestions are for another TypeMask project.');
  const style=x.style?p.styles.find(t=>t.id===x.style||t.name===x.style):active;
  if(!style)throw Error('Suggested style not found: '+x.style);
  const changes=[],errors=[];
  // Kerning groups come first so @group pairs below can be read.
  if(x.kernGroups!==undefined){
    const {groups,errors:bad}=parseGroups(x.kernGroups);
    if(typeof x.kernGroups!=='string'||bad.length)errors.push('kernGroups · '+(bad[0]||'not text'));
    else{changes.push({kind:'groups',text:'Kerning groups · '+[...groups.keys()].join(' '),value:x.kernGroups});setGroups(x.kernGroups);}
  }
  try{
  for(const [pair,value] of Object.entries(x.kern||{})){
    try{const e=readEdit(pair,String(value));if(e)changes.push({kind:'kern',key:e.key,value:e.value,text:pairLabel(e.key)+' → '+e.value+' ('+(style.kern[e.key]??0)+')'});}
    catch(err){errors.push(pair+' · '+err.message);}
  }
  }finally{setGroups(p.kernGroups);}
  // New or redrawn glyphs: {"ڵ":{d,width,shift?,anchors?},"U+F601":{...}}. Drawn glyphs are kept unless replace is true.
  for(const [name,v] of Object.entries(x.glyphs||{})){
    try{
      const k=keyFor(name,style),cp=cpOf(k),old=style.glyphs[k];
      if(old?.d&&!v.replace)throw Error('already drawn (send replace:true to redraw)');
      if(typeof v.d!=='string'||!v.d||v.d.length>200000||!/^[MLCQHVZSTAmlcqhvzsta0-9Ee.,+\s-]*$/.test(v.d)||svgpath(v.d).err)throw Error('invalid outline');
      const width=isMark(cp)?0:v.width,shift=v.shift??0;
      if(!int(width,0,8192)||!int(shift,-8192,8192))throw Error('invalid width');
      const allowed=anchorNames(cp);
      for(const [a,pt] of Object.entries(v.anchors||{}))if(!allowed.includes(a)||!Array.isArray(pt)||pt.length!==2||!pt.every(n=>int(n,-8192,8192)))throw Error('invalid anchor '+a);
      changes.push({kind:'glyph',key:k,value:{width,shift,d:v.d,...(v.anchors?{anchors:v.anchors}:{})},text:name+' · '+(old?.d?'redrawn':'new glyph')+' · width '+width});
    }catch(err){errors.push(name+' · '+err.message);}
  }
  for(const [name,v] of Object.entries(x.spacing||{})){
    try{
      const k=keyFor(name,style),g=style.glyphs[k];if(!g?.d)throw Error('not drawn');
      for(const f of ['left','right','width'])if(v[f]!==undefined&&!int(v[f],-8192,8192))throw Error('invalid '+f);
      if(isMark(cpOf(k))&&(v.width!==undefined||v.left!==undefined||v.right!==undefined))throw Error('marks have zero width');
      const allowed=anchorNames(cpOf(k));
      for(const [a,pt] of Object.entries(v.anchors||{}))if(!allowed.includes(a)||!Array.isArray(pt)||pt.length!==2||!pt.every(n=>int(n,-8192,8192)))throw Error('invalid anchor '+a);
      const sp=spacing(g);
      changes.push({kind:'spacing',key:k,value:v,text:name+' · '+['left','width','right'].filter(f=>v[f]!==undefined).map(f=>f+' '+(f==='width'?g.width:sp[f])+' → '+v[f]).concat(Object.keys(v.anchors||{}).map(a=>a+' anchor')).join(', ')});
    }catch(err){errors.push(name+' · '+err.message);}
  }
  // Special words with their drawing: {"الله":{d,width,tag?}}. d uses print-frame coordinates (origin x 64, baseline y = ascender).
  let lines=String(p.ligatures||'');
  for(const [word,v] of Object.entries(x.words||{})){
    try{
      const tag=v?.tag==='dlig'?'dlig':'liga',{list,map,errors:bad}=parseLigatures(lines+'\n'+word+' '+tag,p.ligatureMap);
      if(bad.length)throw Error('not a valid special word');
      const w=list.find(l=>l.text===word);
      if(typeof v.d!=='string'||!v.d||v.d.length>200000||!/^[MLCQHVZSTAmlcqhvzsta0-9Ee.,+\s-]*$/.test(v.d)||svgpath(v.d).err)throw Error('invalid outline');
      if(!int(v.width,1,8192))throw Error('invalid width');
      lines=lines.split(/\r?\n/).some(l=>l.trim().split(/\s+/)[0]===word)?lines:(lines.trim()?lines.trim()+'\n':'')+word+(tag==='dlig'?' dlig':'');
      changes.push({kind:'word',word,tag,cp:w.cp,map:map[word],lines,d:v.d,width:v.width,text:word+' · '+(style.glyphs[w.cp]?.d?'redrawn':'new special word')+' · width '+v.width});
    }catch(err){errors.push(word+' · '+err.message);}
  }
  for(const [k,v] of Object.entries(x.metrics||{})){
    if(!(k in metrics2)||!int(v,k==='gap'?0:-4096,4096)){errors.push(k+' · invalid metric');continue;}
    changes.push({kind:'metric',key:k,value:v,text:k+' '+style.metrics[k]+' → '+v});
  }
  return {id:String(x.id||''),note:String(x.note||'').slice(0,500),style,changes,errors};
}
// Applies reviewed changes in order: width first, then bearings, as the Glyphs editor does.
export function applyChanges(style,changes,p){
  for(const c of changes){
    if(c.kind==='groups'&&p){p.kernGroups=c.value;setGroups(c.value);}
    if(c.kind==='glyph')style.glyphs[c.key]={...c.value};
    if(c.kind==='word'){
      if(p){p.ligatures=c.lines;if(c.map)p.ligatureMap={...p.ligatureMap,[c.word]:c.map};}
      style.glyphs[c.cp]={...(style.glyphs[c.cp]||{}),width:c.width,shift:0,d:c.d};
    }
    if(c.kind==='kern'){if(c.value===0)delete style.kern[c.key];else style.kern[c.key]=c.value;}
    if(c.kind==='metric')style.metrics[c.key]=c.value;
    if(c.kind==='spacing'){
      const g=style.glyphs[c.key],v=c.value;
      if(v.width!==undefined)g.width=v.width;
      if(v.left!==undefined){const sp=spacing(g);g.width+=v.left-sp.left;g.shift+=v.left-sp.left;}
      if(v.right!==undefined){const sp=spacing(g);g.width+=v.right-sp.right;}
      if(v.anchors)g.anchors={...g.anchors,...v.anchors};
      if(!int(g.width,0,8192)||!int(g.shift,-8192,8192))throw Error('Spacing exceeds the supported range.');
    }
  }
}

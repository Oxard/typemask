import {selectedRows,readRows,printKern} from './kerning-sheet';
import {lessons} from './instructions';
import {info,isLetter,isMark,anchorNames,anchors} from './arabic';
const key = 'tmGlyph';
const role = 'tmRole';
const post = m => figma.ui.postMessage(m);
figma.showUI(__html__, {width:470,height:650,themeColors:true});
let documentKey=figma.root.getPluginData('tmDocument');
if(!documentKey) {
  documentKey=Date.now().toString(36)+Math.random().toString(36).slice(2);
  figma.root.setPluginData('tmDocument',documentKey);
}
const storeKey='typemask:'+documentKey;
function prints(){
  const found=new Map();
  function visit(n){
    if(n.getPluginData(key)){found.set(n.id,n);return;}
    if('children' in n) n.children.forEach(visit);
  }
  figma.currentPage.selection.forEach(n=>{
    let p=n;
    while(p && p.type!=='PAGE' && !p.getPluginData(key)) p=p.parent;
    visit(p && p.type!=='PAGE'?p:n);
  });
  return [...found.values()];
}
function selection(){
  post({type:'selection',names:figma.currentPage.selection.map(n=>n.name),count:prints().length,kernCount:selectedRows(figma.currentPage.selection).length});
}
figma.on('selectionchange',selection);
function frame(parent,name,w,h,x=0,y=0){
  const n=figma.createFrame();parent.appendChild(n);n.name=name;n.resize(w,h);if(!parent.layoutMode||parent.layoutMode==='NONE'){n.x=x;n.y=y;}n.fills=[];n.clipsContent=false;return n;
}
const paint=(r,g,b)=>[{type:'SOLID',color:{r,g,b}}];
function guide(parent,name,x,y,w,h,strong){
  const n=figma.createRectangle();parent.appendChild(n);n.name=name;n.resize(w,h);n.x=x;n.y=y;
  n.fills=strong?paint(.15,.37,.78):paint(.72,.77,.84);
}
let arabicFont={family:'Inter',style:'Regular'};
function label(parent,value,x,y,size,arabic=false){
  const t=figma.createText();parent.appendChild(t);t.fontName=arabic?arabicFont:{family:'Inter',style:'Regular'};
  t.characters=value;t.fontSize=size;if(!parent.layoutMode||parent.layoutMode==='NONE'){t.x=x;t.y=y;}t.fills=paint(.23,.33,.49);return t;
}
async function loadDrawingFonts(){
  await figma.loadFontAsync({family:'Inter',style:'Regular'});
  const fonts=await figma.listAvailableFontsAsync();
  const match=['Noto Sans Arabic','Noto Naskh Arabic','IBM Plex Sans Arabic','Arial','Tahoma'].map(f=>fonts.find(n=>n.fontName.family===f&&n.fontName.style==='Regular')).find(Boolean);
  if(match){arabicFont=match.fontName;await figma.loadFontAsync(arabicFont);}
}
async function print(m){
  await loadDrawingFonts();
  const cols=Math.min(8,Math.ceil(Math.sqrt(m.entries.length)));
  const sheet=frame(figma.currentPage,m.family+' / '+m.styleName,Math.max(2100,cols*1120),760+Math.ceil(m.entries.length/cols)*1160);
  const previous=figma.currentPage.children.filter(n=>n!==sheet&&n.getPluginData(role)==='sheet').pop();
  sheet.setPluginData(role,'sheet');
  sheet.x=Math.round(figma.viewport.center.x-sheet.width/2);sheet.y=Math.round(figma.viewport.center.y-sheet.height/2);
  if(previous){sheet.x=previous.x+previous.width+180;sheet.y=previous.y;}
  try{
    const manual=frame(sheet,'Instructions · دليل رسم الخط',2080,662);
    manual.fills=paint(.96,.97,.95);label(manual,'Typemask  /  Drawing guide',36,20,34);
    const arTitle=label(manual,'دليل رسم الخط',1100,20,34,true);
    function paragraph(value,x,y,size,rtl){
      const t=label(manual,value,x,y,size,rtl);t.resize(972,size*2);t.textAutoResize='HEIGHT';t.textAlignHorizontal=rtl?'RIGHT':'LEFT';
      return t;
    }
    arTitle.x=2000-arTitle.width;
    let rowY=90;
    for(const [en,ar,body,translation] of lessons){
      paragraph(en,36,rowY,24,false);paragraph(ar,1060,rowY,24,true);
      const a=paragraph(body,36,rowY+40,21,false),b=paragraph(translation,1060,rowY+40,21,true);
      rowY+=Math.max(a.height,b.height)+62;
    }
    manual.resize(2080,rowY+12);const gridY=rowY+106;
    // Letters fill the grid; special words follow in wider frames, one row after another.
    const wide=e=>e.word?Math.max(1024,Math.ceil((e.width+192)/64)*64):1024;
    const spots=[];let n=0;for(const e of m.entries)if(!e.word){spots.push([(n%cols)*1120,gridY+Math.floor(n/cols)*1160]);n++;}else spots.push(null);
    let wx=0,wy=gridY+Math.ceil(n/cols)*1160;
    m.entries.forEach((e,i)=>{if(!e.word)return;const w=wide(e);if(wx&&wx+w>cols*1120){wx=0;wy+=1160;}spots[i]=[wx,wy];wx+=w+96;});
    sheet.resize(sheet.width,m.entries.some(e=>e.word)?wy+1160:gridY+Math.ceil(n/cols)*1160);
    for(let i=0;i<m.entries.length;i++){
      if(i&&i%16===0)await new Promise(resolve=>setTimeout(resolve,0));
      const {cp,alt,word,width,shift,d,anchors:custom}=m.entries[i];
      const ch=String.fromCodePoint(cp), name=word?word+' · special word / كلمة خاصة  U+'+cp.toString(16).toUpperCase():(isLetter(cp)?ch+' · '+info(cp).form+' / '+({isolated:'منفصل',final:'نهائي',initial:'أولي',medial:'وسطي'})[info(cp).form]:isMark(cp)?'◌'+ch+' · Mark / حركة':ch.trim()||'Space')+(alt?' · '+alt:'')+'  U+'+cp.toString(16).toUpperCase().padStart(4,'0');
      const W=wide(m.entries[i]),f=frame(sheet,name,W,1024,spots[i][0],spots[i][1]);
      f.fills=paint(1,1,1);f.setPluginData(key,JSON.stringify(alt?{project:m.project,style:m.style,cp,alt}:{project:m.project,style:m.style,cp}));
      const guides=frame(f,'Guides',W,1024);guides.setPluginData(role,'guides');
      const base=m.metrics.asc;
      for(const [title,y,heavy] of [['Ascender',0,false],['Cap height',base-m.metrics.cap,/[A-Z0-9]/.test(ch)],['x-height',base-m.metrics.xh,/[a-z]/.test(ch)],['Baseline',base,true],['Descender',1023,false]]){
        guide(guides,title,0,y,W,heavy?2:1,heavy);label(guides,title,8,Math.max(0,y-23),15);
      }
      guide(guides,'Origin',64-shift,0,1,1024,true);guide(guides,'Advance width',64-shift+width,0,1,1024,true);
      if(isLetter(cp)||isMark(cp)){
        const points=anchors(cp,{width,anchors:custom},m.metrics);
        for(const k of anchorNames(cp)){
          const [ax,ay]=points[k],x=64-shift+ax,y=base-ay;
          guide(guides,k,x-6,y-2,12,4,true);guide(guides,k,x-2,y-6,4,12,true);label(guides,k,x+8,y+3,14);
        }
      }
      label(guides,name,64,-46,27,isLetter(cp)||isMark(cp));guides.locked=true;
      const art=frame(f,'Artwork',W,1024);art.setPluginData(role,'art');
      if(d){
        const v=figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="1024" viewBox="0 0 '+W+' 1024"><path d="'+d+'"/></svg>');
        art.appendChild(v);v.x=0;v.y=0;v.name='Glyph outline';v.clipsContent=false;
      }
    }
  }catch(e){sheet.remove();throw e;}
  figma.currentPage.selection=[sheet];figma.viewport.scrollAndZoomIntoView([sheet]);figma.commitUndo();
  post({type:'notice',text:'Printed '+m.entries.length+' glyph frames.'});
}
function matrix(a,b){
  return a.map(row=>[row[0]*b[0][0]+row[1]*b[1][0],row[0]*b[0][1]+row[1]*b[1][1],row[0]*b[0][2]+row[1]*b[1][2]+row[2]]);
}
function extract(f){
  if(f.height!==1024||f.width<1024||f.width%64)throw Error('Restore the 1024 × 1024 frame size.');
  const art=f.children.find(n=>n.getPluginData(role)==='art');
  if(!art)throw Error('Artwork layer is missing.');
  const parts=[];
  function visit(n,parent){
    if(!n.visible||n.opacity===0)return;
    const t=matrix(parent,n.relativeTransform);
    const fail=reason=>{throw Error(n.name+' — '+reason);};
    if(n.isMask)fail('resolve this mask to a vector.');
    if(n.type==='GROUP'||n.type==='FRAME'){
      if(n.type==='FRAME' && ((n.fills||[]).length||(n.strokes||[]).length))fail('convert the painted frame to a vector.');
      if(n.type==='FRAME' && n.clipsContent && n.children.length)fail('disable clipping or flatten the artwork.');
      n.children.forEach(c=>visit(c,t));return;
    }
    if(!('fillGeometry' in n)||n.type==='TEXT')fail('convert to vector outlines.');
    const fill=(n.fills||[]), stroke=(n.strokes||[]);
    if(!Array.isArray(fill)||!Array.isArray(stroke))fail('flatten mixed paints.');
    if([...fill,...stroke].some(p=>p.visible!==false && p.type!=='SOLID'))fail('use solid vector artwork.');
    function collect(paths){for(const path of paths)if(path.data)parts.push({d:path.data,rule:path.windingRule,t});}
    if(fill.some(p=>p.visible!==false && p.opacity!==0))collect(n.fillGeometry);
    if(stroke.some(p=>p.visible!==false && p.opacity!==0))collect(n.strokeGeometry);
  }
  visit(art,[[1,0,0],[0,1,0]]);
  return parts;
}
let saveQueue=Promise.resolve();
// File bridge for Claude (see bridge.js): snapshot out, suggestions in, through shared plugin data.
const NS='typemask';let lastSuggestion='',uiReady=false;
function writeSnapshot(json,readme){
  const size=90000,parts=Math.ceil(json.length/size),old=+figma.root.getSharedPluginData(NS,'snapshot.parts')||0;
  for(let i=0;i<parts;i++)figma.root.setSharedPluginData(NS,'snapshot.'+i,json.slice(i*size,(i+1)*size));
  for(let i=parts;i<old;i++)figma.root.setSharedPluginData(NS,'snapshot.'+i,'');
  figma.root.setSharedPluginData(NS,'snapshot.parts',String(parts));figma.root.setSharedPluginData(NS,'readme',readme);
}
function checkSuggestions(){
  if(!uiReady)return;
  const raw=figma.root.getSharedPluginData(NS,'suggestions');
  if(raw&&raw!==lastSuggestion){lastSuggestion=raw;post({type:'suggestions',raw});}
}
setInterval(checkSuggestions,2500);
figma.ui.onmessage=async m=>{
  try{
    if(m.type==='resize')figma.ui.resize(Math.min(1024,Math.max(320,Math.round(m.w))),Math.min(1024,Math.max(440,Math.round(m.h))));
    if(m.type==='selection')selection();
    if(m.type==='ready'){post({type:'init',project:await figma.clientStorage.getAsync(storeKey)});selection();uiReady=true;setTimeout(checkSuggestions,300);}
    if(m.type==='bridge')writeSnapshot(m.json,m.readme);
    if(m.type==='suggestionsDone'){
      figma.root.setSharedPluginData(NS,'suggestions','');lastSuggestion='';
      figma.root.setSharedPluginData(NS,'suggestions.result',JSON.stringify({...m.result,at:new Date().toISOString()}));
    }
    if(m.type==='save'){
      saveQueue=saveQueue.catch(()=>{}).then(async()=>{
        const previous=await figma.clientStorage.getAsync(storeKey);
        if(previous)await figma.clientStorage.setAsync(storeKey+':previous',previous);
        await figma.clientStorage.setAsync(storeKey,m.project);
      });
      await saveQueue;
    }
    if(m.type==='restore'){
      await saveQueue;
      const project=await figma.clientStorage.getAsync(storeKey+':previous');
      if(!project)throw Error('No previous autosave is available.');
      post({type:'restored',project});
    }
    if(m.type==='printKern'){
      await printKern(m,{frame,label,paint,fonts:loadDrawingFonts});post({type:'kernPrinted',count:m.rows.length});selection();
    }
    if(m.type==='loadKern')post({type:'kernRead',project:m.project,style:m.style,rows:readRows(figma.currentPage.selection,m.project,m.style)});
    if(m.type==='print')await print(m);
    if(m.type==='load'){
      const rows=prints().map(f=>{
        const tag=JSON.parse(f.getPluginData(key));
        const row={tag,id:f.id,name:f.name};
        if(tag.project!==m.project || tag.style!==m.style)return Object.assign(row,{error:'Different project or style.'});
        try{return Object.assign(row,{parts:extract(f)});}catch(e){return Object.assign(row,{error:e.message});}
      });
      post({type:'loaded',rows});
    }
  }catch(e){post({type:'error',text:e.message});}
};

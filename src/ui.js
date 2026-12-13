import {makeStyleAsync} from './style';
import {installKerning} from './kerning-ui';
import {VERSION,checkUpdate} from './update';
import {buildAccents,ACCENT_CHARS} from './accents';
import {makeTabular,makeOldstyle,fillPersian,label as numLabel} from './numbers';
import {parseGroups,setGroups,isKey,suggestGroups} from './kerning';
import {letters,marks,ligatures,expand,info,isLetter,isMark,anchorNames,anchors,metrics2,missingForms,shown} from './arabic';
import {tr,locale} from './locale';
import {outline,bounds,spacing,compile,psName} from './font';
import {zipSync} from 'fflate';
import {snapshot,review,applyChanges,README} from './bridge';
import {glyphKey,parseKey,cpOf,altOf,isAltKey,altTagsIn,parseAlternates} from './alts';
import {parseLigatures,ligatureByCp,shapedSequence} from './ligs';
import svgpath from 'svgpath';
const $=id=>document.getElementById(id);
const send=(type,data={})=>parent.postMessage({pluginMessage:{type,...data}},'*');
const id=()=>Math.random().toString(36).slice(2)+Date.now().toString(36);
const freshStyle=name=>({id:id(),name,ps:'',weight:/bold/i.test(name)?700:400,italic:/italic/i.test(name),widthClass:5,metrics:{asc:800,cap:700,xh:500,...metrics2},glyphs:{},kern:{}});
const fresh=()=>({schema:'Typemask',formatVersion:4,id:id(),family:'Untitled Sans',version:'1.000',designer:'',website:'',license:'',copyright:'',language:navigator.language.startsWith('ar')?'ar':'en',revision:0,styles:[freshStyle('Regular')]});
let p=fresh(),s=p.styles[0],active='Print',selected=null,ready=false,busy=false,proofFont=null,proofToken=0,proofFeatures=new Set();
const wordOf=cp=>ligatureByCp(p).get(cp);
// A special word starts as wide as its drawn letters, so its frame proofs at the right size.
const wordWidth=w=>{const parts=shapedSequence(w.cps).map(c=>s.glyphs[c]);return parts.every(g=>g?.d)?parts.reduce((n,g)=>n+g.width,0):1024;};
const defaults=k=>{const cp=cpOf(k),w=wordOf(cp);return {width:w?wordWidth(w):isMark(cp)?0:/^\s$/u.test(String.fromCodePoint(cp))?320:640,shift:0,d:''};};
const label=k=>{const cp=cpOf(k),alt=altOf(k),w=wordOf(cp);if(w)return w.text+' · '+tr('Special word')+(w.tag==='dlig'?' · dlig':'')+' · U+'+cp.toString(16).toUpperCase();return (String.fromCodePoint(cp).trim()||'Space')+(isLetter(cp)?' · '+tr(info(cp).form):'')+(alt?' · '+alt:'')+' · U+'+cp.toString(16).toUpperCase().padStart(4,'0');};
const note=text=>{$('status').textContent=tr(text);};
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const code=cp=>int(cp,32,0x10ffff)&&!(cp>=0xd800&&cp<=0xdfff)&&!(cp>=127&&cp<=159);
const validName=v=>typeof v==='string'&&v.trim().length>0&&v.length<=128;
const validVersion=v=>/^\d{1,4}(\.\d{1,3})?$/.test(v);
function requireValue(ok,message){if(!ok)throw Error(message);}
function validate(x){
  requireValue(x?.schema==='Typemask'&&[1,2,3,4].includes(x.formatVersion)&&validName(x.id)&&validName(x.family)&&validVersion(x.version)&&Array.isArray(x.styles)&&x.styles.length,'Invalid or unsupported Typemask project.');
  for(const key of ['designer','website','license','copyright'])requireValue(typeof x[key]==='string','Invalid metadata.');
  x.formatVersion=4;x.alternates=typeof x.alternates==='string'?x.alternates.slice(0,20000):'';
  x.ligatures=typeof x.ligatures==='string'?x.ligatures.slice(0,20000):'';
  x.kernGroups=typeof x.kernGroups==='string'?x.kernGroups.slice(0,20000):'';setGroups(x.kernGroups);
  const lm=x.ligatureMap&&typeof x.ligatureMap==='object'&&!Array.isArray(x.ligatureMap)?x.ligatureMap:{};
  x.ligatureMap=Object.fromEntries(Object.entries(lm).filter(([k,v])=>typeof k==='string'&&k.length<=48&&int(v,0xe000,0xf8ff)));x.language=x.language==='ar'?'ar':'en';
  requireValue(x.familyAr===undefined||typeof x.familyAr==='string'&&x.familyAr.length<=128,'Invalid metadata.');
  const ids=new Set();
  for(const t of x.styles){
    requireValue(validName(t.name)&&validName(t.id)&&!ids.has(t.id)&&int(t.weight,1,1000)&&typeof t.italic==='boolean'&&typeof t.ps==='string'&&/^[A-Za-z0-9-]{0,63}$/.test(t.ps),'Invalid style.');ids.add(t.id);
    requireValue(t.italicAngle===undefined||Number.isFinite(t.italicAngle)&&t.italicAngle>=0&&t.italicAngle<=30,'Invalid style.');
    t.widthClass=t.widthClass??5;requireValue(int(t.widthClass,1,9),'Invalid width class.');
    t.metrics={...metrics2,...t.metrics};for(const k of Object.keys(metrics2))requireValue(int(t.metrics[k],-4096,4096),'Invalid guide metrics.');
    requireValue(t.nameAr===undefined||typeof t.nameAr==='string'&&t.nameAr.length<=128,'Invalid metadata.');
    const m=t.metrics;requireValue(m&&int(m.asc,2,1023)&&int(m.cap,1,m.asc)&&int(m.xh,1,m.cap),'Invalid guide metrics.');
    requireValue(t.glyphs&&t.kern&&typeof t.glyphs==='object'&&typeof t.kern==='object','Missing glyph or kerning data.');
    for(const [k,g] of Object.entries(t.glyphs)){
      const parsed=parseKey(k);
      requireValue(parsed&&code(parsed.cp)&&glyphKey(parsed.cp,parsed.alt)===k&&int(g.width,0,8192)&&int(g.shift,-8192,8192)&&typeof g.d==='string'&&/^[MLCQHVZSTAm lcqhvzsta0-9Ee.,+\s-]*$/.test(g.d)&&!svgpath(g.d).err,'Invalid glyph outline or spacing.');
      if(isMark(parsed.cp))g.width=0;
      if(g.anchors)for(const [tag,point] of Object.entries(g.anchors))requireValue(anchorNames(parsed.cp).includes(tag)&&Array.isArray(point)&&point.length===2&&point.every(n=>int(n,-8192,8192)),'Invalid anchor coordinates.');
      if(g.d)bounds(g.d);
    }
    for(const [k,v] of Object.entries(t.kern))requireValue(isKey(k)&&k.split(',').every(c=>c[0]==='@'||code(+c))&&int(v,-8192,8192),'Invalid kerning pair.');
  }
  return x;
}
let bridgeTimer=0;
function persist(){
  p.revision=(p.revision||0)+1;p.activeStyle=s.id;send('save',{project:p});
  // Mirror a readable snapshot into the Figma file for Claude, a moment after edits settle.
  clearTimeout(bridgeTimer);bridgeTimer=setTimeout(run(()=>send('bridge',{json:snapshot(p,s),readme:README})),800);
}
function run(fn){return async (...args)=>{try{await fn(...args);}catch(e){note(e.message||String(e));}};}
const click=(name,fn)=>$(name).onclick=run(fn);
const elem=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
const presets={'Uppercase':'ABCDEFGHIJKLMNOPQRSTUVWXYZ','Lowercase':'abcdefghijklmnopqrstuvwxyz','Digits':'0123456789','Punctuation':'!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~','Symbols':'©®™°±×÷€£¥•–—…','Accented Latin':Array.from({length:64},(_,i)=>String.fromCodePoint(192+i)).join('').replace(/[×÷]/g,''),'Spacing':' \u00a0\u2002\u2003\u2009'};
const punctuation='،؛؟٪٫٬',digits='٠١٢٣٤٥٦٧٨٩';
Object.assign(presets,{'Arabic letters':letters,'Arabic vowels':marks,'Arabic digits':digits,'Arabic punctuation':punctuation,'Lam–alef ligatures':String.fromCodePoint(...ligatures),'Persian letters':'پچژگکیۀ','Kurdish letters':'ڕڵێەۆڤھ'});
presets['Accents']=ACCENT_CHARS;presets['Persian digits']='۰۱۲۳۴۵۶۷۸۹';
const englishRequired=Array.from({length:94},(_,i)=>i+33);
const arabicRequired=expand([...letters+marks+digits+punctuation].map(c=>c.codePointAt(0))).concat(ligatures);
function gaps(style,mode){
  if(mode==='draft')return missingForms(style.glyphs);
  const needed=mode==='both'?[...englishRequired,...arabicRequired]:mode==='en'?englishRequired:arabicRequired;
  return needed.filter(cp=>!style.glyphs[cp]?.d);
}
function coverage(){
  const mode=$('checkMode').value,arr=gaps(s,mode);
  $('coverage').textContent=arr.length?tr('Missing')+' ('+arr.length+') · '+arr.map(shown).join(' '):mode==='draft'?tr('Draft coverage')+' · '+Object.keys(s.glyphs).length:tr('Coverage complete.');
}
$('checkMode').onchange=()=>{p.coverageMode=$('checkMode').value;persist();coverage();};
for(const [name,chars] of Object.entries(presets)){
  const l=elem('label',''),box=elem('input','');box.type='checkbox';box.value=chars;box.dataset.name=name;box.checked=name==='Uppercase';l.append(box,name);$('sets').append(l);box.onchange=()=>{$('kit').value='custom';printCount();};
}
$('kit').onchange=()=>{
  const mode=$('kit').value;if(mode==='custom')return;
  for(const box of $('sets').querySelectorAll('input')){
    const ar=box.dataset.name.startsWith('Arabic')||box.dataset.name.startsWith('Lam');
    box.checked=/^(Persian|Kurdish)/.test(box.dataset.name)?false:(ar?mode!=='en':mode!=='ar')||box.dataset.name==='Spacing';
  }
  $('custom').value='';printCount();
};
function chars(){return expand([...new Set([...Array.from($('sets').querySelectorAll(':checked')).map(n=>n.value).join('')+ $('custom').value])].map(c=>c.codePointAt(0)).filter(code));}
function altKeys(){const {keys,errors}=parseAlternates($('alts').value);requireValue(!errors.length,tr('Check these alternate lines')+' · '+errors.join(' | '));return keys;}
function wordKeys(){
  const {list,map,errors}=parseLigatures($('ligs').value,p.ligatureMap);
  requireValue(!errors.length,tr('Check these special word lines')+' · '+errors.join(' | '));
  return {keys:list.map(w=>String(w.cp)),map};
}
function printKeys(){const w=wordKeys();p.ligatures=$('ligs').value;p.ligatureMap={...p.ligatureMap,...w.map};return chars().map(String).concat(altKeys(),w.keys);}
function printCount(){let n=chars().length;try{n+=altKeys().length;}catch(e){}try{n+=wordKeys().keys.length;}catch(e){}$('print').textContent=tr('Print on Figma')+' · '+n;}
$('alts').oninput=printCount;
$('alts').onchange=()=>{p.alternates=$('alts').value;persist();};
$('ligs').oninput=printCount;
$('ligs').onchange=()=>{p.ligatures=$('ligs').value;try{p.ligatureMap={...p.ligatureMap,...wordKeys().map};}catch(e){}persist();};
$('custom').oninput=printCount;
for(const key of ['version','designer','website','copyright','license']){
  const l=elem('label',key[0].toUpperCase()+key.slice(1)),input=elem('input','');input.id=key;l.append(input);$('metadata').append(l);
}
for(const name of ['Print','Glyphs','Preview','Kerning','Export']){
  const b=elem('button',name);b.dataset.tab=name;b.onclick=()=>page(name);document.querySelector('nav').append(b);
}
function page(name){
  active=name;for(const el of document.querySelectorAll('[data-page]'))el.hidden=el.dataset.page!==name;
  for(const el of document.querySelectorAll('nav button'))el.setAttribute('aria-current',String(el.dataset.tab===name));
  if(name==='Preview')run(proof)();if(name==='Kerning')kerning.show();window.scrollTo(0,0);
}
function refresh(){
  $('familyAr').value=p.familyAr||'';$('styleAr').value=s.nameAr||'';
  $('direction').value=p.proofDir||'auto';direction();$('checkMode').value=p.coverageMode||'draft';
  $('language').value=p.language||'en';locale($('language').value);$('widthClass').value=s.widthClass;
  $('custom').placeholder=p.language==='ar'?'مثال: أبجد AHMUX':'e.g. AHMUX أبجد';
  $('newStyle').placeholder=p.language==='ar'?'عريض':'Bold';
  kerning.refresh();coverage();
  $('styles').replaceChildren(...p.styles.map(t=>new Option(t.name,t.id)));$('styles').value=s.id;
  for(const k of ['family','version','designer','website','copyright','license'])$(k).value=p[k];
  for(const k of ['weight','italic','ps'])$(k).value=s[k];$('ps').placeholder=psName(p,s);
  $('styleName').value=s.name;for(const k of ['asc','cap','xh',...Object.keys(metrics2)])$(k).value=s.metrics[k];$('desc').textContent=(p.language==='ar'?'عمق النوازل ':'Descender ')+(s.metrics.asc-1024)+(p.language==='ar'?' وحدة · ١٠٢٤ وحدة لكل em':' units · 1024 units per em');
  $('grid').replaceChildren(...Object.keys(s.glyphs).map(k=>{const b=elem('button',wordOf(cpOf(k))?.text||shown(cpOf(k)).trim()||'␣');if(isAltKey(k))b.append(elem('sup',altOf(k)));b.className=selected===k?'on':'';b.title=label(k);b.onclick=()=>{selected=k;refresh();};return b;}));
  const g=selected!=null&&s.glyphs[selected];$('spacing').hidden=!g;
  if(g){anchorEditor(g);for(const k of ['left','right','width'])$(k).disabled=isMark(cpOf(selected));const sp=spacing(g);$('glyphTitle').textContent=label(selected);$('left').value=sp.left;$('right').value=sp.right;$('width').value=g.width;}
  $('reprint').hidden=!Object.keys(s.glyphs).length;$('alts').value=p.alternates||'';$('ligs').value=p.ligatures||'';$('kernGroups').value=p.kernGroups||'';printCount();if(active==='Preview')run(proof)();
}
function anchorEditor(g){
  const box=$('anchors');box.replaceChildren();
  const keys=anchorNames(cpOf(selected));if(!keys.length)return;
  box.append(elem('h3',tr('Attachment anchors')),elem('p',tr('Anchor coordinates use font units, measured right and up from the origin.')));
  const points=anchors(cpOf(selected),g,s.metrics);
  for(const k of keys){
    const row=elem('div','');row.className='row anchor-row';row.append(elem('span',tr(k)));
    for(const [i,axis] of ['X','Y'].entries()){
      const field=elem('label',axis),input=elem('input','');input.type='number';input.value=points[k][i];field.append(input);row.append(field);
      input.onchange=run(()=>{requireValue(int(+input.value,-8192,8192)&&input.value!=='','Invalid anchor coordinates.');
        const point=[...anchors(cpOf(selected),g,s.metrics)[k]];point[i]=+input.value;g.anchors={...g.anchors,[k]:point};persist();});
    }
    box.append(row);
  }
}
$('language').onchange=()=>{p.language=$('language').value;persist();refresh();page(active);send('selection');};
$('widthClass').onchange=()=>{s.widthClass=+$('widthClass').value;persist();};
for(const [field,obj,key] of [['familyAr',()=>p,'familyAr'],['styleAr',()=>s,'nameAr']]){
  $(field).onchange=run(()=>{const value=$(field).value.trim();requireValue(value.length<=128,'Enter a family or style name (1–128 characters).');obj()[key]=value;persist();});
}
const resize=$('resize');
resize.onpointerdown=e=>{
  resize.setPointerCapture(e.pointerId);const w=innerWidth,h=innerHeight,x=e.screenX,y=e.screenY;
  resize.onpointermove=ev=>send('resize',{w:w+ev.screenX-x,h:h+ev.screenY-y});
};
resize.onlostpointercapture=()=>{resize.onpointermove=null;};
resize.onkeydown=e=>{if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();send('resize',{w:innerWidth+({'ArrowRight':24,'ArrowLeft':-24}[e.key]||0),h:innerHeight+({'ArrowDown':24,'ArrowUp':-24}[e.key]||0)});}};
function clearReport(){$('report').textContent='';$('conflicts').replaceChildren();}
$('styles').onchange=()=>{s=p.styles.find(t=>t.id===$('styles').value);selected=null;clearReport();persist();refresh();};
for(const k of ['family','version','designer','website','copyright','license','styleName','weight','italic','ps']){
  $(k).onchange=run(()=>{
    const v=$(k).value.trim();
    if(k==='family'||k==='styleName')requireValue(validName(v),'Enter a family or style name (1–128 characters).');
    if(k==='version')requireValue(validVersion(v),'Use a version such as 1.000.');
    if(k==='ps')requireValue(/^[A-Za-z0-9-]{0,63}$/.test(v),'Use up to 63 letters, numbers, or hyphens.');
    if(k==='weight')requireValue(int(+v,1,1000),'Weight must be 1–1000.');
    if(k==='styleName')s.name=v;else if(k==='weight')s.weight=+v;else if(k==='italic')s.italic=v==='true';else if(k==='ps')s.ps=v;else p[k]=v;
    persist();refresh();note('');
  });
}
click('metrics',()=>{const m={asc:+$('asc').value,cap:+$('cap').value,xh:+$('xh').value};
  requireValue(int(m.asc,2,1023)&&int(m.cap,1,m.asc)&&int(m.xh,1,m.cap),'Set x-height ≤ cap height ≤ ascender, with ascender below 1024.');
  for(const k of Object.keys(metrics2)){m[k]=+$(k).value;requireValue($(k).value!==''&&int(m[k],k==='gap'?0:-4096,4096),'Invalid guide metrics.');}
  s.metrics=m;persist();refresh();note('Style metrics saved. Reprint frames for the new guides.');
});
function printGlyphs(keys){if(!ready||busy)return;requireValue(keys.length,'Choose a set or enter a character.');
  busy=true;$('print').disabled=true;send('print',{project:p.id,style:s.id,family:p.family,styleName:s.name,metrics:s.metrics,entries:keys.map(k=>({cp:cpOf(k),alt:altOf(k),word:wordOf(cpOf(k))?.text,...(s.glyphs[k]||defaults(k))}))});
}
click('print',()=>{const keys=printKeys();persist();printGlyphs(keys);});
click('reprint',()=>printGlyphs(Object.keys(s.glyphs)));
click('load',()=>{if(!ready||busy)return;clearReport();busy=true;$('load').disabled=true;send('load',{project:p.id,style:s.id});});
function acceptRow(r){
  const cp=r.tag.cp,k=glyphKey(cp,r.tag.alt);if(r.error)return r.name+' · '+r.error;
  if(r.tag.style!==s.id||r.tag.project!==p.id)return r.name+' · '+tr('Different project or style.');
  try{
    const d=outline(r.parts);
    if(!d&&!/^\s$/u.test(String.fromCodePoint(cp)))return r.name+' · '+tr('Empty (skipped)');
    const old=s.glyphs[k];if(old&&old.d===d)return r.name+' · '+tr('Unchanged');
    const {built,...keep}=old||defaults(k);s.glyphs[k]={...keep,d};return r.name+' · '+tr(old?'Updated':'Added');
  }catch(e){return r.name+' · '+tr('Invalid outline')+' · '+tr(e.message);}
}
function importRows(rows){
  const groups=new Map(),lines=[];for(const r of rows){
    if(r.error){lines.push(r.name+' · '+r.error.split(' — ').map(tr).join(' — '));continue;}
    const k=glyphKey(r.tag.cp,r.tag.alt);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);
  }
  for(const [k,list] of groups){
    if(list.length===1){lines.push(acceptRow(list[0]));continue;}
    const box=elem('section',''),title=elem('h3',(p.language==='ar'?'اختر نسخة للحرف ':'Choose one print for ')+label(k)),sel=elem('select',''),btn=elem('button',tr('Load this copy'));
    for(const r of list)sel.add(new Option(r.name+' · '+r.id,r.id));box.append(title,sel,btn);$('conflicts').append(box);
    btn.onclick=()=>{$('report').textContent+='\n'+acceptRow(list.find(r=>r.id===sel.value));box.remove();persist();refresh();};
  }
  $('report').textContent=lines.join('\n')||(!rows.length?tr('Select a printed glyph or sheet in Figma.'):'');persist();refresh();
}
for(const k of ['left','right','width'])$(k).onchange=run(()=>{
  const g=s.glyphs[selected],sp=spacing(g),n=+$(k).value;requireValue(Number.isInteger(n),'Enter a whole number of units.');
  let width=g.width,shift=g.shift;
  if(k==='width')width=n;if(k==='left'){width+=n-sp.left;shift+=n-sp.left;}if(k==='right')width+=n-sp.right;
  requireValue(int(width,0,8192)&&int(shift,-8192,8192),'Spacing exceeds the supported range.');
  Object.assign(g,{width,shift});persist();refresh();
});
click('addStyle',()=>{$('newStyleBox').hidden=false;$('newStyle').focus();});
click('createStyle',()=>{const name=$('newStyle').value.trim();requireValue(validName(name)&&!p.styles.some(t=>t.name===name),'Choose a unique style name.');
  s=freshStyle(name);p.styles.push(s);selected=null;clearReport();$('newStyleBox').hidden=true;$('newStyle').value='';persist();refresh();
});
const makePresets={'Light':[-14,0,300],'Bold':[22,0,700],'Italic':[0,10,400],'Light Italic':[-14,10,300],'Bold Italic':[22,10,700]};
$('format').addEventListener('change',()=>{$('vfBox').hidden=$('format').value!=='vf';});
$('mkPreset').onchange=()=>{const [d,a,w]=makePresets[$('mkPreset').value];$('mkName').value=$('mkPreset').value;$('mkDelta').value=d;$('mkSlant').value=a;$('mkWeight').value=w;};
click('makeStyle',async()=>{
  if(busy)return;const name=$('mkName').value.trim(),delta=+$('mkDelta').value,slant=+$('mkSlant').value,weight=+$('mkWeight').value;
  requireValue(validName(name)&&!p.styles.some(t=>t.name===name),'Choose a unique style name.');
  requireValue(int(delta,-60,80)&&Number.isFinite(slant)&&slant>=0&&slant<=20,'Stroke change must be −60 to 80 units and slant 0–20°.');
  requireValue(int(weight,1,1000),'Weight must be 1–1000.');
  requireValue(Object.values(s.glyphs).some(g=>g.d),'Load drawn glyphs in this style first.');
  busy=true;$('makeStyle').disabled=true;const from=s;
  try{
    const {style,failed}=await makeStyleAsync(p,from,{id:id(),name,weight,italic:slant>0,delta,slant,slantArabic:$('mkArabic').checked},(i,n)=>note(tr('Making style')+' '+i+'/'+n+'…'));
    p.styles.push(style);s=style;selected=null;clearReport();persist();refresh();
    note(tr('Made')+' '+name+' '+tr('from')+' '+from.name+'.'+(failed.length?' '+tr('Kept unchanged')+': '+failed.map(k=>String.fromCodePoint(cpOf(k))).join(' '):'')+' '+tr('Reprint its frames to touch up the drawings.'));
  }finally{busy=false;$('makeStyle').disabled=false;}
});
click('buildAccents',()=>{
  const {built,missing}=buildAccents(s);persist();refresh();
  $('accentReport').textContent=tr('Built')+' '+built.length+(built.length?': '+built.map(cp=>String.fromCodePoint(cp)).join(' '):'')+(missing.length?'\n'+tr('Needs a base letter or accent')+' ('+missing.length+'): '+missing.slice(0,40).map(cp=>String.fromCodePoint(cp)).join(' '):'');
});
for(const [id,fn] of [['makeTnum',makeTabular],['makeOnum',makeOldstyle],['fillPersian',fillPersian]])click(id,()=>{
  const made=fn(s);persist();refresh();
  $('numberReport').textContent=tr('Made')+' '+made.length+(made.length?': '+made.map(numLabel).join(' '):' · '+tr('Draw the digits first (or they are already made).'));
});
$('versionLine').textContent='TypeMask '+VERSION;
click('checkUpdate',async()=>{
  $('updateReport').textContent=tr('Checking…');$('updateLink').hidden=true;
  const r=await checkUpdate();
  if(!r.configured){$('updateReport').textContent=tr('This copy has no update source yet. New versions arrive from Claude in your project.');return;}
  if(!r.available){$('updateReport').textContent=tr('You have the latest version')+' ('+r.current+').';return;}
  $('updateReport').textContent=tr('New version')+' '+r.latest+(r.notes?'\n'+r.notes:'')+'\n'+tr('Download and unzip it, then in Figma choose Plugins › Development › Import plugin from manifest and pick its manifest.json.');
  if(r.url){$('updateLink').href=r.url;$('updateLink').hidden=false;}
});
click('saveGroups',()=>{
  const text=$('kernGroups').value,{groups,errors}=parseGroups(text);
  $('groupReport').textContent=errors.length?tr('Check these group lines')+': '+errors.join(' / '):groups.size+' '+tr('groups saved.');
  if(errors.length)return;p.kernGroups=text;setGroups(text);persist();refresh();
});
click('suggestGroups',()=>{
  const have=new Set(Object.keys(s.glyphs).filter(k=>s.glyphs[k].d).map(Number)),cur=parseGroups($('kernGroups').value).groups;
  const lines=suggestGroups(have).filter(([n])=>!cur.has(n)).map(([n,m])=>n+': '+m.join(' '));
  $('kernGroups').value=($('kernGroups').value.trim()?$('kernGroups').value.trim()+'\n':'')+lines.join('\n');
  $('groupReport').textContent=lines.length+' '+tr('groups suggested. Review them, then Save groups.');
});
const kerning=installKerning({$,tr,click,run,send,note,persist,page,project:()=>p,style:()=>s,ready:()=>ready});
let suggestion=null,undo=null;
function showSuggestion(){
  const box=$('claudeBox');box.hidden=!suggestion&&!undo;$('claudeApply').hidden=$('claudeDismiss').hidden=!suggestion;$('claudeUndo').hidden=!undo;
  if(!suggestion){$('claudeNote').textContent=undo?tr('Suggestions applied.'):'';$('claudeList').textContent='';return;}
  const r=suggestion.review;
  $('claudeNote').textContent=r?(r.note||'')+' · '+r.style.name+' · '+r.changes.length+' '+tr('changes'):suggestion.error;
  $('claudeList').textContent=r?r.changes.map(c=>c.text).concat(r.errors.map(e=>'✕ '+e)).join('\n'):'';
  $('claudeApply').hidden=!r||!r.changes.length;
}
function receiveSuggestion(raw){
  try{suggestion={raw,review:review(raw,p,s)};}catch(e){suggestion={raw,error:e.message};}
  undo=null;showSuggestion();note(tr('Claude sent suggestions. Review them in Kerning.'));
}
click('claudeApply',()=>{
  const r=suggestion?.review;if(!r)return;const i=p.styles.indexOf(r.style),backup=JSON.stringify(r.style),words={ligatures:p.ligatures,ligatureMap:p.ligatureMap,kernGroups:p.kernGroups};
  try{applyChanges(r.style,r.changes,p);}catch(e){setGroups(words.kernGroups);p.styles[i]=JSON.parse(backup);if(s.id===p.styles[i].id)s=p.styles[i];Object.assign(p,words);throw e;}
  undo={index:i,json:backup,words};send('suggestionsDone',{result:{id:r.id,status:'applied',applied:r.changes.length,errors:r.errors}});
  suggestion=null;persist();refresh();showSuggestion();note(tr('Applied pairs')+' · '+r.changes.length);
});
click('claudeDismiss',()=>{send('suggestionsDone',{result:{id:suggestion?.review?.id||'',status:'dismissed'}});suggestion=null;showSuggestion();});
click('claudeUndo',()=>{if(!undo)return;const restored=JSON.parse(undo.json);if(undo.words){Object.assign(p,undo.words);setGroups(p.kernGroups);}if(s.id===restored.id)s=restored;p.styles[undo.index]=restored;undo=null;persist();refresh();showSuggestion();});
async function proof(){
  const token=++proofToken;const area=$('proof');area.textContent='';$('missing').textContent='';
  if(!Object.values(s.glyphs).some(g=>g.d)){area.textContent=tr('Load a drawn glyph to preview it here.');area.style.font='inherit';return;}
  const family='TypemaskProof'+token,face=new FontFace(family,compile(p,s,'otf'));await face.load();if(token!==proofToken)return;
  if(proofFont)document.fonts.delete(proofFont);document.fonts.add(face);proofFont=face;
  area.style.font='56px/1.35 '+family;area.style.fontKerning='normal';area.textContent=$('sample').value;
  const words=[...ligatureByCp(p).values()].filter(w=>s.glyphs[w.cp]?.d);
  const tags=altTagsIn(s.glyphs).concat(words.some(w=>w.tag==='dlig')?['dlig']:[]);for(const t of [...proofFeatures])if(!tags.includes(t))proofFeatures.delete(t);
  $('features').replaceChildren(...tags.map(t=>{const l=elem('label',''),box=elem('input','');box.type='checkbox';box.checked=proofFeatures.has(t);
    box.onchange=()=>{box.checked?proofFeatures.add(t):proofFeatures.delete(t);area.style.fontFeatureSettings=[...proofFeatures].map(f=>'"'+f+'" 1').join(',')||'normal';};l.append(box,t);return l;}));
  $('featureBox').hidden=!tags.length;
  area.style.fontFeatureSettings=[...proofFeatures].map(f=>'"'+f+'" 1').join(',')||'normal';
  const missing=[...new Set([...area.textContent].filter(c=>!s.glyphs[c.codePointAt(0)]&&!/\s/u.test(c)))];
  const sampleBases=new Set([...area.textContent].map(c=>c.codePointAt(0)));
  const forms=missingForms(s.glyphs).filter(cp=>sampleBases.has(info(cp).base)&&(!info(cp).alef||sampleBases.has(info(cp).alef)));
  for(const cp of forms)if(!missing.includes(String.fromCodePoint(cp)))missing.push(String.fromCodePoint(cp));
  const lamAlef=forms.filter(cp=>cp>=0xfef5&&cp<=0xfefc);
  $('missing').textContent=(missing.length?tr('Missing from this style')+' · '+missing.join(' '):tr('All sample glyphs are available.'))+
    (lamAlef.length?' · '+tr('Lam-alef is not drawn yet, so لا shows as ل + ا. Draw it in the frames')+' '+lamAlef.map(cp=>'U+'+cp.toString(16).toUpperCase()).join(' '):'');
}
function direction(){for(const el of [$('proof'),$('sample')])el.dir=$('direction').value;}
$('direction').onchange=()=>{p.proofDir=$('direction').value;persist();direction();};direction();
$('presetSample').onchange=()=>{$('sample').value={mixed:'Typemask 2026 · أهلاً بالعالم ١٢٣',ar:'ببب باب لَا بِلَا مُحَمَّد ١٢٣',en:'AVATAR Type 0123'}[$('presetSample').value];run(proof)();};
$('sample').oninput=run(proof);
function download(name,data,type){
  const a=elem('a','');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
const filename=s=>s.replace(/[^\p{L}\p{N} ._-]+/gu,'_').trim()||'Typemask';
click('export',()=>{
  const format=$('format').value,mode=$('checkMode').value;
  if(mode!=='draft')for(const style of ($('scope').value==='active'?[s]:p.styles.filter(t=>Object.values(t.glyphs).some(g=>g.d)))){
    const arr=gaps(style,mode);requireValue(!arr.length,style.name+' · '+tr('Missing')+' ('+arr.length+') '+arr.slice(0,16).map(shown).join(' '));
  }
  if(format==='vf'){
    const light=+$('vfLight').value,bold=+$('vfBold').value;
    requireValue(int(light,-60,0)&&int(bold,0,80)&&(light||bold),'Stroke change must be −60 to 80 units and slant 0–20°.');
    download(psName(p,s).replace(/-[^-]*$/,'')+'-VF.ttf',compile(p,s,'ttf',{variable:{light,bold}}),'font/ttf');return;
  }
  if($('scope').value==='active'){download(psName(p,s)+'.'+format,compile(p,s,format),'font/'+format);return;}
  const files={};for(const style of p.styles.filter(t=>Object.values(t.glyphs).some(g=>g.d))){
    const name=psName(p,style)+'.'+format;requireValue(!(name in files),'Give each exported style a unique PostScript name.');files[name]=compile(p,style,format);
  }
  requireValue(Object.keys(files).length,'Load a drawn glyph before exporting.');download(filename(p.family)+'-'+format+'.zip',zipSync(files),'application/zip');
});
click('restore',()=>send('restore'));
click('save',()=>download(filename(p.family)+'-r'+p.revision+'.tpmsk',JSON.stringify(p),'application/json'));
click('open',()=>$('file').click());
$('file').onchange=run(async()=>{const file=$('file').files[0];$('file').value='';if(!file)return;const next=validate(JSON.parse(await file.text()));
  p=next;s=p.styles.find(t=>t.id===p.activeStyle)||p.styles[0];selected=null;clearReport();persist();refresh();note(tr('Opened')+' '+p.family+'.');});
onmessage=run(e=>{
  const m=e.data.pluginMessage;if(!m)return;kerning.message(m);
  if(m.type==='suggestions'&&ready)receiveSuggestion(m.raw);
  if(m.type==='init'){if(m.project){p=validate(m.project);s=p.styles.find(t=>t.id===p.activeStyle)||p.styles[0];}ready=true;if(!m.project)persist();else send('bridge',{json:snapshot(p,s),readme:README});refresh();}
  if(m.type==='restored'){p=validate(m.project);s=p.styles.find(t=>t.id===p.activeStyle)||p.styles[0];selected=null;clearReport();persist();refresh();note('Previous autosave restored.');}
  if(m.type==='selection')$('sel').textContent=(m.names.join(', ')||tr('No selection'))+' · '+m.count+' '+tr('glyph frames');
  if(['loaded','error','notice'].includes(m.type)){busy=false;$('print').disabled=false;$('load').disabled=false;}
  if(m.type==='loaded'){note('');importRows(m.rows);}
  if(m.type==='notice'||m.type==='error')note(p.language==='ar'&&m.type==='notice'?m.text.replace(/^Printed (\d+) glyph frames\.$/,'تمت طباعة $1 إطارًا.'):m.text);
});
refresh();page('Print');send('ready');

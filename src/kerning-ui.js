import {sheetRows,collectEdits,readEdit,rtlPair,insideLamAlef,resolvePair,pairLabel,contextText,baseKey,isArabic,keyCps} from './kerning';
import {formOf,isLetter,isMark,info} from './arabic';
import {isAltKey} from './alts';
import {compile} from './font';

async function proofImages(p,s,rows){
  const drawable=rows.filter(row=>{
    if(!row.pair)return false;
    try{const r=resolvePair(row.pair);if(!r)return false;const key=r.join(','),cps=keyCps(key);if(!cps.every(cp=>cp&&s.glyphs[cp]?.d))return false;row.text=contextText(key,s.glyphs);return true;}catch(e){return false;}
  });
  if(!drawable.length)return;
  const name='Sheet'+Date.now(),face=new FontFace(name,compile(p,s,'otf'));
  await face.load();document.fonts.add(face);
  try{
    const canvas=document.createElement('canvas');canvas.width=440;canvas.height=100;
    const ctx=canvas.getContext('2d');
    for(const row of drawable){
      ctx.clearRect(0,0,440,100);ctx.font='74px '+name;ctx.fontKerning='normal';ctx.textAlign='center';
      ctx.direction=rtlPair(...[...row.pair].map(c=>c.codePointAt(0)))?'rtl':'ltr';
      ctx.fillStyle='#202821';ctx.fillText(row.text,220,74,430);delete row.text;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      row.image=new Uint8Array(await blob.arrayBuffer());
    }
  }finally{document.fonts.delete(face);}
}

export function installKerning({$,tr,click,run,send,note,persist,page,project,style,ready}){
  let pending=null,owner='',count=0,working=false;
  // Live editing: the draft value is previewed with a temporary font and saved only on Apply.
  let queue=[],queueAt=-1,liveTimer=0,liveToken=0,liveFace=null,boardFace=null,boardToken=0,open=new Set();
  const identity=()=>project().id+'/'+style().id;
  const report=text=>{$('kernReport').textContent=text;};
  // Special words (Private Use, ﬀ–ﬆ, ﷲ) stay out of the letter browser.
  const drawn=cp=>!!style().glyphs[cp]?.d&&!(cp>=0xe000&&cp<=0xf8ff&&!(cp>=0xf600&&cp<=0xf6ff))&&!(cp>=0xfb00&&cp<=0xfb06)&&cp!==0xfdf2;
  function buttons(busy){working=busy;$('loadKern').disabled=busy;$('printKern').disabled=busy;}
  function clearPending(){pending=null;$('applySheet').hidden=true;report('');}
  function currentKey(){try{const cps=resolvePair($('pair').value);return cps?cps.join(','):null;}catch(e){return null;}}
  function saved(key){
    const kern=style().kern;if(key in kern)return {value:kern[key],from:'pair'};
    const base=baseKey(key);if(base!==key&&base in kern)return {value:kern[base],from:base};
    return {value:0,from:''};
  }
  function updateList(){
    const el=$('kernList');el.replaceChildren();
    for(const [key,value] of Object.entries(style().kern)){
      const button=document.createElement('button');button.type='button';button.dir='auto';
      button.textContent=pairLabel(key)+' · '+value;
      button.onclick=()=>{queue=[];queueAt=-1;load(key);};
      el.append(button);
    }
  }
  function sourceText(key){
    if(!key){$('kernSource').textContent=tr('Enter two characters. Add ـ to choose Arabic joining forms.');return;}
    const {value,from}=saved(key),missing=keyCps(key).filter(cp=>!cp||!drawn(cp));
    $('kernSource').textContent=(from==='pair'?tr('Saved')+' · '+value:from?tr('Inherited from')+' '+pairLabel(from)+' · '+value:tr('Not set'))+
      (missing.length?' · '+tr('Not drawn')+' · '+String.fromCodePoint(...missing):'')+(queue.length?' · '+(queueAt+1)+' / '+queue.length:'');
  }
  // Show a pair in the editor and preview it at its saved value.
  function load(key){
    $('pair').value=pairLabel(key);const v=saved(key).value;$('kern').value=v;$('kernSlider').value=v;sourceText(key);live();
    $('pairEditor').scrollIntoView({block:'nearest'});
  }
  function live(){
    clearTimeout(liveTimer);
    liveTimer=setTimeout(run(async()=>{
      const key=currentKey(),box=$('kernLive'),token=++liveToken;sourceText(key);
      if(!key){box.textContent='';return;}
      const value=Number($('kern').value)||0,s=style();
      if(!Object.values(s.glyphs).some(g=>g.d)){box.textContent=tr('Load a drawn glyph to preview it here.');return;}
      const draft={...s,kern:{...s.kern,[key]:value}};
      const family='TypemaskLive'+token,face=new FontFace(family,compile(project(),draft,'otf'));await face.load();
      if(token!==liveToken)return;
      if(liveFace)document.fonts.delete(liveFace);document.fonts.add(face);liveFace=face;
      const text=contextText(key,s.glyphs),cps=keyCps(key),rtl=rtlPair(...cps);
      box.dir=rtl?'rtl':'ltr';box.style.fontFamily=family;box.style.fontKerning='normal';
      const pad=rtl?'':(/[a-z]/.test(text)?'nn':'HH');
      box.replaceChildren(Object.assign(document.createElement('div'),{textContent:text}),Object.assign(document.createElement('div'),{className:'ctx',textContent:rtl?'بب'+text+'بب':pad+text+pad}));
    }),70);
  }
  function refresh(){
    if(owner!==identity()){owner=identity();clearPending();queue=[];queueAt=-1;}
    $('kernSelection').textContent=tr('Selected rows')+' · '+count;
    const key=currentKey();if(key){const v=saved(key).value;$('kern').value=v;$('kernSlider').value=v;}
    updateList();sourceText(key);
    if(!$('kernPage').hidden){live();board();}
  }
  function apply(edits,stay){
    const kern={...style().kern};
    for(const [key,value] of edits){if(value===0)delete kern[key];else kern[key]=value;}
    style().kern=kern;persist();clearPending();updateList();
    const keys=[...edits.keys()];
    note(tr('Applied pairs')+' · '+keys.length+(keys.some(insideLamAlef)?' · '+tr('For joined lam–alef, edit the ligature outline to change its internal spacing.') : ''));
    if(stay)return;
    $('sample').value=keys.map(k=>contextText(k,style().glyphs)).join('   ');
    $('pair').value=pairLabel(keys[0]);$('kern').value=kern[keys[0]]??0;page('Preview');
  }
  function next(){
    if(queueAt>=0&&queueAt<queue.length-1){queueAt++;load(queue[queueAt]);}
    else{if(queue.length)note(tr('End of this letter’s pairs.'));queue=[];queueAt=-1;sourceText(currentKey());}
    board();
  }
  $('pair').oninput=()=>{queue=[];queueAt=-1;const key=currentKey();if(key){const v=saved(key).value;$('kern').value=v;$('kernSlider').value=v;}live();};
  $('kernSlider').oninput=()=>{$('kern').value=$('kernSlider').value;live();};
  $('kern').oninput=()=>{const n=Number(String($('kern').value).replace('−','-'));if(Number.isFinite(n))$('kernSlider').value=n;live();};
  for(const [id,step] of [['kernMinus',-5],['kernPlus',5]])click(id,()=>{const n=(Number($('kern').value)||0)+step;$('kern').value=n;$('kernSlider').value=n;live();});
  click('setKern',()=>{
    const edit=readEdit($('pair').value,$('kern').value);
    if(!edit)throw Error(tr('Enter a whole adjustment from −8192 to 8192.'));
    apply(new Map([[edit.key,edit.value]]),true);next();
  });
  click('skipKern',()=>{const key=currentKey();if(key){const v=saved(key).value;$('kern').value=v;$('kernSlider').value=v;}next();if(!queue.length)live();});
  click('resetKern',()=>{const key=currentKey();if(!key)return;const v=saved(key).value;$('kern').value=v;$('kernSlider').value=v;live();});

  // Pair browser: one row per letter; opening it lists that letter with every partner in the right joining forms.
  const sets={
    lat:()=>Object.keys(style().glyphs).filter(k=>!isAltKey(k)).map(Number).filter(cp=>drawn(cp)&&/\p{L}/u.test(String.fromCodePoint(cp))&&!isArabic(cp)&&!(cp>=0xfb50&&cp<=0xfeff)&&!(cp>=0x750&&cp<=0x77f)).sort((a,b)=>a-b),
    num:()=>Object.keys(style().glyphs).filter(k=>!isAltKey(k)).map(Number).filter(cp=>drawn(cp)&&!/\p{L}/u.test(String.fromCodePoint(cp))&&!isMark(cp)&&!isLetter(cp)&&!/\s/u.test(String.fromCodePoint(cp))).sort((a,b)=>a-b),
    ar:()=>[...new Set(Object.keys(style().glyphs).filter(k=>!isAltKey(k)).map(Number).filter(cp=>drawn(cp)&&isLetter(cp)&&!(cp>=0xfef5&&cp<=0xfefc)).map(cp=>info(cp).base))].filter(cp=>cp!==0x640).sort((a,b)=>a-b)
  };
  const formsOf=cp=>['isolated','initial','medial','final'].map(f=>[f,f==='isolated'?cp:formOf(cp,f)]).filter(([,g])=>g&&drawn(g));
  function partners(cp,form,side){
    const set=$('browseSet').value;
    if(set!=='ar'){
      const all=[...sets.lat(),...sets.num()];
      return all.map(o=>side==='left'?[cp,o]:[o,cp]);
    }
    const self=form==='isolated'?cp:formOf(cp,form),out=[];
    for(const o of sets.ar()){
      if(side==='left'){
        // This letter first. If it joins forward, the partner is final; otherwise the partner starts a word.
        const f=form==='initial'||form==='medial'?'final':'isolated',g=f==='isolated'?o:formOf(o,f);
        if(g&&drawn(g))out.push([self,g]);
      }else{
        // This letter second. A final or medial form needs a partner that joins forward.
        const f=form==='final'||form==='medial'?'initial':'isolated',g=f==='isolated'?o:formOf(o,f);
        if(g&&drawn(g))out.push([g,self]);
      }
    }
    return out;
  }
  async function boardFont(){
    const s=style();if(!Object.values(s.glyphs).some(g=>g.d))return '';
    const token=++boardToken,family='TypemaskBoard'+token,face=new FontFace(family,compile(project(),s,'otf'));await face.load();
    if(token!==boardToken)return null;
    if(boardFace)document.fonts.delete(boardFace);document.fonts.add(face);boardFace=face;return family;
  }
  const board=run(async()=>{
    const el=$('browser');if($('kernPage').hidden)return;
    const family=await boardFont();if(family===null)return;
    if(!family){el.textContent=tr('Load a drawn glyph to preview it here.');return;}
    const side=$('browseSide').value,set=$('browseSet').value,current=queue[queueAt]||currentKey();
    const rows=sets[set]().map(cp=>{
      const d=document.createElement('details'),sum=document.createElement('summary'),id=set+':'+cp;
      d.open=open.has(id);d.ontoggle=()=>{d.open?open.add(id):open.delete(id);if(d.open&&!d.dataset.filled)fill();};
      const glyph=Object.assign(document.createElement('b'),{textContent:String.fromCodePoint(cp)});glyph.style.fontFamily=family;
      sum.append(glyph);d.append(sum);
      let form=set==='ar'?(formsOf(cp).find(([f])=>side==='left'?f==='initial':f==='final')||formsOf(cp)[0]||['isolated'])[0]:'isolated';
      function fill(){
        d.dataset.filled='1';[...d.children].slice(1).forEach(n=>n.remove());
        if(set==='ar'){
          const chips=document.createElement('div');chips.className='forms';
          for(const [f] of formsOf(cp)){const b=Object.assign(document.createElement('button'),{type:'button',textContent:tr(f)});b.className=f===form?'on':'';b.onclick=()=>{form=f;fill();};chips.append(b);}
          d.append(chips);
        }
        const keys=partners(cp,form,side).map(k=>k.join(',')),grid=document.createElement('div');grid.className='pairs';
        let set_=0;
        for(const [i,key] of keys.entries()){
          const {value,from}=saved(key);if(from)set_++;
          const b=document.createElement('button');b.type='button';b.className='pairChip'+(from==='pair'?' set':from?' inherited':'')+(key===current?' on':'');
          const t=Object.assign(document.createElement('span'),{textContent:contextText(key,style().glyphs)});t.style.fontFamily=family;t.style.fontKerning='normal';
          t.dir=rtlPair(...keyCps(key))?'rtl':'ltr';
          b.append(t,Object.assign(document.createElement('small'),{textContent:from?String(value):'·'}));
          b.title=pairLabel(key);b.onclick=()=>{queue=keys;queueAt=i;load(key);board();};
          grid.append(b);
        }
        d.append(grid);
        sum.append(Object.assign(document.createElement('small'),{textContent:' '+set_+' / '+keys.length}));
      }
      if(d.open)fill();
      return d;
    });
    el.replaceChildren(...rows);
    if(!rows.length)el.textContent=tr('No drawn letters in this set yet.');
  });
  $('browseSet').onchange=()=>{open.clear();board();};
  $('browseSide').onchange=board;
  function show(){live();board();}

  click('printKern',async()=>{
    if(!ready()||working)return;
    const blanks=Number($('kernBlank').value);
    if(!Number.isInteger(blanks)||blanks<1||blanks>100)throw Error(tr('Choose 1–100 blank rows.'));
    const p=project(),s=style(),rows=sheetRows($('kernSet').value,s.kern,blanks);
    buttons(true);clearPending();
    try{await proofImages(p,s,rows);send('printKern',{project:p.id,style:s.id,family:p.family,styleName:s.name,rows});}
    catch(e){buttons(false);throw e;}
  });
  click('loadKern',()=>{
    if(!ready()||working)return;buttons(true);clearPending();
    send('loadKern',{project:project().id,style:style().id});
  });
  click('applySheet',()=>{if(pending&&pending.owner===identity())apply(pending.edits);});
  function message(m){
    if(m.type==='selection'){count=m.kernCount||0;$('kernSelection').textContent=tr('Selected rows')+' · '+count;}
    if(m.type==='error')buttons(false);
    if(m.type==='kernPrinted'){buttons(false);report(tr('Printed rows')+' · '+m.count);}
    if(m.type!=='kernRead')return;
    buttons(false);clearPending();
    if(m.project!==project().id||m.style!==style().id)return;
    if(!m.rows.length){report(tr('Select a kerning sheet or its rows in Figma.'));return;}
    const {edits,errors}=collectEdits(m.rows);
    if(errors.length){report(errors.map(e=>e.split(' · ').map(tr).join(' · ')).join('\n'));return;}
    if(!edits.size){report(tr('No filled adjustments in the selection.'));return;}
    pending={owner:identity(),edits};$('applySheet').hidden=false;
    report(tr('Pairs ready to apply')+' · '+edits.size+'\n'+[...edits].map(([k,v])=>pairLabel(k)+' '+v).join('  /  '));
  }
  return {refresh,message,show};
}

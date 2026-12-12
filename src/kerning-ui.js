import {sheetRows,collectEdits,pairText,keyOf,readEdit,rtlPair,insideLamAlef} from './kerning';
import {compile} from './font';

async function proofImages(p,s,rows){
  const drawable=rows.filter(row=>row.pair&&[...row.pair].every(c=>s.glyphs[c.codePointAt(0)]?.d));
  if(!drawable.length)return;
  const name='Sheet'+Date.now(),face=new FontFace(name,compile(p,s,'otf'));
  await face.load();document.fonts.add(face);
  try{
    const canvas=document.createElement('canvas');canvas.width=440;canvas.height=100;
    const ctx=canvas.getContext('2d');
    for(const row of drawable){
      ctx.clearRect(0,0,440,100);ctx.font='74px '+name;ctx.fontKerning='normal';ctx.textAlign='center';
      ctx.direction=rtlPair(...[...row.pair].map(c=>c.codePointAt(0)))?'rtl':'ltr';
      ctx.fillStyle='#202821';ctx.fillText(row.pair,220,74,430);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      row.image=new Uint8Array(await blob.arrayBuffer());
    }
  }finally{document.fonts.delete(face);}
}

export function installKerning({$,tr,click,run,send,note,persist,page,project,style,ready}){
  let pending=null,owner='',count=0,working=false;
  const identity=()=>project().id+'/'+style().id;
  const report=text=>{$('kernReport').textContent=text;};
  function buttons(busy){working=busy;$('loadKern').disabled=busy;$('printKern').disabled=busy;}
  function clearPending(){pending=null;$('applySheet').hidden=true;report('');}
  function updateList(){
    const el=$('kernList');el.replaceChildren();
    for(const [key,value] of Object.entries(style().kern)){
      const button=document.createElement('button');button.type='button';button.dir='auto';
      button.textContent=pairText(key)+' · '+value;
      button.onclick=()=>{$('pair').value=pairText(key);$('kern').value=value;$('sample').value=pairText(key);page('Preview');};
      el.append(button);
    }
  }
  function refresh(){
    if(owner!==identity()){owner=identity();clearPending();}
    $('kernSelection').textContent=tr('Selected rows')+' · '+count;
    $('kern').value=style().kern[keyOf($('pair').value)]??0;updateList();
  }
  function apply(edits){
    const kern={...style().kern};
    for(const [key,value] of edits){if(value===0)delete kern[key];else kern[key]=value;}
    style().kern=kern;persist();clearPending();updateList();
    const keys=[...edits.keys()];$('sample').value=keys.map(pairText).join('   ');
    $('pair').value=pairText(keys[0]);$('kern').value=kern[keys[0]]??0;
    note(tr('Applied pairs')+' · '+keys.length+(keys.some(insideLamAlef)?' · '+tr('For joined lam–alef, edit the ligature outline to change its internal spacing.') : ''));page('Preview');
  }
  $('pair').oninput=()=>{$('kern').value=style().kern[keyOf($('pair').value)]??0;};
  click('setKern',()=>{
    const edit=readEdit($('pair').value,$('kern').value);
    if(!edit)throw Error(tr('Enter a whole adjustment from −8192 to 8192.'));
    apply(new Map([[edit.key,edit.value]]));
  });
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
    report(tr('Pairs ready to apply')+' · '+edits.size+'\n'+[...edits].map(([k,v])=>pairText(k)+' '+v).join('  /  '));
  }
  return {refresh,message};
}

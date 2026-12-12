// Tags survive layer renames and duplicated rows.
const tag='tmKerningRole';
const owner='tmKerningOwner';
export function selectedRows(selection){
  const rows=new Map();
  function visit(n){
    if(n.getPluginData(tag)==='row'){rows.set(n.id,n);return;}
    if('children' in n)n.children.forEach(visit);
  }
  for(const n of selection){
    let p=n;
    while(p&&p.type!=='PAGE'&&p.getPluginData(tag)!=='row')p=p.parent;
    visit(p&&p.type!=='PAGE'?p:n);
  }
  return [...rows.values()];
}
export function readRows(selection,project,style){
  return selectedRows(selection).map(row=>{
    const name=row.name+' ['+row.id+']';
    try{
      const identity=JSON.parse(row.getPluginData(owner));
      if(identity.project!==project||identity.style!==style)throw Error('Different project or style.');
      const read=field=>{
        const ns=row.children.filter(n=>n.getPluginData(tag)===field&&n.type==='TEXT');
        if(ns.length!==1)throw Error('Restore the Pair and Adjustment text fields.');
        return ns[0].characters;
      };
      return {name,pair:read('pair'),amount:read('amount')};
    }catch(e){return {name,error:e.message};}
  });
}
export async function printKern(m,{frame,label,paint,fonts}){
  await fonts();
  const page=figma.currentPage,previous=page.children.filter(n=>n.getPluginData(tag)==='sheet'||n.getPluginData('tmRole')==='sheet').pop();
  const sheet=frame(page,m.family+' / '+m.styleName+' / Kerning',760,300);
  try{
    sheet.setPluginData(tag,'sheet');sheet.layoutMode='VERTICAL';sheet.primaryAxisSizingMode='AUTO';sheet.counterAxisSizingMode='FIXED';
    sheet.itemSpacing=6;sheet.paddingTop=24;sheet.paddingBottom=24;sheet.paddingLeft=24;sheet.paddingRight=24;sheet.fills=paint(.94,.95,.93);
    sheet.x=previous?previous.x+previous.width+140:Math.round(figma.viewport.center.x-380);
    sheet.y=previous?previous.y:Math.round(figma.viewport.center.y-180);
    label(sheet,'Pair spacing  /  تباعد الأزواج',0,0,26,true);
    function paragraph(text,arabic){
      const t=label(sheet,text,0,0,15,arabic);t.resize(708,60);t.textAutoResize='HEIGHT';if(arabic)t.textAlignHorizontal='RIGHT';
    }
    paragraph('Edit Pair and Adjustment. Use signed font units (−40 tightens). A dash skips the row. Duplicate a blank row for another pair. Select the sheet or rows, then Load kerning settings. Proof images show spacing at print time.',false);
    paragraph('حرّر نص الزوج وقيمة التباعد بالوحدات. القيمة السالبة تقرّب الحرفين. الشرطة تعني تخطّي الصف. كرّر صفًا فارغًا لإضافة أزواج، ثم حدّد الورقة أو الصفوف واختر تحميل إعدادات التباعد.',true);
    label(sheet,'Pair / الزوج             Units / الوحدات                 Font proof / معاينة الخط',0,0,16,true);
    for(const [i,r] of m.rows.entries()){
      if(i&&i%24===0)await new Promise(resolve=>setTimeout(resolve,0));
      const row=frame(sheet,(i+1)+' · '+(r.pair||'Custom pair / زوج مخصص'),712,60);row.fills=paint(1,1,1);row.cornerRadius=8;
      row.setPluginData(tag,'row');row.setPluginData(owner,JSON.stringify({project:m.project,style:m.style}));
      const pair=label(row,r.pair||'—',14,9,28,true);pair.name='Pair / الزوج';pair.setPluginData(tag,'pair');
      const amt=label(row,r.amount||'—',200,14,22,false);amt.name='Adjustment / التباعد';amt.setPluginData(tag,'amount');
      if(r.image){
        const n=figma.createRectangle();row.appendChild(n);n.resize(220,50);n.x=360;n.y=5;
        n.fills=[{type:'IMAGE',scaleMode:'FIT',imageHash:figma.createImage(new Uint8Array(r.image)).hash}];n.name='Printed proof';n.locked=true;
      }
    }
  }catch(e){sheet.remove();throw e;}
  page.selection=[sheet];figma.viewport.scrollAndZoomIntoView([sheet.children[0],sheet.children[Math.min(sheet.children.length-1,6)]]);figma.commitUndo();
}

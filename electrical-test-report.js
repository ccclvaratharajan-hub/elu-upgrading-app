/* V225: independent editable electrical forms; only encrypted report-prefixed meta records are written. */
(() => {
'use strict';
const host=document.getElementById('electricalTestReportHost'),base=window.ELUElectricalTemplates;
if(!host||!base)return;
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',NS={w:W},mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const clone=v=>JSON.parse(JSON.stringify(v)),escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=()=>crypto.randomUUID(),parse=s=>new DOMParser().parseFromString(s,'application/xml'),serialize=n=>new XMLSerializer().serializeToString(n),elements=(n,tag)=>Array.from(n.getElementsByTagNameNS(W,tag));
const children=(n,tag)=>Array.from(n.children).filter(c=>c.namespaceURI===W&&c.localName===tag);
const xmlEl=(doc,tag,attrs={})=>{const n=doc.createElementNS(W,'w:'+tag);for(const [k,v]of Object.entries(attrs))n.setAttributeNS(W,'w:'+k,String(v));return n;};
let report=null,currentKey='',selectedTable='',selectedRow=0,selectedColumn=0,timer=0,revision=0,savedRevision=0,saveChain=Promise.resolve(),loadSerial=0,busy=false,loading=false,hasSaved=false;
let undoStack=[],redoStack=[],mergeStart=null;
const key=(block,sheet)=>`electrical-test-report:v1:${block}:${sheet}`;
const message=(s,error=false)=>{const n=host.querySelector('#etrMessage');if(n){n.textContent=s;n.classList.toggle('etr-error',error);}};
const allCells=r=>r.items.flatMap(i=>i.type==='table'?i.rows.flatMap(row=>row.cells):[]);
const template=id=>base.templates.find(t=>t.id===id);
function blankReport(t,block,zone){
 const r=clone(t);r.block=String(block);r.zone=String(zone);r.updatedAt='';
 const labels=/^(Make|Type|Rating\s*\(A\)|Rating|Breaking\s*Cap\.\s*\(kA\)|Phase|L-N|LN-E|S\.S\.O|S\/W|From|To|Date of Test|INDIVIDUAL \(OHMS\)|COMBINED \(OHMS\)|SIZE|CONTINUITY|WATER - PIPE|GAS - PIPE)$/;
 for(const i of r.items){
  if(i.type==='p'){
   i.text=i.text.replace(/BLK\s*564/g,'BLK '+block).replace(/APPROVED LOAD\s*=\s*[\d.]+\s*kVA/,'APPROVED LOAD = ______ kVA');
   continue;
  }
  const circuit=i.rows[0]?.cells.some(c=>c.text.includes('Circuit No.'));
  i.rows.forEach((row,ri)=>row.cells.forEach(c=>{
   const t=c.text;
   if(t.trim()==='564'){c.text=String(block);return;}
   if(t.includes('ELECTRICAL LOAD UPGRADING'))return;
   if(circuit){if(ri>0)c.text=t.includes('EXISTING SWITCHROOM')?t:'';return;}
   if(c.fixed||c.style.bold||labels.test(t)||c.col===0){c.text=t.replace(/#\d{2}[-–]\d{2}\/\d+[-–]\d+/g,'').replace(/\(\d{3}[-–]\d{3}\)/g,'').trimEnd();return;}
   c.text='';
  }));
 }
 return r;
}
function repairForm(r){
 if(r.formatVersion>=219)return;
 const t=template(r.id);if(!t)return;
 for(const i of t.items){if(i.type!=='table')continue;const old=r.items.find(n=>n.id===i.id);
 if(!old){if(i.id.endsWith('-signature'))r.items.push({type:'p',id:'signature-gap',text:'',original:'',height:45,left:0,right:0,style:{size:6.5,align:'left'}},clone(i));continue;}
 for(const row of i.rows)for(const c of row.cells){const oc=old.rows.flatMap(r=>r.cells).find(n=>n.id===c.id);if(!oc)continue;if(c.fixed&&!oc.text.trim())oc.text=c.text;if(c.fixed)oc.fixed=true;if(oc.text===String(r.block))oc.style.align='left';if(oc.style.size>12)oc.style.size=c.style.size||6.5;}
 }r.formatVersion=219;
}
function sheetIds(block){return (base.standardOrder||base.blockOrder?.[String(block)]||base.templates.filter(t=>t.id!=='pl-2-ga').map(t=>t.id)).slice();}
function restoreSourceRows(r){
 if(String(r.block)==='564'||r.visibleSourceRowsVersion>=222)return r;
 const limits={'msb-1':{'t6':17,'t8':3},'msb-2':{'t5':10,'t7':String(r.block)==='566'?11:12},'pl-1':{'t11':30},'pl-2-gc':{'t11':24},'pl-2-ga':{'t11':29},'cu-s':{'t11':28},ols:{'t11':6},cp:{'t11':5}};
 const rules=limits[r.id];if(!rules){r.visibleSourceRowsVersion=222;return r;}
 for(const [suffix,min]of Object.entries(rules)){
  const t=r.items.find(i=>i.type==='table'&&i.id.endsWith('-'+suffix));if(!t)continue;
  const donor=t.rows.find((row,ri)=>ri>0&&row.cells.length===t.columns.length&&row.cells.every(c=>c.span===1&&!c.merge))||t.rows.at(-1);let serial=0;
  const extra=(label='')=>({height:Math.max(10,Math.min(14,donor.height||12)),xmlProps:'',cells:t.columns.map((_,col)=>{const c=clone(donor.cells.find(c=>c.col===col)||donor.cells[0]);return Object.assign(c,{id:t.id+'-visible222-'+serial+'-'+col,text:col===0?label:'',original:'',xml:'',col,span:1,merge:'',rowspan:1,fixed:false,style:Object.assign({},c.style,{bold:false,size:Math.min(8,c.style.size||6.5)})});})});
  const append=label=>{serial++;t.rows.push(extra(label));};
  // Retain the original grouped annotation, and give its remaining unused ways
  // their own visible rows. Never replace an existing cell or reading.
  if(suffix==='t11'&&r.id.startsWith('pl-')&&r.seedVersion===220){
   for(let i=t.rows.length-1;i>0;i--){const label=t.rows[i].cells.find(c=>c.col===0)?.text||'',m=label.trim().match(/^(\d+)\s*[- ]?\s*SPARE$/i);if(!m)continue;const n=Math.min(12,Number(m[1]));const added=[];for(let j=1;j<n;j++){serial++;added.push(extra());}t.rows.splice(i+1,0,...added);}
  }
  if(r.id==='msb-1'&&suffix==='t6'){
   const names=t.rows.map(row=>(row.cells.find(c=>c.col===0)?.text||'').replace(/\s+/g,' ').toUpperCase());
   const place=(label,test,before=false)=>{const at=t.rows.findIndex(row=>test((row.cells.find(c=>c.col===0)?.text||'').toUpperCase()));serial++;t.rows.splice(at<0?t.rows.length:at+(before?0:1),0,extra(label));};
   if(!names.some(n=>/MAIN INCOMING NO\.? ?0?2/.test(n)))place('Main Incoming No. 02',n=>n.includes('BEFORE KWH'),true);
   if(!names.some(n=>n.includes('AFTER KWH')))place('After KWH Meter',n=>n.includes('BEFORE KWH'));
   const count=names.filter(n=>n==='UNMETERED BUSBAR').length;for(let n=count;n<2;n++)place('Unmetered Busbar',n=>n.includes('AFTER KWH'));
  }
  while(t.rows.length<min)append('');
 }
 r.visibleSourceRowsVersion=222;return r;
}
function preparedReport(id,block,zone){const ready=base.blockReports?.[String(block)]?.[id];return restoreSourceRows(ready?clone(ready):String(block)==='564'?sampleReport(template(id),block,zone):blankReport(template(id),block,zone));}
function fillSheets(){const old=$('etrSheet').value;$('etrSheet').innerHTML=sheetIds($('etrBlock').value).map((id,i)=>`<option value="${id}">${i+1}. ${escape((base.blockReports?.[$('etrBlock').value]?.[id]||template(id)).name)}</option>`).join('');if(sheetIds($('etrBlock').value).includes(old))$('etrSheet').value=old;}
function reportShape(r){const st=s=>[s?.size??null,!!s?.bold,!!s?.underline,s?.align||'left'];return[r.id,String(r.block),r.items.map(i=>i.type==='p'?['p',i.id,i.text,i.left,i.right,i.height,st(i.style)]:['table',i.id,i.columns,i.left,i.rows.map(row=>[row.height,row.cells.map(c=>[c.id,c.text,c.col,c.span,c.merge||'',c.rowspan||1,st(c.style)])])])];}
function isUnfilled565(r){
 if(String(r.block)!=='565'||['earthing','msb-1'].includes(r.id)||r.seedVersion)return false;
 const refs=base.blank565Values?.[r.id];if(!refs)return false;
 const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
 for(const item of r.items){
  if(item.type==='p'){if(!(refs.texts['p:'+item.id]||['']).includes(norm(item.text)))return false;continue;}
  if(!refs.tables.includes(item.id))return false;
  for(const row of item.rows)for(const c of row.cells){const known=refs.texts['c:'+c.id];if(known){if(!known.includes(norm(c.text)))return false;}else if(norm(c.text)||!c.id.includes('-visible222-'))return false;}
 }
 return true;
}
function fillUnfilled565(r){
 const ready=preparedReport(r.id,'565',r.zone);ready.preparedFromUntouchedBlank=true;
 // Keep existing cell formatting and user-added empty ways. Only blank report
 // content adopts the source data; filled Earthing/MSB1 are excluded above.
 for(const t of ready.items.filter(i=>i.type==='table')){
  const old=r.items.find(i=>i.id===t.id);if(!old)continue;
  t.rows.forEach((row,ri)=>row.cells.forEach(c=>{const oldc=old.rows[ri]?.cells.find(n=>n.col===c.col);if(oldc)c.style=clone(oldc.style);}));
 }
 ready.blankRecoveryVersion=223;return ready;
}
async function resolvedReport(saved,id,block,zone){
 if(!saved?.payload)return preparedReport(id,block,zone);
 const r=await decryptPayload(saved.payload,secureSessionKey);
 if(r.id!==id||String(r.block)!==String(block))throw new Error('Saved report does not match the selected block/sheet.');
 if(String(block)==='565'&&['earthing','msb-1'].includes(id))return r;
 if(String(block)==='565'&&/^pl-/.test(id)&&!r.boxRecovery224){restoreBoxes(r);r.boxRecovery224=true;return r;}
 if(isUnfilled565(r))return fillUnfilled565(r);
 const known=base.legacyBlankHashes?.[String(block)]?.[id];
 if(known?.length&&base.blockReports?.[String(block)]?.[id]){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(reportShape(r))));
  const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  if(known.includes(hash)){
   const ready=preparedReport(id,block,zone);ready.preparedFromUntouchedBlank=true;
   // Do not write during migration. The original encrypted draft remains intact
   // until the user saves/edits. Any changed text, style or structure excludes it.
   return ready;
  }
 }
 return r;
}
async function blockReports(){
 await flush();const block=report.block,zone=report.zone,active=clone(report),result=[];
 for(const id of sheetIds(block)){if(id===active.id){result.push(active);continue;}const saved=await readReport(key(block,id));const r=await resolvedReport(saved,id,block,zone);repairForm(r);restoreSourceRows(r);result.push(r);}
 return result;
}
function sampleReport(t,block,zone){const r=clone(t);r.block=String(block);r.zone=String(zone);return r;}
async function readReport(k){
 const db=await photoDb();return new Promise((resolve,reject)=>{const tx=db.transaction('meta','readonly'),req=tx.objectStore('meta').get(k);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close();});
}
function markChanged(){revision++;hasSaved=true;message('Saving…');clearTimeout(timer);timer=setTimeout(()=>flush().catch(()=>{}),350);}
async function flush(){
 clearTimeout(timer);if(!report||revision===savedRevision)return saveChain;
 const snapshot=clone(report),k=currentKey,rev=revision;
 // Capture the key at enqueue time; never write report text to resident state or plaintext localStorage.
 const session=typeof secureSessionKey!=='undefined'?secureSessionKey:null;
 if(!session)throw new Error('Unlock the app before saving this report.');
 snapshot.updatedAt=new Date().toISOString();
 const work=saveChain.catch(()=>{}).then(async()=>{const payload=await encryptPayload(snapshot,session);await photoDbPut('meta',{key:k,kind:'ELU_ELECTRICAL_TEST_REPORT',version:1,payload,updatedAt:snapshot.updatedAt});if(currentKey===k){savedRevision=Math.max(savedRevision,rev);if(revision===rev)message('Saved · '+snapshot.updatedAt.slice(11,16)+' UTC');}});
 saveChain=work;try{await work;}catch(e){message('Save failed. Keep this page open and press Save again. '+e.message,true);throw e;}
}
async function load(){
 const serial=++loadSerial,block=$('etrBlock').value,sheet=$('etrSheet').value;
 if(!block||!sheet)return;
 loading=true;
 try{await flush();const k=key(block,sheet),saved=await readReport(k);if(serial!==loadSerial)return;
  report=await resolvedReport(saved,sheet,block,$('etrZone').value);hasSaved=!!saved?.payload&&!report.preparedFromUntouchedBlank;
  if(serial!==loadSerial)return;repairForm(report);restoreSourceRows(report);currentKey=k;revision=savedRevision=0;selectedTable='';undoStack=[];redoStack=[];mergeStart=null;renderPaper();message(report.preparedFromUntouchedBlank?'Prepared data loaded for this previously untouched blank sheet. Your edited sheets are preserved. Press Save to keep this sheet.':hasSaved?'Saved report loaded.':'Prepared/new report · click a cell to type. Press Save to keep this sheet.');
 }catch(e){message('Could not load this sheet: '+e.message,true);}finally{if(serial===loadSerial)loading=false;}
}
const $=id=>host.querySelector('#'+id);
function controls(){host.innerHTML=`<article class="panel etr-panel">
 <div class="etr-controls"><label>Zone<select id="etrZone">${Object.keys(ZONE_BLOCKS).map(z=>`<option value="${z}">Zone ${z}</option>`).join('')}</select></label><label>Block<select id="etrBlock"></select></label><label class="etr-sheet-label">Edit sheet<select id="etrSheet">${base.templates.map((t,i)=>`<option value="${t.id}">${i+1}. ${escape(t.name)}</option>`).join('')}</select></label>
 <button type="button" class="primary-btn" id="etrSave">Save</button><button type="button" class="secondary-btn" id="etrPrepared">Use prepared sheet</button><button type="button" class="primary-btn" id="etrWord">Download block Word</button><button type="button" class="primary-btn" id="etrPdf">Download block PDF</button><button type="button" class="secondary-btn" id="etrPrint">Print all 10 sheets</button></div>
 <p id="etrMessage" role="status" aria-live="polite">Choose a block and sheet.</p>
 <div class="etr-editbar"><label>Selected table<select id="etrTables"></select></label><label>Alignment<select id="etrAlign"><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label><label>Font size<select id="etrFont"><option value="6">6 pt</option><option value="6.5">6.5 pt</option><option value="7">7 pt</option><option value="7.5">7.5 pt</option><option value="8">8 pt</option><option value="9">9 pt</option><option value="10">10 pt</option><option value="11">11 pt</option><option value="12">12 pt</option></select></label><label>Apply to<select id="etrScope"><option value="cell">Selected cell</option><option value="row">Selected row</option><option value="table">Whole table</option></select></label><button type="button" id="etrUndo">Undo</button><button type="button" id="etrRedo">Redo</button><button type="button" id="etrRestoreBoxes">Restore missing boxes</button><button type="button" id="etrMergeStart">1. Select first cell</button><button type="button" id="etrMergeEnd">2. Merge with selected cell</button><button type="button" id="etrSplit">Split cell</button><button type="button" id="etrAddRow">+ Row below</button><button type="button" id="etrAddCol">+ Column</button><button type="button" id="etrDeleteRow">Remove row</button><button type="button" id="etrDeleteCol">Remove last column</button><button type="button" id="etrDeleteTable">Remove table</button>
 <details><summary>+ Extra table</summary><div class="etr-add-table"><label>Rows<input id="etrNewRows" type="number" min="1" max="50" value="4"></label><label>Columns<input id="etrNewCols" type="number" min="1" max="15" value="4"></label><button type="button" id="etrAddTable">Insert after selected table</button></div></details></div>
 <p class="etr-hint">One block download contains all 10 sheets in order, one A4 page per sheet. Undo/Redo works during this sheet session. Restore missing boxes repairs earlier deletions and keeps existing readings. To merge: click first cell, press 1, click its neighbour, press 2. Added tables print with the report.</p>
 <div class="etr-workspace"><div id="etrPaper" class="etr-paper" aria-label="Editable test report"></div></div></article>`;
 $('etrZone').onchange=async()=>{try{await flush();fillBlocks();await load();}catch(e){message(e.message,true);}};
 $('etrBlock').onchange=()=>{fillSheets();return load();};$('etrSheet').onchange=load;
 $('etrSave').onclick=()=>run(async()=>{if(revision===savedRevision)revision++;await flush();message('Report saved.');});
 $('etrPrepared').onclick=()=>run(async()=>{if(!base.blockReports?.[report.block]?.[report.id])throw new Error('No prepared source data for this block.');if(!confirm('Replace ONLY this editable report sheet with the prepared source values? Saved report edits on this sheet will be replaced. Resident records, photos and statuses are untouched.'))return;remember();report=preparedReport(report.id,report.block,report.zone);markChanged();renderPaper();await flush();message('Prepared source data loaded for this sheet.');});
 $('etrWord').onclick=()=>run(()=>downloadWord());$('etrPdf').onclick=()=>run(()=>downloadPdf());$('etrPrint').onclick=()=>run(()=>printReport());
 $('etrAlign').onchange=()=>formatSelection('align',$('etrAlign').value);$('etrFont').onchange=()=>formatSelection('size',Number($('etrFont').value));
 $('etrTables').onchange=()=>{selectedTable=$('etrTables').value;selectedRow=0;selectedColumn=0;highlight();};
 $('etrUndo').onclick=()=>historyMove(false);$('etrRedo').onclick=()=>historyMove(true);
 $('etrRestoreBoxes').onclick=()=>editBoxes('restore');$('etrMergeStart').onclick=()=>{mergeStart={table:selectedTable,row:selectedRow,col:selectedColumn};message('First cell selected. Click its neighbour, then press 2. Merge with selected cell.');};$('etrMergeEnd').onclick=()=>editBoxes('merge');$('etrSplit').onclick=()=>editBoxes('split');
 $('etrAddRow').onclick=()=>changeStructure('row');$('etrAddCol').onclick=()=>changeStructure('column');$('etrDeleteRow').onclick=()=>changeStructure('removeRow');$('etrDeleteCol').onclick=()=>changeStructure('removeColumn');$('etrDeleteTable').onclick=()=>changeStructure('removeTable');$('etrAddTable').onclick=()=>changeStructure('table');
 $('etrPaper').addEventListener('focusin',e=>{const t=e.target.closest('[data-table]');if(t){selectedTable=t.dataset.table;selectedRow=Number(e.target.dataset.row||0);selectedColumn=Number(e.target.dataset.col||0);$('etrTables').value=selectedTable;const c=report?.items.find(t=>t.id===selectedTable)?.rows[selectedRow]?.cells.find(c=>c.col===selectedColumn);if(c){$('etrAlign').value=c.style.align||'left';$('etrFont').value=String(c.style.size||6.5);}highlight();}});
 $('etrPaper').addEventListener('beforeinput',()=>{if(report&&!loading)remember();});
 $('etrPaper').addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();historyMove(e.key.toLowerCase()==='y'||e.shiftKey);}});
 $('etrPaper').addEventListener('input',e=>{const el=e.target.closest('[data-edit]');if(!el||!report)return;const txt=el.innerText.replace(/\r/g,'');
  if(el.dataset.type==='p')report.items.find(i=>i.id===el.dataset.edit).text=txt;
  else{const t=report.items.find(i=>i.id===el.dataset.table),c=t?.rows[Number(el.dataset.row)]?.cells.find(c=>c.id===el.dataset.edit);if(c)c.text=txt;}
  markChanged();
 });
 $('etrPaper').addEventListener('paste',e=>{if(!e.target.closest('[data-edit]'))return;e.preventDefault();const text=e.clipboardData.getData('text/plain');document.execCommand('insertText',false,text);});
 fillBlocks();
}
function fillBlocks(){const old=$('etrBlock').value;$('etrBlock').innerHTML=ZONE_BLOCKS[$('etrZone').value].map(b=>`<option value="${b}">Blk ${b}</option>`).join('');if(ZONE_BLOCKS[$('etrZone').value].map(String).includes(old))$('etrBlock').value=old;fillSheets();}
async function run(fn){if(loading){message('Please wait for the selected sheet to finish loading.');return;}if(busy)return;busy=true;try{await fn();}catch(e){console.error('Electrical report',e);message(e.message,true);}finally{busy=false;}}
function borderCSS(b){return b&&!['nil','none'].includes(b.val)?`${b.size||.5}pt solid #${b.color==='auto'?'000000':b.color||'000000'}`:'none';}
function edge(table,cell,side,ri){return cell.borders?.[side]||table.borders?.[side]||table.borders?.[(side==='left'||side==='right')?'insideV':'insideH'];}
function cellStyle(t,c,ri){return `font-size:${c.style.size||7}pt;font-weight:${c.style.bold?'bold':'normal'};text-align:${c.style.align||'center'};text-decoration:${c.style.underline?'underline':'none'};`+['top','right','bottom','left'].map(s=>`border-${s}:${borderCSS(edge(t,c,s,ri))};`).join('');}
function renderPaper(){if(!report)return;const paper=$('etrPaper');paper.replaceChildren();
 for(const item of report.items){
  if(item.type==='p'){
   const p=document.createElement('div');p.className='etr-paragraph';p.style.cssText=`min-height:${Math.max(.1,item.height)}pt;margin-left:${item.left}pt;margin-right:${item.right}pt;font-size:${item.style.size}pt;font-weight:${item.style.bold?'bold':'normal'};text-align:${item.style.align};text-decoration:${item.style.underline?'underline':'none'};`;
   if(item.text.trim()){p.contentEditable='true';p.dataset.edit=item.id;p.dataset.type='p';p.spellcheck=false;p.textContent=item.text;}
   paper.append(p);continue;
  }
  const table=document.createElement('table');table.className='etr-table';table.dataset.table=item.id;table.style.cssText=`width:${item.columns.reduce((s,v)=>s+v,0)}pt;margin-left:${item.left}pt;`;
  const cg=document.createElement('colgroup');item.columns.forEach(w=>{const c=document.createElement('col');c.style.width=w+'pt';cg.append(c);});table.append(cg);
  item.rows.forEach((row,ri)=>{const tr=document.createElement('tr');tr.style.height=row.height+'pt';
   row.cells.forEach(c=>{if(c.merge==='continue')return;const td=document.createElement('td');td.colSpan=c.span;td.rowSpan=c.rowspan||1;td.style.cssText=cellStyle(item,c,ri);td.contentEditable='true';td.spellcheck=false;td.dataset.edit=c.id;td.dataset.table=item.id;td.dataset.row=ri;td.dataset.col=c.col;td.textContent=c.text;tr.append(td);});table.append(tr);
  });paper.append(table);
 }
 const tables=report.items.filter(i=>i.type==='table');$('etrTables').innerHTML=tables.map((t,i)=>`<option value="${t.id}">Table ${i+1}</option>`).join('');if(!tables.some(t=>t.id===selectedTable))selectedTable=tables[0]?.id||'';$('etrTables').value=selectedTable;highlight();
}
function highlight(){host.querySelectorAll('.etr-table').forEach(t=>t.classList.toggle('etr-selected',t.dataset.table===selectedTable));}

function formatSelection(property,value){
 const t=report?.items.find(t=>t.id===selectedTable);if(!t)return;
 remember();const scope=$('etrScope').value;
 t.rows.forEach((row,ri)=>row.cells.forEach(c=>{if(scope==='table'||(ri===selectedRow&&(scope==='row'||c.col===selectedColumn)))c.style[property]=value;}));
 markChanged();renderPaper();
}
function freshCell(col,text='',span=1){return{id:'cell-'+uuid(),text,original:'',xml:'',col,span,merge:'',rowspan:1,style:{size:6.5,align:col===0?'left':'center'},borders:{}};}
function changeStructure(action){try{
 if(!report||loading)return;const before=clone(report);const t=report.items.find(i=>i.id===selectedTable),index=report.items.indexOf(t);
 if(action==='table'){
  const nr=Number($('etrNewRows').value),nc=Number($('etrNewCols').value);if(!Number.isInteger(nr)||nr<1||nr>50||!Number.isInteger(nc)||nc<1||nc>15)throw new Error('Choose 1–50 rows and 1–15 columns.');
  const nt={type:'table',id:'table-'+uuid(),columns:Array(nc).fill(527/nc),left:34,borders:Object.fromEntries(['top','left','bottom','right','insideH','insideV'].map(s=>[s,{val:'single',color:'000000',size:.5}])),xmlProps:'',rows:Array.from({length:nr},(_,ri)=>({height:20,xmlProps:'',cells:Array.from({length:nc},(_,ci)=>freshCell(ci))}))};
  report.items.splice(index>=0?index+1:report.items.length,0,{type:'p',id:'space-'+uuid(),text:'',original:'',height:10,left:0,right:0,style:{size:7}},nt);selectedTable=nt.id;selectedRow=0;selectedColumn=0;
 }else{
  if(!t)throw new Error('Select a table first.');
  if(action==='row'){
   const at=Math.min(selectedRow+1,t.rows.length),prev=t.rows[Math.min(selectedRow,t.rows.length-1)];
   // Keep merged header groups intact: insert below the complete group, never inside it.
   const ends=prev.cells.map(c=>selectedRow+(c.rowspan||1));const pos=Math.max(at,...ends);
   const cells=Array.from({length:t.columns.length},(_,ci)=>Object.assign(freshCell(ci),{style:clone(prev.cells.find(c=>c.col===ci)?.style||{size:6.5,align:ci===0?'left':'center'})}));t.rows.splice(pos,0,{height:Math.max(15,prev.height),xmlProps:'',cells});selectedRow=pos;
  }
  if(action==='column'){
   const n=t.columns.length;if(n>=15)throw new Error('This table already has 15 columns.');const total=t.columns.reduce((a,b)=>a+b,0);t.columns=t.columns.map(w=>w*n/(n+1));t.columns.push(total/(n+1));
   t.rows.forEach(r=>{if(r.cells.length===1&&r.cells[0].span===n)r.cells[0].span++;else r.cells.push(freshCell(n));});
  }
  if(action==='removeRow'){
   if(t.rows.length<=1)throw new Error('Keep at least one row.');const r=t.rows[selectedRow];if(!r)return;
   if(r.cells.some(c=>c.merge||c.rowspan>1))throw new Error('This row is part of a merged header. Select a normal data row.');
   if(!confirm('Remove this row from this report?'))return;t.rows.splice(selectedRow,1);selectedRow=Math.max(0,selectedRow-1);
  }
  if(action==='removeColumn'){
   const n=t.columns.length;if(n<=1)throw new Error('Keep at least one column.');if(!confirm('Remove the last column from this report?'))return;
   t.rows.forEach(r=>{const c=r.cells.find(c=>c.col+c.span===n);if(c){if(c.span>1)c.span--;else r.cells.splice(r.cells.indexOf(c),1);}});const total=t.columns.reduce((a,b)=>a+b,0),old=t.columns.pop();t.columns=t.columns.map(w=>w*total/(total-old));
  }
  if(action==='removeTable'){if(!confirm('Remove the selected table from this report?'))return;report.items.splice(index,1);selectedTable='';}
 }
 if(JSON.stringify(before)===JSON.stringify(report))return;remember(before);markChanged();renderPaper();
 }catch(e){message(e.message,true);}}

function remember(snapshot=report){undoStack.push(clone(snapshot));if(undoStack.length>80)undoStack.shift();redoStack=[];}
function historyMove(redo){if(!report||loading)return;const from=redo?redoStack:undoStack,to=redo?undoStack:redoStack;if(!from.length){message('No '+(redo?'redo':'undo')+' available in this sheet session. Use Restore missing boxes for earlier deletions.');return;}to.push(clone(report));report=from.pop();mergeStart=null;markChanged();renderPaper();}
function restoreBoxes(r,tableId){
 const source=preparedReport(r.id,r.block,r.zone);let restored=0;
 for(const original of source.items.filter(i=>i.type==='table'&&(!tableId||i.id===tableId))){
  const current=r.items.find(i=>i.id===original.id);
  if(!current){const sourceIndex=source.items.indexOf(original),next=source.items.slice(sourceIndex+1).find(i=>r.items.some(x=>x.id===i.id)),at=next?r.items.findIndex(x=>x.id===next.id):r.items.length;r.items.splice(at,0,clone(original));restored++;continue;}
  const existing=new Map(current.rows.flatMap(row=>row.cells).map(c=>[c.id,c]));
  const originalIds=new Set(original.rows.flatMap(row=>row.cells).map(c=>c.id));
  const extras=current.rows.filter(row=>row.cells.every(c=>!originalIds.has(c.id)));
  const rebuilt=clone(original);rebuilt.rows.forEach(row=>row.cells.forEach(c=>{const saved=existing.get(c.id);if(saved){c.text=saved.text;c.style=clone(saved.style);}else restored++;}));
  rebuilt.rows.push(...clone(extras));Object.assign(current,rebuilt);
 }
 return restored;
}
function editBoxes(action){try{
 if(!report||loading)return;const before=clone(report),t=report.items.find(i=>i.id===selectedTable),row=t?.rows[selectedRow],c=row?.cells.find(c=>c.col===selectedColumn);
 if(action==='restore'){restoreBoxes(report);report.boxRecovery224=true;}
 else{
  if(!c||c.merge==='continue')throw Error('Click a visible cell first.');
  if(action==='split'){
   if((c.rowspan||1)>1)throw Error('Select a horizontally merged cell to split. Undo reverses a vertical merge.');
   if(c.span<=1)throw Error('This cell is already a single box.');
   const end=c.col+c.span;c.span=1;c.xml='';c.merge='';for(let col=c.col+1;col<end;col++)row.cells.push(Object.assign(freshCell(col),{style:clone(c.style),borders:clone(c.borders||{})}));row.cells.sort((a,b)=>a.col-b.col);
  }else{
   if(!mergeStart||mergeStart.table!==t.id)throw Error('Select the first cell with button 1, then click its neighbour.');
   const a=t.rows[mergeStart.row]?.cells.find(x=>x.col===mergeStart.col),ar=mergeStart.row,br=selectedRow;
   if(!a||a===c||a.merge||c.merge||(a.rowspan||1)>1||(c.rowspan||1)>1)throw Error('Choose two adjacent cells without an existing vertical merge.');
   if(ar===br&&(a.col+a.span===c.col||c.col+c.span===a.col)){
    const left=a.col<c.col?a:c,right=left===a?c:a;left.text=[left.text,right.text].filter(Boolean).join('\n');left.span+=right.span;left.xml='';row.cells.splice(row.cells.indexOf(right),1);selectedColumn=left.col;
   }else if(Math.abs(ar-br)===1&&a.col===c.col&&a.span===c.span){
    const top=ar<br?a:c,bottom=top===a?c:a;top.text=[top.text,bottom.text].filter(Boolean).join('\n');top.merge='restart';top.rowspan=2;bottom.text='';bottom.merge='continue';bottom.rowspan=1;selectedRow=Math.min(ar,br);
   }else throw Error('Cells must share an edge and have matching height or width.');
   mergeStart=null;
  }
 }
 remember(before);markChanged();renderPaper();
 }catch(e){message(e.message,true);}}
function replaceParagraphText(node,text){
 const p=node,pr=children(p,'pPr')[0],firstRun=elements(p,'r')[0],rp=firstRun&&children(firstRun,'rPr')[0];
 for(const n of Array.from(p.children))if(n!==pr)p.removeChild(n);
 const run=xmlEl(p.ownerDocument,'r');if(rp)run.append(rp.cloneNode(true));String(text).split('\n').forEach((line,i)=>{if(i)run.append(xmlEl(p.ownerDocument,'br'));const t=xmlEl(p.ownerDocument,'t');t.setAttribute('xml:space','preserve');t.textContent=line;run.append(t);});p.append(run);return p;
}
function cellXML(c,width){
 let doc,node;if(c.xml){doc=parse(c.xml);node=doc.documentElement;}else{doc=parse(`<w:tc xmlns:w="${W}"><w:tcPr/><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="14"/></w:rPr></w:r></w:p></w:tc>`);node=doc.documentElement;}
 const pr=children(node,'tcPr')[0]||node.insertBefore(xmlEl(doc,'tcPr'),node.firstChild);
 for(const tag of ['tcW','gridSpan','vMerge'])for(const n of children(pr,tag))n.remove();pr.append(xmlEl(doc,'tcW',{w:Math.round(width*20),type:'dxa'}));if(c.span>1)pr.append(xmlEl(doc,'gridSpan',{val:c.span}));if(c.merge)pr.append(xmlEl(doc,'vMerge',c.merge==='restart'?{val:'restart'}:{}));
 if(c.text!==c.original||!c.xml){let p=children(node,'p')[0];if(!p){p=xmlEl(doc,'p');node.append(p);}replaceParagraphText(p,c.text);for(const n of children(node,'p').slice(1))n.remove();}
 for(const p of children(node,'p')){
 let pp=children(p,'pPr')[0];if(!pp){pp=xmlEl(doc,'pPr');p.insertBefore(pp,p.firstChild);}for(const n of children(pp,'jc'))n.remove();pp.append(xmlEl(doc,'jc',{val:c.style.align||'left'}));
 for(const r of children(p,'r')){let rp=children(r,'rPr')[0];if(!rp){rp=xmlEl(doc,'rPr');r.insertBefore(rp,r.firstChild);}for(const n of children(rp,'sz'))n.remove();rp.append(xmlEl(doc,'sz',{val:Math.round((c.style.size||6.5)*2)}));}
 }
 return serialize(node);
}
function tableXML(t){
 const pr=t.xmlProps||`<w:tblPr xmlns:w="${W}"><w:tblW w:w="0" w:type="auto"/><w:tblInd w:w="${Math.round(t.left*20)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(s=>`<w:${s} w:val="single" w:sz="4" w:color="000000"/>`).join('')}</w:tblBorders></w:tblPr>`;
 return `<w:tbl xmlns:w="${W}">${pr}<w:tblGrid>${t.columns.map(w=>`<w:gridCol w:w="${Math.round(w*20)}"/>`).join('')}</w:tblGrid>${t.rows.map(row=>`<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${Math.round(row.height*20)}" w:hRule="${row.xmlProps&&!row.cells.some(c=>c.text!==c.original)?'exact':'atLeast'}"/></w:trPr>${row.cells.map(c=>cellXML(c,t.columns.slice(c.col,c.col+c.span).reduce((a,b)=>a+b,0))).join('')}</w:tr>`).join('')}</w:tbl>`;
}
function paragraphXML(i){if(i.xml){const p=parse(i.xml).documentElement;if(i.text!==i.original)replaceParagraphText(p,i.text);let pp=children(p,'pPr')[0];if(!pp){pp=xmlEl(p.ownerDocument,'pPr');p.insertBefore(pp,p.firstChild);}for(const n of children(pp,'jc'))n.remove();pp.append(xmlEl(p.ownerDocument,'jc',{val:i.style.align||'left'}));return serialize(p);}return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.round(i.height*20)}" w:lineRule="exact"/></w:pPr></w:p>`;}
async function wordBlob(r=report){
 const reports=Array.isArray(r)?r:[r],zip=new JSZip(),body=reports.map(r=>r.items.map(i=>i.type==='table'?tableXML(i):paragraphXML(i)).join('')).join('<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="2" w:lineRule="exact"/></w:pPr></w:p>'),section=base.section;
 zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
 zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 zip.file('word/_rels/document.xml.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
 zip.file('word/styles.xml',base.styles);zip.file('word/document.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}"><w:body>${body}<w:p><w:pPr><w:spacing w:line="2" w:lineRule="exact"/></w:pPr></w:p>${section}</w:body></w:document>`);
 return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:mime});
}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
const fileName=(ext)=>`ELU_Blk${report.block}_${report.id}.${ext}`;
async function downloadWord(){const rs=await blockReports();download(await wordBlob(rs),`ELU_Blk${rs[0].block}_All_10_Sheets.docx`);message('One editable Word file downloaded · all 10 sheets · Blk '+rs[0].block);}
function safePdfText(s){return String(s??'').replace(/\u00a0/g,' ').replace(/[–—−]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/Ω/g,'Ohm').replace(/\t/g,'    ');}
function wrapped(text,width,font,size){
 const lines=[];for(const line of safePdfText(text).split('\n')){if(!line){lines.push('');continue;}let current='';for(const ch of line){if(current&&font.widthOfTextAtSize(current+ch,size)>Math.max(1,width-3)){lines.push(current);current=ch;}else current+=ch;}lines.push(current);}return lines;
}
async function pdfBytes(r=report){
 const {PDFDocument,StandardFonts,rgb}=PDFLib,doc=await PDFDocument.create(),regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const width=base.page.width,height=base.page.height,black=rgb(0,0,0);let page=doc.addPage([width,height]),y=0;
 const next=()=>{page=doc.addPage([width,height]);y=34;};
 const text=(value,x,top,w,h,st={})=>{let size=Math.max(4.5,st.size||7),font=st.bold?bold:regular,lines=wrapped(value,w,font,size);while(lines.length*size*1.12>h-.5&&size>4.6){size-=.2;lines=wrapped(value,w,font,size);}const lineH=size*1.12,start=top+Math.max(0,(h-lines.length*lineH)/2);
  lines.forEach((s,i)=>{if(!s)return;const tw=font.widthOfTextAtSize(s,size),xx=st.align==='left'?x+1:st.align==='right'?x+w-tw-1:x+(w-tw)/2,yy=height-start-i*lineH-size*.88;page.drawText(s,{x:xx,y:yy,size,font,color:black});if(st.underline)page.drawLine({start:{x:xx,y:yy-1},end:{x:xx+tw,y:yy-1},thickness:.4,color:black});});
 };
 const line=(x1,y1,x2,y2,b)=>{if(!b||['nil','none'].includes(b.val)||b.color==='FFFFFF')return;page.drawLine({start:{x:x1,y:height-y1},end:{x:x2,y:height-y2},thickness:b.size||.5,color:black});};
 for(const item of r.items){
  if(item.type==='p'){
   if(!item.text.trim()){y+=item.height;continue;}let h=Math.max(item.height,wrapped(item.text,width-item.left-item.right,item.style.bold?bold:regular,item.style.size||7).length*(item.style.size||7)*1.1);
   if(y+h>height-30)next();text(item.text,item.left,y,width-item.left-item.right,h,item.style);y+=h;continue;
  }
  const rows=item.rows,heights=rows.map(row=>Math.max(row.height,...row.cells.filter(c=>c.merge!=='continue'&&c.rowspan===1).map(c=>wrapped(c.text,item.columns.slice(c.col,c.col+c.span).reduce((a,b)=>a+b,0),c.style.bold?bold:regular,c.style.size||7).length*(c.style.size||7)*1.12+1)));
  // Merged cells are kept together across a page boundary.
  for(let ri=0;ri<rows.length;){let groupEnd=ri+1;for(let n=ri;n<groupEnd;n++)for(const c of rows[n].cells)groupEnd=Math.max(groupEnd,Math.min(rows.length,n+(c.rowspan||1)));
   const groupH=heights.slice(ri,groupEnd).reduce((a,b)=>a+b,0);if(y+groupH>height-30&&y>35)next();
   if(groupH>height-64)throw new Error('A merged table group is too tall. Use fewer rows or shorter text.');
   for(let rowI=ri;rowI<groupEnd;rowI++){
    for(const c of rows[rowI].cells){if(c.merge==='continue')continue;const x=item.left+item.columns.slice(0,c.col).reduce((a,b)=>a+b,0),w=item.columns.slice(c.col,c.col+c.span).reduce((a,b)=>a+b,0),h=heights.slice(rowI,rowI+(c.rowspan||1)).reduce((a,b)=>a+b,0);
     line(x,y,x+w,y,edge(item,c,'top',rowI));line(x,y+h,x+w,y+h,edge(item,c,'bottom',rowI));line(x,y,x,y+h,edge(item,c,'left',rowI));line(x+w,y,x+w,y+h,edge(item,c,'right',rowI));text(c.text,x,y,w,h,c.style);
    }y+=heights[rowI];
   }ri=groupEnd;
  }
 }
 return doc.save();
}
async function downloadPdf(){const rs=await blockReports();try{const data=await blockPdfBytes(rs);download(new Blob([data],{type:'application/pdf'}),`ELU_Blk${rs[0].block}_All_10_Sheets.pdf`);message('One PDF downloaded · all 10 sheets · Blk '+rs[0].block);}catch(e){if(/encode|WinAnsi/.test(e.message))throw new Error('Use Download block Word for non-Latin text, then save as PDF from Word. Your text is preserved.');throw e;}}
async function blockPdfBytes(reports){
 const out=await PDFLib.PDFDocument.create();
 for(const r of reports){const source=await PDFLib.PDFDocument.load(await pdfBytes(r));if(source.getPageCount()!==1)throw new Error(r.name+': content is longer than one A4 page. Shorten the added rows/text before downloading the block.');const [p]=await out.copyPages(source,[0]);out.addPage(p);}
 return out.save();
}
async function printReport(){
 const rs=await blockReports();let frame=document.getElementById('etrPrintFrame');if(frame)frame.remove();frame=document.createElement('iframe');frame.id='etrPrintFrame';frame.title='Electrical test report print';frame.style.cssText='position:fixed;left:-10000px;top:0;width:1px;height:1px';
 frame.onload=()=>{try{frame.contentWindow.focus();frame.contentWindow.print();}catch{message('Use Download PDF and open it to print.',true);}};
 try{const data=await blockPdfBytes(rs),url=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));frame.src=url;setTimeout(()=>URL.revokeObjectURL(url),300000);}
 catch(e){if(/encode|WinAnsi/.test(e.message))throw new Error('Use Download block Word for non-Latin text, then print all pages from Word.');throw e;}
 document.body.append(frame);
}
controls();
window.renderElectricalTestReport=()=>{if(!report)return load();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush().catch(()=>{});});
window.ELUElectricalTestReport={wordBlob,pdfBytes,blockPdfBytes,blockReports,preparedReport,resolvedReport,restoreBoxes,isUnfilled565,restoreSourceRows,reportShape,sheetIds,blankReport,sampleReport,flush,load,getReport:()=>clone(report),templateCount:base.templates.length};
})();

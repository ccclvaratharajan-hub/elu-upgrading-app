/* Page 10 Unit Test Report. Read-only against resident records; report edits stay in this screen. */
(() => {
  'use strict';
  const host = document.getElementById('unitTestReportHost');
  if (!host) return;
  const edits = new Map();
  let resultUrl = '', busy = false;
  const today = () => new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Singapore',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());
  const rows = block => getBlockUnits(Number(block)).slice().sort((a,b)=>Number(a.floor)-Number(b.floor)||Number(a.unit)-Number(b.unit)).map(u => {
    const status = currentUnitAppointmentState(u.key).status;
    const optout = status === 'D', noResponse = status === 'NR', pending = status === 'P', notApplicable = optout || noResponse || pending || status === 'CL';
    return {key:u.key, unit:unitDisplay(u.floor,u.unit), phase:'', optout, noResponse, pending, notApplicable,
      values:notApplicable ? ['N.A.','N.A.','N.A.','N.A.','N.A.'] : (edits.get(u.key)||['20','20','OK','N.A.','Pass']).slice()};
  });
  async function buildPdf(records, settings, printedDate = today()) {
    const {PDFDocument,StandardFonts,rgb} = PDFLib;
    const doc = await PDFDocument.create(), regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), symbol = await doc.embedFont(StandardFonts.Symbol);
    const gray=rgb(.91,.93,.95), black=rgb(0,0,0), W=595.28,H=841.89, left=34, width=W-68;
    if(!records.length)throw new Error('No units found for this block.');
    const page=doc.addPage([W,H]);
    const line=(x,y,x2,y2)=>page.drawLine({start:{x,y:H-y},end:{x:x2,y:H-y2},thickness:.45,color:black});
    const text=(value,x,y,w,h,size=7.4,isBold=false,align='center')=>{
      const font=isBold?bold:regular, lines=String(value??'').split('\n');
      for(let n=0;n<lines.length;n++){
        const runs=lines[n].split(/(Ω)/).map(value=>({value,font:value==='Ω'?symbol:font}));
        const measure=s=>runs.reduce((sum,r)=>sum+r.font.widthOfTextAtSize(r.value,s),0);
        let s=size;while(measure(s)>w-5&&s>4.4)s-=.2;
        let tx=align==='left'?x+3:x+(w-measure(s))/2;
        for(const r of runs){page.drawText(r.value,{x:tx,y:H-y-(h-lines.length*(size+1))/2-size-n*(size+1),size:s,font:r.font,color:black});tx+=r.font.widthOfTextAtSize(r.value,s);}
      }
    };
    const cell=(value,x,y,w,h,label=false,align='left',size=7.4)=>{
      page.drawRectangle({x,y:H-y-h,width:w,height:h,borderColor:black,borderWidth:.45,...(label?{color:gray}:{})});text(value,x,y,w,h,size,label,align);
    };
    text('UNIT TEST REPORT',left,32,width,16,11,true);line(W/2-65,47,W/2+65,47);
    let y=53;
    cell('Contract Title',left,y,96,23,true);
    cell('ELECTRICAL LOAD UPGRADING (ELU) TO BLOCKS 531-562 &\n564 - 569 PASIR RIS DRIVE 1 / STREET 51',left+96,y,250,23);
    cell('Block',left+346,y,90,23,true);cell(settings.block,left+436,y,width-436,23,false,'center');y+=23;
    const meta=[['Metering Cable Size',96,true],[settings.cable||'10 mm²',86,false],['Testing Date',79,true],[settings.testDate||'',85,false],['Room Type',90,true],[window.ELUFlatTypes?.blockType(settings.block)||settings.room||'',width-436,false]];
    let x=left;for(const [v,w,label] of meta){cell(v,x,y,w,13,label,label?'left':'center');x+=w;}y+=13;
    cell('Meterboard MCB/Isolator Rating & Type (Before & After PUB Meter)',left,y,260,13,true);
    cell(settings.mcb||'40A DP MCB M6 Type C / 40A DP MCB M6 Type B',left+260,y,width-260,13);y+=13;
    cell('Main Consumer Unit Make & Type',left,y,260,13,true);cell(settings.consumer||'N.A.',left+260,y,width-260,13);y+=13;
    for(const parts of [['Water Heater Pt = N.A. No(s).','DC Door Bell Pt = N.A. No(s).','15A S/S/O = N.A. No(s).'],['20A Isolator = N.A. No(s).','Lamp Points = N.A. No(s).','13A S/S/O = N.A. No(s).']]){
      parts.forEach((v,i)=>cell(v,left+i*width/3,y,width/3,12));y+=12;
    }
    const top=y+16, gap=11, half=(width-gap)/2, headerH=33;
    const rowCount=Math.ceil(records.length/2), footerGap=32, footerHeight=16, bottomMargin=34;
    // Use the remaining A4 height for the entire block, including the signature/date area.
    const availableRowsHeight=H-bottomMargin-footerHeight-footerGap-top-headerH;
    const rowH=Math.min(14,availableRowsHeight/rowCount), valueSize=Math.min(8,rowH-1.8);
    for(let side=0;side<2;side++){
      const x0=left+side*(half+gap), cols=[45,28,31,31,45,43,0];cols[6]=half-cols.slice(0,6).reduce((a,b)=>a+b,0);
      let cx=x0;
      const headers=['Unit No.','Phase','L-N','LN-E','Metering\nSeq./Pol./\nEarthing','RCCB\nTripping\n(30mA)','Result'];
      for(let j=0;j<7;j++){
        if(j===2){cell('Insulation\nResistance\n(MΩ)',cx,top,cols[2]+cols[3],24,true,'center',6);}
        if(j===2||j===3)cell(headers[j],cx,top+24,cols[j],9,true,'center',6);
        else cell(headers[j],cx,top,cols[j],headerH,true,'center',6);
        cx+=cols[j];
      }
      for(let r=0;r<rowCount;r++){
        const item=records[side*rowCount+r], vals=item?[item.unit,'',...((item.notApplicable||item.optout)?['N.A.','N.A.','N.A.','N.A.','N.A.']:item.values)]:['','','','','','',''];
        let xx=x0;vals.forEach((v,c)=>{cell(v,xx,top+headerH+r*rowH,cols[c],rowH,false,'center',valueSize);xx+=cols[c];});
      }
    }
    const footer=top+headerH+rowCount*rowH+footerGap;
    line(left,footer,left+227,footer);text('NAME & SIGNATURE OF PE',left,footer+2,227,14,8,true);
    line(left+300,footer,left+width,footer);text(printedDate,left+300,footer-14,width-300,13,8);text('DATE',left+300,footer+2,width-300,14,8,true);
    return doc.save();
  }
  window.ELUUnitTestReport={rows,buildPdf,today};
  host.innerHTML=`<article class="panel"><div class="unit-test-controls" style="display:flex;flex-wrap:wrap;gap:14px;align-items:end">
    <label>Zone <select id="unitTestZone"></select></label><label>Block <select id="unitTestBlock"></select></label>
    <label>Testing date <input id="unitTestDate" type="date"></label><label>Room type <input id="unitTestRoom" readonly placeholder="Select block"></label>
    <label>Metering cable size <input id="unitTestCable" value="10 mm²"></label>
    <button class="primary-btn" id="unitTestPreview" type="button">Preview PDF</button><button class="primary-btn" id="unitTestPrint" type="button">Print / Save PDF</button>
  </div><details style="margin-top:12px"><summary>Report details</summary><label>MCB / Isolator rating & type <input id="unitTestMCB" style="width:100%" value="40A DP MCB M6 Type C / 40A DP MCB M6 Type B"></label><label>Main consumer unit make & type <input id="unitTestConsumer" value="N.A."></label></details>
  <p id="unitTestMessage" role="status" aria-live="polite">Choose a block. Edit test values below before printing.</p>
  <div id="unitTestRows" style="overflow:auto;max-height:440px"></div>
  <div id="unitTestResult" hidden><p><a id="unitTestDownload" class="primary-btn">Download PDF</a> <a id="unitTestOpen" target="_blank" rel="noopener">Open PDF</a></p><iframe id="unitTestFrame" title="Unit Test Report PDF preview" style="width:100%;height:75vh;min-height:400px;background:white;border:1px solid #a9b9ca"></iframe></div></article>`;
  const $=id=>document.getElementById(id), z=$('unitTestZone'), b=$('unitTestBlock');
  z.innerHTML=Object.keys(ZONE_BLOCKS).map(n=>`<option value="${n}">Zone ${n}</option>`).join('');
  function clear(){ $('unitTestResult').hidden=true;$('unitTestFrame').removeAttribute('src');if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=''; }
  function refresh(){
    $('unitTestRoom').value = window.ELUFlatTypes?.blockType(b.value) || '';
    $('unitTestRoom').placeholder = b.value ? 'Unit-wise details pending' : 'Select block';
    $('unitTestRoom').title = window.ELUFlatTypes?.note(b.value) || '';
    clear();const records=rows(b.value), wrap=$('unitTestRows');wrap.replaceChildren();
    $('unitTestMessage').textContent=b.value?`${records.length} units · ${records.filter(r=>r.optout).length} opt-out · ${records.filter(r=>r.noResponse).length} NR · ${records.filter(r=>r.pending).length} pending (N.A.) · Phase blank · Footer date follows the print day.`:'Choose a block.';
    if(!b.value)return;
    const table=document.createElement('table');table.style.cssText='width:100%;background:white;border-collapse:collapse';
    const head=table.createTHead().insertRow();['Unit No.','Phase','L–N (MΩ)','LN–E (MΩ)','Metering Seq./Pol./Earthing','RCCB (30mA)','Result'].forEach(v=>{const th=document.createElement('th');th.textContent=v;head.append(th);});
    const body=table.createTBody();
    for(const r of records){const tr=body.insertRow();const unitCell=tr.insertCell();unitCell.textContent=r.unit;unitCell.style.cssText='white-space:nowrap;min-width:85px';tr.insertCell().textContent='';r.values.forEach((v,i)=>{const td=tr.insertCell();if(r.notApplicable){td.textContent='N.A.';return;}const input=document.createElement('input');input.value=v;input.setAttribute('aria-label',`${r.unit} ${head.cells[i+2].textContent}`);input.style.cssText='width:100%;min-width:54px;box-sizing:border-box';input.oninput=()=>{const values=(edits.get(r.key)||r.values).slice();values[i]=input.value;edits.set(r.key,values);clear();};td.append(input);});}
    wrap.append(table);
  }
  function blocks(){b.innerHTML='<option value="">Select block</option>'+(ZONE_BLOCKS[z.value]||[]).map(n=>`<option value="${n}">${n}</option>`).join('');refresh();}
  z.onchange=blocks;b.onchange=()=>{edits.clear();refresh();};blocks();
  for(const id of ['unitTestDate','unitTestRoom','unitTestCable','unitTestMCB','unitTestConsumer'])$(id).addEventListener('input',clear);
  async function generate(print=false){
    if(busy)return;if(!b.value){$('unitTestMessage').textContent='Choose a block first.';return;}
    busy=true;$('unitTestPreview').disabled=true;$('unitTestPrint').disabled=true;
    try{
      const date=$('unitTestDate').value;const testDate=date?date.split('-').reverse().join('/'):'';
      const data=await buildPdf(rows(b.value),{block:b.value,testDate,room:$('unitTestRoom').value,cable:$('unitTestCable').value,mcb:$('unitTestMCB').value,consumer:$('unitTestConsumer').value});
      clear();resultUrl=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));
      $('unitTestDownload').href=resultUrl;$('unitTestDownload').download=`ELU_Unit_Test_Report_Blk${b.value}_${today().split('/').reverse().join('-')}.pdf`;
      $('unitTestOpen').href=resultUrl;const frame=$('unitTestFrame');
      frame.onload=()=>{if(print){try{frame.contentWindow.focus();frame.contentWindow.print();}catch{$('unitTestMessage').textContent='Use Open PDF to print this report.';}}};
      frame.src=resultUrl;$('unitTestResult').hidden=false;
      $('unitTestMessage').textContent=`Block ${b.value} PDF ready · Footer date ${today()}`;
    }catch(e){$('unitTestMessage').textContent='Report could not be created: '+e.message;}
    finally{busy=false;$('unitTestPreview').disabled=false;$('unitTestPrint').disabled=false;}
  }
  $('unitTestPreview').onclick=()=>generate();$('unitTestPrint').onclick=()=>generate(true);
  window.renderUnitTestReport=refresh;
})();

/* V225 add-on loader: installs the new view beside the existing Unit Test Report. */
(() => {
 'use strict';
 if(document.getElementById('electricaltestreport'))return;
 const unit=document.getElementById('unittestreport'),nav=document.querySelector('.nav-item[data-view="unittestreport"]');
 if(!unit||!nav)return;
 document.title=document.title.replace(/V\d+(?=\s*$)/,'V225');
 const button=document.createElement('button');button.type='button';button.className='nav-item';button.dataset.view='electricaltestreport';
 button.innerHTML=(nav.querySelector('svg')?.outerHTML||'')+'<span>MSB / Electrical Test Reports</span>';nav.after(button);
 const section=document.createElement('section');section.className='view';section.id='electricaltestreport';
 section.innerHTML='<div class="report-hero"><div><h2>MSB / Electrical Test Reports <small>V225</small></h2><p>Blocks 564–569 prepared data · One Word / PDF per block · 10 continuous A4 pages</p></div><button type="button" class="secondary-btn" data-go="unittestreport">Unit Test Report</button></div><div id="electricalTestReportHost"><p>Loading electrical report sheets…</p></div>';unit.after(section);
 const open=document.createElement('button');open.type='button';open.className='primary-btn';open.dataset.go='electricaltestreport';open.textContent='MSB / Electrical Test Reports';unit.querySelector('.report-hero')?.append(open);
 const previousTitle=window.viewTitle,previousView=window.setView;
 window.viewTitle=function(view){return view==='electricaltestreport'?['MSB / Electrical Test Reports','One block file · 10 continuous A4 sheets']:previousTitle.apply(this,arguments);};
 let ready;
 window.setView=function(view){const result=previousView.apply(this,arguments);if(view==='electricaltestreport')Promise.resolve(ready).then(()=>window.renderElectricalTestReport?.());return result;};
 const css=document.createElement('link');css.rel='stylesheet';css.href='electrical-test-report.css?v=225';document.head.append(css);
 const script=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(new Error('The electrical report files did not load. Upload all five V225 files, then refresh.'));document.body.append(s);});
 ready=(async()=>{await script('electrical-test-templates.js?v=225');await script('electrical-test-report.js?v=225');if(section.classList.contains('active'))await window.renderElectricalTestReport?.();})();
 ready.catch(e=>{const p=document.createElement('p');p.textContent=e.message;document.getElementById('electricalTestReportHost').replaceChildren(p);});
})();

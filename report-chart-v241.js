/* ELU V241 — read-only report view and exports. No dataset or photo-store writes. */
(function(){
'use strict';
const W=1280,H=720,ASSET='report-bright-v238.jpg',C={ink:'#17394f',muted:'#405968',line:'#dae2e8',agree:'#009f70',d:'#f3b000',nr:'#f03662',neutral:'#cbd3da'};
const NAMES=['Opt-In','Opt-Out','NR'],COLORS=[C.agree,C.d,C.nr],TEXT_COLORS=['#08794f','#8c6000','#b82749'],KEYS=['agree','d','nr'];
let background;
const num=v=>Math.max(0,Number(v)||0),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function totals(rows){const t={total:0,agree:0,d:0,nr:0,closed:0};rows.forEach(r=>{t.total+=num(r.total);t.agree+=num(r.agree);t.d+=num(r.d);t.nr+=num(r.nr)+num(r.p);t.closed+=num(r.closed)});t.other=Math.max(0,t.total-t.agree-t.d-t.nr-t.closed);return t}
function groups(rows){const out=[];[...new Set(rows.map(r=>r.zone))].forEach(zone=>{const zr=rows.filter(r=>r.zone===zone);for(let i=0;i<zr.length;i+=8)out.push({zone,rows:zr.slice(i,i+8),zoneBlocks:zr.map(r=>Number(r.block)).filter(Number.isFinite),part:Math.floor(i/8)+1,parts:Math.ceil(zr.length/8)})});return out}

// Read the same current records used by buildReportRows. Never mutate app state.
function unitDetails(rows,opt={}){
 const source=Array.isArray(opt.unitRows)?opt.unitRows:(typeof unitsArray==='function'?unitsArray():null);
 const allowed=new Map(rows.map(r=>[String(r.block),r]));
 const result={available:Array.isArray(source),nr:[],d:[]};
 if(!source)return result;
 const seen=new Set();
 for(const u of source){
  const row=allowed.get(String(u.block));
  if(!row||(u.zone!=null&&Number(u.zone)!==Number(row.zone)))continue;
  const category=u.response==='D'?'d':u.response==='NR'||u.response==='P'?'nr':null;
  if(!category||!(category==='d'?num(row.d):num(row.nr)+num(row.p)))continue;
  const identity=[u.block,u.floor,u.unit].join('|');if(seen.has(identity))continue;seen.add(identity);
  result[category].push({block:Number(u.block),floor:num(u.floor),unit:String(u.unit),pending:u.response==='P',label:'#'+String(u.floor).padStart(2,'0')+'-'+String(u.unit).padStart(2,'0')+(u.response==='P'?' (P)':'')});
 }
 const compare=(a,b)=>a.block-b.block||a.floor-b.floor||a.unit.localeCompare(b.unit,undefined,{numeric:true});
 result.nr.sort(compare);result.d.sort(compare);return result;
}
function detailLines(units,columns,fullRows=false){
 if(fullRows)return units.map(u=>({block:u.block,units:[u],full:true}));
 const lines=[];
 for(const block of [...new Set(units.map(u=>u.block))]){
  const list=units.filter(u=>u.block===block);
  for(let i=0;i<list.length;i+=columns)lines.push({block,units:list.slice(i,i+columns),continued:i>0});
 }
 return lines;
}

function scene(rows,opt={}){
 const blocks=(opt.zoneBlocks||rows.map(r=>Number(r.block))).filter(Number.isFinite).sort((a,b)=>a-b),blockRange=blocks.length?` (${blocks[0]}${blocks[0]===blocks[blocks.length-1]?'':'–'+blocks[blocks.length-1]})`:'',t=totals(rows),ops=[],scope=(opt.scope||'All Zones')+blockRange,part=opt.parts>1?`  ${opt.part}/${opt.parts}`:'',percent=v=>t.total?v/t.total*100:0;
 const push=(type,o)=>ops.push({type,...o});
 const text=(x,y,s,size=16,bold=false,color=C.ink,align='left',role='normal')=>push('text',{x,y,text:String(s),size,bold,color,align,role});
 const rect=(x,y,w,h,fill,r=0,stroke=null,role='normal',opacity=1)=>push('rect',{x,y,w,h,fill,r,stroke,role,opacity});
 const line=(x,y,x2,y2,color=C.line,width=1,role='plot')=>push('line',{x,y,x2,y2,color,width,role});
 text(80,58,`ELU  /  ${scope.toUpperCase()}${part}`,14,true,'#257e96');
 text(80,99,'Block status comparison',32,true);
 text(1200,59,'ELU PROGRESS',10,true,C.muted,'right');
 text(1200,93,`${rows.length} blocks  /  ${t.total.toLocaleString('en-SG')} units`,16,true,C.ink,'right');
 const soft=['#c8f6e3','#ffec9f','#ffd1df'];
 KEYS.forEach((key,i)=>{const x=80+i*273;rect(x+2,136,254,91,'#1f6376',12,null,'normal',.10);rect(x,132,254,91,soft[i],11,'#ffffff','normal',.97);rect(x+16,150,3,55,COLORS[i]);text(x+30,157,NAMES[i].toUpperCase(),12,true,TEXT_COLORS[i]);text(x+30,201,t[key].toLocaleString('en-SG'),30,true);text(x+231,194,percent(t[key]).toFixed(1)+'%',18,true,TEXT_COLORS[i],'right')});
 text(80,268,'BY BLOCK',13,true,C.muted);text(868,268,'Percentage of total units',12,false,C.muted,'right');
 const plot={x:100,right:868,top:320,bottom:570},height=plot.bottom-plot.top,gw=(plot.right-plot.x)/rows.length,bw=Math.min(23,gw*.19),gap=Math.min(7,gw*.05);
 [0,50,100].forEach(v=>{const y=plot.bottom-height*v/100;line(plot.x,y,plot.right,y);text(88,y+4,v+'%',12,false,C.muted,'right','plot')});
 rows.forEach((r,i)=>{const values=[num(r.agree),num(r.d),num(r.nr)+num(r.p)],start=plot.x+i*gw+(gw-(3*bw+2*gap))/2;
  values.forEach((v,j)=>{const pct=r.total?Math.max(0,Math.min(100,v/r.total*100)):0,bh=height*pct/100,x=start+j*(bw+gap),y=plot.bottom-bh;
   if(bh>0){rect(x,y,bw,bh,COLORS[j],0,null,'plot');rect(x+bw*.82,y,bw*.18,bh,['#0b7857','#af7b14','#a52d45'][j],0,null,'plot');push('polygon',{points:[[x,y],[x+4,y-4],[x+bw+4,y-4],[x+bw,y]],color:['#65e8b5','#ffe07b','#ff92a6'][j],role:'plot'});}
   text(x+bw/2,y-10,Math.round(pct)+'%',13,true,C.ink,'center','plot');
  });const center=plot.x+(i+.5)*gw;text(center,598,`Blk ${r.block}`,15,true,C.ink,'center','plot');text(center,619,`${r.total} units`,12,false,C.muted,'center','plot');
 });

 const details=unitDetails(rows,opt);
 rect(917,137,292,503,'#99d6df',17);rect(914,132,292,503,'#faffff',16,'#79cbd8');
 text(935,164,'UNIT DETAILS',18,true);text(935,188,`ZONE ${rows[0]?.zone||''}  /  BLOCKS ${blocks[0]||''}–${blocks[blocks.length-1]||''}`,12,true,C.muted);
 let panelY=207;
 if(t.closed){rect(932,panelY,256,30,'#ffe4ec',8,'#eaa6b8');text(946,panelY+21,'Closed NR (separate)',12,true,'#8f2145');text(1174,panelY+21,t.closed,17,true,'#8f2145','right');panelY+=38;}
 let columns=3;
 const sections=[{key:'nr',label:'NR',color:'#b51b47',fill:'#ffe0e9',stroke:'#f2a3ba',chip:'#fff4f8',count:t.nr},{key:'d',label:'OPT-OUT',color:'#885b00',fill:'#ffefb2',stroke:'#e7c355',chip:'#fff7dc',count:t.d}];
 const prepare=()=>sections.forEach(s=>{s.lines=detailLines(details[s.key],columns,s.key==='nr'&&details.nr.length<=3);if(!s.lines.length)s.lines=[{message:s.count>0?'Open app to load unit details':'No current '+(s.key==='nr'?'NR':'Opt-Out')+' units'}];});
 prepare();if(sections.reduce((n,s)=>n+s.lines.length,0)>16){columns=4;prepare();}
 // Each zone remains on one slide/page. Fit every unit rather than truncate.
 const natural=sections.reduce((n,s)=>n+34+8+s.lines.length*30+12,0);
 const fit=Math.min(1,(615-panelY)/natural);
 for(const s of sections){
  const hh=34*fit;rect(932,panelY,256,hh,s.fill,Math.min(8,hh/3),s.stroke);
  text(946,panelY+23*fit,s.label,16*fit,true,s.color);text(1174,panelY+23*fit,`${s.count} UNITS`,14*fit,true,s.color,'right');panelY+=hh+8*fit;
  for(const row of s.lines){
   if(row.message){text(946,panelY+20*fit,row.message,12*fit,true,C.muted);}
   else if(row.full){rect(932,panelY,256,27*fit,s.chip,6*fit);text(946,panelY+20*fit,`Blk ${row.block}   ${row.units[0].label}`,16*fit,true,s.color);}
   else {
    text(943,panelY+18*fit,`Blk ${row.block}`,12*fit,true,s.color);
    const chipW=columns===3?54:40,step=columns===3?58:44,xx=columns===3?1005:1008;
    row.units.forEach((u,i)=>{const x=xx+i*step;rect(x,panelY,chipW,25*fit,s.chip,5*fit,s.stroke);text(x+chipW/2,panelY+17*fit,u.label,(columns===3?(u.pending?8.7:10.5):(u.pending?7.1:8.7))*fit,true,s.color,'center');});
   }
   panelY+=30*fit;
  }
  panelY+=12*fit;
 }
 const ringValues=[t.agree,t.d,t.nr,t.closed+t.other],ringColors=[...COLORS,C.neutral];
 let lx=83;NAMES.forEach((name,i)=>{rect(lx,652,10,10,COLORS[i],1);text(lx+18,663,name,14,true);lx+=143});
 const notes=['Opt-In = A + C','NR includes pending units'];if(t.closed)notes.push(`Closed – No Response: ${t.closed} (separate)`);if(t.other)notes.push(`Not started / unclassified: ${t.other}`);
 text(80,694,notes.join('  |  '),11,false,C.muted);text(1200,694,opt.stamp||new Intl.DateTimeFormat('en-SG',{timeZone:'Asia/Singapore',day:'2-digit',month:'short',year:'numeric'}).format(new Date()),11,false,C.muted,'right');
 return {ops,rows,t,scope,plot,ringValues,ringColors,details};
}
function toSVG(model){
 const body=model.ops.map(o=>{const op=o.opacity===undefined?'':` opacity="${o.opacity}"`;if(o.type==='text')return `<text x="${o.x}" y="${o.y}" font-family="Arial,sans-serif" font-size="${o.size}" font-weight="${o.bold?700:400}" fill="${o.color}" text-anchor="${o.align==='center'?'middle':o.align==='right'?'end':'start'}">${esc(o.text)}</text>`;
 if(o.type==='rect')return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.r}" fill="${o.fill}"${o.stroke?` stroke="${o.stroke}"`:''}${op}/>`;
 if(o.type==='line')return `<line x1="${o.x}" y1="${o.y}" x2="${o.x2}" y2="${o.y2}" stroke="${o.color}" stroke-width="${o.width}"/>`;
 if(o.type==='circle')return `<circle cx="${o.cx}" cy="${o.cy}" r="${o.r}" fill="${o.fill}" stroke="${o.stroke}" stroke-width="${o.width}"/>`;
 if(o.type==='polygon')return `<polygon points="${o.points.map(p=>p.join(',')).join(' ')}" fill="${o.color}"/>`;
 if(o.type==='polyline')return `<polyline points="${o.points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${o.color}" stroke-width="${o.width}"/>`;return ''}).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(model.scope)}: Opt-In, Opt-Out and NR block comparison"><title>${esc(model.scope)} – block status comparison</title><image href="${ASSET}" width="${W}" height="${H}" preserveAspectRatio="none"/>${body}</svg>`;
}
function render(rows,opt={}){const root=document.getElementById('reportBlockChart');if(!root)return;root.classList.add('silver-chart-pages');root.innerHTML=rows.length?groups(rows).map(g=>`<section class="silver-chart-page">${toSVG(scene(g.rows,{...opt,...g,scope:`Zone ${g.zone}`}))}</section>`).join(''):'<div class="empty-state">No blocks for this filter.</div>'}
async function backgroundData(){if(!background)background=fetch(new URL(ASSET,document.baseURI)).then(async r=>{if(!r.ok)throw Error('Report background did not load');const bytes=new Uint8Array(await r.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);return {bytes,data:'data:image/jpeg;base64,'+btoa(binary)}}).catch(e=>{background=null;throw e});return background}
async function pdfBytes(rows,opt={}){
 if(!window.PDFLib)throw Error('PDF library did not load');const P=window.PDFLib,doc=await P.PDFDocument.create(),font=await doc.embedFont(P.StandardFonts.Helvetica),bold=await doc.embedFont(P.StandardFonts.HelveticaBold),bg=await doc.embedJpg((await backgroundData()).bytes);
 const rgb=hex=>{const n=parseInt(hex.slice(1),16);return P.rgb((n>>16&255)/255,(n>>8&255)/255,(n&255)/255)},scale=842/W,offset=(595-H*scale)/2;
 const X=x=>x*scale,Y=y=>595-offset-y*scale;
 for(const g of groups(rows)){const model=scene(g.rows,{...opt,...g,scope:`Zone ${g.zone}`}),page=doc.addPage([842,595]);page.drawImage(bg,{x:0,y:0,width:842,height:595});for(const o of model.ops){
  if(o.type==='text'){const f=o.bold?bold:font,s=o.size*scale,safe=o.text.replace(/[–—]/g,'-').replace(/[^\x20-\x7E]/g,''),tw=f.widthOfTextAtSize(safe,s);page.drawText(safe,{x:X(o.x)-(o.align==='center'?tw/2:o.align==='right'?tw:0),y:Y(o.y),size:s,font:f,color:rgb(o.color)});}
  else if(o.type==='rect'){
   const r=Math.min(o.r,o.w/2,o.h/2),x=o.x,y=o.y,w=o.w,h=o.h;
   if(r){const d=`M ${x+r} ${y} L ${x+w-r} ${y} Q ${x+w} ${y} ${x+w} ${y+r} L ${x+w} ${y+h-r} Q ${x+w} ${y+h} ${x+w-r} ${y+h} L ${x+r} ${y+h} Q ${x} ${y+h} ${x} ${y+h-r} L ${x} ${y+r} Q ${x} ${y} ${x+r} ${y} Z`;page.drawSvgPath(d,{x:0,y:595-offset,scale,color:rgb(o.fill),opacity:o.opacity??1,borderColor:o.stroke?rgb(o.stroke):undefined,borderWidth:o.stroke?1:0})}
   else page.drawRectangle({x:X(x),y:Y(y+h),width:w*scale,height:h*scale,color:rgb(o.fill),opacity:o.opacity??1,borderColor:o.stroke?rgb(o.stroke):undefined,borderWidth:o.stroke?.65:0});
  }
  else if(o.type==='line')page.drawLine({start:{x:X(o.x),y:Y(o.y)},end:{x:X(o.x2),y:Y(o.y2)},color:rgb(o.color),thickness:o.width*scale});
  else if(o.type==='circle')page.drawCircle({x:X(o.cx),y:Y(o.cy),size:o.r*scale,borderColor:rgb(o.stroke),borderWidth:o.width*scale});
  else if(o.type==='polygon')page.drawSvgPath(o.points.map((p,i)=>(i?'L ':'M ')+p.join(' ')).join(' ')+' Z',{x:0,y:595-offset,scale,color:rgb(o.color)});
  else if(o.type==='polyline')page.drawSvgPath(o.points.map((p,i)=>(i?'L ':'M ')+p.join(' ')).join(' '),{x:0,y:595-offset,scale,borderColor:rgb(o.color),borderWidth:o.width});
 }}
 if(opt.appendPDF){const extra=await P.PDFDocument.load(new Uint8Array(await opt.appendPDF.arrayBuffer()));for(const page of await doc.copyPages(extra,extra.getPageIndices()))doc.addPage(page)}return doc.save();
}
// Native editable paths keep the exported chart identical to its screen/PDF geometry.
function pptPathStore(pptx){
 if(pptx.__eluReportPaths)return pptx.__eluReportPaths;
 const state={paths:new Map(),counter:0},write=pptx.write.bind(pptx);pptx.__eluReportPaths=state;
 pptx.write=async function(options={}){
  const result=await write(options);if(!state.paths.size)return result;
  if(!window.JSZip)throw Error('PPT packaging library did not load');
  const zip=await window.JSZip.loadAsync(result&&typeof result.arrayBuffer==='function'?await result.arrayBuffer():result);let replaced=0;
  for(const name of Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n))){
   let xml=await zip.file(name).async('string');
   xml=xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,shape=>{
    const key=shape.match(/name="(ELUReportPath\d+)"/)?.[1];if(!key||!state.paths.has(key))return shape;
    if(!/<a:prstGeom\b/.test(shape))throw Error('PPT path placeholder is missing');
    replaced++;return shape.replace(/<a:prstGeom\b[\s\S]*?<\/a:prstGeom>/,state.paths.get(key));
   });zip.file(name,xml);
  }
  if(replaced!==state.paths.size)throw Error('PPT chart paths could not be completed');
  return zip.generateAsync({type:options.outputType||'blob',compression:'DEFLATE'});
 };return state;
}
function addPptPath(pptx,slide,o,scale,dy,state){
 const pts=o.points,x=Math.min(...pts.map(p=>p[0])),y=Math.min(...pts.map(p=>p[1])),w=Math.max(1,Math.max(...pts.map(p=>p[0]))-x),h=Math.max(1,Math.max(...pts.map(p=>p[1]))-y),closed=o.type==='polygon',name='ELUReportPath'+(++state.counter),hex=o.color.replace('#','');
 const points=pts.map(p=>[Math.round((p[0]-x)/w*100000),Math.round((p[1]-y)/h*100000)]);
 state.paths.set(name,'<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="100000" h="100000" fill="'+(closed?'norm':'none')+'" stroke="'+(closed?'0':'1')+'" extrusionOk="0">'+points.map((p,i)=>'<a:'+(i?'lnTo':'moveTo')+'><a:pt x="'+p[0]+'" y="'+p[1]+'"/></a:'+(i?'lnTo':'moveTo')+'>').join('')+(closed?'<a:close/>':'')+'</a:path></a:pathLst></a:custGeom>');
 slide.addShape(pptx.ShapeType.rect,{objectName:name,x:x*scale,y:dy+y*scale,w:w*scale,h:h*scale,line:{color:hex,width:closed?0:o.width*.75,transparency:closed?100:0},fill:{color:hex,transparency:closed?0:100}});
}
async function addPptSlides(pptx,rows,opt={}){
 const bg=(await backgroundData()).data,scale=13.333/W,dy=(7.5-H*scale)/2,hex=c=>c.replace('#',''),paths=pptPathStore(pptx);
 for(const g of groups(rows)){
  const model=scene(g.rows,{...opt,...g,scope:`Zone ${g.zone}`}),slide=pptx.addSlide();slide.addImage({data:bg,x:0,y:0,w:13.333,h:7.5});
  for(const o of model.ops){
   if(o.type==='text'){
    const h=o.size*1.4*scale,tw=Math.max(.45,Math.min(12,o.text.length*o.size*.62*scale+.12));
    slide.addText(o.text,{x:o.x*scale-(o.align==='left'?0:o.align==='center'?tw/2:tw),y:dy+(o.y-o.size)*scale,w:tw,h,margin:0,fontFace:'Arial',fontSize:Math.round(o.size*.75*2)/2,bold:o.bold,color:hex(o.color),align:o.align==='center'?'center':o.align==='right'?'right':'left',valign:'mid',fit:'shrink',objectName:o.text==='Block status comparison'?'Title':undefined});
   }else if(o.type==='rect'){
    if(o.w<=0||o.h<=0)continue;
    slide.addShape(o.r?pptx.ShapeType.roundRect:pptx.ShapeType.rect,{x:o.x*scale,y:dy+o.y*scale,w:o.w*scale,h:o.h*scale,rectRadius:o.r*scale,line:{color:hex(o.stroke||o.fill),width:o.stroke?.65:0,transparency:o.stroke?0:100},fill:{color:hex(o.fill),transparency:Math.round((1-(o.opacity??1))*100)}});
   }else if(o.type==='line')slide.addShape(pptx.ShapeType.line,{x:o.x*scale,y:dy+o.y*scale,w:(o.x2-o.x)*scale,h:(o.y2-o.y)*scale,line:{color:hex(o.color),width:o.width*.75}});
   else if(o.type==='circle')slide.addShape(pptx.ShapeType.ellipse,{x:(o.cx-o.r)*scale,y:dy+(o.cy-o.r)*scale,w:o.r*2*scale,h:o.r*2*scale,line:{color:hex(o.stroke),width:o.width*.75,transparency:o.width?0:100},fill:{color:o.fill==='none'?'FFFFFF':hex(o.fill),transparency:o.fill==='none'?100:0}});
   else if(o.type==='polygon'||o.type==='polyline')addPptPath(pptx,slide,o,scale,dy,paths);
  }
  slide.addNotes(`Source: live ELU report rows, ${model.scope}. Opt-In=A+C. NR includes Pending. Closed NR is separate. Unit lists read from current app records. Counts: ${JSON.stringify(model.rows.map(r=>({block:r.block,total:r.total,agree:r.agree,optOut:r.d,nr:r.nr,pending:r.p,closed:r.closed||0})))}. Download again from the app to refresh counts. Chart components remain editable PowerPoint shapes.`);
 }
}
async function exportPPT(){const r=managerReportData();if(!r.rows.length)return toast('No blocks for this filter');try{if(typeof PptxGenJS!=='function')throw Error('PPT library did not load');const p=new PptxGenJS();p.layout='LAYOUT_WIDE';p.author='ELU Upgrading';p.title='ELU Block Status Comparison';await addPptSlides(p,r.rows,r);downloadBlob(`ELU_Block_Chart_${reportSafeFileScope(r)}_${isoTodaySG()}.pptx`,await p.write({outputType:'blob'}));toast('Chart PPT downloaded')}catch(e){console.error(e);toast('Chart PPT could not be prepared. Refresh and try again.')}}
async function exportPDF(){const r=managerReportData();if(!r.rows.length)return toast('No blocks for this filter');try{downloadBlob(`ELU_Block_Chart_${reportSafeFileScope(r)}_${isoTodaySG()}.pdf`,new Blob([await pdfBytes(r.rows,r)],{type:'application/pdf'}));toast('Chart PDF downloaded')}catch(e){console.error(e);toast('Chart PDF could not be prepared. Refresh and try again.')}}

function openViewer(){
 const r=managerReportData(),pages=groups(r.rows);if(!pages.length)return toast('No blocks for this filter');
 let dialog=document.getElementById('reportChartViewer');if(dialog)dialog.remove();dialog=document.createElement('dialog');dialog.id='reportChartViewer';dialog.className='elu-chart-viewer';
 dialog.innerHTML='<div class="elu-chart-viewer-head"><strong>Block comparison</strong><div><button type="button" data-chart-prev aria-label="Previous zone">← Previous</button><span data-chart-page></span><button type="button" data-chart-next aria-label="Next zone">Next →</button><button type="button" data-chart-zoom aria-pressed="false">Zoom</button><button type="button" data-chart-close aria-label="Close full view">Close ×</button></div></div><div class="elu-chart-viewer-stage"></div>';
 document.body.appendChild(dialog);let at=0;const stage=dialog.querySelector('.elu-chart-viewer-stage');
 function show(){const g=pages[at];stage.innerHTML=toSVG(scene(g.rows,{...r,...g,scope:`Zone ${g.zone}`}));dialog.querySelector('[data-chart-page]').textContent=`${at+1} / ${pages.length}`;dialog.querySelector('[data-chart-prev]').disabled=at===0;dialog.querySelector('[data-chart-next]').disabled=at===pages.length-1;}
 dialog.querySelector('[data-chart-prev]').onclick=()=>{if(at>0){at--;show()}};dialog.querySelector('[data-chart-next]').onclick=()=>{if(at<pages.length-1){at++;show()}};
 dialog.querySelector('[data-chart-zoom]').onclick=e=>{const zoomed=stage.classList.toggle('zoomed');e.currentTarget.textContent=zoomed?'Fit to screen':'Zoom';e.currentTarget.setAttribute('aria-pressed',String(zoomed))};
 dialog.querySelector('[data-chart-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>document.getElementById('silverChartFullBtn')?.focus());show();dialog.showModal();
}
window.ELUSilverReport={version:241,openViewer,totals,groups,unitDetails,scene,toSVG,render,pdfBytes,addPptSlides,exportPPT,exportPDF};
})();

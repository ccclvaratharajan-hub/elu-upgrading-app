/* ELU V237 — read-only report view and exports. No dataset or photo-store writes. */
(function(){
'use strict';
const W=1280,H=720,ASSET='report-silver-v237.jpg',C={ink:'#17394f',muted:'#6a7d8c',line:'#dae2e8',agree:'#15aa7d',d:'#efb327',nr:'#e94d65',neutral:'#cbd3da'};
const NAMES=['Opt-In','Opt-Out','NR'],COLORS=[C.agree,C.d,C.nr],KEYS=['agree','d','nr'];
let background;
const num=v=>Math.max(0,Number(v)||0),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function totals(rows){const t={total:0,agree:0,d:0,nr:0,closed:0};rows.forEach(r=>{t.total+=num(r.total);t.agree+=num(r.agree);t.d+=num(r.d);t.nr+=num(r.nr)+num(r.p);t.closed+=num(r.closed)});t.other=Math.max(0,t.total-t.agree-t.d-t.nr-t.closed);return t}
function groups(rows){const out=[];[...new Set(rows.map(r=>r.zone))].forEach(zone=>{const zr=rows.filter(r=>r.zone===zone);for(let i=0;i<zr.length;i+=8)out.push({zone,rows:zr.slice(i,i+8),part:Math.floor(i/8)+1,parts:Math.ceil(zr.length/8)})});return out}
function scene(rows,opt={}){
 const t=totals(rows),ops=[],scope=opt.scope||'All Zones',part=opt.parts>1?`  ${opt.part}/${opt.parts}`:'',percent=v=>t.total?v/t.total*100:0;
 const push=(type,o)=>ops.push({type,...o});
 const text=(x,y,s,size=16,bold=false,color=C.ink,align='left',role='normal')=>push('text',{x,y,text:String(s),size,bold,color,align,role});
 const rect=(x,y,w,h,fill,r=0,stroke=null,role='normal',opacity=1)=>push('rect',{x,y,w,h,fill,r,stroke,role,opacity});
 const line=(x,y,x2,y2,color=C.line,width=1,role='plot')=>push('line',{x,y,x2,y2,color,width,role});
 text(80,58,`ELU  /  ${scope.toUpperCase()}${part}`,14,true,'#257e96');
 text(80,99,'Block status comparison',32,true);
 text(1200,59,'SILVER ARCHITECTURE',10,true,C.muted,'right');
 text(1200,93,`${rows.length} blocks  /  ${t.total.toLocaleString('en-SG')} units`,16,true,C.ink,'right');
 const soft=['#ebf8f2','#fff7e4','#ffedf1'];
 KEYS.forEach((key,i)=>{const x=80+i*273;rect(x,132,254,91,soft[i],11,null,'normal',.95);rect(x+16,150,3,55,COLORS[i]);text(x+30,157,NAMES[i].toUpperCase(),12,true,COLORS[i]);text(x+30,201,t[key].toLocaleString('en-SG'),30,true);text(x+231,194,percent(t[key]).toFixed(1)+'%',18,true,COLORS[i],'right')});
 text(80,268,'BY BLOCK',13,true,C.muted);text(868,268,'Percentage of total units',12,false,C.muted,'right');
 const plot={x:100,right:868,top:320,bottom:570},height=plot.bottom-plot.top,gw=(plot.right-plot.x)/rows.length,bw=Math.min(23,gw*.19),gap=Math.min(7,gw*.05);
 [0,50,100].forEach(v=>{const y=plot.bottom-height*v/100;line(plot.x,y,plot.right,y);text(88,y+4,v+'%',12,false,C.muted,'right','plot')});
 rows.forEach((r,i)=>{const values=[num(r.agree),num(r.d),num(r.nr)+num(r.p)],start=plot.x+i*gw+(gw-(3*bw+2*gap))/2;
  values.forEach((v,j)=>{const pct=r.total?Math.max(0,Math.min(100,v/r.total*100)):0,bh=height*pct/100,x=start+j*(bw+gap),y=plot.bottom-bh;
   if(bh>0){rect(x,y,bw,bh,COLORS[j],0,null,'plot');rect(x+bw*.82,y,bw*.18,bh,['#0b7857','#af7b14','#a52d45'][j],0,null,'plot');}
   text(x+bw/2,y-10,Math.round(pct)+'%',13,true,C.ink,'center','plot');
  });const center=plot.x+(i+.5)*gw;text(center,598,`Blk ${r.block}`,15,true,C.ink,'center','plot');text(center,619,`${r.total} units`,12,false,C.muted,'center','plot');
 });
 rect(914,132,292,503,'#f7f9fa',16,'#d3dde5','normal',.9);
 text(935,164,'ZONE OVERALL',15,true);text(935,191,'Response summary',12,false,C.muted);
 const cx=1060,cy=333,radius=86;push('circle',{cx,cy,r:96,fill:'none',stroke:'#dce4e9',width:1.2,role:'donut'});
 const ringValues=[t.agree,t.d,t.nr,t.closed+t.other],ringColors=[...COLORS,C.neutral];let angle=-Math.PI/2;
 ringValues.forEach((v,i)=>{if(!v||!t.total)return;const sweep=v/t.total*Math.PI*2,steps=Math.max(2,Math.ceil(sweep/(Math.PI/30)));const points=[];for(let k=0;k<=steps;k++){const a=angle+sweep*k/steps;points.push([cx+radius*Math.cos(a),cy+radius*Math.sin(a)])}push('polyline',{points,color:ringColors[i],width:12,role:'donut'});angle+=sweep});
 if(!t.total)push('circle',{cx,cy,r:radius,fill:'none',stroke:C.neutral,width:12,role:'donut'});
 text(cx,cy+11,t.total.toLocaleString('en-SG'),43,true,C.ink,'center','ring-center');text(cx,cy+35,'TOTAL UNITS',11,true,C.muted,'center','ring-center');
 KEYS.forEach((key,i)=>{const y=470+i*48;rect(932,y,256,39,'#ffffff',9,'#dfe5e9');rect(943,y+14,7,7,COLORS[i],1);text(960,y+25,NAMES[i],14,true);rect(1058,y+7,51,25,soft[i],6);text(1083,y+25,t[key],16,true,COLORS[i],'center');text(1174,y+25,percent(t[key]).toFixed(1)+'%',13,false,C.muted,'right')});
 let lx=83;NAMES.forEach((name,i)=>{rect(lx,652,10,10,COLORS[i],1);text(lx+18,663,name,14,true);lx+=143});
 const notes=['Opt-In = A + C','NR includes pending units'];if(t.closed)notes.push(`Closed – No Response: ${t.closed} (separate)`);if(t.other)notes.push(`Not started / unclassified: ${t.other}`);
 text(80,694,notes.join('  |  '),10,false,C.muted);text(1200,694,`V237${opt.stamp?'  '+opt.stamp:''}`,9,false,C.muted,'right');
 return {ops,rows,t,scope,plot,ringValues,ringColors};
}
function toSVG(model){
 const body=model.ops.map(o=>{const op=o.opacity===undefined?'':` opacity="${o.opacity}"`;if(o.type==='text')return `<text x="${o.x}" y="${o.y}" font-family="Arial,sans-serif" font-size="${o.size}" font-weight="${o.bold?700:400}" fill="${o.color}" text-anchor="${o.align==='center'?'middle':o.align==='right'?'end':'start'}">${esc(o.text)}</text>`;
 if(o.type==='rect')return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.r}" fill="${o.fill}"${o.stroke?` stroke="${o.stroke}"`:''}${op}/>`;
 if(o.type==='line')return `<line x1="${o.x}" y1="${o.y}" x2="${o.x2}" y2="${o.y2}" stroke="${o.color}" stroke-width="${o.width}"/>`;
 if(o.type==='circle')return `<circle cx="${o.cx}" cy="${o.cy}" r="${o.r}" fill="${o.fill}" stroke="${o.stroke}" stroke-width="${o.width}"/>`;
 if(o.type==='polyline')return `<polyline points="${o.points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${o.color}" stroke-width="${o.width}"/>`;return ''}).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(model.scope)}: Opt-In, Opt-Out and NR block comparison"><title>${esc(model.scope)} – block status comparison</title><image href="${ASSET}" width="${W}" height="${H}" preserveAspectRatio="none"/>${body}</svg>`;
}
function render(rows,opt={}){const root=document.getElementById('reportBlockChart');if(!root)return;root.classList.add('silver-chart-pages');root.innerHTML=rows.length?groups(rows).map(g=>`<section class="silver-chart-page">${toSVG(scene(g.rows,{...opt,...g,scope:`Zone ${g.zone}`}))}</section>`).join(''):'<div class="empty-state">No blocks for this filter.</div>'}
async function backgroundData(){if(!background)background=fetch(new URL(ASSET,document.baseURI)).then(async r=>{if(!r.ok)throw Error('Silver report background did not load');const bytes=new Uint8Array(await r.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);return {bytes,data:'data:image/jpeg;base64,'+btoa(binary)}}).catch(e=>{background=null;throw e});return background}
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
  else if(o.type==='polyline')page.drawSvgPath(o.points.map((p,i)=>(i?'L ':'M ')+p.join(' ')).join(' '),{x:0,y:595-offset,scale,borderColor:rgb(o.color),borderWidth:o.width});
 }}
 if(opt.appendPDF){const extra=await P.PDFDocument.load(new Uint8Array(await opt.appendPDF.arrayBuffer()));for(const page of await doc.copyPages(extra,extra.getPageIndices()))doc.addPage(page)}return doc.save();
}
async function addPptSlides(pptx,rows,opt={}){
 const bg=(await backgroundData()).data,scale=13.333/W,dy=(7.5-H*scale)/2,hex=c=>c.replace('#','');
 for(const g of groups(rows)){
  const model=scene(g.rows,{...opt,...g,scope:`Zone ${g.zone}`}),slide=pptx.addSlide();slide.addImage({data:bg,x:0,y:0,w:13.333,h:7.5});
  // All labels/cards remain editable. Native charts retain their backing data.
  for(const o of model.ops){if(o.role==='plot'||o.role==='donut'||o.role==='ring-center')continue;
   if(o.type==='text'){const h=o.size*1.4*scale,tw=Math.max(.45,Math.min(12,o.text.length*o.size*.62*scale+.12));slide.addText(o.text,{x:o.x*scale-(o.align==='left'?0:o.align==='center'?tw/2:tw),y:dy+(o.y-o.size)*scale,w:tw,h,margin:0,fontFace:'Arial',fontSize:Math.round(o.size*.75*2)/2,bold:o.bold,color:hex(o.color),align:o.align==='center'?'center':o.align==='right'?'right':'left',valign:'mid',breakLine:false,fit:'shrink',objectName:o.text==='Block status comparison'?'Title':undefined});}
   else if(o.type==='rect')slide.addShape(o.r?pptx.ShapeType.roundRect:pptx.ShapeType.rect,{x:o.x*scale,y:dy+o.y*scale,w:o.w*scale,h:o.h*scale,rectRadius:o.r*scale,radius:o.r*scale,line:{color:hex(o.stroke||o.fill),width:o.stroke?.65:0,transparency:o.stroke?0:100},fill:{color:hex(o.fill),transparency:Math.round((1-(o.opacity??1))*100)}});
  }
  const labels=model.rows.map(r=>`Blk ${r.block}\n${r.total} units`),data=KEYS.map((key,i)=>({name:NAMES[i],labels,values:model.rows.map(r=>r.total?(key==='nr'?num(r.nr)+num(r.p):num(r[key]))/r.total:0)}));
  slide.addChart(pptx.ChartType.bar,data,{x:.72,y:3.05,w:8.47,h:3.53,layout:{x:.068,y:.07,w:.925,h:.77},barDir:'col',barGrouping:'clustered',barGapWidthPct:75,barOverlapPct:-15,chartColors:COLORS.map(hex),showLegend:false,showTitle:false,showBorder:false,showValue:true,showCatName:false,showSerName:false,dataLabelPosition:'outEnd',dataLabelFormatCode:'0%',dataLabelFontFace:'Arial',dataLabelFontBold:true,dataLabelFontSize:10.5,dataLabelColor:hex(C.ink),catAxisLabelFontFace:'Arial',catAxisLabelFontBold:true,catAxisLabelFontSize:10.5,catAxisLabelColor:hex(C.ink),catAxisLineShow:false,catAxisMajorTickMark:'none',valAxisMinVal:0,valAxisMaxVal:1.15,valAxisMajorUnit:.5,valAxisLabelFormatCode:'0%',valAxisLabelFontFace:'Arial',valAxisLabelFontSize:9,valAxisLabelColor:hex(C.muted),valAxisLineShow:false,valAxisMajorTickMark:'none',valGridLine:{color:'DEE5EA',width:.6},catGridLine:{style:'none'},chartArea:{fill:{color:'FFFFFF',transparency:100}},plotArea:{fill:{color:'FFFFFF',transparency:100}},objectName:'Block percentages - Opt-In Opt-Out NR'});
  // Add ring after panel shapes, then restore the editable centre text above it.
  slide.addChart(pptx.ChartType.doughnut,[{name:'Units',labels:[...NAMES,'Closed / not started'],values:model.ringValues}],{x:9.98,y:2.41,w:2.12,h:2.12,holeSize:81,firstSliceAng:270,chartColors:model.ringColors.map(hex),showLegend:false,showTitle:false,showValue:false,showPercent:false,dataNoEffects:true,showBorder:false,chartArea:{fill:{color:'FFFFFF',transparency:100}},objectName:'Response units doughnut'});
  slide.addText(String(model.t.total),{x:10.04,y:3.10,w:2.02,h:.49,fontFace:'Arial',fontSize:32,bold:true,color:hex(C.ink),align:'center',margin:0});slide.addText('TOTAL UNITS',{x:10.04,y:3.62,w:2.02,h:.21,fontFace:'Arial',fontSize:8.5,bold:true,color:hex(C.muted),align:'center',margin:0});
  slide.addNotes(`Source: live ELU report rows, ${model.scope}. Opt-In=A+C. NR includes P. Closed and not-started units stay separate. Counts: ${JSON.stringify(model.rows.map(r=>({block:r.block,total:r.total,agree:r.agree,optOut:r.d,nr:r.nr,pending:r.p,closed:r.closed||0})))}. Silver Architecture design 08. App records unchanged.`);
 }
}
async function exportPPT(){const r=managerReportData();if(!r.rows.length)return toast('No blocks for this filter');try{if(typeof PptxGenJS!=='function')throw Error('PPT library did not load');const p=new PptxGenJS();p.layout='LAYOUT_WIDE';p.author='ELU Upgrading';p.title='ELU Block Status Comparison';await addPptSlides(p,r.rows,r);downloadBlob(`ELU_Block_Chart_${reportSafeFileScope(r)}_${isoTodaySG()}.pptx`,await p.write({outputType:'blob'}));toast('Silver chart PPT downloaded')}catch(e){console.error(e);toast('Chart PPT could not be prepared. Refresh and try again.')}}
async function exportPDF(){const r=managerReportData();if(!r.rows.length)return toast('No blocks for this filter');try{downloadBlob(`ELU_Block_Chart_${reportSafeFileScope(r)}_${isoTodaySG()}.pdf`,new Blob([await pdfBytes(r.rows,r)],{type:'application/pdf'}));toast('Silver chart PDF downloaded')}catch(e){console.error(e);toast('Chart PDF could not be prepared. Refresh and try again.')}}
window.ELUSilverReport={version:237,totals,groups,scene,toSVG,render,pdfBytes,addPptSlides,exportPPT,exportPDF};
})();

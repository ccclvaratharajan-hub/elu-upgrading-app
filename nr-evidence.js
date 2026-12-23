// NR visit evidence remains separate from appointment and response decisions.
(function(){
  const TYPES=[['day','Day visit'],['night','Night visit'],['weekend','Weekend visit']];
  const zoneEl=document.getElementById('nrEvidenceZone'),blockEl=document.getElementById('nrEvidenceBlock');
  if(!zoneEl)return;
  zoneEl.innerHTML='<option value="">Select Zone</option>'+Object.keys(ZONE_BLOCKS).map(z=>`<option value="${z}">Zone ${z}</option>`).join('');
  let selected='',photoUrls=[],renderNonce=0,timestampQueue=Promise.resolve();
  const clearUrls=()=>{photoUrls.forEach(URL.revokeObjectURL);photoUrls=[]};
  const photoId=(key,kind)=>`${key}|${kind}`;
  const record=key=>state.nrEvidence?.[key]||{visits:{},reviewed:false,finalNote:''};
  const photos=()=>photoDbAll('nrVisitPhotos');
  const photoFor=(items,key,kind)=>items.find(p=>p.id===photoId(key,kind));
  const fmt=v=>v?safeDate(v):'—';
  const reportDate=v=>{const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?`${Number(m[3])}/${Number(m[2])}/${m[1]}`:v||''};
  const reportTime=v=>{const m=String(v||'').match(/^(\d{2}):(\d{2})$/);if(!m)return v||'';const h=Number(m[1]);return `${h%12||12}:${m[2]} ${h<12?'am':'pm'}`};
  const reportAddress=zone=>Number(zone)===3?'Pasir Ris Dr 1':'Pasir Ris St 51';
  const unitText=u=>`Blk ${u.block} · ${unitDisplay(u.floor,u.unit)}`;
  window.openNRInDrawer=key=>{
    const u=getUnit(key),editor=document.getElementById('nrEvidenceEditor');if(!u)return;
    zoneEl.value=String(u.zone);blockEl.value='all';
    document.getElementById('drawerNRVisitMount').append(editor);
    renderEditor(key).catch(error=>{
      console.error(error);
      document.getElementById('nrEvidenceSaved').textContent='Photo storage could not be opened. Please reload the app and try again.'
    })
  };
  window.closeNRInDrawer=()=>{
    const editor=document.getElementById('nrEvidenceEditor');
    document.querySelector('#nrevidence .nr-evidence-panel').after(editor)
  };
  function visitRule(kind,date,time){
    if(!date||!time)return '';
    const day=new Date(`${date}T12:00:00`).getDay(),mins=Number(time.slice(0,2))*60+Number(time.slice(3,5));
    if(kind==='day'&&(day<1||day>5||mins>1080))return 'Day visit: Monday to Friday, before 6 PM';
    if(kind==='weekend'&&day!==6)return 'Weekend visit: Saturday only';
    if(kind==='night'&&mins<=1080)return 'Night visit: after 6 PM';
    return ''
  }
  async function exifDateTime(file){
    if(file.type!=='image/jpeg')return null;
    const bytes=await file.arrayBuffer(),v=new DataView(bytes);
    const ascii=(offset,length)=>{if(offset<0||offset+length>v.byteLength)return '';let s='';for(let i=0;i<length;i++)s+=String.fromCharCode(v.getUint8(offset+i));return s};
    const decode=raw=>{const m=raw.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/);return m?{date:`${m[1]}-${m[2]}-${m[3]}`,time:`${m[4]}:${m[5]}`}:null};
    if(v.byteLength<16||v.getUint16(0)!==0xffd8)return null;
    let p=2;
    while(p+4<v.byteLength){
      if(v.getUint8(p)!==0xff)break;
      const marker=v.getUint8(p+1);if(marker===0xda)break;
      const length=v.getUint16(p+2);if(length<2||p+2+length>v.byteLength)break;
      if(marker===0xe1&&ascii(p+4,6)==='Exif\0\0'){
        const start=p+10,little=ascii(start,2)==='II';
        if(!little&&ascii(start,2)!=='MM')return null;
        const u16=o=>v.getUint16(o,little),u32=o=>v.getUint32(o,little);
        const dir=(offset,tag)=>{const at=start+offset;if(at<start||at+2>v.byteLength)return null;const count=u16(at);if(count>200)return null;for(let i=0;i<count;i++){const e=at+2+i*12;if(e+12>v.byteLength)return null;if(u16(e)===tag)return {type:u16(e+2),count:u32(e+4),value:u32(e+8),entry:e}}return null};
        try{
          const root=u32(start+4),sub=dir(root,0x8769),stamp=sub&&dir(sub.value,0x9003)||dir(root,0x0132);
          if(stamp?.type===2&&stamp.count>=19&&stamp.count<=40){const at=stamp.count<=4?stamp.entry+8:start+stamp.value;return decode(ascii(at,stamp.count))}
        }catch{}
        return null
      }
      p+=2+length
    }
    return null
  }
  // Timestamp Camera can burn the clock into pixels while stripping EXIF (as in
  // the supplied sample). Load OCR only when such a photo is selected.
  let ocrScript;
  async function loadOCR(){
    if(window.Tesseract)return window.Tesseract;
    ocrScript=ocrScript||new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='./vendor/tesseract/tesseract.min.js';
      script.onload=()=>resolve(window.Tesseract);script.onerror=()=>reject(new Error('OCR unavailable'));
      document.head.append(script)
    });
    return ocrScript
  }
  async function readPrintedTimestamp(file){
    const OCR=await loadOCR(),url=URL.createObjectURL(file);
    let worker;
    try{
      const img=new Image();img.src=url;await img.decode();
      const w=img.naturalWidth,h=img.naturalHeight;
      // The sample's white clock and date are in the lower-left of the photo.
      // Keep a manual edit path for other watermark layouts or uncertain OCR.
      const crop=(x,y,cw,ch,threshold)=>{
        const canvas=document.createElement('canvas');canvas.width=Math.round(cw*w*3);canvas.height=Math.round(ch*h*3);
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(img,x*w,y*h,cw*w,ch*h,0,0,canvas.width,canvas.height);
        if(threshold){const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
          for(let i=0;i<pixels.data.length;i+=4){const gray=(pixels.data[i]*.299+pixels.data[i+1]*.587+pixels.data[i+2]*.114);const v=gray>threshold?0:255;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v}
          ctx.putImageData(pixels,0,0)}
        return canvas
      };
      worker=await OCR.createWorker('eng',1,{workerPath:new URL('./vendor/tesseract/worker.min.js',location.href).href,corePath:new URL('./vendor/tesseract/',location.href).href,langPath:new URL('./vendor/tesseract/',location.href).href,gzip:true});
      await worker.setParameters({tessedit_pageseg_mode:8,tessedit_char_whitelist:'0123456789:/APMapm. '});
      const timeImage=crop(.02,.78,.195,.085,180),dateImage=crop(.235,.775,.215,.05,180);
      const timeText=(await worker.recognize(timeImage)).data.text.trim();
      const dateText=(await worker.recognize(dateImage)).data.text.trim();
      const tm=timeText.match(/(?:^|\D)([01]?\d|2[0-3])[:.](\d{2})\s*([AP]M)?(?:\D|$)/i);
      const dm=dateText.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})/);
      if(!tm||!dm)return null;
      const date=`${dm[3]}-${dm[2].padStart(2,'0')}-${dm[1].padStart(2,'0')}`;
      if(new Date(`${date}T12:00:00`).toISOString().slice(0,10)!==date)return null;
      let hour=Number(tm[1]);if(tm[3])hour=hour%12+(tm[3].toUpperCase()==='PM'?12:0);
      return {date,time:`${String(hour).padStart(2,'0')}:${tm[2]}`}
    }finally{URL.revokeObjectURL(url);await worker?.terminate()}
  }
  function eligibleNREvidenceUnit(u){
    if(!u)return false;
    // The displayed Block Board decision is an exclusion too: historical NR
    // evidence or a stale derived result cannot re-list a confirmed/completed/opt-out unit.
    const boardStatus=String(u.response||'').trim().toUpperCase();
    if(boardStatus==='C'||boardStatus==='A'||boardStatus==='D'||boardStatus==='CL')return false;
    const live=typeof currentUnitAppointmentState==='function'?currentUnitAppointmentState(u.key):null;
    const status=String(live?.status||u.response||'').trim().toUpperCase();
    // Confirmed, completed and opt-out units leave the NR list/reports; saved evidence stays intact.
    if(status==='C'||status==='A'||status==='D'||status==='CL')return false;
    return status==='NR'||Boolean(state.nrEvidence?.[u.key]);
  }
  function chosenRows(){
    const z=Number(zoneEl.value),block=blockEl.value;
    if(!z)return [];
    return (ZONE_BLOCKS[z]||[]).filter(b=>block==='all'||Number(block)===b).flatMap(b=>getBlockUnits(b))
      .filter(eligibleNREvidenceUnit)
      .sort((a,b)=>a.block-b.block||b.floor-a.floor||a.unit-b.unit);
  }
  async function renderEditor(key){
    const u=getUnit(key),panel=document.getElementById('nrEvidenceEditor');
    if(!eligibleNREvidenceUnit(u)){panel.hidden=true;return}
    selected=key;panel.hidden=false;document.getElementById('nrEvidenceUnitTitle').textContent=unitText(u);
    const items=await photos();if(selected!==key||!eligibleNREvidenceUnit(getUnit(key)))return;
    clearUrls();
    document.getElementById('nrEvidenceVisitForms').innerHTML=TYPES.map(([kind,label])=>{
      const p=photoFor(items,key,kind),url=p?.blob instanceof Blob?URL.createObjectURL(p.blob):'';
      if(url)photoUrls.push(url);
      const visit=record(key).visits?.[kind]||{};
      return `<fieldset class="nr-visit-card" data-nr-kind="${kind}"><legend>${label}</legend>${url?`<div class="nr-photo-current"><a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="${label} evidence"></a><span>Saved photo</span></div>`:'<small>No photo attached</small>'}<div class="nr-photo-actions"><label class="nr-file-action">${url?'Replace photo':'Upload photo'}<input type="file" data-field="photo" accept="image/jpeg,image/png,image/webp"></label>${url?`<button type="button" data-remove-photo="${kind}">Delete photo</button>`:''}</div><div class="nr-visit-stamp"><label>Visited on <input type="date" data-field="visit-date" value="${esc(visit.date||'')}"></label><label>Time <input type="time" data-field="visit-time" value="${esc(visit.time||'')}"></label><button type="button" data-save-visit="${kind}">Save date / time</button></div></fieldset>`
    }).join('');
    const count=TYPES.filter(([kind])=>photoFor(items,key,kind)?.blob instanceof Blob).length;
    document.getElementById('nrEvidenceSaved').textContent=`${count}/3 visit photos saved${count===3?' · Ready for report':''}. Check and save the date and time for each visit.`;
  }
  async function render(key){
    const nonce=++renderNonce;
    const z=Number(zoneEl.value),old=blockEl.value;
    blockEl.innerHTML='<option value="all">All blocks</option>'+(ZONE_BLOCKS[z]||[]).map(b=>`<option value="${b}">Blk ${b}</option>`).join('');
    blockEl.value=[...blockEl.options].some(o=>o.value===old)?old:'all';
    const rows=chosenRows(),items=await photos();if(nonce!==renderNonce)return;
    document.getElementById('nrEvidenceCount').textContent=z?`${rows.length} current NR or recorded units in Zone ${z}`:'Choose a zone to see its NR units.';
    document.getElementById('nrEvidenceList').innerHTML=rows.length?rows.map(u=>{
      const done=TYPES.filter(([kind])=>photoFor(items,u.key,kind)?.blob instanceof Blob).length;
      return `<button type="button" class="nr-unit-row ${u.key===selected?'selected':''}" data-nr-unit="${esc(u.key)}"><strong>${esc(unitText(u))}</strong><span>${u.response==='NR'?'NR':esc(statusLabel(u.response))} · ${done}/3 photos${done===3?' · Report ready':''}</span></button>`
    }).join(''):'<p class="empty-state">No NR units for this selection.</p>';
    if(key&&rows.some(u=>u.key===key))await renderEditor(key);
    else if(selected&&rows.some(u=>u.key===selected))await renderEditor(selected);
    else{selected='';clearUrls();document.getElementById('nrEvidenceEditor').hidden=true}
  }
  window.renderNREvidence=render;
  zoneEl.addEventListener('change',()=>{blockEl.value='all';selected='';render().catch(console.error)});
  blockEl.addEventListener('change',()=>{selected='';render().catch(console.error)});
  document.getElementById('nrEvidenceList').addEventListener('click',e=>{
    const key=e.target.closest('[data-nr-unit]')?.dataset.nrUnit;
    if(key)renderEditor(key).then(()=>{document.getElementById('nrEvidenceEditor').scrollIntoView({block:'nearest'})}).catch(console.error)
  });
  document.getElementById('nrEvidenceVisitForms').addEventListener('click',async e=>{
    const stampKind=e.target.closest('[data-save-visit]')?.dataset.saveVisit;
    if(stampKind&&selected){
      const card=e.target.closest('[data-nr-kind]'),date=card.querySelector('[data-field="visit-date"]').value,time=card.querySelector('[data-field="visit-time"]').value;
      const r=record(selected);r.visits={...(r.visits||{}),[stampKind]:{date,time}};r.updatedAt=new Date().toISOString();
      state.nrEvidence=state.nrEvidence||{};state.nrEvidence[selected]=r;save('NR visit date and time saved');
      document.getElementById('nrEvidenceSaved').textContent=`${unitText(getUnit(selected))} · ${TYPES.find(([kind])=>kind===stampKind)?.[1]} date / time saved.`;
      return
    }
    const kind=e.target.closest('[data-remove-photo]')?.dataset.removePhoto;
    if(!kind||!selected)return;
    if(!confirm('Delete this visit photo? You can upload it again later.'))return;
    await photoDbDelete('nrVisitPhotos',photoId(selected,kind));
    const r=state.nrEvidence?.[selected];if(r){r.visits=r.visits||{};delete r.visits[kind];r.reviewed=false;r.finalNote='';r.updatedAt=new Date().toISOString();save('NR visit photo deleted')}
    await render(selected)
  });
  document.getElementById('nrEvidenceVisitForms').addEventListener('change',async e=>{
    if(e.target.dataset.field!=='photo'||!e.target.files?.[0])return;
    const kind=e.target.closest('[data-nr-kind]')?.dataset.nrKind,file=e.target.files[0],key=selected;
    if(!kind||!key)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)){toast('Use JPEG, PNG or WebP visit photos');e.target.value='';return}
    if(file.size>12*1024*1024){toast('Each visit photo must be under 12 MB');e.target.value='';return}
    const inputs=[...document.querySelectorAll('#nrEvidenceVisitForms input[type="file"]')];inputs.forEach(input=>input.disabled=true);
    try{
      const savedAt=new Date().toISOString();
      await photoDbPut('nrVisitPhotos',{id:photoId(key,kind),unitKey:key,kind,blob:file,name:file.name,savedAt});
      const previous=record(key);
      state.nrEvidence=state.nrEvidence||{};
      const visits={...(previous.visits||{})};delete visits[kind];
      state.nrEvidence[key]={...previous,visits,reviewed:false,finalNote:'',reviewedAt:'',updatedAt:savedAt};
      save('NR visit photo saved');await render(key);
      // Recognition is best effort. The original timestamp remains visible on the saved photo.
      timestampQueue=timestampQueue.then(async()=>{
        try{
          const stamp=await readPrintedTimestamp(file).catch(()=>null)||await exifDateTime(file).catch(()=>null);
          if(!stamp||visitRule(kind,stamp.date,stamp.time))return;
          const current=(await photos()).find(p=>p.id===photoId(key,kind));
          if(current?.savedAt!==savedAt)return;
          const r=record(key);if(r.visits?.[kind]?.date||r.visits?.[kind]?.time)return;
          r.visits={...(r.visits||{}),[kind]:stamp};r.updatedAt=new Date().toISOString();
          state.nrEvidence[key]=r;save('NR photo timestamp recognized')
        }catch(error){console.warn('NR timestamp recognition unavailable',error)}
      }).catch(error=>console.warn('NR timestamp recognition unavailable',error))
    }catch(error){console.error(error);toast('Photo could not be saved. Please try again.')}
    finally{inputs.forEach(input=>input.disabled=false)}
  });
  const xml=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
  async function excelImage(source){
    const url=URL.createObjectURL(source);
    try{
      const img=new Image();img.src=url;await img.decode();
      const ratio=img.naturalWidth/img.naturalHeight||1;
      if(source.type!=='image/webp')return {blob:source,ratio};
      const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
      canvas.getContext('2d').drawImage(img,0,0);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw new Error('WebP conversion failed');
      return {blob,ratio}
    }finally{URL.revokeObjectURL(url)}
  }
  async function reportRows(){const items=await photos();return chosenRows().map(u=>({u,r:record(u.key),p:TYPES.map(([kind])=>photoFor(items,u.key,kind))}))}
  function reportPages(rows){
    const pages=[];
    for(const row of rows){
      let page=pages[pages.length-1];
      if(!page||page.length===3||page[0].u.block!==row.u.block||page[0].u.zone!==row.u.zone){page=[];pages.push(page)}
      page.push(row)
    }
    return pages
  }
  async function buildNREvidencePDF(rows){
    if(!window.PDFLib)throw new Error('PDF library unavailable. Refresh the app and try again.');
    const {PDFDocument,StandardFonts,rgb}=window.PDFLib;
    const pdf=await PDFDocument.create();
    const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
    const mm=72/25.4,W=210*mm,H=297*mm,left=13*mm,width=W-2*left,ink=rgb(.12,.18,.22),lineColor=rgb(.30,.36,.38);
    const imageCache=new Map();
    pdf.setTitle('NR Visit Evidence');pdf.setCreator('ELU NR Visit Evidence');
    for(const group of reportPages(rows)){
      const page=pdf.addPage([W,H]);let top=10*mm;
      const line=(x1,y1,x2,y2,thickness=.55)=>page.drawLine({start:{x:x1,y:H-y1},end:{x:x2,y:H-y2},color:lineColor,thickness});
      const text=(value,x,y,size=7.5,font=regular,color=ink)=>page.drawText(String(value),{x,y:H-y-size,font,size,color});
      const center=(value,x,w,y,size=7.5,font=regular,color=ink)=>text(value,x+(w-font.widthOfTextAtSize(String(value),size))/2,y,size,font,color);
      page.drawRectangle({x:left,y:H-top-20,width,height:20,borderWidth:.55,borderColor:lineColor});
      center('Non Responsive Unit',left,width,top+4,12,bold,rgb(.84,.12,.15));top+=20;
      page.drawRectangle({x:left,y:H-top-14,width,height:14,borderWidth:.55,borderColor:lineColor});
      center(`Blk ${group[0].u.block} · ${reportAddress(group[0].u.zone)}`,left,width,top+3,7.5,bold);top+=14;
      const unitWidth=width*.22,photoWidth=(width-unitWidth)/3,labelHeight=12,imageHeight=35*mm,captionHeight=11*mm,rowHeight=labelHeight+imageHeight+captionHeight;
      for(const {u,r,p} of group){
        page.drawRectangle({x:left,y:H-top-rowHeight,width,height:rowHeight,borderWidth:.55,borderColor:lineColor});
        // Center the unit number across both dimensions of its full-height cell.
        center(unitDisplay(u.floor,u.unit),left,unitWidth,top+(rowHeight-10)/2,10,bold);
        for(let j=0;j<TYPES.length;j++){
          const x=left+unitWidth+j*photoWidth,[kind]=TYPES[j],visit=r.visits?.[kind];
          line(x,top,x,top+rowHeight);line(x,top+labelHeight,x+photoWidth,top+labelHeight);line(x,top+labelHeight+imageHeight,x+photoWidth,top+labelHeight+imageHeight);
          center(['First Visit','Second Visit','Weekend Visit'][j],x,photoWidth,top+3,7,bold);
          let image=imageCache.get(p[j].blob);
          if(!image){
            const converted=await excelImage(p[j].blob),bytes=await converted.blob.arrayBuffer();
            image=converted.blob.type==='image/png'?await pdf.embedPng(bytes):await pdf.embedJpg(bytes);
            imageCache.set(p[j].blob,image);
          }
          const scale=Math.min((photoWidth-2)/image.width,imageHeight/image.height),iw=image.width*scale,ih=image.height*scale;
          page.drawImage(image,{x:x+(photoWidth-iw)/2,y:H-(top+labelHeight+(imageHeight+ih)/2),width:iw,height:ih});
          const captionTop=top+labelHeight+imageHeight+3;
          center('Visited on',x,photoWidth,captionTop,6.8);
          if(visit?.date&&visit?.time){center(reportDate(visit.date),x,photoWidth,captionTop+8,6.8);center(reportTime(visit.time),x,photoWidth,captionTop+16,6.8)}
          else center('Date / time on photo',x,photoWidth,captionTop+9,6.8);
        }
        top+=rowHeight;line(left,top,left+width,top,1.2);
      }
      top+=6;
      for(const label of ['Contractor (M/s Shin Khai Construction Pte Ltd)','Consultant']){
        text(`Witness by ${label}`,left,top,7.5,bold);top+=22;
        const columns=[{x:left,w:width*.5,label:'Name / Designation',alignLeft:true},{x:left+width*.5,w:width*.3,label:'Signature'},{x:left+width*.8,w:width*.2,label:'Date'}];
        for(const c of columns){const length=c.label==='Date'?45:72,x=c.alignLeft?c.x:c.x+(c.w-length)/2;line(x,top,x+length,top,.4);if(c.alignLeft)text(c.label,c.x,top+3,7);else center(c.label,c.x,c.w,top+3,7)}
        top+=19;
      }
    }
    return pdf.save();
  }
  document.getElementById('nrEvidencePrint').textContent='Print / PDF';
  document.getElementById('nrEvidencePrint').addEventListener('click',async()=>{
    const tab=window.open('','_blank','width=1000,height=900');if(!tab){toast('Allow pop-ups to open the NR PDF');return}
    try{
      tab.document.title='Preparing NR PDF';tab.document.body.textContent='Preparing NR evidence PDF…';
      const rows=(await reportRows()).filter(({p})=>p.every(photo=>photo?.blob instanceof Blob));
      if(!rows.length){tab.close();toast('No unit has all three saved visit photos in this zone / block');return}
      const bytes=await buildNREvidencePDF(rows),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      tab.location.replace(url);
      // PDF viewer printing uses the PDF page itself, without HTML browser headers / footers.
      const timer=setInterval(()=>{if(tab.closed){clearInterval(timer);URL.revokeObjectURL(url)}},1000);
      setTimeout(()=>{clearInterval(timer);URL.revokeObjectURL(url)},30*60*1000);
    }catch(error){tab.close();console.error(error);toast('NR PDF could not be prepared. '+error.message)}
  });
  document.getElementById('nrEvidenceExcel').addEventListener('click',async()=>{
    const rows=(await reportRows()).filter(({p})=>p.every(photo=>photo?.blob instanceof Blob));if(!rows.length){toast('No unit has all three saved visit photos in this zone / block');return}
    const zip=new JSZip(),media=[],blocks=[...new Set(rows.map(({u})=>u.block))];
    const cell=(ref,v,style=3)=>`<c r="${ref}" s="${style}" t="inlineStr"><is><t>${xml(v)}</t></is></c>`;
    for(let sheetIndex=0;sheetIndex<blocks.length;sheetIndex++){
    const blockRows=rows.filter(({u})=>u.block===blocks[sheetIndex]);
    const sheetRows=[],drawings=[],relations=[],pageBreaks=[],merges=['A1:D1'];
    sheetRows.push(`<row r="1" ht="33" customHeight="1">${cell('A1','Non Responsive Unit',1)}${cell('D1','',3)}</row>`);
    let n=2;
    const groups=reportPages(blockRows);
    for(let g=0;g<groups.length;g++){
      const first=groups[g][0].u;
      sheetRows.push(`<row r="${n}" ht="19" customHeight="1">${cell(`A${n}`,`Blk ${first.block} · ${reportAddress(first.zone)}`,2)}${cell(`D${n}`,'',3)}</row>`);merges.push(`A${n}:D${n}`);n++;
      for(const {u,r,p} of groups[g]){
      sheetRows.push(`<row r="${n}" ht="18" customHeight="1">${['Unit','First Visit','Second Visit','Weekend Visit'].map((v,j)=>cell(`${'ABCD'[j]}${n}`,v,2)).join('')}</row>`);n++;
      const unitRow=n;
      sheetRows.push(`<row r="${n}" ht="116" customHeight="1">${cell(`A${n}`,unitDisplay(u.floor,u.unit),4)}${'BCD'.split('').map(col=>cell(`${col}${n}`,'' )).join('')}</row>`);
      for(let j=0;j<3;j++)if(p[j]?.blob instanceof Blob){
        const {blob:b,ratio}=await excelImage(p[j].blob),ext=b.type==='image/png'?'png':'jpg',id=media.length+1;
        const maxW=1100000,maxH=1330000,w=Math.round(Math.min(maxW,maxH*ratio)),h=Math.round(w/ratio),x=Math.round((maxW-w)/2),y=Math.round((maxH-h)/2);
        media.push({path:`image${id}.${ext}`,blob:b});const rel=relations.length+1;relations.push(`<Relationship Id="rId${rel}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${id}.${ext}"/>`);
        drawings.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>${j+1}</xdr:col><xdr:colOff>${x}</xdr:colOff><xdr:row>${n-1}</xdr:row><xdr:rowOff>${y}</xdr:rowOff></xdr:from><xdr:ext cx="${w}" cy="${h}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${rel}" name="Visit photo ${id}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${rel}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`)
      }
      n++;
      sheetRows.push(`<row r="${n}" ht="32" customHeight="1">${cell(`A${n}`,'',8)}${TYPES.map(([kind],j)=>{const v=r.visits?.[kind];return cell(`${'BCD'[j]}${n}`,v?.date&&v?.time?`Visited on\n${reportDate(v.date)}\n${reportTime(v.time)}`:'Visited on\nDate / time on photo',8)}).join('')}</row>`);merges.push(`A${unitRow}:A${n}`);n++;
      }
      sheetRows.push(`<row r="${n}" ht="18" customHeight="1">${cell(`A${n}`,'Witness by Contractor (M/s Shin Khai Construction Pte Ltd)',6)}</row>`);merges.push(`A${n}:D${n}`);n++;
      sheetRows.push(`<row r="${n}" ht="24" customHeight="1">${cell(`A${n}`,'________________________',9)}${cell(`C${n}`,'________________________',7)}${cell(`D${n}`,'____________',7)}</row>`);merges.push(`A${n}:B${n}`);n++;
      sheetRows.push(`<row r="${n}" ht="14" customHeight="1">${cell(`A${n}`,'Name / Designation',9)}${cell(`C${n}`,'Signature',7)}${cell(`D${n}`,'Date',7)}</row>`);merges.push(`A${n}:B${n}`);n++;
      sheetRows.push(`<row r="${n}" ht="18" customHeight="1">${cell(`A${n}`,'Witness by Consultant',6)}</row>`);merges.push(`A${n}:D${n}`);n++;
      sheetRows.push(`<row r="${n}" ht="24" customHeight="1">${cell(`A${n}`,'________________________',9)}${cell(`C${n}`,'________________________',7)}${cell(`D${n}`,'____________',7)}</row>`);merges.push(`A${n}:B${n}`);n++;
      sheetRows.push(`<row r="${n}" ht="14" customHeight="1">${cell(`A${n}`,'Name / Designation',9)}${cell(`C${n}`,'Signature',7)}${cell(`D${n}`,'Date',7)}</row>`);merges.push(`A${n}:B${n}`);n++;
      if(g<groups.length-1)pageBreaks.push(n-1)
    }
    zip.file(`xl/worksheets/sheet${sheetIndex+1}.xml`,`<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="18" customWidth="1"/><col min="2" max="4" width="27" customWidth="1"/></cols><sheetData>${sheetRows.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.3" right="0.3" top="0.55" bottom="0.45" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>${pageBreaks.length?`<rowBreaks count="${pageBreaks.length}" manualBreakCount="${pageBreaks.length}">${pageBreaks.map(id=>`<brk id="${id}" min="0" max="16383" man="1"/>`).join('')}</rowBreaks>`:''}<drawing r:id="rId1"/></worksheet>`);
    zip.file(`xl/worksheets/_rels/sheet${sheetIndex+1}.xml.rels`,`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${sheetIndex+1}.xml"/></Relationships>`);
    zip.file(`xl/drawings/drawing${sheetIndex+1}.xml`,`<?xml version="1.0"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${drawings.join('')}</xdr:wsDr>`);
    zip.file(`xl/drawings/_rels/drawing${sheetIndex+1}.xml.rels`,`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relations.join('')}</Relationships>`);
    }
    const types=`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${blocks.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/drawings/drawing${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('')}</Types>`;
    zip.file('[Content_Types].xml',types);
    zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    zip.file('xl/workbook.xml',`<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${blocks.map((block,i)=>`<sheet name="Blk ${block}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`);
    zip.file('xl/_rels/workbook.xml.rels',`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${blocks.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${blocks.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    zip.file('xl/styles.xml','<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="18"/><color rgb="FFD64248"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/><diagonal/></border><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="medium"/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    for(const m of media)zip.file(`xl/media/${m.path}`,await m.blob.arrayBuffer());
    const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});
    downloadBlob(`ELU_NR_Evidence_Zone${zoneEl.value}_${isoTodaySG()}.xlsx`,blob);toast('Zone NR Excel downloaded')
  });
})();

// Additive NR visit-photo packages. No resident records or status decisions are imported.
(function(root){
  'use strict';
  const KINDS=['day','night','weekend'];
  async function prepare(file,zipApi,resolveUnit){
    if(file.size>60*1024*1024)throw new Error('NR photo ZIP must be under 60 MB.');
    const zip=await zipApi.loadAsync(await file.arrayBuffer());
    const mf=zip.file('nr-photos.json');
    if(!mf)throw new Error('Choose an NR photos package, not an app update ZIP.');
    const manifest=JSON.parse(await mf.async('string'));
    if(manifest.schema!=='elu-nr-photo-package'||manifest.version!==1||!Array.isArray(manifest.visits)||!manifest.visits.length||manifest.visits.length>200)throw new Error('Invalid NR photos manifest.');
    const seen=new Set(),items=[];let total=0;
    for(const entry of manifest.visits){
      const key=entry.unitKey,kind=entry.kind,id=`${key}|${kind}`;
      if(typeof key!=='string'||!/^\d{3}-\d{1,2}-\d{1,3}$/.test(key)||!resolveUnit(key))throw new Error(`Unknown unit: ${key}`);
      if(!KINDS.includes(kind)||seen.has(id))throw new Error(`Duplicate or invalid visit slot: ${id}`);
      if(typeof entry.file!=='string'||!/^photos\/[A-Za-z0-9_.-]+$/.test(entry.file)||!Number.isInteger(entry.bytes)||entry.bytes<=0||entry.bytes>12*1024*1024||!/^\w{64}$/.test(entry.sha256||''))throw new Error('Invalid photo entry.');
      total+=entry.bytes;if(total>100*1024*1024)throw new Error('Too many photo bytes.');
      const source=zip.file(entry.file);if(!source)throw new Error(`Missing photo: ${entry.file}`);
      const bytes=await source.async('uint8array');
      if(bytes.length!==entry.bytes)throw new Error(`Photo size mismatch: ${entry.file}`);
      const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
      if(hash!==entry.sha256)throw new Error(`Photo checksum mismatch: ${entry.file}`);
      let mime='';
      if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)mime='image/jpeg';
      else if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))mime='image/png';
      else if(String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')mime='image/webp';
      if(!mime)throw new Error(`Unsupported photo: ${entry.file}`);
      seen.add(id);items.push({id,unitKey:key,kind,blob:new Blob([bytes],{type:mime}),name:entry.file.split('/').pop(),sourceHash:hash});
    }
    return items;
  }
  async function importPrepared(items,adapter){
    let added=0,skipped=0,error=null;
    for(const item of items){
      try{
        // Re-read immediately before each save; existing photos are never replaced.
        if((await adapter.list()).some(p=>p.id===item.id)){skipped++;continue}
        await adapter.put({...item,savedAt:new Date().toISOString()});added++;
        if(!adapter.getRecord(item.unitKey))adapter.setRecord(item.unitKey,{visits:{},reviewed:false,finalNote:'',updatedAt:new Date().toISOString()});
        await adapter.persist();
        adapter.onProgress?.(added,skipped,items.length);
      }catch(e){error=e;break}
    }
    return {added,skipped,error};
  }
  root.ELUNRPhotoPackage={prepare,importPrepared};
  if(typeof document==='undefined')return;
  const anchor=document.getElementById('nrEvidencePrint');if(!anchor)return;
  const label=document.createElement('label');label.className='ghost-btn';label.textContent='Import NR photos ZIP';label.style.cursor='pointer';
  const input=document.createElement('input');input.type='file';input.accept='.zip,application/zip';input.hidden=true;label.append(input);anchor.before(label);
  const status=document.createElement('p');status.className='nr-evidence-saved';status.setAttribute('aria-live','polite');anchor.closest('.nr-evidence-panel').append(status);
  let busy=false;
  input.addEventListener('change',async()=>{
    const file=input.files?.[0];if(!file||busy)return;busy=true;input.disabled=true;
    try{
      status.textContent='Checking NR photo package…';
      const items=await prepare(file,JSZip,getUnit);
      const result=await importPrepared(items,{
        list:()=>photoDbAll('nrVisitPhotos'),put:p=>photoDbPut('nrVisitPhotos',p),
        getRecord:key=>state.nrEvidence?.[key],setRecord:(key,value)=>{state.nrEvidence=state.nrEvidence||{};state.nrEvidence[key]=value},
        persist:async()=>{persist();if(typeof securePersistChain!=='undefined')await securePersistChain},
        onProgress:(added,skipped,total)=>{status.textContent=`Adding NR photos: ${added} added · ${skipped} already saved · ${total} in package.`}
      });
      const first=getUnit(items[0].unitKey);document.getElementById('nrEvidenceZone').value=String(first.zone);document.getElementById('nrEvidenceBlock').value='all';
      await root.renderNREvidence?.(items[0].unitKey);
      status.textContent=`${result.added} photos added · ${result.skipped} existing photos kept. ${result.error?'Stopped: '+result.error.message+' Retry this ZIP to continue.':'Open a unit to check its photos. Visit dates / times remain visible on the photos.'}`;
    }catch(e){console.error(e);status.textContent=`NR photo import: ${e.message}`}
    finally{busy=false;input.disabled=false;input.value=''}
  });
})(typeof window==='undefined'?globalThis:window);

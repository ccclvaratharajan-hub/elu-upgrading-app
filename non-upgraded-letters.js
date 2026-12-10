/* Read-only SP letters. All unit selection uses the unlocked live master. */
(function(){
'use strict';
const xml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const label=u=>`#${String(u.floor).padStart(2,'0')}-${String(u.unit).padStart(2,'0')}`;
function reportStatus(unit,zone){
  // Zone 1 Pending is also NR in the live classification; retain compatibility.
  // Letter generation does not change any saved records or decisions.
  const s=String(unit.response||'');
  return s==='D'?'Opt-out':s==='NR'||(Number(zone)===1&&s==='P')?'NR':'';
}
function selectBlocks(zone='all',block='all'){
  const selected=[];
  for(const [z,blocks] of Object.entries(ZONE_BLOCKS)){
    if(zone!=='all'&&String(zone)!==z)continue;
    for(const b of blocks){
      if(block!=='all'&&Number(block)!==b)continue;
      const source=getBlockUnits(b).map(u=>({...u,response:currentUnitAppointmentState(u.key).status}));
      if(!blockHasFieldActivity(b,source))continue;
      const street=BLOCK_MAP_LOCATION[b]?.[2];
      if(!street)throw Error(`Address missing for Blk ${b}; letter not generated.`);
      const units=[...new Map(source.filter(u=>reportStatus(u,z)).map(u=>[u.key,{...u,letterStatus:reportStatus(u,z)}])).values()].sort((a,b)=>b.floor-a.floor||a.unit-b.unit);
      if(units.length)selected.push({zone:Number(z),block:b,street,postal:String(510000+b),units});
    }
  }
  return selected;
}
function body(blocks,date,templateBody){
  const rowMatch=templateBody.match(/<w:p(?:\s[^>]*)?>[\s\S]*?\{\{UNIT_ROW\}\}[\s\S]*?<\/w:p>/);
  // Find the marker paragraph without consuming earlier paragraphs.
  const paragraphs=templateBody.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)||[];
  const row=paragraphs.find(p=>p.includes('{{UNIT_ROW}}'));
  if(!row||!rowMatch)throw Error('Invalid letter unit layout.');
  let pages=0;const letters=[];const perPage=12;
  for(const b of blocks){
    for(let offset=0;offset<b.units.length;offset+=perPage){
      const units=b.units.slice(offset,offset+perPage);
      const values={DATE:date,STREET_UPPER:b.street.toUpperCase(),BLOCK:b.block,POSTAL:b.postal,STREET:b.street,
        CONTINUED:offset?' (CONTINUED)':'',TOTAL:b.units.length,
        NR_COUNT:b.units.filter(u=>u.letterStatus==='NR').length,
        OUT_COUNT:b.units.filter(u=>u.letterStatus==='Opt-out').length,
        PAGE_RANGE:b.units.length>perPage?` Units ${offset+1}–${offset+units.length} shown on this page.`:''};
      let page=templateBody.replace(row,units.map(u=>row.replace('{{UNIT_ROW}}',xml(`${label(u)} (${u.letterStatus})`))).join(''));
      page=page.replace(/\{\{([A-Z_]+)\}\}/g,(_,key)=>{if(!(key in values))throw Error('Unknown letter field: '+key);return xml(values[key]);});
      if(pages++)page=page.replace(/<w:pPr>/,'<w:pPr><w:pageBreakBefore/>');
      letters.push(page);
    }
  }
  return letters.join('');
}
async function build(blocks,date,template){
  const zip=await JSZip.loadAsync(template),part=zip.file('word/document.xml');
  if(!part)throw Error('The letter template is unavailable.');
  const original=await part.async('string'),match=original.match(/<w:body>([\s\S]*)<\/w:body>/),section=match?.[1].match(/<w:sectPr[\s\S]*?<\/w:sectPr>/)?.[0];
  if(!section)throw Error('Invalid letter template.');
  const templateBody=match[1].replace(section,'');
  zip.file('word/document.xml',original.replace(/<w:body>[\s\S]*<\/w:body>/,`<w:body>${body(blocks,date,templateBody)}${section}</w:body>`));
  return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
window.ELUNonUpgradedLetters={reportStatus,selectBlocks,body,build};
const button=document.getElementById('nonUpgradedWord');
if(!button)return;
button.addEventListener('click',async()=>{
  button.disabled=true;
  try{
    const zone=document.getElementById('nrPendingZone').value,block=document.getElementById('nrPendingBlock').value;
    const blocks=selectBlocks(zone,block);
    if(!blocks.length){toast('No NR or opt-out units in this selection.');return;}
    const response=await fetch('templates/non-upgraded-letter.docx',{credentials:'same-origin'});
    if(!response.ok)throw Error('Letter template could not be loaded. Please refresh and retry.');
    const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',day:'2-digit',month:'long',year:'numeric'}).format(new Date());
    const blob=await build(blocks,date,await response.arrayBuffer());
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`ELU_NR_OptOut_${zone==='all'?'All_Zones':'Zone_'+zone}_${isoTodaySG()}.docx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    toast(`Word letters ready: ${blocks.length} blocks, ${blocks.reduce((n,b)=>n+b.units.length,0)} units.`);
  }catch(e){toast(e.message||'Could not prepare Word letters.');}
  finally{button.disabled=false;}
});
})();

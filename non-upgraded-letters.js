/* Read-only SP letters. All unit selection uses the unlocked live master. */
(function(){
'use strict';
const xml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const label=u=>`#${String(u.floor).padStart(2,'0')}-${String(u.unit).padStart(2,'0')}`;
function reportStatus(unit,zone){
  // The owner's Zone 1 Pending -> NR instruction applies to these letters only.
  // Operational decisions, identity-based Pending and audit remain intact.
  const s=String(unit.response||'');
  return s==='D'?'Opt-out':s==='NR'||(Number(zone)===1&&s==='P')?'NR':'';
}
function selectBlocks(zone='all',block='all'){
  const selected=[];
  for(const [z,blocks] of Object.entries(ZONE_BLOCKS)){
    if(zone!=='all'&&String(zone)!==z)continue;
    for(const b of blocks){
      if(block!=='all'&&Number(block)!==b)continue;
      const source=getBlockUnits(b);
      if(!blockHasFieldActivity(b,source))continue;
      const street=BLOCK_MAP_LOCATION[b]?.[2];
      if(!street)throw Error(`Address missing for Blk ${b}; letter not generated.`);
      const units=[...new Map(source.filter(u=>reportStatus(u,z)).map(u=>[u.key,{...u,letterStatus:reportStatus(u,z)}])).values()].sort((a,b)=>b.floor-a.floor||a.unit-b.unit);
      if(units.length)selected.push({zone:Number(z),block:b,street,postal:String(510000+b),units});
    }
  }
  return selected;
}
function p(text,{bold=false,after=80,before=0,size=22,keep=false,breakBefore=false}={}){
  return `<w:p><w:pPr>${breakBefore?'<w:pageBreakBefore/>':''}${keep?'<w:keepNext/>':''}<w:spacing w:before="${before}" w:after="${after}" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${bold?'<w:b/>':''}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
}
function unitTable(units){
  const rows=[];
  for(let i=0;i<Math.ceil(units.length/4);i++){
    const cells=[];
    for(let c=0;c<4;c++){
      const u=units[i*4+c];
      cells.push(`<w:tc><w:tcPr><w:tcW w:w="2318" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${p(u?`${label(u)} (${u.letterStatus})`:'',{after:25,size:21})}</w:tc>`);
    }
    rows.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.join('')}</w:tr>`);
  }
  return `<w:tbl><w:tblPr><w:tblW w:w="9272" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="25" w:type="dxa"/><w:left w:w="50" w:type="dxa"/><w:bottom w:w="25" w:type="dxa"/><w:right w:w="50" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${'<w:gridCol w:w="2318"/>'.repeat(4)}</w:tblGrid>${rows.join('')}</w:tbl>`;
}
function body(blocks,date){
  let pages=0;const letters=[];
  for(const b of blocks){
    for(let offset=0;offset<b.units.length;offset+=64){
      const rows=b.units.slice(offset,offset+64),nr=b.units.filter(u=>u.letterStatus==='NR').length,out=b.units.length-nr;
      letters.push(p('Our Ref : ______________________________',{breakBefore:pages++>0})
        +p('Date : '+date,{after:160})
        +p('SP Services Ltd',{after:0})+p('1A Woodleigh Park',{after:0})+p('#01-03/04',{after:0})+p('Singapore 357874',{after:160})
        +p('Dear Sir / Madam',{after:140})
        +p('ELECTRICAL LOAD UPGRADING (ELU)',{bold:true,keep:true})
        +p(`BLOCK ${b.block} ${b.street.toUpperCase()} SINGAPORE ${b.postal}`,{bold:true,keep:true})
        +p(`ZONE ${b.zone} — NON-UPGRADED UNITS (NR + OPT-OUT)${offset?' — CONTINUED':''}`,{bold:true,size:21,after:140,keep:true})
        +p('We refer to the above project. The residential units listed below have not undergone submain cable upgrading due to no response (NR) or opt-out.',{after:120,keep:true})
        +unitTable(rows)
        +p('Outgoing DP MCB – 32A.',{before:100,keep:true})
        +p(`Block total: ${b.units.length} units (NR: ${nr}; Opt-out: ${out}).${b.units.length>64?` Units ${offset+1}–${offset+rows.length} shown on this page.`:''}`,{keep:true,after:160})
        +p('Yours sincerely',{after:864,keep:true})
        +p('Geraldine Mok',{bold:true,after:0,keep:true})+p('Senior Property Manager',{after:0,keep:true})+p('Pasir Ris-Changi Town Council',{after:0}));
    }
  }
  return letters.join('');
}
async function build(blocks,date,template){
  const zip=await JSZip.loadAsync(template),part=zip.file('word/document.xml');
  if(!part)throw Error('The letter template is unavailable.');
  const original=await part.async('string'),match=original.match(/<w:body>([\s\S]*)<\/w:body>/),section=match?.[1].match(/<w:sectPr[\s\S]*?<\/w:sectPr>/)?.[0];
  if(!section)throw Error('Invalid letter template.');
  zip.file('word/document.xml',original.replace(/<w:body>[\s\S]*<\/w:body>/,`<w:body>${body(blocks,date)}${section}</w:body>`));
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

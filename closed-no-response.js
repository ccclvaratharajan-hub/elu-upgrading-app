// Explicit Zone 1 closure decisions. No automatic conversion or photo deletion.
(function(){
  'use strict';
  const eligible=u=>Boolean(u&&zoneOfBlock(u.block)===1&&currentUnitAppointmentState(u.key).status==='NR');
  const candidates=()=> (ZONE_BLOCKS[1]||[]).flatMap(getBlockUnits).filter(eligible).sort((a,b)=>a.block-b.block||b.floor-a.floor||a.unit-b.unit);
  function closeUnits(keys,date,note=''){
    const chosen=[...new Set(keys)];
    if(!chosen.length)throw new Error('Select at least one NR unit.');
    date=String(date??'').trim();
    if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date||date>isoTodaySG()))throw new Error('Enter a valid final reminder date, or leave it blank if unknown.');
    // Recheck the whole selection before changing any decision.
    if(chosen.some(key=>!eligible(getUnit(key))))throw new Error('A selected unit is no longer Zone 1 NR. Review the current list.');
    const reason=`Final reminder issued${date?' '+date:' (date not recorded)'}; no response; project closed.${String(note).trim()?' '+String(note).trim():''}`;
    chosen.forEach(key=>setManualStatusDecision(key,'CL',reason));
    save(`${chosen.length} units marked Closed – No Response`);
    return chosen.length;
  }
  function reopen(key){
    const u=getUnit(key);
    if(!u||zoneOfBlock(u.block)!==1||currentUnitAppointmentState(key).status!=='CL')return false;
    setManualStatusDecision(key,'NR','Reopened by owner: Closed – No Response to NR');
    save('Unit reopened as NR');return true;
  }
  window.ELUClosedNR={eligible,candidates,closeUnits,reopen};
  if(typeof document==='undefined')return;
  const dialog=document.createElement('dialog');dialog.className='closed-nr-dialog';dialog.id='closedNRDialog';
  dialog.innerHTML='<form id="closedNRForm"><h2>Closed – No Response</h2><p>Zone 1 only. Select units that did not respond after the final reminder.</p><label class="closed-nr-check"><input type="checkbox" id="closedNRSelectAll"> Select all listed units</label><div id="closedNRUnitList" class="closed-nr-unit-list"></div><label>Final reminder date (optional)<input type="date" id="closedNRReminderDate"><small>Leave blank if the date is unknown.</small></label><label>Note (optional)<textarea id="closedNRNote" rows="2"></textarea></label><label class="closed-nr-check"><input type="checkbox" id="closedNRReminderConfirmed" required> Final reminder issued; no response received.</label><p id="closedNRError" role="alert"></p><div class="closed-nr-actions"><button type="button" id="closedNRCancel" class="ghost-btn">Cancel</button><button type="submit" class="primary-btn" id="closedNRApply">Close selected units</button></div></form>';
  document.body.append(dialog);
  const $=id=>document.getElementById(id);
  function openReview(key){
    const rows=key?candidates().filter(u=>u.key===key):candidates();
    if(!rows.length){toast('No current Zone 1 NR units to close');return}
    $('closedNRForm').reset();$('closedNRError').textContent='';$('closedNRReminderDate').max=isoTodaySG();
    $('closedNRUnitList').innerHTML=rows.map(u=>`<label class="closed-nr-check"><input type="checkbox" name="closedNRUnit" value="${esc(u.key)}" checked> Blk ${u.block} · ${esc(unitDisplay(u.floor,u.unit))}</label>`).join('');
    $('closedNRSelectAll').checked=true;dialog.showModal();
  }
  $('closedNRSelectAll').addEventListener('change',e=>dialog.querySelectorAll('[name="closedNRUnit"]').forEach(input=>input.checked=e.target.checked));
  $('closedNRCancel').addEventListener('click',()=>dialog.close());
  $('closedNRForm').addEventListener('submit',e=>{
    e.preventDefault();if(!$('closedNRReminderConfirmed').checked)return;
    const keys=[...dialog.querySelectorAll('[name="closedNRUnit"]:checked')].map(input=>input.value);
    try{
      closeUnits(keys,$('closedNRReminderDate').value,$('closedNRNote').value);dialog.close();
      const key=$('drawerUnitKey')?.value;if(key&&$('unitDrawer')?.classList.contains('open'))openDrawer(key);
    }catch(error){$('closedNRError').textContent=error.message}
  });
  const overview=document.createElement('section');overview.className='closed-nr-summary';overview.id='closedNROverview';
  overview.innerHTML='<div><h3>Zone 1 · Closed – No Response</h3><p><strong id="closedNRTotal">0</strong> closed · <span id="closedNRRemaining">0</span> current NR units</p></div><div id="closedNRClosedList" class="closed-nr-closed-list"></div><button class="ghost-btn" id="closedNRReview" type="button">Review Zone 1 NR units</button>';
  const details=document.createElement('dialog');details.id='closedNRDetails';details.className='closed-nr-details';
  details.innerHTML='<div class="closed-nr-details-head"><strong>Zone 1 closure records</strong><button type="button" class="closed-nr-details-close" aria-label="Close details">×</button></div>';
  details.append(overview);document.body.append(details);
  details.querySelector('.closed-nr-details-close').addEventListener('click',()=>details.close());
  const icon=document.createElement('button');icon.id='closedNRToggle';icon.type='button';icon.className='closed-nr-icon';icon.title='Zone 1 closed units and NR review';icon.setAttribute('aria-label','View Zone 1 closed units and NR review');
  icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16v12H4zM3 4h18v4H3zM9 12h6"/></svg>';
  const tile=$('kpiClosedNR')?.parentElement;
  if(tile){tile.classList.add('closed-nr-kpi');tile.append(icon)}
  icon.addEventListener('click',()=>{window.renderClosedNRSummary();details.showModal()});
  $('closedNRReview')?.addEventListener('click',()=>{details.close();openReview()});
  $('closedNRClosedList').addEventListener('click',event=>{
    const row=event.target.closest('[data-closed-nr-key]');if(!row)return;
    details.close();openDrawer(row.dataset.closedNrKey);
  });
  window.renderClosedNRSummary=()=>{
    const rows=(ZONE_BLOCKS[1]||[]).flatMap(getBlockUnits),closed=rows.filter(u=>currentUnitAppointmentState(u.key).status==='CL'),remaining=candidates().length;
    $('closedNRTotal').textContent=String(closed.length);$('closedNRRemaining').textContent=String(remaining);$('closedNRReview').disabled=!remaining;
    $('closedNRClosedList').innerHTML=closed.length?closed.map(u=>`<button type="button" class="closed-nr-record-link" data-closed-nr-key="${esc(u.key)}">Blk ${u.block} · ${esc(unitDisplay(u.floor,u.unit))}</button>`).join(''):'<p>No closed units yet.</p>';
  };
  const unitPanel=document.createElement('section');unitPanel.id='drawerClosedNR';unitPanel.hidden=true;
  unitPanel.innerHTML='<h3>Project closure · Zone 1</h3><p id="drawerClosedNRStatus"></p><button type="button" id="drawerClosedNRAction" class="ghost-btn">Closed – No Response</button><div id="drawerClosedNRPhotos" class="closed-nr-photos"></div>';
  document.querySelector('.unit360-sections')?.prepend(unitPanel);
  let token=0,urls=[];
  $('drawerClosedNRAction').addEventListener('click',()=>{
    const key=$('drawerUnitKey').value;
    if(currentUnitAppointmentState(key).status==='CL'){reopen(key);openDrawer(key)}else openReview(key);
  });
  window.renderClosedNRUnit=async key=>{
    const id=++token;urls.forEach(URL.revokeObjectURL);urls=[];$('drawerClosedNRPhotos').replaceChildren();
    const u=getUnit(key),closed=currentUnitAppointmentState(key).status==='CL';unitPanel.hidden=!(u&&zoneOfBlock(u.block)===1&&(closed||eligible(u)));
    if(unitPanel.hidden)return;
    $('drawerClosedNRStatus').textContent=closed?(state.statusOverrides?.[key]?.reason||'Closed – No Response'):'Final reminder issued and no response? Close this case separately from NR and Opt-Out.';
    $('drawerClosedNRAction').textContent=closed?'Reopen as NR':'Mark Closed – No Response';
    if(!closed)return;
    try{
      const photos=(await photoDbAll('nrVisitPhotos')).filter(p=>p.unitKey===key&&p.blob instanceof Blob);
      if(id!==token||$('drawerUnitKey').value!==key)return;
      for(const p of photos){
        const figure=document.createElement('figure'),image=document.createElement('img'),caption=document.createElement('figcaption'),stamp=state.nrEvidence?.[key]?.visits?.[p.kind];
        const url=URL.createObjectURL(p.blob);urls.push(url);image.src=url;image.alt=`Saved ${p.kind} visit photo`;
        caption.textContent=`${p.kind} visit${stamp?.date?' · '+stamp.date:''}${stamp?.time?' · '+stamp.time:''}`;figure.append(image,caption);$('drawerClosedNRPhotos').append(figure);
      }
    }catch(error){if(id===token)$('drawerClosedNRPhotos').textContent='Saved visit photos could not be opened.'}
  };
})();

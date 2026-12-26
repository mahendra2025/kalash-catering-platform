'use strict';
const el=id=>document.getElementById(id);
const key=location.hash.slice(1);
async function loadEvent(pdf=false){
  el('notice').textContent='';
  el('pdf').disabled=el('refresh').disabled=true;
  try{
    const response=await fetch('/api/track',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({key,pdf}),cache:'no-store',credentials:'omit'});
    if(!response.ok)throw Error((await response.json()).error);
    if(pdf){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(await response.blob());
      a.download='Kalash-quotation.pdf';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      return;
    }
    const view=await response.json();
    el('status').textContent=view.status==='Confirmed'?'Booking confirmed':
      view.status==='Cancelled'?'Cancelled':'Quotation ready';
    el('balance').textContent=Number.isFinite(view.balance)?
      'Outstanding balance · '+new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Math.max(0,view.balance)/100):'';
    el('quote').textContent=view.quote;
    el('expiry').textContent='Link expires '+new Date(Number(view.until)).toLocaleString('en-IN');
    el('detail').hidden=false;
  }catch(error){
    el('status').textContent='Unable to load event';
    el('balance').textContent='';
    el('detail').hidden=true;
    el('notice').textContent=error.message+' Reload this page to retry.';
  }finally{el('pdf').disabled=el('refresh').disabled=false}
}
el('pdf').onclick=()=>loadEvent(true);
el('refresh').onclick=()=>loadEvent();
loadEvent();

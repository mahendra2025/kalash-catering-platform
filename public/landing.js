'use strict';
const K=globalThis.KalashEnquiry,$=id=>document.getElementById(id),form=$('form');let last=null,catalogue=[],selected=new Set(),page=1,selectedOnly=false,loading=false,ready=false;
for(const t of K.TYPES)$('type').append(new Option(t,t));for(const t of K.FOODS)$('food').append(new Option(t,t));$('date').min=K.indiaDate();
function renderDishes(){
 const r=K.filterDishes(catalogue,{query:$('dishSearch').value,category:$('dishCategory').value,selectedOnly,selected,page});page=r.page;
 const root=$('choices');root.replaceChildren();for(const dish of r.items){const label=document.createElement('label'),input=document.createElement('input'),body=document.createElement('span'),name=document.createElement('strong'),cat=document.createElement('small');label.className='dish-card';input.type='checkbox';input.checked=selected.has(dish.name);input.setAttribute('aria-label',dish.name);name.textContent=dish.name;cat.textContent=dish.cat;body.append(name,cat);label.append(input,body);input.onchange=()=>{if(input.checked){if(selected.size>=K.MAX_SELECTION){input.checked=false;$('catalogStatus').textContent='Maximum '+K.MAX_SELECTION+' dishes per enquiry.';return}selected.add(dish.name)}else selected.delete(dish.name);if(selectedOnly)renderDishes();else renderSelection()};root.append(label)}
 if(!r.items.length){const p=document.createElement('p');p.textContent='No matching dishes. Try a different search or category.';root.append(p)}
 $('pageStatus').textContent=r.total+' results · Page '+r.page+' of '+r.pages;$('prevPage').disabled=r.page<=1;$('nextPage').disabled=r.page>=r.pages;renderSelection()
}
function renderSelection(){$('dishCount').textContent=selected.size+' of '+K.MAX_SELECTION+' selected';$('summaryCount').textContent='('+selected.size+')';$('clearDishes').disabled=!selected.size;$('viewSelected').setAttribute('aria-pressed',String(selectedOnly));const root=$('selectedDishes');root.replaceChildren();for(const name of selected){const b=document.createElement('button');b.type='button';b.textContent=name+' ×';b.setAttribute('aria-label','Remove '+name);b.onclick=()=>{selected.delete(name);renderDishes()};root.append(b)}if(!selected.size)root.textContent='No dishes selected yet.'}
async function loadCatalogue(){if(loading)return;loading=true;ready=false;$('retryCatalog').hidden=true;$('menuTools').hidden=true;$('catalogStatus').textContent='Loading full dish catalogue…';try{const r=await fetch('/api/catalog',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(22000)});if(!r.ok)throw Error('Catalogue temporarily unavailable');const data=K.normalizeCatalogue(await r.json());catalogue=data;const available=new Set(data.map(d=>d.name));selected=new Set([...selected].filter(n=>available.has(n)));const cats=K.categories(data);$('dishCategory').replaceChildren(new Option('All categories',''),...cats.map(c=>new Option(c,c)));$('catalogStatus').textContent=data.length.toLocaleString('en-IN')+' dishes · '+cats.length+' categories · Live MenuCost catalogue';$('menuTools').hidden=false;ready=true;page=1;renderDishes()}catch(err){$('catalogStatus').textContent='Dish catalogue unavailable. Retry, or submit your enquiry without dish selections.';$('retryCatalog').hidden=false;catalogue=[];selected.clear()}finally{loading=false}}
$('retryCatalog').onclick=loadCatalogue;$('dishSearch').oninput=()=>{page=1;renderDishes()};$('dishCategory').onchange=()=>{page=1;renderDishes()};$('viewSelected').onclick=()=>{selectedOnly=!selectedOnly;page=1;if(selectedOnly){$('dishCategory').value='';$('dishSearch').value=''}renderDishes()};$('clearDishes').onclick=()=>{selected.clear();selectedOnly=false;page=1;renderDishes()};$('prevPage').onclick=()=>{page--;renderDishes()};$('nextPage').onclick=()=>{page++;renderDishes()};
function applyProfile(){const p=K.profile(localStorage);if(p.brand)$('brand').textContent=p.brand;if(p.tagline)$('tagline').textContent=p.tagline;if(p.about)$('about').textContent=p.about}
applyProfile();window.addEventListener('storage',e=>{if(e.key===K.PROFILE)applyProfile()});loadCatalogue();
function whatsappMessage(q) {
 const menu = q.selectedDishes.length
  ? q.selectedDishes.map(dish => '• ' + dish).join('\n')
  : 'Please suggest a menu for my event.';
 return [
  'Hello Kalash Caterers, please share a quote.',
  'Enquiry: ' + q.id.slice(0,8).toUpperCase(),
  'Name: ' + q.name, 'Phone: ' + q.mobile,
  'Event: ' + q.type, 'Date: ' + q.date, 'Guests: ' + q.pax,
  q.venue && 'Venue: ' + q.venue, 'Food: ' + q.food,
  q.notes && 'Notes: ' + q.notes, 'Menu:\n' + menu
 ].filter(Boolean).join('\n');
}
const whatsappButton = document.createElement('button');
whatsappButton.type = 'submit';
whatsappButton.textContent = 'Save & open WhatsApp';
whatsappButton.style.background = '#126346';
const hint = document.createElement('p');
hint.textContent = 'Review your event and menu in WhatsApp, then tap Send to share with Kalash.';
$('submitEnquiry').after(' ', whatsappButton, hint);

const chat = document.createElement('a');
chat.className = 'btn';
chat.textContent = 'Open WhatsApp';
chat.rel = 'noreferrer';
const draft = document.createElement('textarea');
draft.readOnly = true;
draft.rows = 6;
draft.setAttribute('aria-label', 'WhatsApp message');
draft.onclick = () => draft.select();
const instructions = document.createElement('p');
$('ref').after(instructions, draft, chat);

function prepareChat(q, openChat, phone) {
 chat.removeAttribute('href');
 chat.hidden=draft.hidden=true;
 draft.value='';
 if(typeof phone!=='string'||!/^91[6-9]\d{9}$/.test(phone)){
  instructions.textContent='Enquiry saved. WhatsApp is temporarily unavailable. No need to submit again.';
  return;
 }
 chat.hidden=false;
 const message = whatsappMessage(q);
 const url = new URL('https://wa.me/'+phone);
 url.searchParams.set('text', message);
 // Long encoded menus can exceed the URL limit on mobile browsers.
 const longMenu = url.href.length > 2000;
 draft.hidden = !longMenu;
 draft.value = message;
 instructions.textContent = longMenu
  ? 'Long menu? Copy the full message below, open WhatsApp, paste and tap Send.'
  : 'Tap Send in WhatsApp to share your event and menu with Kalash.';
 if (longMenu) url.search = '';
 chat.href = url.href;
 if (openChat && !longMenu) chat.click();
}
let pending=null;
form.onsubmit=async e=>{
 e.preventDefault();$('error').hidden=true;$('result').hidden=true;if(!form.reportValidity()||$('submitEnquiry').disabled)return;
 const button=$('submitEnquiry');let q;
 try{
  const f=new FormData(form);if(!f.get('consent'))throw Error('Test consent required');if(f.get('website'))throw Error('Invalid form submission');
  const input=Object.fromEntries(f);input.selectedDishes=[...selected];const fingerprint=JSON.stringify(input);
  if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,id:crypto.randomUUID()};
  const id=pending.id;q=K.create(input,id,new Date(),K.indiaDate(),ready?catalogue:[]);
  const payload={id:q.id,name:q.name,mobile:q.mobile,type:q.type,date:q.date,pax:q.pax,venue:q.venue,food:q.food,notes:q.notes,selectedDishes:q.selectedDishes,consent:true,website:''};
  button.disabled=true;button.textContent='Sending…';form.inert=true;
  const r=await fetch('/api/enquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(20000)});
  const v=await r.json();if(!r.ok||!v.ok||v.id!==id)throw Error(v.error||'Cloud submission failed. Retry without changing details.');
  last=q;pending=null;$('ref').textContent='Enquiry reference: '+id.slice(0,8).toUpperCase()+' · '+q.pax+' guests · '+q.selectedDishes.length+' dishes';
  $('result').hidden=false;form.reset();$('date').min=K.indiaDate();selected.clear();selectedOnly=false;page=1;if(ready)renderDishes();
  form.inert = false;
  prepareChat(q, e.submitter === whatsappButton, v.businessWhatsApp);
 }catch(err){$('error').textContent=err.message||'Unable to send enquiry. Retry with the same details.';$('error').hidden=false}
 finally{button.disabled=false;button.textContent='Send test enquiry';form.inert=false}
};
try{
 const old=K.readQueue(localStorage);if(old.length){$('oldEnquiries').hidden=false;$('oldEnquiries').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(K.readQueue(localStorage),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='kalash-previous-browser-enquiries.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}}
}catch{}
$('download').onclick=()=>{if(!last)return;const url=URL.createObjectURL(new Blob([JSON.stringify([last],null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='kalash-test-enquiry-'+last.id.slice(0,8)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};

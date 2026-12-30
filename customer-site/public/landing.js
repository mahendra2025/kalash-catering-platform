'use strict';
const K=globalThis.KalashEnquiry,$=id=>document.getElementById(id),form=$('form');let last=null,catalogue=[],selected=new Set(),page=1,selectedOnly=false,loading=false,ready=false;
for(const t of K.TYPES)$('type').append(new Option(t,t));for(const t of K.FOODS)$('food').append(new Option(t,t));$('date').min=K.indiaDate();
const pax=form.elements.pax;
const schedule=document.createElement('section');
schedule.className='full schedule';
schedule.setAttribute('aria-label','Meal menus');
schedule.innerHTML=`<div class="plan-head"><h3>Plan your meals</h3><span id="planCount"></span></div>
<p>For a full wedding day, enter the date and guests, then add all four meals. Select each meal to choose its dishes.</p>
<div id="planTabs"></div>
<div class="plan-actions"><button type="button" class="minor" id="addMeal">+ Add Meal</button><button type="button" class="minor" id="addDay">+ Add Next Day</button></div>
<div class="plan-head"><strong id="editingMeal"></strong><button class="minor" type="button" id="removeMeal">Remove</button></div>
<div class="fields" id="mealFields">
<label>Function name (optional)<input id="mealName" maxlength="100" placeholder="e.g. Mehendi"></label>
<label>Meal<select id="mealKind"><option value="">Select meal</option><option>Breakfast</option><option>Lunch</option><option>Snacks</option><option>Dinner</option></select></label>
<label>Serving time (optional)<input type="time" id="mealTime"></label></div>`;
const venue=form.elements.venue.closest('label');
venue.after(schedule);
$('date').closest('label').firstChild.textContent='Date *';
$('mealFields').prepend($('date').closest('label'));
$('mealFields').append(pax.closest('label'),$('food').closest('label'),$('mealTime').closest('label'),$('mealName').closest('label'));
const shortcuts=schedule.querySelector('.plan-actions').cloneNode(true);
shortcuts.querySelectorAll('button').forEach((b,i)=>{
 b.removeAttribute('id');b.onclick=()=>addMeal(i===1);
});
shortcuts.classList.add('full');
form.elements.notes.closest('label').before(shortcuts);
const planSummary=document.createElement('details');
planSummary.className='full plan-check';
form.elements.notes.closest('label').before(planSummary);
let meals=[],active=0;
const categoriesByMeal=new WeakMap();
function customLabel(names,name){
 const cat=categoriesByMeal.get(names)?.get(name);
 return cat?name+' · '+cat:name;
}
const controls={date:$('date'),pax,food:$('food'),name:$('mealName'),meal:$('mealKind'),timing:$('mealTime')};
function remember(){
 const f=meals[active];
 for(const [k,input] of Object.entries(controls))f[k]=input.value.trim();
 f.dishes=selected;
}
function mealTitle(f,i){return f.name||f.meal||'Meal '+(i+1)}
function describePlan(){
 remember();
 const dates=[...new Set(meals.map(f=>f.date))].sort();
 const days=dates.length;
 const current=meals[active],dayNumber=dates.indexOf(current.date)+1;
 $('planCount').textContent=days+' day'+(days===1?'':'s')+' · '+meals.length+' meal'+(meals.length===1?'':'s');
 $('editingMeal').textContent='Day '+dayNumber+' · '+mealTitle(current,active);
 $('removeMeal').hidden=meals.length===1;
 $('addMeal').disabled=$('addDay').disabled=meals.length>=30;
 shortcuts.querySelectorAll('button').forEach(b=>b.disabled=meals.length>=30);
 $('mealKind').required=meals.length>1||!!meals[active].name||!!meals[active].timing;
 $('mealKind').parentElement.firstChild.textContent=$('mealKind').required?'Meal *':'Meal';
 $('menuTitle').textContent='Day '+dayNumber+' · '+mealTitle(current,active)+' menu';
 $('planTabs').replaceChildren();
 const summary=document.createElement('summary');
 summary.textContent='Review all menus ('+meals.length+')';
 planSummary.replaceChildren(summary);
 dates.forEach((date,index)=>{
  const day=meals.filter(f=>f.date===date).sort(K.compareMeals);
  const box=document.createElement('section'),heading=document.createElement('strong');
  box.className='meal-day';
  heading.textContent='Day '+(index+1)+' · '+(date?new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Choose date');
  const cards=document.createElement('div');cards.className='meal-cards';
  box.append(heading,cards);
  $('planTabs').append(box);
  planSummary.append(heading.cloneNode(true));
  day.forEach(f=>{
  const i=meals.indexOf(f);
  const b=document.createElement('button');
  b.type='button';b.className='minor';b.setAttribute('aria-pressed',String(active===i));
  const title=mealTitle(f,i),meta=[f.name&&f.name!==f.meal?f.meal:'',f.timing,f.pax?f.pax+' guests':'',f.dishes.size+(f.dishes.size===1?' dish':' dishes')].filter(Boolean).join(' · ');
  b.textContent=title;
  const small=document.createElement('small');small.textContent=meta;b.append(small);
  b.onclick=()=>{remember();switchMeal(i)};
  cards.append(b);
  const row=document.createElement('p'),heading=document.createElement('strong');
  heading.textContent=title+' · '+meta;
  row.append(heading,document.createElement('br'),f.food+' · '+([...f.dishes].map(n=>customLabel(f.dishes,n)).join(', ')||'Request menu suggestions'));
  planSummary.append(row);
  });
  const missing=K.dayMeals.filter(m=>!day.some(f=>f.meal===m));
  if(missing.length){
   const add=document.createElement('button');
   add.type='button';add.className='minor full-day';
   add.textContent='+ Add all meals';
   add.setAttribute('aria-label','Add all meals for Day '+(index+1));
   add.onclick=()=>{
    remember();
    const source=day.includes(current)?current:day[0];
    if(!source.date||!source.pax||(!source.meal&&(source.name||source.timing||source.dishes.size))){
     switchMeal(meals.indexOf(source));
     if(!source.meal&&(source.name||source.timing||source.dishes.size))$('mealKind').required=true;
     for(const field of [$('date'),pax,$('mealKind')])if(!field.reportValidity()){field.focus();break}
     return;
    }
    if(!K.completeDay(meals,source)){alert('This would exceed 30 meals. Add individual meals instead.');return}
    switchMeal(meals.indexOf(meals.find(f=>f.date===date&&f.meal===missing[0])));
   };
   const hint=document.createElement('span');hint.textContent=missing.join(' · ');
   box.append(add,hint);
  }
 });
}
function switchMeal(i){
 closeCustom();active=i;const f=meals[i];
 for(const [k,input] of Object.entries(controls))input.value=f[k];
 selected=f.dishes;page=1;selectedOnly=false;
 $('dishSearch').value='';$('dishCategory').value='';
 if(ready)renderDishes();else describePlan();
}
function addMeal(next){
 remember();
 if(meals.length>=30)return;
 const f=meals[active];
 let date=f.date;
 if(next){
  if(!$('date').reportValidity()){$('date').focus();return;}
  const d=new Date(meals.map(m=>m.date).sort().at(-1)+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()+1);date=d.toISOString().slice(0,10);
 }
 meals.push({date,pax:f.pax,food:f.food,name:'',timing:'',meal:next?'Breakfast':'',dishes:new Set()});
 switchMeal(meals.length-1);
 schedule.scrollIntoView({block:'start'});$('mealKind').focus({preventScroll:true});
}
$('addMeal').onclick=()=>addMeal(false);
$('addDay').onclick=()=>addMeal(true);
$('removeMeal').onclick=()=>{
 if(meals.length<2||!confirm('Remove this meal and its menu?'))return;
 meals.splice(active,1);switchMeal(Math.min(active,meals.length-1));
};
$('mealFields').oninput=describePlan;
function resetMeals(){active=0;selected=new Set();meals=[{}];describePlan()}
resetMeals();
function collectMeals(){
 remember();
 return meals.map((f,i)=>{
  if(!f.date||f.date<K.indiaDate()||!Number.isInteger(+f.pax)||+f.pax<1||+f.pax>100000||(!f.meal&&meals.length>1)){
   switchMeal(i);schedule.scrollIntoView({block:'start'});form.reportValidity();
   throw Error('Check the date, guest count and meal type for meal '+(i+1));
  }
  return {date:f.date,pax:+f.pax,food:f.food,name:f.name||f.meal,meal:f.meal,timing:f.timing,dishes:[...f.dishes]};
 }).sort(K.compareMeals);
}
const customBox=document.createElement('div');
customBox.innerHTML=`<div class="menu-summary"><span>Can’t find a vegetarian dish?</span><button class="btn" type="button" id="newDish" aria-expanded="false" aria-controls="customEditor">+ Add new dish</button></div>
<div id="customEditor" hidden><div class="menu-filters"><label>Dish category *<select id="customCategory" aria-required="true"></select></label><label>Dish name<input id="customName" autocomplete="off" placeholder="e.g. Mango Shrikhand"></label></div>
<div class="menu-summary"><button type="button" class="btn" id="addCustom">Add to this meal</button><button type="button" class="minor" id="cancelCustom">Cancel</button></div>
<small>Kalash will confirm availability and pricing for your request.</small></div>
<div id="customStatus" role="status"></div><div class="selected-dishes" id="customChips"></div>`;
$('menuTools').querySelector('.menu-filters').after(customBox);
const dishKey=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();

function closeCustom(){
 $('customEditor').hidden=true;$('newDish').setAttribute('aria-expanded','false');
 $('customName').value='';$('customStatus').textContent='';
}
$('newDish').onclick=()=>{
 if(!$('customEditor').hidden){closeCustom();return}
 const cats=K.categories(catalogue);
 if(!cats.includes('Other'))cats.push('Other');
 $('customCategory').replaceChildren(new Option('Choose category',''),...cats.map(c=>new Option(c,c)));
 $('customCategory').value=$('dishCategory').value;
 $('customEditor').hidden=false;$('newDish').setAttribute('aria-expanded','true');
 $('customStatus').textContent='';$('customName').value=$('dishSearch').value.trim();$('customName').focus();
};
$('cancelCustom').onclick=()=>{closeCustom();$('newDish').focus()};
$('customName').onkeydown=e=>{
 if(e.isComposing)return;
 if(e.key==='Enter'){e.preventDefault();$('addCustom').click()}
 if(e.key==='Escape'){e.preventDefault();$('cancelCustom').click()}
};
function customItems(names){
 const tags=categoriesByMeal.get(names);
 return [...names].filter(n=>tags?.has(n)).map(name=>({name,cat:tags.get(name),aliases:[]}));
}
$('addCustom').onclick=()=>{
 const raw=$('customName').value.trim(),name=raw.replace(/\s+/g,' '),key=dishKey(name);
 const warn=message=>{$('customStatus').textContent=message;$('customName').focus()};
 if(!key||name.length>160||/[\x00-\x1f\x7f]/.test(raw)||!/[\p{L}\p{N}]/u.test(name))return warn('Enter a dish name of up to 160 characters.');
 const match=catalogue.find(d=>dishKey(d.name)===key);
 const chosen=match?.name||name;
 if([...selected].some(n=>dishKey(n)===key))return warn('Already selected for this meal.');
 if(selected.size>=K.MAX_SELECTION)return warn('Maximum '+K.MAX_SELECTION+' dishes per meal.');
 if(!match){
  const category=$('customCategory').value;
  if(!category){$('customStatus').textContent='Choose a category for this dish.';$('customCategory').focus();return}
  if(!categoriesByMeal.has(selected))categoriesByMeal.set(selected,new Map());
  categoriesByMeal.get(selected).set(chosen,category);
 }
 selected.add(chosen);closeCustom();page=1;$('dishSearch').value='';$('dishCategory').value='';
 renderDishes();$('customStatus').textContent='Added '+chosen+' to '+mealTitle(meals[active],active)+'.';$('newDish').focus();
};
function showCustom(){
 const chips=$('customChips');chips.replaceChildren();
 for(const {name} of customItems(selected)){
 const b=document.createElement('button');b.type='button';b.textContent=customLabel(selected,name)+' ×';b.setAttribute('aria-label','Remove request '+name);
 b.onclick=()=>{selected.delete(name);renderDishes()};chips.append(b);
 }
}
function renderDishes(){
 const r=K.filterDishes([...customItems(selected),...catalogue],{query:$('dishSearch').value,category:$('dishCategory').value,selectedOnly,selected,page});page=r.page;
 const root=$('choices');root.replaceChildren();for(const dish of r.items){const label=document.createElement('label'),input=document.createElement('input'),body=document.createElement('span'),name=document.createElement('strong'),cat=document.createElement('small');label.className='dish-card';input.type='checkbox';input.checked=selected.has(dish.name);input.setAttribute('aria-label',dish.name);name.textContent=dish.name;cat.textContent=dish.cat;body.append(name,cat);label.append(input,body);input.onchange=()=>{if(input.checked){if(selected.size>=K.MAX_SELECTION){input.checked=false;$('catalogStatus').textContent='Maximum '+K.MAX_SELECTION+' dishes per meal.';return}selected.add(dish.name)}else selected.delete(dish.name);if(selectedOnly||categoriesByMeal.get(selected)?.has(dish.name))renderDishes();else renderSelection()};root.append(label)}
 if(!r.items.length){const p=document.createElement('p');p.textContent='No matching dishes. Use “+ Add new dish” above to request one.';root.append(p)}
 $('pageStatus').textContent=r.total+' results · Page '+r.page+' of '+r.pages;$('prevPage').disabled=r.page<=1;$('nextPage').disabled=r.page>=r.pages;renderSelection()
}
function renderSelection(){describePlan();showCustom();$('customStatus').textContent='';$('dishCount').textContent=selected.size+' of '+K.MAX_SELECTION+' selected';$('summaryCount').textContent='('+selected.size+')';$('clearDishes').disabled=!selected.size;$('viewSelected').setAttribute('aria-pressed',String(selectedOnly));const root=$('selectedDishes');root.replaceChildren();for(const name of selected){const b=document.createElement('button');b.type='button';b.textContent=customLabel(selected,name)+' ×';b.setAttribute('aria-label','Remove '+name);b.onclick=()=>{selected.delete(name);renderDishes()};root.append(b)}if(!selected.size)root.textContent='No dishes selected yet.'}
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
  'Event: ' + q.type,
  ...(q.functions?q.functions.map(f=>[f.date,f.name,f.meal===f.name?'':f.meal,f.timing,f.pax+' guests',f.food].filter(Boolean).join(' · ')+'\n'+(f.dishes.join(', ')||'Please suggest a menu.')):['Date: '+q.date,'Guests: '+q.pax,'Food: '+q.food]),
  q.venue && 'Venue: ' + q.venue,
  q.notes && 'Notes: ' + q.notes, !q.functions && 'Menu:\n' + menu,
  'Open costing (Kalash owner login required)\n'+location.origin+'/owner.html?ref='+encodeURIComponent(q.id)
 ].filter(Boolean).join('\n');
}
const submitLabel = $('submitEnquiry').textContent;
form.addEventListener('input', () => {
 if (!$('enquiryAction').hidden) return;
 $('enquiryAction').hidden=false;
 $('result').hidden=true;
});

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

function prepareChat(q, phone) {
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
 if (!longMenu) chat.click();
}
let pending=null;
form.onsubmit=async e=>{
 e.preventDefault();
 if($('enquiryAction').hidden||$('submitEnquiry').disabled)return;
 $('error').hidden=true;
 if(!$('customEditor').hidden&&$('customName').value.trim()){
 $('customStatus').textContent='Add your dish or cancel before submitting.';$('customName').focus();return;
 }
 if(!form.reportValidity())return;
 const button=$('submitEnquiry');let q;
 try{
  const f=new FormData(form);if(!f.get('consent'))throw Error('Please confirm your consent');if(f.get('website'))throw Error('Invalid form submission');
  const functions=collectMeals(),first=functions[0];
  const input={...Object.fromEntries(f),date:first.date,pax:first.pax,food:first.food,selectedDishes:first.dishes};
  if(functions.length>1||first.name||first.timing){
   if(!first.meal)throw Error('Choose a meal type.');
   input.functions=functions;
  }
  const details=meals.map((m,i)=>{
   const groups=new Map();
   for(const {name,cat} of customItems(m.dishes)){
    if(!groups.has(cat))groups.set(cat,[]);
    groups.get(cat).push(name);
   }
   if(!groups.size)return '';
   const heading=[m.date,mealTitle(m,i),m.timing].filter(Boolean).join(' · ');
   return heading+' — '+[...groups].map(([cat,names])=>cat+' ('+names.join(', ')+')').join(' / ');
  }).filter(Boolean);
  if(details.length){
   input.notes=[input.notes.trim(),'Custom dishes · '+details.join(' | ')].filter(Boolean).join('\n');
   if(input.notes.length>1000)throw Error('Custom dish details and additional requirements exceed 1,000 characters. Shorten the notes or split the enquiry.');
  }
  const fingerprint=JSON.stringify(input);
  if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,id:crypto.randomUUID()};
  const id=pending.id;q=K.create(input,id,new Date(),K.indiaDate(),ready?[...catalogue,...meals.flatMap(m=>customItems(m.dishes))]:[]);
  const payload={id:q.id,name:q.name,mobile:q.mobile,type:q.type,date:q.date,pax:q.pax,venue:q.venue,food:q.food,notes:q.notes,selectedDishes:q.selectedDishes,consent:true,website:''};
  if(input.functions){
   payload.functions=q.functions=input.functions;
   if(new Blob([JSON.stringify(payload)]).size>48000)throw Error('Menu too large. Reduce the number of dishes or send separate enquiries.');
  }
  button.disabled=true;button.textContent='Saving…';form.inert=true;
  const r=await fetch('/api/enquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(20000)});
  const v=await r.json();if(!r.ok||!v.ok||v.id!==id)throw Error(v.error||'Cloud submission failed. Retry without changing details.');
  last=q;pending=null;
  const count=q.functions?q.functions.reduce((n,f)=>n+f.dishes.length,0):q.selectedDishes.length;
  const scope=q.functions?q.functions.length+(q.functions.length===1?' meal':' meals'):q.pax+' guests';
  $('ref').textContent='Enquiry reference: '+id.slice(0,8).toUpperCase()+' · '+scope+' · '+count+(count===1?' dish':' dishes');
  closeCustom();form.reset();$('date').min=K.indiaDate();resetMeals();selectedOnly=false;page=1;if(ready)renderDishes();
  form.inert = false;
  $('enquiryAction').hidden=true;
  $('result').querySelector('details').open=false;
  $('result').hidden=false;
  prepareChat(q, v.businessWhatsApp);
 }catch(err){$('error').textContent=err.message||'Unable to send enquiry. Retry with the same details.';$('error').hidden=false}
 finally{button.disabled=false;button.textContent=submitLabel;form.inert=false}
};
try{
 const old=K.readQueue(localStorage);if(old.length){$('oldEnquiries').hidden=false;$('oldEnquiries').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(K.readQueue(localStorage),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='kalash-previous-browser-enquiries.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}}
}catch{}
$('download').onclick=()=>{if(!last)return;const url=URL.createObjectURL(new Blob([JSON.stringify([last],null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='kalash-enquiry-'+last.id.slice(0,8)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};

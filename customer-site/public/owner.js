'use strict'
const $=id=>document.getElementById(id),page=$('page'),msg=s=>$('alert').textContent=s,esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),money=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2})
const alertRef=new URLSearchParams(location.search).get('ref')
if(alertRef&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(alertRef))history.replaceState(null,'',location.pathname+'#'+alertRef)
const groups=['Grocery & food','Manpower','Disposable','Gas','Transport','Equipment','Vendor','Other']
let id='',eventData,functions,sheet,revision,active=0,dirty=false,file=null,loading=false,oldHash=''
async function api(op,data={}){
 const r=await fetch('/api/owner',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,id,...data}),cache:'no-store',signal:AbortSignal.timeout(35000)})
 if(r.ok&&op==='pdf')return r.blob()
 const v=await r.json()
 if(!r.ok){if(r.status===401&&op!=='login')login();throw Error(v.error||'Please retry')}
 return v
}
function login(){
 $('exit').hidden=true;page.replaceChildren($('login').content.cloneNode(true))
 $('signin').onsubmit=async ev=>{ev.preventDefault();let f=ev.target,b=f.querySelector('button');b.disabled=true
 try{let list=await api('login',Object.fromEntries(new FormData(f)));f.reset();if(dirty&&sheet){draw();msg('Signed in again. Save your edits.')}else await openPage(list)}
 catch(x){msg(x.message)}finally{b.disabled=false}}
}
$('exit').onclick=async()=>{if(dirty&&!confirm('Discard unsaved edits?'))return;try{await api('logout');dirty=false;location.reload()}catch(x){msg(x.message)}}
const addedRoles=['Ghati','Tie Waiter','CC Boys','Model','Pyaro']
const staffRow=role=>[1,role,0,0,'staff']
function addMissingRoles(m){
 if(m.staffVersion>=2)return
 const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^teiwaiter$/,'tiewaiter').replace(/^ccboy$/,'ccboys')
 const roles=new Set(m.rows.filter(r=>r[0]===1).map(r=>normalize(r[1])))
 const missing=addedRoles.filter(k=>!roles.has(normalize(k))).map(staffRow)
 if(m.rows.length+missing.length>2000)return
 m.rows.splice(m.rows.findLastIndex(r=>r[0]===1)+1,0,...missing)
 m.staffVersion=2
}
function base(f){return {pax:f.pax,margin:25,staffVersion:2,rows:['Chef','Helper','Waiter','Massi',...addedRoles].map(staffRow).concat(['Plate','Bowl','Glass','Spoon'].map(k=>[2,k,0,0,'pcs']),groups.slice(3).map((k,i)=>[i+3,k,1,0,i?'job':'cyl'])),note:''}}
function grocery(f,r){
 const rows=[],items=r.grocery?.items||[],missing=new Set((r.grocery?.missing||[]).map(x=>x.dish)),known=new Map(r.dishes.map(d=>[d.name,d]))
 const lookup=new Map(r.dishes.map(d=>[d.id,f.dishes.indexOf(d.name)]))
 for(let x of items){
 const parts=x.parts?.map(([id,w])=>[lookup.get(id),w])
 if(r.dishes.some(d=>d.id)&&(!parts?.length||parts.some(([i])=>!(i>=0))))throw Error('Incomplete ingredient mapping')
 rows.push([0,x.name,Math.ceil(x.quantity*1000)/1000,x.rate>0?x.rate:null,x.unit,parts])
 }
 for(let d of f.dishes)if(!items.length||missing.has(d)||!known.has(d)){
 let rate=known.get(d)?.rate;rows.push([0,d,f.pax,rate>0?rate:null,'guest',[[f.dishes.indexOf(d),1]]])
 }
 return {rows,note:(r.centralNote?r.centralNote+' ':'')+(items.length?'MenuCost ingredients · quantities rounded up to 0.001 unit. ':'')+(rows.length>items.length?'Rows marked guest use a dish rate per guest. ':'')+'Check all provisional rates and portions.'}
}
function newIndex(f){
 return f.dishes.map(name=>({name,mode:'own',vendor:'',unit:'guest',fee:null}))
}
function linkRows(f,m,g,legacy){
 const menu=newIndex(f)
 if(!legacy)m.rows.unshift(...g.rows)
 else{
 const byName=new Map(g.rows.map(r=>[JSON.stringify([r[1],r[4]]),r]))
 for(const row of m.rows){
 if(row[0]!==0)continue
 const key=JSON.stringify([row[1],row[4]]),match=byName.get(key)
 if(match?.[5]){row[5]=match[5];byName.delete(key)}
 }
 for(const row of byName.values())m.rows.push([0,row[1],row[2],null,row[4],row[5]])
 }
 m.index=menu
 m.note=legacy?'Saved quantities and rates retained. New ingredients need rates. Review extra grocery and vendor rows for duplicates.':g.note
}
async function loadEstimates(){
 for(let i=0;i<functions.length;i++){
 const f=functions[i],m=sheet.meals[i];page.textContent='Preparing meal '+(i+1)+' of '+functions.length+'…'
 if(!f.dishes.length){m.rows.unshift([0,'Food total',1,null,'meal']);m.note='No dishes selected. Enter the meal cost.';continue}
 try{const g=grocery(f,await api('estimate',{index:i}));linkRows(f,m,g,false)}
 catch(x){if($('signin'))throw x;linkRows(f,m,{rows:f.dishes.map((name,j)=>[0,name,f.pax,null,'guest',[[j,1]]]),note:'MenuCost estimate unavailable. Enter material rates per guest.'},false)}
 }
}
async function enableIndex(){
 const i=active,f=functions[i],m=sheet.meals[i]
 page.inert=true;msg('Matching saved ingredients…')
 try{
 const g=grocery(f,await api('estimate',{index:i}))
 if(m!==sheet.meals[active]||location.hash!==oldHash)return
 linkRows(f,m,g,true);dirty=true;file=null;draw();msg('Check allocations before saving. Leave without saving to restore the original sheet.')
 }catch(x){msg(x.message+' Your saved costs have not changed.')}
 finally{page.inert=false}
}
function indexPanel(m,f){
 if(!f.dishes.length)return ''
 if(!m.index)return '<section><h2>Dish cost index</h2><p>Match the saved grocery list to the dishes in this meal. Review the results before saving.</p><button id="enable">Enable dish costing</button></section>'
 return `<section class="dishbox"><div class="line spread"><h2>Dish cost index</h2><small>${m.pax} guests · ${m.index.length} dishes</small></div>
 <div class="dishStats"><div><small id="dishTitle">Dish subtotal</small><b id="dishSum"></b></div><div><small>Per guest</small><b id="dishGuest"></b></div><div><small>Pending</small><b id="dishPending"></b></div></div>
 <div id="dishFoot"></div><small>All dishes in this meal. Extra expenses are listed separately below.</small>
 <div class="dishTools"><input id="dishSearch" aria-label="Search dish or vendor" type="search" placeholder="Search dish or vendor"><select id="dishFilter" aria-label="Filter dishes"><option value="all">All dishes</option><option value="pending">Pending</option><option value="own">Own kitchen</option><option value="with">With material</option><option value="without">Without material</option></select><select id="dishSort" aria-label="Sort dishes"><option value="menu">Menu order</option><option value="cost">Highest cost</option><option value="name">Name A–Z</option></select></div>
 <div class="line spread"><small id="dishCount" role="status"></small><button type="button" class="supplyLink" id="dishReset">Reset view</button></div>
 <div class="dishGrid dishHead"><span>Dish / preparation</span><span>Per guest</span><span>Total</span></div>
 <div id="dishList">${m.index.map((d,i)=>`<details class="dish" name="meal-dish" id="dishItem${i}">
 <summary class="dishGrid"><span>${esc(d.name)}<small id="dishMode${i}"></small></span><span id="dishEach${i}"></span><b id="dishAmount${i}"></b></summary>
 <div class="dishFields">
 <label>Prepared by<select data-dish="${i}" data-key="mode" aria-label="${esc(d.name)} preparation">${[['own','Own kitchen'],['with','Vendor · With material'],['without','Vendor · Without material']].map(([value,label])=>'<option value="'+value+'" '+(value===d.mode?'selected':'')+'>'+label+'</option>').join('')}</select></label>
 <label data-kitchen ${d.mode!=='own'?'hidden':''}>Chef qty<input data-dish="${i}" data-key="chefQty" type="number" min="0" max="10000" step="1" value="${d.chefQty??''}" placeholder="0" aria-label="${esc(d.name)} chef quantity"></label>
 <label data-kitchen ${d.mode!=='own'?'hidden':''}>Rate per chef ₹<input data-dish="${i}" data-key="chefRate" type="number" min="0" max="100000000" step="0.01" value="${d.chefRate??''}" placeholder="0" aria-label="${esc(d.name)} rate per chef"></label>
 <label data-outsourced ${d.mode==='own'?'hidden':''}>Vendor name<input data-dish="${i}" data-key="vendor" maxlength="100" value="${esc(d.vendor)}" placeholder="Optional"></label>
 <label data-outsourced ${d.mode==='own'?'hidden':''}>Charge by<select data-dish="${i}" data-key="unit"><option value="guest">Per guest</option><option value="fixed" ${d.unit==='fixed'?'selected':''}>Fixed total</option></select></label>
 <label data-outsourced ${d.mode==='own'?'hidden':''}><span id="feeLabel${i}">Rate ₹</span><input type="number" min="0" max="100000000" step="0.01" data-dish="${i}" data-key="fee" value="${d.fee??''}" required placeholder="Enter rate"></label></div>
 <div class="dishSummary" id="parts${i}"></div><details class="recipe" id="recipe${i}"><summary>Material breakdown</summary><div id="lines${i}"></div></details><small id="dishHelp${i}"></small></details>`).join('')}</div></section>`
}
function filterDishes(m){
 const term=$('dishSearch').value.trim().toLowerCase(),mode=$('dishFilter').value,sort=$('dishSort').value
 const list=$('dishList'),items=m.index.map((d,i)=>$('dishItem'+i))
 let count=0
 items.forEach((row,i)=>{
 const d=m.index[i]
 row.hidden=!(d.name+' '+(d.vendor&&d.mode!=='own'?d.vendor:'')).toLowerCase().includes(term)||(mode==='pending'?row.dataset.pending!=='yes':mode!=='all'&&mode!==d.mode)
 if(!row.hidden)count++
 })
 if(sort==='cost')items.sort((a,b)=>+b.dataset.cost- +a.dataset.cost)
 if(sort==='name')items.sort((a,b)=>a.querySelector('summary span').firstChild.textContent.localeCompare(b.querySelector('summary span').firstChild.textContent))
 items.forEach((row,i)=>{if(list.children[i]!==row)list.insertBefore(row,list.children[i])})
 $('dishCount').textContent=count?count+' of '+items.length+' dishes · Tap a dish to edit':'No matching dishes'
}
function wireIndex(m){
 if($('dishList')){
 for(const key of ['dishSearch','dishFilter','dishSort'])$(key).oninput=()=>filterDishes(m)
 $('dishReset').onclick=()=>{$('dishSearch').value='';$('dishFilter').value='all';$('dishSort').value='menu';filterDishes(m)}
 $('dishList').onclick=e=>{
 const header=e.target.closest('summary.dishGrid')
 if(header){
 const selected=header.parentElement
 if(!selected.open){
 for(const other of e.currentTarget.querySelectorAll('.dish[open]')){
 if(other!==selected)other.open=false
 }
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{
 if(selected.open&&header.getBoundingClientRect().top<0)header.scrollIntoView({block:'start'})
 })
 }
 return
 }
 const btn=e.target.closest('[data-grocery]')
 if(!btn)return
 $('group0').open=true
 const row=$('row'+btn.dataset.grocery),field=row.querySelector('input:invalid')||row.querySelector('[data-col="3"]')
 field.focus();field.select()
 }
 $('dishList').addEventListener('focusout',()=>setTimeout(()=>{if($('dishList')&&!$('dishList').contains(document.activeElement)&&sheet.meals[active]===m)filterDishes(m)},0))
 }
 if($('enable'))$('enable').onclick=enableIndex
 for(const el of page.querySelectorAll('[data-dish]')){
 el.oninput=()=>{
 const {dish,key}=el.dataset,d=m.index[+dish]
 if(key==='mode'){
 if(d.mode!=='own'&&el.value!=='own'&&el.value!==d.mode)d.fee=null
 if(el.value!=='own'&&d.lastMode&&el.value!==d.lastMode)d.fee=null
 if(el.value!=='own')d.lastMode=el.value
 const parent=el.closest('.dish')
 parent.querySelectorAll('[data-kitchen]').forEach(x=>x.hidden=el.value!=='own')
 parent.querySelectorAll('[data-outsourced]').forEach(x=>x.hidden=el.value==='own')
 parent.querySelector('[data-key=fee]').value=d.fee??''
 }
 if(key==='unit'&&el.value!==d.unit){d.fee=null;el.closest('.dish').querySelector('[data-key=fee]').value=''}
 if(key==='chefRate'||key==='chefQty'){
 d[key]=el.validity.valid?+el.value:null
 if(key==='chefRate'&&d.chefRate>0&&!d.chefQty){
 d.chefQty=1
 el.closest('.dish').querySelector('[data-key=chefQty]').value='1'
 }
 }else d[key]=key==='fee'?(el.validity.valid?+el.value:null):el.value
 edit()
 }
 }
}
function indexTotals(m,a){
 if(!m.index)return
 const labels=[],lines=m.index.map(()=>[])
 m.rows.forEach(([,name,,,unit,parts],j)=>{
 if(!parts||!a.effective[j].included)return
 const {qty,amount}=a.effective[j],activeParts=parts.filter(([i])=>m.index[i].mode!=='with')
 const w=activeParts.reduce((s,[,v])=>s+v,0)
 for(const [i,v] of activeParts)lines[i].push('<div class="line spread"><span><button type="button" class="supplyLink" data-grocery="'+j+'">'+esc(name)+'</button>'+' · '+(qty==null?'—':+(qty*v/w).toFixed(5))+' '+esc(unit)+'</span><b>'+(amount==null?'Pending':money(amount*v/w))+'</b></div>')
 })
 a.dishes.forEach((x,i)=>{
 const d=m.index[i],hasVendor=d.mode!=='own'
 $('recipe'+i).hidden=d.mode==='with'
 $('lines'+i).innerHTML=lines[i].join('')+'<small>Select an ingredient to edit its meal quantity or rate. Shared ingredients affect all linked dishes.</small>'
 $('feeLabel'+i).textContent=(d.mode==='without'?'Service':'All-in')+' ₹ '+(d.unit==='guest'?'/ guest':'total')
 const row=$('dishItem'+i)
 row.dataset.cost=x.missing?-1:x.amount
 row.dataset.pending=x.missing?'yes':'no'
 $('dishMode'+i).textContent=(hasVendor?(d.mode==='with'?'With material':'Without material')+(d.vendor?' · '+d.vendor:''):'Own kitchen')
 $('dishEach'+i).textContent=x.missing?'—':money(x.amount/m.pax)
 $('dishAmount'+i).textContent=x.missing?'Pending':money(x.amount)
 $('dishHelp'+i).textContent=d.mode==='own'?'Enter a shared chef once in Manpower. Leave these chef fields empty for that chef.':d.mode==='with'?'Vendor rate includes ingredients. Linked groceries are excluded for this dish.':'Enter the service charge only. Your groceries are included separately.'
 $('parts'+i).textContent=[d.mode==='with'?'Vendor supplies materials':'Your materials '+money(x.material),hasVendor?'Vendor '+(d.fee==null?'pending':money(x.fee)):(x.chefPending?'Check chef qty and rate':'Chef '+money(x.chef)),!x.missing?money(x.amount/m.pax)+' / guest':!x.linked&&d.mode!=='with'?'No linked ingredients. Add a material rate.':'Check missing rates.'].filter(Boolean).join('  ·  ')
 if(hasVendor)labels.push(esc(d.name)+' · '+esc(d.vendor||'Vendor')+' · '+(d.fee===null?'pending':money(x.fee)))
 })
 const sum=a.dishes.reduce((n,x)=>n+x.amount,0),pending=a.dishes.filter(x=>x.missing).length
 $('dishTitle').textContent=pending?'Known costs':'Dish subtotal'
 $('dishSum').textContent=money(sum)
 $('dishGuest').textContent=pending?'—':money(sum/m.pax)
 $('dishPending').textContent=pending
 for(const opt of $('dishFilter').options){
 const count=opt.value==='all'?m.index.length:opt.value==='pending'?pending:m.index.filter(d=>d.mode===opt.value).length
 opt.dataset.title??=opt.textContent
 opt.textContent=opt.dataset.title+' ('+count+')'
 }
 if(!$('dishList').contains(document.activeElement))filterDishes(m)
 const chefTotal=a.dishes.reduce((s,d)=>s+d.chef,0)
 $('chefDetail').textContent=chefTotal?'Dish chefs '+money(chefTotal)+' already included in Manpower. Enter only additional staff below.':'Use the Chef row for shared staff. Count each chef only once.'
 $('dishFoot').textContent='Materials '+money(a.dishes.reduce((s,d)=>s+d.material,0))+'  ·  Chefs '+money(chefTotal)+'  ·  Vendors '+money(a.vendor)
 $('vendorDetail').innerHTML=labels.length?labels.join('<br>')+'<p>Already included. Enter only extra vendor charges below.</p>':'No outsourced dishes. Use this section for extra vendor charges.'
 $('groceryDetail').textContent='Quantities exclude vendor-supplied materials. Changes to a shared ingredient are split by recipe quantity.'
}
async function openPage(list){
 if(loading)return
 loading=true;msg('');file=null;active=0;oldHash=location.hash;id=oldHash.slice(1)
 try{
 if(!id){list=list||await api('list');$('exit').hidden=false
 page.innerHTML='<div class=cap>Owner workspace</div><h1>Enquiries</h1><p>Latest 100 requests · Select an event to cost it.</p><input id=find placeholder="Search name or venue" aria-label="Search enquiries"><div id=inbox></div>'
 $('find').oninput=()=>{$('inbox').innerHTML=list.filter(x=>(x.name+' '+x.venue+' '+x.id).toLowerCase().includes($('find').value.toLowerCase())).map(x=>'<a class=card href="#'+esc(x.id)+'"><div class="line spread"><b>'+esc(x.name)+'</b><span>'+esc(x.event_date)+' →</span></div>'+esc(x.venue)+' · '+esc(x.id.slice(0,8).toUpperCase())+'</a>').join('')||'<p>No matching enquiries.</p>'};$('find').oninput();return}
 let v=await api('open');$('exit').hidden=false;eventData=v.event;functions=v.functions
 revision=v.saved?.revision||0;sheet=v.saved?.sheet||{meals:functions.map(base)}
 if(revision)sheet.meals.forEach(addMissingRoles)
 else await loadEstimates()
 sheet.meals.forEach(includeSupplies)
 draw()
 }catch(x){if(!$('signin'))page.innerHTML='<a href="/owner.html">Open enquiries</a>';msg(x.message)}
 finally{loading=false;if(location.hash!==oldHash)openPage()}
}
onhashchange=()=>{if(dirty&&!confirm('Discard unsaved edits?'))return history.replaceState(null,'',location.pathname+oldHash);dirty=false;openPage()}
onbeforeunload=ev=>{if(dirty){ev.preventDefault();ev.returnValue=true}}
const standardSupplies={'Tissue paper':'pcs','Hand gloves':'pair','Mask':'pcs','Cleaning cloth':'pcs','Cleaning chemical':'L','Garbage bag':'pcs','Table roll':'roll','Packing roll':'roll','Silver foil':'roll'}
function supplyKey(k){
 const id=k.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 const aliases={tissue:'tissuepaper',tissues:'tissuepaper',tissuepapers:'tissuepaper',gloves:'handgloves',glove:'handgloves',handglove:'handgloves',masks:'mask',facemask:'mask',cleaningcloths:'cleaningcloth',chemical:'cleaningchemical',chemicals:'cleaningchemical',cleaningchemicals:'cleaningchemical',garbagebags:'garbagebag',tablerolls:'tableroll',packingrolls:'packingroll',silverfoilroll:'silverfoil'}
 return Object.hasOwn(aliases,id)?aliases[id]:id
}
function includeSupplies(m){
 if(m.supplyVersion>=1)return
 const existing=new Set(m.rows.filter(row=>row[0]===2).map(row=>supplyKey(row[1])))
 const additions=Object.entries(standardSupplies).filter(([k])=>!existing.has(supplyKey(k))).map(([k,unit])=>[2,k,0,0,unit,null,{basis:'manual',qty:0,extra:0,pack:1,unit}])
 if(m.rows.length+additions.length>2000)return
 m.rows.splice(m.rows.findLastIndex(r=>r[0]===2)+1,0,...additions)
 m.supplyVersion=1
}
const supplyTypes={
 'Plates':['Plate','Dinner plate','Quarter plate','Snack plate','Dessert plate','Compartment plate','Leaf plate'],
 'Bowls & serving':['Bowl','Soup bowl','Chaat bowl','Sweet bowl','Ice cream cup','Dona','Sauce cup'],
 'Drinks':['Glass','Water glass','Juice glass','Tea cup','Coffee cup','Cup lid','Straw','Stirrer'],
 'Cutlery':['Spoon','Fork','Knife','Soup spoon','Dessert spoon','Toothpick','Skewer'],
 'Table & hygiene':['Tissue paper','Paper napkin','Wet wipe','Hand gloves','Mask','Hair cap','Cleaning cloth','Cleaning chemical','Garbage bag','Table cover','Table roll'],
 'Packing':['Lunch box','Sweet box','Food container','Container lid','Foil sheet','Cling film roll','Packing roll','Silver foil','Carry bag','Paper bag']
}
function supplyPanel(m){
 return `<div class="dishSummary"><span id="supplyPerGuest"></span> · Tap a unit to change packs or calculate by guest.</div>
 <datalist id="supplyOptions">${Object.values(supplyTypes).flat().filter(k=>!m.rows.some(row=>row[0]===2&&supplyKey(row[1])===supplyKey(k))).map(k=>'<option value="'+esc(k)+'"></option>').join('')}</datalist>
 <dialog id="supplyBox"><form id="supplyForm">
 <div class="line spread"><h2>Disposable planner</h2><button type="button" id="supplyCancel" aria-label="Close planner">×</button></div>
 <p class="muted">${m.pax} guests · ${esc(functions[active].name||functions[active].meal)}</p>
 <label>Item<select id="supplyItem"><option value="">Custom item</option>${Object.entries(supplyTypes).map(([cat,items])=>'<optgroup label="'+cat+'">'+items.map(k=>'<option>'+k+'</option>').join('')+'</optgroup>').join('')}</select></label>
 <label id="supplyCustom">Item name<input id="supplyName" maxlength="80" placeholder="e.g. Kulhad"></label>
 <label>Purchase unit<select id="supplyUnit"><option value="pcs">Piece</option><option value="pair">Pair</option><option value="roll">Roll</option><option value="L">Litre</option><option value="m">Metre</option><option value="kg">Kilogram</option><option value="bottle">Bottle</option><option value="box">Box</option><option value="packet">Packet</option></select></label>
 <div class="supplyGrid"><label>Quantity basis<select id="supplyBasis"><option value="guest">Per guest</option><option value="manual">Manual total</option></select></label>
 <label><span id="supplyQtyLabel">Pieces per guest</span><input id="supplyQty" required type="number" min="0" max="100000000" step="0.001"></label>
 <label>Extra %<input id="supplyExtra" required type="number" min="0" max="100" step=".01"></label>
 <label>Units per pack<input id="supplyPack" required type="number" min="1" max="100000" step="1"></label></div>
 <label><span id="supplyRateLabel">Rate per piece ₹</span><input id="supplyRate" type="number" min="0" max="100000000" step="any" placeholder="Pending"></label>
 <p id="supplyPreview" aria-live="polite"></p>
 <button class="green" id="applySupply">Apply item</button></form></dialog>`
}
function wireSupplies(m){
 const dialog=$('supplyBox'),form=$('supplyForm'),item=$('supplyItem'),name=$('supplyName'),basis=$('supplyBasis'),qty=$('supplyQty'),extra=$('supplyExtra'),pack=$('supplyPack'),rate=$('supplyRate')
 const unit=$('supplyUnit')
 let editing=-1
 const key=supplyKey
 const find=k=>m.rows.findIndex(row=>row[0]===2&&key(row[1])===key(k))
 function preview(){
 $('supplyCustom').hidden=!!item.value;name.required=!item.value
 const measured=['L','kg','m'].includes(unit.value)
 pack.parentElement.hidden=measured
 if(measured)pack.value=1
 $('supplyQtyLabel').textContent=unit.value+(basis.value==='guest'?' per guest':' total')
 qty.step=measured||basis.value==='guest'?'0.001':'1'
 $('supplyRateLabel').textContent=+pack.value>1?'Rate per pack ₹':'Rate per '+unit.selectedOptions[0].text.toLowerCase()+' ₹'
 const k=item.value||name.value.trim()
 const output=$('supplyPreview'),button=$('applySupply')
 button.disabled=true;button.textContent=editing<0?'Add item':'Update item'
 if(!k||!key(k)){output.textContent='Select an item or enter its name.';return}
 const i=find(k)
 if(i!==-1&&i!==editing){output.textContent='Already listed. Tap its name in the index to edit it.';return}
 if(!form.checkValidity()){output.textContent='Check the quantity, extra percentage and pack size.';return}
 const plan={unit:unit.value,basis:basis.value,qty:+qty.value,extra:+extra.value,pack:+pack.value}
 const pieces=disposablePieces(plan,m.pax),units=purchaseQty(plan,pieces)
 if(units>1e8){output.textContent='Quantity is too large.';return}
 const price=rate.value===''||(+rate.value===0&&units>0)?null:+rate.value
 output.textContent=pieces+' '+plan.unit+' needed · '+(plan.pack>1?units+' packs ('+units*plan.pack+' '+plan.unit+') · ':'')+(price===null?'Rate pending':money(Math.round(units*price*100)/100))
 button.disabled=false
 return [2,k,units,price,plan.pack>1?'pack × '+plan.pack+' '+plan.unit:plan.unit,null,plan]
 }
 function fill(i){
 editing=i
 const row=m.rows[i],plan=row?.[6]
 item.value=Object.values(supplyTypes).flat().includes(row?.[1])?row[1]:''
 name.value=item.value?'':row?.[1]||''
 unit.value=plan?.unit||'pcs'
 basis.value=plan?.basis||(row?'manual':'guest')
 qty.value=plan?.qty??row?.[2]??1;extra.value=plan?.extra??0;pack.value=plan?.pack??1;rate.value=row?.[3]||''
 preview()
 }
 $('addSupply').onclick=()=>{fill(-1);dialog.showModal()}
 page.querySelectorAll('[data-supply]').forEach(btn=>btn.onclick=()=>{fill(+btn.dataset.supply);dialog.showModal()})
 $('supplyCancel').onclick=()=>dialog.close()
 basis.onchange=()=>{if(basis.value==='guest'&&+qty.value===0)qty.value=1;preview()}
 pack.oninput=()=>{rate.value=''}
 form.oninput=preview
 unit.onchange=()=>{pack.value=1;rate.value='';preview()}
 item.onchange=()=>{
 if(!item.value)name.value=''
 if(editing<0&&item.value&&find(item.value)>=0){fill(find(item.value));return}
 if(editing<0&&item.value){unit.value=standardSupplies[item.value]||'pcs';basis.value=standardSupplies[item.value]?'manual':'guest'}
 preview()
 }
 form.onsubmit=ev=>{
 ev.preventDefault();const next=preview();if(!next)return
 if(editing>=0)m.rows[editing]=next
 else m.rows.splice(m.rows.findLastIndex(r=>r[0]===2)+1,0,next)
 dialog.close();dirty=true;file=null;draw();$('group2').open=true
 }
}

function staffKey(role){
 return role.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'').replace(/^teiwaiter$/,'tiewaiter').replace(/^ccboy$/,'ccboys')
}
function staffPanel(m){
 const roles=[...new Set(['Chef','Helper','Waiter','Massi',...addedRoles,'Captain','Cleaning','Rojiya','Rasoya',...m.rows.filter(r=>r[0]===1).map(r=>r[1])])]
 return `<div class="staffBar"><div class="line spread"><b id="staffSummary"></b><button type="button" id="staffAdd" class="green">+ Add staff</button></div>
 <small>Tap a role to plan by guest count or enter staff directly.</small><div id="chefDetail" class="dishSummary"></div></div>
 <dialog id="staffBox"><form id="staffForm">
 <div class="line spread"><h2>Manpower planner</h2><button type="button" aria-label="Close manpower planner" id="staffCancel">×</button></div>
 <p>${m.pax} guests · ${esc(functions[active].name||functions[active].meal)}</p>
 <label>Staff role<select id="staffRole"><option value="">Custom role</option>${roles.map(s=>'<option value="'+esc(s)+'">'+esc(s)+'</option>').join('')}</select></label>
 <label id="staffCustom">Role name<input id="staffName" maxlength="80" placeholder="Enter role"></label>
 <label>Quantity basis<select id="staffBasis"><option value="manual">Manual count</option><option value="guest">By guest count</option></select></label>
 <label id="staffManual">Number of staff<input id="staffQty" type="number" min="0" max="100000" required></label>
 <div class="supplyGrid" id="staffRatio"><label>Guests per staff member<input id="staffGuests" type="number" min="1" max="100000" required></label>
 <label>Extra staff<input id="staffExtra" type="number" min="0" max="100000" required></label></div>
 <label>Rate per person ₹<input type="number" min="0" step="0.01" max="100000000" id="staffRate" placeholder="Pending"></label>
 <p id="staffPreview" aria-live="polite"></p><button class="green" id="staffApply">Add staff</button></form></dialog>`
}
function wireStaff(m){
 const box=$('staffBox'),form=$('staffForm'),role=$('staffRole'),name=$('staffName'),basis=$('staffBasis'),qty=$('staffQty'),guests=$('staffGuests'),extra=$('staffExtra'),rate=$('staffRate'),apply=$('staffApply'),output=$('staffPreview')
 let index=-1
 const find=k=>m.rows.findIndex(r=>r[0]===1&&staffKey(r[1])===staffKey(k))
 function preview(){
 const manual=basis.value==='manual',label=role.value||name.value.trim()
 $('staffCustom').hidden=name.disabled=!!role.value;name.required=!role.value
 $('staffManual').hidden=qty.disabled=!manual
 $('staffRatio').hidden=guests.disabled=extra.disabled=manual
 apply.disabled=true;apply.textContent=index===-1?'Add staff':'Update staff'
 if(!staffKey(label)){output.textContent='Choose a role or enter its name.';return}
 if(index===-1&&find(label)>=0){output.textContent='Role already listed. Select it from Staff role to edit.';return}
 if(!form.checkValidity()){output.textContent='Check the count and rate. Use whole numbers for staff.';return}
 const n=manual?+qty.value:Math.ceil(m.pax/+guests.value)+(+extra.value)
 const price=rate.value===''?(n?null:0):+rate.value
 output.textContent=(manual?'':m.pax+' ÷ '+guests.value+' rounded up + '+extra.value+' extra → ')+n+' staff · '+(price===null?'Rate pending':money(Math.round(n*price*100)/100))
 apply.disabled=false
 return [1,label,n,price,'staff',null,manual?null:{basis:'guest',guests:+guests.value,extra:+extra.value}]
 }
 function fill(i,k=''){
 index=i
 const row=m.rows[i],plan=row?.[6]
 role.value=row?.[1]||k;name.value=''
 basis.value=plan?.basis==='guest'?'guest':'manual'
 qty.value=row?.[2]??1;guests.value=plan?.guests??'';extra.value=plan?.extra??0;rate.value=row?.[3]||''
 preview()
 }
 $('staffAdd').onclick=()=>{fill(-1);box.showModal()}
 $('staffCancel').onclick=()=>box.close()
 page.querySelectorAll('[data-staff]').forEach(b=>b.onclick=()=>{fill(+b.dataset.staff);box.showModal()})
 role.onchange=()=>fill(find(role.value),role.value)
 form.oninput=preview
 form.onsubmit=ev=>{
 ev.preventDefault();const row=preview();if(!row)return
 if(index>=0)m.rows[index]=row
 else m.rows.splice(m.rows.findLastIndex(r=>r[0]===1)+1,0,row)
 box.close();dirty=true;file=null;msg('');draw();$('group1').open=true
 }
}

function draw(){
 const selected=sheet.meals[active]
 if(selected.index)selected.index.forEach((d,i)=>{
 if(!selected.rows.some(r=>r[5]?.some(([j])=>i===j)))selected.rows.unshift([0,d.name,selected.pax,null,'guest',[[i,1]]])
 })
 $('exit').hidden=false;const e=eventData,m=sheet.meals[active],f=functions[active]
 page.innerHTML=`<nav><a href="/owner.html">← Enquiries</a><small>Ref ${esc(id.slice(0,8).toUpperCase())} · ${esc(e.event_type)}</small></nav>
 <h1>${esc(e.name)}</h1><div>${esc(e.venue)} · ${esc(e.mobile)}</div><div class=muted>${esc(e.notes)}</div>
 <section class="ownerActions">
 <div class="line spread"><b>Enquiry actions</b><small id="bookingState" role="status">${sheet.confirmedAt?'Booking confirmed':'Enquiry'}</small></div>
 <div class="actionGrid">
 <button id="openCost" class="green">Open costing</button><button id="showMenu" aria-expanded="false" aria-controls="fullMenu">View menu</button>
 <button id="startQuote">Create quotation</button><button id="booking">${sheet.confirmedAt?'Reopen enquiry':'Confirm booking'}</button>
 </div>
 <div id="fullMenu" hidden>${functions.map(v=>'<h3>'+esc([v.date,v.name||v.meal,v.timing].filter(Boolean).join(' · '))+'</h3><small>'+esc(v.food)+' · '+esc(v.pax)+' guests</small><p>'+esc(v.dishes.join(' · ')||'Menu suggestions requested')+'</p>').join('')}</div>
 <small id="quoteHint" hidden>Review all meal costs, tick the review box and choose Prepare PDF.</small>
 </section>
 <div class=stats id=stats></div><div class="line spread"><select aria-label="Meal" id=meal>${functions.map((v,i)=>'<option value="'+i+'" '+(active===i?'selected':'')+'>'+esc(v.date+' · '+(v.name||v.meal)+' · '+v.pax+' guests')+'</option>').join('')}</select><label>Target margin % <input id=margin type=number min=0 max=95 step=0.01 required style="width:85px" value="${m.margin}"></label></div>
 <p>${esc(f.food)} · ${esc(f.timing)} ${m.index?'':esc(f.dishes.join(' · '))}</p>
 <section><div class="line spread"><b id=mealCost></b><b id=mealSale></b></div><small>Price per guest rounds up to the next rupee. Totals above include every meal.</small></section>
 ${indexPanel(m,f)}
 <div class=notice>${esc(m.note)} Fill in staffing, supplies and all other applicable expenses. Zero values are excluded.</div>
 ${groups.map((g,i)=>`<details id=group${i} ${i===1&&!m.index?'open':''}><summary><span>${g}</span><span id=sub${i}></span></summary>${i===2?supplyPanel(m):i===6?'<div class="dishSummary" id=vendorDetail></div>':i===1?staffPanel(m):i===0?'<div class="dishSummary" id=groceryDetail></div>':''}<div class=entry><small>Item</small><small>Qty</small><small>Rate ₹</small><small>Cost</small></div>
 ${m.rows.map(([j,k,q,r,u],a)=>i===j?`<div class=entry id="row${a}"><span>${j===1?'<button class="supplyLink" type="button" data-staff="'+a+'">'+esc(k)+'</button>':esc(k)}<br><small>${j===2?'<button type="button" class="supplyLink" aria-label="Unit and packs for '+esc(k)+'" data-supply="'+a+'">'+esc(u)+' ▾</button>':esc(u)}${j===0&&m.index&&!m.rows[a][5]?' · Extra':''}</small></span>${[q,r].map((v,b)=>`<input data-index="${a}" data-col="${b+2}" aria-label="${esc(k)} ${b?'rate':'quantity'}" required type=number step=any min=0 max=100000000 value="${v??''}" placeholder="—">`).join('')}<span id=amt${a}></span><button aria-label="Remove ${esc(k)}" data-del=${a}>×</button></div>`:'').join('')}
 <form ${i===1?'hidden':''} class="line rowadd" data-add=${i}><input ${i===2?'list="supplyOptions"':''} required maxlength=80 placeholder="New item" aria-label="New ${g} item"><button>+ Add</button></form>${i===2?'<button type="button" id="addSupply">Guest &amp; pack calculator</button>':''}</details>`).join('')}
 <p><label><input type=checkbox id=review> I checked the menu, rates and all meal expenses.</label></p><div id=share></div><div class="line act"><button id=save class=green>Save costs</button><button id=pdf>Prepare PDF</button><small id=state></small></div>`
 $('openCost').onclick=()=>($('stats')).scrollIntoView({block:'start'})
 $('showMenu').onclick=()=>{
 const menu=$('fullMenu')
 menu.hidden=!menu.hidden
 $('showMenu').setAttribute('aria-expanded',String(!menu.hidden))
 $('showMenu').textContent=menu.hidden?'View menu':'Hide menu'
 }
 $('startQuote').onclick=()=>{
 $('quoteHint').hidden=false
 if($('pdf').disabled)return msg('Check your rates and margin first.')
 const t=calculate(sheet)
 if(t.pending||t.meals.some(x=>!x.sale)){
 $('quoteHint').textContent='Complete missing costs and check every meal has a price before creating a quotation.'
 return
 }
 if($('review').checked)return commit(true)
 $('quoteHint').textContent='Review all meals and select Prepare PDF below.'
 $('review').focus()
 $('review').scrollIntoView({block:'center'})
 }
 $('booking').onclick=async()=>{
 const yes=!sheet.confirmedAt
 if($('save').disabled)return msg('Check your entries before saving.')
 if(!confirm((yes?'Confirm booking for ':'Reopen enquiry for ')+e.name+' · '+functions[0].date+'? This saves current costs and changes your internal status only. No customer message will be sent.'))return
 const current=sheet
 const update={...sheet,confirmedAt:yes?new Date().toISOString():null}
 page.inert=true
 try{
 const s=await api('save',{sheet:update,revision})
 if(sheet!==current)return
 sheet.confirmedAt=update.confirmedAt
 revision=s.revision;dirty=false
 $('bookingState').textContent=yes?'Booking confirmed':'Enquiry'
 $('booking').textContent=yes?'Reopen enquiry':'Confirm booking'
 render();msg(yes?'Booking confirmed.':'Enquiry reopened.')
 }catch(x){msg(x.message)}finally{page.inert=false}
 }
 wireIndex(m);wireSupplies(m);wireStaff(m)
 $('meal').onchange=()=>{active=+$('meal').value;draw()}
 $('margin').oninput=ev=>{if(ev.target.validity.valid){m.margin=+ev.target.value;edit()}else{msg('Enter a margin from 0 to 95');$('save').disabled=$('pdf').disabled=true}}
 page.querySelectorAll('[data-col]').forEach(el=>el.oninput=()=>{const i=+el.dataset.index,c=+el.dataset.col
 if(c===2&&m.rows[i][0]===1&&m.rows[i][6])m.rows[i][6]=null
 if(c===2&&m.rows[i][0]===2&&m.rows[i][6]){
 if(el.validity.valid){const plan=m.rows[i][6];plan.basis='manual';plan.qty=+el.value*plan.pack;plan.extra=0}
 }
 const scale=c===2?Number(el.dataset.scale||1):1
 m.rows[i][c]=el.validity.valid&&scale?+el.value/scale:null
 if(m.rows[i][0]===2&&m.rows[i][2]>0&&m.rows[i][3]===0){m.rows[i][3]=null;if(c===2)$('row'+i).querySelector('[data-col="3"]').value=''}
 edit()})
 page.querySelectorAll('[data-del]').forEach(el=>el.onclick=()=>{const i=+el.dataset.del;if(m.rows[i][5]){msg('Set quantity to 0 to exclude this ingredient.');return}if(!confirm('Remove '+m.rows[i][1]+'?'))return;const g=m.rows[i][0];m.rows.splice(i,1);dirty=true;file=null;draw();$('group'+g).open=true})
 page.querySelectorAll('[data-add]').forEach(el=>el.onsubmit=ev=>{
 ev.preventDefault()
 const g=+el.dataset.add,input=el.querySelector('input'),k=input.value.trim()
 if(!k)return
 if(g===2){
 const key=supplyKey(k)
 if(!key){msg('Enter an item name.');return}
 const existing=m.rows.findIndex(row=>row[0]===2&&supplyKey(row[1])===key)
 if(existing>=0){
 msg('Already listed. Edit its quantity and rate here.')
 const q=$('row'+existing).querySelector('input');q.focus();q.select();return
 }
 const item=Object.values(supplyTypes).flat().find(n=>supplyKey(n)===key)||k
 const unit=Object.hasOwn(standardSupplies,item)?standardSupplies[item]:/roll$/i.test(item)?'roll':'pcs'
 m.rows.push([2,item,1,null,unit,null,{basis:'manual',qty:1,extra:0,pack:1,unit}])
 }else m.rows.push([g,k,1,null,g===1?'staff':'unit'])
 dirty=true;file=null;msg('');draw();$('group'+g).open=true
 const q=$('row'+(m.rows.length-1)).querySelector('input');q.focus();q.select()
 })
 $('save').onclick=()=>commit(false);$('pdf').onclick=()=>commit(true);render()
}
function edit(){dirty=true;file=null;$('share').replaceChildren();$('review').checked=false;msg('');render()}
function render(){
 const m=sheet.meals[active];let t
 try{t=calculate(sheet)}catch(x){msg(x.message);$('save').disabled=$('pdf').disabled=true;return}
 $('save').disabled=$('pdf').disabled=!$('margin').validity.valid
 const a=t.meals[active]
 $('stats').innerHTML=['Event cost','Meal covers','Quote before tax','Est. profit'].map((k,i)=>'<div><small>'+k+'</small><b>'+[money(t.cost),t.pax,money(t.total),money(t.profit)][i]+'</b></div>').join('')
 $('mealCost').textContent='Cost '+money(a.cost/m.pax)+' / guest';$('mealSale').textContent='Quote '+money(a.rate)+' / guest'
 indexTotals(m,a)
 $('staffSummary').textContent=m.rows.filter(r=>r[0]===1).reduce((n,r)=>n+(r[2]||0),0)+' staff listed · '+money(a.sums[1]/m.pax)+' / guest'
 $('supplyPerGuest').textContent=money(a.sums[2]/m.pax)+' / guest · '+m.rows.filter(r=>r[0]===2&&r[2]>0).length+' items'
 a.effective.forEach(({qty,included,amount},i)=>{
 const row=$('row'+i),q=row.querySelector('[data-col="2"]')
 row.hidden=!included;q.dataset.scale=a.effective[i].ratio
 if(m.rows[i][0]===1)q.step='1'
 if(m.rows[i][0]===2){q.step=['L','kg','m'].includes(m.rows[i][6]?.unit)?'0.001':'1';q.max=m.rows[i][6]?Math.floor(1e8/m.rows[i][6].pack):1e8}
 if(document.activeElement!==q)q.value=qty??''
 $('amt'+i).textContent=amount===null?'—':money(amount)
 if(m.rows[i][5])row.querySelector('button').hidden=true
 })
 a.sums.forEach((s,i)=>$('sub'+i).textContent=money(s));$('state').textContent=(dirty?'Unsaved':revision?'Saved':'New estimate')+(t.pending?' · '+t.pending+' pending':'')
}
async function commit(pdf){
 msg('');let t=calculate(sheet)
 if(pdf&&(!$('review').checked||t.pending||t.meals.some(x=>!x.sale)))return msg('Fill pending amounts in all meals, then tick the review box.')
 page.inert=true
 try{
 if(!revision||dirty){let s=await api('save',{sheet,revision});revision=s.revision;dirty=false;render()}
 if(!pdf){msg('Costs saved for this enquiry.');return}
 const blob=await api('pdf',{revision});file=new File([blob],'Kalash-'+id.slice(0,8)+'.pdf',{type:'application/pdf'})
 let mobile=eventData.mobile.replace(/\D/g,'');if(mobile.length===10)mobile='91'+mobile
 const short='Kalash Caterers · Quotation '+id.slice(0,8).toUpperCase()+'\n'+eventData.event_date+' · '+eventData.venue+'\nTotal before tax '+money(t.total)
 const url=URL.createObjectURL(file)
 $('share').innerHTML='<section><h2>Customer quotation</h2><p>Confirm the recipient before sending.</p><div class=line><a class=btn download="'+file.name+'" href="'+url+'">Download PDF</a><button id=native class=green>Share PDF</button><a class=btn target=_blank rel=noopener href="https://wa.me/'+mobile+'?text='+encodeURIComponent(short)+'">WhatsApp summary ↗</a></div><small>Choose WhatsApp from Share PDF, or download the PDF and attach it manually to the summary.</small></section>'
 $('native').hidden=!navigator.canShare?.({files:[file]})
 $('native').onclick=async()=>{try{await navigator.share({files:[file],title:'Kalash Caterers quotation'})}catch(x){if(x.name!=='AbortError')msg('Download the PDF and attach it manually.')}}
 $('share').scrollIntoView({block:'center'})
 }catch(x){msg(x.message)}finally{page.inert=false}
}
openPage()

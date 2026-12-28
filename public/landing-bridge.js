(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.KalashEnquiry=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const KEY='kalash.menucost.demo.enquiries.v1',PROFILE='kalash.menucost.api.v2';
const TYPES=['Wedding','Corporate','Private Celebration','Birthday','Other'],FOODS=['Pure vegetarian','Jain','Swaminarayan','Custom vegetarian'];
const MENU=[{group:'Welcome & soup',items:['Mojito','Manchow Soup']},{group:'Starters & chaat',items:['Paneer Tikka','Pani Puri']},{group:'Main course',items:['Paneer Butter Masala','Mix Veg','Dal Tadka','Jeera Rice','Roti']},{group:'Desserts',items:['Moong Dal Halwa']}];
const MAX_SELECTION=150,PAGE_SIZE=36;
function normalizeCatalogue(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>10000)throw Error('Invalid MenuCost catalogue');
 const seen=new Set(),dishes=[];
 for(const d of raw){if(!d||typeof d.name!=='string'||!d.name.trim()||d.name!==d.name.trim()||d.name.length>160||/[\r\n\u0000-\u001f]/.test(d.name)||typeof d.cat!=='string'||!d.cat.trim()||d.cat.length>100||/[\r\n\u0000-\u001f]/.test(d.cat))throw Error('Invalid dish in MenuCost catalogue');
 if(seen.has(d.name))throw Error('Duplicate dish name in MenuCost catalogue');seen.add(d.name);
 const aliases=Array.isArray(d.aliases)?d.aliases.filter(a=>typeof a==='string'&&a.length<=160).slice(0,30):[];
 dishes.push({name:d.name,cat:d.cat,aliases});
 }
 return dishes;
}
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().trim();
function categories(dishes){return [...new Set(dishes.map(d=>d.cat))].sort((a,b)=>a.localeCompare(b))}
function filterDishes(dishes,{query='',category='',selectedOnly=false,selected=new Set(),page=1}={}){
 const terms=norm(query).split(/\s+/).filter(Boolean);
 const matches=dishes.filter(d=>(!category||category===d.cat)&&(!selectedOnly||selected.has(d.name))&&terms.every(t=>norm([d.name,d.cat,...d.aliases].join(' ')).includes(t)));
 const pages=Math.max(1,Math.ceil(matches.length/PAGE_SIZE)),safePage=Math.min(pages,Math.max(1,Math.floor(Number(page)||1)));
 return {items:matches.slice((safePage-1)*PAGE_SIZE,safePage*PAGE_SIZE),total:matches.length,page:safePage,pages};
}
const allowed=new Set(MENU.flatMap(g=>g.items));
function text(v,max,required=false){if(typeof v!=='string')throw Error('Invalid text');const s=v.trim();if(s.length>max||(required&&!s))throw Error('Please complete the required details');return s}
function indiaDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function create(input,id,now=new Date(),minDate=indiaDate(),catalogue=null){
 if(!input||typeof input!=='object'||typeof id!=='string'||!id||id.length>100)throw Error('Invalid enquiry');
 const name=text(input.name,100,true),mobile=text(input.mobile,30,true).replace(/[\s()-]/g,''),type=input.type,food=input.food,date=text(input.date,10,true),pax=Number(input.pax);
 if(!/^\+?[0-9]{10,15}$/.test(mobile))throw Error('Enter a valid 10–15 digit phone number');
 if(!TYPES.includes(type)||!FOODS.includes(food))throw Error('Select event and food preference');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date<minDate)throw Error('Choose a valid upcoming event date');
 if(!Number.isInteger(pax)||pax<1||pax>100000)throw Error('Enter a valid guest count');
 const permitted=catalogue===null?allowed:new Set(catalogue.map(d=>d.name));
 if(!Array.isArray(input.selectedDishes)||input.selectedDishes.length>MAX_SELECTION||input.selectedDishes.some(d=>typeof d!=='string'||!permitted.has(d)))throw Error('Invalid menu selection (maximum 150 dishes)');
 return {id,name,mobile,type,date,pax,venue:text(input.venue||'',180,true),food,notes:text(input.notes||'',1000),source:'Kalash landing page',selectedDishes:[...new Set(input.selectedDishes)],createdAt:now.toISOString()};
}
function readQueue(storage){const raw=storage.getItem(KEY);if(!raw)return [];let a;try{a=JSON.parse(raw)}catch{throw Error('Enquiry queue needs recovery. Do not overwrite existing enquiries.')}if(!Array.isArray(a))throw Error('Invalid enquiry queue');return a}
function save(storage,enquiry){const q=readQueue(storage);if(q.some(x=>x?.id===enquiry.id))return false;if(q.length>=250)throw Error('Demo queue full. Export and back up existing enquiries first.');storage.setItem(KEY,JSON.stringify([...q,enquiry]));return true}
function profile(storage){try{const p=JSON.parse(storage.getItem(PROFILE))?.profile;if(!p||typeof p!=='object')return {};return Object.fromEntries(['brand','tagline','about','services'].filter(k=>typeof p[k]==='string'&&p[k].trim()).map(k=>[k,p[k].trim().slice(0,400)]))}catch{return {}}}
const dayMeals=['Breakfast','Lunch','Snacks','Dinner'];
function compareMeals(a,b){
 const order=f=>f.timing||({Breakfast:'08:00',Lunch:'13:00',Snacks:'16:00',Dinner:'20:00'})[f.meal]||'99:99';
 return a.date.localeCompare(b.date)||order(a).localeCompare(order(b));
}
function completeDay(meals,reference){
 const day=meals.filter(f=>f.date===reference.date);
 const needed=dayMeals.filter(kind=>!day.some(f=>f.meal===kind));
 const blank=day.filter(f=>!f.meal&&!f.name&&!f.timing&&!f.dishes.size);
 if(meals.length+Math.max(0,needed.length-blank.length)>30)return false;
 for(const meal of needed){
  if(blank.length)blank.shift().meal=meal;
  else meals.push({date:reference.date,food:reference.food,pax:reference.pax,name:'',timing:'',meal,dishes:new Set()});
 }
 return true;
}
return {dayMeals,compareMeals,completeDay,KEY,PROFILE,TYPES,FOODS,MENU,MAX_SELECTION,PAGE_SIZE,normalizeCatalogue,categories,filterDishes,create,readQueue,save,profile,indiaDate};
});
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.KalashEnquiry=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const KEY='kalash.menucost.demo.enquiries.v1',PROFILE='kalash.menucost.api.v2';
const TYPES=['Wedding','Corporate','Private Celebration','Birthday','Other'],FOODS=['Pure vegetarian','Jain','Swaminarayan','Custom vegetarian'];
const MENU=[{group:'Welcome & soup',items:['Mojito','Manchow Soup']},{group:'Starters & chaat',items:['Paneer Tikka','Pani Puri']},{group:'Main course',items:['Paneer Butter Masala','Mix Veg','Dal Tadka','Jeera Rice','Roti']},{group:'Desserts',items:['Moong Dal Halwa']}];
const allowed=new Set(MENU.flatMap(g=>g.items));
function text(v,max,required=false){if(typeof v!=='string')throw Error('Invalid text');const s=v.trim();if(s.length>max||(required&&!s))throw Error('Please complete the required details');return s}
function indiaDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function create(input,id,now=new Date(),minDate=indiaDate()){
 if(!input||typeof input!=='object'||typeof id!=='string'||!id||id.length>100)throw Error('Invalid enquiry');
 const name=text(input.name,100,true),mobile=text(input.mobile,30,true).replace(/[\s()-]/g,''),type=input.type,food=input.food,date=text(input.date,10,true),pax=Number(input.pax);
 if(!/^\+?[0-9]{10,15}$/.test(mobile))throw Error('Enter a valid 10–15 digit phone number');
 if(!TYPES.includes(type)||!FOODS.includes(food))throw Error('Select event and food preference');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date<minDate)throw Error('Choose a valid upcoming event date');
 if(!Number.isInteger(pax)||pax<1||pax>100000)throw Error('Enter a valid guest count');
 if(!Array.isArray(input.selectedDishes)||input.selectedDishes.some(d=>!allowed.has(d)))throw Error('Invalid menu selection');
 return {id,name,mobile,type,date,pax,venue:text(input.venue||'',180,true),food,notes:text(input.notes||'',1000),source:'Kalash landing page',selectedDishes:[...new Set(input.selectedDishes)],createdAt:now.toISOString()};
}
function readQueue(storage){const raw=storage.getItem(KEY);if(!raw)return [];let a;try{a=JSON.parse(raw)}catch{throw Error('Enquiry queue needs recovery. Do not overwrite existing enquiries.')}if(!Array.isArray(a))throw Error('Invalid enquiry queue');return a}
function save(storage,enquiry){const q=readQueue(storage);if(q.some(x=>x?.id===enquiry.id))return false;if(q.length>=250)throw Error('Demo queue full. Export and back up existing enquiries first.');storage.setItem(KEY,JSON.stringify([...q,enquiry]));return true}
function profile(storage){try{const p=JSON.parse(storage.getItem(PROFILE))?.profile;if(!p||typeof p!=='object')return {};return Object.fromEntries(['brand','tagline','about','services'].filter(k=>typeof p[k]==='string'&&p[k].trim()).map(k=>[k,p[k].trim().slice(0,400)]))}catch{return {}}}
return {KEY,PROFILE,TYPES,FOODS,MENU,create,readQueue,save,profile,indiaDate};
});
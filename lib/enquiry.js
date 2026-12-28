'use strict';
const K=require('../public/landing-bridge.js');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_ENQUIRY=48000;
const permitted=['id','name','mobile','type','date','pax','venue','food','notes','selectedDishes','consent','website','functions'];
function schedule(input,now,minDate){
 if(input.functions===undefined)return null;
 if(!Array.isArray(input.functions)||!input.functions.length||input.functions.length>30)throw Error('Choose 1 to 30 meals');
 return input.functions.map((f,i)=>{
  if(!f||typeof f!=='object'||Object.keys(f).some(k=>!['date','pax','meal','name','timing','food','dishes'].includes(k))||
    (f.name!==undefined&&(typeof f.name!=='string'||f.name.length>100||/[\x00-\x1f]/.test(f.name)))||
    !['Breakfast','Lunch','Snacks','Dinner'].includes(f.meal)||
    typeof f.timing!=='string'||(f.timing!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.timing))||
    typeof f.pax!=='number'||!Array.isArray(f.dishes)||f.dishes.length>150||
    f.dishes.some(d=>typeof d!=='string'||!d.trim()||d!==d.trim()||d.length>160||/[\x00-\x1f]/.test(d))||
    f.dishes.join('\n').length>20000)throw Error('Invalid menu or details for meal '+(i+1));
  const q=K.create({...input,date:f.date,pax:f.pax,food:f.food,selectedDishes:f.dishes},input.id,now,minDate,f.dishes.map(name=>({name})));
  if(q.date>new Date(now.getTime()+3650*86400000).toISOString().slice(0,10))throw Error('Function date too far ahead');
  return {date:q.date,pax:q.pax,food:q.food,name:f.name?.trim()||f.meal,meal:f.meal,timing:f.timing,dishes:q.selectedDishes};
 }).sort((a,b)=>a.date.localeCompare(b.date)||a.timing.localeCompare(b.timing));
}
function validateEnquiry(input,now=new Date(),minDate=K.indiaDate()){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!permitted.includes(k))||!UUID.test(input.id||'')||input.consent!==true||input.website)throw Error('Invalid enquiry or consent');
 if(!Array.isArray(input.selectedDishes)||input.selectedDishes.length>150||input.selectedDishes.some(d=>typeof d!=='string'||!d.trim()||d.length>160||d!==d.trim()||/[\u0000-\u001f\u007f]/.test(d)))throw Error('Invalid dish selection');
 const q=K.create(input,input.id,now,minDate,input.selectedDishes.map(name=>({name})));
 if(/[\u0000-\u001f\u007f]/.test(q.name+q.venue)||/\u0000/.test(q.notes)||q.date>new Date(now.getTime()+3650*86400000).toISOString().slice(0,10))throw Error('Invalid enquiry details');
 const functions=schedule(input,now,minDate);
 if(functions){
  const first=functions[0];
  if(first.date!==q.date||first.food!==q.food||first.pax!==q.pax||JSON.stringify(first.dishes)!==JSON.stringify(q.selectedDishes))throw Error('First menu does not match the event');
 }
 return {...(functions?{functions}:{}),id:q.id,name:q.name,mobile:q.mobile,event_type:q.type,event_date:q.date,pax:q.pax,venue:q.venue,food:q.food,notes:q.notes,dishes:q.selectedDishes};
}
async function storeEnquiry(c,row,fetcher=fetch){
 const r=await fetcher(c.url+'/rest/v1/kalash_enquiries',{method:'POST',headers:{apikey:c.key,'Content-Type':'application/json',Prefer:'return=minimal',Accept:'application/json'},body:JSON.stringify(row),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 if(r.ok)return {status:201,data:{ok:true,id:row.id}};
 let code;try{const e=await r.json();code=e.code}catch{}
 if(r.status===409&&code==='23505')return {status:200,data:{ok:true,id:row.id,duplicate:true}};
 if(r.status===429)return {status:429,data:{error:'Enquiry limit reached. Please try again later.'}};
 return {status:503,data:{error:'Enquiry could not be confirmed. Retry with the same details.'}};
}
module.exports={validateEnquiry,storeEnquiry,MAX_ENQUIRY};

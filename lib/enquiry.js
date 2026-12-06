'use strict';
const K=require('../public/landing-bridge.js');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_ENQUIRY=48000;
const permitted=['id','name','mobile','type','date','pax','venue','food','notes','selectedDishes','consent','website'];
function validateEnquiry(input,now=new Date(),minDate=K.indiaDate()){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!permitted.includes(k))||!UUID.test(input.id||'')||input.consent!==true||input.website)throw Error('Invalid enquiry or consent');
 if(!Array.isArray(input.selectedDishes)||input.selectedDishes.length>150||input.selectedDishes.some(d=>typeof d!=='string'||!d.trim()||d.length>160||d!==d.trim()||/[\u0000-\u001f\u007f]/.test(d)))throw Error('Invalid dish selection');
 const q=K.create(input,input.id,now,minDate,input.selectedDishes.map(name=>({name})));
 if(/[\u0000-\u001f\u007f]/.test(q.name+q.venue)||/\u0000/.test(q.notes)||q.date>new Date(now.getTime()+3650*86400000).toISOString().slice(0,10))throw Error('Invalid enquiry details');
 return {id:q.id,name:q.name,mobile:q.mobile,event_type:q.type,event_date:q.date,pax:q.pax,venue:q.venue,food:q.food,notes:q.notes,dishes:q.selectedDishes};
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

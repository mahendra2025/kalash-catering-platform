'use strict';
const BASE='https://menucost-gamma.vercel.app';
const MAX_BODY=120000, MAX_RESPONSE=4*1024*1024;
function validate(value) {
  const invalid=()=>{throw new Error('Invalid costing request');};
  const only=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
  if(!only(value,['functions','optimize'])||!Array.isArray(value.functions)||value.functions.length!==1) invalid();
  const f=value.functions[0];
  const meals={Breakfast:'breakfast',Lunch:'lunch',Dinner:'dinner',Snacks:'snacks'};
  if(!only(f,['id','name','pax','meal','mode','dishes'])||f.id!=='f1'||!Object.hasOwn(meals,f.name)||f.meal!==meals[f.name]||f.mode!=='smart'||!Number.isInteger(f.pax)||f.pax<1||f.pax>100000||!Array.isArray(f.dishes)||f.dishes.length<1||f.dishes.length>150) invalid();
  const ids=new Set();
  const dishes=f.dishes.map(d=>{
    if(!only(d,['id','name','cat','manual','rate'])||Object.keys(d).length!==5||typeof d.id!=='string'||!/^d\d{1,3}$/.test(d.id)||ids.has(d.id)||typeof d.name!=='string'||d.name.length<1||d.name.length>160||typeof d.cat!=='string'||d.cat.length<1||d.cat.length>100||d.manual!==false||d.rate!==null) invalid();
    ids.add(d.id); return {id:d.id,name:d.name,cat:d.cat,manual:false,rate:null};
  });
  return {functions:[{id:'f1',name:f.name,pax:f.pax,meal:f.meal,mode:'smart',dishes}],optimize:false};
}
function sameOrigin(req,post=false) {
  if(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site']))return false;
  if(!post)return true;
  try{const origin=new URL(req.headers.origin);return origin.protocol==='https:'&&origin.host===req.headers.host;}catch{return false;}
}
function send(res,status,value){res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');return res.status(status).json(value);}
async function upstream(path,payload) {
  if(!['/api/catalog','/api/cost'].includes(path))throw Error('Unknown API path');
  try{
    const r=await fetch(BASE+path,{method:payload?'POST':'GET',headers:{Accept:'application/json',...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined,redirect:'error',signal:AbortSignal.timeout(18000),cache:'no-store'});
    if(!r.ok){return {status:r.status===429?429:502,data:{error:'MenuCost upstream request failed ('+r.status+').'}};}
    if(!r.body)return {status:502,data:{error:'Empty MenuCost response.'}};
    const reader=r.body.getReader();let size=0;const chunks=[];
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_RESPONSE){await reader.cancel();return {status:502,data:{error:'MenuCost response too large.'}};}chunks.push(value);}
    const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return {status:200,data};
  }catch{return {status:503,data:{error:'Cannot reach MenuCost or invalid upstream response. Retry later.'}};}
}
module.exports={validate,sameOrigin,send,upstream,MAX_BODY};


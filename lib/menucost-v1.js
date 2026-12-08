'use strict';
const {validate,MAX_BODY}=require('./menucost');
const CITIES=["Silvassa","Vapi","Daman","Surat","Mumbai","Ahmedabad","Jodhpur"];
function marketCity(profile){return CITIES.includes(profile?.marketCity)?profile.marketCity:'Silvassa';}
function config(env=process.env){const key=env.MENUCOST_MASTER_API_KEY,anon=env.MENUCOST_ANON_KEY;return /^mc_test_[a-f0-9]{64}$/.test(key||'')&&typeof anon==='string'&&anon.length>100?{key,anon}:null;}
async function central(action,payload,city,env=process.env,fetcher=fetch){
const c=config(env);if(!c)return {status:503,data:{error:'MenuCost master API key not configured.'}};
if(!['dishes','costing'].includes(action)||!CITIES.includes(city))return {status:400,data:{error:'Invalid city or action'}};
let body;
if(action==='costing'){try{if(JSON.stringify(payload).length>MAX_BODY)throw Error();body={...validate(payload),city};}catch{return {status:400,data:{error:'Invalid costing request'}};}}
try{const r=await fetcher('https://svddhtiibywrhnhggosi.supabase.co/functions/v1/menucost-api-v1-preview?action='+action,{method:body?'POST':'GET',headers:{apikey:c.anon,Authorization:'Bearer '+c.anon,'x-menucost-client-key':c.key,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
if(!r.ok)return {status:r.status===429?429:502,data:{error:'MenuCost request failed ('+r.status+').'}};
const raw=await r.text();if(Buffer.byteLength(raw)>4*1024*1024)throw Error();const v=JSON.parse(raw);
if(action==='dishes'){if(!Array.isArray(v.dishes))throw Error();return {status:200,data:v.dishes.map(d=>({name:d.name,cat:d.category,aliases:d.aliases||[]}))};}
if(v.city!==city)throw Error('City mismatch');return {status:200,data:v};
}catch{return {status:503,data:{error:'City costing service unavailable'}};}
}
module.exports={CITIES,marketCity,config,central};

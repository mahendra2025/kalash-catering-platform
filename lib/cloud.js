'use strict';
const MAX=3000000,COOKIE='kalash_cloud_session';
function config(env=process.env){
 const url=String(env.KALASH_SUPABASE_URL||'').replace(/\/$/,''),key=String(env.KALASH_SUPABASE_PUBLISHABLE_KEY||'');
 // Refuse the two known MenuCost projects even if accidentally configured.
 const m=url.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co$/);
 if(!m||['svddhtiibywrhnhggosi','wfwrpylqfpawqvfxahmh'].includes(m[1])||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return null;
 return {url,key};
}
function token(req){const v=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);return typeof v==='string'&&v.length<=3800&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v)?v:null}
function sessionCookie(t,age=3600){return COOKIE+'='+t+'; Path=/api/cloud; Secure; HttpOnly; SameSite=Strict; Max-Age='+Math.max(0,Math.min(3600,Math.floor(age)))}
function plain(x){return !!x&&typeof x==='object'&&!Array.isArray(x)}
function validAutoCost(r){
 if(plain(r)&&Object.hasOwn(r,'gasPlan')){
  const {gasPlan,...base}=r;
  if(!plain(gasPlan)||Object.keys(gasPlan).some(k=>!['kgPer100','pricePerKg','version'].includes(k)))return false;
  if(Object.hasOwn(gasPlan,'version')&&![2,3].includes(gasPlan.version))return false;
  const {kgPer100,pricePerKg}=gasPlan;
  if(![kgPer100,pricePerKg].every(n=>Number.isFinite(n)&&n>=0&&n<=100000&&Math.abs(n*100-Math.round(n*100))<1e-6))return false;
  if(kgPer100*pricePerKg>1e7||Math.abs(base.gas-kgPer100*pricePerKg/100)>.005001)return false;
  r=base;
 }
 const limits={group:100000,people:10000,wage:1000000,gas:100000,supplies:100000,trip:100000000,other:100000000,margin:95};
 return plain(r)&&Object.keys(r).length===Object.keys(limits).length&&Object.entries(limits).every(([key,max])=>{
  const n=r[key],scale=['group','people'].includes(key)?1:100;
  return Number.isFinite(n)&&n>=(key==='group'?1:0)&&n<=max&&Math.abs(n*scale-Math.round(n*scale))<=1e-6;
 });
}
function validSnapshot(x){if(!plain(x)||!Array.isArray(x.leads)||x.leads.length>3000||!Array.isArray(x.customers)||x.customers.length>3000||!plain(x.profile))return false;if(x.autoCost!==undefined&&!validAutoCost(x.autoCost))return false;if(Object.keys(x).some(k=>!['autoCost','leads','customers','profile','vendorLedger','equipmentPhotos'].includes(k)))return false;try{return Buffer.byteLength(JSON.stringify(x))<=MAX}catch{return false}}
function validVersion(v){return Number.isSafeInteger(v)&&v>=0&&v<1000000000}
async function call(c,path,{method='GET',auth,body,fetcher=fetch,prefer}={}){
 const r=await fetcher(c.url+path,{method,headers:{apikey:c.key,Accept:'application/json',...(auth?{Authorization:'Bearer '+auth}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...(prefer?{Prefer:prefer}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok)return {status:r.status,data:null};const str=await r.text();if(Buffer.byteLength(str)>MAX+100000)return {status:502,data:null};return {status:r.status,data:str?JSON.parse(str):null}
}
async function workspace(c,t,fetcher=fetch){return call(c,'/rest/v1/kalash_owner_workspace?select=revision,data,updated_at&limit=1',{auth:t,fetcher})}
async function writeWorkspace(c,t,revision,data,fetcher=fetch){
 if(!validVersion(revision)||!validSnapshot(data))return {status:400,data:null};
 return call(c,'/rest/v1/kalash_owner_workspace?revision=eq.'+revision+'&select=revision,updated_at',{method:'PATCH',auth:t,body:{revision:revision+1,data},prefer:'return=representation',fetcher})
}
module.exports={MAX,config,token,sessionCookie,validSnapshot,validVersion,call,workspace,writeWorkspace};

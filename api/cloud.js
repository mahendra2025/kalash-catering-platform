'use strict';
const wa=require('../lib/client-notifications');
const {sameOrigin,send}=require('../lib/menucost');
const {marketCity,central,CITIES}=require('../lib/menucost-v1');
const {MAX,config,token,sessionCookie,validSnapshot,validVersion,call,workspace,writeWorkspace}=require('../lib/cloud');
module.exports=async(req,res)=>{
 const c=config();if(!c)return send(res,503,{error:'Cloud database is not configured. The separate Kalash project must be connected.',configured:false});
 if(!sameOrigin(req,req.method==='POST'))return send(res,403,{error:'Same-origin request required'});
 try{
  if(req.method==='GET'){
   const t=token(req);if(!t)return send(res,401,{error:'Sign in required',configured:true});
   const r=await workspace(c,t);if(r.status===401)return send(res,401,{error:'Session expired'});
   if(r.status!==200)return send(res,503,{error:'Cloud workspace unavailable'});
   if(!Array.isArray(r.data)||r.data.length!==1)return send(res,403,{error:'This account has no provisioned Kalash workspace'});
   return send(res,200,{workspace:r.data[0]});
  }
  if(req.method!=='POST')return send(res,405,{error:'GET or POST required'});
  if(!String(req.headers['content-type']||'').startsWith('application/json'))return send(res,415,{error:'JSON required'});
  if(Number(req.headers['content-length']||0)>MAX+20000)return send(res,413,{error:'Workspace too large'});
  let b;try{const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body);if(!raw||Buffer.byteLength(raw)>MAX+20000)throw Error();b=JSON.parse(raw)}catch{return send(res,400,{error:'Invalid request'})}
  if(!b||typeof b!=='object')return send(res,400,{error:'Invalid request'});
  if(b.action==='logout'){res.setHeader('Set-Cookie',sessionCookie('',0));return send(res,200,{ok:true})}
  if(b.action==='login'){
   if(typeof b.email!=='string'||b.email.length>254||typeof b.password!=='string'||b.password.length>256||!b.email.includes('@')||!b.password)return send(res,400,{error:'Enter account email and password'});
   const a=await call(c,'/auth/v1/token?grant_type=password',{method:'POST',body:{email:b.email,password:b.password}});
   const t=a.data?.access_token;if(a.status!==200||typeof t!=='string'||t.length>3800||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t))return send(res,a.status===429?429:401,{error:'Sign in failed'});
   const r=await workspace(c,t);if(r.status!==200||!Array.isArray(r.data)||r.data.length!==1)return send(res,403,{error:'No authorized Kalash workspace for this account'});
   res.setHeader('Set-Cookie',sessionCookie(t,Number(a.data.expires_in)||3600));return send(res,200,{workspace:r.data[0]});
  }
  const t=token(req);if(!t)return send(res,401,{error:'Sign in required'});
  if(b.action==='business-contact'){
   const {contact,normalizePhone}=require('../customer-site/lib/business-contact');
   const write=Object.hasOwn(b,'phone'),phone=write?normalizePhone(b.phone):undefined;
   if(write&&(!phone||!b.previous||normalizePhone(b.previous)!==b.previous))return send(res,400,{error:'Check both mobile numbers.'});
   const w=await workspace(c,t);
   if(w.status!==200||w.data?.length!==1)return send(res,403,{error:'Sign in to your owner account.'});
   const saved=await contact(c,{auth:t,phone,previous:b.previous});
   if(!saved||write&&saved!==phone)return send(res,409,{error:'Business contact changed or unavailable.'});
   return send(res,200,{phone:saved});
  }
  if(b.action==='menucost-catalog'||b.action==='menucost-cost'){
   const r=await workspace(c,t);if(r.status===401)return send(res,401,{error:'Session expired'});
   if(r.status!==200||!Array.isArray(r.data)||r.data.length!==1)return send(res,403,{error:'Authorized workspace required'});
   const city=marketCity(r.data[0].data?.profile);
   if(b.action==='menucost-cost'&&b.city!==city)return send(res,409,{error:'Save your market city to cloud before calculating.'});
   const result=await central(b.action==='menucost-catalog'?'dishes':'costing',b.payload,city);return send(res,result.status,result.data);
  }
  if(b.action==='sender'||b.action==='remind'){
   const w=await workspace(c,t);
   if(w.status!==200||w.data?.length!==1)return send(res,403,{error:'Authorized owner required'});
   if(b.action==='sender')return send(res,200,{ready:wa.ready()});
   if(!wa.ready())return send(res,503,{error:'Configure the Business sender or use manual WhatsApp.'});
   const x=w.data[0].data.leads.find(l=>l.id===b.id);
   if(w.data[0].revision!==b.revision||!wa.recipient(x)||b.key!==x.clientShare.key||!(x.clientShare.balance>0))
    return send(res,409,{error:'Refresh and check the confirmed booking and balance.'});
   return await wa.deliver(x,'remind')?send(res,200,{accepted:true}):send(res,502,{error:'Acceptance unknown. Check WhatsApp before retrying.'});
  }
  if(b.action==='sync'){
   const r=await call(c,'/rest/v1/rpc/kalash_sync_enquiries',{method:'POST',auth:t,body:{}});
   if(r.status===401)return send(res,401,{error:'Session expired; sign in again'});
   if(r.status!==200||!r.data?.workspace||!validVersion(r.data.workspace.revision)||!validSnapshot(r.data.workspace.data))return send(res,503,{error:'Unable to sync website enquiries. Retry refresh.'});
   return send(res,200,r.data);
  }
  if(b.action!=='save'||!validVersion(b.revision)||!validSnapshot(b.data)||b.data.profile.marketCity!==undefined&&!CITIES.includes(b.data.profile.marketCity))return send(res,400,{error:'Invalid workspace or revision'});
  let pending=[];
  if(b.data.leads.some(x=>x?.clientShare?.confirmTo && x.status==='Confirmed')){
   const w=await workspace(c,t);
   if(w.status!==200||w.data?.length!==1||w.data[0].revision!==b.revision)return send(res,409,{error:'Refresh the saved workspace first.'});
   pending=wa.confirmations(w.data[0].data.leads,b.data.leads);
  }
  const r=await writeWorkspace(c,t,b.revision,b.data);
  if(r.status===401)return send(res,401,{error:'Session expired; export a backup before signing in again'});
  if(r.status!==200)return send(res,503,{error:'Cloud save failed'});
  if(!Array.isArray(r.data)||r.data.length!==1)return send(res,409,{error:'Cloud workspace changed on another device. Export your draft before reloading.'});
  let whatsapp;
  if(pending.length){
   const accepted=await Promise.all(pending.slice(0,3).map(x=>wa.deliver(x,'confirm')));
   whatsapp=accepted.filter(Boolean).length+' of '+pending.length+' confirmations accepted by WhatsApp. Check delivery before retrying.';
  }
  return send(res,200,{whatsapp,revision:r.data[0].revision,updated_at:r.data[0].updated_at});
 }catch{return send(res,503,{error:'Cloud service unavailable'})}
};

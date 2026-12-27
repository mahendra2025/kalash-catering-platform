'use strict';
const {sameOrigin,send}=require('../lib/menucost');
const {config}=require('../lib/cloud');
const {validateEnquiry,storeEnquiry,MAX_ENQUIRY}=require('../lib/enquiry');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return send(res,405,{error:'POST required'});
 const c=config();if(!c||c.url!=='https://rvbtsdfkpeiykakfuhwz.supabase.co')return send(res,503,{error:'Kalash cloud enquiries are not configured'});
 if(!sameOrigin(req,true))return send(res,403,{error:'Same-origin request required'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return send(res,415,{error:'JSON required'});
 let row;try{if(Number(req.headers['content-length']||0)>MAX_ENQUIRY)throw Error('Enquiry too large');const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body);if(!raw||Buffer.byteLength(raw)>MAX_ENQUIRY)throw Error('Enquiry too large');row=validateEnquiry(JSON.parse(raw))}catch(e){return send(res,400,{error:e.message||'Invalid enquiry'})}
 try{
  const r=await storeEnquiry(c,row);
  if(!r.data.ok)return send(res,r.status,r.data);
  const phone=await require('../lib/business-contact').publicPhone(c);
  r.data.businessWhatsApp=phone;

  if(r.status===201 && process.env.KALASH_AUTO_OWNER==='true'){
   try{
    const result=await require('../lib/owner-notify').notify(row,process.env,phone);
    if(result.status!==200)console.warn('Owner notification pending',result.status);
   }catch{console.warn('Owner notification unavailable')}
  }
  return send(res,r.status,r.data)
 }catch{return send(res,503,{error:'Enquiry could not be confirmed. Retry with the same details.'})}
};

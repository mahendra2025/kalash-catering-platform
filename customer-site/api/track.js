'use strict';
const {sameOrigin,send}=require('../lib/menucost');
const {config,call}=require('../lib/cloud');

module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='POST')return send(res,405,{error:'POST required'});
  if(!sameOrigin(req,true))return send(res,403,{error:'Same origin required'});
  const {key,pdf}=req.body||{};
  if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))return send(res,400,{error:'Invalid link'});
  let stage='lookup';
  try{
    const r=await call(config(),'/rest/v1/rpc/kalash_track',{method:'POST',body:{share_key:key}});
    if(r.status!==200)throw Error();
    if(!r.data?.quote)return send(res,404,{error:'This link has expired or is no longer shared. Ask Kalash for a new link.'});
    if(pdf!==true)return send(res,200,r.data);
    stage='pdf';
    const bytes=await require('../lib/quote-pdf')(r.data.quote);
    res.setHeader('Content-Type','application/pdf');
    res.setHeader('Content-Disposition','attachment; filename="Kalash-quotation.pdf"');
    return res.status(200).send(bytes);
  }catch(err){console.error('Tracking unavailable',stage,err.code||err.name);return send(res,503,{error:stage==='pdf'?'PDF temporarily unavailable. Please retry.':'Quotation temporarily unavailable. Please retry.'})}
};

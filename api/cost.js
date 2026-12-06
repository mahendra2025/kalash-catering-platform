const {validate,sameOrigin,send,upstream,MAX_BODY}=require('../lib/menucost');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return send(res,405,{error:'POST required'});
 if(!sameOrigin(req,true))return send(res,403,{error:'Same-origin request required'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return send(res,415,{error:'JSON required'});
 let payload;
 try{
   if(Number(req.headers['content-length']||0)>MAX_BODY)throw Error();
   const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body);
   if(!raw||Buffer.byteLength(raw)>MAX_BODY)throw Error();
   payload=validate(JSON.parse(raw));
 }catch{return send(res,400,{error:'Invalid costing request'});}
 const r=await upstream('/api/cost',payload);return send(res,r.status,r.data);
};


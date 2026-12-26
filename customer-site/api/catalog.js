const {sameOrigin,send,upstream}=require('../lib/menucost');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return send(res,405,{error:'GET required'});
 if(!sameOrigin(req))return send(res,403,{error:'Same-origin request required'});
 const r=await upstream('/api/catalog');return send(res,r.status,r.data);
};


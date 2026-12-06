const {validate,send,upstream,sameOrigin}=require('../lib/menucost');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return send(res,405,{error:'GET required'});
 if(!sameOrigin(req))return send(res,403,{error:'Same-origin request required'});
 const c=await upstream('/api/catalog');
 if(c.status!==200||!Array.isArray(c.data))return send(res,503,{catalogStatus:c.status,error:'Catalogue unavailable'});
 const names=['Mojito','Paneer Tikka','Moong Dal Halwa','Paneer Butter Masala','Mix Veg','Dal Tadka','Jeera Rice','Roti','Pani Puri'];
 const norm=s=>String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,'');
 const matches=names.map(n=>c.data.find(d=>[d.name,...(d.aliases||[])].some(a=>norm(a)===norm(n))));
 if(matches.some(d=>!d))return send(res,502,{catalogCount:c.data.length,error:'Sample dishes missing'});
 const payload=validate({functions:[{id:'f1',name:'Dinner',pax:500,meal:'dinner',mode:'smart',dishes:matches.map((d,i)=>({id:'d'+i,name:d.name,cat:d.cat,manual:false,rate:null}))}],optimize:false});
 const r=await upstream('/api/cost',payload);
 if(r.status!==200)return send(res,503,{catalogCount:c.data.length,matched:matches.length,costStatus:r.status,error:r.data.error});
 const f=r.data.functions?.[0],g=r.data.grocery;
 if(!f||f.id!=='f1'||f.pax!==500||!Array.isArray(f.dishes)||f.dishes.length!==matches.length||!Array.isArray(g?.items)||!Array.isArray(g?.missing))return send(res,502,{error:'Cost response contract mismatch'});
 const byId=new Map(f.dishes.map(d=>[d.id,d]));
 const valid=payload.functions[0].dishes.every(d=>{const v=byId.get(d.id);return v&&v.name===d.name&&(v.rate===null||(typeof v.rate==='number'&&Number.isFinite(v.rate)&&v.rate>=0))&&['recipe','verified','reference','incomplete','missing'].includes(v.source);});
 const groceryValid=g.items.every(i=>i&&typeof i.name==='string'&&['kg','L','pc'].includes(i.unit)&&Number.isFinite(i.quantity)&&i.quantity>=0&&(i.rate===null||(Number.isFinite(i.rate)&&i.rate>=0)));
 if(!valid||!groceryValid)return send(res,502,{error:'Cost response validation failed'});
 const sum=f.dishes.reduce((n,d)=>n+(d.rate??0),0);
 return send(res,200,{status:'ok',catalogCount:c.data.length,matched:matches.length,costStatus:200,guestCount:500,pricedDishes:f.dishes.filter(d=>d.rate!==null).length,unpricedDishes:f.dishes.filter(d=>d.rate===null).length,sampleRates:f.dishes.map(d=>({name:d.name,rate:d.rate,source:d.source})),foodEstimate:Math.round(sum*500*100)/100,groceryItems:g.items.length,recipeCoverage:g.covered,missingIngredients:g.missing.length});
};


'use strict'
// Owner estimates only. Keys are supplied by the server, never by the caller.
const {upstream}=require('./pricing')
async function centralEstimate(f, env=process.env, legacy=upstream) {
 const key=env.MENUCOST_MASTER_API_KEY, anon=env.MENUCOST_ANON_KEY
 const origin=env.MENUCOST_SERVICE_ORIGIN
 if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin)||!anon||!/^mc_test_[a-f0-9]{64}$/.test(key))throw Error('Incomplete MenuCost configuration')
 const meal=['Breakfast','Lunch','Dinner','Snacks'].includes(f.meal)?f.meal:'Event'
 const catalog=await legacy('/api/catalog')
 if(!Array.isArray(catalog.data))throw Error('Catalog unavailable')
 const names=new Map(catalog.data.map(d=>[d.name,d.cat]))
 const dishes=f.dishes.map((name,i)=>({id:'d'+i,name,cat:names.get(name)||'Other',manual:false,rate:null}))
 const fn={id:'f1',name:meal,meal:meal==='Event'?'auto':meal.toLowerCase(),mode:'smart',pax:f.pax,dishes}
 const response=await fetch(origin+'/functions/v1/menucost-api-v1-preview?action=costing',{
  method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000),
  headers:{apikey:anon,Authorization:'Bearer '+anon,'x-menucost-client-key':key,'Content-Type':'application/json'},
  body:JSON.stringify({city:'Silvassa',functions:[fn],optimize:false})
 })
 if(!response.ok)throw Error('Central estimate unavailable')
 const data=await response.json(), result=data.functions?.[0]
 if(result?.pax!==f.pax||result.dishes?.length!==dishes.length||data.city!=='Silvassa')throw Error('Inconsistent estimate')
 const rated=dishes.map(({name,id},i)=>{
  const x=result.dishes[i]
  if(x.id!==id||x.name!==name)throw Error('Dish mismatch')
  const valid=['verified','reference','recipe'].includes(x.source)&&Number.isFinite(x.rate)&&x.rate>0
  return {id,name,rate:valid?x.rate:null,source:valid?x.source:'missing'}
 })
 const notes=['MenuCost · Silvassa. Default rates may apply.']
 if(data.dishRequests?.failed||!data.dishRequests||data.dishRequests.recorded<data.dishRequests.missing)notes.push('Central dish requests unconfirmed.')
 else if(data.dishRequests.recorded)notes.push('Central dish requests recorded: '+data.dishRequests.recorded+'.')
 if(rated.some(d=>!d.rate))notes.push('Enter missing rates manually.')
 // v1 aggregates ingredients. Only attach legacy allocation weights to matching quantities.
 const fallback=()=>({dishes:rated,grocery:{items:[],missing:[]},centralNote:notes.join(' ')+' Using per-guest dish rates. Ingredient split unavailable.'})
 const items=data.grocery?.items
 if(!items?.length||rated.some(d=>!d.rate)||data.grocery.missing?.length)return fallback()
 const detail=await legacy('/api/cost',{dishBreakdown:true,functions:[fn],optimize:false})
 const rows=detail.data?.grocery?.items
 if(!Array.isArray(rows)||rows.length!==items.length)return fallback()
 const keyOf=x=>JSON.stringify([x.name,x.unit])
 const map=new Map(rows.map(x=>[keyOf(x),x]))
 const linked=new Set(), merged=[]
 for(const item of items){
  const row=map.get(keyOf(item))
  if(!row||!map.delete(keyOf(item))||!Number.isFinite(item.quantity)||item.quantity<=0||!Number.isFinite(row.quantity)||Math.abs(row.quantity-item.quantity)>0.000001||!row.parts?.length)return fallback()
  for(const [id,w] of row.parts){
   if(!rated.some(d=>d.id===id)||!Number.isFinite(w)||w<=0)return fallback()
   linked.add(id)
  }
  merged.push({name:item.name,quantity:item.quantity,unit:item.unit,rate:item.rate,parts:row.parts})
 }
 if(linked.size!==rated.length)return fallback()
 return {dishes:rated,grocery:{items:merged,missing:[]},centralNote:notes.join(' ')}
}
module.exports=centralEstimate

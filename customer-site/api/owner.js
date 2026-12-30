'use strict';
const {config,call}=require('../lib/cloud'),{sameOrigin,send,upstream}=require('../lib/pricing'),calculate=require('../public/math')
const cookie='__Host-kalashcost',uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const meals=e=>e.functions?.length?e.functions:[{meal:'Event',pax:e.pax,date:e.event_date,dishes:e.dishes,food:e.food}]
function quote(e,t){
 return ['Kalash Caterers','CUSTOMER QUOTATION','Reference  '+e.id.slice(0,8).toUpperCase(),'Prepared for  '+e.name,e.event_type+'  /  '+e.venue,'',...meals(e).flatMap((f,i)=>[f.date+'  /  '+(f.name||f.meal)+'  '+(f.timing||''),f.food,...f.dishes.map(d=>'- '+d),f.pax+' guests x INR '+t.meals[i].rate.toLocaleString('en-IN')+' = INR '+t.meals[i].sale.toLocaleString('en-IN'),'']),'Total before tax  INR '+t.total.toLocaleString('en-IN'),'Subject to menu and booking confirmation.'].join('\n')
}
module.exports=async(req,res)=>{
 const reply=(s,d)=>send(res,s,d),err=(s,error)=>reply(s,{error})
 res.setHeader('Cache-Control','private, no-store')
 if(req.method!=='POST'||!sameOrigin(req,true)||!String(req.headers['content-type']).startsWith('application/json'))return err(403,'Use the owner page')
 let {op,email,password,id,sheet,revision,index}=req.body||{}
 let c=config()
 if(!c||c.url!=='https://rvbtsdfkpeiykakfuhwz.supabase.co')return err(503,'Owner service not configured')
 const set=(v,age)=>res.setHeader('Set-Cookie',cookie+'='+v+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age)
 try{
 if(op==='logout'){set('',0);return reply(200,{ok:true})}
 let auth=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.split('=')[1]
 if(op==='login'){
 if(typeof email!=='string'||typeof password!=='string'||password.length>512||email.length>254)return err(400,'Check login')
 const r=await call(c,'/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}})
 if(!r.data?.access_token)return err(401,r.status===429?'Please wait before retrying.':'Check your Kalash email and password.')
 auth=r.data.access_token
 }
 if(!auth||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(auth))return err(401,'Sign in to open enquiries')
 const read=async path=>{const r=await call(c,'/rest/v1/'+path,{auth});if(r.status!==200)throw Error(r.status===401?'auth':'read');return r.data}
 if(op==='login'||op==='list'){
 const owners=await read('kalash_owner_workspace?select=revision&limit=1')
 if(!owners.length)return err(403,'Owner access required')
 if(op==='login')set(auth,3500)
 return reply(200,await read('kalash_enquiries?select=id,name,event_date,venue,pax&order=received_at.desc&limit=100'))
 }
 if(!uuid.test(id))return err(400,'Invalid reference')
 const [e]=await read('kalash_enquiries?id=eq.'+id+'&select=id,name,mobile,event_type,event_date,pax,venue,food,notes,dishes,functions')
 if(!e)return err(404,'Enquiry not found')
 const path='kalash_enquiry_costs?enquiry_id=eq.'+id
 if(op==='open'){const [saved]=await read(path+'&select=revision,sheet');return reply(200,{event:e,functions:meals(e),saved})}
 if(op==='estimate'){
 let f=meals(e)[index];if(!Number.isInteger(index)||!f?.dishes?.length)return err(400,'No menu selected')
 if(process.env.MENUCOST_SERVICE_ORIGIN){
  const owners=await read('kalash_owner_workspace?select=revision&limit=1')
  if(!owners.length)return err(403,'Owner access required')
  return reply(200,await require('../lib/central-estimate')(f))
 }
 let cat=await upstream('/api/catalog')
 if(!Array.isArray(cat.data))return err(503,'Catalogue unavailable')
 let names=new Map(cat.data.map(x=>[x.name,x.cat]))
 let dishes=f.dishes.filter(d=>names.has(d)).map((name,i)=>({name,id:'d'+i,cat:names.get(name),manual:false,rate:null}))
 if(!dishes.length)return err(400,'Use manual costing')
 let r=await upstream('/api/cost',{dishBreakdown:true,functions:[{id:'f1',name:f.meal,meal:f.meal==='Event'?'auto':f.meal.toLowerCase(),mode:'smart',pax:f.pax,dishes}],optimize:false})
 if(!r.data?.functions?.[0]?.dishes)return err(503,'MenuCost unavailable')
 return reply(200,{grocery:r.data.grocery,dishes:r.data.functions[0].dishes.map(({id,name,rate,source})=>({id,name,rate,source}))})
 }
 if(!['save','pdf'].includes(op)||!Number.isInteger(revision)||revision<0)return err(400,'Invalid request')
 if(op==='pdf'){
 const [saved]=await read(path+'&select=revision,sheet')
 if(!saved||revision!==saved.revision)return err(409,'Reopen the latest saved version')
 sheet=saved.sheet
 }
 let t
 try{t=calculate(sheet);if(sheet.meals.length!==meals(e).length||meals(e).some((f,i)=>f.pax!==sheet.meals[i].pax||sheet.meals[i].index&&JSON.stringify(sheet.meals[i].index.map(d=>d.name))!==JSON.stringify(f.dishes)))throw Error()}catch{return err(400,'Review your quantities and rates')}
 if(op==='save'){
 if(JSON.stringify(sheet).length>400000)return err(400,'Sheet too large')
 const body={sheet,revision:revision+1,updated_at:new Date().toISOString()}
 const result=await call(c,revision?'/rest/v1/'+path+'&revision=eq.'+revision+'&select=revision':'/rest/v1/kalash_enquiry_costs?select=revision',{method:revision?'PATCH':'POST',auth,body:revision?body:{...body,enquiry_id:id},prefer:'return=representation'})
 if(result.status===409||result.data?.length===0)return err(409,'Another device saved changes. Reopen this enquiry.')
 if(!result.data?.[0]?.revision)return err(503,'Save failed. Please retry.')
 return reply(200,{revision:result.data[0].revision})
 }
 if(t.pending||t.meals.some(x=>!x.sale))return err(400,'Fill all missing costs before quoting')
 const pdf=await require('../lib/quote-pdf')(quote(e,t))
 res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="Kalash-quote.pdf"');return res.status(200).send(pdf)
 }catch(x){return x.message==='auth'?err(401,'Please sign in again'):err(503,'Service unavailable. Retry shortly.')}
}
module.exports.quote=quote

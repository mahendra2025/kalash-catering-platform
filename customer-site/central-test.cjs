const assert=require('node:assert/strict')
const test=require('node:test')
const estimate=require('./lib/central-estimate')
const env={MENUCOST_SERVICE_ORIGIN:'https://'+'a'.repeat(20)+'.supabase.co',MENUCOST_MASTER_API_KEY:'mc_test_'+'0'.repeat(64),MENUCOST_ANON_KEY:'stub'}
const f={pax:300,meal:'Dinner',dishes:['Dal Fry'],name:'Private',mobile:'1234567890',notes:'Private'}
const item={name:'Dal',unit:'kg',rate:150,quantity:5}
const legacy=async path=>({data:path==='/api/catalog'?[{name:'Dal Fry',cat:'Dal'}]:{grocery:{items:[{...item,rate:99,parts:[['d0',1]]}]}}})
test('central estimates and manual rates',async t=>{
 const original=global.fetch
 t.after(()=>{global.fetch=original})
 let fail=false,qty=5
 global.fetch=async(url,opts)=>{
  assert.equal(opts.headers['x-menucost-client-key'],env.MENUCOST_MASTER_API_KEY)
  assert.equal(opts.redirect,'error')
  assert.doesNotMatch(opts.body,/Private|1234567890|mc_test_/)
  const fn=JSON.parse(opts.body).functions[0]
  assert.equal(fn.pax,300)
  const unknown=fn.dishes.length-1
  fn.dishes.forEach((d,i)=>Object.assign(d,i?{rate:null,source:'missing'}:{rate:2.5,source:'recipe'}))
  return Response.json({city:'Silvassa',functions:[fn],grocery:{items:[{...item,quantity:qty}]},dishRequests:{recorded:fail?0:unknown,missing:unknown,failed:fail}})
 }
 const x=await estimate(f,env,legacy)
 assert.equal(x.grocery.items[0].rate,150)
 assert.deepEqual(x.grocery.items[0].parts,[['d0',1]])
 qty=7
 assert.equal((await estimate(f,env,legacy)).grocery.items.length,0)
 const custom={...f,dishes:['Dal Fry','Test special']}
 const y=await estimate(custom,env,legacy)
 assert.equal(y.dishes[1].rate,null)
 assert.match(y.centralNote,/recorded: 1/)
 fail=true
 assert.match((await estimate(custom,env,legacy)).centralNote,/unconfirmed/)
 await assert.rejects(estimate(f,{},legacy))
 global.fetch=async()=>new Response('',{status:401})
 await assert.rejects(estimate(f,env,legacy))
})

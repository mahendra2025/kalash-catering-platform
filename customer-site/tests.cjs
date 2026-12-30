const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const calc=require('./public/math'),api=require('./api/owner')
const id='3d93a344-5286-445b-8789-63b16aa54dd3'
const f={date:'2027-01-25',meal:'Dinner',food:'Pure vegetarian',pax:500,dishes:['Paneer Lababdar','Dal Fry']}
const e={id,venue:'Test hall',name:'Sample',event_type:'Wedding',functions:[f],notes:'Private note'}
let ctx={location:{origin:'https://kalash-caterers-menu.vercel.app'}}
let script=fs.readFileSync('public/landing.js','utf8');vm.runInNewContext(script.slice(script.indexOf('function whatsappMessage'),script.indexOf('const submitLabel')),ctx)
const message=ctx.whatsappMessage({...e,selectedDishes:f.dishes})
assert(message.endsWith(ctx.location.origin+'/owner.html?ref='+id))
assert(message.includes(id.slice(0,8).toUpperCase()))
assert(message.includes('Paneer Lababdar'))
const single=ctx.whatsappMessage({...e,functions:null,selectedDishes:f.dishes})
assert(single.endsWith(ctx.location.origin+'/owner.html?ref='+id))
assert(single.includes('Dal Fry'))
console.log('PASS customer drafts include enquiry-specific owner link and retain menu and reference')
let m={pax:500,margin:25,rows:[[0,'Grocery',1,35000,'meal'],[1,'Chef',1,22600,'job'],[2,'Plate',1,8150,'job'],[3,'Gas',2,2000,'cyl'],[4,'Transport',1,5000,'job'],[5,'Equipment',1,6000,'job'],[6,'Vendor',1,10000,'job'],[7,'Other',1,3000,'job']]}
const sheet={meals:[m]},t=calc(sheet)
assert.equal(t.total,125000);assert.equal(t.profit,31250);assert.equal(t.meals[0].rate,250)
assert.equal(calc({meals:[m,m]}).total,250000);assert.throws(()=>calc({meals:[{...m,margin:100}]}))
let pdf=api.quote(e,t);assert.doesNotMatch(pdf,/Private note|Chef|profit|Gas|31250|93,750/i);assert.match(pdf,/1,25,000/)
let js=fs.readFileSync('public/owner.js','utf8')
vm.runInNewContext(js.slice(js.indexOf('function grocery'),js.indexOf('async function loadEstimates')),ctx)
let g=ctx.grocery(f,{grocery:{items:[{name:'Paneer',quantity:30,unit:'kg',rate:320}],missing:[{dish:'Dal Fry'}]},dishes:[{name:'Paneer Lababdar',rate:25},{name:'Dal Fry',rate:0}]})
assert.equal(g.rows.length,2);assert.equal(g.rows[1][3],null)
process.env.KALASH_SUPABASE_URL='https://rvbtsdfkpeiykakfuhwz.supabase.co';process.env.KALASH_SUPABASE_PUBLISHABLE_KEY='sb_publishable_test'
let saved
global.fetch=async(url,opt)=>{
 if(url.includes('/kalash_enquiries?'))return Response.json([e])
 if(url.includes('/kalash_enquiry_costs?')){
 if(opt.method==='GET')return Response.json(saved?[saved]:[])
 if(saved&&opt.method==='POST')return Response.json({},{status:409})
 saved=JSON.parse(opt.body);return Response.json([{revision:saved.revision}])
 }
 if(url.endsWith('/api/catalog'))return Response.json(f.dishes.map(name=>({name,cat:'Food'})))
 if(url.endsWith('/api/cost')){assert(!opt.body.includes(e.venue));return Response.json({functions:[{dishes:[{name:'Dal Fry',rate:10}]}]})}
 throw Error('Unexpected url')
}
async function run(body,cookie='__Host-kalashcost=a.b.c',origin='https://test.com'){
 let res={setHeader(){},status(n){this.n=n;return this},json(d){this.d=d}}
 await api({method:'POST',headers:{origin,host:'test.com','content-type':'application/json',cookie},body:{id,...body}},res);return res
}
;(async()=>{
 assert.equal((await run({op:'open'},'')).n,401)
 assert.equal((await run({op:'save'},'','https://other.com')).n,403)
 assert.equal((await run({op:'open'})).d.event.name,'Sample')
 assert.equal((await run({op:'estimate',index:0})).d.dishes[0].rate,10)
 assert.equal((await run({op:'save',revision:0,sheet})).d.revision,1)
 assert.equal((await run({op:'save',revision:0,sheet})).n,409)
 assert.equal((await run({op:'open'})).d.saved.sheet.meals[0].margin,25)
 console.log('PASS: customer draft, costs, multi-meal, missing rates, PDF privacy, session, origin, estimate, save/reopen, concurrent save')
})()

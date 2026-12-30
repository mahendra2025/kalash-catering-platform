const assert=require('node:assert/strict'),calc=require('./public/math'),fs=require('node:fs'),vm=require('node:vm')
let ctx={}
const s=fs.readFileSync('public/owner.js','utf8')
vm.runInNewContext(s.slice(s.indexOf('function grocery'),s.indexOf('async function loadEstimates')),ctx)
const f={pax:100,dishes:['Dal','Rice','Paneer']}
let est={dishes:f.dishes.map((name,i)=>({name,id:'d'+i,rate:i+2})),grocery:{items:[{name:'Oil',quantity:3,rate:100,unit:'L',parts:[['d0',1],['d1',2]]},{name:'Dal',quantity:5,rate:200,unit:'kg',parts:[['d0',5]]}],missing:[{dish:'Paneer'}]}}
let m={pax:100,margin:25,rows:[[6,'Extra',1,100,'job']]},sheet={meals:[m]}
ctx.linkRows(f,m,ctx.grocery(f,est),false)
const check=()=>calc(JSON.parse(JSON.stringify(sheet)))
assert.equal(check().cost,1800)
m.index[0].mode='with'
assert.equal(check().pending,1)
m.index[0].fee=20
let t=check();assert.equal(t.cost,2700);assert.equal(t.meals[0].sums[6],2100);assert.equal(t.meals[0].effective[0].qty,2);assert.equal(t.meals[0].effective[1].included,false)
m.index[1].mode='without';m.index[1].fee=500;m.index[1].unit='fixed'
assert.equal(check().cost,3200);assert.equal(check().meals[0].dishes[1].amount,700)
m.index[0].mode='own';assert.equal(check().cost,2300)
m.index[2].mode='with';m.index[2].fee=5;assert.equal(check().cost,2400)
m.rows[1][3]=null;assert(check().pending>0)
m.index[0].mode='with';assert.equal(check().pending,0)
const old={pax:100,margin:25,rows:[[0,'Oil',6,120,'L'],[0,'Extra',1,10,'kg'],[6,'Other vendor',1,50,'job']]}
ctx.linkRows(f,old,ctx.grocery(f,est),true)
assert.equal(calc({meals:[old]}).cost,780)
assert.equal(old.rows[0][3],120)
assert.equal(calc({meals:[old]}).pending,2)
console.log('PASS mixed dishes, fixed and per guest, shared quantities, missing rates, restore, manual extras and legacy rates')

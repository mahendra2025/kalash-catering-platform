const test = require('node:test');
const assert = require('node:assert/strict');
const {validSnapshot} = require('../lib/cloud');
const html = require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
const source = html.slice(html.indexOf('const autoFields='),html.indexOf('function priceDrafts('));
const {priceOpenEnquiry,ratePlan,missingAutoFields} = new Function('isMulti','roundDemo',
  source+';return {priceOpenEnquiry,ratePlan,missingAutoFields}')(x=>x.multi,n=>Math.round(n*100)/100);
const rates = {group:50,people:2,wage:500,gas:5.25,supplies:4,trip:800,other:200,margin:20};

test('staff rounds up by group, fixed charges apply once',()=>{
  assert.deepEqual(ratePlan(rates,101),{staff:6,amounts:{
    staffCost:3000,gasCost:530.25,disposableCost:404,transportCost:800,otherCost:200,margin:20
  }});
  assert.equal(ratePlan(rates,100).staff,4);
  for(const pax of [0,1.1,NaN,100001]) assert.equal(ratePlan(rates,pax),null);
});

test('only generated values change on repricing, including manual aliases',()=>{
  const x={status:'New',pax:100,work:{otherCost:0,margin:25}};
  priceOpenEnquiry(x,rates);
  x.work.transportCost=0;
  x.pax=120;
  priceOpenEnquiry(x,{...rates,trip:900});
  priceOpenEnquiry(x,rates);
  assert.equal(x.work.transportCost,0);
  assert.equal(x.work.otherCost,0);
  assert.equal(x.work.margin,25);
  assert.equal(x.work.staffManualCost,3000);
  assert.equal(x.work.packManualCost,480);
  assert.equal(x.work.gasCost,630);
});

test('preserve itemised plans and locked enquiries',()=>{
  const x={status:'Follow-up',pax:20,work:{staffMode:'roles',packMode:'items'}};
  priceOpenEnquiry(x,rates);
  assert.equal(x.work.staffCost,undefined);
  assert.equal(x.work.disposableCost,undefined);
  for(const skip of [{status:'Booked'},{work:{approved:true}},{work:{billing:{}}},{clientShare:{}},{multi:true}]){
    const lead={status:'Contacted',pax:50,...skip};
    const before=JSON.stringify(lead);
    priceOpenEnquiry(lead,rates);
    assert.equal(JSON.stringify(lead),before);
  }
});

test('cloud accepts old records and validates complete rate plans',()=>{
  const snapshot={leads:[],customers:[],profile:{}};
  assert.ok(validSnapshot(snapshot));
  assert.ok(validSnapshot({...snapshot,autoCost:rates}));
  for(const change of [{margin:100},{people:1.5},{group:0},{gas:-1},{trip:0.001},{wage:null}]){
    const autoCost={...rates,...change};
    assert.equal(validSnapshot({...snapshot,autoCost}),false);
    assert.equal(ratePlan(autoCost,50),null);
  }
});

test('missing rates distinguish explicit zero from blank inputs and preserve the owner values',()=>{
 const entered={...rates,gas:'0',trip:0,other:' ',margin:null};
 assert.deepEqual(missingAutoFields(entered).map(([key])=>key),['other','margin']);
 assert.equal(missingAutoFields().length,8);
 assert.equal(missingAutoFields(rates).length,0);
 assert.equal(entered.gas,'0');
});

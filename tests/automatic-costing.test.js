const test = require('node:test');
const assert = require('node:assert/strict');
const {validSnapshot} = require('../lib/cloud');
const html = require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
const source = html.slice(html.indexOf('const autoFields='),html.indexOf('function priceDrafts('));
const {priceOpenEnquiry,ratePlan,missingAutoFields,fillStaffIndex,gasEstimate,fillGasCost,updateGasDefault} = new Function('isMulti','roundDemo',
  source+';return {priceOpenEnquiry,ratePlan,missingAutoFields,fillStaffIndex,gasEstimate,fillGasCost,updateGasDefault}')(x=>x.multi,n=>Math.round(n*100)/100);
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

function reprice(x,config=rates){
  priceOpenEnquiry(x,config);
  fillStaffIndex(x,config);
}
test('one general staffing row follows the guest count and wage until edited',()=>{
  const x={status:'New',pax:101};
  reprice(x);
  assert.deepEqual(x.work.staffRows,[{role:'General staff',qty:'6',shifts:'1',rate:'500',note:''}]);
  x.pax=100;
  reprice(x,{...rates,wage:550});
  assert.equal(x.work.staffCost,2200);
  assert.equal(x.work.staffRows.length,1);
  x.work.staffRows[0].qty='5';
  x.work.staffCost=2750;
  reprice(x);
  reprice(x);
  assert.equal(x.work.staffCost,2750);
  assert.equal(x.work.staffRows[0].qty,'5');
  assert.equal(x.work.autoStaff,undefined);
});
test('shared staffing applies once per booking and follows zero staff settings',()=>{
  const x={status:'New',multi:true,pax:100,work:{multi:{enabled:true,functions:[{},{}]}}};
  reprice(x);
  assert.equal(x.work.staffCost,2000);
  assert.equal(x.work.gasCost,undefined);
  reprice(x,{...rates,people:0});
  assert.equal(x.work.staffCost,0);
  assert.deepEqual(x.work.staffRows,[]);
  reprice(x);
  assert.equal(x.work.staffCost,2000);
});
test('staff index leaves manual, scheduled, approved and confirmed records alone',()=>{
  for(const work of [{staffCost:0},{staffManualCost:800},{staffMode:'roles',staffRows:[]},
    {staffMode:'schedule'},{staffScheduleRows:[{}]},{multi:{approved:{}}},{approved:{}},{billing:{}}]){
    const before=structuredClone(work);
    fillStaffIndex({work,pax:100,status:'New'},rates);
    assert.deepEqual(work,before);
  }
  const x={status:'Confirmed',work:{},pax:100};
  fillStaffIndex(x,rates);
  assert.deepEqual(x.work,{});
});

test('gas scales by exact booked guests once across meals, even without staffing rates',()=>{
 const x={pax:100,status:'New',work:{multi:{enabled:true,functions:[{},{}]}}};
 fillGasCost(x);
 assert.equal(x.work.gasCost,7500);
 x.pax=101;
 fillGasCost(x);
 assert.equal(x.work.gasCost,7575);
 assert.equal(gasEstimate(null,101).kg,30.3);
 assert.equal(gasEstimate(null,500).cost,37500);
 assert.equal(gasEstimate(null,0),null);
 x.work.gasCost=0;
 fillGasCost(x);
 assert.equal(x.work.gasCost,0);
 for(const locked of [{status:'Confirmed'},{work:{approved:{}}},{work:{multi:{approved:{}}}},{clientShare:{}},{work:{billing:{}}}]){
  const y={status:'New',pax:100,...locked};
  fillGasCost(y);
  assert.equal(y.work?.gasCost,undefined);
 }
});

test('saved kg settings validate and reprice only generated gas costs',()=>{
 const autoCost={...rates,gas:150,gasPlan:{kgPer100:60,pricePerKg:250}};
 const snapshot={profile:{},leads:[],customers:[],autoCost};
 assert.ok(validSnapshot(snapshot));
 assert.equal(ratePlan(autoCost,200).amounts.gasCost,30000);
 const x={pax:100,status:'New',work:{gasCost:525,autoAmounts:{gasCost:525}}};
 priceOpenEnquiry(x,autoCost);
 assert.equal(x.work.gasCost,15000);
 x.work.gasCost=400;
 priceOpenEnquiry(x,autoCost);
 fillGasCost(x,autoCost);
 assert.equal(x.work.gasCost,400);
 for(const pricePerKg of [0,-1,250.001,'250',null]){
  assert.equal(validSnapshot({...snapshot,autoCost:{...autoCost,gasPlan:{kgPer100:60,pricePerKg}}}),false);
 }
});

test('old default moves to 30 kg per 100 once and respects later settings',()=>{
 const r={...rates,gas:150,gasPlan:{kgPer100:60,pricePerKg:250}};
 updateGasDefault(r);
 assert.equal(r.gas,75);
 assert.equal(ratePlan(r,150).amounts.gasCost,11250);
 assert.ok(validSnapshot({profile:{},leads:[],customers:[],autoCost:r}));
 const open={status:'New',pax:100,work:{autoAmounts:{gasCost:15000},gasCost:15000}};
 priceOpenEnquiry(open,r);
 assert.equal(open.work.gasCost,7500);
 const previous={...rates,gas:90,gasPlan:{version:2,kgPer100:36,pricePerKg:250}};
 updateGasDefault(previous);
 assert.deepEqual(previous.gasPlan,{version:3,kgPer100:30,pricePerKg:250});
 assert.equal(previous.gas,75);
 for(const gasPlan of [{version:3,kgPer100:36,pricePerKg:250},{version:2,kgPer100:60,pricePerKg:250},{kgPer100:40,pricePerKg:250},{kgPer100:60,pricePerKg:200}]){
  const settings={gasPlan};
  updateGasDefault(settings);
  assert.equal(settings.gasPlan,gasPlan);
 }
});

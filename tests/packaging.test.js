const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),start=html.indexOf('const MANPOWER_ROLES='),end=html.indexOf('function signature(',start);assert.ok(start>0&&end>start);
const ctx={parseDemoNum:v=>v===null||v===undefined||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<0?null:Math.round(Number(v)*100)/100,roundDemo:v=>Math.round(v*100)/100,snapshotFor:x=>x.snap,demoMenuRows:()=>[],expFields:[['staffCost','Manpower'],['gasCost','Gas'],['disposableCost','Packaging'],['transportCost','Transport'],['otherCost','Other']]};
vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
const rows=[{item:'Food-grade container',unit:'piece',basis:'guest',qty:'1',buffer:'10',rate:'5',note:''},{item:'Foil',unit:'roll',basis:'fixed',qty:'2',buffer:'0',rate:'150',note:''},{item:'Packing by weight',unit:'kg',basis:'fixed',qty:'1.25',buffer:'10',rate:'100',note:''}];
test('packaging totals, purchase rounding and guest count',()=>{let p=ctx.packagingTotals(rows,500);assert.equal(p.valid,true);assert.equal(p.lines[0].quantity,550);assert.equal(p.lines[1].quantity,2);assert.equal(p.lines[2].quantity,1.375);assert.equal(p.total,3187.5);assert.equal(ctx.packagingTotals(rows,600).total,3737.5);assert.equal(ctx.packagingExpense({disposableCost:4500},500),4500)});
test('reject blank rate, invalid qty/buffer/unit and excessive costs',()=>{for(const invalid of [{rate:''},{qty:'0'},{rate:'-1'},{buffer:'101'},{unit:'unknown'},{item:''},{rate:'1.001'}])assert.equal(ctx.packagingTotals([{...rows[0],...invalid}],500).valid,false);assert.equal(ctx.packagingTotals(rows,0).valid,false)});
test('actual costing uses packaging exactly once with manpower and margin',()=>{const x={pax:500,snap:{rows:[{name:'Test dish',cat:'Main',rate:70}],grocery:{items:[]}},work:{staffCost:25000,gasCost:3500,packMode:'items',packRows:rows,disposableCost:99999,transportCost:3000,otherCost:5000,margin:30}};const p=ctx.demoCompute(x);assert.equal(p.complete,true);assert.equal(p.extra,39687.5);assert.equal(p.total,74687.5);assert.equal(p.rate,213.40);assert.equal(p.quotation,106700);x.work.packRows=[{...rows[0],rate:''}];assert.equal(ctx.demoCompute(x).complete,false)});
test('item mode integrated in UI and script parses',()=>{assert.ok(html.includes('bindPackaging(x.pax,preview)'));assert.ok(html.includes('readPackaging(x.pax)'));assert.ok(html.includes('id="opsCost"'));for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);});

test('100-guest quantities scale before buffer and final purchase rounding',()=>{
 const item={...rows[0],basis:'hundred',qty:120,buffer:0,rate:'2.50'};
 for(const [pax,purchase] of [[50,60],[100,120],[101,122],[150,180],[500,600]]){
  const p=ctx.packagingTotals([item],pax);
  assert.equal(p.lines[0].quantity,purchase);
  assert.equal(p.total,purchase*2.5);
 }
 assert.equal(ctx.packagingTotals([{...item,buffer:10}],150).lines[0].quantity,198);
 assert.equal(ctx.packagingTotals([{...item,qty:1.25,unit:'kg'}],101).lines[0].quantity,1.263);
 const pending=ctx.packagingTotals([{...item,rate:''}],150);
 assert.equal(pending.lines[0].quantity,180);
 assert.equal(pending.total,null);
 assert.equal(ctx.packagingTotals([item],0).valid,false);
 assert.equal(ctx.packagingTotals([{...item,basis:'bad'}],100).valid,false);
});

test('disposable index limits new purchases to the owner items',()=>{
 const names=vm.runInContext('PACK_ITEMS',ctx);
 assert.deepEqual(Array.from(names),['Tissue','Cleaning chemical','Garbage bag','Cap','Chef cap','Silver foil','Packing roll','Table roll','Gloves','Mask','Cleaning cloth','Toothpick']);
 assert.equal(ctx.packKey('Aluminium foil roll'),ctx.packKey('Silver foil'));
 assert.equal(ctx.packKey('Paper napkins / tissue'),ctx.packKey('Tissue'));
 assert.equal(ctx.packKey('Food-safe wrapping film'),ctx.packKey('Packing roll'));
 assert.equal(ctx.packPurchase({qty:.5,unit:'litre',basis:'hundred',buffer:0},150),.75);
 assert.equal(ctx.packPurchase({qty:5,unit:'pair',basis:'hundred',buffer:0},150),8);
 assert.equal(ctx.packagingTotals([{...rows[1],item:'Legacy plate'}],150).total,300);
});

test('Kalash purchase defaults scale from 100 booked guests and stay editable',()=>{
 const x={status:'New',pax:100,work:{multi:{functions:[{},{}]}}};
 ctx.fillDisposables(x);
 assert.equal(x.work.disposableCost,2735);
 assert.deepEqual(Array.from(x.work.packRows,r=>[r.item,r.unit,+r.qty,+r.rate]),[
  ['Tissue','pack',10,25],['Cleaning chemical','piece',20,25],['Garbage bag','kg',5,120],
  ['Cap','piece',5,5],['Chef cap','piece',10,15],['Silver foil','roll',1,230],
  ['Packing roll','roll',1,350],['Table roll','roll',2,100],
  ['Gloves','pack',2,80],['Mask','pack',1,50],['Cleaning cloth','kg',2,50],['Toothpick','pack',3,40]
 ]);
 x.pax=150;
 ctx.fillDisposables(x);
 assert.equal(x.work.disposableCost,4440);
 x.pax=200;
 ctx.fillDisposables(x);
 assert.equal(x.work.disposableCost,5470);
 x.work.packRows[0].rate='20';
 ctx.fillDisposables(x);
 assert.equal(x.work.disposableCost,5370);
});
test('preserve manual costs, meal rows, existing plans and locked records',()=>{
 for(const work of [{disposableCost:0},{packManualCost:800},{packMode:'items',packRows:[]},
  {multi:{functions:[{packRows:[{}]}]}},{multi:{approved:{}}},{approved:{}},{billing:{}}]){
  const before=structuredClone(work);
  ctx.fillDisposables({work,pax:100,status:'New'});
  assert.deepEqual(work,before);
 }
 for(const status of ['Confirmed','Cancelled','Quotation sent']){
  const x={status,work:{},pax:100};
  ctx.fillDisposables(x);
  assert.deepEqual(x.work,{});
 }
});

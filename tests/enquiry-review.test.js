const {test}=require('node:test');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('index.html','utf8');
function section(a,b){return html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)))}
const action=new Function('isMulti','demoCompute','currentApproval','esc','money','roundDemo',
 section('const costingPending=', 'function updateEstimate(')+';return enquiryAction'
)(x=>x.multi,x=>x.p,x=>x.valid,String,x=>'₹'+x,x=>x);
const x={menu:'Rice',status:'New',work:{},p:{snap:{},items:[{rate:60}],pax:100,food:6000}};
test('food estimate is visible while other expenses are pending',()=>{
 const row=action(x);
 assert.match(row,/Food ₹6000 · ₹60\/guest/);
 assert.match(row,/Check extra expenses/);
 assert.doesNotMatch(row,/send quote|Suggested/);
});
test('missing rates prevent quick approval, stale approval cannot unlock sending',()=>{
 const incomplete=action({...x,p:{...x.p,items:[{rate:null}]}});
 assert.match(incomplete,/rates missing/);
 assert.doesNotMatch(incomplete,/data-review-estimate/);
 const draft={...x,p:{...x.p,complete:true,total:8000,quotation:10000},rate:110,work:{approved:{}}};
 assert.match(action(draft),/Suggested ₹10000/);
 assert.doesNotMatch(action(draft),/send quote/);
 assert.match(action({...draft,valid:true}),/Approved ₹11000/);
 assert.equal(action({...draft,status:'Cancelled'}),'');
});
test('refresh retries expired draft estimates but preserves approved and confirmed records',()=>{
 const needs=new Function('isMulti','snapshotFor',section('function needsEstimate(', 'async function estimateEnquiries(')+';return needsEstimate')(x=>x.multi,x=>x.fresh);
 const draft={...x,work:{liveCost:{}}};
 assert.ok(needs(draft));
 assert.ok(!needs({...draft,fresh:true}));
 assert.ok(!needs({...draft,work:{approved:{}}}));
 assert.ok(!needs({...draft,status:'Confirmed'}));
});
test('a complete enquiry opens WhatsApp directly without changing approval or booking',()=>{
 const lead={...x,p:{...x.p,complete:true,rate:125,total:10000,quotation:12500,profit:2500}};
 const ready=new Function('currentApproval',section('function canPrepare(', 'function enquiryAction(')+';return readyQuote')(x=>x.valid);
 const original=JSON.stringify(lead);
 assert.match(action(lead),/data-send-quote/);
 assert.equal(ready(lead,lead.p).rate,125);
 assert.equal(JSON.stringify(lead),original);
 for(const change of [{advance:12501},{work:{approved:{}}},{status:'Confirmed'},{clientShare:{}},{work:{billing:{}}},{p:x.p}]){
  const event={...lead,...change};
  assert.doesNotMatch(action(event),/data-send-quote/);
  assert.equal(ready(event,event.p),null);
 }
});
test('WhatsApp opens a prefilled draft only with synced data and a valid number',()=>{
 const calls=[],context={cloudMode:true,cloudSaving:false,cloudDirty:false,cloudBlocked:false,cloudBusy:false};
 const open=new Function(...Object.keys(context),'window','notify',section('function openQuoteWhatsApp(', 'function quotationActions(')+';return openQuoteWhatsApp');
 const run=(x,flags={})=>open(...Object.values({...context,...flags}),{open:url=>calls.push(new URL(url))},()=>{})(x,'Quotation ₹12,500');
 const lead={mobile:'9000000000',status:'New'};
 run({...lead,status:'Cancelled'});
 run({...lead,mobile:'123'});
 run(lead,{cloudDirty:true});
 assert.equal(calls.length,0);
 run(lead);
 assert.equal(calls[0].pathname,'/919000000000');
 assert.equal(calls[0].searchParams.get('text'),'Quotation ₹12,500');
});

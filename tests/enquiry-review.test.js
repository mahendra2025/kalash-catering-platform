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

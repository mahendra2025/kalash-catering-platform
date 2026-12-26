const test=require('node:test'),assert=require('node:assert/strict');
const {confirmations,deliver}=require('../lib/client-notifications');
const {notify}=require('../customer-site/lib/owner-notify');
const fs=require('node:fs'),vm=require('node:vm');
const key='e'.repeat(64),mobile='9000000000';
const prior={id:'one',status:'New',mobile,clientShare:{key,phone:mobile,confirmTo:'91'+mobile,until:Date.now()+60000,balance:1200}};
const booked={...prior,status:'Confirmed',date:'2029-02-14'};
const env={WHATSAPP_ACCESS_TOKEN:'mock',WHATSAPP_PHONE_NUMBER_ID:'12345'};
test('automatic confirmations require saved opt-in and first transition',()=>{
 assert.equal(confirmations([prior],[booked]).length,1);
 for(const old of [booked,{...prior,clientShare:null},{...prior,status:'Cancelled'},{...prior,mobile:'9999999999'}])
  assert.deepEqual(confirmations([old],[booked]),[]);
 assert.deepEqual(confirmations([prior],[{...booked,clientShare:{...prior.clientShare,until:1}}]),[]);
});
test('reminders only for positive balances and configured senders',async()=>{
 let calls=[];
 const fetcher=async(u,o)=>{calls.push(JSON.parse(o.body));return {ok:true,json:async()=>({messages:[{id:'accepted'}]})}};
 assert.equal(await deliver(booked,'remind',{},fetcher),false);
 assert.equal(await deliver({...booked,clientShare:{...booked.clientShare,balance:0}},'remind',env,fetcher),false);
 assert.equal(await deliver(booked,'remind',env,fetcher),true);
 assert.equal(calls.length,1);
 assert.equal(calls[0].to,'91'+mobile);
 assert.equal(calls[0].template.components[0].parameters[0].text,'INR 12.00');
 assert.equal((await notify({},{})).status,503);
});
test('private link expires and is revoked when phone or approved text changes',()=>{
 const src=fs.readFileSync('index.html','utf8');
 const sync=vm.runInNewContext(src.slice(src.indexOf('function syncShares('),src.indexOf('function shareActions('))+';syncShares',{billingFinance:()=>({balance:300}),customerQuote:()=> 'Approved'});
 const leads=[{}, {phone:'changed'}, {quote:'other'}, {until:0}].map(change=>({mobile,clientShare:{...booked.clientShare,quote:'Approved',...change}}));
 sync({leads});assert.equal(leads[0].clientShare.balance,300);
 assert.ok(leads.slice(1).every(x=>!x.clientShare));
});
test('tracking rejects malformed keys and cross-origin calls before database access',async()=>{
 const track=require('../customer-site/api/track');
 const res={setHeader(){},status(code){this.code=code;return this},json(){return this.code}};
 const req={method:'POST',headers:{host:'example.com',origin:'https://example.com'},body:{key:'123'}};
 assert.equal(await track(req,res),400);
 req.headers.origin='https://other.example.com';
 assert.equal(await track(req,res),403);
});

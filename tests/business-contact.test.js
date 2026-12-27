const {test}=require('node:test');
const assert=require('node:assert/strict');
const {contact,publicPhone,normalizePhone}=require('../customer-site/lib/business-contact');
const c={url:'https://rvbtsdfkpeiykakfuhwz.supabase.co',key:'sb_publishable_test'};
const phone='919000000001',previous='919000000002';
test('accept Indian numbers and reject malformed or non-mobile destinations',()=>{
 for(const v of ['+91 90000 00001','09000000001','9000000001',phone])assert.equal(normalizePhone(v),phone);
 for(const v of ['','+1 9000000001','1000000001','9000000001?x',null,123])assert.equal(normalizePhone(v),null);
});
test('writes need an owner token and match the previously loaded number',async()=>{
 const fetcher=async(url,req)=>{
  assert.ok(url.endsWith('&phone=eq.'+previous));
  assert.equal(req.headers.Authorization,'Bearer session');
  assert.equal(req.method,'PATCH');
  assert.deepEqual(JSON.parse(req.body),{phone});
  return Response.json([{phone}]);
 };
 assert.equal(await contact(c,{phone,previous,fetcher}),null);
 assert.equal(await contact(c,{auth:'session',phone,previous,fetcher}),phone);
 assert.equal(await contact(c,{auth:'session',phone,previous,fetcher:async()=>Response.json([])}),null);
 assert.equal(await publicPhone(c,async()=>{throw Error()}),null);
 assert.equal(await publicPhone(c,async()=>Response.json([{phone:'bad'}])),null);
});
test('customer link and automatic alert use saved destination only, including on lookup failure',async t=>{
 const handler=require('../customer-site/api/enquiry');
 const env={KALASH_SUPABASE_URL:c.url,KALASH_SUPABASE_PUBLISHABLE_KEY:c.key,WHATSAPP_OWNER_NUMBER:previous,
 KALASH_AUTO_OWNER:'true',WHATSAPP_ACCESS_TOKEN:'test',WHATSAPP_PHONE_NUMBER_ID:'123'};
 const old=process.env;
 process.env={...old,...env};t.after(()=>{process.env=old});
 const sent=[];let available=true;
 t.mock.method(global,'fetch',async(url,init)=>{
  if(url.endsWith('/kalash_enquiries'))return new Response(null,{status:201});
  if(url.includes('/kalash_business_contact?'))return Response.json(available?[{phone}]:[]);
  assert.ok(url.startsWith('https://graph.facebook.com/'));
  sent.push(JSON.parse(init.body).to);return Response.json({});
 });
 const req={method:'POST',headers:{host:'test.example',origin:'https://test.example','content-type':'application/json'},
 body:{id:'f362ba16-faaa-4d2d-8db2-2cb0aa70ddf1',name:'Test',mobile:'9000000003',type:'Wedding',date:require('../customer-site/public/landing-bridge').indiaDate(),pax:100,venue:'Test hall',food:'Jain',notes:'',selectedDishes:['Rice'],consent:true,website:''}};
 const res={setHeader(){},status(n){this.code=n;return this},json(v){return v}};
 const saved=await handler(req,res);
 assert.equal(res.code,201,JSON.stringify(saved));
 assert.equal(saved.businessWhatsApp,phone);
 available=false;
 const missing=await handler(req,res);
 assert.ok(missing.ok);
 assert.equal(missing.businessWhatsApp,null);
 assert.deepEqual(sent,[phone]);
});

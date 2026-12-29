const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const h=fs.readFileSync('index.html','utf8');
test('vendor workspace keeps rate cards visible, filter tools and legacy controls',()=>{for(const s of ['id="vOpenRates"',"order=['Vendors','Payables','Payments'",'data-v-vendor-rates','data-v-add-food','id="vReset"','id="vStatement"','id="vCsv"','id="vDuePanel"','data-v-pay','data-v-cancel','vendor-rate-grid','vendor-profile-grid'])assert.ok(h.includes(s),s)});
test('editor previews and onboarding use existing ledger validation',()=>{for(const s of ['id="vRatePreview"','id="vChargePreview"','id="vPaymentPreview"','id="vPayFull"','editVendor({dept:\'Menu Assignment\'},true)','draw();editRateCard(id)','vendorChargeAmount(form.elements.qty.value,form.elements.rate.value)','vendorPaymentSave(s,','rateCardSave(vendor,'])assert.ok(h.includes(s),s);for(const m of h.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(m[1])});
const context={esc:s=>s};
vm.runInNewContext(h.slice(h.indexOf('function vendorContactLinks'),h.indexOf('function renderVendors(')),context);
test('vendor phone shortcuts normalize Indian mobiles without guessing WhatsApp for other numbers',()=>{
 for(const phone of ['9876501234','+91 98765-01234','09876501234']){
  const html=context.vendorContactLinks({phone});
  assert.ok(html.includes('tel:+919876501234'));
  assert.ok(html.includes('https://wa.me/919876501234'));
 }
 assert.doesNotMatch(context.vendorContactLinks({phone:'+1 212 555 0100'}),/wa\.me/);
 assert.doesNotMatch(context.vendorContactLinks({phone:'123" onclick="alert()'}),/href/);
 assert.match(context.vendorContactLinks({id:'v'}),/Add phone/);
});
test('vendor search matches department, contact and formatted numbers',()=>{
 const v={phone:'+91 98765 01234',dept:'Manpower',contact:'Ramesh'};
 for(const q of ['98765-01234','rAM','power'])assert.ok(context.vendorMatchesSearch(v,q));
 assert.equal(context.vendorMatchesSearch(v,'unmatched'),false);
});

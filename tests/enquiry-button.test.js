const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

for (const path of ['customer-site/public/index.html', 'public/landing.html']) {
 test(path + ' uses one enquiry action and handles WhatsApp fallbacks', () => {
  const html = fs.readFileSync(path, 'utf8');
  const js = fs.readFileSync(path.replace(/[^/]+$/, 'landing.js'), 'utf8');
  assert.equal(html.match(/type="submit"/g).length, 1);
  assert.doesNotMatch(js, /whatsappButton|e\.submitter/);
  const opened = [];
  const context = {
   URL, draft: {}, instructions: {},
   chat: {removeAttribute(){delete this.href}, click(){opened.push(this.href)}}
  };
  vm.runInNewContext(js.slice(js.indexOf('function whatsappMessage'),js.indexOf('const submitLabel'))+
   js.slice(js.indexOf('function prepareChat'),js.indexOf('let pending=null')),context);
  const q = {id:'abcdef123',name:'Example',selectedDishes:['Patra'],type:'Birthday',pax:200};
  context.prepareChat(q,'919000000001');
  assert.equal(opened.length,1);
  assert.match(new URL(opened[0]).searchParams.get('text'),/ABCDEF12[\s\S]*Birthday[\s\S]*Patra/);
  context.prepareChat({...q,notes:'x'.repeat(2100)},'919000000001');
  assert.equal(context.draft.hidden,false);
  assert.equal(context.chat.href,'https://wa.me/919000000001');
  context.prepareChat(q,null);
  assert.equal(context.chat.hidden,true);
  assert.equal(opened.length,1);
 });
}

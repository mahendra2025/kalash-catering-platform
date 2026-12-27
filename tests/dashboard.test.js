const {test}=require('node:test');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('index.html','utf8');
const {eventDays,eventSummary,eventSupplies,bookingCalendar,shiftDay}=new Function('isMulti','multiFunctions','opsPlanSource','opsState','opsRemaining','opsRecord',
 html.slice(html.indexOf('function eventDays('),html.indexOf('let dashboardDepartment='))+
 'return {eventDays,eventSummary,eventSupplies,bookingCalendar,shiftDay}'
)(x=>!!x.multi,x=>x.multi,x=>x,x=>x,(row,r)=>row.qty===null?null:row.qty-(r?.stock||0)-(r?.done||0),(row,r)=>r);
test('calendar shows each service day once and handles year and leap boundaries',()=>{
 assert.deepEqual(eventDays({multi:[{date:'2028-03-01'},{date:'2028-02-29'},{date:'2028-02-29'}]}),['2028-02-29','2028-03-01']);
 assert.equal(shiftDay('2028-12-31',1),'2029-01-01');
});
test('profit excludes unrecorded expenses and credits do not offset other customer debt',()=>{
 assert.deepEqual(eventSummary([{finance:{revenue:400,paid:150,balance:250,profit:null}},{finance:{revenue:100,paid:110,balance:-10,profit:-50}}]),
 {revenue:500,paid:260,due:250,profit:-50,pending:1,unknown:0});
});
test('purchase list deducts stock and purchases, groups units, filters dates and includes shared staff',()=>{
 const item={dept:'Grocery',item:'Rice',unit:'kg',qty:5,date:'2029-01-01'};
 const x={rows:[{...item,id:'a'},{...item,id:'b'},{...item,id:'c',unit:'pc'},{...item,date:'2029-01-02'}],manual:[{dept:'Manpower',id:'d',item:'Chef',qty:3}],issues:[],records:{a:{stock:1,done:2},d:{owner:'Team A',status:'Assigned'}}};
 const plan=eventSupplies([x],'2029-01-01');
 assert.deepEqual(plan.grocery,['Rice — 7 kg','Rice — 5 pc']);
 assert.match(plan.staff[0],/Chef · 3 · Team A/);
});
test('calendar export has private all-day reminders, safe fields and UTF-8 line folding',()=>{
 const data=bookingCalendar({id:'event',name:'नमस्ते'.repeat(20),venue:'Hall, A\r\nATTENDEE:test',type:'Dinner'},['2028-02-29','2028-03-01']);
 assert.equal(data.match(/BEGIN:VEVENT/g).length,2);
 assert.match(data,/DTEND;VALUE=DATE:20280301/);assert.match(data,/TRIGGER:-PT15H/);
 assert.ok(!data.includes('\nATTENDEE:'));assert.ok(data.split('\r\n').every(s=>Buffer.byteLength(s)<=75));
});

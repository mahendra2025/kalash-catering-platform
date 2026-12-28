const {test}=require('node:test');
const assert=require('node:assert/strict');
const {messageParts}=require('../customer-site/lib/owner-notify');
const first={date:'2029-06-01',name:'Haldi',meal:'Lunch',food:'Jain',timing:'12:30',pax:150,dishes:['Rice']};
const second={...first,name:'Sangeet',pax:300,meal:'Dinner',timing:'19:00',dishes:['Dal']};
const next={...first,date:'2029-06-02',meal:'Breakfast',name:'Wedding',timing:'08:00',dishes:['Idli']};
const input={id:'f362ba16-faaa-4d2d-8db2-2cb0aa70ddf1',name:'Test',mobile:'9000000000',type:'Wedding',date:first.date,pax:first.pax,venue:'Hall',food:first.food,notes:'',selectedDishes:first.dishes,consent:true,website:''};
for(const path of ['../lib/enquiry','../customer-site/lib/enquiry']){
 const validate=functions=>require(path).validateEnquiry({...input,functions},new Date('2028-01-01'),'2028-01-01');
 test(path+' preserves separate function menus and legacy submissions',()=>{
  assert.equal(validate().functions,undefined);
  const row=validate([next,second,first]);
  assert.deepEqual(row.functions,[first,second,next]);
  const msg=messageParts(row).join(' ');
  assert.match(msg,/Haldi.*12:30.*150 guests.*Rice.*Sangeet.*300 guests.*Dal.*Breakfast.*Idli/);
 });
 test(path+' defaults missing and blank function names to the meal type',()=>{
  const {name,...unnamed}=first;
  const row=validate([unnamed,{...second,name:'  '},{...next,name:''}]);
  assert.deepEqual(row.functions.map(f=>f.name),['Lunch','Dinner','Breakfast']);
  assert.throws(()=>validate([{...first,name:123}]));
 });
 test(path+' rejects malformed or inconsistent functions',()=>{
  for(const change of [{pax:0},{date:'2029-02-30'},{meal:'No'},{timing:'24:30'},{dishes:['Rice\nDal']},{sellRate:100},{dishes:Array(151).fill('Dal')}]){
   assert.throws(()=>validate([first,{...next,...change}]));
  }
  for(const bad of [[],[second],Array(31).fill(first)])assert.throws(()=>validate(bad));
 });
}
for(const path of ['../customer-site/public/landing-bridge','../public/landing-bridge']){
 const {completeDay,compareMeals}=require(path);
 test(path+' fills the missing wedding meals without replacing custom menus',()=>{
  const lunch={...first,dishes:new Set(['Rice'])},later={...next,dishes:new Set(['Idli'])};
  const meals=[lunch,later];
  assert.ok(completeDay(meals,lunch));
  assert.ok(completeDay(meals,lunch));
  meals.sort(compareMeals);
  assert.deepEqual(meals.map(f=>f.meal),['Breakfast','Lunch','Snacks','Dinner','Breakfast']);
  assert.equal(meals[1],lunch);
  assert.equal(meals[4],later);
  assert.equal(meals[2].pax,lunch.pax);
  assert.equal(meals[2].food,lunch.food);
  meals[0].dishes.add('Tea');
  assert.equal(meals[2].dishes.size,0);
  assert.deepEqual([...lunch.dishes],['Rice']);
 });
 test(path+' uses the blank first meal and respects the 30-meal limit',()=>{
  const blank={...first,name:'',timing:'',meal:'',dishes:new Set()};
  const meals=[blank];
  assert.ok(completeDay(meals,blank));
  assert.equal(meals.length,4);
  assert.equal(blank.meal,'Breakfast');
  const full=Array(29).fill(blank);
  assert.equal(completeDay(full,blank),false);
  assert.equal(full.length,29);
 });
}

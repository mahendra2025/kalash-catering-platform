const {test}=require('node:test');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('index.html','utf8');
const {chefRequired,chefPlan}=new Function(html.slice(html.indexOf('function chefRequired('),html.indexOf('function mountChefPlan('))+';return {chefRequired,chefPlan}')();

test('ready-to-serve sides, drinks and outsourced dishes need no in-house chef',()=>{
 for(const name of ['Green salad','SALAD','Icecream','Vanilla Ice Cream','Paan','Pan Mukhwash','Mukhwas','panibootle','Pani Bottle','Mineral water 500 ml','Water bottle','Achar','Mango Pickle','Green Chutney','चटनी','સલાડ']){
  assert.equal(chefRequired({name}),false,name);
 }
 for(const supplyMode of ['with','without'])assert.equal(chefRequired({name:'Dal',supplyMode}),false);
 assert.equal(chefRequired({name:'Vanilla',known:{cat:'Ice Cream'}}),false);
});
test('cooked dishes and similar names survive unmatched free-text headings',()=>{
 for(const name of ['Paneer Tikka','Achari Paneer','Jeera Rice','Pani Puri','Dal Fry','Chutney Sandwich']){
  assert.ok(chefRequired({name,cat:'Ice Cream'}),name);
 }
});
test('chefs are counted once per dish per meal, support is shared per 100 booked guests',()=>{
 const first={label:'Lunch',items:[{name:'Rice'},{name:' rice '},{name:'Salad'}]};
 const second={label:'Dinner',items:[{name:'Rice'},{name:'Dal'}]};
 assert.deepEqual(chefPlan([first,second],101).counted,['Lunch · Rice','Dinner · Rice','Dinner · Dal']);
 assert.equal(chefPlan([first,second],100).helpers,5);
 assert.equal(chefPlan([first,second],101).helpers,10);
 assert.equal(chefPlan([{items:[{name:'Achar'}]}],100).counted.length,0);
});

function disposablePieces(plan,pax){
 const {qty,extra,basis,pack}=plan
 if(!['guest','manual'].includes(basis)||!Number.isFinite(qty)||qty<0||qty>1e8||!Number.isFinite(extra)||extra<0||extra>100||!Number.isInteger(pack)||pack<1||pack>1e5)throw Error('Check disposable plan')
 if(plan.unit!==undefined&&!['pcs','pair','roll','L','m','kg','bottle','box','packet'].includes(plan.unit))throw Error('Invalid unit')
 if(['L','m','kg'].includes(plan.unit)){
 if(pack!==1)throw Error('Check measured units')
 return Math.ceil(Math.round(qty*1000)*(basis==='guest'?pax:1)*(10000+Math.round(extra*100))/10000)/1000
 }
 const base=Math.round(qty*1000)*(basis==='guest'?pax:1)
 return Math.ceil(base*(10000+Math.round(extra*100))/10000000)
}
function purchaseQty(plan,pieces){
 return ['L','m','kg'].includes(plan.unit)?pieces:Math.ceil(pieces/plan.pack)
}
function calculate(sheet){
 if(!sheet||!Array.isArray(sheet.meals)||!sheet.meals.length||sheet.meals.length>30)throw Error('Missing meals')
 let total=0,cost=0,pax=0,pending=0
 const valid=n=>n===null||Number.isFinite(n)&&n>=0&&n<=1e8
 const meals=sheet.meals.map(m=>{
 if(!Number.isInteger(m.pax)||m.pax<1||m.pax>100000||!Number.isFinite(m.margin)||m.margin<0||m.margin>95||!Array.isArray(m.rows)||m.rows.length>2000)throw Error('Check margin and meals')
 const sums=Array(8).fill(0),index=m.index||[],effective=[]
 if(!Array.isArray(index)||index.length>150)throw Error('Invalid dish list')
 const dishes=index.map(d=>{
 if(!['own','with','without'].includes(d.mode)||!['guest','fixed'].includes(d.unit)||!valid(d.fee)||typeof d.name!=='string'||typeof d.vendor!=='string'||d.vendor.length>100)throw Error('Invalid dish cost')
 const outsourced=d.mode!=='own',fee=outsourced?Math.round(d.fee*(d.unit==='guest'?m.pax:1)*100):0
 sums[6]+=fee
 const qty=d.chefQty===undefined?0:d.chefQty,rate=d.chefRate===undefined?0:d.chefRate
 if(!valid(qty)||!valid(rate)||(qty!==null&&(!Number.isInteger(qty)||qty>10000)))throw Error('Invalid chef count or rate')
 const chefPending=!outsourced&&(qty===null||rate===null||(qty>0&&rate===0)||(rate>0&&qty===0))
 const chef=outsourced||chefPending?0:qty*Math.round(rate*100)
 sums[1]+=chef
 return {material:0,fee,chef:chef/100,chefPending,missing:chefPending||outsourced&&d.fee===null,linked:false}
 })
 for(const [g,k,q,r,u,parts,plan] of m.rows){
 if(g===2&&plan&&q!==null&&q!==purchaseQty(plan,disposablePieces(plan,m.pax)))throw Error('Check disposable quantity')

 if(!Number.isInteger(g)||g<0||g>7||typeof k!=='string'||k.length>180||typeof u!=='string'||u.length>24||![q,r].every(valid))throw Error('Invalid cost entry')
 let qty=q,ratio=1,active=[],included=true,weight=0
 if(parts){
 if(g!==0||!Array.isArray(parts)||!parts.length)throw Error('Invalid ingredient')
 let all=0
 for(const [i,w] of parts){
 if(!Number.isInteger(i)||!index[i]||!Number.isFinite(w)||w<=0)throw Error('Invalid dish allocation')
 all+=w;dishes[i].linked=true
 if(index[i].mode!=='with'){weight+=w;active.push([i,w])}
 }
 included=weight>0;ratio=weight/all
 if(!included)qty=0
 else if(q!==null&&ratio!==1)qty=Math.round(q*ratio*1e6)/1e6
 }
 const missing=included&&(qty===null||r===null)
 const cents=missing?0:Math.round(qty*r*100)
 effective.push({qty,included,ratio,amount:missing?null:cents/100})
 if(missing&&!parts)pending++
 sums[g]+=cents
 let allocated=0,running=0
 for(let j=0;j<active.length;j++){
 const [i,w]=active[j];running+=w
 const end=j===active.length-1?cents:Math.round(cents*running/weight)
 dishes[i].material+=end-allocated;allocated=end
 if(missing)dishes[i].missing=true
 }
 }
 let vendor=0
 dishes.forEach((d,i)=>{
 if(!d.linked&&index[i].mode!=='with')d.missing=true
 if(d.missing)pending++
 vendor+=d.fee;d.fee/=100;d.material/=100;d.amount=Math.round((d.fee+d.material+d.chef)*100)/100
 })
 const cents=sums.reduce((a,b)=>a+b,0)
 if(!Number.isSafeInteger(cents)||cents>1e12)throw Error('Check amounts')
 const rate=Math.ceil(cents*100/((10000-Math.round(m.margin*100))*m.pax)),sale=rate*m.pax
 total+=sale;cost+=cents;pax+=m.pax
 return {sums:sums.map(v=>v/100),cost:cents/100,rate,sale,dishes,effective,vendor:vendor/100}
 })
 return {meals,total,cost:cost/100,profit:total-cost/100,pax,pending}
}
if(typeof module!=='undefined')module.exports=calculate

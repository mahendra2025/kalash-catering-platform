const assert=require('node:assert/strict'),{notify}=require('./lib/owner-notify')
const env={KALASH_AUTO_OWNER:'true',WHATSAPP_ACCESS_TOKEN:'fake',WHATSAPP_PHONE_NUMBER_ID:'12345678',WHATSAPP_OWNER_NUMBER:'919000000001'}
const row={id:'12345678-1234-4000-b000-123456789abc',mobile:'9000000002',notes:'private'}
let sent=[]
global.fetch=async(url,o)=>{sent.push(JSON.parse(o.body));return Response.json({messages:[{id:'mock'}]})}
;(async()=>{
for(const key of Object.keys(env))assert.equal((await notify(row,{...env,[key]:''})).status,503)
assert.equal(sent.length,0)
assert.equal((await notify(row,env,row.mobile)).status,200)
assert.equal(sent.length,1)
assert.equal(sent[0].to,env.WHATSAPP_OWNER_NUMBER)
assert(!JSON.stringify(sent).includes(row.mobile))
assert(!JSON.stringify(sent).includes(row.notes))
assert.equal(sent[0].template.components[1].parameters[0].text,row.id)
console.log('PASS private recipient, reference only, safe disabled state')
})()

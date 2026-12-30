'use strict'
// Called only after a newly created enquiry. Never use a customer or public contact as fallback.
async function notify(row,env=process.env){
 const {WHATSAPP_ACCESS_TOKEN:token,WHATSAPP_PHONE_NUMBER_ID:sender,WHATSAPP_OWNER_NUMBER:owner}=env
 const to=String(owner||'').replace(/[+ ()-]/g,'').replace(/^([6-9]\d{9})$/,'91$1')
 if(env.KALASH_AUTO_OWNER!=='true'||!token||!/^\d{6,24}$/.test(sender||'')||!/^91[6-9]\d{9}$/.test(to))return {status:503}
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(row?.id||''))return {status:400}
 const parameter=text=>({type:'text',text})
 const body={messaging_product:'whatsapp',to,type:'template',template:{
 name:'kalash_owner_enquiry_v1',language:{code:'en'},components:[
 {type:'body',parameters:[parameter(row.id.slice(0,8).toUpperCase())]},
 {type:'button',sub_type:'url',index:'0',parameters:[parameter(row.id)]}
 ]}}
 try{
 const res=await fetch('https://graph.facebook.com/v23.0/'+sender+'/messages',{method:'POST',redirect:'error',signal:AbortSignal.timeout(4500),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await res.json()
 if(res.ok&&data.messages?.[0]?.id)return {status:200}
 console.warn('Owner template not accepted',res.status,Number(data.error?.code)||0)
 return {status:502}
 }catch{return {status:503}}
}
module.exports={notify}

'use strict';
function ready(env=process.env){
  return !!env.WHATSAPP_ACCESS_TOKEN && /^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID||'');
}
function recipient(x){
  const s=x?.clientShare;
  if(!s||s.until<=Date.now()||s.phone!==x.mobile||!/^[a-f0-9]{64}$/.test(s.key)||x.status!=='Confirmed')return null;
  const phone=String(x.mobile).replace(/\D/g,'').replace(/^(?:0|91)?([6-9]\d{9})$/,'91$1');
  return /^91[6-9]\d{9}$/.test(phone)?phone:null;
}
function confirmations(before,after){
  const prior=new Map(before.map(x=>[x.id,x]));
  return after.filter(x=>{
    const old=prior.get(x.id),to=recipient(x);
    return to && old && !['Confirmed','Cancelled'].includes(old.status) &&
      old.mobile===x.mobile && old.clientShare?.confirmTo===to &&
      old.clientShare.key===x.clientShare.key && x.clientShare.confirmTo===to;
  });
}
async function deliver(x,kind,env=process.env,fetcher=fetch){
  const to=recipient(x),s=x?.clientShare;
  if(!ready(env)||!to)return false;
  const reminder=kind==='remind';
  if(reminder&&(!Number.isSafeInteger(s.balance)||s.balance<=0))return false;
  const parts=[reminder?'INR '+(s.balance/100).toFixed(2):String(x.date||'Event'),
    'https://kalash-caterers-menu.vercel.app/track.html#'+s.key];
  try{
    const response=await fetcher('https://graph.facebook.com/v23.0/'+env.WHATSAPP_PHONE_NUMBER_ID+'/messages',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(6500),
      headers:{Authorization:'Bearer '+env.WHATSAPP_ACCESS_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({messaging_product:'whatsapp',to,type:'template',template:{
        name:reminder?'kalash_payment_reminder':'kalash_booking_confirmation',language:{code:'en_US'},
        components:[{type:'body',parameters:parts.map(text=>({type:'text',text}))}]
      }})
    });
    return response.ok&&!!(await response.json()).messages?.[0]?.id;
  }catch{return false}
}
module.exports={ready,recipient,confirmations,deliver};

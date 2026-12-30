'use strict';
const endpoint='/rest/v1/kalash_business_contact?site=eq.kalash&select=phone';
function normalizePhone(input){
 if(typeof input!=='string'||input.length>32)return null;
 const match=/^(?:0|\+?91)?([6-9]\d{9})$/.exec(input.replace(/[\s()-]/g,''));
 return match?'91'+match[1]:null;
}
async function contact(c,{auth,phone,previous,fetcher=fetch}={}){
 const write=phone!==undefined;
 if(write&&(!auth||!phone||normalizePhone(phone)!==phone||!previous||normalizePhone(previous)!==previous))return null;
 const result=await fetcher(c.url+endpoint+(write?'&phone=eq.'+previous:''),{
  method:write?'PATCH':'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(3500),
  headers:{apikey:c.key,...(auth?{Authorization:'Bearer '+auth}:{}),
   ...(write?{'Content-Type':'application/json',Prefer:'return=representation'}:{})},
  body:write?JSON.stringify({phone}):undefined
 });
 if(!result.ok)throw Error('Contact unavailable');
 const rows=await result.json();
 if(!Array.isArray(rows)||rows.length!==1)return null;
 const saved=rows[0]?.phone;
 return saved&&normalizePhone(saved)===saved?saved:null;
}
async function publicPhone(c,fetcher=fetch){
 try{return await contact(c,{fetcher})}catch{return null}
}
module.exports={normalizePhone,contact,publicPhone};

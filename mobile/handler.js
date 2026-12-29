'use strict';
const {readFileSync}=require('node:fs');
const {config,token,workspace}=require('../lib/cloud');
const actions=require('../private/actions');

module.exports=async(req,res)=>{
 if(req.method!=='GET'||req.query?.view!=='owner')return actions(req,res);
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Vary','Cookie');
 res.setHeader('X-Robots-Tag','noindex, nofollow');
 const c=config(),session=token(req);
 if(!session)return res.redirect(303,'/cloud.html?login');
 try{
  if(!c)throw Error('Missing configuration');
  const result=await workspace(c,session);
  if(result.status===401||result.status===403||result.status===200&&result.data?.length!==1)return res.redirect(303,'/cloud.html?signin');
  if(result.status!==200||!Array.isArray(result.data)||result.data.length!==1)throw Error('Workspace unavailable');
  const html=readFileSync('private/dashboard.html','utf8');
  res.setHeader('Content-Type','text/html; charset=utf-8');
  return res.status(200).send(html);
 }catch{
  return res.status(503).send('Kalash is temporarily unavailable. Please reload in a moment.');
 }
};

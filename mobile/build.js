'use strict';
// Build a separate deployment. Only the sign-in screen is a public file.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const out=process.argv[2];
if(!out)throw Error('Specify a new output directory');
fs.mkdirSync(out);
for(const dir of ['api','lib','public','private','customer-site/lib'])fs.mkdirSync(path.join(out,dir),{recursive:true});
const copy=(source,dest=source)=>fs.copyFileSync(path.join(root,source),path.join(out,dest));
copy('mobile/login.html','public/cloud.html');
copy('mobile/handler.js','api/cloud.js');
copy('api/cloud.js','private/actions.js');
for(const lib of ['cloud','menucost','menucost-v1','client-notifications'])copy('lib/'+lib+'.js');
copy('customer-site/lib/business-contact.js');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8')
 .replace('<title>',`<script>history.replaceState(null,'','/cloud.html');window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});</script><title>`)
 .replaceAll('Private cloud staging','Private workspace').replaceAll('PRIVATE CLOUD STAGING','PRIVATE WORKSPACE');
fs.writeFileSync(path.join(out,'private/dashboard.html'),html);
const {headers}=require('../vercel.json');
headers[0].headers.push({key:'X-Robots-Tag',value:'noindex, nofollow'});
fs.writeFileSync(path.join(out,'vercel.json'),JSON.stringify({
 framework:null,buildCommand:'test -f public/cloud.html && test ! -f public/index.html',outputDirectory:'public',headers,
 functions:{'api/cloud.js':{maxDuration:30,includeFiles:'private/dashboard.html'}},
 redirects:[{source:'/',destination:'/cloud.html',permanent:false}]
}));

'use strict';
const {PDFDocument,fonts}=require('./pdf-engine.cjs');
module.exports=quote=>new Promise((resolve,reject)=>{
  const doc=new PDFDocument({size:'A4',margin:48,font:null,info:{Title:'Catering quotation'}});
  const chunks=[];
  doc.on('data',part=>chunks.push(part)).on('end',()=>resolve(Buffer.concat(chunks))).on('error',reject);
  for(const [name,file] of Object.entries(fonts))doc.registerFont(name,Buffer.from(file,"base64"));
  const green='#154839';
  let page=0;
  function header(){
    doc.rect(0,0,596,70).fill(green).fillColor('white').font('latin').fontSize(12)
      .text('CATERING    /    QUOTATION',48,27,{characterSpacing:1.3,lineBreak:false})
      .text(String(++page),512,27,{lineBreak:false});
    doc.x=48;doc.y=98;
  }
  header();doc.on('pageAdded',header);
  const lines=quote.replace(/₹/g,'INR ').split('\n');
  for(const [i,line] of lines.entries()){
    if(i===1&&line==='CUSTOMER QUOTATION')continue;
    if(!line.trim()){doc.moveDown(0.55);continue}
    const total=line.startsWith('Total');
    doc.fillColor(total?'#8e4c1d':green).fontSize(i===0?21:total?15:11);
    const runs=line.match(/[\u0900-\u097f]+|[\u0a80-\u0aff]+|[^\u0900-\u097f\u0a80-\u0aff]+/g);
    runs.forEach((run,j)=>doc.font(/[\u0900-\u097f]/.test(run)?'hindi':/[\u0a80-\u0aff]/.test(run)?'gujarati':'latin')
      .text(run,{continued:j<runs.length-1,lineGap:4,width:499}));
  }
  doc.end();
});

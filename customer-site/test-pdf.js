const assert=require('node:assert/strict');
const render=require('./lib/quote-pdf');
render('Kalash Caterers\nCUSTOMER QUOTATION\nTest event\nPaneer · पनीर · પનીર\nTotal: ₹11902')
 .then(bytes=>assert.equal(bytes.subarray(0,5).toString(),'%PDF-'))
 .catch(e=>{console.error(e);process.exitCode=1});

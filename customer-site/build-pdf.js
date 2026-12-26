// Bundle the standalone PDF engine and font bytes together for the serverless runtime.
const fs=require('node:fs');
const engine=fs.readFileSync('node_modules/pdfkit/js/pdfkit.standalone.js','utf8');
const fonts={};
for(const [name,script] of Object.entries({latin:'latin',hindi:'devanagari',gujarati:'gujarati'})){
  const file=fs.readdirSync('fonts').find(f=>f.endsWith(script+'-400-normal.ttf'));
  fonts[name]=fs.readFileSync('fonts/'+file).toString('base64');
}
fs.writeFileSync('lib/pdf-engine.cjs',engine+'\n;module.exports={PDFDocument:module.exports,fonts:'+JSON.stringify(fonts)+'};\n');

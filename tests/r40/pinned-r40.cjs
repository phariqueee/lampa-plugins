'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto');
module.exports=function pinnedR40(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'crabserver-pinned-r40-'));
 try{const out=path.join(dir,'r40.js');cp.execFileSync(process.execPath,[path.join(__dirname,'build-r40-final.cjs'),path.join(__dirname,'baseline-r39.js'),out],{stdio:'ignore'});const b=fs.readFileSync(out);assert.equal(b.length,524041);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),'6eb9d66d617ca1e6d8cd4f88efefbeeadd020bb68f4a83a2282e1d3dc1dd13a5');return b;}finally{fs.rmSync(dir,{recursive:true,force:true});}
};

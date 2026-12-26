'use strict';const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),crypto=require('crypto'),path=require('path');
const a=fs.readFileSync(path.join(__dirname,'baseline-r36.js'),'utf8'),b=fs.readFileSync(path.join(__dirname,'../../c.js'),'utf8'),tail='  tryStart(false);\n})();',hook='  window.test={boundedRequest:boundedRequest,readPluginPublicText:readPluginPublicText,gate:createFailoverGate,adapter:buildFailoverAdapter};\n})();';
const plain=x=>JSON.parse(JSON.stringify(x));
function make(src,mode){let logs=[],timers=new Map(),seq=0;function set(f,ms){timers.set(++seq,f);logs.push(['timer',ms]);return seq}function clear(i){if(timers.delete(i))logs.push(['clear',i]);}
 const window={setTimeout:set,clearTimeout:clear};
 let Ctx={window,AbortController,TextDecoder,Promise,URL,Number,Math,Array,Object,Symbol,Map,WeakSet,WeakMap,setTimeout:set,clearTimeout:clear,fetch:async(url,o)=>{
  logs.push(['fetch',url,Object.assign({},o,{signal:o.signal.aborted})]);o.signal.addEventListener('abort',()=>logs.push(['aborted']));
  if(mode==='reject')throw Error('network');
  if(mode==='abort')throw Error('abort');
  const chunks=mode==='oversize'?[new Uint8Array(513)]:mode==='utf8'?[new Uint8Array([0xd0]),new Uint8Array([0xaf])]:[new TextEncoder().encode('CrabServer '),new TextEncoder().encode('0.4.5')];
  let i=0;
  return {url:mode==='wrongurl'?url+'x':url,status:mode==='403'?403:200,redirected:mode==='redirect',headers:{get:()=>mode==='length'?'999999':null},body:mode==='missingbody'?null:{getReader:()=>({read:async()=>i<chunks.length?{done:false,value:chunks[i++]}:{done:true}})}}
 }};
 vm.runInNewContext(src.replace(tail,hook),Ctx);
 return {api:window.test,logs,timers};
}
(async()=>{let tests=0;
for(const mode of ['ok','utf8','oversize','length','403','redirect','wrongurl','missingbody','reject','abort']){let results=[];for(const src of [a,b]){let f=make(src,mode),outer=new AbortController();if(mode==='abort')outer.abort();let value=await f.api.boundedRequest('http://192.168.10.11:8090/echo','GET',null,512,outer.signal);assert.equal(f.timers.size,0);results.push([value,f.logs]);}
 assert.deepEqual(plain(results[0]),plain(results[1]),'bounded '+mode);console.log('PASS boundedRequest '+mode);tests++}
for(const mode of ['ok','utf8','oversize','length','403','redirect','wrongurl','missingbody','reject']){let results=[];for(const src of [a,b]){let f=make(src,mode),value=await f.api.readPluginPublicText('https://phariqueee.github.io/lampa-plugins/test-only.json',512);assert.equal(f.timers.size,0);results.push([value,f.logs]);}assert.deepEqual(plain(results[0]),plain(results[1]),'updater '+mode);console.log('PASS updater '+mode);tests++}
let sets=[];for(const src of [a,b]){const f=make(src,'ok'),g=f.api.gate(),ad=f.api.adapter(f.api.gate);let vals=[];const auth={authorizedLocalFile:true,internal:true,direct:true,visible:true,playing:true,switching:false,primary:'http://192.168.10.11:8090',reserve:'http://192.168.10.12:8090',reserveApproved:true,hash:'a'.repeat(40),fileId:1,length:5,duration:100,position:30,token:1,fatal:false};
vals.push(g.canonical(auth.primary),g.canonical('http://8.8.8.8:8090'),g.canonical('http://192.168.10.11:8091'),g.fullCoverage([[0,2],[2,5]],5,false),g.fullCoverage([[0,2],[3,5]],5,false));vals.push(g.begin(auth,0,'healthy'));let plan;for(let t=0;t<=20000;t+=4000){plan=g.sample(auth,t,'down');vals.push(plan)}
let actions=[],r={observedAt:20000,url:auth.reserve,responseUrl:auth.reserve+'/cache',leaseVerified:true,kind:'CrabServer',status:200,redirected:false,body:{Hash:auth.hash,FileId:1,FileLength:5,Ranges:[[0,5]],Truncated:false}};
vals.push(g.finish(auth,20000,plan,'down',r,{savePosition:x=>actions.push(['save',x]),resumeCached:x=>{actions.push(['resume',x]);return true},notice:x=>actions.push(['notice',x])}));vals.push(actions);sets.push(vals);}
assert.deepEqual(plain(sets[0]),plain(sets[1]));console.log('PASS failover gate canonical/coverage/timing/authorized plan identical');tests++;
console.log('TOTAL '+tests+'/'+tests);
})().catch(e=>{console.error(e);process.exitCode=1});

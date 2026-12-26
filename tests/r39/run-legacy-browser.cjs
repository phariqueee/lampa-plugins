const fs=require('fs'),http=require('http'),cp=require('child_process'),path=require('path'),crypto=require('crypto');
const root=__dirname,src=fs.readFileSync(path.join(root,'../r40/baseline-r39.js'),'utf8'),sha=crypto.createHash('sha256').update(src).digest('hex');
if(sha!=='11136b38c13d8c8c1ef2fd4fec29cd0f10adb90a9fb7b50b3c81df1e66b00b10')throw Error('wrong release');
const tail='  tryStart(false);\n})();';if(!src.includes(tail))throw Error('tail');
const hook=`window.r36={isBrowserTV:isBrowserTV,privateTvAddress:privateTvAddress,readTvNetwork:readTvNetwork,scanBrowserTV:scanBrowserTV,browserEcho:browserEcho,compatibilityHint:compatibilityHint,manual:function(){fallbackTvInput('unavailable',scopeRevision)},override:function(){show=function(){};recordServer=function(){};connectCandidate=function(c){window.chosen=c};returnToSettings=function(){};},reset:function(){busy=false;servers=[];found=null;}};\n})();`;
const code=src.replace(tail,hook);
const tests=`
(async()=>{
let n=0;function check(v,m){if(!v)throw Error(m);result.textContent+='PASS '+ (++n)+' '+m+'\\n'}
const saved=window.fetch, abort=window.AbortController, text=window.TextDecoder;
let reads=[],input=null;window.Lampa={Platform:{is:x=>x==='tizen'},Storage:{get:(k,d)=>d},Input:{edit:(o,cb)=>{input={o,cb}}},Noty:{show:()=>{}}};
await import('/hook.js');r36.override();
check(r36.isBrowserTV(),'Tizen platform detected without Android');
check(r36.privateTvAddress('192.168.10.11')==='http://192.168.10.11:8090','valid private IP');
check(r36.privateTvAddress('8.8.8.8')==='' && r36.privateTvAddress('http://user:pass@192.168.10.11')==='' && r36.privateTvAddress('192.168.10.11:8091')==='' && r36.privateTvAddress('192.168.10.11/foo')==='','public credentials service path rejected');
check(await new Promise(resolve=>r36.readTvNetwork(x=>resolve(x)))===null,'missing vendor API is not guessed');
window.fetch=function(u,o){reads.push([u,o]);return Promise.resolve(new Response('CrabServer 0.4.5',{status:200,headers:{'Content-Length':'16'}}))};
let reason=await new Promise(resolve=>r36.scanBrowserTV([],()=>{},resolve));check(reason==='unavailable'&&reads.length===0,'missing Samsung network API no scan');
r36.manual();check(input&&input.o.confirmOnly,'manual fallback opens confirmation input');input.cb('8.8.8.8');check(reads.length===0&&!window.chosen,'invalid remote rejected no request');
r36.reset(); r36.manual();input.o.onCancel();input.cb('192.168.10.11');check(reads.length===0&&!window.chosen,'cancel no request');
r36.reset();r36.manual();input.cb('192.168.10.11:8090');await new Promise(r=>setTimeout(r,30));check(reads.length===1&&reads[0][0]==='http://192.168.10.11:8090/echo'&&window.chosen.kind==='CrabServer','manual valid single mock echo and candidate verified');check(reads[0][1].credentials==='omit'&&reads[0][1].redirect==='error','no credentials or redirects');
window.webapis={network:{getIp:()=> '192.168.10.1',getSubnetMask:()=> '255.255.255.252'}};reads=[];let found=[];reason=await new Promise(resolve=>r36.scanBrowserTV([],x=>found.push(x),resolve));check(reason==='complete'&&reads.length===1&&reads[0][0]==='http://192.168.10.2:8090/echo'&&found.length===1,'vendor API mock /30 only one other host');
window.AbortController=undefined;reads=[];reason=await new Promise(resolve=>r36.scanBrowserTV([],()=>{},resolve));check(reason==='unavailable'&&reads.length===0,'missing AbortController no scan');check(r36.compatibilityHint().length>0,'missing AbortController passive hint'); r36.reset();window.chosen=null;r36.manual();input.cb('192.168.10.11:8090');await new Promise(r=>setTimeout(r,30));check(reads.length===1&&window.chosen.kind==='CrabServer'&&!reads[0][1].signal,'manual fallback can still verify explicit IP without AbortController');window.webapis={network:{getIp:()=>{throw Error('SecurityError')},getSubnetMask:()=>''}};window.AbortController=abort;reads=[];reason=await new Promise(resolve=>r36.scanBrowserTV([],()=>{},resolve));check(reason==='unavailable'&&reads.length===0,'host privilege denied is handled without guessing');
window.AbortController=abort;window.TextDecoder=undefined;check(r36.compatibilityHint().length>0,'missing decoder passive hint');window.TextDecoder=text;window.fetch=undefined;check(r36.compatibilityHint().length>0,'missing fetch passive hint');window.fetch=saved;check(r36.compatibilityHint()==='','modern APIs no warning');
let echo=await new Promise(resolve=>r36.browserEcho({url:'http://127.0.0.1:19044/allowed',configured:false},(...v)=>resolve(v)));check(echo[0]===200&&echo[1]==='CrabServer 0.4.5'&&echo[2]===true,'real isolated cross-origin XHR CORS allowed');
echo=await new Promise(resolve=>r36.browserEcho({url:'http://127.0.0.1:19044/denied',configured:false},(...v)=>resolve(v)));check(echo[0]===0&&echo[2]===false,'real CORS denied unconfirmed, no fabricated HTTP error');
result.textContent+='TOTAL '+n+'/'+n+'\\n';
})().catch(e=>{result.textContent+='FAIL '+e.stack});
`;
const h='<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; connect-src http://127.0.0.1:19044"><pre id=result></pre><script type=module src=/tests.js></script>';
const counts=[];const s2=http.createServer((q,r)=>{counts.push([q.method,q.url]);if(q.url==='/allowed/echo')r.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:19043');if(['/allowed/echo','/denied/echo'].includes(q.url)){r.end('CrabServer 0.4.5');return}r.writeHead(404);r.end()});
const s1=http.createServer((q,r)=>{let b=q.url==='/hook.js'?code:q.url==='/tests.js'?tests:q.url==='/'?h:null;if(b===null){r.writeHead(404);return r.end()}r.setHeader('Content-Type',q.url==='/'?'text/html; charset=utf-8':'application/javascript; charset=utf-8');r.end(b)});
s2.listen(19044,'127.0.0.1',()=>s1.listen(19043,'127.0.0.1',()=>{
const chrome=(process.env.CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe');const p=cp.spawn(chrome,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(root,'isolated-profile'),'--dump-dom','--virtual-time-budget=12000','http://127.0.0.1:19043/'],{windowsHide:true});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);let kill=setTimeout(()=>p.kill(),30000);p.on('close',()=>{clearTimeout(kill);fs.writeFileSync(path.join(root,'browser-result.html'),out);fs.writeFileSync(path.join(root,'browser-error.log'),err);console.log(out);console.log('ACTUAL SERVER COUNTS',JSON.stringify(counts));s1.close();s2.close();if(!out.includes('TOTAL 20/20'))process.exitCode=1;});}));

'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/simplified.js','utf8');
const hook=source.replace('  tryStart(false);\n})();',` window.api={init,render,show,check,manualFind,pluginLinkApproved,brandInstalledPlugin,placeOwnSettingsRow,refreshLibraryPresence,libraryPresenceKnown,smartChooserHidden,torrentPlayerInner,originHelp,parserMenu,smartServerSettingChange,setSmartVerified:()=>{smartServerVerifiedSig=smartServerSignature(smartServerConfig());smartServerVerifiedAt=Date.now();},patchEcho:fn=>getEcho=fn,patchScan:fn=>scanBrowserTV=fn,patchTvInput:fn=>fallbackTvInput=fn};\n})();`);
assert.notEqual(hook,source);
const A='http://127.0.0.1:8090',B='http://192.168.10.11:8090',C='http://192.168.10.12:8090',URL_OWN='https://phariqueee.github.io/lampa-plugins/c.js',COMP='crabserver_settings_status';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function makeNode(attrs={},names=['selector']){
  const set=new Set(names), el={nodeType:1,attrs:{...attrs},style:{},hidden:false,parentNode:null,offsetParent:{},children:[],
   classList:{contains:x=>set.has(x),toggle:(n,on)=>on?set.add(n):set.delete(n)},
   setAttribute(k,v){this.attrs[k]=String(v);},
   appendChild(node){node.parentNode=this;this.children.push(node);},
   insertBefore(node,anchor){let old=node.parentNode;if(old)old.children.splice(old.children.indexOf(node),1);let i=this.children.indexOf(anchor);if(i<0)throw Error('anchor missing');this.children.splice(i,0,node);node.parentNode=this;},
   get nextSibling(){return this.parentNode?this.parentNode.children[this.parentNode.children.indexOf(this)+1]||null:null;},
   querySelectorAll(q){let clauses=q.split(',').map(x=>x.trim());const matches=(n,p)=>{let m=/^\[data-(name|component)="([^"]+)"\]$/.exec(p);if(m)return n.attrs['data-'+m[1]]===m[2];if(p.startsWith('.'))return p.slice(1).split('.').every(x=>n.classList.contains(x));return false;};let out=[];function visit(n){for(const x of n.children){if(clauses.some(p=>matches(x,p)))out.push(x);visit(x);}}visit(this);return out;},
   querySelector(q){return this.querySelectorAll(q)[0]||null;},
   ownerDocument:{createElement:()=>makeNode({},[])}
  };
  Object.defineProperty(el,'offsetParent',{get(){return el.hidden?null:el.parentNode||{};}});
  return el;
}
function bus(){let handlers={};return{follow(n,f){(handlers[n]??=[]).push(f)},send(n,e){for(let f of handlers[n]||[])f(e)},remove(){}}}
function fixture(opts={}){
 const state={torrserver_url:A,torrserver_url_two:'',torrserver_use_link:'one',torrserver_auth:false,internal_torrclient:true,player_torrent:'inner',...opts.state};
 let plugs=opts.plugs||[{url:URL_OWN,status:1},{url:'https://other.invalid/x.js',status:1,name:'Keep me',author:'@foreign'}],stored=JSON.stringify(plugs),saves=0;
 let events=bus(),settings=bus(),storageEvents=bus(),playerEvents=bus(),videoEvents=bus(),calls=[],echoes=[],notices=[],focus=[],rows={},active={component:'full'},scans=0,manualInputs=0,selectedPlayer='content',libraryBody=[];
 let timerId=0,timers=new Map();
 function timer(fn,ms=0){if(ms===0||opts.realTimers) return setTimeout(fn,ms);let id=++timerId+100000;timers.set(id,fn);return id;}
 function clear(id){if(timers.delete(id))return;clearTimeout(id);}
 const doc={hidden:false,addEventListener(){},removeEventListener(){},querySelector(){return null},querySelectorAll(){return[]},body:makeNode()};
 const window={document:doc,location:{origin:'https://example.test'},navigator:{userAgent:opts.tv?'Tizen':'Test'},lampa_settings:{torrents_use:true},setTimeout:timer,clearTimeout:clear,addEventListener(){}};
 const Storage={get:(k,d)=>Object.hasOwn(state,k)?state[k]:d,field:k=>Object.hasOwn(state,k)?state[k]:undefined,value(k,d){return k==='plugins'?stored:Object.hasOwn(state,k)?String(state[k]):d;},set(k,v){state[k]=v;storageEvents.send('change',{name:k,value:v});},listener:storageEvents};
 const Params={trigger(){},select(){}},Template={add(){}};
 const ctx=vm.createContext({window,document:doc,Lampa:null,fetch:fakeFetch,AbortController,TextDecoder,TextEncoder,URL,JSON,Number,Date,setTimeout:timer,clearTimeout:clear,console,performance});
 let apiCode=fs.readFileSync(__dirname+'/../r35/upstream-settings-api.js','utf8').replace(/^import .*$/gm,'').replace('export default ','window.SettingsApi=');
 ctx.Params=Params;ctx.Template=Template;vm.runInContext(apiCode,ctx);
 const Lampa=ctx.Lampa={Storage,SettingsApi:window.SettingsApi,Settings:{listener:settings},Listener:events,
   Activity:{active:()=>active,push(){}},Player:{opened:()=>false,listener:playerEvents},PlayerVideo:{listener:videoEvents},PlayerInfo:{render:()=>makeNode()},Platform:{is:p=>opts.tv?p==='tizen':false},Component:{get:()=>()=>{}},
   Controller:{enabled:()=>({name:selectedPlayer}),toggle(){},collectionSet:(body,append,visible)=>focus.push(['set',visible]),collectionFocus:(last,body,visible)=>focus.push(['focus',visible])},
   Noty:{show:m=>notices.push(m)},Select:{show(){}},Plugins:{get:()=>plugs.slice(),save(){saves++;if(!opts.failSave)stored=JSON.stringify(plugs);}}};
 function fakeFetch(url,options){
  calls.push({url,options});
  let value=url.endsWith('/torrents')?libraryBody:{CacheSize:67108864};
  if(opts.fetchHook){let x=opts.fetchHook(url,options);if(x!==undefined)return x;}
  let body=JSON.stringify(value),n=0;
  return Promise.resolve({status:200,url,redirected:false,body:{getReader:()=>({read:async()=>n++?{done:true}:{done:false,value:new TextEncoder().encode(body)}})},json:async()=>value,text:async()=>body});
 }
 vm.runInContext(hook,ctx);
 const api=window.api;
 api.patchEcho((item,cb)=>{echoes.push(item.url);cb(opts.echoFail?503:200,opts.echoFail?'':'CrabServer 0.4.4');});
 api.patchScan((known,result,done)=>{scans++;timer(()=>done('unavailable'),0);return()=>{};});
 api.patchTvInput(()=>manualInputs++);
 api.init();
 function mount(){
  const root=makeNode({},[]);
  for(let info of Lampa.SettingsApi.getParam(COMP)){let name=info.param.name,row=makeNode({'data-name':name});let label=makeNode({},['settings-param__name']);label.textContent=info.field.name;row.appendChild(label);let desc=makeNode({},['settings-param__descr']);desc.textContent=info.field.description||'';row.appendChild(desc);rows[name]=row;if(info.onRender)info.onRender(row);root.appendChild(row)}
  selectedPlayer='settings_component';settings.send('open',{name:COMP,body:root});return root;
 }
 return {api,Lampa,state,rows,calls,echoes,focus,notices,mount,settings,storage:Storage,setLibrary:x=>libraryBody=x,getScans:()=>scans,getManual:()=>manualInputs,getPlugs:()=>plugs,getStored:()=>stored,getSaves:()=>saves};
}
let done=0;async function test(name,fn){await fn();done++;console.log('PASS '+name)}
(async()=>{
 await test('real SettingsApi registration: no old origin/autoscan toggle, default-on auto-update, opt-in smart/parser',async()=>{
   let e=fixture();let p=e.Lampa.SettingsApi.getParam(COMP),names=p.map(x=>x.param.name);
   assert(!names.includes('crabserver_lampa_origin'));assert(!names.includes('crabserver_discovery_auto'));
   assert.equal(p.find(x=>x.param.name==='crabserver_plugin_auto_link').param.default,true);assert(e.api.pluginLinkApproved());
   e.storage.set('crabserver_plugin_auto_link',false);assert.equal(e.api.pluginLinkApproved(),false);
   assert.equal(p.find(x=>x.param.name==='crabserver_smart_server').param.default,false);
   assert(p.find(x=>x.param.name==='crabserver_parser_auto_r31_button'));
   assert.equal(p.find(x=>x.param.name==='crabserver_smart_server').field.description,'Автоматически выбирает наиболее отзывчивый домашний сервер. Локальный сервер в приоритете.');
 });
 await test('startup verified saved server: no discovery, no address write; old opt-out key no longer determines startup',async()=>{
   let e=fixture({tv:true,state:{crabserver_discovery_auto:false,torrserver_url:B}});
   await wait(10);assert.equal(e.getScans(),0);assert.equal(e.state.torrserver_url,B);assert.equal(e.state.crabserver_discovery_started_at,undefined);
 });
 await test('startup failed saved endpoints: one discovery, no automatic IP modal; retry action retains MSX entry',async()=>{
   let e=fixture({tv:true,echoFail:true,state:{crabserver_discovery_auto:false,torrserver_url:B}});
   await wait(30);assert.equal(e.getScans(),1);assert.equal(e.getManual(),0);
   e.mount();assert.equal(e.rows.crabserver_discovery_run.hidden,false);
   assert.equal(e.rows.crabserver_discovery_run.querySelector('.settings-param__name').textContent,'Повторить поиск');
   e.Lampa.SettingsApi.getParam(COMP).find(x=>x.param.name==='crabserver_discovery_run').onChange();
   await wait(30);assert.equal(e.getScans(),2);assert.equal(e.getManual(),1);assert.equal(e.state.torrserver_url,B);
 });
 await test('status/hidden rows: available search hidden, manual chooser visible until smart success; diagnostics only inner',async()=>{
   let e=fixture();let root=e.mount();await wait(5);
   assert.equal(e.rows.crabserver_discovery_run.hidden,true);assert.equal(e.rows.crabserver_discovery_use.hidden,false);
   assert.equal(e.rows.crabserver_playback_diagnostics.hidden,false);
   e.storage.set('crabserver_smart_server',true);e.api.smartServerSettingChange(true);assert.equal(e.rows.crabserver_discovery_use.hidden,true);
   e.api.show('offline');assert.equal(e.rows.crabserver_discovery_run.hidden,false);assert.equal(e.rows.crabserver_discovery_use.hidden,false);
   e.storage.set('player_torrent','vimu');assert.equal(e.rows.crabserver_playback_diagnostics.hidden,true);
   e.storage.set('player_torrent','inner');assert.equal(e.rows.crabserver_playback_diagnostics.hidden,false);
   assert(e.rows.crabserver_discovery_run.classList.contains('selector'));await wait(5);assert(e.focus.some(x=>x[0]==='set'&&x[1]===true));
   assert(root.querySelector('[data-name="crabserver_check_header_run"]'));
 });
 await test('remote chooser hidden only on proven successful smart state, restored on manual selection or failure',async()=>{
   let e=fixture({state:{torrserver_url:B}});e.mount();
   e.storage.set('crabserver_smart_server',true);e.api.smartServerSettingChange(true);assert.equal(e.rows.crabserver_discovery_use.hidden,false);
   e.api.setSmartVerified();e.api.render();assert.equal(e.rows.crabserver_discovery_use.hidden,true);
   e.storage.set('torrserver_url',C);assert.equal(e.rows.crabserver_discovery_use.hidden,false);assert.equal(e.state.crabserver_smart_server,false);
 });
 await test('exact official server/TMDB anchors move only own row, once; ambiguity and absent anchors fallback',async()=>{
   for(const anchor of ['server','torrserver']){let e=fixture(),root=makeNode({},[]);for(let n of ['one',anchor,'other','tmdb','plugins',COMP])root.appendChild(makeNode({'data-component':n}));assert(e.api.placeOwnSettingsRow(root));assert.deepEqual(root.children.map(n=>n.attrs['data-component']),['one',anchor,COMP,'other','tmdb','plugins']);assert(e.api.placeOwnSettingsRow(root));assert.equal(root.children.length,6);}
   let e=fixture(),root=makeNode({},[]);for(let n of ['tmdb','server',COMP])root.appendChild(makeNode({'data-component':n}));assert.equal(e.api.placeOwnSettingsRow(root),false);assert.deepEqual(root.children.map(n=>n.attrs['data-component']),['tmdb','server',COMP]);root.appendChild(makeNode({'data-component':COMP}));assert.equal(e.api.placeOwnSettingsRow(root),false);
 });
 await test('library read-only bounded presence; empty hidden, nonempty named content not retained, active switch stale removed',async()=>{
   let e=fixture();e.mount();await e.api.refreshLibraryPresence();assert.equal(e.rows.crabserver_open_library.hidden,true);
   assert.equal(e.calls.filter(x=>x.url.endsWith('/torrents')).length,1);await e.api.refreshLibraryPresence();assert.equal(e.calls.filter(x=>x.url.endsWith('/torrents')).length,1);
   e.setLibrary([{hash:'a'.repeat(40),title:'local synthetic media'}]);e.storage.set('torrserver_url',B);assert.equal(e.rows.crabserver_open_library.hidden,true);
   e.api.show('online','CrabServer',B,'v0.4.4');await e.api.refreshLibraryPresence();assert.equal(e.rows.crabserver_open_library.hidden,false);
   let req=e.calls.filter(x=>x.url.endsWith('/torrents'));assert.equal(req.length,2);
   for(let r of req){assert.equal(r.options.method,'POST');assert.equal(r.options.body,'{"action":"list"}');assert.equal(r.options.credentials,'omit');assert.equal(r.options.redirect,'error');}
   e.storage.set('torrserver_auth',true);assert.equal(e.rows.crabserver_open_library.hidden,true);await e.api.refreshLibraryPresence();assert.equal(e.calls.filter(x=>x.url.endsWith('/torrents')).length,2);
 });
 await test('library request in flight cannot paint different active server; empty or malformed response hidden',async()=>{
   let unblock;
   let e=fixture({fetchHook:(u,o)=>u===A+'/torrents'?new Promise(r=>unblock=r):undefined});e.mount();await wait(5);
   e.storage.set('torrserver_url',B);assert.equal(e.rows.crabserver_open_library.hidden,true);
   let n=0;unblock({url:A+'/torrents',status:200,redirected:false,body:{getReader:()=>({read:async()=>n++?{done:true}:{done:false,value:new TextEncoder().encode(JSON.stringify([{hash:'a'.repeat(40)}]))}})}});await wait(10);
   assert.equal(e.rows.crabserver_open_library.hidden,true);
   e.setLibrary([{hash:'invalid'}]);e.api.show('online','CrabServer',B,'v0.4.4');await e.api.refreshLibraryPresence();assert.equal(e.rows.crabserver_open_library.hidden,true);
 });
 await test('metadata via unique enabled own Lampa Plugins.save only; foreign and manual names unchanged',async()=>{
   let e=fixture();assert.equal(e.api.brandInstalledPlugin(),'branded');let p=e.getPlugs();assert.equal(p[0].name,'CrabServer');assert.equal(p[0].author,'@phariqueee');assert.equal(p[1].name,'Keep me');assert.equal(p[1].author,'@foreign');assert.equal(e.getSaves(),1);
   assert.equal(e.api.brandInstalledPlugin(),'already-branded');assert.equal(e.getSaves(),1);
   e=fixture({plugs:[{url:URL_OWN,status:1,name:'My own alias',author:'@custom'}]});assert.equal(e.api.brandInstalledPlugin(),'already-branded');assert.equal(e.getSaves(),0);
   for(const plugs of [[{url:URL_OWN,status:0}],[{url:URL_OWN,status:1},{url:URL_OWN+'?foreign=1',status:1}],[{url:'https://foreign.invalid/c.js',status:1}]]){
     e=fixture({plugs});assert.equal(e.api.brandInstalledPlugin(),'ambiguous-or-unsupported');assert.equal(e.getSaves(),0);
   }
   e=fixture({failSave:true});assert.equal(e.api.brandInstalledPlugin(),'save-rolled-back');assert.equal(e.getPlugs()[0].name,undefined);assert.equal(e.getPlugs()[0].author,undefined);
 });
 await test('origin hidden as setting and exact runtime address included only in error instructions',()=>{let e=fixture();assert(e.api.originHelp().includes('https://example.test'));assert(e.api.originHelp().includes('разрешите точный адрес'));});
 console.log(done+' UI integration scenarios passed');
})().catch(err=>{console.error(err);process.exitCode=1;});

'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');const src=fs.readFileSync(__dirname+'/../crabserver-settings.js','utf8');const hook=src.replace('  tryStart(false);\n})();','  window.test={seedLibrary:()=>{libraryVerifiedUrl=activeLibraryServer();libraryVerifiedAt=Date.now();libraryPresence={key:libraryPresenceScope(),at:Date.now(),hasFiles:true}},openDirectCard,pairingSession,requireInternalClient,settingsParserMenu,localParserUrl,userParserUrl,userParserProfiles,autoParser,availableNativeSlot,parserProfiles,parserSelect,parserMenu,nativeRoute,addParserSwitcher,addLibraryButton,openLibrary,localMediaInfo,activeLibraryServer,show,toggleAutoParser,autoParserRequested,parserStatus,visibleParserProfiles,savedUserParserProfiles,parserSelectManual,selectedManualParser,scheduleAutoParser,stub:(fn)=>probe=fn};\n})();');assert.notEqual(hook,src);
function env(opt={}){const calls=[],route=[],writes=[],notices=[],menus=[],probes=[],refreshes=[],buttons=[];const state={torrserver_use_link:'one',torrserver_url:'http://localhost:8090',internal_torrclient:true,parser_use:true,parser_torrent_type:'jackett',parser_use_link:'one',jackett_url:'127.0.0.1:9117',jackett_url_two:'192.168.0.9:9117',...opt.state};let card={component:'full'},controllerName='content';const root={find:(sel)=>sel==='.view--crabserver-library'?{length:buttons.length}:sel==='.full-start-new__buttons'?{length:1,first(){return this},append(btn){buttons.push(btn)},prepend(btn){buttons.unshift(btn)}}:{length:0,first(){return this}}};const doc={createElement:()=>({className:'',style:{},textContent:''})};const window={location:{origin:opt.origin||'null'},lampa_settings:{torrents_use:!opt.noTorrents},document:doc,$:html=>({html,on:function(event,fn){this.callback=fn;this.event=event;return this;}})};const Lampa={Storage:{get:(k,d)=>k in state?state[k]:d,field:k=>state[k],set:(k,v)=>{writes.push([k,v]);state[k]=v}},Platform:{is:x=>Boolean(opt.android&&x==='android')},Component:{get:()=>()=>{}},Activity:{active:()=>card,push:x=>route.push(x),refresh:()=>refreshes.push(true)},Router:{call:(...args)=>route.push(args)},Select:{show:x=>menus.push(x)},Controller:{enabled:()=>({name:controllerName}),toggle(name){controllerName=name}},Noty:{show:x=>notices.push(x)}};const fetch=(url,options)=>{calls.push({url,options});if(opt.fetchHook){const result=opt.fetchHook(url,options);if(result)return result;}if(url.includes('/api/v2.0/')){if(opt.realFetch)return globalThis.fetch(url,options);return Promise.resolve({status:200,redirected:false,json:()=>Promise.resolve(opt.userProbe && opt.userProbe(url) || {Results:[]})})}return Promise.resolve({status:opt.blocked?403:200,redirected:false,json:()=>Promise.resolve({CacheSize:64})})};vm.runInNewContext(hook,{window,Lampa,TextDecoder,fetch,AbortController:opt.noAbort?undefined:AbortController,setTimeout,clearTimeout,console,URL});window.test.stub((url,cb)=>{probes.push(url);if(opt.probeHook)return opt.probeHook(url,cb,probes.length);cb(opt.echoFail?null:{kind:'CrabServer'})});return{api:window.test,window,Lampa,calls,route,writes,notices,menus,probes,refreshes,buttons,state,root,getCard:()=>card,setCard:x=>card=x};}
const tick=()=>new Promise(r=>setImmediate(r));const movie={id:123,title:'Sintel',original_title:'Sintel',genres:[]};let n=0;async function test(label,fn){await fn();n++;console.log('PASS '+label)}
(async()=>{
await test('accepts local host only; rejects public provider and URL credentials',()=>{let e=env();for(const u of ['127.0.0.1:9117','http://localhost:9117','http://192.168.0.9:9117','http://[::1]:9117'])assert(e.api.localParserUrl(u));for(const u of ['https://public.example','http://localhost.evil:9117','http://u:p@localhost:9117','http://127.0.0.1:9117/?apikey=key'])assert.equal(e.api.localParserUrl(u),'')});
await test('parser supports native local slots without exposing keys',()=>{let e=env({state:{jackett_key:'secret',jackett_url_two:'http://public.example:9117'}});let p=e.api.parserProfiles();assert.equal(p.length,1);assert.equal(p[0].slot,'one');assert(!JSON.stringify(p).includes('secret'));assert.equal(e.calls.length,0);assert.equal(e.writes.length,0)});
await test('cannot enable disabled native feature or search non-Jackett profile',()=>{for(const opts of [{noTorrents:true},{state:{parser_use:false}},{state:{parser_torrent_type:'other'}}]){let e=env(opts);assert.equal(e.api.parserProfiles().length,0);assert.equal(e.writes.length,0);}});
await test('card button opens active native profile directly after verification',async()=>{let e=env();e.api.addLibraryButton({type:'complite',body:e.root,data:{movie}});e.api.addLibraryButton({type:'complite',body:e.root,data:{movie}});assert.equal(e.buttons.length,1);assert(e.buttons[0].html.includes('Смотреть через CrabServer'));assert.equal(e.calls.length,0);assert.equal(e.writes.length,0);e.buttons[0].callback();await tick();assert.equal(e.menus.length,0);assert.equal(e.route[0].component,'torrents');});
await test('selected slot opens native list after verified same-device API; keys and URLs unchanged',async()=>{let e=env({state:{jackett_key:'secret'}});e.api.parserMenu(movie,e.getCard(),false);e.menus[0].onSelect(e.menus[0].items[1]);await tick();assert.equal(e.route[0].component,'torrents');assert.equal(e.route[0].search,'Sintel');assert.equal(e.route[0].crabserver_local_parser,true);assert.equal(e.state.parser_use_link,'two');assert.equal(e.state.torrents_sort,'Seeders');assert(e.calls[0].options.credentials==='omit');assert.equal(e.state.jackett_key,'secret');assert(!e.writes.some(x=>x[0]==='jackett_key'||x[0]==='jackett_url'));});
await test('unverified or blocked CrabServer does not open list or update parser',async()=>{for(const opts of [{blocked:true},{echoFail:true}]){let e=env(opts);e.api.parserMenu(movie,e.getCard(),false);e.menus[0].onSelect(e.menus[0].items[0]);await tick();assert.equal(e.route.length,0);assert.equal(e.writes.length,0);}});
await test('public source never appears or opens from this module',async()=>{let e=env({state:{jackett_url:'https://public.example',jackett_url_two:'http://public2.example'}});e.api.parserMenu(movie,e.getCard(),false);assert.deepEqual(Array.from(e.menus[0].items,x=>x.value),['help']);assert.equal(e.route.length,0);assert.equal(e.writes.length,0);});
await test('when source changes before confirmation it is not selected',async()=>{let e=env();e.api.parserMenu(movie,e.getCard(),false);e.state.jackett_url='https://public.example';e.menus[0].onSelect(e.menus[0].items[0]);await tick();assert.equal(e.route.length,0);assert.equal(e.writes.length,0);});
await test('inside native list switch refreshes and preserves card and server',async()=>{let e=env();e.setCard({component:'torrents',crabserver_local_parser:true,movie});e.api.parserMenu(movie,e.getCard(),true);e.menus[0].onSelect(e.menus[0].items[1]);await tick();assert.equal(e.refreshes.length,1);assert.equal(e.state.parser_use_link,'two');assert.equal(e.route.length,0);assert.equal(e.state.torrserver_url,'http://localhost:8090');});
await test('library remains available from the same button',async()=>{let e=env();e.api.seedLibrary();e.api.parserMenu(movie,e.getCard(),false);await tick();const library=e.menus[0].items.find(x=>x.value==='library');assert.ok(library);e.menus[0].onSelect(library);await tick();assert.equal(e.route[0][0],'mytorrents');assert.equal(e.writes.length,0)});
await test('Android external mode stays untouched',()=>{let e=env({android:true,state:{internal_torrclient:false}});e.api.parserMenu(movie,e.getCard(),false);assert.equal(e.menus.length,0);assert.equal(e.probes.length,0);assert.equal(e.writes.length,0);});
await test('native filter switch button appears once for owned screen',()=>{let e=env(),filterButtons=[];let filter={length:1,first(){return this},find(){return {length:filterButtons.length}},append(x){filterButtons.push(x)}};let card={component:'torrents',crabserver_local_parser:true,movie,activity:{render:()=>({find:()=>filter})}};e.setCard(card);e.api.addParserSwitcher({component:'torrents',type:'start'});e.api.addParserSwitcher({component:'torrents',type:'start'});assert.equal(filterButtons.length,1);assert(filterButtons[0].html.includes('Парсер'));});
await test('MediaInfo filename and actual single-file metadata, no duplicate',()=>{let e=env(),nodes=[],row={nodeType:1,querySelector:q=>q==='.crab-local-mediainfo'&&nodes.length?nodes[0]:null,appendChild:x=>nodes.push(x)};let v={path:'Sample_2160p_HEVC_HDR.mkv'};e.api.localMediaInfo({type:'render',element:v,items:[v],item:[row]});e.api.localMediaInfo({type:'render',element:v,items:[v],item:[row]});assert.equal(nodes.length,1);assert.equal(nodes[0].textContent,'По имени файла: 2160p/4K · HEVC · HDR');nodes.length=0;v.ffprobe={streams:[{codec_type:'video',codec_name:'hevc',width:3840,height:2160},{codec_type:'audio',codec_name:'aac',channels:6,tags:{language:'eng'}}]};e.api.localMediaInfo({type:'render',element:v,items:[v],item:[row]});assert(nodes[0].textContent.includes('3840×2160'));assert(nodes[0].textContent.includes('AAC · 6 кан. · ENG'));nodes.length=0;e.api.localMediaInfo({type:'render',element:v,items:[v,{}],item:[row]});assert(nodes[0].textContent.startsWith('По имени'));assert.equal(e.calls.length,0);});
await test('MediaInfo opt-out and no nonvideo badge',()=>{let e=env(),nodes=[],row={nodeType:1,querySelector:()=>null,appendChild:x=>nodes.push(x)};e.api.localMediaInfo({type:'render',element:{path:'audio.flac'},items:[{}],item:[row]});assert.equal(nodes.length,0);e.state.crabserver_local_mediainfo=false;e.api.localMediaInfo({type:'render',element:{path:'x.4k.mkv'},items:[{}],item:[row]});assert.equal(nodes.length,0);});
await test('user config URLs are blank by default; reject credentials, fragments and public HTTP',()=>{let e=env();assert.equal(e.api.userParserProfiles().length,0);for(const url of ['https://example.org','http://127.0.0.1:9117'])assert(e.api.userParserUrl(url));for(const url of ['http://example.org','https://u:p@example.org','https://example.org/?apikey=1','https://example.org/#x'])assert(!e.api.userParserUrl(url));});
await test('four URL fields deduplicate and never add defaults or invoke network',()=>{let e=env({state:{crabserver_parser_url_1:'https://example.org',crabserver_parser_url_2:'https://example.org/',crabserver_parser_url_3:'https://another.example',crabserver_parser_url_4:'http://192.168.1.1:9117'}});assert.equal(e.api.userParserProfiles().length,3);assert.equal(e.calls.length,0);assert.equal(e.writes.length,0)});
await test('manual custom selection writes empty native slot, never overwrites existing API key',()=>{let e=env({state:{jackett_key:'secret',jackett_url_two:'',crabserver_parser_url_1:'https://example.org'}});let p=e.api.userParserProfiles()[0];assert(e.api.parserSelect(p));assert.equal(e.state.jackett_url_two,'https://example.org');assert.equal(e.state.parser_use_link,'two');assert.equal(e.state.jackett_key,'secret');assert(!e.writes.some(x=>x[0].includes('key')));});
await test('an occupied native slot and API key are never replaced',()=>{let e=env({state:{jackett_key:'secret',jackett_key_two:'another',crabserver_parser_url_1:'https://example.org'}});assert.equal(e.api.parserSelect(e.api.userParserProfiles()[0]),false);assert.equal(e.writes.length,0)});
await test('plugin-owned slot can change; manual edits remove ownership',()=>{let e=env({state:{jackett_url_two:'',crabserver_parser_url_1:'https://example.org',crabserver_parser_url_2:'https://another.example'}});let ps=e.api.userParserProfiles();assert(e.api.parserSelect(ps[0]));assert(e.api.parserSelect(ps[1]));assert.equal(e.state.jackett_url_two,'https://another.example');e.state.jackett_url_two='https://different.example';assert.equal(e.api.parserSelect(ps[0]),false)});
await test('auto skips incompatible JSON and uses only a manually configured compatible URL',async()=>{let e=env({state:{jackett_url_two:'',crabserver_parser_url_1:'https://example.org',crabserver_parser_url_2:'https://another.example'},userProbe:u=>u.includes('example.org')?{error:'not Jackett'}:{Results:[]}});let p; e.api.autoParser(x=>p=x);await tick();assert.equal(p.url,'https://another.example');assert(e.api.parserSelect(p));assert.equal(e.state.jackett_url_two,p.url);assert.equal(e.calls.length,2);assert(e.calls.every(c=>c.options.credentials==='omit'&&c.options.redirect==='error'&&c.url.includes('crabserver-connectivity-check')));});
await test('auto does not touch settings when no compatible parser responds',async()=>{let e=env({state:{jackett_url_two:'',crabserver_parser_url_1:'https://example.org'},userProbe:()=>({error:'offline'})});let p;e.api.autoParser(x=>p=x);await tick();assert.equal(p,undefined);assert.equal(e.writes.length,0);});
await test('auto does not run if native parser disabled',()=>{let e=env({state:{parser_use:false,jackett_url_two:'',crabserver_parser_url_1:'https://example.org'}});e.api.autoParser(()=>assert.fail('unexpected'));assert.equal(e.calls.length,0);assert.equal(e.writes.length,0)});
await test('real HTTP mock endpoints: invalid response excluded, valid empty Jackett result accepted',async()=>{const http=require('node:http');const servers=[];async function start(body){const srv=http.createServer((req,res)=>{assert(req.url.includes('crabserver-connectivity-check'));res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(body));});servers.push(srv);await new Promise((resolve,reject)=>{srv.once('error',reject);srv.listen(0,'127.0.0.1',resolve)});return 'http://127.0.0.1:'+srv.address().port;}try{let invalid=await start({error:'incompatible'}),valid=await start({Results:[]});let e=env({realFetch:true,state:{jackett_url_two:'',crabserver_parser_url_1:invalid,crabserver_parser_url_2:valid}});let selected=await Promise.race([new Promise(resolve=>e.api.autoParser(resolve)),new Promise((_,reject)=>{let id=setTimeout(()=>reject(new Error('auto timed out')),4000);id.unref()})]);assert.equal(selected.url,valid);assert(e.api.parserSelect(selected));assert.equal(e.state.jackett_url_two,valid);}finally{for(const srv of servers){srv.closeAllConnections();await new Promise(resolve=>srv.close(resolve))}}});
await test('standard settings menu lists saved addresses, selects and writes native field explicitly',()=>{let e=env({state:{jackett_url_two:'',crabserver_parser_url_1:'https://example.org'}});e.api.settingsParserMenu();let m=e.menus[0];assert(m.items.some(x=>x.value==='auto'));assert.equal(e.calls.length,0);assert.equal(e.writes.length,0);m.onSelect(m.items.find(x=>x.title==='Мой парсер 1'));assert.equal(e.state.jackett_url_two,'https://example.org');assert.equal(e.state.parser_use_link,'two');});
await test('pairing validates loopback companion response and private LAN origin',()=>{let e=env();let good={protocol:1,slot:2,url:'http://192.168.0.212:45999/',code:'01234567',ticket:'0123456789abcdef0123456789abcdef'};assert.equal(e.api.pairingSession(good,2).url,good.url);for(let data of [{...good,url:'https://remote.example/'},{...good,url:'http://127.0.0.1:8090/'},{...good,url:'http://192.168.0.212:45999/evil/'},{...good,ticket:'x'},{...good,slot:1},{...good,code:'abc'}])assert(!e.api.pairingSession(data,2));assert.equal(e.writes.length,0);});
await test('native mode rechecked immediately before route: no mutation when disabled',()=>{let e=env({android:true,state:{internal_torrclient:false}});e.api.nativeRoute(movie,e.api.parserProfiles()[0]);assert.equal(e.route.length,0);assert.equal(e.writes.length,0);assert(e.notices[0].includes('Встроенный клиент'));});
await test('one click with four configured sources chooses fastest compatible real HTTP response and skips the menu',async()=>{const http=require('node:http'),servers=[];let hits=[];async function start(label,delay,body){let srv=http.createServer((req,res)=>{hits.push(label);assert(req.url.includes('crabserver-connectivity-check'));setTimeout(()=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(body))},delay)});servers.push(srv);await new Promise(r=>srv.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+srv.address().port;}try{let [a,b,c,d]=await Promise.all([start('slow',220,{Results:[]}),start('invalid',5,{error:'incompatible'}),start('fast',35,{Results:[]}),start('medium',100,{Results:[]})]);let e=env({realFetch:true,state:{jackett_url_two:'',crabserver_parser_url_1:a,crabserver_parser_url_2:b,crabserver_parser_url_3:c,crabserver_parser_url_4:d}});e.api.openDirectCard(movie,e.getCard());await new Promise(r=>setTimeout(r,450));assert.equal(hits.length,4);assert.equal(e.menus.length,0);assert.equal(e.route.length,1);assert.equal(e.state.jackett_url_two,c);assert.equal(e.route[0].search,'Sintel');assert(e.calls.every(x=>x.url.includes('/settings')||x.url.includes('crabserver-connectivity-check')));}finally{for(let s of servers){s.closeAllConnections();await new Promise(r=>s.close(r))}}});
await test('no compatible auto response opens fallback menu with no native writes',async()=>{let e=env({state:{jackett_url_two:'',crabserver_parser_url_1:'https://example.org'},userProbe:()=>({bad:true})});e.api.openDirectCard(movie,e.getCard());await tick();assert.equal(e.route.length,0);assert.equal(e.menus.length,1);assert.equal(e.writes.length,0);});
await test('leaving card prevents automatic navigation and storage changes',async()=>{let e=env({state:{jackett_url_two:'',crabserver_parser_url_1:'https://example.org'}});e.api.openDirectCard(movie,e.getCard());e.setCard({component:'main'});await tick();assert.equal(e.route.length,0);assert.equal(e.writes.length,0);});
await test('Huawei disabled parser explains why saved addresses hidden without changing settings',()=>{let e=env({android:true,state:{parser_use:false,crabserver_parser_url_1:'http://192.168.0.9:9117',jackett_url:'',jackett_url_two:''}});e.api.parserMenu(movie,e.getCard(),false);let help=e.menus[0].items.find(i=>i.value==='help');assert.equal(help.title,'Парсер недоступен');assert(help.subtitle.includes('Использовать парсер'));assert(help.subtitle.includes('не удалены'));e.menus[0].onSelect(help);assert(e.notices[0].includes('Использовать парсер'));assert.equal(e.writes.length,0);assert.equal(e.calls.length,0);e.state.parser_use=true;assert.equal(e.api.parserProfiles().length,1);e.api.parserMenu(movie,e.getCard(),false);assert(e.menus[1].items.some(i=>i.title==='Мой парсер 1'));assert.equal(e.state.crabserver_parser_url_1,'http://192.168.0.9:9117');});
await test('unsupported parser kind or shell shows an accurate notice without enabling flags',()=>{for(const opts of [{state:{parser_torrent_type:'other'},message:'тип Jackett'},{noTorrents:true,message:'поиск раздач недоступен'}]){let e=env(opts);e.api.parserMenu(movie,e.getCard(),false);assert(e.menus[0].items.find(i=>i.value==='help').subtitle.includes(opts.message));e.api.settingsParserMenu();assert(e.notices[0].includes(opts.message));assert.equal(e.writes.length,0);assert.equal(e.calls.length,0)}});

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const response=(body,ms=0)=>new Promise(resolve=>setTimeout(()=>resolve({status:200,redirected:false,json:()=>Promise.resolve(body)}),ms));
const autoState=(extra={})=>({jackett_url:'',jackett_url_two:'',crabserver_parser_url_1:'http://192.168.0.5:9117',crabserver_parser_url_2:'http://192.168.0.6:9117',crabserver_parser_auto_r31:true,...extra});
const online=e=>e.api.show('online','CrabServer','http://localhost:8090');
await test('R31 saved personal addresses remain visible while stock consent disabled; no network or flag changes',()=>{
 let e=env({state:autoState({parser_use:false})});
 e.api.settingsParserMenu();let m=e.menus[0];
 assert(m.items.some(x=>x.title==='Мой парсер 1' && x.subtitle.includes('Не проверен')));
 assert(m.items.some(x=>x.title==='Мой парсер 2'));
 m.onSelect(m.items.find(x=>x.title==='Мой парсер 1'));
 assert(e.notices.some(x=>x.includes('Использовать парсер')));
 online(e);assert.equal(e.calls.length,0);assert.equal(e.writes.length,0);
});
await test('R31 background defaults off; opt-in is explicit and never accepts native consent',async()=>{
 let e=env({state:autoState({parser_use:false,crabserver_parser_auto_r31:false})});
 assert.equal(e.api.autoParserRequested(),false);online(e);await sleep(20);assert.equal(e.calls.length,0);
 e.api.toggleAutoParser();assert.equal(e.writes.length,0);e.menus[0].onSelect(e.menus[0].items.find(x=>x.value==='no'));assert.equal(e.writes.length,0);
 e.api.toggleAutoParser();e.menus[1].onSelect(e.menus[1].items.find(x=>x.value==='yes'));assert.equal(e.state.crabserver_parser_auto_r31,true);
 assert.equal(e.state.parser_use,false);assert.equal(e.calls.length,0);assert(e.notices.some(x=>x.includes('Использовать парсер')));
 assert(!e.writes.some(x=>x[0]==='parser_use'||x[0]==='parser_torrent_type'));
});
await test('R31 green/red statuses are explicit, include measured ms, and do not request on render',async()=>{
 let e=env({state:autoState({crabserver_parser_auto_r31:false}),userProbe:u=>u.includes('0.5:')?{Results:[]}:{error:'bad'}});
 e.api.settingsParserMenu();let m=e.menus[0];assert.equal(e.calls.length,0);
 m.onSelect(m.items.find(x=>x.value==='check'));await sleep(30);
 let rows=e.menus[e.menus.length-1].items;
 assert(rows.find(x=>x.title==='Мой парсер 1').subtitle.includes('🟢 Доступен'));
 assert(/\d+ мс/.test(rows.find(x=>x.title==='Мой парсер 1').subtitle));
 assert(rows.find(x=>x.title==='Мой парсер 2').subtitle.includes('🔴 Ответ не подтверждён'));
 assert.equal(e.calls.filter(c=>c.url.includes('connectivity-check')).length,2);
 assert(e.calls.every(c=>c.options.credentials==='omit'&&c.options.redirect==='error'));
 assert.equal(e.writes.length,0);
});
await test('R31 confirmed active CrabServer authorizes background fastest compatible selection, no sorting or consent change',async()=>{
 let e=env({state:autoState({torrents_sort:'Title'}),fetchHook:u=>u.includes('connectivity-check')?response({Results:[]},u.includes('0.5:')?80:8):null});
 online(e);await sleep(130);
 assert.equal(e.probes.length,2,'server verified before and after parser requests');
 assert.equal(e.state.jackett_url,'http://192.168.0.6:9117');
 assert.equal(e.state.torrents_sort,'Title');
 assert.equal(e.state.parser_use,true);assert.equal(e.route.length,0);
 assert.equal(e.calls.filter(c=>c.url.includes('connectivity-check')).length,2);
 assert(!e.writes.some(x=>['parser_use','parser_torrent_type','jackett_key','jackett_key_two','torrents_sort'].includes(x[0])));
 let count=e.calls.length;online(e);await sleep(20);assert.equal(e.calls.length,count,'no repeated checks on same confirmed connection');
});
await test('R41 background never runs on unknown or interactive controller, even when opted in',async()=>{
 for(const name of [undefined,'settings','settings_component','select','keybord','keyboard_bar','modal','future-unknown']){let e=env({state:autoState()});if(name===undefined)delete e.Lampa.Controller.enabled;else e.Lampa.Controller.enabled=()=>({name});online(e);await sleep(20);assert.equal(e.calls.length,0);assert.equal(e.writes.length,0);assert.equal(e.probes.length,0);}
});
await test('R31 background respects unowned native profile and all existing keys',async()=>{
 for(const extra of [{jackett_url:'http://192.168.0.9:9117'},{jackett_key:'secret'}, {jackett_url:'http://192.168.0.9:9117',jackett_key:'secret'}]){
  let e=env({state:autoState(extra)});online(e);await sleep(20);assert.equal(e.calls.length,0);assert.equal(e.writes.length,0);
 }
});
await test('R31 explicit manual choice disables background and remains selected on later card action',async()=>{
 let e=env({state:autoState()});
 e.api.settingsParserMenu();let m=e.menus[0];m.onSelect(m.items.find(x=>x.title==='Мой парсер 2'));
 assert.equal(e.state.crabserver_parser_auto_r31,false);assert.equal(e.state.jackett_url,'http://192.168.0.6:9117');
 assert.equal(e.api.selectedManualParser().url,'http://192.168.0.6:9117');
 e.api.openDirectCard(movie,e.getCard());await sleep(25);
 assert.equal(e.route.length,1);assert.equal(e.state.jackett_url,'http://192.168.0.6:9117');
 assert.equal(e.calls.filter(c=>c.url.includes('connectivity-check')).length,0);
});
await test('R31 no duplicate rows for the plugin-owned native alias',()=>{
 let e=env({state:autoState()});assert(e.api.parserSelectManual(e.api.savedUserParserProfiles()[0]));
 let rows=e.api.visibleParserProfiles();assert.equal(rows.length,2);assert.equal(rows.filter(x=>x.url==='http://192.168.0.5:9117').length,1);
});
await test('R31 no background API traffic without confirmed active CrabServer (offline/found/TorrServer/other server)',async()=>{
 for(const state of [['offline','CrabServer','http://localhost:8090'],['found','CrabServer','http://localhost:8090'],['online','TorrServer','http://localhost:8090'],['online','CrabServer','http://192.168.0.9:8090']]){
 let e=env({state:autoState()});e.api.show(...state);await sleep(15);assert.equal(e.calls.length,0);assert.equal(e.writes.length,0);
 }
});
await test('R31 second server verification failure suppresses writes after parser results',async()=>{
 let e=env({state:autoState(),probeHook:(url,cb,count)=>cb(count===1?{kind:'CrabServer'}:null)});online(e);await sleep(30);assert.equal(e.probes.length,2);assert.equal(e.writes.length,0);
});
await test('R31 stale active server change, consent withdrawal, profile edit and user manual selection all suppress auto writes',async()=>{
 const actions=[e=>e.state.torrserver_url='http://127.0.0.1:8090',e=>e.state.parser_use=false,e=>e.state.crabserver_parser_auto_r31=false,e=>e.state.crabserver_parser_url_1='http://192.168.0.8:9117',e=>e.state.jackett_url='http://192.168.0.8:9117'];
 for(const mutate of actions){
 let e=env({state:autoState(),fetchHook:u=>u.includes('connectivity-check')?response({Results:[]},45):null});
 online(e);await sleep(10);mutate(e);await sleep(65);assert.equal(e.writes.length,0);
 }
});
await test('R31 hidden or playing/torrent-list device receives no background probes',async()=>{
 for(const change of [e=>e.window.document.hidden=true,e=>e.Lampa.Player={opened:()=>true},e=>e.setCard({component:'torrents'})]){
 let e=env({state:autoState()});change(e);online(e);await sleep(15);assert.equal(e.calls.length,0);assert.equal(e.writes.length,0);
 }
});
await test('R31 older WebView missing AbortController is manual-only; no false green and no network',async()=>{
 let e=env({state:autoState(),noAbort:true});online(e);await sleep(20);assert.equal(e.calls.length,0);assert.equal(e.writes.length,0);
 e.api.autoParser(()=>assert.fail('unexpected'));assert(e.notices.some(t=>t.includes('безопасно измерить')));
 assert(e.api.parserStatus(e.api.savedUserParserProfiles()[0]).includes('Не проверен'));
});
await test('R31 stock native permission flags are never set by plugin source',()=>{
 assert(!/Storage\.set\(\s*['"]parser_use['"]/.test(src));
 assert(!/Storage\.set\(\s*['"]parser_torrent_type['"]/.test(src));
});

await test('R31 colored dot rendered by official onDraw without requiring emoji font, safe plain URL and text',async()=>{
 let e=env({state:autoState({crabserver_parser_auto_r31:false}),userProbe:u=>u.includes('0.5:')?{Results:[]}:{error:'bad'}});
 e.api.settingsParserMenu();let m=e.menus[0];m.onSelect(m.items.find(x=>x.value==='check'));await sleep(30);
 let rows=e.menus[e.menus.length-1].items;
 for(const [name,colour] of [['Мой парсер 1','#25c768'],['Мой парсер 2','#ed4545']]){
  let children=[],sub={ownerDocument:{createElement:()=>({style:{},textContent:''})},appendChild:n=>children.push(n),textContent:''};
  rows.find(x=>x.title===name).onDraw({nodeType:1,querySelector:()=>sub});
  assert.equal(children[0].style.color,colour);assert.equal(children[0].textContent,'● ');assert(!children[1].textContent.includes('🟢'));assert(sub.textContent.includes('http://192.168.'));
 }
});

await test('R31 long addresses wrap without modifying stored URL; older Select has display-only line breaks',()=>{
 const long='http://192.168.10.203:9117/'+('long_parser_address_for_test_'.repeat(7));
 let e=env({state:autoState({crabserver_parser_auto_r31:false,crabserver_parser_url_3:long})});
 e.api.settingsParserMenu();let row=e.menus[0].items.find(x=>x.title==='Мой парсер 3');assert(row.subtitle.includes('\u200b'));assert(row.subtitle.replace(/\u200b/g,'').includes(long));
 let children=[],sub={style:{},ownerDocument:{createElement:()=>({style:{},textContent:''})},appendChild:n=>children.push(n),textContent:''};
 row.onDraw({nodeType:1,querySelector:()=>sub});assert.equal(sub.style.overflowWrap,'anywhere');assert.equal(sub.style.wordBreak,'break-word');assert.equal(children[2].textContent,long);assert.equal(children[2].title,long);assert.equal(children[2].style.textOverflow,'ellipsis');assert.equal(e.state.crabserver_parser_url_3,long);assert.equal(e.writes.length,0);
});
console.log(n+' tests passed')})().catch(err=>{console.error(err);process.exitCode=1;});


// R35 tests run with the existing required regression job.
for (const fixture of ["test-connection-integrated.cjs", "test-journal.cjs", "test-playback-journal.cjs", "test-card-button.cjs"]) require("node:child_process").execFileSync(process.execPath,[require("node:path").join(__dirname,"r35",fixture)],{stdio:"inherit"});

// R36 selected-server, compatibility and own-node regressions.
for (const fixture of ["test-lifecycle.cjs", "test-stage2.cjs", "test-stage3-quality.cjs", "test-stage3-cardinfo.cjs", "test-stage3-singleton.cjs"]) require("node:child_process").execFileSync(process.execPath,[require("node:path").join(__dirname,"r36",fixture)],{stdio:"inherit"});

// R37 remote-mode, downlevel equivalence and exact QR wording regressions.
for (const fixture of ["test-remote.cjs", "test-legacy-equivalence.cjs", "test-legacy-startup.cjs", "verify-ui-diff.cjs", "test-profile-transfer.cjs"]) require("node:child_process").execFileSync(process.execPath,[require("node:path").join(__dirname,"r37",fixture)],{stdio:"inherit"});

// R38 settings ordering and deterministic ES5 source reconstruction.
for (const fixture of ["test-settings-order.cjs", "test-rebuild.cjs"]) require("node:child_process").execFileSync(process.execPath,[require("node:path").join(__dirname,"r38",fixture)],{stdio:"inherit"});

// R39 exact current remote, smart status, settings and deterministic rebuild.
for (const fixture of ["test-remote.cjs","test-smart-row.cjs","test-settings-order.cjs","test-rebuild.cjs"]) require("node:child_process").execFileSync(process.execPath,[require("node:path").join(__dirname,"r39",fixture)],{stdio:"inherit"});

// R40 exact visual A and migration.
for (const fixture of ["test-rebuild.cjs","test-migration.cjs"]) require("node:child_process").execFileSync(process.execPath,[require("node:path").join(__dirname,"r40",fixture)],{stdio:"inherit"});

// R41 checks the live release settings and updater against deterministically reconstructed exact R40.
for (const fixture of ["test-settings-order.cjs","test-updater.cjs"]) require("node:child_process").execFileSync(process.execPath,[require("node:path").join(__dirname,"r41",fixture)],{stdio:"inherit"});

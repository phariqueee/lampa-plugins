'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const source=fs.readFileSync(__dirname+'/../../c.js','utf8');
const hook=source.replace('  tryStart(false);\n})();',`  check=function(){};
  syncAppSelection=function(){};
  checkPluginVersion=function(){};
  reportLampaOrigin=function(cb){if(cb)cb(true);};
  installR27Failover=function(){};
  installPlaybackDiagnostics=function(){};
  installPreloadVisual=function(){};
  qualitySettings=function(){};
  cardInfoSettings=function(){};
  window.profileTest={init,transferQrGeometry,transferQrBox,remoteParserMenu,profileQrSvg,profileRenderQr,patchQr:function(f){var old=profileRenderQr;profileRenderQr=function(box,payload){f(payload);return old(box,payload);};},profileOrigin,profileStoredOrigin,encodeProfile,decodeProfile,profileSnapshot,profileFromSnapshot,profileImportPlan,applyProfilePlan,profileSession,profileRequest,profileTransferMenu};
  init();
})();`);
assert.notEqual(hook,source);
const pin='01234567',ticket='0123456789abcdef0123456789abcdef';
const P='CS1.101.'+Buffer.from('https://example.test').toString('hex')+'.-.'+Buffer.from('http://192.168.10.3:9117').toString('hex')+'.-';
const flags=['crabserver_library_button','crabserver_local_mediainfo','crabserver_card_type_info'];
const key=i=>'crabserver_parser_url_'+i;
const protectedState={
  torrserver_url:'http://192.168.1.4:8090',torrserver_url_two:'http://192.168.1.7:8090',
  torrserver_use_link:'two',torrserver_login:'LOGIN_DO_NOT_EXPORT',torrserver_password:'PASSWORD_DO_NOT_EXPORT',
  torrserver_auth:true,player:'android',player_torrent:'android',crabserver_failover_auto:true,
  crabserver_discovery_auto:true,crabserver_smart_server:true,crabserver_smart_server_expected:'v1:'+JSON.stringify(['http://192.168.1.4:8090','http://192.168.1.7:8090','two',true]),
  crabserver_plugin_link_auto:true,parser_use:true,parser_torrent_type:'jackett',parser_use_link:'two',
  jackett_url:'http://192.168.1.8:9117',jackett_key:'API_KEY_DO_NOT_EXPORT',
  jackett_url_two:'http://192.168.1.9:9117',jackett_key_two:'OTHER_API_KEY_DO_NOT_EXPORT',
  crabserver_parser_owned_slot:{slot:'two',url:'http://192.168.1.9:9117'},
  crabserver_parser_manual_r31:{slot:'custom0',url:'http://192.168.1.9:9117'},
  crabserver_bandwidth_measurement:{mbps:50},crabserver_bandwidth_mbps:0,
  crabserver_parser_auto_r31:false,crabserver_card_quality:false
};
function fakeElement(html) {
  const subs=[],finds=new Map(),children=[null,null];
  return {html,_text:'',_value:'',subs,finds,children:()=>({eq:i=>children[i]||(children[i]=fakeElement(''))}),
    text(v){if(arguments.length){this._text=String(v);return this;}return this._text;},
    val(v){if(arguments.length){this._value=String(v);return this;}return this._value;},
    append(v){subs.push(v);return this;},
    find(q){if(!finds.has(q))finds.set(q,fakeElement(q));return finds.get(q);},
    css(){return this;},all(){return [html,this._text,this._value,...subs.map(x=>x.all()),...children.filter(Boolean).map(x=>x.all()),...Array.from(finds.values()).map(x=>x.all())].join(' ');}
  };
}
function env(opt={}){
  const state={...protectedState,...opt.state},initial=JSON.stringify(protectedState),writes=[],gets=[],menus=[],modals=[],notices=[],params=[],calls=[],qrs=[],inputs=[],external=[],listeners=new Map(),timers=new Map();
  let activeModal=null,activeMenu=null,nextTimer=1,now=10000,playing=false,mode=null,exported=null,pending=null,pollExpired=false,confirmState='approved',held=null,delivered=false,failWrite=false;
  const doc={hidden:false,
    addEventListener(event,fn){if(!listeners.has(event))listeners.set(event,new Set());listeners.get(event).add(fn);},
    removeEventListener(event,fn){if(listeners.has(event))listeners.get(event).delete(fn);},
    fire(event){for(const fn of Array.from(listeners.get(event)||[]))fn();}
  };
  const window={innerWidth:opt.width||960,innerHeight:opt.height||540,document:doc,$:fakeElement,location:{origin:'null'},lampa_settings:{}};
  const timer=(fn,ms)=>{const id=nextTimer++;timers.set(id,{fn,at:now+ms});return id;};
  const cancel=id=>timers.delete(id);
  function deliver(url,cb,body,override={}){
    cb({currentUrl:url,body:JSON.stringify(body),...override});
  }
  function Request(){this.timeout=()=>{};this.clear=()=>{};this.native=(url,cb,fail,body,options)=>{
    calls.push({url,options});
    assert(/^http:\/\/127\.0\.0\.1:8091\/(profile|pair)\//.test(url));
    const path=url.slice('http://127.0.0.1:8091'.length);
    if(path==='/pair/start/4'){if(opt.pairError)return fail(opt.pairError==='404'?{status:404}:{});deliver(url,cb,{protocol:1,slot:4,ttlSeconds:300,url:'http://192.168.10.7:43000/',code:pin,ticket});return;}
    if(path==='/pair/poll/'+ticket){deliver(url,cb,opt.pairValues?{state:'received',slot:4,values:opt.pairValues}:{state:'waiting'});return;}
    if(path==='/pair/cancel/'+ticket){deliver(url,cb,{state:'cancelled'});return;}
    if(opt.overrideNative){return opt.overrideNative(path,url,cb,fail);}
    if(path==='/profile/start'||path.startsWith('/profile/export/')){
      mode=path==='/profile/start'?'import':'export';
      if(mode==='export')exported=path.slice('/profile/export/'.length);
      let result={protocol:1,mode,ttlSeconds:300,url:'http://192.168.10.7:43000/',code:pin,ticket};
      if(opt.unsupported)return fail();
      if(opt.holdStart){held=()=>deliver(url,cb,result);return;}
      if(opt.badSession)result={...result,...opt.badSession};
      deliver(url,cb,result,opt.badReply||{});return;
    }
    if(path==='/profile/poll/'+ticket){
      deliver(url,cb,pollExpired?{state:'expired'}:mode==='import'&&pending?{state:'received',profile:pending,remainingMs:298000}:mode==='export'&&delivered?{state:'sent'}:{state:'waiting'});return;
    }
    if(path==='/profile/confirm/'+ticket){if(opt.holdConfirm){held=()=>deliver(url,cb,{state:confirmState});return;}deliver(url,cb,{state:confirmState});return;}
    if(path==='/profile/cancel/'+ticket){deliver(url,cb,{state:'cancelled'});return;}
    assert.fail('Unexpected native route '+path);
  };}
  const Lampa={
    Reguest:Request,Platform:{is:x=>Boolean(opt.android!==false&&x==='android')},Player:{opened:()=>playing},
    Storage:{get(k,d){gets.push(k);return k in state?state[k]:d;},set(k,v){
      writes.push([k,v]);state[k]=v;if(failWrite&&k===key(3)){failWrite=false;throw new Error('injected write failure');}
    }},
    SettingsApi:{addComponent(){},addParam(p){params.push(p)}},
    Settings:{update(){}},Controller:{toggle(){}},
    Select:{show(m){menus.push(m);activeMenu=m;}},
    Modal:{open(m){modals.push(m);activeModal=m;},close(){activeModal=null;}},
    Input:{edit(options,cb){inputs.push({options,cb})}},
    Utils:opt.noNativeQr?{}:{qrcode(){assert.fail('profile QR must not depend on host API');}},
    Noty:{show(t){notices.push(t);}}
  };
  vm.runInNewContext(hook,{window,Lampa,AndroidJS:opt.android===false?undefined:{httpReq(){}},URL,Number,Array,JSON,
    performance:{now:()=>now},setTimeout:timer,clearTimeout:cancel,fetch:(...args)=>{external.push(args);throw new Error('unexpected external fetch');},console});
  timers.clear();writes.length=0;gets.length=0;calls.length=0;
  function advance(ms){const target=now+ms;let i=0;while(true){
    const e=Array.from(timers.entries()).sort((a,b)=>a[1].at-b[1].at)[0];
    if(!e||e[1].at>target)break;
    if(++i>1000)throw new Error('timer runaway');
    timers.delete(e[0]);now=Math.max(now,e[1].at);e[1].fn();
  }now=target;}
  function menu(value){assert(activeMenu);const item=activeMenu.items.find(x=>x.value===value);assert(item,'no menu: '+value);activeMenu.onSelect(item);}
  function modal(value){assert(activeModal,'no modal');const item=activeModal.buttons.find(x=>x.name===value);assert(item,'no modal button '+value);item.onSelect();}
  function open(){const p=params.find(x=>x.param.name==='crabserver_profile_transfer');assert(p);p.onChange();}
  const api=window.profileTest;api.patchQr(x=>qrs.push(x));
  return {api,window,state,initial,writes,gets,menus,modals,notices,params,calls,qrs,inputs,external,timers,doc,advance,open,menu,modal,
    activeMenu:()=>activeMenu,activeModal:()=>activeModal,exported:()=>exported,
    setPending:x=>pending=x,markDelivered:()=>delivered=true,expire:()=>pollExpired=true,confirmAs:x=>confirmState=x,setPlaying:x=>playing=x,
    release:()=>{const fn=held;held=null;fn();},jump:ms=>{now+=ms;},failWrite:()=>failWrite=true};
}
let n=0;
function test(name,fn){fn();n++;console.log('PASS '+name);}
function protectedUnchanged(e,overrides={}){
  const expected={...protectedState,...overrides};
  for(const [k,v] of Object.entries(expected))assert.deepEqual(e.state[k],v,k+' must be unchanged');
}
function readyImport(e,p=P){e.open();e.menu('import');assert(e.qrs[0].includes('?code='+pin));e.setPending(p);e.advance(1000);assert.equal(e.activeModal().title,'Применить профиль?');}
test('real settings registration has one transfer button and preserves existing parser QR entry',()=>{
  let e=env();assert.equal(e.params.filter(p=>p.param.name==='crabserver_profile_transfer').length,1);
  assert.equal(e.params.filter(p=>p.param.name==='crabserver_parser_remote_input').length,1);
  e.open();assert.equal(e.activeMenu().title,'Перенос настроек CrabServer');assert.equal(e.activeMenu().items.length,3);assert(!e.activeMenu().items.some(x=>x.value==='manual'));assert(!e.calls.length&&!e.writes.length);
});
test('all eight flag combinations round trip exactly; Java fixture byte-identical',()=>{
  let e=env();for(let i=0;i<8;i++){const b=i.toString(2).padStart(3,'0'),c='CS1.'+b+'.-.-.-.-';assert.equal(e.api.encodeProfile(e.api.decodeProfile(c)),c);}
  assert.equal(e.api.encodeProfile(e.api.decodeProfile(P)),P);
});
test('strict origin accept/reject parity including credentials, path/query, local device and malformed IP',()=>{
  let e=env();
  for(let good of ['https://example.test','https://parser.example:8443','http://10.1.1.8:9117','http://172.31.0.8','http://192.168.10.3:9117','https://192.168.1.2','https://1.2.3.4'])assert.equal(e.api.profileOrigin(good),good);
  for(let bad of ['https://u:p@example.test','https://example.test/api','https://example.test/','https://example.test?api_key=SECRET','https://example.test#x','http://example.test','ftp://example.test','https://127.0.0.1','http://127.0.0.1:9117','https://localhost','https://0.0.0.0','https://169.254.1.2','https://255.255.255.255','https://[::1]','http://172.32.0.8','http://192.168.10.300','http://192.168.01.8','https://example.test:0','https://example.test:65536','https://example.test:443','https://EXAMPLE.test','https://x..test','https://-x.test','https://example.test%2Fevil','https://exämple.test','https://evil.test<svg>','https://example.test\n'])assert.equal(e.api.profileOrigin(bad),'',bad);
});
test('reject malformed profile, extra field, unsafe encoded origin, duplicates and over-limit',()=>{
  let e=env();for(let bad of ['CS1.110.-.-.-','CS1.110.-.-.-.-.-','CS2.110.-.-.-.-','CS1.112.-.-.-.-','CS1.110.a.-.-.-','CS1.110.aa.-.-.-','CS1.110.3C.-.-.-','CS1.110.'+Buffer.from('https://example.test/path?key=SECRET').toString('hex')+'.-.-.-','CS1.110.'+Buffer.from('https://example.test').toString('hex')+'.'+Buffer.from('https://example.test').toString('hex')+'.-.-','CS1.110.'+'a'.repeat(402)+'.-.-.-','CS1.101.-.-.-.-\n'])assert.equal(e.api.decodeProfile(bad),null,bad.slice(0,35));
});
test('export defaults to visual flags only; no address, credential reads or writes before confirmation',()=>{
  let e=env({state:{[flags[0]]:false,[flags[2]]:false,[key(1)]:'https://example.test',[key(2)]:'https://example.test/KEY_DO_NOT_EXPORT'}});
  e.open();e.menu('export');assert(e.activeModal().html.all().includes('Не включены'));assert(!e.activeModal().html.all().includes('example.test'));
  assert(!e.calls.length&&!e.writes.length);assert(!e.gets.some(k=>k.includes('jackett_key')||k.includes('password')));
  e.modal('Продолжить');assert.equal(e.exported(),'CS1.010.-.-.-.-');assert.equal(e.qrs[0],'http://192.168.10.7:43000/?code='+pin);assert(!e.writes.length&&!e.external.length);
  e.modal('Отмена');assert(e.calls.at(-1).url.endsWith('/profile/cancel/'+ticket));
});
test('opt-in per-slot export selects only eligible origin and shows source preview',()=>{
  let e=env({state:{[key(1)]:'https://example.test/',[key(2)]:'https://unsafe.test/SECRET',[key(3)]:'http://192.168.10.3:9117',[key(4)]:'https://example.test'}});
  e.open();e.menu('origins');let rows=e.activeMenu().items;
  assert.deepEqual(Array.from(rows.map(x=>x.value)),[0,2,'go']);
  assert(rows.find(x=>x.value===0).title.startsWith('□'));e.menu(2);assert(e.activeMenu().items.find(x=>x.value===2).title.startsWith('✓'));
  e.menu('go');let preview=e.activeModal().html.all();assert(preview.includes('http://192.168.10.3:9117')&&!preview.includes('unsafe.test')&&!preview.includes('example.test/'));
  assert(!e.calls.length);e.modal('Продолжить');
  assert.deepEqual(Array.from(e.api.decodeProfile(e.exported()).origins),['','','http://192.168.10.3:9117','']);
  assert(!e.exported().includes('SECRET'));e.markDelivered();e.advance(1000);
  assert(!e.activeModal());assert(e.notices.includes('Продолжите на устройстве'));assert(!e.timers.size&&!e.writes.length);
});
test('source cancellation and stale snapshot do not open native transfer',()=>{
  let e=env();e.open();e.menu('export');e.modal('Отмена');assert(!e.calls.length);
  e.open();e.menu('export');e.state[flags[0]]=false;e.modal('Продолжить');assert(!e.calls.length);assert(e.notices.at(-1).includes('изменились'));
});
test('import via user-facing QR stages preview, then native confirm and only allowed writes',()=>{
  let e=env({state:{[flags[0]]:false,[flags[1]]:true,[flags[2]]:false}});
  readyImport(e);let preview=e.activeModal().html.all();assert(preview.includes('Да')&&preview.includes('https://example.test')&&preview.includes('заполнить пустое поле'));
  assert(!e.writes.length&&!e.external.length);e.modal('Применить');
  assert(e.calls.at(-1).url.endsWith('/profile/confirm/'+ticket));assert.deepEqual(e.writes.map(x=>x[0]),[flags[0],flags[1],flags[2],key(1),key(3)]);
  assert.equal(e.state[key(1)],'https://example.test');assert.equal(e.state[key(3)],'http://192.168.10.3:9117');protectedUnchanged(e);assert(!e.timers.size&&!e.external.length);
});
test('occupied or duplicate parser origins are never overwritten, visual prefs still import',()=>{
  let e=env({state:{[key(1)]:'https://occupied.test',[key(4)]:'http://192.168.10.3:9117'}});
  readyImport(e);let preview=e.activeModal().html.all();assert(preview.includes('поле занято')&&preview.includes('уже есть'));e.modal('Применить');
  assert.equal(e.state[key(1)],'https://occupied.test');assert.equal(e.state[key(3)],undefined);assert.equal(e.state[key(4)],'http://192.168.10.3:9117');assert(!e.writes.some(x=>x[0].startsWith('crabserver_parser_url_')));
});
test('already-enabled quality/auto parser mode blocks address import to avoid background requests, leaves settings untouched',()=>{
  for(let extra of [{crabserver_card_quality:true},{crabserver_parser_auto_r31:true}]){
    let e=env({state:extra});readyImport(e);assert(e.activeModal().html.all().includes('пропуск: включено качество или автовыбор'));
    e.modal('Применить');assert(!e.writes.some(x=>x[0].startsWith('crabserver_parser_url_')));assert(!e.external.length);protectedUnchanged(e,extra);
  }
});
test('cancel QR and cancel preview both close native session without writes',()=>{
  let e=env();e.open();e.menu('import');e.modal('Отмена');assert(e.calls.at(-1).url.endsWith('/profile/cancel/'+ticket));assert(!e.writes.length&&!e.timers.size);
  readyImport(e);e.modal('Отмена');assert(e.calls.at(-1).url.endsWith('/profile/cancel/'+ticket));assert(!e.writes.length&&!e.timers.size);
});
test('starting then cancelling before asynchronous session result closes late ticket',()=>{
  let e=env({holdStart:true});e.open();e.menu('import');e.modal('Отмена');assert.equal(e.calls.length,1);e.release();assert(e.calls.at(-1).url.endsWith('/profile/cancel/'+ticket));assert(!e.writes.length&&!e.qrs.length);
});
test('hide app during QR or confirmation preview cancels and stale controls cannot write',()=>{
  for(let preview of [false,true]){
    let e=env();if(preview)readyImport(e);else{e.open();e.menu('import');}
    let old=e.activeModal();e.doc.hidden=true;e.doc.fire('visibilitychange');assert(!e.activeModal());assert(e.calls.at(-1).url.endsWith('/profile/cancel/'+ticket));assert(!e.timers.size);
    old.buttons[0].onSelect();assert(!e.writes.length);
  }
});
test('native expiry or changed network on confirm blocks writes',()=>{
  let e=env();readyImport(e);e.confirmAs('expired');e.modal('Применить');assert(!e.writes.length&&e.notices.at(-1).includes('истекла'));
  e=env();e.open();e.menu('import');e.expire();e.advance(1000);assert(!e.activeModal()&&!e.writes.length);
});
test('deadline expires in preview, late approved native response does not write',()=>{
  let e=env();readyImport(e);e.advance(299000);assert(!e.activeModal()&&!e.writes.length);
  e=env({holdConfirm:true});readyImport(e);e.modal('Применить');e.jump(300000);e.release();assert(!e.writes.length&&e.notices.at(-1).includes('истекла'));
});
test('local user edit or playback starts before confirmation aborts without applying',()=>{
  let e=env();readyImport(e);e.state[flags[0]]=false;e.modal('Применить');assert(!e.writes.length&&!e.calls.some(x=>x.url.includes('/confirm/')));
  e=env();readyImport(e);e.setPlaying(true);e.modal('Применить');assert(!e.writes.length&&!e.calls.some(x=>x.url.includes('/confirm/')));
});
test('invalid companion URL/token/mode/redirect and TTL rejected, no QR or writes',()=>{
  for(let bad of [{url:'http://127.0.0.1:43000/'},{url:'http://8.8.8.8:43000/'},{url:'https://192.168.10.7:43000/'},{url:'http://192.168.10.7:43000/evil/'},{code:'bad'},{ticket:'bad'},{mode:'export'},{ttlSeconds:120}]){
    let e=env({badSession:bad});e.open();e.menu('import');assert(!e.qrs.length&&!e.writes.length);assert(e.notices.at(-1).includes('Не удалось открыть сетевой импорт'));assert(e.activeMenu().items.some(x=>x.value==='manual'));
  }
  let e=env({badReply:{currentUrl:'http://evil.test/redirect'}});e.open();e.menu('import');assert(!e.qrs.length&&!e.writes.length);
});
test('malicious native payload invalid before confirmation',()=>{
  let e=env();e.open();e.menu('import');e.setPending('CS1.101.'+Buffer.from('https://example.test/path?key=SECRET').toString('hex')+'.-.-.-');e.advance(1000);
  assert(!e.activeModal()&&!e.writes.length);assert(e.notices.at(-1).includes('Неверный профиль'));
});
test('manual fallback without Android bridge still previews, validates and does not request network',()=>{
  let e=env({android:false});e.open();e.menu('import');assert(e.notices.at(-1).includes('Для сетевого импорта нужен'));assert(!e.calls.length);
  e.open();e.menu('manual');e.inputs.at(-1).cb('invalid');assert(!e.writes.length);
  e.open();e.menu('manual');e.inputs.at(-1).cb(P);assert.equal(e.activeModal().title,'Применить профиль?');e.modal('Отмена');assert(!e.writes.length);
  e.open();e.menu('manual');e.inputs.at(-1).cb(P);e.modal('Применить');assert.equal(e.state[key(1)],'https://example.test');assert(!e.calls.length&&!e.external.length);protectedUnchanged(e);
});
test('network export shows code and browser address on one page, raw-text fallback absent',()=>{
  let e=env();e.open();e.menu('export');e.modal('Продолжить');let modal=e.activeModal();assert.equal(modal.title,'Передать профиль');assert(modal.html.all().includes('Одноразовый код: '+pin));assert(modal.html.all().includes('Адрес для браузера: http://192.168.10.7:43000/'));assert.deepEqual(Array.from(modal.buttons,x=>x.name),['Отмена']);assert(!modal.html.all().includes('CS1.111.-.-.-.-'));e.modal('Отмена');
  assert(e.calls.at(-1).url.endsWith('/profile/cancel/'+ticket));assert(!e.external.length&&!e.writes.length);
});
test('old companion export falls back to locally rendered direct QR with manual text secondary',()=>{
  let e=env({unsupported:true,noNativeQr:true});e.open();e.menu('export');e.modal('Продолжить');
  assert.equal(e.activeModal().title,'QR профиля CrabServer');assert(e.activeModal().html.all().includes('<svg'));assert.equal(e.qrs.at(-1),'CS1.111.-.-.-.-');assert(!e.activeModal().html.all().includes('CS1.111.-.-.-.-'));
  assert(e.activeModal().html.all().includes('Короткий одноразовый код и адрес недоступны'));e.modal('Текст для копирования');assert.equal(e.activeModal().title,'Код профиля CrabServer');assert(e.activeModal().html.all().includes('CS1.111.-.-.-.-'));assert(!e.external.length&&!e.writes.length);
});
test('storage write failure attempts rollback of only portable changed keys',()=>{
  let e=env({state:{[flags[1]]:true,[key(1)]:'',[key(3)]:''}});readyImport(e);e.failWrite();e.modal('Применить');
  assert.equal(e.state[flags[1]],true);assert.equal(e.state[key(1)],'');assert.equal(e.state[key(3)],'');assert(e.notices.at(-1).includes('не сохранились'));protectedUnchanged(e);
});
test('manual mode player-open cannot start transfer; arbitrary native route never requested',()=>{
  let e=env();e.setPlaying(true);e.open();assert(!e.menus.length&&!e.calls.length);
  for(let path of ['/profile/start?evil=1','https://evil.test/profile/start','/profile/poll/noticket','/pair/start/4'])e.api.profileRequest(path,x=>assert.equal(x,null));
  assert(!e.calls.length&&!e.external.length);
});
test('four synthetic selected addresses produce direct QR offline and exact canonical profile imports with preview, no credentials',()=>{
  const addresses=['https://one.example.test','http://192.168.10.22:9117','https://three.example.test:8443','http://10.2.3.4:9117'];
  let e=env({android:false,noNativeQr:true,state:Object.fromEntries(addresses.map((x,i)=>[key(i+1),x]))});
  e.open();e.menu('origins');for(let i=0;i<4;i++)e.menu(i);e.menu('go');e.modal('Продолжить');
  assert.equal(e.activeModal().title,'QR профиля CrabServer');let code=e.qrs[0],p=e.api.decodeProfile(code);
  assert.deepEqual(Array.from(p.origins),addresses);assert(!code.includes('KEY_DO_NOT_EXPORT'));
  assert(e.activeModal().html.all().includes('<svg')&&!e.external.length&&!e.calls.length&&!e.writes.length);
  let receiver=env({android:false});receiver.open();receiver.menu('manual');receiver.inputs.at(-1).cb(code);
  assert.equal(receiver.activeModal().title,'Применить профиль?');assert(!receiver.writes.length);receiver.modal('Применить');
  for(let i=0;i<4;i++)assert.equal(receiver.state[key(i+1)],addresses[i]);protectedUnchanged(receiver);assert(!receiver.external.length);
  if(process.env.QR_FIXTURE_OUT){fs.writeFileSync(process.env.QR_FIXTURE_OUT+'.svg',e.api.profileQrSvg(code));fs.writeFileSync(process.env.QR_FIXTURE_OUT+'.txt',code);}
});
test('native QR session independent of missing Utils.qrcode, rejects arbitrary URLs and unsafe CS1 payloads',()=>{
  let e=env({noNativeQr:true});e.open();e.menu('import');assert(e.activeModal().html.all().includes('<svg'));assert(e.qrs[0].startsWith('http://192.168.10.7:43000/?code='));
  for(const payload of ['https://outside.test/','http://127.0.0.1:8091/?code=12345678','http://8.8.8.8:8080/?code=12345678','http://192.168.1.1:8000/?code=12345678&key=secret','CS1.101.aa.-.-.-'])assert.equal(e.api.profileQrSvg(payload),'');
  assert.equal(e.external.length,0);
});
test('camera-free LAN option displays exact address and one-time PIN; no external calls or changes until receiver confirmation',()=>{
 let e=env({noNativeQr:true});e.open();assert(e.activeMenu().items.find(x=>x.value==='import').title.includes('по сети'));
 e.menu('import');let modal=e.activeModal();assert.equal(modal.title,'Получить профиль');
 assert(modal.html.all().includes('Адрес для браузера: http://192.168.10.7:43000/'));
 assert(modal.html.all().includes('Одноразовый код: '+pin));assert(modal.html.all().includes('браузере телефона/ПК'));
 e.setPending(P);e.advance(1000);assert.equal(e.activeModal().title,'Применить профиль?');assert(!e.writes.length);
 e.modal('Применить');assert(e.calls.at(-1).url.endsWith('/profile/confirm/'+ticket));protectedUnchanged(e);assert(!e.external.length);
});
test('desktop exported text copy only on explicit click, zero external requests and no automatic writes',()=>{
 let e=env({android:false}),copied=[];e.window.navigator={clipboard:{writeText:v=>{copied.push(v);return Promise.resolve();}}};
 e.open();e.menu('export');e.modal('Продолжить');e.modal('Текст для копирования');
 assert.equal(copied.length,0);e.modal('Копировать код');assert.deepEqual(copied,['CS1.111.-.-.-.-']);assert(!e.external.length&&!e.writes.length&&!e.calls.length);
});

test('native export/import and parser QR share compact square geometry with code immediately below on four viewports',()=>{
 for(const [w,h] of [[960,540],[1280,720],[1920,1080],[360,800],[640,360]]){
  const e=env({width:w,height:h,pairValues:['https://one.example.test','http://192.168.10.8:9117','https://three.example.test','https://four.example.test']});
  const g=e.api.transferQrGeometry(false),raw=e.api.transferQrGeometry(true);assert(g.edge<=240&&g.edge<=h*.29&&g.edge<=w*.72);assert(raw.edge<=300&&raw.edge<=h*.40&&raw.edge<=w*.72);
  for(const mode of ['export','import']){e.open();e.menu(mode);if(mode==='export')e.modal('Продолжить');let modal=e.activeModal(),html=modal.html.html;assert(html.includes('width:'+g.edge+'px;height:'+g.edge+'px'));assert(html.indexOf('cs-profile-qr')<html.indexOf('cs-profile-code')&&html.indexOf('cs-profile-code')<html.indexOf('cs-profile-address'));assert(modal.html.all().includes(pin));assert(modal.html.all().includes('http://192.168.10.7:43000/'));assert.deepEqual(Array.from(modal.buttons,x=>x.name),['Отмена']);e.modal('Отмена');}
  e.api.remoteParserMenu();let modal=e.activeModal(),html=modal.html.html;assert.equal(modal.title,'Настроить парсеры с ПК или телефона');assert(html.includes('width:'+g.edge+'px;height:'+g.edge+'px'));assert(html.indexOf('cs-pair-qr')<html.indexOf('cs-pair-code')&&html.indexOf('cs-pair-code')<html.indexOf('cs-pair-address'));assert(modal.html.all().includes('<svg'));assert(modal.html.all().includes(pin));assert(modal.html.all().includes('http://192.168.10.7:43000/'));e.advance(1000);assert.equal(e.activeModal().title,'Сохранить 4 адрес(а)?');assert(!e.writes.length);e.modal('Сохранить');for(let i=0;i<4;i++)assert.equal(e.state[key(i+1)],['https://one.example.test','http://192.168.10.8:9117','https://three.example.test','https://four.example.test'][i]);assert(!e.external.length);
  if(process.env.QR_FIXTURE_OUT){fs.writeFileSync(process.env.QR_FIXTURE_OUT+'-network-'+w+'x'+h+'.svg',e.api.profileQrSvg('http://192.168.10.7:43000/?code='+pin));fs.writeFileSync(process.env.QR_FIXTURE_OUT+'-geometry-'+w+'x'+h+'.json',JSON.stringify({network:g,offline:raw}));}
 }
});
test('pair bridge missing, transport failure and ambiguous 404 give retry/manual options only, never legacy single-slot requests',()=>{
 for(const opt of [{android:false},{pairError:'404'},{pairError:'transport'}]){let e=env(opt);e.api.remoteParserMenu();assert.equal(e.activeMenu().title,'Общая форма недоступна');assert.deepEqual(Array.from(e.activeMenu().items,x=>x.value),['retry','manual']);assert(!e.activeMenu().items.some(x=>x.title.includes('0.1.13')));assert(e.notices.at(-1).includes('Сохранённые адреса не изменены'));e.menu('retry');assert.equal(e.activeMenu().title,'Общая форма недоступна');assert(e.calls.every(x=>x.url.endsWith('/pair/start/4')));e.menu('manual');assert.equal(e.activeMenu().title,'Редактировать личные адреса');assert(!e.writes.length);}
});
test('offline import explicitly offers retry/manual and never invents a local PIN',()=>{
 let e=env({unsupported:true});e.open();e.menu('import');assert.equal(e.activeMenu().title,'Сетевой импорт недоступен');assert(!e.qrs.length);assert(e.notices.at(-1).includes('Короткий код и адрес недоступны'));e.menu('retry');assert.equal(e.activeMenu().title,'Сетевой импорт недоступен');e.menu('manual');e.inputs.at(-1).cb(P);assert.equal(e.activeModal().title,'Применить профиль?');assert(!e.writes.length);e.modal('Отмена');assert(!e.writes.length&&!e.external.length);
});
test('dense offline direct QR honestly offers text instead of tiny unreadable symbol',()=>{
 let e=env({android:false,width:640,height:360,state:{[key(1)]:'https://'+('a'.repeat(50)+'.').repeat(3)+'one.test',[key(2)]:'https://'+('b'.repeat(50)+'.').repeat(3)+'two.test',[key(3)]:'https://'+('c'.repeat(50)+'.').repeat(3)+'three.test',[key(4)]:'https://'+('d'.repeat(50)+'.').repeat(3)+'four.test'}});e.open();e.menu('origins');for(let i=0;i<4;i++)e.menu(i);e.menu('go');e.modal('Продолжить');assert.equal(e.activeModal().title,'Код профиля CrabServer');assert(e.notices.at(-1).includes('QR слишком плотный'));assert(!e.calls.length&&!e.writes.length&&!e.external.length);
});
console.log(n+' plugin profile flow groups passed; no physical/device claim');

test('1.0.4 404/text and ambiguous current transport both show minimum requirement without claiming installed version',()=>{for(const style of ['error','body','transport']){let e=env({overrideNative:(path,url,cb,fail)=>{assert.equal(path,'/profile/start');if(style==='error')fail({status:404});else if(style==='body')cb({currentUrl:url,status:404,body:'Not found'});else fail({});}});e.open();e.menu('import');assert.equal(e.calls.length,1);assert.equal(e.calls[0].url,'http://127.0.0.1:8091/profile/start');assert(!e.qrs.length&&!e.writes.length&&!e.external.length);let msg=e.notices.at(-1);assert(msg.includes('нужен CrabServer TV 1.0.5 или новее'));assert(msg.includes('Если уже установлена — проверьте связь и домашнюю сеть'));assert(msg.includes('Доступен текст профиля'));assert(!msg.includes('установлена 1.0.4'));assert.deepEqual(Array.from(e.activeMenu().items,x=>x.value),['retry','manual']);e.menu('manual');e.inputs.at(-1).cb(P);assert.equal(e.activeModal().title,'Применить профиль?');assert(!e.writes.length);e.modal('Отмена');assert(!e.writes.length&&!e.external.length);}});
test('export failure and no-bridge export keep direct QR/text and clarify minimum version; no new native request',()=>{for(const o of [{unsupported:true},{android:false}]){let e=env(o);e.open();e.menu('export');e.modal('Продолжить');assert(e.notices.some(x=>x.includes('нужен CrabServer TV 1.0.5 или новее')&&x.includes('Доступен текст профиля')));assert(e.activeModal().title==='QR профиля CrabServer');assert(e.calls.length===(o.android===false?0:1));assert(!e.writes.length&&!e.external.length);assert(e.activeModal().buttons.some(x=>x.name==='Текст для копирования'));}});
test('1.0.5 valid protocol1 session no fallback warning, existing QR flow unchanged',()=>{let e=env();e.open();e.menu('import');assert.equal(e.calls.length,1);assert(e.qrs.length===1);assert(e.qrs[0].includes(pin));assert(!e.writes.length&&!e.external.length);assert(!e.notices.some(x=>x.includes('1.0.5')));e.modal('Отмена');assert(e.calls.at(-1).url.includes('/profile/cancel/'));assert(!e.writes.length);});
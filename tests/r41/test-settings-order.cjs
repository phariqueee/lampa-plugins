const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const root=__dirname, base=require('../r40/pinned-r40.cjs')().toString('utf8'), cand=fs.readFileSync(path.join(root,'../../c.js'),'utf8');
let fixtureCode=fs.readFileSync(path.join(root,'../r38/test-settings-ui.cjs'),'utf8').split('let done=0;')[0];
fixtureCode=fixtureCode.replace("fs.readFileSync(__dirname+'/simplified.js','utf8')","process.env.CS_ORDER_SOURCE").replace('window.api={init,','window.api={order:typeof orderOwnSettings==="function"?orderOwnSettings:null,patchNative:()=>nativeAvailable=()=>true,init,');
fixtureCode=fixtureCode.replace('api.init();','if(opts.beforeInit)opts.beforeInit(Lampa);if(opts.native)api.patchNative();api.init();');
const make=(src)=>{let sandbox={require,__dirname:path.join(root,'../r38'),process:{env:{CS_ORDER_SOURCE:src}},setTimeout,clearTimeout,console,AbortController,TextDecoder,TextEncoder,URL,performance};vm.runInNewContext(fixtureCode+'\nthis.cfg=fixture;',sandbox);return sandbox.cfg;};
const old=make(base),next=make(cand),COMP='crabserver_settings_status',GUIDE='crabserver_tv_guide_qr',RELOAD='crabserver_head_reload_v1';
const order=['crabserver_check_header_run','crabserver_discovery_run','crabserver_discovery_use','crabserver_remote_server_v1','crabserver_smart_server','crabserver_connection_diagnostics','crabserver_manage_parsers','crabserver_parser_remote_input','crabserver_parser_auto_r31_button','crabserver_open_library','crabserver_merge_sources_test','crabserver_library_button','crabserver_card_quality','crabserver_card_type_info','crabserver_local_mediainfo','crabserver_failover_auto','crabserver_playback_diagnostics','crabserver_profile_transfer','crabserver_plugin_auto_link',RELOAD,GUIDE];
const rows=e=>Array.from(e.Lampa.SettingsApi.getParam(COMP));const names=e=>rows(e).map(x=>x.param.name);
const Module=require('module'),am=new Module('acorn');am._compile(process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'],'acorn');const tokens=x=>Array.from(am.exports.tokenizer(x,{ecmaVersion:5}),t=>[t.type.label,t.value]);
// Compare metadata and all unchanged hook tokens across the real R40→R41 files.
// Intentional changes to diagnostics and the two existing parser buttons are separately
// verified by dedicated suites; all registration fields, other hooks and row order remain compared.
const semantic=x=>[tokens(String(x)),String(x).split('\n').length];
const meta=e=>rows(e).filter(p=>p.param.name!==GUIDE&&p.param.name!==RELOAD).map(p=>JSON.stringify([p.param,p.param.name==='crabserver_card_quality'?{...p.field,description:'R41 explicit native badge suppression'}:p.field,['crabserver_manage_parsers','crabserver_parser_auto_r31_button'].includes(p.param.name)?'R41 parser coexistence callback suite':semantic(p.onRender),['crabserver_connection_diagnostics','crabserver_manage_parsers','crabserver_parser_auto_r31_button'].includes(p.param.name)?'R41 dedicated callback suite':semantic(p.onChange)])).sort();
let total=0;function pass(n){console.log('PASS '+n);total++;}
function cmp(a,b,expectGuide){
 const ca=a.Lampa.SettingsApi.allComponents(),cb=b.Lampa.SettingsApi.allComponents(),CAT='crabserver_extra_extensions',want=Object.keys(ca),pos=want.indexOf(COMP);assert(pos>=0);want.splice(pos+1,0,CAT);
 assert.deepEqual(Object.keys(cb),want);assert.equal(cb[CAT].after,COMP);assert.equal(cb[CAT].name,'Доп. плагины');
 const catalog=Array.from(b.Lampa.SettingsApi.getParam(CAT));assert.deepEqual(catalog.map(p=>p.field.name),['Фильтр+','Настройка шапки','Фильтр просмотренного','Без снега (No Snow)','Зарубежные подборки','Русские новинки']);
 // R42 adds exactly two pending rows. They must not be installable or initiate a request/write.
 const select=b.Lampa.Select.show,add=b.Lampa.Plugins.add,callCount=b.calls.length,saved=JSON.stringify(b.state);let dialog,added=0;
 try{b.Lampa.Select.show=x=>{dialog=x;};b.Lampa.Plugins.add=()=>{added++;};for(const p of catalog.slice(4)){dialog=null;p.onChange();assert.ok(dialog,'pending row dialog missing');assert.ok(dialog.items.some(x=>x.title==='Не опубликован'&&x.noenter===true));assert.ok(!dialog.items.some(x=>x.value==='install'||x.value==='consent'));dialog.onSelect({value:'install'});assert.equal(added,0);assert.equal(b.calls.length,callCount);assert.equal(JSON.stringify(b.state),saved);}}finally{b.Lampa.Select.show=select;if(add===undefined)delete b.Lampa.Plugins.add;else b.Lampa.Plugins.add=add;}

 for(const k of Object.keys(ca))assert.deepEqual(JSON.parse(JSON.stringify(ca[k])),JSON.parse(JSON.stringify(cb[k])));
 assert.deepEqual(meta(a),meta(b));assert.deepEqual(names(b),order.filter(k=>names(a).includes(k)||k===RELOAD||expectGuide&&k===GUIDE));
const guide=rows(b).filter(p=>p.param.name===GUIDE);assert.equal(guide.length,expectGuide?1:0);if(expectGuide){assert.equal(guide[0].param.type,'button');assert.deepEqual(Object.keys(guide[0].param).sort(),['name','type']);assert.match(guide[0].field.name,/Инструкция.*QR/);assert.equal(names(b).slice(-3).join(','),'crabserver_plugin_auto_link,'+RELOAD+','+GUIDE);}assert.equal(JSON.stringify(a.Lampa.SettingsApi.getParam('parser').map(p=>p.param)),JSON.stringify(b.Lampa.SettingsApi.getParam('parser').map(p=>p.param)));let sa={...a.state},sb={...b.state};if(sa.crabserver_discovery_started_at&&sb.crabserver_discovery_started_at){sa.crabserver_discovery_started_at=1;sb.crabserver_discovery_started_at=1;}assert.equal(JSON.stringify(sa),JSON.stringify(sb));assert.equal(JSON.stringify(a.calls),JSON.stringify(b.calls));assert.equal(JSON.stringify(a.echoes),JSON.stringify(b.echoes));}
(async()=>{
  for(const opts of [{},{native:true},{tv:true,state:{torrserver_url:'http://192.168.10.11:8090'}},{state:{player_torrent:'vimu'}},{tv:true,echoFail:true,state:{torrserver_url:'http://192.168.10.11:8090'}}]){
    const a=old(opts),b=next(opts);cmp(a,b,!!opts.tv&&!opts.native);pass('same metadata/hooks, native parser, startup writes and network; ordered '+names(b).length+' with optional TV guide only inside CrabServer; separate catalog verified');
    for(let i=0;i<2;i++){
      const ra=a.mount(),rb=b.mount();await new Promise(r=>setTimeout(r,15));
      const visible=r=>r.querySelectorAll('.selector').filter(n=>!n.hidden).map(n=>n.attrs['data-name']);
      let aa=Array.from(visible(ra)),bb=Array.from(visible(rb));assert.deepEqual(bb,order.filter(k=>aa.includes(k)||k===RELOAD||opts.tv&&!opts.native&&k===GUIDE));assert.equal(bb[0],aa[0]);assert(b.focus.some(x=>x[0]==='set'&&x[1]===true));b.settings.send('close',{});a.settings.send('close',{});
    }pass('two reopen / hidden visible ordered selector collection same set');
  }
  let foreign={component:COMP,param:{name:'another_plugin_row',type:'button'},field:{name:'foreign'}},beforeInit=l=>{const add=l.SettingsApi.addParam;let n=0;l.SettingsApi.addParam=function(p){if(p.component===COMP&&++n===4)add(foreign);add(p);};};
  const a=old({beforeInit}),b=next({beforeInit});assert.equal(names(a).indexOf(foreign.param.name),names(b).indexOf(foreign.param.name));assert(rows(b).includes(foreign));let prev=rows(b);b.api.order();assert.deepEqual(rows(b),prev);pass('unknown same-component row remains same index and identity, idempotent');
  const absent=next({beforeInit:l=>{delete l.SettingsApi.getParam;}});assert(absent.api.order);pass('missing native getter does not abort startup');
  let frozenOpts={beforeInit:l=>{const get=l.SettingsApi.getParam;l.SettingsApi.getParam=k=>{let r=get(k);return r?Object.freeze(r.slice()):r;};}};let frozen=next(frozenOpts);assert.deepEqual(names(frozen).filter(k=>k!==RELOAD),names(old(frozenOpts)));pass('copy/frozen getter leaves original registration intact');
  let parser=next({state:{parser_use:true,parser_torrent_type:'jackett',crabserver_parser_auto_r31:true,crabserver_parser_url_1:'http://192.168.10.5:9117',jackett_url:'http://192.168.10.5:9117'},plugs:[{url:'https://phariqueee.github.io/lampa-plugins/c.js',status:1},{url:'https://lampame.github.io/main/pubtorr.js',status:1}]});
  let before=JSON.stringify(parser.state);parser.mount();
  const desc=k=>parser.rows[k].querySelector('.settings-param__descr').textContent;
  assert.match(desc('crabserver_manage_parsers'),/1 из 4.*внешний парсер/);assert.match(desc('crabserver_parser_auto_r31_button'),/Включён.*Внешний парсер/);
  const native=parser.Lampa.SettingsApi.getParam('parser').find(x=>x.param.name==='crabserver_native_parser_select'),label={textContent:''};
  native.onRender({nodeType:1,querySelector:()=>label});assert.match(label.textContent,/Внешний парсер/);assert(!label.textContent.includes('192.168'));
  assert.equal(JSON.stringify(parser.state),before);parser.getPlugs().pop();parser.storage.set('plugins',parser.getPlugs());parser.mount();
  assert.match(desc('crabserver_parser_auto_r31_button'),/Приостановлен/);assert.equal(parser.state.crabserver_parser_auto_r31,true);pass('existing parser settings render registration, retained consent/profile and suspended status after removal');
  console.log('TOTAL '+total);
})().catch(e=>{console.error(e);process.exit(1);});




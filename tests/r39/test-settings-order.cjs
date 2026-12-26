const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const root=__dirname, base=fs.readFileSync(path.join(root,'baseline-remote-ux.js'),'utf8'), cand=fs.readFileSync(path.join(root,'../../c.js'),'utf8');
let fixtureCode=fs.readFileSync(path.join(root,'../r38/test-settings-ui.cjs'),'utf8').split('let done=0;')[0];
fixtureCode=fixtureCode.replace("fs.readFileSync(__dirname+'/simplified.js','utf8')","process.env.CS_ORDER_SOURCE").replace('window.api={init,','window.api={order:typeof orderOwnSettings==="function"?orderOwnSettings:null,patchNative:()=>nativeAvailable=()=>true,init,');
fixtureCode=fixtureCode.replace('api.init();','if(opts.beforeInit)opts.beforeInit(Lampa);if(opts.native)api.patchNative();api.init();');
const make=(src)=>{let sandbox={require,__dirname:path.join(root,'../r38'),process:{env:{CS_ORDER_SOURCE:src}},setTimeout,clearTimeout,console,AbortController,TextDecoder,TextEncoder,URL,performance};vm.runInNewContext(fixtureCode+'\nthis.cfg=fixture;',sandbox);return sandbox.cfg;};
const old=make(base),next=make(cand),COMP='crabserver_settings_status';
const order=['crabserver_check_header_run','crabserver_discovery_run','crabserver_discovery_use','crabserver_remote_server_v1','crabserver_smart_server','crabserver_connection_diagnostics','crabserver_manage_parsers','crabserver_parser_remote_input','crabserver_parser_auto_r31_button','crabserver_open_library','crabserver_merge_sources_test','crabserver_library_button','crabserver_card_quality','crabserver_card_type_info','crabserver_local_mediainfo','crabserver_failover_auto','crabserver_playback_diagnostics','crabserver_profile_transfer','crabserver_plugin_auto_link'];
const rows=e=>Array.from(e.Lampa.SettingsApi.getParam(COMP));const names=e=>rows(e).map(x=>x.param.name);
const Module=require('module'),am=new Module('acorn');am._compile(process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'],'acorn');const tokens=x=>Array.from(am.exports.tokenizer(x,{ecmaVersion:5}),t=>[t.type.label,t.value]);
// Only the approved generated failover span changed indentation; retain exact
// callback source comparisons for every other row, compare tokens and newlines here.
const meta=e=>rows(e).filter(p=>p.param.name!=='crabserver_smart_server').map(p=>JSON.stringify([p.param,p.field,String(p.onRender),p.param.name==='crabserver_failover_auto'?[tokens(String(p.onChange)),String(p.onChange).split('\n').length]:String(p.onChange)])).sort();
let total=0;function pass(n){console.log('PASS '+n);total++;}
function cmp(a,b){assert.deepEqual(meta(a),meta(b));assert.deepEqual(names(b),order.filter(k=>names(a).includes(k)));assert.equal(JSON.stringify(a.Lampa.SettingsApi.getParam('parser').map(p=>p.param)),JSON.stringify(b.Lampa.SettingsApi.getParam('parser').map(p=>p.param)));let sa={...a.state},sb={...b.state};if(sa.crabserver_discovery_started_at&&sb.crabserver_discovery_started_at){sa.crabserver_discovery_started_at=1;sb.crabserver_discovery_started_at=1;}assert.equal(JSON.stringify(sa),JSON.stringify(sb));assert.equal(JSON.stringify(a.calls),JSON.stringify(b.calls));assert.equal(JSON.stringify(a.echoes),JSON.stringify(b.echoes));}
(async()=>{
  for(const opts of [{},{native:true},{tv:true,state:{torrserver_url:'http://192.168.10.11:8090'}},{state:{player_torrent:'vimu'}},{tv:true,echoFail:true,state:{torrserver_url:'http://192.168.10.11:8090'}}]){
    const a=old(opts),b=next(opts);cmp(a,b);pass('same metadata/hooks, native parser, startup writes and network; ordered '+names(b).length);
    for(let i=0;i<2;i++){
      const ra=a.mount(),rb=b.mount();await new Promise(r=>setTimeout(r,15));
      const visible=r=>r.querySelectorAll('.selector').filter(n=>!n.hidden).map(n=>n.attrs['data-name']);
      let aa=Array.from(visible(ra)),bb=Array.from(visible(rb));assert.deepEqual(bb,order.filter(k=>aa.includes(k)));assert.equal(bb[0],aa[0]);assert(b.focus.some(x=>x[0]==='set'&&x[1]===true));b.settings.send('close',{});a.settings.send('close',{});
    }pass('two reopen / hidden visible ordered selector collection same set');
  }
  let foreign={component:COMP,param:{name:'another_plugin_row',type:'button'},field:{name:'foreign'}},beforeInit=l=>{const add=l.SettingsApi.addParam;let n=0;l.SettingsApi.addParam=function(p){if(p.component===COMP&&++n===4)add(foreign);add(p);};};
  const a=old({beforeInit}),b=next({beforeInit});assert.equal(names(a).indexOf(foreign.param.name),names(b).indexOf(foreign.param.name));assert(rows(b).includes(foreign));let prev=rows(b);b.api.order();assert.deepEqual(rows(b),prev);pass('unknown same-component row remains same index and identity, idempotent');
  const absent=next({beforeInit:l=>{delete l.SettingsApi.getParam;}});assert(absent.api.order);pass('missing native getter does not abort startup');
  let frozenOpts={beforeInit:l=>{const get=l.SettingsApi.getParam;l.SettingsApi.getParam=k=>{let r=get(k);return r?Object.freeze(r.slice()):r;};}};let frozen=next(frozenOpts);assert.deepEqual(names(frozen),names(old(frozenOpts)));pass('copy/frozen getter leaves original registration intact');
  console.log('TOTAL '+total);
})().catch(e=>{console.error(e);process.exit(1);});




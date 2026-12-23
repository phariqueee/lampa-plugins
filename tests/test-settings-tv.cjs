const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {parseHTML} = require('linkedom');
const src=fs.readFileSync(process.argv[2]||path.join(__dirname,'crabserver-settings-tv.js'),'utf8');
const C='crabserver_settings_tv_test';
const P='http://primary.test:8090/echo', S='http://secondary.test:8090/echo', L='http://127.0.0.1:8090/echo';
const OK={status:200,text:'CrabServer 1.2.3'};
function setup(responses={}, storage={}, ready=true, hold=false, discovery={}) {
  const {document}=parseHTML('<html><head></head><body><header class="head"><button>Search</button></header></body></html>');
  const window={appready:ready,crabserver_check_header_loaded:true};
  const requests=[], components=[], params=[], app=[], settings={}, pending=[], probes=[], writes=[], notifications=[];
  let active=0, peak=0;
  const data={torrserver_url:'primary.test:8090/',torrserver_url_two:'http://secondary.test:8090',...storage};
  const Lampa={
    Noty:{show:m=>notifications.push(m)},
    Storage:{get:(key,fallback)=>Object.hasOwn(data,key)?data[key]:fallback,set:(key,value)=>{data[key]=value;writes.push({key,value})}},
    SettingsApi:{addComponent:data=>components.push(data),addParam:data=>params.push(data)},
    Listener:{follow:(name,fn)=>app.push(fn)},
    Settings:{listener:{follow:(name,fn)=>settings[name]=fn}}
  };
  class XHR {
    constructor(){this.headers={}}
    open(method,url){this.method=method;this.url=url}
    setRequestHeader(k,v){this.headers[k]=v}
    send(){
      requests.push({url:this.url,method:this.method,headers:this.headers,timeout:this.timeout});
      const result=responses[this.url]||{status:0};
      const complete=()=>{if(result.status){this.status=result.status;this.responseText=result.text||'';this.onload()}else this.onerror()};
      if(hold)pending.push(complete);else complete();
    }
  }
  function mockFetch(url, options) {
    probes.push({url,options});active++;peak=Math.max(peak,active);
    return new Promise((resolve,reject)=>{
      const result=discovery[url]||{status:404,text:''};
      let done=false;
      const finish=()=>{if(done)return;done=true;active--;resolve({status:result.status,redirected:!!result.redirected,text:()=>Promise.resolve(result.text||'')})};
      const timer=setTimeout(finish,result.delay||1);
      options.signal.addEventListener('abort',()=>{if(done)return;done=true;clearTimeout(timer);active--;reject(new Error('abort'))},{once:true});
    });
  }
  const ctx=vm.createContext({window,Lampa,XMLHttpRequest:XHR,btoa,unescape,encodeURIComponent,
    fetch:mockFetch,AbortController,setTimeout,clearTimeout,
    setInterval(){throw new Error('Unexpected polling timer')}});
  function run(){vm.runInContext(src,ctx)}
  run();
  function openMain(){
    const body=document.createElement('div');
    body.innerHTML='<div data-component="interface">Interface</div><div data-component="plugins">Plugins</div>';
    for(const c of components){
      assert.ok(!c.before&&!c.after,'Component must append at bottom');
      const el=document.createElement('div');el.setAttribute('data-component',c.component);
      const n=document.createElement('div');n.className='settings-folder__name';n.textContent=c.name;el.appendChild(n);body.appendChild(el);
    }
    settings.open({name:'main',body:[body]});
    return body;
  }
  function openDetail(){
    const row=document.createElement('div');
    row.innerHTML='<div class="settings-param__name">Проверить сейчас</div><div class="settings-param__descr"></div>';
    params[0].onRender([row]);settings.open({name:C,body:[row]});
    return row;
  }
  const label=body=>body.querySelector('[data-component="'+C+'"] .settings-folder__name');
  return {document,requests,components,params,app,settings,pending,run,openMain,openDetail,label,probes,writes,data,notifications,peak:()=>peak,param:name=>params.find(p=>p.param.name===name)};
}
let pass=0,fail=0;
function test(name,fn){try{fn();console.log('PASS '+name);pass++}catch(e){console.log('FAIL '+name+' — '+e.message);fail++}}
test('Checks at startup, registers settings only, no header or timer',()=>{
  const t=setup({[P]:OK});assert.equal(t.requests.length,1);assert.equal(t.components.length,1);
  assert.equal(t.params.length,7);assert.equal(t.document.querySelector('header').textContent,'Search');
});
test('Settings row appended at bottom; CrabServer online and green',()=>{
  const t=setup({[P]:OK}),m=t.openMain();assert.equal(m.lastElementChild.getAttribute('data-component'),C);
  assert.match(t.label(m).textContent,/CrabServer: доступен/);assert.equal(t.label(m).style.color,'#25c768');
});
test('TorrServer MatriX version recognized on fallback',()=>{
  const t=setup({[S]:{status:200,text:'MatriX.152'}}),m=t.openMain();
  assert.match(t.label(m).textContent,/TorrServer: доступен/);assert.match(t.openDetail().textContent,/MatriX\.152/);
  assert.deepEqual(t.requests.slice(0,2).map(v=>v.url),[P,S]);
});
test('Offline state shown red after all endpoints fail',()=>{
  const t=setup(),m=t.openMain();assert.match(t.label(m).textContent,/нет связи/);assert.equal(t.label(m).style.color,'#ed4545');
  assert.equal(t.requests.length,6);
});
test('HTTP 401 reported as authorization required, not offline',()=>{
  const t=setup({[P]:{status:401}}),m=t.openMain();assert.match(t.label(m).textContent,/нужна авторизация/);
});
test('Unrelated or misleading response not accepted',()=>{
  const t=setup({[P]:{status:200,text:'not CrabServer 1.2.3'},[S]:{status:200,text:'anything'}});
  assert.match(t.label(t.openMain()).textContent,/нет связи/);
});
test('Configured addresses normalized and duplicated address removed',()=>{
  const t=setup({}, {torrserver_url_two:'http://primary.test:8090'});assert.deepEqual(t.requests.map(v=>v.url),[P,L]);
  assert.ok(t.requests.every(v=>v.method==='GET'&&v.timeout===7000));
});
test('Authentication never sent to inferred localhost',()=>{
  const t=setup({}, {torrserver_auth:true,torrserver_login:'test',torrserver_password:'test'});
  assert.ok(t.requests[0].headers.Authorization);assert.ok(t.requests[1].headers.Authorization);
  assert.equal(t.requests[2].headers.Authorization,undefined);
});
test('Manual check refreshes detail with actual version and address',()=>{
  const responses={[P]:OK};const t=setup(responses);t.openMain();const d=t.openDetail();
  assert.match(d.textContent,/v1\.2\.3/);responses[P]={status:200,text:'CrabServer 2.0.0'};t.params[0].onChange();
  assert.match(d.textContent,/v2\.0\.0/);assert.match(d.textContent,/primary\.test/);
});
test('Reopened settings always renders latest state',()=>{
  const responses={[P]:OK};const t=setup(responses);const m=t.openMain();t.settings.close();
  delete responses[P];const m2=t.openMain();
  assert.match(t.label(m2).textContent,/нет связи/);assert.match(t.label(m).textContent,/доступен/);
});
test('Busy check prevents concurrent requests; display updates on completion',()=>{
  const t=setup({[P]:OK},{},true,true),m=t.openMain();t.params[0].onChange();
  assert.equal(t.requests.length,1);assert.match(t.label(m).textContent,/проверка/);
  t.pending.shift()();assert.match(t.label(m).textContent,/доступен/);
});
test('Initialization waits for Lampa ready and is idempotent',()=>{
  const t=setup({[P]:OK},{},false);assert.equal(t.requests.length,0);
  t.app[0]({type:'ready'});t.app[0]({type:'ready'});t.run();
  assert.equal(t.components.length,1);assert.equal(t.params.length,7);assert.equal(t.requests.length,1);
});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await wait(5)}assert.fail('Timed out waiting for expected result')}
async function atest(name,fn){try{await fn();console.log('PASS '+name);pass++}catch(e){console.log('FAIL '+name+' — '+e.message);fail++}}
const AUTO='crabserver_discovery_auto',SUB='crabserver_discovery_subnet',LAST='crabserver_discovery_last',FOUND='http://192.168.1.23:8090',ECHO=FOUND+'/echo',SCAN='crabserver_discovery_run',USE='crabserver_discovery_use',CANCEL='crabserver_discovery_cancel';
(async()=>{
  await atest('Auto-discovery disabled by default; no probing',async()=>{
    const t=setup({}, {[SUB]:'192.168.1.0/24'});await wait(10);assert.equal(t.probes.length,0);
  });
  await atest('Working saved endpoint prevents full scan',async()=>{
    const t=setup({[P]:OK},{[AUTO]:true,[SUB]:'192.168.1.0/24'});await wait(10);assert.equal(t.probes.length,0);
  });
  await atest('Public, out-of-range and non-/24 inputs rejected',async()=>{
    for(const subnet of ['8.8.8.0/24','172.32.1.0/24','192.168.1.0/16','10.256.1.0/24','127.0.0.0/24','192.168.1.2/24']){
      const t=setup({}, {[AUTO]:true,[SUB]:subnet});await wait(3);assert.equal(t.probes.length,0,subnet);
    }
  });
  await atest('Startup finds and caches verified server; no connection changes without a click',async()=>{
    const t=setup({[ECHO]:OK},{[AUTO]:true,[SUB]:'192.168.1.0/24'},true,false,{[ECHO]:OK});
    const m=t.openMain();await until(()=>t.data[LAST]===FOUND);
    assert.match(t.label(m).textContent,/найден/);assert.equal(t.data.torrserver_url,'primary.test:8090/');
    assert.ok(t.probes.length<254);assert.ok(t.peak()<=10);
    for(const p of t.probes){assert.match(p.url,/^http:\/\/192\.168\.1\.\d+:8090\/echo$/);assert.equal(p.options.credentials,'omit');assert.equal(p.options.redirect,'error');assert.equal(p.options.headers,undefined)}
    t.param(USE).onChange();await until(()=>t.data.torrserver_url===FOUND);
    assert.equal(t.data.torrserver_use_link,'one');assert.match(t.label(m).textContent,/доступен/);
  });
  await atest('Remembered server tried first, no range scan if verified',async()=>{
    const t=setup({}, {[AUTO]:true,[SUB]:'192.168.1.0/24',[LAST]:FOUND},true,false,{[ECHO]:{status:200,text:'MatriX.152'}});
    await until(()=>t.writes.some(w=>w.key===LAST));assert.deepEqual(t.probes.map(p=>p.url),[ECHO]);
  });
  await atest('Cached address outside selected subnet is not probed',async()=>{
    const t=setup({}, {[AUTO]:true,[SUB]:'192.168.2.0/24',[LAST]:FOUND});await until(()=>t.probes.length>=1);
    t.param(CANCEL).onChange();assert.ok(t.probes.every(p=>p.url.startsWith('http://192.168.2.')));
  });
  await atest('Manual search infers and persists previous private /24 only when selected',async()=>{
    const t=setup({}, {torrserver_url:'192.168.1.155:8090'},true,false,{[ECHO]:OK});
    await wait(5);assert.equal(t.probes.length,0);
    t.param(SCAN).onChange();await until(()=>t.data[LAST]===FOUND);
    assert.equal(t.data[SUB],'192.168.1.0/24');assert.equal(t.data.torrserver_url,'192.168.1.155:8090');
  });
  await atest('Redirect and unrelated 200 rejected; bounded full scan and no rescan on open',async()=>{
    const redirect='http://192.168.1.1:8090/echo',fake='http://192.168.1.2:8090/echo';
    const t=setup({}, {[AUTO]:true,[SUB]:'192.168.1.0/24'},true,false,{[redirect]:{...OK,redirected:true},[fake]:{status:200,text:'Other Service'}});
    const m=t.openMain();await until(()=>t.probes.length===254 && /нет связи/.test(t.label(m).textContent));
    assert.equal(t.data[LAST],undefined);assert.ok(t.peak()<=10);
    t.openMain();await wait(10);assert.equal(t.probes.length,254);
  });
  await atest('Cancel stops new probes; no candidate or address changes',async()=>{
    const t=setup({}, {[AUTO]:true,[SUB]:'192.168.1.0/24'},true,false,{[ECHO]:{...OK,delay:100}});
    await until(()=>t.probes.length>0);t.param(CANCEL).onChange();const count=t.probes.length;await wait(15);
    assert.equal(t.probes.length,count);assert.equal(t.data[LAST],undefined);assert.equal(t.data.torrserver_url,'primary.test:8090/');
  });
  await atest('Stored authorization never automatically applied to discovered server',async()=>{
    const t=setup({}, {[AUTO]:true,[SUB]:'192.168.1.0/24',torrserver_auth:true,torrserver_login:'test',torrserver_password:'test'},true,false,{[ECHO]:OK});
    await until(()=>t.data[LAST]===FOUND);t.param(USE).onChange();assert.equal(t.data.torrserver_url,'primary.test:8090/');
    assert.ok(t.probes.every(p=>p.options.credentials==='omit'&&p.options.headers===undefined));
  });
  await atest('Changing subnet cancels cached probe and prevents stale candidate',async()=>{
    const t=setup({}, {[AUTO]:true,[SUB]:'192.168.1.0/24',[LAST]:FOUND},true,false,{[ECHO]:{...OK,delay:80}});
    await until(()=>t.probes.length===1);t.data[SUB]='192.168.2.0/24';t.param(SUB).onChange();await wait(100);
    assert.equal(t.probes.length,1);assert.equal(t.writes.filter(w=>w.key===LAST).length,0);
    t.param(USE).onChange();assert.equal(t.data.torrserver_url,'primary.test:8090/');
  });
  await atest('PC loopback verified without scanning; opt-in connection button works',async()=>{
    const t=setup({[L]:OK},{torrserver_url:'',torrserver_url_two:'',[AUTO]:true,[SUB]:'192.168.1.0/24'});
    assert.equal(t.probes.length,0);assert.equal(t.data.torrserver_url,'');
    t.param(USE).onChange();assert.equal(t.data.torrserver_url,'http://127.0.0.1:8090');
  });
  await atest('Missed readiness event: plugin registers once API already exists',async()=>{
    const t=setup({[P]:OK},{},false);assert.equal(t.components.length,0);
    await wait(2300);assert.equal(t.components.length,1);assert.equal(t.params.length,7);
    assert.ok(t.notifications.some(x=>x.includes('настройки зарегистрированы')));
    t.app[0]({type:'ready'});assert.equal(t.components.length,1);
  });
  await atest('Diagnostic toast reports successful registration and absent main row',async()=>{
    const t=setup({[P]:OK});assert.ok(t.notifications.some(x=>x.includes('TV-1')));
    t.settings.open({name:'main',body:[t.document.createElement('div')]});
    assert.ok(t.notifications.some(x=>x.includes('не найден в главном меню')));
    const fallback=t.params.find(p=>p.component==='server');assert.ok(fallback);fallback.onChange();
    assert.ok(t.notifications.some(x=>x.includes('API работает')));
  });
  console.log(pass+' passed; '+fail+' failed.');process.exitCode=fail?1:0;
})().catch(e=>{console.error(e);process.exitCode=2});

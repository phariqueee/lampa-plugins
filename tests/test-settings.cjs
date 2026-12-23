const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {parseHTML} = require('linkedom');
const src=fs.readFileSync(process.argv[2]||path.join(__dirname,'crabserver-check-header.js'),'utf8');
const C='crabserver_check_header';
const P='http://primary.test:8090/echo', S='http://secondary.test:8090/echo', L='http://127.0.0.1:8090/echo';
const OK={status:200,text:'CrabServer 1.2.3'};
function setup(responses={}, storage={}, ready=true, hold=false) {
  const {document}=parseHTML('<html><head></head><body><header class="head"><button>Search</button></header></body></html>');
  const window={appready:ready};
  const requests=[], components=[], params=[], app=[], settings={}, pending=[];
  const data={torrserver_url:'primary.test:8090/',torrserver_url_two:'http://secondary.test:8090',...storage};
  const Lampa={
    Storage:{get:(key,fallback)=>Object.hasOwn(data,key)?data[key]:fallback},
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
  const ctx=vm.createContext({window,Lampa,XMLHttpRequest:XHR,btoa,unescape,encodeURIComponent,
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
  return {document,requests,components,params,app,settings,pending,run,openMain,openDetail,label};
}
let pass=0,fail=0;
function test(name,fn){try{fn();console.log('PASS '+name);pass++}catch(e){console.log('FAIL '+name+' — '+e.message);fail++}}
test('Checks at startup, registers settings only, no header or timer',()=>{
  const t=setup({[P]:OK});assert.equal(t.requests.length,1);assert.equal(t.components.length,1);
  assert.equal(t.params.length,1);assert.equal(t.document.querySelector('header').textContent,'Search');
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
  assert.equal(t.components.length,1);assert.equal(t.params.length,1);assert.equal(t.requests.length,1);
});
console.log(pass+' passed; '+fail+' failed.');process.exitCode=fail?1:0;

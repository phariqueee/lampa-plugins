(function(){
var result=document.getElementById('result'),pass=0;
function check(v,m){if(!v)throw Error(m);result.textContent+='PASS '+(++pass)+' '+m+'\n'}
function bus(){var map={};return{follow:function(n,f){(map[n]||(map[n]=[])).push(f);},remove:function(n,f){map[n]=(map[n]||[]).filter(function(x){return x!==f;});},send:function(n,e){(map[n]||[]).slice().forEach(function(f){f(e);});}}}
var templates={},Template={add:function(k,v){templates[k]=v;},get:function(k){return $(templates[k]);}},Params=(new Function('Storage','Arrays','Input','Controller','Subscribe','Lang','Select',window.nativeParams))({get:function(k,d){return st.get(k,d);},field:function(k){return st.field(k);},set:function(k,v){st.set(k,v);},value:function(k,d){return st.get(k,d);}},{isArray:Array.isArray,getKeys:Object.keys},{}, {enabled:function(){return Controller.enabled();},toggle:function(n){Controller.toggle(n);}},bus,{translate:function(s){return s;}},{});
var Api=(new Function('Template','Params',window.nativeApi))(Template,Params);
var Platform={is:function(n){return n==='android';},any:function(){return true;},screen:function(){return true;},desktop:function(){return false;},macOS:function(){return false;}};
HTMLElement.prototype.toggleClass=function(n,b){this.classList.toggle(n,b);};
var no={},Activity={call:function(){},active:function(){return {component:'main'};}},Utils={trigger:function(t,n){$(t).trigger(n);}},Layer={update:function(){}};
var controllerImports=['Subscribe','Activity','Storage','Screensaver','Utils','Layer','Platform','Noty','Keypad','DeviceInput','Sound','Select','Modal','Player','Search','Console'];
var Controller=(new Function(...controllerImports,window.nativeController))(bus,Activity,no,no,Utils,Layer,Platform,no,no,no,no,no,no,no,no,no);
Navigator.follow('focus',function(e){Controller.focus(e.elem);});
function Scroll(){var h=$('<div class="scroll"><div class="scroll__content"><div class="scroll__body"></div></div></div>');this.addSwipeDown=function(){};this.render=function(){return h;};this.append=function(q){h.find('.scroll__body').append(q);};this.destroy=function(){h.remove();};this.update=function(q){var el=q&&q[0]||q;if(el&&el.scrollIntoView)el.scrollIntoView({block:'nearest'});};}
var Component=(new Function('Template','Controller','Scroll','Params','Platform','Api',window.nativeComponent))(Template,Controller,Scroll,Params,Platform,Api);
var nativeMode={protocol:1,configured:true,enabled:false,revision:1},bridgeReads=0;window.AndroidJS={httpReq:function(){}};var state={torrserver_url:'http://127.0.0.1:8090',torrserver_use_link:'one',internal_torrclient:true,player_torrent:'inner',crabserver_card_type_info:false,crabserver_card_quality:false},writes=[],network=0;
var st={get:function(k,d){return Object.prototype.hasOwnProperty.call(state,k)?state[k]:d;},field:function(k){return state[k];},set:function(k,v){writes.push([k,v]);state[k]=v;},listener:bus()};
window.lampa_settings={lang_use:true,torrents_use:false};
window.Lampa={Storage:st,SettingsApi:Api,Settings:{listener:bus()},Listener:bus(),Player:{opened:function(){return false;},listener:bus()},PlayerVideo:{listener:bus()},Platform:Platform,Controller:Controller,Activity:Activity,Modal:{listener:bus()},Noty:{show:function(){}}};
Lampa.Reguest=function(){this.timeout=function(){};this.clear=function(){};this.native=function(url,yes,no){if(url!=='http://127.0.0.1:8091/smart-mode'){no({status:503});return;}bridgeReads++;setTimeout(function(){if(nativeMode.error)no(nativeMode.error);else yes({currentUrl:url,body:JSON.stringify(nativeMode)});},1);};};window.fetch=function(){network++;return Promise.reject(Error('fixture blocks network'));};window.XMLHttpRequest=function(){network++;throw Error('fixture blocks network');};
var component='crabserver_settings_status',foreign={component:component,param:{name:'unrelated_fixture',type:'button'},field:{name:'Other extension row'}};
var add=Api.addParam,n=0;Api.addParam=function(p){if(p.component===component&&++n===4)add(foreign);add(p);};
function names(nodes){return Array.from(nodes,function(x){return x.getAttribute('data-name');});}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function wait(){return new Promise(function(r){setTimeout(r,25);});}
function mount(){var c=new Component(component),body=c.render();$('#mount').empty().append(body);var root=body[0];Lampa.Settings.listener.send('open',{name:component,body:body});Controller.toggle('settings_component',true);return{c:c,root:root};}
window.runFixture=async function(){try{
window.api.init();var a=mount(),root=a.root;await wait();var row=root.querySelector('[data-name="crabserver_smart_server"]'),headings=()=>Array.from(root.querySelectorAll('[data-cs-settings-heading]')),visible=()=>Array.from(root.querySelectorAll('.settings-param.selector[data-name]')).filter(r=>r.offsetParent!==null);
check(row&&row.offsetParent!==null&&row.getAttribute('role')==='status','native smart confirmed status visible');
check(!row.classList.contains('selector')&&!row.classList.contains('settings-param--button')&&!row.hasAttribute('data-type')&&!row.hasAttribute('data-static')&&!row.hasAttribute('tabindex'),'native row stripped of focus/click semantics before actual Params.bind');
check(row.querySelector('.settings-param__descr').textContent.indexOf('Выкл')===0,'authoritative Off shown');
check(headings().length===4&&headings().every(h=>!h.classList.contains('selector')),'all four headings still present');
var list=visible();Controller.collectionSet(root,false,true);Controller.collectionFocus(list[0],root,true);check(Navigator._collection.indexOf(row)<0&&same(names(Navigator._collection),names(list)),'actual native collection excludes read-only row/headers');
for(var i=1;i<list.length;i++){Controller.move('down');if(Navigator._focus!==list[i])throw Error('down row '+i);}
for(var i=list.length-2;i>=0;i--){Controller.move('up');if(Navigator._focus!==list[i])throw Error('up row '+i);}check(true,'actual D-pad traverses all visible rows and skips native status');
var target=list[Math.min(4,list.length-1)];Controller.collectionFocus(target,root,true);var n=bridgeReads,w=writes.length,buttonEvents=0;Params.listener.follow('button',function(){buttonEvents++;});
$(row).trigger('hover:enter').trigger('click');await wait();check(bridgeReads===n&&writes.length===w&&Navigator._focus===target&&buttonEvents===0&&!(($._data(row,'events')||{})['hover:enter']),'native status click/enter does nothing');
nativeMode={protocol:1,configured:true,enabled:true,revision:2};await window.api.refresh();await wait();check(row.querySelector('.settings-param__descr').textContent.indexOf('Вкл')===0&&row.offsetParent!==null,'fresh native On updates same read-only row');
check(Navigator._focus===target,'focus stays on original row after native change');
nativeMode={protocol:1,configured:false,enabled:false,revision:0};await window.api.refresh();await wait();check(row.querySelector('.settings-param__descr').textContent==='Не настроено в CrabServer TV.','unconfigured native mode not guessed Off');
nativeMode={error:{status:503}};await window.api.refresh();await wait();check(row.offsetParent!==null&&row.querySelector('.settings-param__descr').textContent.indexOf('Состояние не подтверждено')===0,'recent confirmed capability unknown on transient response fail');
nativeMode={error:{status:404}};await window.api.refresh();await wait();check(row.offsetParent===null,'definite unsupported endpoint hides row');
nativeMode={protocol:1,configured:true,enabled:false,revision:3};await window.api.refresh();await wait();check(row.offsetParent!==null&&row.querySelector('.settings-param__descr').textContent.indexOf('Выкл')===0,'valid rediscovery restores same status');
check(Navigator._collection.indexOf(row)<0&&headings().length===4,'rediscovered status remains nonfocusable, no duplicate title');
check(bridgeReads===n+5&&network===0,'only existing native reads, no fetch/network');
check(!writes.some(x=>x[0]==='crabserver_smart_server'),'native mode never writes plugin toggle');
result.textContent+='TOTAL '+pass+'\n';
}catch(e){result.textContent+='FAIL '+e.stack+'\n';}finally{var im=new Image();im.src='/result?v='+encodeURIComponent(JSON.stringify({w:innerWidth,h:innerHeight,result:result.textContent}));}};
})();
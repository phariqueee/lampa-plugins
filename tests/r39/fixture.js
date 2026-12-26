(function(){
var result=document.getElementById('result'),pass=0;
function check(v,m){if(!v)throw Error(m);result.textContent+='PASS '+(++pass)+' '+m+'\n'}
function bus(){var map={};return{follow:function(n,f){(map[n]||(map[n]=[])).push(f);},remove:function(n,f){map[n]=(map[n]||[]).filter(function(x){return x!==f;});},send:function(n,e){(map[n]||[]).slice().forEach(function(f){f(e);});}}}
var templates={},Template={add:function(k,v){templates[k]=v;},get:function(k){return $(templates[k]);}},Params={trigger:function(){},select:function(){},listener:bus(),bind:function(){}};
var Api=(new Function('Template','Params',window.nativeApi))(Template,Params);
var Platform={is:function(){return false;},any:function(){return true;},screen:function(){return true;},desktop:function(){return false;},macOS:function(){return false;}};
HTMLElement.prototype.toggleClass=function(n,b){this.classList.toggle(n,b);};
var no={},Activity={call:function(){},active:function(){return {component:'main'};}},Utils={trigger:function(t,n){$(t).trigger(n);}},Layer={update:function(){}};
var controllerImports=['Subscribe','Activity','Storage','Screensaver','Utils','Layer','Platform','Noty','Keypad','DeviceInput','Sound','Select','Modal','Player','Search','Console'];
var Controller=(new Function(...controllerImports,window.nativeController))(bus,Activity,no,no,Utils,Layer,Platform,no,no,no,no,no,no,no,no,no);
Navigator.follow('focus',function(e){Controller.focus(e.elem);});
function Scroll(){var h=$('<div class="scroll"><div class="scroll__content"><div class="scroll__body"></div></div></div>');this.addSwipeDown=function(){};this.render=function(){return h;};this.append=function(q){h.find('.scroll__body').append(q);};this.destroy=function(){h.remove();};this.update=function(q){var el=q&&q[0]||q;if(el&&el.scrollIntoView)el.scrollIntoView({block:'nearest'});};}
var Component=(new Function('Template','Controller','Scroll','Params','Platform','Api',window.nativeComponent))(Template,Controller,Scroll,Params,Platform,Api);
var state={torrserver_url:'http://127.0.0.1:8090',torrserver_use_link:'one',internal_torrclient:true,player_torrent:'inner',crabserver_card_type_info:false,crabserver_card_quality:false},writes=[],network=0;
var st={get:function(k,d){return Object.prototype.hasOwnProperty.call(state,k)?state[k]:d;},field:function(k){return state[k];},set:function(k,v){writes.push([k,v]);state[k]=v;},listener:bus()};
window.lampa_settings={lang_use:true,torrents_use:false};
window.Lampa={Storage:st,SettingsApi:Api,Settings:{listener:bus()},Listener:bus(),Player:{opened:function(){return false;},listener:bus()},PlayerVideo:{listener:bus()},Platform:Platform,Controller:Controller,Activity:Activity,Modal:{listener:bus()},Noty:{show:function(){}}};
window.fetch=function(){network++;return Promise.reject(Error('fixture blocks network'));};window.XMLHttpRequest=function(){network++;throw Error('fixture blocks network');};
var component='crabserver_settings_status',foreign={component:component,param:{name:'unrelated_fixture',type:'button'},field:{name:'Other extension row'}};
var add=Api.addParam,n=0;Api.addParam=function(p){if(p.component===component&&++n===4)add(foreign);add(p);};
function names(nodes){return Array.from(nodes,function(x){return x.getAttribute('data-name');});}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function wait(){return new Promise(function(r){setTimeout(r,25);});}
function mount(){var c=new Component(component),body=c.render();$('#mount').empty().append(body);var root=body[0];Lampa.Settings.listener.send('open',{name:component,body:body});Controller.toggle('settings_component',true);return{c:c,root:root};}
window.runFixture=async function(){try{
window.api.init();var original=Api.getParam(component).map(function(x){return x.param.name;});check(original.length===18,'17 original settings + one foreign, no heading params: '+JSON.stringify(original));
var a=mount(),root=a.root;await wait();var heads=()=>Array.from(root.querySelectorAll('[data-cs-settings-heading]')),selectors=()=>Array.from(root.querySelectorAll('.settings-param.selector[data-name]')),visible=()=>selectors().filter(function(e){return e.offsetParent!==null;});
check(same(names(selectors()),original),'native row identities/order identical to API, foreign index preserved');
check(heads().length===4&&same(heads().map(x=>x.textContent),['Подключение','Парсеры','Просмотр','Дополнительно']),'four visible native-style headings in requested order');
check(heads().every(h=>h.offsetParent!==null&&!h.classList.contains('selector')&&!h.hasAttribute('tabindex')&&h.getAttribute('role')==='heading'&&h.getBoundingClientRect().height>0),'headings visible, semantic and never focusable');
check(heads().every(h=>{var b=h.getBoundingClientRect(),p=h.parentNode.getBoundingClientRect();return b.left>=p.left&&b.right<=p.right+1&&h.scrollWidth<=h.clientWidth+1;}),'headings fit actual viewport width');
var firsts=['crabserver_check_header_run','crabserver_manage_parsers','crabserver_open_library','crabserver_profile_transfer'];check(heads().every((h,i)=>h.nextSibling.getAttribute('data-name')===firsts[i]),'headings precede first row of each group');
var list=visible();Controller.collectionSet(root,false,true);Controller.collectionFocus(list[0],root,true);check(same(names(Navigator._collection),names(list)),'actual native Controller collection excludes headings and hidden rows');
for(var i=1;i<list.length;i++){Controller.move('down');if(Navigator._focus!==list[i])throw Error('down row '+i+' '+names([Navigator._focus]));}
for(var i=list.length-2;i>=0;i--){Controller.move('up');if(Navigator._focus!==list[i])throw Error('up row '+i);}
check(true,'actual native Navigator down/up crosses all visible groups');
var target=list[Math.min(5,list.length-1)];Controller.collectionFocus(target,root,true);var kept=heads().slice(),rows=selectors().slice(),nf=network,nw=writes.length;
Lampa.Settings.listener.send('open',{name:component,body:$(root)});await wait();
check(heads().every((h,i)=>h===kept[i])&&selectors().every((r,i)=>r===rows[i]),'repeated open preserves heading/row objects without duplicates');
check(Navigator._focus===target,'focus preserved on repeated open');
var parserRows=['crabserver_manage_parsers','crabserver_parser_remote_input','crabserver_parser_auto_r31_button'].map(k=>root.querySelector('[data-name="'+k+'"]'));
parserRows.forEach(r=>window.api.hide(r,false));await wait();check(heads()[1].offsetParent===null,'empty group heading hidden when all own rows hidden');check(parserRows.every(r=>Navigator._collection.indexOf(r)<0),'hidden rows excluded from actual native collection');
window.api.hide(parserRows[0],true);await wait();check(heads()[1]===kept[1]&&heads()[1].offsetParent!==null,'one visible row restores same group heading');
check(network===nf&&writes.length===nw,'headings/reopen/visibility add no request or storage write');
check(selectors().find(r=>r.getAttribute('data-name')==='unrelated_fixture')===rows.find(r=>r.getAttribute('data-name')==='unrelated_fixture'),'foreign row identity and relative order retained');
Lampa.Settings.listener.send('close');a.c.destroy();var b=mount();await wait();check(b.root.querySelectorAll('[data-cs-settings-heading]').length===4,'new native component after close has exactly four headings');
Lampa.Settings.listener.send('open',{name:'parser',body:$(b.root)});var copy=b.root.cloneNode(true);window.api.sync(copy);check(copy.querySelectorAll('[data-cs-settings-heading]').length===4,'non-own or detached body untouched');
result.textContent+='TOTAL '+pass+'\n';
}catch(e){result.textContent+='FAIL '+e.stack+'\n';}finally{var im=new Image();im.src='/result?v='+encodeURIComponent(JSON.stringify({w:innerWidth,h:innerHeight,result:result.textContent}));}};
})();

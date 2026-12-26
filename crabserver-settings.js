/* CrabServer plugin — @phariqueee. Upstream CrabServer core — Sheinices. */
(function () {
  'use strict';

  // The old filename and guard keep existing installation URLs compatible.
  if (window.crabserver_settings_loaded) return;
  window.crabserver_settings_loaded = true;
  var COMPONENT = 'crabserver_settings_status';
  var LAST = 'crabserver_discovery_last';
  var LIBRARY_BUTTON = 'crabserver_library_button';
  var SCAN_TIMEOUT = 1800;
  var COMPANION_URL = 'http://127.0.0.1:8091/discovery';
  var COMPANION_TIMEOUT = 2200,
    COMPANION_ATTEMPTS = 30,
    COMPANION_RETRY = 1000,
    COMPANION_WINDOW = 30000;
  var found = null,
    applyRow = null,
    servers = [];
  var scanCancel = null,
    scopeRevision = 0;
  var initialized = false,
    busy = false;
  var mainRow = null,
    detailRow = null,
    searchRow = null,
    searchTimer = null;
  var SEARCH_INTERVAL = 30000,
    SEARCH_AT = 'crabserver_discovery_started_at';
  var libraryRow = null, diagnosticsRow = null, settingsBody=null, settingsFocusTimer=null;
  var current = {
    state: 'checking',
    kind: '',
    url: '',
    detail: ''
  };
  // R39: explicitly selected, unauthenticated HTTPS server; inactive native
  // slot, no search or implicit fallback. Previous origin only in private IndexedDB.
  var REMOTE_KEY='crabserver_remote_mode_v1',REMOTE_POINTER='crabserver_remote_backup_v2',remoteMode=null,remoteBroken=false,remoteAvailable=false,
    remoteOwnedWrite=false,remoteJob=null,remoteRow=null,remoteStatus='unchecked',remoteRaw=null,remotePending=false;
  function remoteUrl(raw){
    if(typeof raw!=='string'||raw.length>254||typeof URL!=='function')return '';
    var m=/^https:\/\/([a-z0-9.-]+)(?::([0-9]{1,5}))?\/?$/i.exec(raw.trim());if(!m)return '';
    var h=m[1].toLowerCase(),port=m[2];if(h.length>253||port&&(+port<1||+port>65535||String(+port)!==port))return '';
    var labels=h.split('.');if(labels.length<2||labels.some(function(x){return !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x);}))return '';
    if(labels.every(function(x){return /^\d+$/.test(x);})){
      if(labels.length!==4||labels.some(function(x){return +x>255||String(+x)!==x;}))return '';
      var a=+labels[0],b=+labels[1],c=+labels[2];
      if(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0&&c===0||b===0&&c===2)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113)return '';
    }else if(!/[a-z]/.test(labels[labels.length-1])||/\.(?:local|localhost|home|lan|internal|onion)$/i.test(h))return '';
    try{var u=new URL(raw.trim());if(u.protocol!=='https:'||u.hostname!==h||u.username||u.password||u.pathname!=='/'||u.search||u.hash)return '';return u.origin;}catch(_){return '';}
  }
  function remoteSlotKey(s){return s==='two'?'torrserver_url_two':'torrserver_url';}
  function remoteRead(k,d){try{return Lampa.Storage.get(k,d);}catch(_){return d;}}
  function remoteCredentials(){
    try{var auth=Lampa.Storage.get('torrserver_auth',false),login=Lampa.Storage.get('torrserver_login',''),password=Lampa.Storage.get('torrserver_password','');if(typeof Lampa.Storage.value==='function'&&(Lampa.Storage.value('torrserver_auth',auth)!==auth||Lampa.Storage.value('torrserver_login',login)!==login||Lampa.Storage.value('torrserver_password',password)!==password))return true;return !(auth===false||auth==='false'||auth==='')||login!==''||password!=='';}catch(_){return true;}
  }
  function remoteSnapshot(){
    var one,two,selected;try{one=Lampa.Storage.get('torrserver_url','');two=Lampa.Storage.get('torrserver_url_two','');selected=Lampa.Storage.get('torrserver_use_link','one');}catch(_){return null;}
    if(typeof one!=='string'||typeof two!=='string'||(selected!=='one'&&selected!=='two'))return null;
    try{if(typeof Lampa.Storage.value==='function'&&[ ['torrserver_url',one],['torrserver_url_two',two],['torrserver_use_link',selected] ].some(function(x){return Lampa.Storage.value(x[0],x[1])!==x[1];}))return null;}catch(_){return null;}
    var vacant=selected==='one'?'two':'one',present=null;
    try{if(typeof Lampa.Storage.keys==='function'&&typeof Lampa.Storage.erase==='function'){var keys=Lampa.Storage.keys();if(Array.isArray(keys))present=keys.indexOf(remoteSlotKey(vacant))>=0;}}catch(_){}
    return {one:one,two:two,selected:selected,vacant:vacant,present:present,credentials:remoteCredentials()};
  }
  function remoteSnapshotSame(a,b){return !!a&&!!b&&a.one===b.one&&a.two===b.two&&a.selected===b.selected&&a.present===b.present&&a.credentials===b.credentials;}
  function remoteLocalBefore(v){
    if(v==='')return true;if(typeof v!=='string'||v.length>100)return false;
    var n=normalize(v);if(!n||!/^(?:http|https):\/\/(?:localhost|\[::1\]|\d{1,3}(?:\.\d{1,3}){3})(?::\d{1,5})?$/i.test(n))return false;
    if(smartServerLocal(n))return true;
    var m=/^https?:\/\/(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})(?::\d{1,5})?$/.exec(n);return !!m&&!!privatePrefix(m[1])&&+m[2]>=1&&+m[2]<=254;
  }
  function remoteReserve(v){return v===''||typeof v==='string'&&v.length<=254&&/^(?:https?:\/\/)?[a-z0-9.\[\]:-]+\/?$/i.test(v)&&(remoteLocalBefore(v)||!!remoteUrl(v));}
  function remotePointer(id,op){try{var s=window.localStorage,v=s.getItem(REMOTE_POINTER);if(op==='read')return v;if(op==='set'&&v===null){s.setItem(REMOTE_POINTER,id);return s.getItem(REMOTE_POINTER)===id;}if(op==='remove'&&v===id){s.removeItem(REMOTE_POINTER);return s.getItem(REMOTE_POINTER)===null;}return !op&&v===id;}catch(_){return false;}}
  function remoteBackupAvailable(){try{return !!window.indexedDB&&!!window.crypto&&typeof window.crypto.getRandomValues==='function';}catch(_){return false;}}
  function remoteBackupId(){try{var b=new Uint8Array(16);window.crypto.getRandomValues(b);return Array.prototype.map.call(b,function(v){return ('0'+v.toString(16)).slice(-2);}).join('');}catch(_){return '';}}
  function remoteBackup(x,mode,done){
    var id=x.backup,db,ended=false,timer=setTimeout(function(){finish(false);},4000);
    function finish(v){if(ended)return;ended=true;clearTimeout(timer);if(db)db.close();done(v);}
    try{var req=window.indexedDB.open('crabserver-private-remote',1);
      req.onupgradeneeded=function(){if(!req.result.objectStoreNames.contains('reserve'))req.result.createObjectStore('reserve');};
      req.onerror=req.onblocked=function(){finish(false);};
      req.onsuccess=function(){db=req.result;if(ended){db.close();return;}try{
        var tx=db.transaction('reserve',mode==='read'||mode==='recover'?'readonly':'readwrite'),st=tx.objectStore('reserve'),result=false,record={url:x.url,home:x.home,slot:x.slot,homeValue:x.homeValue,present:x.present,prior:x.prior};
        function same(v){return v&&v.url===x.url&&v.home===x.home&&v.slot===x.slot&&v.homeValue===x.homeValue&&v.present===x.present&&remoteReserve(v.prior)&&v.prior!==''&&v.prior!==x.url;}
        tx.onabort=tx.onerror=function(){finish(false);};tx.oncomplete=function(){finish(result);};
        if(mode==='write')st.add(record,id);
        var q=st.get(id);q.onsuccess=function(){var v=q.result;if(mode==='recover'){if(v){v.v=2;v.backup=id;if(remoteMarkerValid(v)&&v.prior!==undefined)result=v;}return;}if(!same(v))return;
          if(mode==='read')result=v.prior;else if(v.prior===x.prior){result=true;if(mode==='remove')st.delete(id);}
        };
      }catch(_){finish(false);}};
    }catch(_){finish(false);}
  }
  function remoteSlotView(s,k){var v=s[k],label=k==='one'?'Основной':'Резервный';return label+' · '+(k===s.selected?'выбран · ':'')+(v===''?'свободен':remoteReserve(v)?v.replace(/^https?:\/\//i,'').replace(/\/$/,''):'адрес скрыт');}
  function remotePlan(){
    var s=remoteSnapshot();if(!Lampa.Storage.listener||typeof Lampa.Storage.listener.follow!=='function')return {error:'Клиент не поддерживает надёжное отслеживание настроек.'};if(!remoteAvailable)return {error:'Локальное сохранение настроек недоступно. Удалённый режим не включён.'};
    if(!s)return {error:'Не удалось прочитать настройки серверов. Ничего не изменено.'};
    if(s.credentials)return {error:'В Lampa есть общая авторизация. Не меняем и не передаём её. Нужен клиент без этих данных.'};
    if(s[s.vacant]!==''&&(!s[s.selected]||!remoteReserve(s[s.vacant])))return {snapshot:s,error:'Выберите домашний сервер. Другой адрес должен быть без пути, параметров и логина. Ничего не изменено.'};
    if(!remoteLocalBefore(s[s.selected]))return {error:'Текущий адрес не распознан как домашний. Сначала выберите домашний сервер или пустой слот.'};
    return {snapshot:s};
  }
  function remoteMarkerValid(x){return !!x&&(x.v===1&&x.backup===undefined||x.v===2&&!!x.backup)&&!!x.url&&remoteUrl(x.url)===x.url&&(x.slot==='one'||x.slot==='two')&&(x.home==='one'||x.home==='two')&&x.home!==x.slot&&remoteLocalBefore(x.homeValue)&&(x.present===true||x.present===false||x.present===null)&&(x.backup===undefined?x.prior===undefined:typeof x.backup==='string'&&/^[a-f0-9]{32}$/.test(x.backup)&&x.present!==false&&!!x.homeValue&&(x.prior===undefined||x.prior!==''&&x.prior!==x.url&&remoteReserve(x.prior)));}
  function remoteInitMarker(){
    try{var store=window.localStorage;if(!store||typeof store.getItem!=='function'||typeof store.setItem!=='function'||typeof store.removeItem!=='function')return;
      var raw=store.getItem(REMOTE_KEY);remoteRaw=raw;remoteAvailable=true;if(raw===null||raw===undefined||raw===''){var id=remotePointer(null,'read');if(id===null)return;if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id)){remoteBroken=true;return;}remotePending=true;remoteBackup({backup:id},'recover',function(m){remotePending=false;if(!m||!remotePointer(id)||!remoteOwnMarker()){remoteBroken=true;remoteRender();return;}remoteMode=m;if(!remotePersist(m)){remoteBroken=true;remoteRender();return;}remoteReconcile(false);remoteRender();render();});return;}
      var x=typeof raw==='string'&&raw.length<=1024?JSON.parse(raw):null;if(!remoteMarkerValid(x)||x.v===1&&remotePointer(null,'read')!==null){remoteBroken=true;return;}remoteMode={v:x.v,url:x.url,slot:x.slot,home:x.home,homeValue:x.homeValue,present:x.present,detached:x.detached===true};if(x.backup!==undefined){remoteMode.backup=x.backup;if(!remotePointer(x.backup)){remoteBroken=true;return;}var m=remoteMode;remotePending=true;remoteBackup(m,'read',function(v){remotePending=false;if(remoteMode!==m||!remoteOwnMarker()||!remotePointer(m.backup)||!v){remoteBroken=true;remoteRender();return;}m.prior=v;remoteReconcile(false);remoteRender();render();});}
    }catch(_){if(remoteAvailable)remoteBroken=true;else remoteAvailable=false;}
  }
  function remoteOwnMarker(){try{return remoteAvailable&&window.localStorage.getItem(REMOTE_KEY)===remoteRaw&&(!remoteMode||!remoteMode.backup||remotePointer(remoteMode.backup));}catch(_){return false;}}
  function remotePersist(x){try{if(!remoteOwnMarker())return false;var m={};Object.keys(x).forEach(function(k){if(k!=='prior')m[k]=x[k];});var data=JSON.stringify(m);window.localStorage.setItem(REMOTE_KEY,data);if(window.localStorage.getItem(REMOTE_KEY)!==data)return false;remoteRaw=data;return true;}catch(_){return false;}}
  function remoteForget(){
    try{if(!remoteOwnMarker()||!remoteMode&&remotePointer(null,'read')!==null)return false;window.localStorage.removeItem(REMOTE_KEY);if(window.localStorage.getItem(REMOTE_KEY)!==null)return false;
      var old=remoteMode;remoteRaw=null;if(old&&old.backup){if(!remotePointer(old.backup,'remove')){remoteBroken=true;return false;}if(old.prior!==undefined)remoteBackup(old,'remove',function(){});}remoteMode=null;remoteBroken=false;remoteStatus='unchecked';return true;}catch(_){return false;}
  }
  function remoteModeBlocks(){return !!remoteMode||remoteBroken||remotePending;}
  function remoteMatch(x,s){return !!x&&!!s&&s[x.slot]===x.url&&s[x.home]===x.homeValue&&s.selected===x.slot;}
  function remoteIsActive(){return !remoteBroken&&!remotePending&&!!remoteMode&&remoteOwnMarker()&&!remoteMode.detached&&remoteMatch(remoteMode,remoteSnapshot())&&!remoteCredentials();}
  function remoteIdle(){try{return !busy&&!selectionBusy&&!smartServerTask&&!connectionDiagnostic&&!parserAutoPending&&!speedTestRunning&&!lifecycleRecovery&&!(window.document&&window.document.hidden)&&!!(Lampa.Player&&typeof Lampa.Player.opened==='function'&&!Lampa.Player.opened());}catch(_){return false;}}
  function remoteCancel(){var j=remoteJob;remoteJob=null;if(j&&j.cancel)j.cancel();}
  function remoteInvalidate(){remoteCancel();if(remoteModeBlocks()&&remoteStatus!=='detached'){remoteStatus='unchecked';remoteRender();render();}}
  function remoteQuietHome(){
    scopeRevision++;cancelSelectionRecovery();cancelLifecycleRecovery();smartServerStop('replaced');cancelSmartStartup();connectionAbort();
    if(parserAutoTimer){clearTimeout(parserAutoTimer);parserAutoTimer=null;}parserAutoRevision++;parserAutoLast='';
    invalidateLibraryPresence();found=null;servers=[];current={state:'checking',kind:'',url:'',detail:''};
  }
  function remoteSet(k,v){Lampa.Storage.set(k,v);return Lampa.Storage.get(k,'')===v;}
  function remoteClearSlot(x){
    var k=remoteSlotKey(x.slot);if(Lampa.Storage.get(k,'')!==x.url)return false;
    if(x.prior!==undefined)return remoteSet(k,x.prior);
    if(x.present===false&&typeof Lampa.Storage.erase==='function')Lampa.Storage.erase(k);else if(!remoteSet(k,''))return false;
    return Lampa.Storage.get(k,'')==='';
  }
  function remoteDetachNotice(){remoteStatus='detached';if(remoteMode&&!remoteMode.detached){remoteMode.detached=true;remotePersist(remoteMode);}remoteRender();}
  function remoteRestoreIfOwned(x,automatic){
    var s=remoteSnapshot();if(remotePending||remoteBroken||!remoteOwnMarker()||!s||s[x.slot]!==x.url||x.backup&&x.prior===undefined)return false;
    if(x.prior!==undefined&&(s[x.home]!==x.homeValue||x.detached))return false;
    // Never change a selection made elsewhere, or restore a changed home slot.
    if(s.selected===x.slot&&s[x.home]!==x.homeValue)return false;
    if(automatic&&(!remoteMatch(x,s)||!s.credentials))return false;
    var old=smartServerOwnedWrite;remoteOwnedWrite=true;smartServerOwnedWrite=true;
    try{
      if(s.selected===x.slot&&!remoteSet('torrserver_use_link',x.home))return false;
      var now=remoteSnapshot();if(!remoteOwnMarker()||!now||now.selected!==x.home||now[x.slot]!==x.url||now[x.home]!==s[x.home])return false;
      if(!remoteClearSlot(x))return false;
      var end=remoteSnapshot();if(!end||end[x.slot]!==(x.prior||'')||end[x.home]!==s[x.home]||end.selected!==x.home)return false;
      return remoteForget();
    }catch(_){return false;}finally{smartServerOwnedWrite=old;remoteOwnedWrite=false;}
  }
  function remoteReconcile(notify){
    if(remoteOwnedWrite||remotePending||remoteBroken||!remoteMode||remoteMode.backup&&remoteMode.prior===undefined)return;
    var x=remoteMode,s=remoteSnapshot();if(!remoteOwnMarker()){remoteBroken=true;remoteCancel();remoteRender();return;}if(!s){remoteDetachNotice();return;}
    if(s[x.slot]!==x.url){
      // A foreign edit took ownership. Do not write to either slot or start a check.
      if(x.prior!==undefined&&(s[x.slot]!==x.prior||s[x.home]!==x.homeValue||s.selected!==x.home)){remoteDetachNotice();return;}
      if(!remoteForget())remoteDetachNotice();else if(notify)libraryNotice('Адрес изменён в Lampa. Удалённый режим завершён.');return;
    }
    if(s.credentials&&remoteMatch(x,s)){
      remoteCancel();if(remoteRestoreIfOwned(x,true)){remoteQuietHome();if(notify)libraryNotice('Появилась авторизация. Домашний выбор восстановлен, авторизация не изменена.');}
      else remoteDetachNotice();return;
    }
    if(!remoteMatch(x,s)||s.credentials){remoteCancel();if(!(x.prior!==undefined&&s[x.home]===x.homeValue&&s.selected===x.home&&!s.credentials))remoteDetachNotice();else remoteStatus='unchecked';if(notify)libraryNotice('Настройки Lampa изменились. Автоматические проверки приостановлены. Проверьте раздел «Удалённый сервер».');}
  }
  function remoteLabel(){return remoteBroken||!remoteIsActive()?'Удалённый режим: нужна проверка':remoteStatus==='verified'?'Удалённый сервер: отвечает':remoteStatus==='failed'?'Удалённый сервер: связь не подтверждена':'Удалённый сервер: проверка вручную';}
  function remoteDescription(){return remoteBroken?'Сохранённое состояние не распознано. Настройки Lampa не меняем.':!remoteIsActive()?'Настройки изменились. Проверьте выбор в Lampa и завершите режим вручную.':remoteStatus==='verified'?'Последняя ручная проверка /echo успешна. Воспроизведение не проверено. Домашний автопоиск приостановлен.':remoteStatus==='failed'?'Ответ не подтверждён. Не переключаем на другой сервер.':'Домашний автопоиск приостановлен. Проверка только вручную.';}
  var REMOTE_DESCRIPTION='Свой HTTPS-сервер без общей авторизации; другой слот можно занять временно. Аренда TorrServer: tsarea.tv (ограниченный демодоступ). Условия на сайте стороннего сервиса.';
  function remoteRender(){try{var d=remoteRow&&remoteRow.querySelector('.settings-param__descr');if(d)d.textContent=remoteModeBlocks()?remoteDescription():REMOTE_DESCRIPTION;}catch(_){} }
  function remoteProbe(url,done){
    if(!url||remoteUrl(url)!==url||typeof fetch!=='function'||typeof AbortController!=='function'||typeof TextDecoder!=='function'){done({kind:'unsupported'});return function(){};}
    var endpoint=url+'/echo',ctl=new AbortController(),ended=false,reader=null,timer=null;
    function finish(r){if(ended)return;ended=true;clearTimeout(timer);done(r);}
    function stop(r){if(ended)return;try{ctl.abort();if(reader&&reader.cancel){var p=reader.cancel();if(p&&p.catch)p.catch(function(){});}}catch(_){}finish(r);}
    timer=setTimeout(function(){stop({kind:'no-response'});},4500);
    try{fetch(endpoint,{method:'GET',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:ctl.signal}).then(function(res){
      if(ended)return;if(!res||res.url!==endpoint||res.redirected||res.type==='opaque'||res.type==='opaqueredirect'){stop({kind:'unknown'});return;}
      if(res.status!==200){stop(typeof res.status==='number'&&res.status>=100&&res.status<=599&&Math.floor(res.status)===res.status?{kind:'http',status:res.status}:{kind:'unknown'});return;}
      if(!res.body||typeof res.body.getReader!=='function'){stop({kind:'unsupported'});return;}
      var size=0,decoder=new TextDecoder(),text='';reader=res.body.getReader();
      function next(){return reader.read().then(function(x){if(ended)return;if(x.done){text+=decoder.decode();var id=identify(text.trim());finish(id?{kind:'verified',identity:id}:{kind:'unknown'});return;}
        var len=x.value&&x.value.byteLength;if(typeof len!=='number'||len<1||size+len>512){stop({kind:'unknown'});return;}size+=len;text+=decoder.decode(x.value,{stream:true});return next();});}
      return next();
    }).catch(function(){stop({kind:'no-response'});});}catch(_){stop({kind:'no-response'});}
    return function(){stop({kind:'cancelled'});};
  }
  function remoteAdvice(r){
    if(r.kind==='unsupported')return 'Клиент не поддерживает безопасную HTTPS-проверку. Обновите Lampa или WebView.';
    if(r.kind==='http')return 'Получен HTTP '+r.status+'. Доступ к серверу не подтверждён. Общие логин и пароль не передавались.';
    if(r.kind==='unknown')return 'Не удалось подтвердить тип сервера по /echo. Настройки не изменены.';
    return 'HTTPS-ответ не подтверждён. Проверьте адрес, доступность, сертификат и разрешение CORS. Точную причину определить нельзя.';
  }
  function remoteCommit(job,url){
    if(remoteJob!==job||job.phase!=='confirm'||remoteModeBlocks()||!remoteIdle()||!remoteSnapshotSame(job.snapshot,remoteSnapshot())||remoteCredentials())return false;
    var s=job.snapshot;if(!s[s.vacant]&&remotePointer(null,'read')!==null)return false;var x={v:1,url:url,slot:s.vacant,home:s.selected,homeValue:s[s.selected],present:s.present,detached:false};
    if(s[s.vacant]!==''){x.v=2;x.prior=s[s.vacant];x.backup=job.backup;if(!x.backup||!remotePointer(x.backup)||job.prior!==x.prior)return false;}
    if(!remoteMarkerValid(x))return false;if(!remotePersist(x)){if(!remoteOwnMarker())remoteBroken=true;return false;}
    remoteMode=x;var old=smartServerOwnedWrite;remoteOwnedWrite=true;smartServerOwnedWrite=true;
    try{
      if(!remoteOwnMarker()||!remoteSnapshotSame(s,remoteSnapshot())||!remoteSet(remoteSlotKey(x.slot),url))throw Error('slot');
      var stage=remoteSnapshot();if(!remoteOwnMarker()||!stage||stage[x.slot]!==url||stage[x.home]!==x.homeValue||stage.selected!==x.home||stage.credentials)throw Error('changed');
      if(!remoteSet('torrserver_use_link',x.slot)||!remoteOwnMarker()||!remoteMatch(x,remoteSnapshot())||remoteCredentials())throw Error('select');
      remoteJob=null;remoteStatus='verified';remoteQuietHome();remoteRender();render();return true;
    }catch(_){
      // Roll back only our own values; if a foreign edit intervened retain marker for manual review.
      var a=remoteSnapshot();try{if(remoteOwnMarker()&&a&&a[x.home]===x.homeValue&&a[x.slot]===url){if(a.selected===x.slot)remoteSet('torrserver_use_link',x.home);a=remoteSnapshot();if(remoteOwnMarker()&&a&&a.selected===x.home&&a[x.home]===x.homeValue&&a[x.slot]===url&&remoteClearSlot(x)){var end=remoteSnapshot();if(end&&end[x.slot]===(x.prior||'')&&end[x.home]===x.homeValue&&end.selected===x.home)remoteForget();}}else if(remoteOwnMarker()&&a&&a[x.slot]===(x.prior||'')&&a[x.home]===x.homeValue&&a.selected===x.home)remoteForget();}catch(ignore){}
      remoteStatus='detached';remoteRender();return false;
    }finally{smartServerOwnedWrite=old;remoteOwnedWrite=false;}
  }
  function remoteActivate(job,url,done){
    var s=job.snapshot,prior=s[s.vacant];if(!prior){done(remoteCommit(job,url));return;}
    var id=remoteBackupId(),x={backup:id,url:url,home:s.selected,slot:s.vacant,homeValue:s[s.selected],present:s.present,prior:prior};
    if(!id||!remoteOwnMarker()||!remoteSnapshotSame(s,remoteSnapshot())||remoteJob!==job){done(false);return;}
    remoteBackup(x,'write',function(ok){if(!ok){done(false);return;}remoteBackup(x,'read',function(v){
      if(v!==prior||remoteJob!==job||!remoteOwnMarker()){remoteBackup(x,'remove',function(){});done(false);return;}
      if(!remotePointer(id,'set')){if(!remotePointer(id))remoteBackup(x,'remove',function(){});else remoteBroken=true;done(false);return;}job.backup=id;job.prior=prior;var result=remoteCommit(job,url);if(!result&&(!remoteMode||remoteMode.backup!==id)&&remoteOwnMarker()&&remotePointer(id,'remove'))remoteBackup(x,'remove',function(){});done(result);
    });});
  }
  function remoteConfirm(title,items,choose,onBack){
    if(!Lampa.Select||typeof Lampa.Select.show!=='function'){libraryNotice('В этом клиенте Lampa нет окна подтверждения. Ничего не изменено.');return false;}
    try{Lampa.Select.show({title:title,items:items,onBack:function(){if(onBack)onBack();returnToSettings();},onSelect:function(a){returnToSettings();if(a)choose(a.value);}});return true;}catch(_){return false;}
  }
  function remoteSlots(s,msg){remoteConfirm('Слоты TorrServer',[{title:remoteSlotView(s,'one'),subtitle:remoteSlotView(s,'two')+' · '+msg,value:'no'}],function(){});}
  function remoteInput(approved){
    var plan=remotePlan();if(plan.error){if(plan.snapshot)remoteSlots(plan.snapshot,plan.error);else libraryNotice(plan.error);return;}
    var s=plan.snapshot;if(s[s.vacant]!==''&&!approved){if(!remoteBackupAvailable()){remoteSlots(s,'Копия недоступна. Освободите другой слот вручную.');return;}remoteConfirm('Временно использовать другой слот?',[{title:remoteSlotView(s,s.selected),subtitle:'Домашний адрес не меняется.',value:'no'},{title:remoteSlotView(s,s.vacant),subtitle:'Временно заменить; прежний адрес сохраним и восстановим, если настройки не менялись.',value:'next'},{title:'Отмена',value:'no'}],function(v){if(v==='next'&&remoteSnapshotSame(s,remoteSnapshot()))remoteInput(true);});return;}if(!remoteIdle()||remoteJob){libraryNotice('Дождитесь окончания проверки или воспроизведения.');return;}
    if(typeof fetch!=='function'||typeof AbortController!=='function'||typeof TextDecoder!=='function'||typeof URL!=='function'||!Lampa.Input||typeof Lampa.Input.edit!=='function'){libraryNotice('Клиент не поддерживает безопасную HTTPS-проверку.');return;}
    if(!Lampa.Select||typeof Lampa.Select.show!=='function'){libraryNotice('Клиент не поддерживает окно подтверждения.');return;}
    var job={snapshot:plan.snapshot,cancel:null,phase:'input'};remoteJob=job;
    try{Lampa.Input.edit({title:'Ваш HTTPS-сервер',value:'',placeholder:'https://server.example',nosave:true,nomic:true,confirmOnly:true,onCancel:function(){if(remoteJob===job&&job.phase==='input')remoteCancel();returnToSettings();}},function(raw){
      returnToSettings();if(remoteJob!==job||job.phase!=='input')return;job.phase='probe';
      var url=remoteUrl(raw);if(!url||url===job.snapshot[job.snapshot.vacant]){remoteCancel();libraryNotice('Введите HTTPS-домен или публичный IPv4, порт по желанию. Без пути, параметров и логина.');return;}
      if(!remoteIdle()||!remoteSnapshotSame(job.snapshot,remoteSnapshot())){remoteCancel();libraryNotice('Настройки изменились. Повторите вручную.');return;}
      libraryNotice('Проверяем указанный сервер…');job.cancel=remoteProbe(url,function(r){
        if(remoteJob!==job)return;job.cancel=null;
        if(!remoteIdle()||!remoteSnapshotSame(job.snapshot,remoteSnapshot())){remoteCancel();return;}
        if(r.kind!=='verified'){remoteCancel();libraryNotice(remoteAdvice(r));return;}
        job.phase='confirm';if(!remoteConfirm('Сервер отвечает: '+r.identity.kind,[{title:'Подключить удалённый сервер',subtitle:url+' · HTTPS /echo отвечает; домашний адрес сохранится. '+(job.snapshot[job.snapshot.vacant]?'Временно заменим: '+remoteSlotView(job.snapshot,job.snapshot.vacant)+'. ':'')+'Воспроизведение не проверено. Возврат в этом разделе.',value:'yes'},{title:'Отмена',value:'no'}],function(v){if(remoteJob!==job)return;if(v==='yes'){if(job.activating)return;job.activating=true;remoteActivate(job,url,function(ok){if(ok){libraryNotice('Сервер выбран. Воспроизведение — в Lampa.');return;}libraryNotice('Настройки или копия не подтвердились. Проверьте выбор вручную.');if(remoteJob===job)remoteCancel();});return;}remoteCancel();},function(){if(remoteJob===job)remoteCancel();}))remoteCancel();
      });
    });}catch(_){remoteCancel();libraryNotice('Не удалось открыть ввод.');}
  }
  function remoteCheck(){
    if(!remoteIsActive()||!remoteIdle()||remoteJob){libraryNotice('Сначала завершите воспроизведение и проверьте настройки режима.');return;}
    var x=remoteMode,job={snapshot:remoteSnapshot(),cancel:null};remoteJob=job;job.cancel=remoteProbe(x.url,function(r){if(remoteJob!==job)return;remoteJob=null;if(!remoteIsActive()||!remoteSnapshotSame(job.snapshot,remoteSnapshot()))return;
      remoteStatus=r.kind==='verified'?'verified':'failed';remoteRender();render();libraryNotice(r.kind==='verified'?r.identity.kind+' ответил на /echo. Воспроизведение не проверено.':remoteAdvice(r));});
  }
  function remoteExit(){
    if(!remoteIdle()){libraryNotice('Сначала завершите воспроизведение или проверку.');return;}
    var x=remoteMode,broken=remoteBroken;
    remoteConfirm('Завершить удалённый режим?',[{title:broken?'Сбросить отметку режима':'Вернуться к домашнему серверу',subtitle:x&&x.prior?'Сохранённый '+(x.slot==='one'?'основной':'резервный')+' адрес: '+x.prior+' · при изменениях восстановите адрес вручную.':'Только ранее сохранённый слот, если его не меняли. Другие настройки не затрагиваем.',value:'yes'},{title:'Отмена',value:'no'}],function(v){
      if(v!=='yes'||!remoteIdle()||remoteMode!==x||remoteBroken!==broken)return;remoteCancel();
      if(broken){if(x&&x.backup){libraryNotice('Копия не подтверждена. Адреса не меняем.');return;}if(remoteForget()){remoteQuietHome();render();libraryNotice('Отметка режима удалена. Проверьте адреса Lampa вручную.');}return;}
      if(!x)return;if(!remoteRestoreIfOwned(x,false)){remoteReconcile(false);libraryNotice('Настройки изменились. Восстановите домашний выбор в TorrServer, затем завершите режим.');render();return;}
      remoteQuietHome();render();libraryNotice('Удалённый режим выключен. Домашний выбор сохранён.');startForegroundSelectionPoll();check(false);
    });
  }
  function remoteMenu(){
    if(remotePending){libraryNotice('Проверяем локальную копию…');return;}if(!remoteModeBlocks()){remoteInput();return;}
    var items=[];if(remoteIsActive())items.push({title:'Проверить соединение',subtitle:'Только выбранный HTTPS /echo, без поиска и авторизации.',value:'check'});
    items.push({title:'Завершить удалённый режим',value:'exit'},{title:'Отмена',value:'cancel'});
    remoteConfirm('Удалённый сервер',items,function(v){if(v==='check')remoteCheck();else if(v==='exit')remoteExit();});
  }
  function installRemoteMode(){
    remoteInitMarker();remoteReconcile(false);if(remoteMode&&(!Lampa.Storage.listener||typeof Lampa.Storage.listener.follow!=='function'))remoteDetachNotice();
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:'crabserver_remote_server_v1',type:'button'},field:{name:'Удалённый сервер',description:REMOTE_DESCRIPTION},onRender:function(item){remoteRow=element(item);remoteRender();},onChange:remoteMenu});
    if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){if(!remoteOwnedWrite&&e&&/^(torrserver_url|torrserver_url_two|torrserver_use_link|torrserver_auth|torrserver_login|torrserver_password|player_torrent)$/.test(String(e.name||''))){remoteCancel();remoteReconcile(true);remoteRender();}});
    if(window.document&&window.document.addEventListener)window.document.addEventListener('visibilitychange',function(){if(window.document.hidden)remoteInvalidate();});
    if(window.addEventListener){window.addEventListener('storage',function(e){if(e&&(e.key===REMOTE_KEY&&!remoteOwnMarker()||e.key===REMOTE_POINTER&&(!remoteMode||remoteMode.backup&&!remotePointer(remoteMode.backup)))){remoteCancel();remoteBroken=true;remoteRender();render();}});window.addEventListener('pagehide',remoteInvalidate);window.addEventListener('offline',remoteInvalidate);window.addEventListener('online',remoteInvalidate);}
    try{var connection=window.navigator&&(window.navigator.connection||window.navigator.mozConnection||window.navigator.webkitConnection);if(connection&&connection.addEventListener)connection.addEventListener('change',remoteInvalidate);}catch(_){} 
    if(Lampa.Player&&Lampa.Player.listener&&Lampa.Player.listener.follow)['create','start','ready','external','close','destroy'].forEach(function(e){Lampa.Player.listener.follow(e,remoteCancel);});
  }
  function normalize(url) {
    url = String(url || '').replace(/^\s+|\s+$/g, '').replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) url = 'http://' + url;
    // Do not send requests to other protocols or embedded credentials.
    return /^https?:\/\/[^\s/@?#]+(?:\/[^\s?#]*)?$/i.test(url) ? url : '';
  }
  function addresses() {
    if (remoteModeBlocks()) return [];
    var list = [],
      seen = {};
    function add(url, configured, slot) {
      url = normalize(url);
      if (url && !seen[url]) {
        seen[url] = true;
        list.push({
          url: url,
          configured: configured,
          slot: slot || ''
        });
      }
    }
    var primary = Lampa.Storage.get('torrserver_url', '');
    var secondary = Lampa.Storage.get('torrserver_url_two', '');
    if (String(Lampa.Storage.get('torrserver_use_link', 'one')) === 'two') {
      add(secondary, true, 'two');
      add(primary, true, 'one');
    } else {
      add(primary, true, 'one');
      add(secondary, true, 'two');
    }
    add('http://127.0.0.1:8090', false);
    return list;
  }

  // A single, explicitly selected RFC1918 IPv4 /24. No public addresses, ranges
  // larger than /24, DNS guessing, credentials, or additional ports.
  function privatePrefix(value) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\.0(?:\/24)?)?$/.exec(String(value || '').replace(/^\s+|\s+$/g, ''));
    if (!m) return '';
    var a = +m[1],
      b = +m[2],
      c = +m[3];
    if (a > 255 || b > 255 || c > 255) return '';
    if (!(a === 10 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168)) return '';
    return a + '.' + b + '.' + c;
  }
  // Fetch rejects redirects and omits credentials. The app/browser's own
  // network permissions and CORS still apply; do not bypass them.
  function probe(url, done) {
    if (typeof fetch !== 'function' || typeof AbortController !== 'function') {
      done(null);
      return function () {};
    }
    var controller = new AbortController(),
      finished = false,
      timer;
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      done(result);
    }
    timer = setTimeout(function () {
      controller.abort();
      finish(null);
    }, SCAN_TIMEOUT);
    try {
      fetch(url + '/echo', {
        method: 'GET',
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        targetAddressSpace: 'local',
        signal: controller.signal
      }).then(function (response) {
        if (response.status !== 200 || response.redirected) return null;
        return response.text();
      }).then(function (text) {
        var identity = text && identify(String(text).replace(/^\s+|\s+$/g, ''));
        finish(identity ? {
          kind: identity.kind,
          detail: identity.detail,
          url: url
        } : null);
      }, function () {
        finish(null);
      });
    } catch (e) {
      finish(null);
    }
    return function () {
      if (!finished) {
        controller.abort();
        finish(null);
      }
    };
  }
  function nativeAvailable() {
    try {
      return typeof AndroidJS !== 'undefined' && typeof AndroidJS.httpReq === 'function' && Lampa.Platform && Lampa.Platform.is('android') && typeof Lampa.Reguest === 'function';
    } catch (e) {
      return false;
    }
  }

  // R29: ordinary Smart-TV browser discovery, no Android bridge required.
  // Use only known platform APIs and a bounded private subnet, never guess a range.
  function isBrowserTV() {
    try {
      if (nativeAvailable() || Lampa.Platform && Lampa.Platform.is('android')) return false;
      if (Lampa.Platform && ['tizen','webos','orsay','netcast'].some(function (p) {return Lampa.Platform.is(p);})) return true;
      var ua = String(window.navigator && window.navigator.userAgent || '').toLowerCase();
      return /(?:tizen|web0s|webos|netcast|maple|smart-tv|smarttv)/.test(ua) && !/android/.test(ua);
    } catch (e) {return false;}
  }
  function privateTvAddress(raw) {
    var m = /^(?:http:\/\/)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{1,5}))?\/?$/i.exec(String(raw || '').trim());
    if (!m) return '';
    var a=+m[1],b=+m[2],c=+m[3],d=+m[4],port=m[5] ? +m[5] : 8090;
    if (m.slice(1,5).some(function (part) {return String(+part) !== part;}) || d<1 || d>254 || !privatePrefix(a+'.'+b+'.'+c) || !port || port>65535 || port===8091) return '';
    return 'http://'+a+'.'+b+'.'+c+'.'+d+':'+port;
  }
  function ipv4Number(raw) {
    var p=String(raw || '').split('.');
    if (p.length!==4 || p.some(function(v){return !/^\d{1,3}$/.test(v) || +v>255 || String(+v)!==v;})) return null;
    return (((+p[0]<<24)|(+p[1]<<16)|(+p[2]<<8)|+p[3])>>>0);
  }
  function ipv4String(n) {return [n>>>24,(n>>>16)&255,(n>>>8)&255,n&255].join('.');}
  function tvNetwork(ip,mask) {
    var address=ipv4Number(ip),m=ipv4Number(mask);
    if(address===null || m===null || !privateTvAddress(ip))return null;
    var bits=(~m)>>>0;
    if(bits>255 || bits<3 || ((bits&(bits+1))!==0))return null; // Only /24–/30.
    var first=(address&m)>>>0,last=(first+bits)>>>0;
    if(address===first || address===last)return null;
    return {ip:String(ip),mask:String(mask),first:first,last:last};
  }
  function readTvNetwork(done) {
    var stopped=false,request=null,timer=null;
    function finish(home){if(stopped)return;stopped=true;clearTimeout(timer);done(home);}
    timer=setTimeout(function(){try{if(request && request.cancel)request.cancel();}catch(e){}finish(null);},1800);
    if(!isBrowserTV()){finish(null);return function(){};}
    try {
      if(window.webapis && window.webapis.network && typeof window.webapis.network.getIp==='function' && typeof window.webapis.network.getSubnetMask==='function') {
        var n=window.webapis.network;finish(tvNetwork(n.getIp(),n.getSubnetMask()));
      } else if(window.webOS && window.webOS.service && typeof window.webOS.service.request==='function') {
        request=window.webOS.service.request('luna://com.palm.connectionmanager',{method:'getStatus',parameters:{subscribe:false},onSuccess:function(r){
          if(!r || r.returnValue===false){finish(null);return;}
          var homes=[r.wired,r.wifi].filter(function(x){return x && x.state==='connected';}).map(function(x){return tvNetwork(x.ipAddress,x.netmask);}).filter(Boolean);
          // Ambiguous interfaces: do not infer which network the browser is using.
          finish(homes.length===1 ? homes[0] : null);
        },onFailure:function(){finish(null);}});
      } else finish(null);
    } catch(e){finish(null);}
    return function(){if(!stopped){stopped=true;clearTimeout(timer);try{if(request && request.cancel)request.cancel();}catch(e){}}};
  }
  function tvProbe(url,done) {
    if(privateTvAddress(url)!==url || typeof fetch!=='function'){done(null);return function(){};}
    var ended=false,controller=typeof AbortController==='function'?new AbortController():null,timer=null,reader=null,endpoint=url+'/echo';
    function end(result){if(ended)return;ended=true;clearTimeout(timer);done(result);}
    function stop(){if(ended)return;try{if(reader)reader.cancel().catch(function(){});if(controller)controller.abort();}catch(e){}end(null);}
    timer=setTimeout(stop,SCAN_TIMEOUT);
    var options={method:'GET',credentials:'omit',redirect:'error',cache:'no-store',targetAddressSpace:'local'};
    if(controller)options.signal=controller.signal;
    try{fetch(endpoint,options).then(function(response){
      if(ended || response.status!==200 || response.redirected)return null;
      var len=response.headers && response.headers.get('Content-Length');
      if(len!==null && len!==undefined && (!/^\d+$/.test(len)||Number(len)>512))return null;
      if(response.body && typeof response.body.getReader==='function'){
        reader=response.body.getReader();var bytes=[];
        function read(){return reader.read().then(function(x){if(ended)return null;if(x.done)return bytes.map(function(n){return String.fromCharCode(n);}).join('');if(bytes.length+x.value.length>512){stop();return null;}for(var i=0;i<x.value.length;i++)bytes.push(x.value[i]);return read();});}return read();
      }
      // Without a streaming reader require an explicitly small response length.
      if(len===null || len===undefined)return null;return response.text();
    }).then(function(text){var identity=typeof text==='string' && text.length<=512 && identify(text.trim());end(identity?{url:url,kind:identity.kind,detail:identity.detail}:null);},function(){end(null);});}catch(e){end(null);}
    return stop;
  }
  function scanBrowserTV(known,onResult,done) {
    var cancelled=false,cancelNetwork=null,active=[],next=0,timer=null,begin=null,urls=[],count=0;
    function finish(reason){if(cancelled)return;cancelled=true;clearTimeout(begin);clearTimeout(timer);if(cancelNetwork)cancelNetwork();active.forEach(function(a){if(a.cancel)a.cancel();});done(reason,count);}
    function pump(){if(cancelled)return;while(active.length<12 && next<urls.length){
      (function(url){var task={cancel:null};active.push(task);task.cancel=tvProbe(url,function(r){
        if(cancelled)return;var i=active.indexOf(task);if(i>=0)active.splice(i,1);
        if(r){r.source='tv-browser';count++;onResult(r);}setTimeout(pump,0);
      });})(urls[next++]);
    }if(next===urls.length && !active.length)finish('complete');}
    begin=setTimeout(function(){if(typeof fetch!=='function'||typeof AbortController!=='function'){finish('unavailable');return;}cancelNetwork=readTvNetwork(function(home){
      if(cancelled)return;if(!home){finish('unavailable');return;}
      for(var i=home.first+1;i<home.last;i++){var ip=ipv4String(i);if(ip===home.ip)continue;var url=privateTvAddress(ip);if(url && known.indexOf(url)<0)urls.push(url);}
      timer=setTimeout(function(){finish('timeout');},42000);pump();
    });},0);
    return function(){finish('cancelled');};
  }
  function tvFallbackNote(reason) {return reason==='unavailable'?'Автопоиск недоступен на этом телевизоре':'Автопоиск не нашёл сервер';}
  function fallbackTvInput(reason,revision) {
    if(!isBrowserTV() || revision!==scopeRevision || servers.length || busy || !Lampa.Input || typeof Lampa.Input.edit!=='function')return;
    var open=true,previous=addresses().filter(function(x){return x.configured;}).map(function(x){return x.url+'|'+x.slot;}).join(',');
    libraryNotice(tvFallbackNote(reason)+'. Введите IP сервера один раз.');
    try{Lampa.Input.edit({title:tvFallbackNote(reason)+' — IP сервера',value:'',placeholder:'192.168.0.10:8090',nosave:true,nomic:true,confirmOnly:true,onCancel:function(){open=false;returnToSettings();}},function(raw){
      if(!open || revision!==scopeRevision)return;open=false;
      if(previous!==addresses().filter(function(x){return x.configured;}).map(function(x){return x.url+'|'+x.slot;}).join(',')){returnToSettings();libraryNotice('Адрес уже изменился. Повторите поиск.');return;}
      var url=privateTvAddress(raw);returnToSettings();
      if(!url){if(String(raw||'').trim())libraryNotice('Введите локальный IPv4 и необязательный порт.');return;}
      busy=true;show('checking','','','Проверка указанного сервера');
      tvProbe(url,function(result){busy=false;if(revision!==scopeRevision)return;if(!result){show('offline','',url,'Сервер не отвечает или доступ из браузера запрещён');return;}
        result.source='tv-browser';recordServer(result);found=result;show('found',result.kind,result.url,result.detail);connectCandidate(result);
      });
    });}catch(e){open=false;}
  }

  // Native companion snapshots may include services announced on non-default
  // ports. Only canonical RFC1918 IPv4 and exact loopback are accepted, with
  // explicit ports and without credentials, hostnames, paths or query strings.
  function companionAddress(value) {
    if (typeof value !== 'string' || value.length > 35) return '';
    var m = /^http:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/.exec(value);
    if (!m) return '';
    var a = +m[1],
      b = +m[2],
      c = +m[3],
      d = +m[4],
      port = +m[5];
    if (a > 255 || b > 255 || c > 255 || d > 255 || !port || port > 65535 || port === 8091) return '';
    if (value !== 'http://' + a + '.' + b + '.' + c + '.' + d + ':' + port) return '';
    if (a === 127 && b === 0 && c === 0 && d === 1) return value;
    return d >= 1 && d <= 254 && privatePrefix(a + '.' + b + '.' + c) ? value : '';
  }
  function companionIdentity(item) {
    if (!item || typeof item.version !== 'string' || item.version.length > 120) return null;
    if (item.name === 'CrabServer') {
      var crab = identify(item.version);
      if (!crab && /^v?\d/.test(item.version)) crab = identify('CrabServer ' + item.version);
      return crab && crab.kind === item.name ? crab : null;
    }
    if (item.name === 'TorrServer') {
      var torr = identify(item.version);
      return torr && torr.kind === item.name ? torr : null;
    }
    return null;
  }

  // A read-only local companion endpoint: no subnet probes or credentials are
  // issued through Android's redirect-following native HTTP bridge. Validate
  // the final response URL as well as a bounded protocol payload.
  function readCompanion(done) {
    if (!nativeAvailable()) {
      done(null);
      return function () {};
    }
    var finished = false,
      timer,
      req;
    function finish(snapshot) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (req && typeof req.clear === 'function') req.clear();
      done(snapshot);
    }
    timer = setTimeout(function () {
      finish(null);
    }, COMPANION_TIMEOUT);
    try {
      req = new Lampa.Reguest();
      req.timeout(1500);
      req.native(COMPANION_URL, function (res) {
        try {
          if (typeof res === 'string') res = JSON.parse(res);
          if (!res || res.currentUrl !== COMPANION_URL || typeof res.body !== 'string' || res.body.length > 65536) {
            finish(null);
            return;
          }
          var body = JSON.parse(res.body);
          if (!body || body.protocol !== 1 || !Array.isArray(body.servers) || body.servers.length > 256 || typeof body.scanning !== 'boolean') {
            finish(null);
            return;
          }
          var candidates = [],
            seen = {};
          body.servers.forEach(function (item) {
            var url = item && companionAddress(item.url);
            var identity = url && companionIdentity(item);
            if (identity && !seen[url]) {
              seen[url] = true;
              candidates.push({
                url: url,
                kind: identity.kind,
                detail: identity.detail,
                source: 'companion'
              });
            }
          });
          finish({
            servers: candidates,
            scanning: body.scanning
          });
        } catch (e) {
          finish(null);
        }
      }, function () {
        finish(null);
      }, null, {
        method: 'GET',
        type: 'GET',
        dataType: 'json',
        returnHeaders: true,
        timeout: 1500,
        headers: {}
      });
    } catch (e) {
      finish(null);
    }
    return function () {
      finish(null);
    };
  }

  // Read only a selection explicitly made in the same-device Android app.
  // Never transmit credentials or change servers while a player is open.
  var SELECTION_URL = 'http://127.0.0.1:8091/selection',
    SELECTION_LAST = 'crabserver_selection_revision',
    SELECTION_SLOT = 'crabserver_selection_slot',
    selectionBusy = false;
  function parseSelection(body) {
    if (!body || body.protocol !== 1 || !body.selection) return null;
    var selected = body.selection,
      url = companionAddress(selected.url),
      identity = url && companionIdentity(selected),
      revision = Number(selected.revision);
    if (!identity || !Number.isSafeInteger(revision) || revision <= 0) return null;
    return {
      url: url,
      kind: identity.kind,
      revision: revision
    };
  }
  function readAppSelection(done, includeEmpty) {
    if (!nativeAvailable()) {
      done(null);
      return;
    }
    var finished = false,
      req,
      timer;
    function finish(value) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (req && typeof req.clear === 'function') req.clear();
      done(value);
    }
    timer = setTimeout(function () {
      finish(null);
    }, 2200);
    try {
      req = new Lampa.Reguest();
      req.timeout(1500);
      req.native(SELECTION_URL, function (response) {
        try {
          if (typeof response === 'string') response = JSON.parse(response);
          if (!response || response.currentUrl !== SELECTION_URL || typeof response.body !== 'string' || response.body.length > 2048) {
            finish(null);
            return;
          }
          var body=JSON.parse(response.body), selection=parseSelection(body);
          finish(includeEmpty ? body && body.protocol===1 && (selection || body.selection===null) ? {selection:selection} : null : selection);
        } catch (ignore) {
          finish(null);
        }
      }, function () {
        finish(null);
      }, null, {
        method: 'GET',
        type: 'GET',
        dataType: 'json',
        returnHeaders: true,
        timeout: 1500,
        headers: {}
      });
    } catch (ignore) {
      finish(null);
    }
  }
  function canSyncSelection() {
    if (remoteModeBlocks()) return false;
    try {
      if (!nativeAvailable() || !Lampa.Player || typeof Lampa.Player.opened !== 'function' || Lampa.Player.opened() || window.document && window.document.hidden) return false;
      var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
      return !!active && ['main', 'category', 'full'].indexOf(active.component) >= 0 && String(Lampa.Storage.get('torrserver_auth', false)) !== 'true';
    } catch (ignore) {
      return false;
    }
  }
  function selectionHandled(selection) {
    var last = Lampa.Storage.get(SELECTION_LAST, null);
    return !!last && typeof last === 'object' && Number(last.revision) === selection.revision && last.url === selection.url;
  }
  function selectionSlot(selection) {
    var slots = ['one', 'two'],
      managed = Lampa.Storage.get(SELECTION_SLOT, null);
    function url(slot) {
      return normalize(Lampa.Storage.get(slot === 'one' ? 'torrserver_url' : 'torrserver_url_two', ''));
    }
    for (var i = 0; i < slots.length; i++) if (url(slots[i]) === selection.url) return slots[i];
    if (managed && slots.indexOf(managed.slot) >= 0 && url(managed.slot) === managed.url) return managed.slot;
    for (var j = 0; j < slots.length; j++) if (!url(slots[j])) return slots[j];
    // User explicitly chose the server in CrabServer TV. Keep the replaced
    // address locally so this action is reversible; never overwrite credentials.
    return String(Lampa.Storage.get('torrserver_use_link', 'one')) === 'two' ? 'two' : 'one';
  }
  function commitAppSelection(selection) {
    if (!canSyncSelection() || selectionHandled(selection)) return false;
    var ordered=nativeSelectionPrecedesOn(selection),mode=ordered?nativeModeFresh():null,
      priorGuard=ordered?smartGuardRead():null;
    // A native selection already present when Smart was explicitly enabled
    // can finish normal synchronization without consuming that newer consent.
    // A later manual choice (or missing ordering proof) always wins.
    if(ordered&&priorGuard&&priorGuard.revision===mode.revision&&priorGuard.blocked)return false;
    if(ordered){smartServerStop();smartServerLast=-1;}
    else if(smartServerRequested()||smartModeAndroid()&&smartGuardRead())smartServerDisable();
    var slot = selectionSlot(selection),
      key = slot === 'two' ? 'torrserver_url_two' : 'torrserver_url',
      old = normalize(Lampa.Storage.get(key, '')), writing=smartServerOwnedWrite;
    if(ordered)smartServerOwnedWrite=true;
    try{
      if (old !== selection.url) {
        var previous = Lampa.Storage.get(SELECTION_SLOT, null);
        var backup = previous && previous.slot === slot && previous.url === old ? previous.previous : old;
        Lampa.Storage.set(SELECTION_SLOT, {slot:slot,url:selection.url,previous:backup||''});
        Lampa.Storage.set(key, selection.url);
      }
      Lampa.Storage.set('torrserver_use_link', slot);
      Lampa.Storage.set(SELECTION_LAST, {revision:selection.revision,url:selection.url});
      if(ordered&&smartModeToken(nativeModeFresh())===smartModeToken(mode)&&
        smartGuardWrite(mode.revision,smartServerSignature(smartServerConfig()),false)){
        smartServerStartupDone=false;
        smartServerStartup();
      }
    }finally{smartServerOwnedWrite=writing;}
    foregroundSelectionOwned();
    activateInternalClient(selection.kind, selection.url);
    libraryNotice('Выбран в CrabServer TV: ' + selection.url);
    try{if(activeLibraryServer()===selection.url)supportJournalRecord('server_native_manual');}catch(_){}
    return true;
  }
  // The Android companion may start before its core has bound the local port.
  // Retry only this read-only explicit-selection handshake, never scan/replace a
  // server speculatively. Every attempt is bounded and tied to the saved settings.
  function selectionSignature() {
    return JSON.stringify(['torrserver_url','torrserver_url_two','torrserver_use_link','torrserver_auth'].map(function(key){
      return Lampa.Storage.get(key, '');
    }));
  }
  var selectionRecoveryTimer, selectionRecoveryEpoch = 0, selectionRecoveryState = null;
  function cancelSelectionRecovery() {
    selectionRecoveryEpoch++;
    clearTimeout(selectionRecoveryTimer);
    selectionRecoveryTimer = null;
    selectionRecoveryState = null;
  }
  function scheduleSelectionRecovery(delay, resumeOnly) {
    if (remoteModeBlocks()) return;
    // A mobile bridge may itself appear after Lampa initializes.
    try {
      if (!Lampa.Platform || !Lampa.Platform.is('android') ||
          window.document && window.document.hidden ||
          Lampa.Player && Lampa.Player.opened && Lampa.Player.opened()) return;
    } catch (ignore) {return;}
    var signature = selectionSignature(), revision = scopeRevision;
    if (selectionRecoveryState && selectionRecoveryState.signature === signature &&
        selectionRecoveryState.revision === revision) return;
    cancelSelectionRecovery();
    var epoch = selectionRecoveryEpoch, deadline = Date.now() + (resumeOnly?12000:30000), retryDelay = 1000, resumeAttempts=0;
    selectionRecoveryState = {signature:signature,revision:revision};
    function alive() {
      return epoch === selectionRecoveryEpoch && revision === scopeRevision &&
        signature === selectionSignature() && !(window.document && window.document.hidden) &&
        !(Lampa.Player && Lampa.Player.opened && Lampa.Player.opened());
    }
    function finish(result) {
      if (epoch !== selectionRecoveryEpoch) return;
      if (result !== 'retry' || !alive() || Date.now() + retryDelay >= deadline) {
        cancelSelectionRecovery(); return;
      }
      selectionRecoveryTimer = setTimeout(next, retryDelay);
      retryDelay = Math.min(5000, retryDelay * 2);
    }
    function next() {
      if (!alive() || Date.now() >= deadline) {finish('stop');return;}
      if (!canSyncSelection() || busy || selectionBusy) {finish('retry');return;}
      if(resumeOnly&&lifecycleRecovery){finish('retry');return;}
      if(resumeOnly&&++resumeAttempts>2){finish('stop');return;}
      syncAppSelection(finish, alive, false, resumeOnly);
    }
    selectionRecoveryTimer = setTimeout(next, delay || 0);
  }
  // Continue observing only the same-device Android loopback bridge after the
  // bounded startup recovery ends. No network scans, remote probes or writes on
  // empty/unchanged revisions. A changed Lampa choice gets a conservative fence:
  // first actual native snapshot establishes a floor, only a later revision wins.
  var foregroundSelectionTimer=null, foregroundSelectionSig='',
    foregroundSelectionFence=false, foregroundSelectionFloor=null;
  function foregroundSelectionOwned() {
    if(foregroundSelectionTimer!==null || foregroundSelectionSig)
      foregroundSelectionSig=selectionSignature();
  }
  function foregroundSelectionAllows(selection) {
    if(!foregroundSelectionFence)return true;
    if(foregroundSelectionFloor===null){foregroundSelectionFloor=selection.revision;return false;}
    return selection.revision>foregroundSelectionFloor;
  }
  function startForegroundSelectionPoll() {
    if (remoteModeBlocks()) return;
    try{if(!Lampa.Platform || !Lampa.Platform.is('android'))return;}catch(ignore){return;}
    if(foregroundSelectionTimer!==null)return;
    if(!foregroundSelectionSig)foregroundSelectionSig=selectionSignature();
    function tick(){
      foregroundSelectionTimer=null;
      var signature=selectionSignature();
      if(signature!==foregroundSelectionSig){
        foregroundSelectionSig=signature;foregroundSelectionFence=true;foregroundSelectionFloor=null;
      }
      if(!canSyncSelection()||busy||selectionBusy||selectionRecoveryState||lifecycleRecovery){schedule();return;}
      var revision=scopeRevision;
      syncAppSelection(function(){schedule();},function(){
        return canSyncSelection()&&revision===scopeRevision&&signature===selectionSignature();
      },true);
    }
    function schedule(){if(foregroundSelectionTimer===null)foregroundSelectionTimer=setTimeout(tick,15000);}
    schedule();
  }
  function syncAppSelection(done, valid, localOnly, resumeOnly) {
    done = done || function () {};
    valid = valid || function () {return true;};
    if (selectionBusy || !canSyncSelection() || !valid()) {done('retry');return;}
    selectionBusy = true;
    var signature = selectionSignature(), revision = scopeRevision;
    function stillValid() {
      return valid() && canSyncSelection() && revision === scopeRevision && signature === selectionSignature();
    }
    function finish(result) {selectionBusy = false; done(result);}
    readAppSelection(function (selection) {
      if (!stillValid()) {finish('stop');return;}
      if(resumeOnly&&selection){if(!selection.selection){finish('done');return;}selection=selection.selection;}
      if (!selection) {finish('retry');return;}
      if(resumeOnly && foregroundSelectionSig && signature!==foregroundSelectionSig){foregroundSelectionSig=signature;foregroundSelectionFence=true;foregroundSelectionFloor=null;}
      if((localOnly||resumeOnly) && !foregroundSelectionAllows(selection)){finish('done');return;}
      if(localOnly && (selection.kind!=='CrabServer'||!/^http:\/\/127\.0\.0\.1:/.test(selection.url))){finish('done');return;}
      if (selectionHandled(selection)) {
        // Do not reapply a handled choice over a later manual choice. If the
        // actual selected loopback is unchanged, verify availability on resume.
        if (localOnly) {
          if(selection.url===activeLibraryServer() && (current.state!=='online'||current.url!==selection.url)){
            probe(selection.url,function(result){
              if(stillValid()&&result&&result.kind===selection.kind){recordServer(result);show('online',result.kind,result.url,result.detail);activateInternalClient(result.kind,result.url);}
              finish('done');
            });
            return;
          }
        }else if (!resumeOnly && selection.url === activeLibraryServer() && !busy) check(false, false, true);
        finish('done'); return;
      }
      // Exact read-only WebView probe is required even after native discovery.
      probe(selection.url, function (result) {
        if (!stillValid()) {finish('stop');return;}
        if (!result || result.kind !== selection.kind) {finish('retry');return;}
        // The user may select a different server in the companion during probe.
        function verifyLatest(){
          if(!stillValid()){finish('stop');return;}
          readAppSelection(function(latest){
            if (!stillValid()) {finish('stop');return;}
            if (!latest || latest.url !== selection.url || latest.kind !== selection.kind ||
                latest.revision !== selection.revision) {finish('retry');return;}
            var committed = commitAppSelection(selection);
            if (committed) {
              if(localOnly){recordServer(result);show('online',result.kind,result.url,result.detail);}
              else if(resumeOnly){recordServer(result);current={state:'online',kind:result.kind,url:result.url,detail:result.detail};supportJournalConnection('online',result.kind);render();}
              else check(false);
            }
            finish(committed ? 'done' : 'retry');
          });
        }
        // Read ordering snapshot BEFORE the final fresh selection read.
        // Old/unavailable API keeps conservative manual priority.
        if(smartModeAndroid())refreshNativeSmartMode().then(verifyLatest);
        else verifyLatest();
      });
    }, !!resumeOnly);
  }

  // CrabServer plugin-link updater: fixed public stable sources only.
  // Does not load, execute or install a script. Only edits the existing enabled
  // own entry after opt-in, verified newer version, and exact persistence checks.
  function createPluginLinkMigration(d) {
    'use strict';
    var PAGE = 'https://phariqueee.github.io/lampa-plugins/c.js';
    var CDN_PREFIX = 'https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@';
    var RAW_PREFIX = 'https://raw.githubusercontent.com/phariqueee/lampa-plugins/';
    var COMPONENT = CDN_PREFIX + 'lampa-plugin/c.js';
    var RAW_MAIN = RAW_PREFIX + 'main/c.js';
    var MANIFESTS = [
      RAW_PREFIX + 'main/plugin-update.json',
      'https://phariqueee.github.io/lampa-plugins/plugin-update.json',
      CDN_PREFIX + 'lampa-plugin/plugin-update.json'
    ];
    var EXACT = [
      PAGE, CDN_PREFIX + 'cs/c.js', COMPONENT, RAW_MAIN,
      RAW_PREFIX + 'lampa-plugin/c.js',
      RAW_PREFIX + 'crabserver-settings/crabserver-check-header.js',
      CDN_PREFIX + '9e0b59b9f3d32bc039378cfc59bdb426212fddd1/c.js'
    ];
    var MIN = 25, MAX = 999999, SIZE = 512 * 1024;
    function integer(v) { return Number.isSafeInteger(v) && v >= MIN && v <= MAX; }
    function manifest(value) {
      try {
        var m = JSON.parse(value);
        if (!m || Object.keys(m).length !== 2 || !integer(m.versionCode) || m.ref !== 'r' + m.versionCode) return 0;
        // Reject duplicate keys, escaped keys and extra fields instead of relying
        // on JSON.parse's last-key-wins behaviour.
        var flat = value.replace(/\s+/g,'');
        var forward = JSON.stringify({versionCode:m.versionCode,ref:m.ref});
        var reverse = JSON.stringify({ref:m.ref,versionCode:m.versionCode});
        return flat === forward || flat === reverse ? m.versionCode : 0;
      } catch (ignore) { return 0; }
    }
    function pin(v) { return integer(v) ? CDN_PREFIX + 'r' + v + '/c.js' : ''; }
    function own(url, running, target) {
      // Match exact strings only. Arbitrary query/fragment, hostname or SHA is
      // never writable, even if the rest resembles our repository.
      if (typeof url !== 'string') return false;
      if (EXACT.indexOf(url) !== -1) return true;
      if (url.indexOf(CDN_PREFIX + 'r') !== 0 || !/\/c\.js$/.test(url)) return false;
      var n = url.slice(CDN_PREFIX.length + 1, -5);
      return /^\d+$/.test(n) && integer(+n) && String(+n) === n &&
        (+n <= running || +n === target) && url === pin(+n);
    }
    function looksLikeOwn(url) {
      if (typeof url !== 'string') return false;
      var base = url.split(/[?#]/)[0];
      if (base === PAGE || EXACT.indexOf(base) !== -1) return true;
      if (base.indexOf(CDN_PREFIX) === 0 && /\/c\.js$/.test(base) ||
          base.indexOf(RAW_PREFIX) === 0 && /\/(?:c|crabserver-settings|crabserver-check-header)\.js$/.test(base)) return true;
      // Normalized or encoded lookalikes count as ambiguous, never as writable.
      try {
        var parsed = new URL(url), host = parsed.hostname.toLowerCase(), path = decodeURIComponent(parsed.pathname);
        return host === 'phariqueee.github.io' && path.toLowerCase() === '/lampa-plugins/c.js' ||
          host === 'cdn.jsdelivr.net' && /^\/gh\/phariqueee\/lampa-plugins@[^/]+\/c\.js$/i.test(path) ||
          host === 'raw.githubusercontent.com' && /^\/phariqueee\/lampa-plugins\/[^/]+\/(?:c|crabserver-settings|crabserver-check-header)\.js$/i.test(path);
      } catch (ignore) { return false; }
    }
    function readSnapshot(running, target) {
      try {
        if (!d.plugins || typeof d.plugins.get !== 'function' ||
            typeof d.plugins.save !== 'function' ||
            !d.storage || typeof d.storage.value !== 'function') return null;
        var list = d.plugins.get();
        if (!Array.isArray(list)) return null;
        var live = JSON.stringify(list);
        var stored = JSON.parse(d.storage.value('plugins', ''));
        if (!Array.isArray(stored) || JSON.stringify(stored) !== live) return null;
        var matching = list.filter(function (p) {
          return looksLikeOwn(typeof p === 'string' ? p : p && p.url);
        });
        if (matching.length !== 1) return null;
        var entry = matching[0];
        if (!entry || typeof entry !== 'object' ||
            !own(entry.url, running, target) ||
            !(entry.status === 1 || entry.status === true)) return null;
        return {entry:entry, url:entry.url, json:live, list:list};
      } catch (ignore) { return null; }
    }
    function artifactVersion(code) {
      if (typeof code !== 'string' || code.length < 24 || code.length > SIZE) return 0;
      // The production release marker must appear exactly once as a declaration.
      var matches = code.match(/^  var PLUGIN_RELEASE_CODE = [0-9]+,$/gm);
      if (!matches || matches.length !== 1) return 0;
      var n = +(matches[0].match(/= ([0-9]+),$/) || [])[1];
      return integer(n) ? n : 0;
    }
    function read(url, max) {
      return Promise.resolve().then(function () {
        return d.read(url, max);
      }).then(function (value) {
        return typeof value === 'string' && value.length <= max ? value : null;
      }, function () { return null; });
    }
    function readManifest() {
      return Promise.all(MANIFESTS.map(function (url) {
        return read(url, 2048).then(function (value) { return manifest(value); });
      })).then(function (values) { return Math.max.apply(null, values); });
    }
    function chooseArtifact(version, current) {
      var urls = [PAGE, RAW_MAIN, COMPONENT, pin(version)];
      return Promise.all(urls.map(function (url) { return read(url, SIZE); }))
        .then(function (codes) {
          var pinned = codes[3];
          var stable = codes.slice(0,3).filter(function (code) {
            return artifactVersion(code) === version;
          });
          // A current permanent address needs no write even if the pinned CDN
          // is temporarily unavailable; reject conflicting same-version files.
          if (current === PAGE && artifactVersion(codes[0]) === version) {
            return stable.every(function (code) { return code === codes[0]; }) &&
              (artifactVersion(pinned) !== version || pinned === codes[0]) ? PAGE : '';
          }
          if (artifactVersion(pinned) !== version) return '';
          // At least one stable branch must actually serve identical release
          // bytes. Conflicting same-version script copies are a hard stop.
          if (!stable.length || stable.some(function (code) { return code !== pinned; })) return '';
          return codes[0] === pinned ? PAGE : pin(version);
        });
    }
    function write(snapshot, running, target, url) {
      // Re-check the exact list after asynchronous network checks. Do not
      // overwrite any concurrent changes or a disabled/newly duplicated entry.
      if (!d.approved()) return 'not-approved';
      var now = readSnapshot(running, target);
      if (!now || now.entry !== snapshot.entry || now.json !== snapshot.json)
        return 'changed';
      if (now.url === url) return 'already-current';
      var expected = JSON.parse(now.json);
      var index = now.list.indexOf(now.entry);
      expected[index].url = url;
      var expectedJson = JSON.stringify(expected);
      try {
        now.entry.url = url;
        if (now.entry.url !== url) return 'not-writable';
        d.plugins.save();
        var after = readSnapshot(running, target);
        if (after && after.entry === now.entry && after.json === expectedJson)
          return 'updated';
      } catch (ignore) {}
      // Best-effort restore only our own prior URL. Never replay a stale full list.
      try {
        var list = d.plugins.get();
        if (!Array.isArray(list) || list.indexOf(now.entry) < 0 ||
            now.entry.url !== url) return 'save-unverified';
        now.entry.url = snapshot.url;
        if (JSON.stringify(list) === snapshot.json) {
          d.plugins.save();
          var restored = readSnapshot(running, target);
          if (restored && restored.json === snapshot.json) return 'save-rolled-back';
        }
      } catch (ignore) {}
      return 'save-unverified';
    }
    function migrate(version, running) {
      if (!integer(version) || !integer(running) || version <= running)
        return Promise.resolve('not-newer');
      if (!d.approved()) return Promise.resolve('not-approved');
      var snapshot = readSnapshot(running, version);
      if (!snapshot) return Promise.resolve('ambiguous-or-unsupported');
      return chooseArtifact(version, snapshot.url).then(function (url) {
        if (!url) return 'artifact-unverified';
        return write(snapshot, running, version, url);
      });
    }
    function brand(running) {
      if(!integer(running))return 'unsupported';
      var snapshot=readSnapshot(running,running);
      if(!snapshot)return 'ambiguous-or-unsupported';
      var entry=snapshot.entry, patch={};
      // Respect names explicitly edited by the user; replace only absent or
      // well-known default/old project labels on the unique own enabled row.
      if(!entry.name || ['Без названия','No name','CrabServer / TorrServer','Краб'].indexOf(entry.name)>=0)patch.name='CrabServer';
      if(!entry.author || entry.author==='@lampa' || entry.author==='phariqueee')patch.author='@phariqueee';
      if(!Object.keys(patch).length)return 'already-branded';
      var expected=JSON.parse(snapshot.json), index=snapshot.list.indexOf(entry), keys=Object.keys(patch);
      keys.forEach(function(k){expected[index][k]=patch[k];});
      var expectedJson=JSON.stringify(expected);
      try {
        keys.forEach(function(k){entry[k]=patch[k];});
        if(JSON.stringify(snapshot.list)!==expectedJson)throw new Error('metadata write');
        d.plugins.save();
        var after=readSnapshot(running,running);
        if(after && after.entry===entry && after.json===expectedJson)return 'branded';
      } catch(ignore) {}
      // Restore only the fields we changed, never replay a stale whole list.
      try {
        var list=d.plugins.get(), previous=JSON.parse(snapshot.json)[index];
        if(!Array.isArray(list)||list.indexOf(entry)<0||entry.url!==snapshot.url)return 'save-unverified';
        keys.forEach(function(k){
          if(entry[k]!==patch[k])return;
          if(Object.prototype.hasOwnProperty.call(previous,k))entry[k]=previous[k];else delete entry[k];
        });
        if(JSON.stringify(list)===snapshot.json){d.plugins.save();return 'save-rolled-back';}
      }catch(ignore){}
      return 'save-unverified';
    }
    return {readManifest:readManifest, migrate:migrate, brand:brand, own:own,
      manifest:manifest, artifactVersion:artifactVersion, pin:pin,
      chooseArtifact:chooseArtifact};
  }

  var PLUGIN_RELEASE_CODE = 40,
    PLUGIN_LINK_AUTO = 'crabserver_plugin_auto_link';
  var pluginVersionBusy = false;
  function pluginLinkApproved() {
    try { return String(Lampa.Storage.get(PLUGIN_LINK_AUTO, true)) === 'true'; }
    catch (ignore) { return false; }
  }
  // Bounded unauthenticated read of fixed project-owned HTTPS URLs only.
  // Never create a script element or evaluate downloaded bytes.
  function readPluginPublicText(url, max) {
    var abort = new AbortController(), timer;
    function consume() {
      return fetch(url, {method:'GET',mode:'cors',credentials:'omit',
        cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:abort.signal})
      .then(function (res) {
        if (!res || res.status !== 200 || res.redirected !== false || res.url !== url ||
            !res.body || typeof res.body.getReader !== 'function') return null;
        var length = res.headers && res.headers.get('content-length');
        if (length && (/^\d+$/.test(length) && +length > max)) {
          abort.abort(); return null;
        }
        var reader = res.body.getReader(),
          decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),
          text = '', total = 0;
        function readNext() {
          return reader.read().then(function (chunk) {
            if (chunk.done) return text + decoder.decode();
            total += chunk.value.byteLength;
            if (total > max) { abort.abort(); return null; }
            text += decoder.decode(chunk.value, {stream:true});
            return readNext();
          });
        }
        return readNext();
      });
    }
    var timeout = new Promise(function (resolve) {
      timer = setTimeout(function () { abort.abort(); resolve(null); }, max <= 2048 ? 4000 : 7000);
    });
    return Promise.race([Promise.resolve().then(consume).catch(function () { return null; }),timeout])
      .then(function (value) { clearTimeout(timer); return value; },
        function () { clearTimeout(timer); return null; });
  }
  function brandInstalledPlugin() {
    try {return createPluginLinkMigration({plugins:Lampa.Plugins,storage:Lampa.Storage}).brand(PLUGIN_RELEASE_CODE);}
    catch(ignore){return 'unsupported';}
  }
  function checkPluginVersion() {
    if (pluginVersionBusy || typeof fetch !== 'function' ||
        typeof AbortController !== 'function' || typeof TextDecoder !== 'function') return;
    pluginVersionBusy = true;
    var updater = createPluginLinkMigration({
      plugins:Lampa.Plugins,storage:Lampa.Storage,approved:pluginLinkApproved,
      read:readPluginPublicText
    });
    return updater.readManifest().then(function (version) {
      if (!(version > PLUGIN_RELEASE_CODE)) return;
      var last = Number(Lampa.Storage.get('crabserver_plugin_notice_version', 0));
      return updater.migrate(version, PLUGIN_RELEASE_CODE).then(function (result) {
        if (result === 'updated') {
          Lampa.Storage.set('crabserver_plugin_notice_version', version);
          libraryNotice('Ссылка плагина проверена и обновлена. Новая версия загрузится при следующем запуске Lampa.');
        } else if (version > last) {
          Lampa.Storage.set('crabserver_plugin_notice_version', version);
          libraryNotice(result === 'already-current' ?
            'Новая версия плагина доступна по текущей ссылке. Перезапустите Lampa.' :
            'Доступна новая версия плагина CrabServer. Откройте CrabServer TV → Плагин и обновите ссылку.');
        }
      });
    }).then(function () { pluginVersionBusy = false; },
      function () { pluginVersionBusy = false; });
  }

  // No persistent timer: a bounded read of the ongoing companion scan during
  // an explicit search/autostart only. This endpoint never starts a scan.
  function collectCompanion(onSnapshot, done) {
    var stopped = false,
      attempts = 0,
      timer,
      cancel,
      mostRecent = null,
      deadline = Date.now() + COMPANION_WINDOW;
    function finish(snapshot) {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      done(snapshot);
    }
    function next() {
      if (stopped) return;
      attempts++;
      cancel = readCompanion(function (snapshot) {
        if (stopped) return;
        if (!snapshot) {
          finish(mostRecent);
          return;
        }
        mostRecent = snapshot;
        onSnapshot(snapshot);
        if (!snapshot.scanning || attempts >= COMPANION_ATTEMPTS || Date.now() + COMPANION_RETRY >= deadline) {
          finish(snapshot);
          return;
        }
        timer = setTimeout(next, COMPANION_RETRY);
      });
    }
    // Ensures caller installs its cancellation handle even if a native callback
    // returns immediately on some clients.
    timer = setTimeout(next, 0);
    return function () {
      if (!stopped) {
        stopped = true;
        clearTimeout(timer);
        if (cancel) cancel();
      }
    };
  }
  function configuredAuth(item) {
    if (remoteModeBlocks()) return '';
    if (!item.configured || String(Lampa.Storage.get('torrserver_auth', false)) !== 'true') return '';
    var pair = Lampa.Storage.get('torrserver_login', '') + ':' + Lampa.Storage.get('torrserver_password', '');
    return 'Basic ' + btoa(unescape(encodeURIComponent(pair)));
  }
  function browserEcho(item, done) {
    if (remoteModeBlocks()) {done(0,'',false);return;}
    var xhr,
      finished = false;
    function end(status, text, confirmed) {
      if (finished) return;
      finished = true;
      done(status, String(text || '').replace(/^\s+|\s+$/g, ''), confirmed===true);
    }
    try {
      xhr = new XMLHttpRequest();
      xhr.open('GET', item.url + '/echo', true);
      xhr.timeout = 7000;
      // Do not send stored credentials to an inferred, unconfigured address.
      var auth = configuredAuth(item);
      if (auth) xhr.setRequestHeader('Authorization', auth);
      xhr.onload = function () {
        end(xhr.status, xhr.responseText, true);
      };
      xhr.onerror = xhr.ontimeout = xhr.onabort = function () {
        end(0);
      };
      xhr.send(null);
    } catch (e) {
      end(0);
    }
  }

  // The Android client exposes a native HTTP bridge. Use it only for the
  // user's configured endpoints and loopback, not for a range of unknown IPs:
  // the bridge does not expose a no-redirect setting.
  function getEcho(item, done) {
    if (remoteModeBlocks()) {done(0,'',false);return;}
    if (!nativeAvailable()) {
      browserEcho(item, done);
      return;
    }
    var finished = false,
      timer,
      url = item.url + '/echo',
      headers = {};
    function finish(status, text, fallback, confirmed) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (fallback) browserEcho(item, done);else done(status, String(text || '').replace(/^\s+|\s+$/g, ''), confirmed===true);
    }
    function sameUrl(a, b) {
      if (a === b) return true;
      try {
        return new URL(a).href === new URL(b).href;
      } catch (e) {
        return false;
      }
    }
    timer = setTimeout(function () {
      finish(0, '', true);
    }, 6500);
    try {
      var auth = configuredAuth(item);
      if (auth) headers.Authorization = auth;
      var req = new Lampa.Reguest();
      req.timeout(5000);
      req.native(url, function (res) {
        if (typeof res === 'string') {
          try {
            res = JSON.parse(res);
          } catch (e) {
            res = null;
          }
        }
        if (!res || !res.currentUrl || !sameUrl(res.currentUrl, url) || typeof res.body !== 'string') {
          finish(0, '', true);
          return;
        }
        finish(200, res.body, false, true);
      }, function (err) {
        var status = Number(err && (err.status || err.code));
        if (status >= 400 && status <= 599) finish(status, '', false, !!err&&err.status!==undefined&&Number(err.status)===status);else finish(0, '', true);
      }, null, {
        method: 'GET',
        type: 'GET',
        dataType: 'json',
        returnHeaders: true,
        timeout: 5000,
        headers: headers
      });
    } catch (e) {
      finish(0, '', true);
    }
  }
  function identify(text) {
    var crab = /^(?:1\.2\s+)?CrabServer[\s.:_-]+v?(\d+(?:\.\d+)*(?:[-+][\w.-]+)?)$/i.exec(text);
    if (crab) return {
      kind: 'CrabServer',
      detail: 'v' + crab[1]
    };
    var torr = /^(MatriX\.\d+(?:\.\d+)*(?:[-+][\w.-]+)?)$/i.exec(text);
    if (torr) return {
      kind: 'TorrServer',
      detail: torr[1]
    };
    var legacy = /^(1\.2\.\d+(?:\.\d+)*)$/.exec(text);
    if (legacy) return {
      kind: 'TorrServer',
      detail: legacy[1]
    };
    return null;
  }
  function element(value) {
    return value && (value.nodeType ? value : value[0]);
  }
  function label() {
    if (remoteModeBlocks()) return remoteLabel();
    if(current.lifecycleUnconfirmed)return 'CrabServer / TorrServer: связь не подтверждена';
    return (current.kind || 'CrabServer / TorrServer') + ': ' + (current.state === 'online' ? 'доступен' : current.state === 'found' ? 'найден — подключить' : current.state === 'scanning' ? 'поиск в сети…' : current.state === 'auth' ? 'нужна авторизация' : current.state === 'offline' ? 'нет связи' : 'проверка…');
  }
  function color() {
    if(remoteModeBlocks())return remoteIsActive()&&remoteStatus==='verified'?'#25c768':'#e5b34d';
    if(current.lifecycleUnconfirmed)return '#e5b34d';
    return current.state === 'online' ? '#25c768' : current.state === 'found' || current.state === 'scanning' ? '#e5b34d' : current.state === 'auth' ? '#e5b34d' : current.state === 'offline' ? '#ed4545' : '';
  }
  function recordServer(result) {
    if (remoteModeBlocks()) return;
    if (!result || !result.url) return;
    if(smartServerEnabled()&&result.source==='tv-browser'){result.smartSeen=Date.now();result.smartScope=scopeRevision;}
    for (var i = 0; i < servers.length; i++) {
      if (servers[i].url === result.url) {
        if (result.source !== 'companion' || servers[i].source === 'companion') servers[i] = result;
        return;
      }
    }
    servers.push(result);
  }
  function searchRemaining(now) {
    var last = Number(Lampa.Storage.get(SEARCH_AT, 0)),
      age = (now === undefined ? Date.now() : now) - last;
    return last > 0 && age >= 0 ? Math.max(0, Math.ceil((SEARCH_INTERVAL - age) / 1000)) : 0;
  }
  function markSearchStarted() {
    Lampa.Storage.set(SEARCH_AT, Date.now());
    renderSearchControl();
  }
  function refreshOwnSettingsFocus() {
    // Official Settings component binds every .selector after onRender. Keep
    // the class intact even for hidden rows, then rebuild only this component's
    // visible focus collection once the controller is active.
    if(settingsFocusTimer!==null || !settingsBody)return;
    settingsFocusTimer=setTimeout(function(){
      settingsFocusTimer=null;
      try{
        var c=Lampa.Controller, active=c&&c.enabled&&c.enabled(), body=settingsBody;
        syncOwnSettingsHeadings(body);
        if(!body || !active || active.name!=='settings_component' ||
           !body.querySelector || !body.querySelector('[data-name="crabserver_check_header_run"]') ||
           typeof c.collectionSet!=='function'||typeof c.collectionFocus!=='function')return;
        var last=body.querySelector('.selector.focus');
        if(last&&last.offsetParent===null)last=body.querySelector('[data-name="crabserver_check_header_run"]');
        c.collectionSet(body,false,true);
        c.collectionFocus(last,body,true);
      }catch(ignore){}
    },0);
  }
  function setOwnRowVisible(row, visible) {
    if(!row)return;
    visible=!!visible;
    if(row._csVisible===visible)return;
    row._csVisible=visible;
    if(row.style)row.style.display=visible?'':'none';
    row.hidden=!visible;
    if(row.classList&&row.classList.toggle)row.classList.toggle('hide',!visible);
    if(row.setAttribute)row.setAttribute('aria-hidden',visible?'false':'true');
    refreshOwnSettingsFocus();
  }
  function statusAvailable() {return current.state==='online'||current.state==='found';}
  function smartChooserHidden() {
    return !busy && current.state==='online' && current.kind==='CrabServer' &&
      current.url===activeLibraryServer() && smartServerEnabled() && smartServerConsent() &&
      (smartServerLocal(current.url) || (smartServerVerifiedSig===smartServerSignature(smartServerConfig()) &&
       Date.now()-smartServerVerifiedAt>=0 && Date.now()-smartServerVerifiedAt<SMART_SERVER_COOLDOWN));
  }
  function torrentPlayerInner() {
    try {
      var configured = readParser('player_torrent','inner');
      if(configured===undefined || configured===null || configured==='')configured=Lampa.Storage.get('player_torrent','inner');
      return String(configured)==='inner';
    } catch(ignore) {return false;}
  }
  function placeOwnSettingsRow(root) {
    if(!root || !root.querySelectorAll)return false;
    var own=root.querySelectorAll('[data-component="'+COMPONENT+'"]'),
      torr=root.querySelectorAll('[data-component="server"], [data-component="torrserver"]'), tmdb=root.querySelectorAll('[data-component="tmdb"]');
    if(own.length!==1||torr.length!==1||tmdb.length!==1)return false;
    var node=own[0], from=torr[0], stop=tmdb[0], parent=node.parentNode;
    if(!parent||parent!==from.parentNode||parent!==stop.parentNode||typeof parent.insertBefore!=='function')return false;
    var after=from.nextSibling, iter=after;
    while(iter && iter!==stop)iter=iter.nextSibling;
    if(iter!==stop)return false;
    if(after!==node)parent.insertBefore(node,after);
    return true;
  }
  function renderSearchControl() {
    if(remoteModeBlocks()){if(searchTimer){clearTimeout(searchTimer);searchTimer=null;}setOwnRowVisible(searchRow,false);return;}
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
    if (!searchRow || !searchRow.querySelector) return;
    setOwnRowVisible(searchRow,!statusAvailable());
    if(statusAvailable())return;
    var name = searchRow.querySelector('.settings-param__name'),
      remaining = searchRemaining();
    if (name) {
      name.textContent = 'Повторить поиск';
      if (remaining && searchRow.ownerDocument) {
        var timer = searchRow.ownerDocument.createElement('span');
        timer.textContent = '00:' + ('0' + remaining).slice(-2);
        if (timer.style) {
          timer.style.cssFloat = 'right';
          timer.style.marginLeft = '1em';
        }
        name.appendChild(timer);
      }
    }
    if (searchRow.style) searchRow.style.opacity = remaining || busy ? '.45' : '';
    if (searchRow.setAttribute) searchRow.setAttribute('aria-disabled', remaining || busy ? 'true' : 'false');
    if (remaining) searchTimer = setTimeout(renderSearchControl, 1000);
  }
  function detailStatus(status) {
    if(remoteModeBlocks())return {name:remoteLabel(),description:remoteDescription()};
    if(status.lifecycleUnconfirmed)return {name:'CrabServer / TorrServer: связь не подтверждена',description:status.detail};
    return {
      name: (status.kind || 'CrabServer') + ': ' + (status.state === 'online' || status.state === 'found' ? 'доступен' : status.state === 'offline' ? 'недоступен' : status.state === 'auth' ? 'нужна авторизация' : 'проверка…'),
      description: (status.url ? status.url : '') + (status.state === 'found' ? ' · ещё не выбран' : '') + (status.state === 'offline' && status.detail ? ' · ' + status.detail : '') + smartServerExplanation(status)
    };
  }
  function render() {
    remoteRender();
    renderSearchControl();
    renderNativeSmartMode();
    if (mainRow) {
      var mainName = mainRow.querySelector('.settings-folder__name');
      if (mainName) {
        mainName.textContent = label();
        mainName.style.color = color();
      }
    }
    setOwnRowVisible(libraryRow,libraryPresenceKnown());
    setOwnRowVisible(diagnosticsRow,!remoteModeBlocks()&&torrentPlayerInner());
    if (applyRow) {
      setOwnRowVisible(applyRow,!remoteModeBlocks()&&!smartChooserHidden());
      var applyDescr = applyRow.querySelector('.settings-param__descr');
      if (applyDescr) {
        var prefix = busy && current.state === 'scanning' ? 'Дождитесь окончания поиска · ' : '';
        applyDescr.textContent = prefix + (servers.length ? 'Найдено: ' + servers.length + ' · ' + servers.map(function (item) {
          return item.kind + ' ' + item.url;
        }).join(' | ') : 'Сначала найдите сервер');
      }
    }
    if (detailRow) {
      var display = detailStatus(current),
        detailName = detailRow.querySelector('.settings-param__name');
      if (detailName) {
        detailName.textContent = display.name;
        detailName.style.color = color();
      }
      var descr = detailRow.querySelector('.settings-param__descr');
      if (descr) {
        descr.textContent = display.description;
        descr.style.color = color();
      }
    }
  }
  // R35 local support journal. Only fixed event codes, bounded numeric HTTP
  // status and local timestamps. No raw detail, URLs, file or device identity.
  function createSupportJournal(d) {
    var MAX=30,AGE=86400000,DEDUP=60000,MAX_BYTES=8192,rows=[],storageFailed=false;
    var labels=Object.create(null);
    labels.connection_online_crab='Проверка: CrabServer доступен';
    labels.connection_online_torr='Проверка: TorrServer доступен';
    labels.connection_unconfirmed='Проверка не подтвердила доступность сервера';
    labels.connection_auth='Проверка: сервер запросил авторизацию';
    labels.connection_check_ok='Ручная диагностика: соединение подтверждено';
    labels.connection_check_unconfirmed='Ручная диагностика: соединение не подтверждено';
    labels.connection_check_auth='Ручная диагностика: ответ об ограничении доступа';
    labels.server_manual='Пользователь подтвердил выбор сервера в Lampa';
    labels.server_native_manual='Принят ручной выбор из CrabServer TV';
    labels.server_smart='Умный выбор сменил активный сервер';
    labels.play_buffer_low_empty='Плеер: буфер меньше 1 с не менее 2 с; запас сервера 0 по замеру';
    labels.play_buffer_low_reserve='Плеер: буфер меньше 1 с не менее 2 с, хотя сервер сообщил запас';
    labels.play_buffer_low_unknown='Плеер: буфер меньше 1 с не менее 2 с; данных о запасе нет';
    labels.play_buffer_recovered='Плеер снова сообщил буфер не менее 1 с и готовность данных';
    labels.play_cache_no_response='Не получено два или более ответов на проверку статистики сервера';
    labels.play_cache_http='На проверку статистики получен ответ HTTP';
    labels.play_cache_invalid='Ответ не подтвердил статистику выбранного файла';
    labels.play_cache_recovered='Получена подтверждённая статистика после сбоя проверки';
    labels.play_browser_offline='Браузер сообщил, что он не в сети';
    labels.play_error_network='Плеер сообщил об ошибке получения данных (код 2)';
    labels.play_error_decode='Плеер сообщил об ошибке декодирования (код 3)';
    labels.play_error_unsupported='Плеер сообщил о неподдерживаемом источнике (код 4)';
    labels.play_error_other='Плеер сообщил об ошибке, причина не установлена';
    function own(obj,k){return Object.prototype.hasOwnProperty.call(obj,k);}
    function validTime(v){return typeof v==='number'&&isFinite(v)&&Math.floor(v)===v&&v>0&&v<=8640000000000000;}
    function validHttp(v){return typeof v==='number'&&isFinite(v)&&Math.floor(v)===v&&v>=100&&v<=599;}
    function compact(input,now){
      if(!Array.isArray(input)||!validTime(now))return [];
      var clean=[];
      // A bounded tail, even for an injected in-memory array.
      for(var i=Math.max(0,input.length-120);i<input.length;i++){
        var x=input[i];if(!x||typeof x!=='object'||!own(x,'code')||!own(x,'at')||typeof x.code!=='string'||!own(labels,x.code)||!validTime(x.at)||x.at>now||now-x.at>=AGE)continue;
        if(x.code==='play_cache_http'){
          if(!own(x,'status')||!validHttp(x.status))continue;
          clean.push({code:x.code,at:x.at,status:x.status});
        }else clean.push({code:x.code,at:x.at});
      }
      clean.sort(function(a,b){return a.at-b.at||(a.code<b.code?-1:a.code>b.code?1:0)||(a.status||0)-(b.status||0);});
      var kept=[],last=Object.create(null);
      clean.forEach(function(e){var key=e.code+':'+(e.status||0);if(own(last,key)&&e.at-last[key]<DEDUP)return;last[key]=e.at;kept.push(e);});
      return kept.slice(-MAX);
    }
    function write(){try{if(!storageFailed)d.write(JSON.stringify(rows));}catch(_){storageFailed=true;}}
    function read(now){
      rows=compact(rows,now);
      if(storageFailed)return rows;
      try{
        var raw=d.read(),parsed=[];
        if(typeof raw==='string'&&raw.length<=MAX_BYTES){try{parsed=JSON.parse(raw);}catch(_){}}
        rows=compact(parsed,now);
        // Sanitize any persisted inputs, including unexpected fields or old
        // values. No untrusted value is ever used in report output.
        if(raw!==null&&raw!==undefined&&raw!==JSON.stringify(rows))write();
      }catch(_){storageFailed=true;}
      return rows;
    }
    function record(code,status){
      if(typeof code!=='string'||!own(labels,code)||code==='play_cache_http'&&!validHttp(status)||code!=='play_cache_http'&&status!==undefined)return false;
      var now=d.now();if(!validTime(now))return false;
      read(now);
      for(var i=rows.length-1;i>=0;i--){
        var e=rows[i];if(now-e.at>=DEDUP)break;
        if(e.code===code&&e.status===status)return false;
      }
      var item={code:code,at:now};if(code==='play_cache_http')item.status=status;
      rows=compact(rows.concat([item]),now);write();return true;
    }
    function clear(){
      rows=[];
      try{d.erase();storageFailed=false;return true;}catch(_){storageFailed=true;return false;}
    }
    function report(){
      var now=d.now(),list=read(now),out=['CrabServer — локальный журнал','Последние 24 часа, не более 30 событий. Время относительно момента отчёта.','Адреса, имена файлов, ключи и данные устройств не записываются.','Причина сбоев указывается только если она подтверждена; журнал содержит наблюдения.'];
      if(storageFailed)out.push('Локальное хранилище недоступно: показаны записи только текущей сессии.');
      if(!list.length)out.push('Событий пока нет.');
      else list.slice().reverse().forEach(function(e){
        var min=Math.floor((now-e.at)/60000),time=min<1?'менее минуты назад':min+' мин назад';
        out.push(time+' — '+labels[e.code]+(e.code==='play_cache_http'?' '+e.status:'')+'.');
      });
      return out.join('\n');
    }
    return {record:record,clear:clear,report:report};
  }
  var supportJournalInstance=null,supportConnectionLast='';
  function supportJournal(){
    if(!supportJournalInstance)supportJournalInstance=createSupportJournal({
      now:function(){return Date.now();},
      read:function(){return window.localStorage.getItem('crabserver_support_journal_v1');},
      write:function(value){window.localStorage.setItem('crabserver_support_journal_v1',value);},
      erase:function(){window.localStorage.removeItem('crabserver_support_journal_v1');}
    });
    return supportJournalInstance;
  }
  function supportJournalRecord(code,status){if(remoteModeBlocks())return false;try{return supportJournal().record(code,status);}catch(_){return false;}}
  function supportJournalConnection(state,kind){
    var code=state==='online'&&kind==='CrabServer'?'connection_online_crab':state==='online'&&kind==='TorrServer'?'connection_online_torr':state==='auth'?'connection_auth':state==='offline'?'connection_unconfirmed':'';
    if(code&&code!==supportConnectionLast){supportConnectionLast=code;supportJournalRecord(code);}
  }
  function supportJournalCopy(box,text){
    function fallback(){
      var ok=false;try{var area=element(box.find('textarea'));if(area){area.focus();area.select();if(area.setSelectionRange)area.setSelectionRange(0,text.length);if(window.document&&window.document.execCommand)ok=window.document.execCommand('copy')===true;}}catch(_){}
      libraryNotice(ok?'Отчёт скопирован':'Выделите отчёт и скопируйте вручную');
    }
    try{var clip=window.navigator&&window.navigator.clipboard;if(clip&&typeof clip.writeText==='function'){Promise.resolve(clip.writeText(text)).then(function(){libraryNotice('Отчёт скопирован');},fallback);return;}}catch(_){}
    fallback();
  }
  // One submenu opened only from connection diagnostics. No independent settings row.
  function openSupportJournal(back){
    var leave=typeof back==='function'?back:returnToSettings;
    if(!Lampa.Modal||typeof Lampa.Modal.open!=='function'||typeof Lampa.Modal.close!=='function'||typeof window.$!=='function'){libraryNotice('Журнал недоступен в этой версии Lampa');return;}
    var text=supportJournal().report(),box=window.$('<div style="line-height:1.45"><p>Только локальные события. Без адресов, имён файлов и ключей. Отчёт не отправляется автоматически.</p><textarea readonly spellcheck="false" style="width:100%;height:13em;font-size:.95em;word-break:break-word"></textarea></div>');
    box.find('textarea').val(text);
    var closed=false;
    function close(){if(closed)return false;closed=true;Lampa.Modal.close();return true;}
    function exit(){if(close())leave();}
    function clearConfirm(){
      if(!Lampa.Select||typeof Lampa.Select.show!=='function'){libraryNotice('Подтверждение очистки недоступно');return;}
      if(!close())return;
      Lampa.Select.show({title:'Очистить локальный журнал?',items:[{title:'Отмена',value:'no'},{title:'Очистить',value:'yes'}],onBack:function(){openSupportJournal(leave);},onSelect:function(item){
        if(item&&item.value==='yes'){var ok=supportJournal().clear();libraryNotice(ok?'Журнал очищен':'Память сессии очищена; очистку хранилища подтвердить не удалось');}
        openSupportJournal(leave);
      }});
    }
    Lampa.Modal.open({title:'Журнал и отчёт',html:box,size:'medium',align:'center',onBack:exit,buttons:[
      {name:'Копировать отчёт',onSelect:function(){supportJournalCopy(box,text);}},
      {name:'Очистить журнал',onSelect:clearConfirm},{name:'Закрыть',onSelect:exit}
    ]});
  }
  function show(state, kind, url, detail) {
    if(remoteModeBlocks()){render();return;}
    if(state==='offline'||state==='auth'){parserAutoLast='';parserAutoRevision++;smartServerVerifiedSig='';invalidateLibraryPresence();}
    if(state==='online'&&url===activeLibraryServer())compatibilityReset();
    try{if(state==='offline'&&detail!=='Поиск отменён'||(state==='online'||state==='auth')&&url===activeLibraryServer())supportJournalConnection(state,kind);}catch(_){}
    current = {
      state: state,
      kind: kind || '',
      url: url || '',
      detail: detail || ''
    };
    render();
    if (state==='online' && kind==='CrabServer' && url===activeLibraryServer()) {
      scheduleAutoParser();
      if(libraryRow)refreshLibraryPresence();
    }
  }
  // Windows Lampa Desktop 1.9.0 persists its default localhost URL before
  // any plugin starts. Identical previously chosen localhost cannot be inferred
  // to be a default. Only a genuinely absent raw URL permits automatic setup;
  // otherwise offer one explicit choice, keeping the original slot untouched.
  var DESKTOP_LOCAL_CHOICE='crabserver_desktop_local_choice_v1', desktopLocalAttempted=false;
  var DESKTOP_HOST='http://localhost:8090', DESKTOP_CRAB='http://127.0.0.1:8090';
  function desktopLocalPrefs(initial) {
    try{
      var ua=String(window.navigator&&window.navigator.userAgent||''), electron=window.electronAPI, storage=Lampa.Storage;
      if(!/Windows NT/i.test(ua)||!/\bLampa\/\d/i.test(ua)||!/\bElectron\/\d/i.test(ua)||
         !electron||typeof electron.getAppVersion!=='function'||nativeAvailable()||isBrowserTV()||
         Lampa.Platform&&Lampa.Platform.is('android')||!storage||typeof storage.keys!=='function'||
         typeof storage.value!=='function'||typeof storage.erase!=='function')return null;
      var keys=storage.keys();if(!Array.isArray(keys))return null;
      var missing='__crabserver_absent_v1__', exists=function(key){return keys.indexOf(key)>=0;};
      if(['torrserver_url_two','torrserver_auth','torrserver_login','torrserver_password','internal_torrclient'].some(exists))return null;
      if(initial&&[DESKTOP_LOCAL_CHOICE,LAST,SEARCH_AT,SELECTION_LAST,SELECTION_SLOT,SMART_SERVER,SMART_SERVER_EXPECTED,
        'crabserver_plugin_notice_version','crabserver_failover_auto'].some(exists))return null;
      if(smartServerRequested()||String(storage.get('torrserver_auth',false))==='true'||
         normalize(storage.get('torrserver_url_two',''))||activeLibraryServer()!==DESKTOP_HOST||
         String(storage.get('torrserver_use_link','one'))!=='one')return null;
      var primary=exists('torrserver_url')?storage.value('torrserver_url',missing):missing,
        slot=exists('torrserver_use_link')?storage.value('torrserver_use_link',missing):missing;
      if((exists('torrserver_url')&&primary!==DESKTOP_HOST)||(exists('torrserver_use_link')&&slot!=='one'))return null;
      if(!exists('torrserver_url')&&storage.value('torrserver_url',missing)!==missing||
         !exists('torrserver_use_link')&&storage.value('torrserver_use_link',missing)!==missing)return null;
      return {primary:primary,slot:slot,unconfigured:primary===missing,signature:selectionSignature()};
    }catch(ignore){return null;}
  }
  function desktopLocalSame(before){
    var now=desktopLocalPrefs(false);
    return !!now&&now.primary===before.primary&&now.slot===before.slot&&now.signature===before.signature;
  }
  function desktopLocalIdle(){
    try{return smartServerIdle(Lampa.Activity.active());}catch(ignore){return false;}
  }
  function desktopLocalCommit(before,detail){
    if(!desktopLocalSame(before)||!desktopLocalIdle())return false;
    var storage=Lampa.Storage, slot='torrserver_use_link', secondary='torrserver_url_two';
    try{
      storage.set(secondary,DESKTOP_CRAB);
      if(storage.value(secondary,'')!==DESKTOP_CRAB||storage.get(secondary,'')!==DESKTOP_CRAB)throw new Error('address not saved');
      // Do not change an explicit concurrent decision.
      if(String(storage.get(slot,'one'))!=='one'||normalize(storage.get('torrserver_url',''))!==DESKTOP_HOST)throw new Error('selection changed');
      storage.set(slot,'two');
      if(storage.value(slot,'')!=='two'||activeLibraryServer()!==DESKTOP_CRAB)throw new Error('slot not saved');
    }catch(ignore){
      try{if(storage.value(slot,'')==='two'&&storage.value(secondary,'')===DESKTOP_CRAB){
        if(before.slot==='one')storage.set(slot,'one');else storage.erase(slot);
      }
      if(storage.value(secondary,'')===DESKTOP_CRAB&&String(storage.get(slot,'one'))!=='two')storage.erase(secondary);}catch(ignored){}
      return false;
    }
    recordServer({kind:'CrabServer',url:DESKTOP_CRAB,detail:detail});
    found=null;show('online','CrabServer',DESKTOP_CRAB,detail);
    libraryNotice('CrabServer выбран: '+DESKTOP_CRAB);return true;
  }
  function desktopLocalStartupChoice(){
    if(desktopLocalAttempted)return;
    var before=desktopLocalPrefs(true);
    if(!before)return;
    desktopLocalAttempted=true;
    var deadline=Date.now()+30000, retry=1000, storage=Lampa.Storage;
    function mark(){
      try{storage.set(DESKTOP_LOCAL_CHOICE,1);return String(storage.value(DESKTOP_LOCAL_CHOICE,''))==='1';}catch(ignore){return false;}
    }
    function eligible(){return desktopLocalSame(before)&&current.state==='online'&&current.kind==='TorrServer'&&current.url===DESKTOP_HOST;}
    function attempt(){
      if(!eligible()||Date.now()>=deadline)return;
      if(!desktopLocalIdle()){
        setTimeout(attempt,retry);retry=Math.min(retry*2,5000);return;
      }
      probe(DESKTOP_CRAB,function(result){
        if(!eligible()||!desktopLocalIdle()||!result||result.kind!=='CrabServer')return;
        if(before.unconfigured){if(mark())desktopLocalCommit(before,result.detail);return;}
        if(!Lampa.Select||typeof Lampa.Select.show!=='function'||!Lampa.Controller||typeof Lampa.Controller.toggle!=='function')return;
        var control=Lampa.Controller.enabled&&Lampa.Controller.enabled(), previous=control&&control.name;
        if(!previous||/^(?:settings|select|input|keyboard|modal|player)/.test(previous)||!mark())return;
        recordServer(result);
        var closed=false;
        function restore(){if(closed)return false;closed=true;Lampa.Controller.toggle(previous);return true;}
        try{Lampa.Select.show({title:'Выберите локальный медиасервер',items:[
          {title:'CrabServer (рекомендуем)',subtitle:DESKTOP_CRAB,value:'crab'},
          {title:'Оставить TorrServer',subtitle:DESKTOP_HOST,value:'keep'}
        ],onBack:restore,onSelect:function(item){
          if(!restore()||!item||item.value!=='crab'||!eligible()||!desktopLocalIdle())return;
          probe(DESKTOP_CRAB,function(latest){
            if(eligible()&&latest&&latest.kind==='CrabServer')desktopLocalCommit(before,latest.detail);
          });
        }});}catch(ignore){restore();}
      });
    }
    attempt();
  }
  function check(allowScan, manual, startup) {
    if(remoteModeBlocks()){render();return;}
    if (busy) return;
    // Cooldown limits only a new discovery scan, not checking saved addresses.
    if (allowScan && searchRemaining()) allowScan=false;
    busy = true;
    found = null;
    show('checking');
    var list = addresses(),
      i = 0,
      auth = null, compatibilitySignature=selectionSignature();
    function fail(detail) {
      busy = false;
      if (auth) show('auth', '', auth, detail || '');else show('offline', '', '', detail || '');
      if(startup)smartServerStartup();
    }
    function remember(result) {
      if (result) {
        found = result;
        recordServer(result);
        Lampa.Storage.set(LAST, result.url);
        busy = false;
        show('found', result.kind, result.url, result.detail);
        if(startup)smartServerStartup();
      }
    }
    function fallback() {
      if (!allowScan || !nativeAvailable()) {
        if (allowScan && isBrowserTV()) {
          markSearchStarted();
          var tvRevision=scopeRevision,tvResults=[];
          show('scanning','','','Поиск в домашней сети');
          scanCancel=scanBrowserTV(list.map(function(x){return x.url;}),function(r){tvResults.push(r);recordServer(r);},function(reason){
            scanCancel=null;
            if(tvRevision!==scopeRevision || reason==='cancelled'){fail('Поиск отменён');return;}
            if(tvResults.length){remember(tvResults[0]);return;}
            if(reason==='unavailable'){Lampa.Storage.set(SEARCH_AT,0);renderSearchControl();}
            fail(tvFallbackNote(reason)+'. Нажмите «Повторить поиск», чтобы указать IP.');
          });
        } else browserFallback();
        return;
      }
      markSearchStarted();
      var revision = scopeRevision;
      show('scanning', '', '', 'Проверка CrabServer TV');
      function stop() {
        if (scanCancel === stop) scanCancel = null;
        cancel();
        fail('Поиск отменён');
      }
      var cancel = collectCompanion(function () {}, function (snapshot) {
        scanCancel = null;
        if (revision !== scopeRevision) {
          fail('Поиск отменён');
          return;
        }
        if (snapshot && snapshot.servers.length) {
          snapshot.servers.forEach(recordServer);
          var first = snapshot.servers[0];
          found = first;
          busy = false;
          if (first.source === 'companion') Lampa.Storage.set(LAST, first.url);
          show('found', first.kind, first.url, first.detail);
          if(startup)smartServerStartup();
        } else browserFallback();
      });
      scanCancel = stop;
    }
    function browserFallback() {
      fail(allowScan && manual ? 'Откройте CrabServer TV для поиска в домашней сети' : '');
    }
    function next() {
      if (i === list.length) {
        fallback();
        return;
      }
      var item = list[i++];
      getEcho(item, function (status, text, confirmed) {
        if(item.configured&&item.url===activeLibraryServer()&&compatibilitySignature===selectionSignature())compatibilityObserve(status,confirmed);
        var identity = status === 200 && identify(text);
        if (identity) {
          busy = false;
          recordServer({
            kind: identity.kind,
            url: item.url,
            detail: identity.detail
          });
          if (!item.configured || item.url !== activeLibraryServer()) {
            found = {
              kind: identity.kind,
              url: item.url,
              detail: identity.detail
            };
            show('found', identity.kind, item.url, identity.detail);
          } else {
            show('online', identity.kind, item.url, identity.detail);
            if (startup && item.url === activeLibraryServer()) {
              activateInternalClient(identity.kind, item.url);
              if(identity.kind==='TorrServer'&&item.url===DESKTOP_HOST)desktopLocalStartupChoice();
            }
          }
          if(startup)smartServerStartup();
        } else {
          if (status === 401 && !auth) auth = item.url;
          next();
        }
      });
    }
    next();
  }

  // Manual search checks saved addresses and the local companion's discovery snapshot.
  // Never guess a subnet in the browser.
  function manualFind() {
    if(remoteModeBlocks()){remoteMenu();return;}
    if (busy || searchRemaining()) return;
    markSearchStarted();
    busy = true;
    found = null;
    servers = [];
    var list = addresses(),
      i = 0,
      primaryOnline = null, compatibilitySignature=selectionSignature();
    var revision = scopeRevision,
      cancelled = false;
    function done(note) {
      busy = false;
      scanCancel = null;
      if (primaryOnline) show('online', primaryOnline.kind, primaryOnline.url, primaryOnline.detail + (note ? ' · ' + note : ''));else if (servers.length) {
        found = servers[0];
        show('found', found.kind, found.url, found.detail + (note ? ' · ' + note : ''));
      } else show('offline', '', '', note || 'Серверы не найдены');
    }
    function alive() {
      return !cancelled && revision === scopeRevision;
    }
    function cancel() {
      cancelled = true;
      done('Поиск отменён');
    }
    scanCancel = cancel;
    show('scanning', '', '', 'Проверка сохранённых адресов');
    function next() {
      if (!alive()) return;
      if (i === list.length) {
        if (nativeAvailable()) {
          var cancelCompanion = collectCompanion(function (snapshot) {
            if (!alive()) return;
            snapshot.servers.forEach(recordServer);
            if (snapshot.scanning) show('scanning', '', '', 'CrabServer TV ищет устройства…');
          }, function (snapshot) {
            if (!alive()) return;
            if (snapshot && snapshot.servers.length) {
              done(snapshot.scanning ? 'CrabServer TV продолжает поиск — повторите позже' : 'Найдено: ' + servers.length + ' · CrabServer TV');
            } else browserScan(nativeAvailable() ? 'CrabServer TV не нашёл серверы или не запущен' : '');
          });
          scanCancel = function () {
            cancelCompanion();
            cancel();
          };
        } else browserScan('');
        return;
      }
      var item = list[i++];
      getEcho(item, function (status, text, confirmed) {
        if (!alive()) return;
        if(item.configured&&item.url===activeLibraryServer()&&compatibilitySignature===selectionSignature())compatibilityObserve(status,confirmed);
        var identity = status === 200 && identify(text);
        if (identity) {
          var result = {
            kind: identity.kind,
            url: item.url,
            detail: identity.detail
          };
          recordServer(result);
          if (!primaryOnline && item.configured && item.url===activeLibraryServer()) primaryOnline = result;
          if (!found && !item.configured) found = result;
          render();
        }
        next();
      });
    }
    function browserScan(companionNote) {
      if (!alive())return;
      if(!isBrowserTV()){done(companionNote || 'Откройте CrabServer TV для поиска в домашней сети');return;}
      show('scanning','','','Поиск в домашней сети');
      scanCancel=scanBrowserTV(list.map(function(x){return x.url;}),function(r){if(alive()){recordServer(r);render();}},function(reason){
        if(!alive())return;
        if(reason==='cancelled'){cancel();return;}
        var empty=servers.length===0;
        if(reason==='unavailable'){Lampa.Storage.set(SEARCH_AT,0);renderSearchControl();}
        done(empty?tvFallbackNote(reason):'Найдено: '+servers.length);
        if(empty)fallbackTvInput(reason,revision);
      });
    }
    next();
  }

  // Selecting a verified CrabServer is an explicit choice to use the
  // built-in JS client, but native /echo alone is not sufficient. Older
  // mobile cores reject WebView origins. Only switch after the same direct,
  // read-only settings API call used by Lampa succeeds in the WebView.
  var playbackCheck = 0;
  function activateInternalClient(kind, url) {
    var ticket = ++playbackCheck;
    if (kind !== 'CrabServer' || internalClientEnabled() || url !== activeLibraryServer()) return;
    try {
      if (Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened() || window.document && window.document.hidden) return;
      if (!Lampa.Platform || !Lampa.Platform.is('android') || typeof fetch !== 'function' || String(Lampa.Storage.get('torrserver_auth', false)) === 'true') return;
    } catch (e) {
      return;
    }
    var revision = scopeRevision,
      completed = false,
      ctrl,
      timer;
    function finish(ok) {
      if (completed) return;
      completed = true;
      clearTimeout(timer);
      var active = addresses()[0];
      if (ticket !== playbackCheck || revision !== scopeRevision || !active || !active.configured || active.url !== url || url !== activeLibraryServer() || internalClientEnabled() || Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened() || window.document && window.document.hidden) return;
      if (ok) {
        Lampa.Storage.set('internal_torrclient', true);
        if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show('Встроенный клиент Lampa включён');
      } else if (Lampa.Noty && Lampa.Noty.show) {
        Lampa.Noty.show(originHelp());
      }
    }
    try {
      ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      timer = setTimeout(function () {
        if (ctrl) ctrl.abort();
        finish(false);
      }, 3000);
      var options = {
        method: 'POST',
        body: '{"action":"get"}',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
        },
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store'
      };
      if (ctrl) options.signal = ctrl.signal;
      fetch(url + '/settings', options).then(function (resp) {
        if (resp.status !== 200) throw new Error('settings');
        return resp.json();
      }).then(function (data) {
        finish(!!data && typeof data.CacheSize !== 'undefined');
      }, function () {
        finish(false);
      });
    } catch (e) {
      finish(false);
    }
  }
  function originHelp() {
    var origin=currentWebOrigin();
    if(/^https?:\/\/(?:[a-z0-9-]+\.)*bylampa\.online\.?(?::[0-9]+)?$/i.test(origin))
      return 'Домен Lampa '+escapeText(origin)+' может блокироваться WAF CrabServer. Выберите поддерживаемый источник Lampa; защиту отключать не нужно.';
    return 'CrabServer недоступен из Lampa. Адрес сайта: '+escapeText(origin||'не определён')+'. Проверьте соединение и разрешите точный адрес в CrabServer TV.';
  }
  function currentWebOrigin() {
    try {
      var origin = String(window.location && window.location.origin || '');
      return /^https?:\/\/[^\s/?#@]+$/i.test(origin) ? origin : '';
    } catch (e) {
      return '';
    }
  }

  // Report only the current WebView origin to this device's loopback companion.
  // This is a hint, not authorization; CrabServer TV must ask before allowing it.
  function originReportPath(origin) {
    if (typeof origin !== 'string' || origin.length > 253 || !/^https?:\/\/[^\s/?#@]+$/i.test(origin) || !/^[\x21-\x7e]+$/.test(origin)) return '';
    var encoded = '';
    for (var i = 0; i < origin.length; i++) encoded += ('0' + origin.charCodeAt(i).toString(16)).slice(-2);
    return '/origin/report/' + encoded;
  }
  function reportLampaOrigin(done) {
    if(remoteModeBlocks()){if(done)done(false);return;}
    var path = originReportPath(currentWebOrigin());
    if (!path || !nativeAvailable()) {
      if (done) done(false);
      return;
    }
    var endpoint = 'http://127.0.0.1:8091' + path,
      req,
      timer,
      ended = false;
    function finish(ok) {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      if (req && req.clear) req.clear();
      if (done) done(ok);
    }
    timer = setTimeout(function () {
      finish(false);
    }, 2000);
    try {
      req = new Lampa.Reguest();
      req.timeout(1500);
      req.native(endpoint, function (res) {
        try {
          if (typeof res === 'string') res = JSON.parse(res);
          finish(!!res && res.currentUrl === endpoint && typeof res.body === 'string' && res.body.length < 128 && JSON.parse(res.body).ok === true);
        } catch (e) {
          finish(false);
        }
      }, function () {
        finish(false);
      }, null, {
        method: 'GET',
        type: 'GET',
        dataType: 'json',
        returnHeaders: true,
        timeout: 1500,
        headers: {}
      });
    } catch (e) {
      finish(false);
    }
  }
  function connectCandidate(candidate, replaceSlot) {
    if(remoteModeBlocks())return;
    if (busy || !candidate) return;
    if(smartServerRequested()||smartModeAndroid()&&smartGuardRead())smartServerDisable();
    var revision = scopeRevision;
    var list = addresses(),
      matched = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].url === candidate.url && list[i].configured) matched = list[i];
    }
    // Selecting a saved endpoint changes only the active slot, not the URLs.
    if (matched) {
      busy = true;
      getEcho(matched, function (status, text) {
        busy = false;
        if (revision !== scopeRevision) return;
        var identity = status === 200 && identify(text);
        if (!identity) {
          show('offline', '', '', 'Выбранный сервер не отвечает');
          return;
        }
        Lampa.Storage.set('torrserver_use_link', matched.slot);
        activateInternalClient(identity.kind, matched.url);
        try{if(activeLibraryServer()===matched.url)supportJournalRecord('server_manual');}catch(_){}
        check(false);
      });
      return;
    }
    if (String(Lampa.Storage.get('torrserver_auth', false)) === 'true') {
      show('found', candidate.kind, candidate.url, 'Проверьте авторизацию в настройках TorrServer; адрес не изменён');
      return;
    }
    var primary = normalize(Lampa.Storage.get('torrserver_url', ''));
    var secondary = normalize(Lampa.Storage.get('torrserver_url_two', ''));
    var slot = !primary ? 'one' : !secondary ? 'two' : '';
    if (!slot && (replaceSlot === 'one' || replaceSlot === 'two')) slot = replaceSlot;
    if (!slot) {
      if (Lampa.Select && typeof Lampa.Select.show === 'function') {
        Lampa.Select.show({
          title: 'Оба адреса заняты. Какой заменить?',
          items: [{
            title: 'Основной · ' + escapeText(primary),
            value: 'one'
          }, {
            title: 'Дополнительный · ' + escapeText(secondary),
            value: 'two'
          }],
          onBack: returnToSettings,
          onSelect: function (item) {
            returnToSettings();
            connectCandidate(candidate, item.value);
          }
        });
      } else show('found', candidate.kind, candidate.url, 'Оба адреса заняты: освободите один в настройках TorrServer');
      return;
    }
    busy = true;
    function apply(result) {
      busy = false;
      if (revision !== scopeRevision) {
        show('offline', '', '', 'Подсеть изменена, повторите поиск');
        return;
      }
      if (!result) {
        show('offline', '', '', 'Найденный сервер больше не отвечает');
        return;
      }
      Lampa.Storage.set(slot === 'one' ? 'torrserver_url' : 'torrserver_url_two', candidate.url);
      Lampa.Storage.set('torrserver_use_link', slot);
      activateInternalClient(result && result.kind ? result.kind : candidate.kind, candidate.url);
      if (candidate.source === 'companion') Lampa.Storage.set(LAST, candidate.url);
      found = null;
      try{if(activeLibraryServer()===candidate.url)supportJournalRecord('server_manual');}catch(_){}
      check(false);
    }
    if (candidate.source === 'companion') {
      readCompanion(function (snapshot) {
        apply(snapshot && snapshot.servers.some(function (item) {
          return item.url === candidate.url && item.kind === candidate.kind;
        }));
      });
    } else if (candidate.source==='tv-browser' && isBrowserTV()) {
      tvProbe(candidate.url,function(result){apply(result && result.kind===candidate.kind?result:null);});
    } else if (candidate.url === 'http://127.0.0.1:8090') {
      getEcho({
        url: candidate.url,
        configured: false
      }, function (status, text) {
        apply(status === 200 && identify(text));
      });
    } else {
      busy = false;
      show('offline', '', '', 'Повторите поиск в CrabServer TV');
    }
  }
  function escapeText(text) {
    return String(text || '').replace(/[&<>"']/g, function (ch) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[ch];
    });
  }
  function returnToSettings() {
    if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') Lampa.Controller.toggle('settings_component');
  }
  function useFound() {
    if(remoteModeBlocks()){remoteMenu();return;}
    if (busy) return;
    if (found) recordServer(found);
    // If the user goes straight to the chooser, verify every saved address that
    // has not yet been checked. No full subnet scan is needed to switch slots.
    var missing = addresses().filter(function (item) {
      return item.configured && !servers.some(function (server) {
        return server.url === item.url;
      });
    });
    if (!missing.length && !nativeAvailable()) {
      showChooser();
      return;
    }
    var i = 0,
      rev = scopeRevision,
      row = applyRow;
    busy = true;
    function next() {
      if (rev !== scopeRevision || row && row !== applyRow) {
        busy = false;
        return;
      }
      if (i === missing.length) {
        if (!nativeAvailable()) {
          busy = false;
          render();
          showChooser();
          return;
        }
        readCompanion(function (snapshot) {
          busy = false;
          if (rev !== scopeRevision || row && row !== applyRow) return;
          // Refresh companion-origin entries so the dialog does not offer a
          // device that disappeared since the last companion snapshot.
          servers = servers.filter(function (server) {
            return server.source !== 'companion';
          });
          if (snapshot) snapshot.servers.forEach(recordServer);
          render();
          if (servers.length) showChooser();else show('offline', '', '', snapshot && snapshot.scanning ? 'CrabServer TV продолжает поиск' : 'Запустите CrabServer TV или выполните поиск');
        });
        return;
      }
      var item = missing[i++];
      getEcho(item, function (status, text) {
        if (rev !== scopeRevision || row && row !== applyRow) {
          busy = false;
          return;
        }
        var identity = status === 200 && identify(text);
        if (identity) recordServer({
          kind: identity.kind,
          url: item.url,
          detail: identity.detail
        });
        next();
      });
    }
    next();
  }
  function showChooser() {
    if(remoteModeBlocks())return;
    if (!servers.length) return;
    if (Lampa.Select && typeof Lampa.Select.show === 'function') {
      var controller = 'settings_component';
      try {
        controller = Lampa.Controller.enabled().name || controller;
      } catch (e) {}
      var options = servers.slice();
      var list = addresses(),
        active = list[0] && list[0].configured ? list[0].url : '';
      function back() {
        if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') Lampa.Controller.toggle(controller);
      }
      Lampa.Select.show({
        title: 'Выберите сервер',
        items: options.map(function (item, i) {
          return {
            title: escapeText(item.kind + ' · ' + item.url),
            subtitle: escapeText((item.detail || '') + (smartServerEnabled()&&smartServerSubtitle(item)?' · '+smartServerSubtitle(item):'')),
            value: String(i),
            selected: item.url === active
          };
        }),
        onBack: back,
        onSelect: function (item) {
          back();
          var index = Number(item.value);
          if (index >= 0 && index < options.length && index % 1 === 0) connectCandidate(options[index]);
        }
      });
    } else if (servers.length === 1) connectCandidate(servers[0]);else show(current.state, current.kind, current.url, 'В этом клиенте нет диалога выбора');
  }

  // Optional R33 pre-play server choice. Only fresh read-only checks of saved
  // LAN endpoints and an existing completed discovery snapshot are used.
  // No throughput estimate, cache warmup, scanning, or running-player changes.
  var SMART_SERVER = 'crabserver_smart_server',
    SMART_SERVER_EXPECTED = 'crabserver_smart_server_expected',
    SMART_SERVER_COOLDOWN = 60000, SMART_SERVER_MAX = 4,
    SMART_STARTUP_WINDOW=45000, SMART_NATIVE_REMOTE='crabserver_smart_native_remote',
    SMART_NATIVE_GUARD='crabserver_smart_native_guard',SMART_MODE_TTL=30000;
  var smartServerTask = null, smartServerLast = -1, smartServerOwnedWrite = false,
    smartServerSamples = {}, smartServerStartupDone = false, smartServerCardTicket = 0,
    smartServerVerifiedSig='',smartServerVerifiedAt=0,smartStartupPending=null,smartServerDecision=null;
  var nativeSmartMode=null,nativeSmartModeAt=-1,nativeModeRead=null,nativeSmartRow=null,
    nativeManualPending=false,nativeLegacyBlocked=false,nativeSmartSeenAt=-1,nativeSmartUnsupported=false;
  function smartModeAndroid(){
    try{return !!(Lampa.Platform&&Lampa.Platform.is('android'));}catch(ignore){return false;}
  }
  function legacySmartEnabled(){return String(Lampa.Storage.get(SMART_SERVER,false))==='true';}
  function nativeModeFresh(){
    var age=Date.now()-nativeSmartModeAt;
    return nativeSmartMode&&nativeSmartModeAt>=0&&age>=0&&age<SMART_MODE_TTL ? nativeSmartMode : null;
  }
  function smartModeToken(mode){
    return mode?String(mode.configured)+':'+String(mode.enabled)+':'+mode.revision+':'+String(mode.selectionRevisionAtChoice):'missing';
  }
  function parseNativeSmartMode(body){
    if(!body||typeof body!=='object'||Array.isArray(body)||body.protocol!==1||
       typeof body.configured!=='boolean'||typeof body.enabled!=='boolean'||!Number.isSafeInteger(body.revision)||
       (body.configured?body.revision<1:body.revision!==0||body.enabled))return null;
    var keys=Object.keys(body),hasChoice=Object.prototype.hasOwnProperty.call(body,'selectionRevisionAtChoice'),
      choice=hasChoice?body.selectionRevisionAtChoice:null;
    if(keys.length!==(hasChoice?5:4)||choice!==null&&(!Number.isSafeInteger(choice)||choice<0)||
       !body.configured&&choice!==null)return null;
    return {protocol:1,configured:body.configured,enabled:body.enabled,revision:body.revision,
      selectionRevisionAtChoice:choice};
  }
  function nativeSelectionPrecedesOn(selection){
    var mode=smartModeAndroid()?nativeModeFresh():null;
    return !!mode&&mode.configured&&mode.enabled&&mode.selectionRevisionAtChoice!==null&&
      !!selection&&Number.isSafeInteger(selection.revision)&&selection.revision>0&&selection.revision<=mode.selectionRevisionAtChoice;
  }
  function smartGuardRead(){
    try {
      var raw=Lampa.Storage.get(SMART_NATIVE_GUARD,'');
      if(typeof raw!=='string'||raw.indexOf('v1:')!==0)return null;
      var p=JSON.parse(raw.slice(3));
      return Array.isArray(p)&&p.length===3&&Number.isSafeInteger(p[0])&&p[0]>0&&typeof p[1]==='string'&&
        p[1].indexOf('v1:')===0&&typeof p[2]==='boolean'?{revision:p[0],signature:p[1],blocked:p[2],raw:raw}:null;
    } catch(ignore){return null;}
  }
  function smartGuardWrite(revision,signature,blocked){
    var raw='v1:'+JSON.stringify([revision,signature,!!blocked]);
    Lampa.Storage.set(SMART_NATIVE_GUARD,raw);
    return Lampa.Storage.get(SMART_NATIVE_GUARD,'')===raw&&
      (typeof Lampa.Storage.value!=='function'||Lampa.Storage.value(SMART_NATIVE_GUARD,'')===raw);
  }
  function smartServerEnabled() {
    if(remoteModeBlocks())return false;
    if(!smartModeAndroid())return legacySmartEnabled();
    var mode=nativeModeFresh();
    if(!mode)return false;
    return mode.configured?mode.enabled:legacySmartEnabled()&&!nativeLegacyBlocked;
  }
  function smartServerRequested() {
    if(!smartModeAndroid())return legacySmartEnabled();
    return nativeSmartMode?nativeSmartMode.configured?nativeSmartMode.enabled:legacySmartEnabled():legacySmartEnabled()||!!smartGuardRead();
  }
  function smartPluginCapable(){
    return typeof Promise==='function'&&typeof fetch==='function'&&typeof AbortController==='function'&&
      typeof TextDecoder==='function'&&typeof Number.isFinite==='function'&&typeof Object.assign==='function';
  }
  function smartNativeReadable(){
    return nativeAvailable()&&typeof Promise==='function'&&typeof Number.isSafeInteger==='function';
  }
  function renderNativeSmartMode(){
    var row=nativeSmartRow,desc=row&&row.querySelector&&row.querySelector('.settings-param__descr');
    if(!row||!desc)return;
    if(!smartModeAndroid()){
      setOwnRowVisible(row,smartPluginCapable()&&!remoteModeBlocks());return;
    }
    var mode=nativeModeFresh(),age=Date.now()-nativeSmartSeenAt;
    var visible=smartNativeReadable()&&!nativeSmartUnsupported&&!!(mode||nativeSmartSeenAt>=0&&age>=0&&age<300000);
    setOwnRowVisible(row,visible);
    if(!visible)return;
    var text='Состояние не подтверждено. Настройка в CrabServer TV.';
    if(mode&&!mode.configured)text='Не настроено в CrabServer TV.';
    else if(mode)text=(mode.enabled?'Вкл':'Выкл')+' · настройка в CrabServer TV.';
    if(mode&&mode.configured&&mode.enabled&&!smartServerConsent()&&!remoteModeBlocks())text='Вкл · ручной выбор сохранён. Настройка в CrabServer TV.';
    if(mode&&mode.configured&&mode.enabled&&remoteModeBlocks())text='Вкл в CrabServer TV · удалённый режим, умный выбор приостановлен.';
    if(desc.textContent!==text)desc.textContent=text;
  }
  function acceptNativeSmartMode(mode){
    if(remoteModeBlocks())return false;
    var old=nativeSmartMode;
    if(old&&old.configured&&mode.configured&&old.revision===mode.revision&&smartModeToken(old)!==smartModeToken(mode))return false;
    nativeSmartMode=mode;nativeSmartModeAt=nativeSmartSeenAt=Date.now();nativeSmartUnsupported=false;
    if(mode.configured){
      var guard=smartGuardRead();
      if(mode.enabled&&(!guard||guard.revision!==mode.revision)){
        if(!smartGuardWrite(mode.revision,smartServerSignature(smartServerConfig()),nativeManualPending))return false;
        smartServerStartupDone=false;
      }
      if(mode.enabled&&nativeManualPending){
        var chosen=smartGuardRead();
        if(chosen&&!chosen.blocked)smartGuardWrite(mode.revision,chosen.signature,true);
      }
      nativeManualPending=false;nativeLegacyBlocked=false;
      if(!mode.enabled){
        smartServerVerifiedSig='';if(smartStartupPending)cancelSmartStartup();
        if(smartServerTask)smartServerTask.controller.abort();
      }
    } else if(nativeManualPending) {nativeLegacyBlocked=true;nativeManualPending=false;}
    renderNativeSmartMode();render();
    return true;
  }
  function refreshNativeSmartMode(){
    if(remoteModeBlocks())return Promise.resolve(null);
    if(!smartModeAndroid())return Promise.resolve(null);
    if(nativeModeRead)return nativeModeRead;
    if(!smartNativeReadable()){nativeSmartModeAt=-1;renderNativeSmartMode();render();return Promise.resolve(null);}
    var endpoint='http://127.0.0.1:8091/smart-mode';
    nativeModeRead=new Promise(function(resolve){
      var request,timer,ended=false;
      function finish(mode){
        if(ended)return;ended=true;clearTimeout(timer);
        if(request&&request.clear)request.clear();
        try {if(!mode||!acceptNativeSmartMode(mode)){nativeSmartModeAt=-1;renderNativeSmartMode();render();mode=null;}}
        catch(ignore){nativeSmartModeAt=-1;mode=null;}
        resolve(mode);
      }
      timer=setTimeout(function(){finish(null);},2200);
      try{
        request=new Lampa.Reguest();request.timeout(1500);
        request.native(endpoint,function(res){
          try{
            if(typeof res==='string')res=JSON.parse(res);
            if(!res||res.currentUrl!==endpoint||typeof res.body!=='string'||res.body.length>256)return finish(null);
            finish(parseNativeSmartMode(JSON.parse(res.body)));
          }catch(ignore){finish(null);}
        },function(e){if(!ended&&e&&e.status===404&&(!e.currentUrl||e.currentUrl===endpoint))nativeSmartUnsupported=true;finish(null);},null,{method:'GET',type:'GET',dataType:'json',returnHeaders:true,timeout:1500,headers:{}});
      }catch(ignore){finish(null);}
    }).then(function(mode){nativeModeRead=null;return mode;});
    return nativeModeRead;
  }
  function smartServerAddress(value) {
    var url = companionAddress(normalize(value));
    // These are home-network alternatives, not an instruction to abandon a
    // selected same-device server. Localhost is never a candidate here.
    return url && !/^http:\/\/127\./.test(url) ? url : '';
  }
  function smartServerLocal(value) {
    return /^https?:\/\/(?:127(?:\.\d{1,3}){3}|localhost|\[::1\])(?::\d{1,5})?$/i.test(normalize(value));
  }
  function smartServerConfig() {
    var one = String(Lampa.Storage.get('torrserver_url', '') || ''),
      two = String(Lampa.Storage.get('torrserver_url_two', '') || ''),
      slot = String(Lampa.Storage.get('torrserver_use_link', 'one')) === 'two' ? 'two' : 'one';
    return {one:one,two:two,slot:slot,auth:String(Lampa.Storage.get('torrserver_auth',false)) === 'true'};
  }
  function smartServerSignature(config) {
    // Persist only canonical home IPs. Never copy credentials or public URLs.
    function endpoint(value) {return !value ? '' : smartServerAddress(value) || (smartServerLocal(value) ? 'local' : 'other');}
    return 'v1:' + JSON.stringify([endpoint(config.one), endpoint(config.two), config.slot, config.auth]);
  }
  function smartServerConsent() {
    var expected=smartServerSignature(smartServerConfig());
    if(!smartServerEnabled())return false;
    var mode=smartModeAndroid()?nativeModeFresh():null;
    if(mode&&mode.configured){
      var guard=smartGuardRead();
      return !!guard&&guard.revision===mode.revision&&!guard.blocked&&guard.signature===expected&&
        (typeof Lampa.Storage.value!=='function'||Lampa.Storage.value(SMART_NATIVE_GUARD,'')===guard.raw);
    }
    return Lampa.Storage.get(SMART_SERVER_EXPECTED, '')===expected &&
      (typeof Lampa.Storage.value!=='function'||Lampa.Storage.value(SMART_SERVER_EXPECTED,'')===expected);
  }
  function smartWriteConsent(config){
    var signature=smartServerSignature(config),mode=smartModeAndroid()?nativeModeFresh():null;
    if(mode&&mode.configured)return smartGuardWrite(mode.revision,signature,false);
    Lampa.Storage.set(SMART_SERVER_EXPECTED,signature);return true;
  }
  function cancelSmartStartup() {
    if(smartStartupPending){clearTimeout(smartStartupPending.timer);smartStartupPending=null;}
    smartServerStartupDone=true;
  }
  function smartServerStop(reason) {
    if(smartStartupPending && (!reason || reason==='playback'||reason==='hidden'||reason==='replaced'))cancelSmartStartup();
    if (smartServerTask) {smartServerTask.cancelReason=reason||'';smartServerTask.controller.abort();}
  }
  function smartServerDisable() {
    smartServerStop();
    smartServerLast = -1; smartServerVerifiedSig=''; smartServerDecision=null;
    if(smartModeAndroid()){
      var mode=nativeModeFresh(),guard=smartGuardRead();
      if(mode&&mode.configured){
        if(mode.enabled&&(!guard||!guard.blocked))smartGuardWrite(mode.revision,guard?guard.signature:smartServerSignature(smartServerConfig()),true);
        renderNativeSmartMode();render();return;
      }
      if(!mode){nativeManualPending=true;renderNativeSmartMode();render();return;}
    }
    if (legacySmartEnabled()) Lampa.Storage.set(SMART_SERVER, false);
    if (Lampa.Storage.get(SMART_SERVER_EXPECTED, '')) Lampa.Storage.set(SMART_SERVER_EXPECTED, '');
    renderNativeSmartMode();render();
  }
  function smartServerIdle(activity) {
    try {
      var doc = window.document, player = Lampa.Player;
      if (!doc || doc.hidden || !player || typeof player.opened !== 'function' || player.opened() ||
          busy || selectionBusy || !activity || Lampa.Activity.active() !== activity ||
          ['main','category','full'].indexOf(activity.component) < 0) return false;
      if (Lampa.Modal && Lampa.Modal.opened && Lampa.Modal.opened()) return false;
      if (Lampa.PlayerVideo && Lampa.PlayerVideo.video) {
        var video = Lampa.PlayerVideo.video();
        if (video && !video.paused && !video.ended) return false;
      }
      var control = Lampa.Controller && Lampa.Controller.enabled && Lampa.Controller.enabled();
      return !control || !/^(?:settings|select|input|keyboard|modal|player)/.test(control.name || '');
    } catch (ignore) {return false;}
  }
  function smartServerClock() {
    try {return window.performance && typeof window.performance.now === 'function' ? window.performance.now() : Date.now();}
    catch (ignore) {return Date.now();}
  }
  function smartServerRequest(endpoint, settings, signal) {
    // Bounded exact WebView response, no credentials or redirects. The settings
    // POST is the same read-only action used for Lampa client compatibility.
    return new Promise(function(resolve) {
      if (signal.aborted) {resolve(null);return;}
      var ctrl = new AbortController(), finished = false, reader, timer,
        start = smartServerClock(), limit = settings ? 65536 : 512;
      function finish(result) {
        if (finished) return;
        finished = true;clearTimeout(timer);signal.removeEventListener('abort',cancel);
        if (!result) {try{ctrl.abort();}catch(ignore){}try{if(reader)reader.cancel().catch(function(){});}catch(ignore){}}
        resolve(result);
      }
      function cancel() {finish(null);}
      signal.addEventListener('abort',cancel,{once:true});
      timer = setTimeout(cancel, settings ? 1400 : 850);
      var options = {method:settings?'POST':'GET',credentials:'omit',cache:'no-store',redirect:'error',
        mode:'cors',targetAddressSpace:'local',signal:ctrl.signal};
      if (settings) {options.body='{"action":"get"}';options.headers={'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'};}
      try {
        fetch(endpoint,options).then(function(response) {
          if (finished || !response || response.status!==200 || response.url!==endpoint || response.redirected!==false ||
              !response.body || typeof response.body.getReader!=='function') return null;
          var declared = response.headers && response.headers.get('Content-Length');
          if (declared !== null && declared !== undefined && (!/^\d+$/.test(declared) || Number(declared)>limit)) return null;
          var total=0, decoder = new TextDecoder('utf-8',{fatal:true}), text='';
          reader=response.body.getReader();
          function next() {return reader.read().then(function(x) {
            if(finished)return null;
            if(x.done)return text+decoder.decode();
            if(!x.value || typeof x.value.byteLength!=='number' || (total+=x.value.byteLength)>limit)return null;
            text+=decoder.decode(x.value,{stream:true});return next();
          });}
          return next();
        }).then(function(text) {
          var elapsed=smartServerClock()-start;
          if(typeof text!=='string' || elapsed<0 || !Number.isFinite(elapsed)) {finish(null);return;}
          finish({text:text,ms:Math.round(elapsed)});
        }).catch(cancel);
      } catch(ignore) {cancel();}
    });
  }
  function smartServerSample(candidate, signal) {
    var samples=[], detail='', failedIdentity=false,lastSampleAt=null;
    function ping() {
      return smartServerRequest(candidate.url+'/echo',false,signal).then(function(result) {
        if (!result) return;
        var identity=identify(result.text.trim());
        if (!identity || identity.kind!=='CrabServer' || detail && identity.detail!==detail) {failedIdentity=true;return;}
        detail=identity.detail;samples.push(result.ms);lastSampleAt=Date.now();
      });
    }
    // Three serial samples per candidate; at most four candidates in parallel.
    return ping().then(ping).then(ping).then(function() {
      var result={url:candidate.url,slot:candidate.slot,detail:detail,successes:samples.length,compatible:false,median:null,score:null,lastMs:samples.length?samples[samples.length-1]:null,lastAt:lastSampleAt};
      if(failedIdentity || signal.aborted || samples.length<2)return result;
      samples.sort(function(a,b){return a-b;});
      result.median=samples.length===3?samples[1]:Math.round((samples[0]+samples[1])/2);
      result.score=result.median+samples[samples.length-1]-samples[0];
      return smartServerRequest(candidate.url+'/settings',true,signal).then(function(settings) {
        try {
          var body=settings && JSON.parse(settings.text);
          result.compatible=!!body && !Array.isArray(body) && typeof body.CacheSize==='number' &&
            Number.isFinite(body.CacheSize) && body.CacheSize>=0;
        } catch(ignore) {}
        return result;
      });
    });
  }
  // A nonempty remote slot may be reused only when the companion explicitly
  // selected it, our own selection bookkeeping owns it, the other slot is
  // reserved for localhost, and the user subsequently opted into Smart.
  function smartServerManagedRemote(config, state) {
    if(!state || !state.snapshot || !state.selection || config.auth ||
       !selectionHandled(state.selection) || state.selection.kind!=='CrabServer')return null;
    var active=smartServerAddress(config[config.slot]), other=config.slot==='one'?'two':'one',
      selection=state.selection;
    if(!active || active!==config[config.slot] || !smartServerLocal(config[other]) ||
       !smartServerAddress(selection.url) ||
       !state.snapshot.servers.some(function(row){return row.kind==='CrabServer' && row.url===active;}) ||
       !state.snapshot.servers.some(function(row){return row.kind==='CrabServer' && row.url===selection.url;}))return null;
    function owns(key) {
      var m=Lampa.Storage.get(key,null);
      if(!m || typeof m!=='object' || m.slot!==config.slot || m.url!==active ||
         typeof m.previous!=='string')return null;
      if(selection.url!==active && (!m.smartBase || m.smartBase.url!==selection.url ||
         Number(m.smartBase.revision)!==selection.revision))return null;
      return {slot:config.slot,key:key,previous:m,backup:m.previous,base:{url:selection.url,revision:selection.revision}};
    }
    var existing=owns(SELECTION_SLOT)||owns(SMART_NATIVE_REMOTE);
    if(existing)return existing;
    var prior=Lampa.Storage.get(SELECTION_SLOT,null);
    if(prior && (typeof prior!=='object' || prior.slot!==other || prior.url!==config[other] || typeof prior.previous!=='string'))return null;
    // If the app explicitly chose a remote address already present in its
    // slot, commitAppSelection recorded the exact handled revision but didn't
    // claim that slot. Only the matching handled native choice + current
    // consent + reserved local slot + fresh discovery prove safe provenance.
    // Preserve the existing address as backup in a separate smart-owned record
    // (never overwrite a prior app-owned backup or claim arbitrary saved URLs).
    var old=Lampa.Storage.get(SMART_NATIVE_REMOTE,null);
    if(selection.url!==active || old!==null && old!=='' &&
       (!old || typeof old!=='object' || !old.smartBase ||
        (old.smartBase.url===selection.url&&Number(old.smartBase.revision)===selection.revision)))return null;
    return {slot:config.slot,key:SMART_NATIVE_REMOTE,previous:old,backup:active,
      base:{url:selection.url,revision:selection.revision}};
  }
  function smartServerCandidates(config, snapshot, now, nativeState) {
    var list=[], seen={};
    function add(value,slot,discovered,managed) {
      var url=smartServerAddress(value);
      if (!url || seen[url] || list.length>=SMART_SERVER_MAX)return;
      seen[url]=true;list.push({url:url,slot:slot||'',discovered:!!discovered,managed:managed||null});
    }
    // Active saved address first, then the other; raw nonempty slots stay owned
    // by the user. An automatically discovered address may fill an empty slot.
    var other=config.slot==='one'?'two':'one';
    add(config[config.slot],config.slot,false);add(config[other],other,false);
    var empty=!config.one?'one':!config.two?'two':'', managed=!empty&&smartServerManagedRemote(config,nativeState);
    if(empty || managed) {
      var available=snapshot?snapshot.servers:servers.filter(function(s){
        return s.source==='tv-browser' && s.smartSeen && now-s.smartSeen>=0 && now-s.smartSeen<30000 && s.smartScope===scopeRevision;
      });
      available.filter(function(s){return s.kind==='CrabServer';}).sort(function(a,b){return a.url<b.url?-1:a.url>b.url?1:0;})
        .forEach(function(s){add(s.url,empty||managed.slot,true,managed);});
    }
    return list;
  }
  function smartServerWinner(results, active) {
    var viable=results.filter(function(r){return r.compatible&&r.successes===3&&Number.isFinite(r.score);});
    viable.sort(function(a,b){return a.score-b.score || (a.url===active?-1:b.url===active?1:a.url<b.url?-1:a.url>b.url?1:0);});
    var best=viable[0];
    if(!best || best.url===active) return null;
    var currentResult=viable.filter(function(r){return r.url===active;})[0];
    // Tiny response-time differences are noise; keep a reliable active server
    // unless the alternative beats its median+jitter score by 15ms and 25%.
    if(currentResult && (currentResult.score-best.score<15 || best.score>currentResult.score*.75))return null;
    return best;
  }
  // R34 display-only explanation: never launch a probe or change a choice.
  // Record only the decision already made by R33 and measured echo durations;
  // retain no addresses, measurements or reasons in persistent storage.
  function smartServerDecisionReason(results,active,winner){
    var viable=results.filter(function(r){return r.compatible&&r.successes===3&&Number.isFinite(r.score);}),
      current=viable.filter(function(r){return r.url===active;})[0];
    if(winner)return current?'better':active?'previous-unverified':'first-verified';
    if(!current)return 'none-verified';
    if(viable.length===1)return 'only-verified';
    return viable.some(function(r){return r.url!==active&&r.score<current.score;})?'small-gain':'current-best';
  }
  function smartRememberDecision(reason,results,active,lastVerificationMs,lastVerificationAt){
    try{
    var config=smartServerConfig(),url=normalize(config[config.slot]);
    var sample=results.filter(function(r){return r.url===url;})[0],last=sample&&sample.lastMs,lastAt=sample&&sample.lastAt;
    if(Number.isFinite(lastVerificationMs)&&lastVerificationMs>=0){last=lastVerificationMs;lastAt=lastVerificationAt;}
    smartServerDecision={reason:reason,url:url,signature:JSON.stringify(config),scope:scopeRevision,
      mode:smartModeAndroid()?smartModeToken(nativeModeFresh()):'',time:Date.now(),
      lastMs:Number.isFinite(last)&&last>=0?last:null,lastAt:Number.isFinite(lastAt)?lastAt:null,
      median:sample&&Number.isFinite(sample.median)&&sample.median>=0?sample.median:null,
      successes:sample?sample.successes:0,compatible:!!(sample&&sample.compatible)};
    }catch(ignore){smartServerDecision=null;}
  }
  function smartServerExplanation(status){
    try{
    if(!status||status.state!=='online'||status.kind!=='CrabServer'||status.url!==activeLibraryServer()||
       !smartServerEnabled()||!smartServerConsent())return '';
    if(smartServerLocal(status.url))return ' · Локальный сервер в приоритете, отклик не измерялся';
    var d=smartServerDecision, age=d?Date.now()-d.time:-1;
    if(!d||d.url!==status.url||d.signature!==JSON.stringify(smartServerConfig())||d.scope!==scopeRevision||age<0||
       (smartModeAndroid()&&d.mode!==smartModeToken(nativeModeFresh())))return '';
    var reason={better:'Выбран по отклику и стабильности',
      'previous-unverified':'Предыдущий сервер не прошёл проверку',
      'first-verified':'Выбран подтверждённый сервер',
      'none-verified':'Сравнение не подтвердило смену',
      'only-verified':'Единственный подтверждённый сервер',
      'small-gain':'Разница мала, сервер сохранён',
      'current-best':'Текущий сервер не уступает альтернативам',
      'recheck-failed':'Повторная проверка не подтвердила смену',
      'local-priority':'Локальный сервер в приоритете, текущий адрес сохранён'}[d.reason];
    if(!reason)return '';
    // Older results are historical, never a current network measurement.
    var tag=age>=SMART_SERVER_COOLDOWN?' · Предыдущий выбор: ':' · Умный выбор: ';
    var suffix='';
    if(d.lastMs!==null){
      suffix=' · Последний отклик '+d.lastMs+' мс';
      if(d.median!==null)suffix+=' (медиана '+d.median+' мс, '+d.successes+'/3)';
      else suffix+=' ('+d.successes+'/3)';
      if(!d.compatible)suffix+=' · совместимость не подтверждена';
    }else suffix=' · Отклик не измерен';
    // No refresh timer: the age is computed at the existing render points.
    var measuredAge=d.lastAt!==null?Date.now()-d.lastAt:age;
    if(!Number.isFinite(measuredAge)||measuredAge<0)return '';
    var when=measuredAge<60000?Math.floor(measuredAge/1000)+' с назад':Math.floor(measuredAge/60000)+' мин назад';
    return tag+reason+suffix+' · '+when;
    }catch(ignore){return '';}
  }
  function smartServerNativeState(signal, reason) {
    reason=reason||function(){};
    if(!nativeAvailable())return Promise.resolve({selection:null,snapshot:null});
    // Only the two existing read-only companion routes. The snapshot can
    // remain scanning for up to 30 seconds; null selection during that scan
    // is not proof of no explicit native choice.
    return Promise.all([new Promise(function(resolve){readAppSelection(resolve,true);}),reviewCompanion(signal)]).then(function(values){
      if(signal.aborted || !values[0] || !values[1]){reason('native-unavailable');return null;}
      if(values[1].scanning){reason('native-scanning');return null;}
      var selection=values[0].selection, snapshot=values[1];
      if(selection && smartServerLocal(selection.url) || snapshot.servers.some(function(s){return smartServerLocal(s.url);})) {reason('local-priority');return null;}
      if(selection&&!selectionHandled(selection)){reason('selection-pending');return null;}
      var mode=smartModeAndroid()?nativeModeFresh():null;
      // Even if plugin has already handled the choice before this process,
      // a greater native selection revision is proof of later manual intent.
      if(mode&&mode.configured&&mode.enabled&&mode.selectionRevisionAtChoice!==null&&selection&&
         selection.revision>mode.selectionRevisionAtChoice){
        smartServerDisable();reason('manual-after-on');return null;
      }
      reason('native-ready');
      return {selection:selection,snapshot:snapshot};
    });
  }
  function smartServerSameNative(a,b,winner) {
    if(!a || !b || JSON.stringify(a.selection)!==JSON.stringify(b.selection))return false;
    if(a.snapshot && b.snapshot && winner.discovered && !b.snapshot.servers.some(function(s){return s.kind==='CrabServer'&&s.url===winner.url;}))return false;
    return !!a.snapshot===!!b.snapshot;
  }
  function smartServerBrowserMembership(winner, signal) {
    if(nativeAvailable() || !winner.discovered)return Promise.resolve(true);
    if(!isBrowserTV() || signal.aborted)return Promise.resolve(false);
    return new Promise(function(resolve){
      var ended=false, stop=function(){};
      function finish(value){if(ended)return;ended=true;signal.removeEventListener('abort',cancel);resolve(value);}
      function cancel(){stop();finish(false);}
      signal.addEventListener('abort',cancel,{once:true});
      stop=readTvNetwork(function(home){
        var match=/^http:\/\/(\d+\.\d+\.\d+\.\d+):\d+$/.exec(winner.url),ip=match&&ipv4Number(match[1]);
        finish(!!home&&ip!==null&&ip!==undefined&&match[1]!==home.ip&&ip>home.first&&ip<home.last);
      });
    });
  }
  function smartServerCommit(winner, config, valid) {
    if(!valid() || !winner || smartServerAddress(winner.url)!==winner.url ||
      (winner.slot!=='one'&&winner.slot!=='two'))return false;
    var old=config[winner.slot], owned=winner.managed, oldManaged=owned&&owned.previous, key=winner.slot==='two'?'torrserver_url_two':'torrserver_url',
      other=winner.slot==='two'?'one':'two', expected=Object.assign({},config);
    if(owned && (winner.slot!==config.slot || !winner.discovered || !old ||
       smartServerAddress(old)!==old || !smartServerLocal(config[other]) ||
       [SELECTION_SLOT,SMART_NATIVE_REMOTE].indexOf(owned.key)<0 ||
       JSON.stringify(Lampa.Storage.get(owned.key,null))!==JSON.stringify(oldManaged)))return false;
    expected[winner.slot]=owned?winner.url:old||winner.url;expected.slot=winner.slot;
    var nextManaged=owned?{slot:winner.slot,url:winner.url,previous:owned.backup,smartBase:owned.base}:null;
    smartServerOwnedWrite=true;
    function rollback() {
      var actual=smartServerConfig();
      // Roll back only our own values; do not clobber any concurrent change.
      if(actual[other]!==config[other] || actual.auth!==config.auth ||
         actual[winner.slot]!==expected[winner.slot] && actual[winner.slot]!==old ||
         actual.slot!==winner.slot && actual.slot!==config.slot)return;
      if(actual.slot===winner.slot && actual.slot!==config.slot)Lampa.Storage.set('torrserver_use_link',config.slot);
      if((!old||owned) && actual[winner.slot]===winner.url)Lampa.Storage.set(key,old);
      if(owned && JSON.stringify(Lampa.Storage.get(owned.key,null))===JSON.stringify(nextManaged))Lampa.Storage.set(owned.key,oldManaged===null?'':oldManaged);
      if(JSON.stringify(smartServerConfig())===JSON.stringify(config))
        smartWriteConsent(config);
    }
    try {
      if(!old||owned) {
        Lampa.Storage.set(key,winner.url);
        if(String(Lampa.Storage.get(key,'')||'')!==winner.url)throw new Error('address not saved');
      }
      Lampa.Storage.set('torrserver_use_link',winner.slot);
      if(JSON.stringify(smartServerConfig())!==JSON.stringify(expected)||typeof Lampa.Storage.value==='function'&&
         (Lampa.Storage.value('torrserver_use_link','')!==winner.slot||Lampa.Storage.value(key,'')!==expected[winner.slot]))throw new Error('selection not saved');
      if(owned) {
        Lampa.Storage.set(owned.key,nextManaged);
        if(JSON.stringify(Lampa.Storage.get(owned.key,null))!==JSON.stringify(nextManaged))throw new Error('ownership not saved');
      }
      if(!smartWriteConsent(expected))throw new Error('consent snapshot not saved');
      if(!smartServerConsent())throw new Error('consent snapshot not saved');
      if(expected.slot!==config.slot||expected[winner.slot]!==config[winner.slot])supportJournalRecord('server_smart');
      return true;
    } catch(ignore) {
      try{rollback();}catch(ignore2){}
      return false;
    } finally {smartServerOwnedWrite=false;}
  }
  function smartServerRun(activity, done, startupOnly) {
    if(remoteModeBlocks()){if(done)done('remote-mode');return;}
    if(!smartModeAndroid())return smartServerRunAuthorized(activity,done,startupOnly,null);
    if(window.document&&window.document.hidden){if(done)done('hidden');return;}
    if(Lampa.Player&&Lampa.Player.opened&&Lampa.Player.opened()){if(done)done('playback');return;}
    if(!smartServerIdle(activity)){if(done)done('not-idle');return;}
    var before=JSON.stringify(smartServerConfig()),revision=scopeRevision;
    refreshNativeSmartMode().then(function(mode){
      if(!mode){if(done)done('native-mode-unavailable');return;}
      if(before!==JSON.stringify(smartServerConfig())||revision!==scopeRevision||!smartServerIdle(activity)){
        if(done)done('not-idle');return;
      }
      smartServerRunAuthorized(activity,done,startupOnly,mode);
    });
  }
  function smartServerRunAuthorized(activity, done, startupOnly, mode) {
    function finishWithoutRun(reason){if(done)done(reason);}
    if(!smartServerEnabled())return finishWithoutRun('disabled');
    if(smartServerTask)return finishWithoutRun('task-pending');
    if(!smartServerConsent()) {smartServerDisable();return finishWithoutRun('consent');}
    var config=smartServerConfig(), active=smartServerAddress(config[config.slot]), now=Date.now();
    if(config.auth || config[config.slot]&&!active || smartServerLocal(config[config.slot]) ||
       typeof fetch!=='function'||typeof AbortController!=='function'||typeof TextDecoder!=='function')return finishWithoutRun('ineligible');
    if(smartServerLast>=0 && now-smartServerLast>=0 && now-smartServerLast<SMART_SERVER_COOLDOWN)return finishWithoutRun('cooldown');
    if(window.document&&window.document.hidden)return finishWithoutRun('hidden');
    if(Lampa.Player&&Lampa.Player.opened&&Lampa.Player.opened())return finishWithoutRun('playback');
    if(!smartServerIdle(activity))return finishWithoutRun('not-idle');
    if(startupOnly && Lampa.Platform&&Lampa.Platform.is('android')&&!nativeAvailable())return finishWithoutRun('bridge-not-ready');
    smartServerVerifiedSig=''; render();
    var controller=new AbortController(), rev=scopeRevision, task={controller:controller}, signature=JSON.stringify(config),
      outcome='native-unavailable', sampled=false, measured=null, pendingWinner=null, decisionRecorded=false;
    smartServerTask=task;
    function valid() {
      return !controller.signal.aborted && smartServerTask===task && rev===scopeRevision && smartServerConsent() &&
        signature===JSON.stringify(smartServerConfig()) && smartServerIdle(activity) &&
        (!smartModeAndroid()||smartModeToken(nativeModeFresh())===smartModeToken(mode));
    }
    // A hard overall deadline prevents blocking an explicit card action on
    // slow or absent companion responses, even on a broken transport promise.
    var deadline=setTimeout(function(){controller.abort();},6500), ended=false;
    function finish() {
      if(ended)return;ended=true;clearTimeout(deadline);controller.signal.removeEventListener('abort',finish);
      try{if(!decisionRecorded&&valid()){
        if(measured&&pendingWinner){smartRememberDecision('recheck-failed',measured,active);render();}
        else if(!sampled&&outcome==='local-priority'){smartRememberDecision('local-priority',[],active);render();}
      }}catch(ignore){}
      if(smartServerTask===task)smartServerTask=null;
      if(done)done(task.cancelReason||(sampled?'sampled':outcome));
    }
    controller.signal.addEventListener('abort',finish,{once:true});
    smartServerNativeState(controller.signal,function(reason){outcome=reason;}).then(function(state) {
      if(!valid()){outcome='not-idle';return null;}
      if(!state)return null;
      var candidates=smartServerCandidates(config,state.snapshot,Date.now(),state);
      // A scan may finish between our two reads. With a reserved local slot
      // and fresh remote alternatives, wait for the corresponding explicit
      // selection snapshot before classifying absence of ownership.
      if(startupOnly && candidates.length<2 && state.snapshot && !state.selection &&
         active && smartServerLocal(config[config.slot==='one'?'two':'one']) &&
         state.snapshot.servers.filter(function(row){return row.kind==='CrabServer'&&smartServerAddress(row.url);}).length>1) {
        outcome='selection-awaiting';return null;
      }
      if(!candidates.length){outcome='no-candidates';return null;}
      // At most one actual probe batch on startup. A later automatic retry is
      // only allowed for temporary pre-probe readiness, not after measuring.
      sampled=true;smartServerLast=Date.now();smartServerDecision=null;
      return Promise.all(candidates.map(function(c){return smartServerSample(c,controller.signal).then(function(r){r.discovered=c.discovered;r.managed=c.managed;return r;});})).then(function(results) {
        if(!valid())return null;
        smartServerSamples={};
        results.forEach(function(r){
          r.time=Date.now();r.scope=rev;smartServerSamples[r.url]=r;
          // Add verified measured alternatives to the existing chooser list.
          // There is no new forced scan, and selection revalidates membership.
          if(r.successes===3&&r.compatible&&r.detail)recordServer({kind:'CrabServer',url:r.url,detail:r.detail,
            source:r.discovered?(nativeAvailable()?'companion':'tv-browser'):''});
        });
        render();
        var winner=smartServerWinner(results,active);measured=results;pendingWinner=winner;
        if(!winner){
          smartRememberDecision(smartServerDecisionReason(results,active,null),results,active);decisionRecorded=true;
          if(results.some(function(r){return r.url===active&&r.compatible&&r.successes===3&&Number.isFinite(r.score);})) {
            smartServerVerifiedSig=smartServerSignature(config);smartServerVerifiedAt=Date.now();
          }
          render();return null;
        }
        // Verify identity and native selection again immediately before write.
        return smartServerRequest(winner.url+'/echo',false,controller.signal).then(function(response){
          var identity=response&&identify(response.text.trim()),verificationAt=Date.now();
          if(!valid()||!identity||identity.kind!=='CrabServer'||identity.detail!==winner.detail)return;
          return smartServerNativeState(controller.signal).then(function(finalState){
            if(!valid() || !smartServerSameNative(state,finalState,winner) ||
              winner.managed && JSON.stringify(smartServerManagedRemote(config,finalState))!==JSON.stringify(winner.managed))return;
            return smartServerBrowserMembership(winner,controller.signal).then(function(member){
              if(!valid()||!member)return;
              function commit(){
                if(!valid())return;
                if(smartServerCommit(winner,config,valid)) {
                  smartServerVerifiedSig=smartServerSignature(smartServerConfig());smartServerVerifiedAt=Date.now();
                  smartRememberDecision(smartServerDecisionReason(results,active,winner),results,active,response.ms,verificationAt);decisionRecorded=true;
                  recordServer({url:winner.url,kind:'CrabServer',detail:winner.detail});
                  show('online','CrabServer',winner.url,winner.detail);
                  libraryNotice('CrabServer: выбран '+winner.url+' · отклик '+winner.median+' мс (3/3)');
                }
              }
              if(smartModeAndroid())return refreshNativeSmartMode().then(function(latest){
                if(latest&&smartModeToken(latest)===smartModeToken(mode))commit();
              });
              commit();
            });
          });
        });
      });
    }).then(finish,finish);
  }
  function smartServerStartup() {
    if(remoteModeBlocks())return;
    if(smartServerStartupDone || smartStartupPending || !smartModeAndroid()&&!smartServerEnabled())return;
    var job={deadline:Date.now()+SMART_STARTUP_WINDOW,delay:1000,revision:scopeRevision,
      signature:JSON.stringify(smartServerConfig()),timer:null};
    smartStartupPending=job;
    function alive(){
      return smartStartupPending===job&&!smartServerStartupDone&&
        (smartModeAndroid()?(!nativeModeFresh()||smartServerEnabled()&&smartServerConsent()):smartServerEnabled()&&smartServerConsent())&&
        job.revision===scopeRevision&&job.signature===JSON.stringify(smartServerConfig())&&
        !(window.document&&window.document.hidden)&&!(Lampa.Player&&Lampa.Player.opened&&Lampa.Player.opened())&&Date.now()<job.deadline;
    }
    function finish(reason) {
      if(smartStartupPending!==job)return;
      if(!alive() || ['not-idle','task-pending','bridge-not-ready','native-mode-unavailable','native-unavailable','native-scanning','selection-pending','selection-awaiting'].indexOf(reason)<0 ||
         Date.now()+job.delay>=job.deadline){cancelSmartStartup();return;}
      job.timer=setTimeout(next,job.delay);job.delay=Math.min(job.delay*2,5000);
    }
    function next(){
      if(!alive()){cancelSmartStartup();return;}
      try{smartServerRun(Lampa.Activity.active(),finish,true);}catch(ignore){finish('not-idle');}
    }
    job.timer=setTimeout(next,0);
  }
  function smartServerSettingChange(value) {
    if(remoteModeBlocks()){libraryNotice('Домашний умный выбор приостановлен. Сначала завершите удалённый режим.');return;}
    if(smartModeAndroid())return;
    smartServerStop();smartServerLast=-1;smartServerVerifiedSig='';smartServerDecision=null;render();
    if(String(value)!=='true' || !smartServerEnabled()) {smartServerDisable();return;}
    Lampa.Storage.set(SMART_SERVER_EXPECTED,smartServerSignature(smartServerConfig()));
    smartServerStartupDone=false;
    render();
  }
  function smartServerSubtitle(item) {
    var r=smartServerSamples[item.url], age=r?Date.now()-r.time:-1;
    if(!r||r.scope!==scopeRevision||age<0||age>=SMART_SERVER_COOLDOWN)return '';
    return r.compatible&&r.median!==null?'Замер отклика: медиана '+r.median+' мс · '+r.successes+'/3 ответов':'Отклик не подтверждён';
  }
  function installSmartServer() {
    if(smartModeAndroid()){
      Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:SMART_SERVER,type:'button'},field:{
        name:'Умный выбор сервера',description:'Настраивается в приложении CrabServer TV.'
      },onRender:function(item){
        nativeSmartRow=element(item);var row=nativeSmartRow;
        if(row&&row.classList&&row.removeAttribute){
          row.classList.remove('selector');row.classList.remove('settings-param--button');
          row.removeAttribute('tabindex');row.removeAttribute('data-static');row.removeAttribute('data-type');
          row.setAttribute('role','status');
        }
        renderNativeSmartMode();if(smartNativeReadable())refreshNativeSmartMode();
      }});
    }else{
      Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:SMART_SERVER,type:'trigger',default:false},field:{
        name:'Умный выбор сервера',
        description:'Автоматически выбирает наиболее отзывчивый домашний сервер. Локальный сервер в приоритете.'
      },onRender:function(item){nativeSmartRow=element(item);renderNativeSmartMode();},onChange:smartServerSettingChange});
      if(smartServerEnabled()&&!smartServerConsent())smartServerDisable();
    }
    if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){
      if(!e||smartServerOwnedWrite||remoteModeBlocks())return;
      if(smartModeAndroid()&&nativeModeRead&&!nativeModeFresh()&&['torrserver_url','torrserver_url_two','torrserver_use_link','torrserver_auth'].indexOf(e.name)>=0)nativeManualPending=true;
      if(['torrserver_url','torrserver_url_two','torrserver_use_link','torrserver_auth'].indexOf(e.name)>=0 && (smartServerRequested()||smartModeAndroid()&&smartGuardRead())) {
        // If a Storage implementation dispatches delayed events, our verified
        // current snapshot identifies our own completed write as well.
        if(!smartServerConsent())smartServerDisable();
      }
    });
    if(Lampa.Player&&Lampa.Player.listener&&Lampa.Player.listener.follow)
      ['create','start','ready','external','destroy','close'].forEach(function(event){Lampa.Player.listener.follow(event,function(){smartServerStop('playback');});});
    if(window.document&&window.document.addEventListener)window.document.addEventListener('visibilitychange',function(){
      if(window.document.hidden){smartServerStop('hidden');if(smartModeAndroid())nativeSmartModeAt=-1;}
      else if(smartModeAndroid())refreshNativeSmartMode().then(function(mode){if(mode)smartServerStartup();});
    });
  }

  // The card shortcut opens only the user's already-populated local library.
  // It never searches the film title, adds a torrent or requests an external provider.
  function activeLibraryServer() {
    if(remoteModeBlocks())return '';
    var slot = String(Lampa.Storage.get('torrserver_use_link', 'one')) === 'two' ? 'two' : 'one';
    var url = normalize(Lampa.Storage.get(slot === 'two' ? 'torrserver_url_two' : 'torrserver_url', ''));
    // Accept only the exact configured loopback hostname or IPv6 loopback, not arbitrary DNS hosts.
    var loopback = /^https?:\/\/(?:localhost|\[::1\])(?::(\d{1,5}))?$/i.exec(url);
    if (loopback) return !loopback[1] || +loopback[1] >= 1 && +loopback[1] <= 65535 ? url : '';
    var parts = /^https?:\/\/(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})(?::(\d{1,5}))?$/i.exec(url);
    if (!parts || parts[3] && (+parts[3] < 1 || +parts[3] > 65535)) return '';
    return +parts[2] >= 1 && +parts[2] <= 254 && (parts[1] === '127.0.0' || privatePrefix(parts[1])) ? url : '';
  }
  function libraryNotice(text) {
    if (Lampa.Noty && typeof Lampa.Noty.show === 'function') Lampa.Noty.show(text);
  }
  function libraryEnabled() {
    return String(Lampa.Storage.get(LIBRARY_BUTTON, true)) !== 'false';
  }
  function libraryCapable() {
    return Lampa.Component && typeof Lampa.Component.get === 'function' && Lampa.Component.get('mytorrents') && (Lampa.Router && typeof Lampa.Router.call === 'function' || Lampa.Activity && typeof Lampa.Activity.push === 'function');
  }
  function internalClientEnabled() {
    try {
      return !(Lampa.Platform && Lampa.Platform.is('android')) || String(readParser('internal_torrclient', false)) === 'true';
    } catch (e) {
      return false;
    }
  }
  function requireInternalClient() {
    if (internalClientEnabled()) return true;
    libraryNotice('Android: Настройки → TorrServer → Встроенный клиент → Да. Затем снова выберите CrabServer.');
    return false;
  }
  // Keep the stock Lampa library and translations untouched. Only rename the
  // empty-state description in our own specifically titled library activity.
  var libraryTitleRevision = 0;
  function renameLibraryEmpty(active) {
    if (!active || active.component !== 'mytorrents' || active.title !== 'Моя библиотека CrabServer') return false;
    var root = element(active.activity && active.activity.render && active.activity.render());
    if (!root || !root.querySelectorAll) return false;
    var nodes = root.querySelectorAll('.empty__descr'),
      changed = false;
    for (var i = 0; i < nodes.length; i++) {
      var text = String(nodes[i].textContent || '');
      var next = text.replace(/\bTorr?Server\b|торр?сервер(?:а|ом|е|у)?/gi, 'CrabServer');
      if (text !== next) {
        nodes[i].textContent = next;
        changed = true;
      } else if (text.indexOf('CrabServer') !== -1) changed = true;
    }
    return changed;
  }
  function updateLibraryEmpty(e) {
    if (!e || e.component !== 'mytorrents' || e.type !== 'start') return;
    var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
    if (!active || active.title !== 'Моя библиотека CrabServer') return;
    var ticket = ++libraryTitleRevision,
      tries = 0;
    function render() {
      if (ticket !== libraryTitleRevision || Lampa.Activity.active() !== active || ++tries > 40) return;
      try {
        if (renameLibraryEmpty(active)) return;
      } catch (ignore) {}
      setTimeout(render, 250);
    }
    render();
  }
  // Keep only a boolean, never titles, hashes, filenames or a local copy of
  // the library. One bounded read-only action:list for a verified current server.
  var libraryPresence=null, libraryPresenceJob=null, libraryVerifiedUrl='', libraryVerifiedAt=0;
  var LIBRARY_TTL=30000;
  function libraryPresenceScope() {
    var url=activeLibraryServer();
    if(!url || String(Lampa.Storage.get('torrserver_auth',false))==='true' ||
       !libraryEnabled() || !libraryCapable() || !internalClientEnabled() ||
       window.document&&window.document.hidden)return '';
    var verified=(current.state==='online' && current.kind==='CrabServer' && current.url===url) ||
       (libraryVerifiedUrl===url && Date.now()-libraryVerifiedAt>=0 && Date.now()-libraryVerifiedAt<LIBRARY_TTL);
    return verified?url+'|'+scopeRevision:'';
  }
  function libraryPresenceKnown() {
    var key=libraryPresenceScope(), age=libraryPresence?Date.now()-libraryPresence.at:-1;
    return !!key&&!!libraryPresence&&libraryPresence.key===key&&age>=0&&age<LIBRARY_TTL&&libraryPresence.hasFiles;
  }
  function invalidateLibraryPresence() {
    if(libraryPresenceJob){libraryPresenceJob.controller.abort();libraryPresenceJob=null;}
    libraryPresence=null;libraryVerifiedUrl='';libraryVerifiedAt=0;
  }
  function refreshLibraryPresence() {
    var key=libraryPresenceScope(), url=activeLibraryServer();
    if(!key || typeof AbortController!=='function' || typeof TextDecoder!=='function'||typeof fetch!=='function')return Promise.resolve(false);
    var age=libraryPresence?Date.now()-libraryPresence.at:-1;
    if(libraryPresence&&libraryPresence.key===key&&age>=0&&age<LIBRARY_TTL)return Promise.resolve(libraryPresence.hasFiles);
    if(libraryPresenceJob && libraryPresenceJob.key===key)return libraryPresenceJob.promise;
    if(libraryPresenceJob)libraryPresenceJob.controller.abort();
    var controller=new AbortController(), job={key:key,controller:controller}, timer;
    function parse(response) {
      if(!response||response.kind!=='response'||response.url!==url+'/torrents'||response.redirected!==false||response.status!==200||
         typeof response.body!=='string'||response.body.length>262144)return false;
      try {
        var entries=JSON.parse(response.body);
        return Array.isArray(entries)&&entries.some(function(entry){return entry&&typeof entry.hash==='string'&&/^[a-f0-9]{40}$/i.test(entry.hash);});
      } catch(ignore) {return false;}
    }
    var timeout=new Promise(function(resolve){timer=setTimeout(function(){controller.abort();resolve(false);},2200);});
    job.promise=Promise.race([Promise.resolve().then(function(){
      return boundedRequest(url+'/torrents','POST',{action:'list'},262144,controller.signal);
    }).then(parse,function(){return false;}),timeout]).then(function(hasFiles){
      clearTimeout(timer);
      if(libraryPresenceJob!==job)return false;
      libraryPresenceJob=null;
      if(libraryPresenceScope()!==key)return false;
      libraryPresence={key:key,hasFiles:!!hasFiles,at:Date.now()};
      render();
      return !!hasFiles;
    });
    libraryPresenceJob=job;
    return job.promise;
  }
  var libraryTicket = 0;
  function openLibrary(card, onVerified) {
    var ticket = ++libraryTicket,
      url = activeLibraryServer(),
      revision = scopeRevision;
    if (!libraryEnabled() || !libraryCapable()) return;
    if (!url) {
      libraryNotice('Сначала выберите локальный CrabServer в настройках плагина');
      return;
    }
    if (String(Lampa.Storage.get('torrserver_auth', false)) === 'true') {
      libraryNotice('Для сервера с паролем откройте штатную библиотеку Lampa');
      return;
    }
    if (!requireInternalClient()) return;
    function stillActive() {
      if (ticket !== libraryTicket || revision !== scopeRevision || url !== activeLibraryServer() || !libraryEnabled()) return false;
      if (card && Lampa.Activity && typeof Lampa.Activity.active === 'function' && Lampa.Activity.active() !== card) return false;
      return true;
    }
    function failed() {
      if (!stillActive()) return;
      libraryNotice(originHelp());
    }
    // Browser/WebView probe only, not the native companion. Never alter the active settings.
    probe(url, function (result) {
      if (!stillActive()) return;
      if (!result || result.kind !== 'CrabServer') {
        failed();
        return;
      }
      if (typeof fetch !== 'function' || typeof AbortController !== 'function') {
        failed();
        return;
      }
      var ctrl = new AbortController(),
        completed = false;
      var timer = setTimeout(function () {
        ctrl.abort();
        finish(false);
      }, 3000);
      function finish(ok) {
        if (completed) return;
        completed = true;
        clearTimeout(timer);
        if (!stillActive()) return;
        if (!ok) {
          failed();
          return;
        }
        if (!requireInternalClient()) return;
        libraryVerifiedUrl=url;libraryVerifiedAt=Date.now();
        if (typeof onVerified === 'function') {
          onVerified();
          return;
        }
        // Direct library entry is offered only for confirmed nonempty data.
        refreshLibraryPresence().then(function(hasFiles){
          if(!stillActive()||!hasFiles)return;
          if (Lampa.Router && typeof Lampa.Router.call === 'function') Lampa.Router.call('mytorrents', {
          title: 'Моя библиотека CrabServer'
        });else Lampa.Activity.push({
          url: '',
          title: 'Моя библиотека CrabServer',
          component: 'mytorrents',
          page: 1
        });
        });
      }
      try {
        fetch(url + '/settings', {
          method: 'POST',
          body: '{"action":"get"}',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
          },
          credentials: 'omit',
          redirect: 'error',
          cache: 'no-store',
          signal: ctrl.signal
        }).then(function (resp) {
          if (resp.status !== 200 || resp.redirected) throw new Error('settings');
          return resp.json();
        }).then(function (data) {
          finish(!!data && typeof data.CacheSize !== 'undefined');
        }, function () {
          finish(false);
        });
      } catch (e) {
        finish(false);
      }
    });
  }
  // User-configured parser switcher. No public indexers are embedded,
  // no API keys/transfers are copied by this plugin, and no native feature flags are unlocked.
  function localParserUrl(raw) {
    try {
      var value = String(raw || '').trim();
      if (!value) return '';
      if (!/^https?:\/\//i.test(value)) value = 'http://' + value;
      var u = new URL(value),
        h = u.hostname,
        parts = h.split('.').map(Number);
      if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash || !/^\/(?:[A-Za-z0-9_-]+\/?)?$/.test(u.pathname)) return '';
      var privateHost = h === 'localhost' || h === '[::1]' || /^\d+\.\d+\.\d+\.\d+$/.test(h) && parts.length === 4 && parts.every(function (n) {
        return n >= 0 && n <= 255;
      }) && (parts[0] === 127 || parts[0] === 10 || parts[0] === 192 && parts[1] === 168 || parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31);
      return privateHost ? u.origin + u.pathname.replace(/\/$/, '') : '';
    } catch (e) {
      return '';
    }
  }
  function readParser(name, def) {
    try {
      return typeof Lampa.Storage.field === 'function' ? Lampa.Storage.field(name) : Lampa.Storage.get(name, def);
    } catch (e) {
      return Lampa.Storage.get(name, def);
    }
  }
  var USER_PARSER_KEYS = ['crabserver_parser_url_1', 'crabserver_parser_url_2', 'crabserver_parser_url_3', 'crabserver_parser_url_4'];
  var OWNED_PARSER_KEY = 'crabserver_parser_owned_slot';
  function userParserUrl(raw) {
    var local = localParserUrl(raw);
    if (local) return local;
    try {
      var u = new URL(String(raw || '').trim());
      if (u.protocol !== 'https:' || !u.hostname || u.username || u.password || u.search || u.hash || !/^\/(?:[A-Za-z0-9_-]+\/?)?$/.test(u.pathname)) return '';
      return u.origin + u.pathname.replace(/\/$/, '');
    } catch (e) {
      return '';
    }
  }
  function pairRequest(path, done) {
    if (!nativeAvailable() || !/^\/pair\/(start\/[0-4]|(?:poll|cancel)\/[0-9a-f]{32})$/.test(path)) {
      done(null,'no-bridge');
      return;
    }
    var endpoint = 'http://127.0.0.1:8091' + path,
      ended = false,
      req,
      timer;
    function finish(body,reason) {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      if (req && req.clear) req.clear();
      done(body,reason);
    }
    timer = setTimeout(function () {
      finish(null,'transport');
    }, 2500);
    try {
      req = new Lampa.Reguest();
      req.timeout(1800);
      req.native(endpoint, function (res) {
        try {
          if (typeof res === 'string') res = JSON.parse(res);
          if (!res || res.currentUrl !== endpoint || typeof res.body !== 'string' || res.body.length > 4096) return finish(null,'response');
          finish(JSON.parse(res.body));
        } catch (e) {
          finish(null,'response');
        }
      }, function (err) {
        finish(null,err&&Number(err.status||err.code)===404?'response':'transport');
      }, null, {
        method: 'GET',
        type: 'GET',
        dataType: 'json',
        returnHeaders: true,
        timeout: 1800,
        headers: {}
      });
    } catch (e) {
      finish(null,'transport');
    }
  }
  function pairingSession(data, slot) {
    if (!data || data.protocol !== 1 || data.slot !== slot || typeof data.code !== 'string' || !/^\d{8}$/.test(data.code) || typeof data.ticket !== 'string' || !/^[0-9a-f]{32}$/.test(data.ticket) || typeof data.url !== 'string' || !data.url.endsWith('/')) return null;
    var base = companionAddress(data.url.slice(0, -1));
    if (!base || base.indexOf('127.') === 7) return null;
    return {
      url: base + '/',
      code: data.code,
      ticket: data.ticket,
      slot: slot,
      ttlSeconds: data.ttlSeconds === 300 ? 300 : 120
    };
  }
  var remotePairBusy = false;
  function manageParserFields() {
    if (!Lampa.Select || typeof Lampa.Select.show !== 'function' || !Lampa.Input || typeof Lampa.Input.edit !== 'function') {
      libraryNotice('Для ручного ввода используйте форму с ПК или телефона.');
      return;
    }
    var items = USER_PARSER_KEYS.map(function (k, i) {
      return {
        title: 'Мой парсер ' + (i + 1),
        subtitle: escapeText(userParserUrl(Lampa.Storage.get(k, '')) || 'Адрес не задан'),
        value: i
      };
    });
    function back() {
      if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('settings_component');
    }
    Lampa.Select.show({
      title: 'Мои парсеры',
      items: items,
      onBack: back,
      onSelect: function (a) {
        back();
        var i = Number(a.value);
        if (!Number.isInteger(i) || i < 0 || i > 3) return;
        var key = USER_PARSER_KEYS[i],
          previous = Lampa.Storage.get(key, '');
        Lampa.Input.edit({
          title: 'Мой парсер ' + (i + 1),
          value: String(previous || ''),
          nosave: true,
          nomic: true,
          confirmOnly: true,
          onCancel: manageParserFields
        }, function (raw) {
          var input = String(raw || '').trim(),
            url = input ? userParserUrl(input) : '';
          if (input && !url) {
            libraryNotice('Введите HTTPS или локальный HTTP-адрес без ключа и параметров.');
            manageParserFields();
            return;
          }
          if (Lampa.Storage.get(key, '') !== previous) {
            libraryNotice('Настройка уже изменилась. Повторите ввод.');
            manageParserFields();
            return;
          }
          if (input === String(previous || '') || !input && !previous) {
            manageParserFields();
            return;
          }
          // Explicit confirmation protects cancellation semantics in older clients.
          Lampa.Select.show({
            title: url ? 'Сохранить адрес?' : 'Очистить адрес?',
            items: [{
              title: url ? 'Сохранить' : 'Очистить',
              subtitle: escapeText(url),
              value: true
            }, {
              title: 'Отмена',
              value: false
            }],
            onBack: function () {
              back();
              manageParserFields();
            },
            onSelect: function (choice) {
              back();
              if (choice.value === true && Lampa.Storage.get(key, '') === previous) {
                Lampa.Storage.set(key, url);
                libraryNotice(url ? 'Адрес сохранён' : 'Адрес удалён');
              }
              manageParserFields();
            }
          });
        });
      }
    });
  }
  function remoteParserFallback(reason) {
    var message=reason==='no-bridge'?'Для общей формы нужен CrabServer TV на этом Android-устройстве и совместимая Lampa.':
      reason==='transport'?'Нет связи с приложением CrabServer TV. Откройте приложение, проверьте домашнюю сеть и повторите.':
      'Не удалось открыть общую форму. Проверьте работу CrabServer TV и домашнюю Wi-Fi/Ethernet сеть.';
    libraryNotice(message+' Сохранённые адреса не изменены.');
    if(!Lampa.Select||typeof Lampa.Select.show!=='function')return;
    function back(){if(Lampa.Controller&&Lampa.Controller.toggle)Lampa.Controller.toggle('settings_component');}
    var items=[{title:'Повторить подключение',subtitle:message,value:'retry'}];
    if(Lampa.Input&&typeof Lampa.Input.edit==='function')items.push({title:'Настроить адреса вручную',subtitle:'Запасной способ, сохранённые адреса останутся',value:'manual'});
    Lampa.Select.show({title:'Общая форма недоступна',items:items,onBack:back,onSelect:function(a){
      back();if(a.value==='retry')remoteParserMenu();else if(a.value==='manual')manageParserFields();
    }});
  }
  function remoteParserMenu() {
    if(remotePairBusy||profileBusy){libraryNotice('Завершите текущую настройку.');return;}
    if (!nativeAvailable() || !Lampa.Modal || typeof Lampa.Modal.open !== 'function' || !Lampa.Select || typeof window.$ !== 'function') {
      remoteParserFallback('no-bridge');return;
    }
    startRemoteParser(4,remoteParserFallback);
  }
  function batchChanges(res) {
    if (!res || res.slot !== 4 || !Array.isArray(res.values) || res.values.length !== 4) return null;
    var result = [];
    for (var i = 0; i < 4; i++) {
      var raw = res.values[i];
      if (typeof raw !== 'string' || raw.length > 256) return null;
      if (!raw) continue;
      var url = userParserUrl(raw);
      if (!url) return null;
      result.push({
        key: USER_PARSER_KEYS[i],
        slot: i,
        url: url
      });
    }
    return result.length ? result : null;
  }
  function saveBatch(changes, previous) {
    if (!changes || !previous || !changes.length) return false;
    if (changes.some(function (c) {
      return Lampa.Storage.get(c.key, '') !== previous[c.slot];
    })) return false;
    changes.forEach(function (c) {
      Lampa.Storage.set(c.key, c.url);
    });
    return true;
  }
  function confirmBatch(changes, previous) {
    var content = window.$('<div style="line-height:1.55"></div>');
    changes.forEach(function (c) {
      var row = window.$('<div style="padding:0.5em 0;word-break:break-all"><div style="font-weight:bold"></div><div style="opacity:.8"></div></div>');
      row.children().eq(0).text('Мой парсер ' + (c.slot + 1));
      row.children().eq(1).text(c.url);
      content.append(row);
    });
    var done = false;
    function close() {
      if (done) return false;
      done = true;
      Lampa.Modal.close();
      Lampa.Controller.toggle('settings_component');
      return true;
    }
    Lampa.Modal.open({
      title: 'Сохранить ' + changes.length + ' адрес(а)?',
      html: content,
      size: 'medium',
      align: 'center',
      onBack: close,
      buttons: [{
        name: 'Сохранить',
        onSelect: function () {
          if (!close()) return;
          if (!saveBatch(changes, previous)) {
            libraryNotice('Настройки изменились. Повторите ввод.');
            return;
          }
          libraryNotice('Адреса сохранены: ' + changes.length);
          try {
            if (Lampa.Settings && Lampa.Settings.update) Lampa.Settings.update();
          } catch (e) {}
        }
      }, {
        name: 'Отмена',
        onSelect: close
      }]
    });
  }
  function startRemoteParser(slot, onUnsupported) {
    if (remotePairBusy) return;
    remotePairBusy = true;
    var key = USER_PARSER_KEYS[slot],
      previous = USER_PARSER_KEYS.map(function (k) {
        return Lampa.Storage.get(k, '');
      }),
      old = slot === 4 ? '' : previous[slot],
      stopped = false,
      timer,
      session,
      modalOpen = false,
      failures = 0;
    function finish() {
      if (stopped) return;
      stopped = true;
      remotePairBusy = false;
      clearTimeout(timer);
      if (session) pairRequest('/pair/cancel/' + session.ticket, function () {});
      if (modalOpen) {
        modalOpen = false;
        Lampa.Modal.close();
      }
      if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('settings_component');
    }
    function fail(text) {
      finish();
      libraryNotice(text);
    }
    pairRequest('/pair/start/' + slot, function (raw,reason) {
      session = pairingSession(raw, slot);
      if (!session) {
        if (typeof onUnsupported === 'function') {
          finish();
          onUnsupported(reason||'response');
        } else fail('Запустите CrabServer TV. Нужна домашняя Wi-Fi или Ethernet сеть.');
        return;
      }
      var box=transferQrBox('pair',false);
      var page = session.url + '?code=' + session.code;
      box.find('.cs-pair-ttl').text((session.ttlSeconds===300?'5 минут':'2 минуты')+' · Только домашняя сеть');
      box.find('.cs-pair-address').text('Адрес для браузера: '+session.url);
      box.find('.cs-pair-code').text('Одноразовый код: '+session.code);
      box.find('.cs-pair-status').text('Откройте QR или адрес на телефоне/ПК. Введите до четырёх адресов без ключей.');
      if(!profileRenderQr(box.find('.cs-pair-qr'),page))box.find('.cs-pair-status').text('QR не отобразился. Откройте показанный адрес и введите код.');
      modalOpen = true;
      Lampa.Modal.open({
        title: slot === 4 ? 'Настроить парсеры с ПК или телефона' : 'Мой парсер ' + (slot + 1) + ' · ПК или телефон',
        html: box,
        size: 'medium',
        align: 'center',
        buttons: [{
          name: 'Отмена',
          onSelect: finish
        }],
        onBack: finish
      });
      var deadline = Date.now() + session.ttlSeconds * 1000;
      function poll() {
        if (stopped) return;
        if (Date.now() > deadline) {
          fail('Время истекло. Начните заново.');
          return;
        }
        pairRequest('/pair/poll/' + session.ticket, function (res) {
          if (stopped) return;
          if (!res) {
            if (++failures >= 3) {
              fail('Нет связи с CrabServer TV.');
              return;
            }
          } else {
            failures = 0;
            if (res.state === 'expired') {
              fail('Время истекло. Начните заново.');
              return;
            }
            if (res.state === 'received') {
              if (slot === 4) {
                var changes = batchChanges(res);
                finish();
                if (!changes) {
                  libraryNotice('Неверные адреса. Настройки не изменены.');
                  return;
                }
                confirmBatch(changes, previous);
                return;
              }
              var value = res.slot === slot && typeof res.value === 'string' && res.value.length <= 256 ? userParserUrl(res.value) : '';
              finish();
              if (!value) {
                libraryNotice('Неверный адрес. Настройки не изменены.');
                return;
              }
              Lampa.Select.show({
                title: 'Сохранить новый адрес?',
                items: [{
                  title: 'Сохранить в Мой парсер ' + (slot + 1),
                  subtitle: escapeText(value),
                  value: true
                }, {
                  title: 'Отмена',
                  value: false
                }],
                onBack: function () {
                  Lampa.Controller.toggle('settings_component');
                },
                onSelect: function (a) {
                  Lampa.Controller.toggle('settings_component');
                  if (a.value !== true) return;
                  if (Lampa.Storage.get(key, '') !== old) {
                    libraryNotice('Настройка изменилась. Повторите ввод.');
                    return;
                  }
                  Lampa.Storage.set(key, value);
                  libraryNotice('Адрес сохранён');
                  try {
                    if (Lampa.Settings && Lampa.Settings.update) Lampa.Settings.update();
                  } catch (e) {}
                }
              });
              return;
            }
          }
          timer = setTimeout(poll, 1300);
        });
      }
      timer = setTimeout(poll, 1000);
    });
  }
  // Portable profile: only fixed display preferences and separately chosen
  // public/base parser origins. Never copy Lampa's storage dump, native slots,
  // credentials, selected server/player, auto modes, measurements or history.
  var PROFILE_ENTRIES = [
    {key: LIBRARY_BUTTON, title:'Кнопка просмотра в карточке'},
    {key: 'crabserver_local_mediainfo', title:'MediaInfo в списке файлов'},
    {key: 'crabserver_card_type_info', title:'Тип карточки и сведения о сериале'}
  ];
  var PROFILE_MAX = 1620, profileBusy = false;
  function profileOrigin(value) {
    if (typeof value !== 'string' || value.length > 200) return '';
    var s = value, m = /^(https?):\/\/([a-z0-9.-]+)(?::([1-9][0-9]{0,4}))?$/.exec(s);
    if (!m || m[0]!==s) return '';
    if (m[3] && (+m[3] > 65535 || +m[3] === (m[1] === 'http' ? 80 : 443))) return '';
    var h = m[2], parts = h.split('.'), privateIp = false;
    if (/^[0-9.]+$/.test(h)) {
      if (parts.length !== 4 || !parts.every(function(p){return /^(0|[1-9][0-9]{0,2})$/.test(p) && +p <= 255;})) return '';
      var a=+parts[0], b=+parts[1];
      if (!a || a===127 || a>=224 || a===169&&b===254) return '';
      privateIp=a===10 || a===192&&b===168 || a===172&&b>=16&&b<=31;
    } else {
      if(parts.length<2 || !/^[a-z][a-z0-9-]*$/.test(parts[parts.length-1]) ||
         !parts.every(function(p){return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p);}) ||
         h==='localhost' || /\.localhost$/.test(h)) return '';
    }
    return m[1]==='http'&&!privateIp ? '' : s;
  }
  function profileStoredOrigin(value) {
    // A single trailing slash is equivalent to an origin. Never strip a path.
    return typeof value === 'string' ? profileOrigin(value.trim().replace(/\/$/,'')) : '';
  }
  function encodeProfile(p) {
    if(!p||!Array.isArray(p.flags)||p.flags.length!==3||!Array.isArray(p.origins)||p.origins.length!==4) return '';
    if(!p.flags.every(function(x){return typeof x==='boolean';})) return '';
    var seen=Object.create(null), fields=[];
    for(var i=0;i<4;i++){
      var o=p.origins[i];
      if(o===''){fields.push('-');continue;}
      if(!profileOrigin(o)||seen[o])return '';
      seen[o]=true;
      var hex='';
      for(var j=0;j<o.length;j++){var n=o.charCodeAt(j).toString(16);hex+=(n.length===1?'0':'')+n;}
      fields.push(hex);
    }
    var code='CS1.'+p.flags.map(function(v){return v?'1':'0';}).join('')+'.'+fields.join('.');
    return code.length<=PROFILE_MAX?code:'';
  }
  function decodeProfile(code) {
    if(typeof code!=='string'||code.length>PROFILE_MAX||!/^CS1\.[01]{3}(?:\.(?:-|[a-f0-9]{2,400})){4}$/.test(code))return null;
    var parts=code.split('.'), origins=[],seen=Object.create(null);
    for(var i=0;i<4;i++){
      var h=parts[i+2];if(h==='-'){origins.push('');continue;}if(h.length%2)return null;
      var o='';for(var j=0;j<h.length;j+=2){var n=parseInt(h.slice(j,j+2),16);if(n<33||n>126)return null;o+=String.fromCharCode(n);}
      if(profileOrigin(o)!==o||seen[o])return null;seen[o]=true;origins.push(o);
    }
    var p={flags:parts[1].split('').map(function(v){return v==='1';}),origins:origins};
    return encodeProfile(p)===code?p:null;
  }
  function profileFlag(v,index){return index===2?String(v)==='true':String(v)!=='false';}
  function profileSnapshot() {
    var p={
      flags:PROFILE_ENTRIES.map(function(e){return Lampa.Storage.get(e.key,true);}),
      parsers:USER_PARSER_KEYS.map(function(k){return Lampa.Storage.get(k,'');}),
      auto:Lampa.Storage.get('crabserver_parser_auto_r31',false),
      quality:Lampa.Storage.get('crabserver_card_quality',false)
    };
    // These scalar values only; no native parser credentials or other settings.
    p.signature=JSON.stringify(p.flags.concat(p.parsers).concat([p.auto,p.quality]).map(function(x){return [typeof x,String(x)];}));
    return p;
  }
  function profileFromSnapshot(snapshot,selected) {
    var seen=Object.create(null),origins=snapshot.parsers.map(function(raw,i){
      var v=selected[i]?profileStoredOrigin(raw):'';
      if(!v||seen[v])return '';seen[v]=true;return v;
    });
    return {flags:snapshot.flags.map(profileFlag),origins:origins};
  }
  function profileRows(p){
    var rows=PROFILE_ENTRIES.map(function(e,i){return {title:e.title,value:p.flags[i]?'Да':'Нет'};});
    p.origins.forEach(function(v,i){if(v)rows.push({title:'Мой парсер '+(i+1),value:v});});
    if(!p.origins.some(Boolean))rows.push({title:'Адреса парсеров',value:'Не включены'});
    return rows;
  }
  function profileIdle(){
    try{return !(window.document&&window.document.hidden) &&
      !(Lampa.Player&&typeof Lampa.Player.opened==='function'&&Lampa.Player.opened());}
    catch(e){return false;}
  }
  function profileImportPlan(p,before){
    var rows=profileRows(p),writes=[];
    PROFILE_ENTRIES.forEach(function(e,i){
      var old=profileFlag(before.flags[i],i),value=p.flags[i];
      rows[i].value=(old?'Да':'Нет')+' → '+(value?'Да':'Нет');
      if(old!==value)writes.push({key:e.key,value:value,old:before.flags[i]});
    });
    var guards=String(before.auto)==='true'||String(before.quality)==='true';
    var known=Object.create(null);
    before.parsers.forEach(function(raw){var o=profileStoredOrigin(raw);if(o)known[o]=true;});
    var idx=PROFILE_ENTRIES.length;
    p.origins.forEach(function(o,i){
      if(!o)return;
      var row=rows[idx++];
      if(known[o])row.value+=' · уже есть';
      else if(String(before.parsers[i]||'').trim())row.value+=' · поле занято, оставим как есть';
      else if(guards)row.value+=' · пропуск: включено качество или автовыбор парсера';
      else {row.value+=' · заполнить пустое поле';known[o]=true;writes.push({key:USER_PARSER_KEYS[i],value:o,old:before.parsers[i]});}
    });
    return {signature:before.signature,rows:rows,writes:writes};
  }
  function applyProfilePlan(plan) {
    if(!profileIdle()||profileSnapshot().signature!==plan.signature)return false;
    var attempted=[];
    try{
      plan.writes.forEach(function(w){
        attempted.push(w);
        Lampa.Storage.set(w.key,w.value);
        if(String(Lampa.Storage.get(w.key,'__missing__'))!==String(w.value))throw new Error('not saved');
      });
      return true;
    }catch(e){
      // Restore only the values this transaction attempted to write. Do not
      // overwrite an independent edit; Lampa Storage has no multi-key transaction.
      attempted.reverse().forEach(function(w){try{
        if(String(Lampa.Storage.get(w.key,'__missing__'))===String(w.value))Lampa.Storage.set(w.key,w.old);
      }catch(ignore){}});
      return false;
    }
  }
  function profileRequest(path,done){
    if(!nativeAvailable()||!/^\/profile\/(?:start|export\/CS1\.[01]{3}(?:\.(?:-|[a-f0-9]{2,400})){4}|(?:poll|confirm|cancel)\/[a-f0-9]{32})$/.test(path)||
       path.length>PROFILE_MAX+16){done(null);return;}
    var endpoint='http://127.0.0.1:8091'+path,ended=false,request,timer;
    function finish(body){
      if(ended)return;ended=true;clearTimeout(timer);
      if(request&&request.clear)request.clear();done(body);
    }
    timer=setTimeout(function(){finish(null);},2500);
    try{
      request=new Lampa.Reguest();request.timeout(1800);
      request.native(endpoint,function(res){
        try{
          if(typeof res==='string')res=JSON.parse(res);
          if(!res||res.currentUrl!==endpoint||typeof res.body!=='string'||res.body.length>4096)return finish(null);
          finish(JSON.parse(res.body));
        }catch(e){finish(null);}
      },function(){finish(null);},null,{method:'GET',type:'GET',dataType:'json',returnHeaders:true,timeout:1800,headers:{}});
    }catch(e){finish(null);}
  }
  function profileSession(raw,mode){
    if(!raw||raw.protocol!==1||raw.mode!==mode||raw.ttlSeconds!==300||
       typeof raw.code!=='string'||!/^\d{8}$/.test(raw.code)||typeof raw.ticket!=='string'||!/^[a-f0-9]{32}$/.test(raw.ticket)||
       typeof raw.url!=='string'||!raw.url.endsWith('/'))return null;
    var base=companionAddress(raw.url.slice(0,-1));
    return base&&base.indexOf('127.')!==7?{url:base+'/',ticket:raw.ticket,code:raw.code}:null;
  }
  function profileNow(){
    return typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now();
  }
  function profileReturn(){if(Lampa.Controller&&Lampa.Controller.toggle)Lampa.Controller.toggle('settings_component');}
  function profilePreview(title,rows,message,approveLabel,approve,cancel){
    var box=window.$('<div style="line-height:1.55;word-break:break-word"></div>');
    rows.forEach(function(r){
      var row=window.$('<div style="padding:.45em 0;border-bottom:1px solid rgba(255,255,255,.1)"><div style="font-weight:bold"></div><div style="opacity:.85"></div></div>');
      row.children().eq(0).text(r.title);row.children().eq(1).text(r.value);box.append(row);
    });
    box.append(window.$('<p style="font-size:.9em;opacity:.8;padding-top:.45em"></p>').text(message));
    var closed=false;
    function close(){
      if(closed)return false;closed=true;Lampa.Modal.close();profileReturn();return true;
    }
    Lampa.Modal.open({title:title,html:box,size:'medium',align:'center',onBack:function(){if(close())cancel();},
      buttons:[{name:approveLabel,onSelect:function(){if(close())approve();}},{name:'Отмена',onSelect:function(){if(close())cancel();}}]});
    return close;
  }
  // Offline QR encoder, MIT licensed; kept private, lazy and ASCII bounded.
  // Source: https://github.com/kazuhikoarase/qrcode-generator/blob/master/js/dist/qrcode.js
  // Git blob df13f829bf41f36b82f0ed85751ed3b4c39cfeb8, UMD export removed to avoid
  // altering another plugin's global qrcode or module.exports.
  /*
MIT License

Copyright (c) 2009 Kazuhiko Arase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
  */
  var profileQrEncoder=null;
  function profileQrFactory(){
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();
    return qrcode;
  }
  function profileQrSvg(payload){
    // Raw CS1 contains ASCII only; a native pairing URL must be an exact
    // canonical private IPv4 endpoint and a single 8-digit one-time code.
    if(typeof payload!=='string'||payload.length>PROFILE_MAX||!/^[\x21-\x7e]+$/.test(payload))return '';
    var url=/^(http:\/\/[^/?#]+)\/\?code=\d{8}$/.exec(payload);
    if(!decodeProfile(payload)&&!(url&&companionAddress(url[1])===url[1]&&!/^http:\/\/127\./.test(url[1])))return '';
    try{
      if(!profileQrEncoder)profileQrEncoder=profileQrFactory();
      var qr=profileQrEncoder(0,'M');
      qr.addData(payload,'Byte');qr.make();
      return qr.createSvgTag({cellSize:2,margin:8,scalable:true,
        title:'QR CrabServer',alt:'Сканируйте QR-код профиля CrabServer'});
    }catch(ignore){return '';}
  }
  function transferQrGeometry(offline){
    var doc=window.document&&window.document.documentElement,w=Number(window.innerWidth)||(doc&&doc.clientWidth)||960,
      h=Number(window.innerHeight)||(doc&&doc.clientHeight)||540;
    w=Math.max(240,w);h=Math.max(240,h);
    var cap=offline?300:240,ratio=offline ? .40 : .29,
      edge=Math.floor(Math.min(cap,w*.72,h*ratio)),font=Math.max(13,Math.min(20,Math.floor(h*.027)));
    return {edge:edge,font:font,cap:cap,vh:Math.round(ratio*100)};
  }
  function transferQrBox(prefix,offline){
    var g=transferQrGeometry(offline),square='width:'+g.edge+'px;height:'+g.edge+'px;width:min('+g.cap+'px,72vw,'+g.vh+'vh);height:min('+g.cap+'px,72vw,'+g.vh+'vh);max-width:100%;margin:0 auto .25em;background:#fff;color:#000;box-sizing:border-box';
    return window.$('<div class="cs-transfer-compact" style="text-align:center;line-height:1.18;font-size:'+g.font+'px;word-break:break-word"><div class="cs-'+prefix+'-qr" style="'+square+'"></div><div class="cs-'+prefix+'-code" style="font-size:1.35em;font-weight:bold;margin:.12em 0;white-space:normal"></div><div class="cs-'+prefix+'-address" style="margin:.12em 0;overflow-wrap:break-word;word-break:break-all"></div><div class="cs-'+prefix+'-status" style="margin:.2em 0">Открываем локальную сессию…</div><div class="cs-'+prefix+'-ttl" style="font-size:.85em;opacity:.85"></div></div>');
  }
  function profileRenderQr(box,payload){
    try{
      var svg=profileQrSvg(payload);
      if(!svg||!box||typeof box.append!=='function'||typeof window.$!=='function')return false;
      // Direct profile QR can be too dense for a small screen; never render
      // fewer than two physical CSS pixels per module (4-module quiet zone kept).
      if(decodeProfile(payload)){var units=/viewBox="0 0 (\d+) \1"/.exec(svg);if(!units||transferQrGeometry(true).edge<Number(units[1]))return false;}
      if(typeof box.empty==='function')box.empty();
      box.append(window.$(svg));
      box.find('svg').css({width:'100%',height:'100%',display:'block','shape-rendering':'crispEdges'});
      return true;
    }catch(ignore){return false;}
  }
  // Direct QR fallback is independent of Android bridge / profile service.
  // It includes only the explicitly previewed CS1 profile. A portable QR is
  // not a one-time network session; receiver must still preview and confirm.
  function profileShowQr(code){
    if(!decodeProfile(code)){libraryNotice('Неверный профиль.');return;}
    var box=transferQrBox('profile-direct',true);
    box.find('.cs-profile-direct-code').text('Без сетевой сессии');
    box.find('.cs-profile-direct-address').text('Короткий одноразовый код и адрес недоступны.');
    box.find('.cs-profile-direct-status').text('Сканируйте QR профиля и скопируйте текст на другом устройстве.');
    box.find('.cs-profile-direct-ttl').text('Не публикуйте личные адреса.');
    if(!profileRenderQr(box.find('.cs-profile-direct-qr'),code)){libraryNotice('QR слишком плотный для этого экрана или не отобразился. Доступен текст профиля.');profileShowCode(code);return;}
    var closed=false;
    function close(){if(closed)return false;closed=true;Lampa.Modal.close();profileReturn();return true;}
    Lampa.Modal.open({title:'QR профиля CrabServer',html:box,size:'medium',align:'center',onBack:close,buttons:[
      {name:'Текст для копирования',onSelect:function(){if(close())profileShowCode(code);}},
      {name:'Закрыть',onSelect:close}
    ]});
  }
  function profileCopyText(box,code){
    function fallback(){
      var ok=false;
      try{
        var area=element(box.find('textarea'));
        if(area){area.focus();area.select();if(area.setSelectionRange)area.setSelectionRange(0,code.length);
          if(window.document&&window.document.execCommand)ok=window.document.execCommand('copy')===true;}
      }catch(ignore){}
      libraryNotice(ok?'Код скопирован. Продолжите на устройстве':'Выделите код и скопируйте вручную.');
    }
    try{
      var clipboard=window.navigator&&window.navigator.clipboard;
      if(clipboard&&typeof clipboard.writeText==='function'){
        Promise.resolve(clipboard.writeText(code)).then(function(){libraryNotice('Код скопирован. Продолжите на устройстве');},fallback);
        return;
      }
    }catch(ignore){}
    fallback();
  }
  function profileShowCode(code){
    // Local fallback (e.g. desktop without Android bridge), no remote request.
    var box=window.$('<div style="line-height:1.55"><p>Выделите и скопируйте код. На устройстве откройте импорт через QR или по сети. В браузере по показанному локальному адресу введите одноразовый код и вставьте профиль. Также можно ввести профиль вручную.</p><textarea readonly spellcheck="false" style="width:100%;height:8em;font-size:.95em;word-break:break-all"></textarea><p>Если включили личные адреса, не публикуйте код.</p></div>');
    box.find('textarea').val(code);
    function close(){Lampa.Modal.close();profileReturn();}
    Lampa.Modal.open({title:'Код профиля CrabServer',html:box,size:'medium',align:'center',onBack:close,buttons:[{name:'Копировать код',onSelect:function(){profileCopyText(box,code);}},{name:'Закрыть',onSelect:close}]});
  }
  function profileFinishImport(plan){
    if(!plan.writes.length){libraryNotice('Изменений нет. Занятые или защищённые поля сохранены.');return;}
    if(!applyProfilePlan(plan)){libraryNotice('Настройки изменились или не сохранились. Проверьте их и повторите импорт.');return;}
    libraryNotice('Профиль сохранён: '+plan.writes.length+' изменено');
    try{if(Lampa.Settings&&Lampa.Settings.update)Lampa.Settings.update();}catch(e){}
  }
  function profileManualImport(){
    if(!Lampa.Input||typeof Lampa.Input.edit!=='function'){libraryNotice('В этой версии Lampa ручной ввод недоступен.');return;}
    Lampa.Input.edit({title:'Код профиля CrabServer',value:'',nosave:true,nomic:true,confirmOnly:true,onCancel:profileReturn},function(raw){
      var p=decodeProfile(typeof raw==='string'?raw.trim():'');
      if(!p){libraryNotice('Неверный код профиля.');profileReturn();return;}
      var plan=profileImportPlan(p,profileSnapshot()),created=profileNow();
      profilePreview('Применить профиль?',plan.rows,'Сервер, плеер, ключи и автоматические функции не меняются. Заполняются только пустые личные поля.','Применить',function(){
        var age=profileNow()-created;
        if(age<0||age>300000){libraryNotice('Время подтверждения истекло.');return;}profileFinishImport(plan);
      },function(){});
    });
  }
  function profileImportFallback(reason){
    var message=reason==='no-bridge'?'Для сетевого импорта нужен CrabServer TV 1.0.5 или новее на Android.':'Не удалось открыть сетевой импорт. Для сетевого переноса профиля нужен CrabServer TV 1.0.5 или новее. Если уже установлена — проверьте связь и домашнюю сеть.';
    libraryNotice(message+' Короткий код и адрес недоступны.'+(Lampa.Input&&typeof Lampa.Input.edit==='function'?' Доступен текст профиля.':''));
    if(!Lampa.Select||typeof Lampa.Select.show!=='function')return;
    var items=[{title:'Повторить подключение',subtitle:message,value:'retry'}];
    if(Lampa.Input&&typeof Lampa.Input.edit==='function')items.push({title:'Ввести текст профиля',subtitle:'Запасной способ без сетевой сессии',value:'manual'});
    Lampa.Select.show({title:'Сетевой импорт недоступен',items:items,onBack:profileReturn,onSelect:function(row){
      profileReturn();if(row.value==='retry')profileBegin('import','');else if(row.value==='manual')profileManualImport();
    }});
  }
  function profileBegin(mode,code){
    if(profileBusy||remotePairBusy||!profileIdle()){libraryNotice('Завершите текущую настройку или воспроизведение.');return;}
    if(!nativeAvailable()){
      if(mode==='export'){libraryNotice('Для сетевого экспорта нужен CrabServer TV 1.0.5 или новее на Android. Доступен текст профиля.');profileShowQr(code);}
      else profileImportFallback('no-bridge');
      return;
    }
    profileBusy=true;
    var stopped=false,transportOpen=false,previewClose=null,session=null,timer=null,failures=0,deadline=0,openedAt=0;
    var box=transferQrBox('profile',false);
    function closeTransport(){
      if(transportOpen){transportOpen=false;Lampa.Modal.close();profileReturn();}
    }
    function finish(cancel){
      if(stopped)return;stopped=true;profileBusy=false;clearTimeout(timer);
      if(window.document&&window.document.removeEventListener)window.document.removeEventListener('visibilitychange',hidden);
      if(cancel!==false&&session)profileRequest('/profile/cancel/'+session.ticket,function(){});
      closeTransport();
      if(previewClose){var close=previewClose;previewClose=null;close();}
    }
    function fail(msg){finish(true);libraryNotice(msg);}
    function hidden(){if(window.document&&window.document.hidden)finish(true);}
    function validTime(){var now=profileNow();return now>=openedAt&&now<deadline;}
    function receive(raw){
      var p=decodeProfile(raw.profile);
      if(!p||!Number.isInteger(raw.remainingMs)||raw.remainingMs<=0||raw.remainingMs>300000)return fail('Неверный профиль или время истекло.');
      deadline=Math.min(deadline,profileNow()+raw.remainingMs);
      if(!validTime())return fail('Время истекло.');
      closeTransport();
      var plan=profileImportPlan(p,profileSnapshot());
      try{
        previewClose=profilePreview('Применить профиль?',plan.rows,'Ссылка сервера, плеер, ключи и автоматические функции не меняются. Адреса только в пустые поля; при включённом качестве или автовыборе они пропускаются.','Применить',function(){
          previewClose=null;clearTimeout(timer);
          if(stopped||!validTime()||!profileIdle()||profileSnapshot().signature!==plan.signature)return fail('Время истекло или настройки изменились. Начните заново.');
          profileRequest('/profile/confirm/'+session.ticket,function(answer){
            if(stopped)return;
            if(!answer||answer.state!=='approved'||!validTime()||!profileIdle())return fail('Сессия истекла или сеть изменилась.');
            finish(false);profileFinishImport(plan);
          });
        },function(){previewClose=null;finish(true);});
        timer=setTimeout(function(){fail('Время подтверждения истекло.');},Math.max(1,deadline-profileNow()));
      }catch(e){fail('Не удалось показать профиль.');}
    }
    function poll(){
      if(stopped)return;
      if(!validTime()||!profileIdle())return fail('Сессия истекла. Начните заново.');
      box.find('.cs-profile-ttl').text('Осталось '+Math.ceil((deadline-profileNow())/1000)+' с · Только домашняя сеть');
      profileRequest('/profile/poll/'+session.ticket,function(res){
        if(stopped)return;
        if(!res){if(++failures>=3)return fail('Нет связи с CrabServer TV.');}
        else {
          failures=0;
          if(res.state==='expired')return fail('Сессия истекла или сеть изменилась.');
          if(mode==='export'&&res.state==='sent'){finish(false);libraryNotice('Продолжите на устройстве');return;}
          if(mode==='import'&&res.state==='received'){receive(res);return;}
          if(res.state!=='waiting')return fail('Неверный ответ CrabServer TV.');
        }
        timer=setTimeout(poll,1300);
      });
    }
    if(window.document&&window.document.addEventListener)window.document.addEventListener('visibilitychange',hidden);
    try{
      transportOpen=true;
      var choices=[{name:'Отмена',onSelect:function(){finish(true);}}];
      Lampa.Modal.open({title:mode==='export'?'Передать профиль':'Получить профиль',html:box,size:'medium',align:'center',onBack:function(){finish(true);},buttons:choices});
      profileRequest(mode==='export'?'/profile/export/'+code:'/profile/start',function(raw){
        var candidate=profileSession(raw,mode);
        if(stopped){if(candidate)profileRequest('/profile/cancel/'+candidate.ticket,function(){});return;}
        if(!candidate){
          finish(true);
          if(mode==='export'){libraryNotice('Не удалось открыть сетевой экспорт. Для сетевого переноса профиля нужен CrabServer TV 1.0.5 или новее. Если уже установлена — проверьте связь и домашнюю сеть. Доступен текст профиля.');profileShowQr(code);}
          else profileImportFallback('response');
          return;
        }
        session=candidate;openedAt=profileNow();deadline=openedAt+300000;
        box.find('.cs-profile-address').text('Адрес для браузера: '+session.url);
        box.find('.cs-profile-code').text('Одноразовый код: '+session.code);
        box.find('.cs-profile-status').text(mode==='export'?'Сканируйте QR или откройте адрес в браузере телефона/ПК. Введите код и скопируйте профиль.':'Сканируйте QR или откройте адрес в браузере телефона/ПК. Введите код, вставьте профиль и подтвердите.');
        box.find('.cs-profile-ttl').text('5 минут · Без паролей и ключей');
        if(!profileRenderQr(box.find('.cs-profile-qr'),session.url+'?code='+session.code)){
          box.find('.cs-profile-status').text('QR не отобразился. Откройте показанный локальный адрес вручную и введите одноразовый код.');
        }
        timer=setTimeout(poll,1000);
      });
    }catch(e){fail('Не удалось открыть сессию.');}
  }
  function profileExportPreview(snapshot,selected){
    var p=profileFromSnapshot(snapshot,selected),code=encodeProfile(p);
    if(!code){libraryNotice('Не удалось создать профиль.');return;}
    profilePreview('Передать профиль?',profileRows(p),'Только указанные настройки. При передаче по домашней сети данные не шифруются; не включайте секретные домены. Ключи, пути, сервер и плеер не передаются.','Продолжить',function(){
      if(profileSnapshot().signature!==snapshot.signature){libraryNotice('Настройки изменились. Повторите экспорт.');return;}
      profileBegin('export',code);
    },function(){});
  }
  function profileChooseOrigins(snapshot,selected){
    var seen=Object.create(null),rows=[];
    snapshot.parsers.forEach(function(v,i){
      var o=profileStoredOrigin(v);
      if(!o||seen[o])return;seen[o]=true;
      rows.push({title:(selected[i]?'✓ ':'□ ')+'Мой парсер '+(i+1),subtitle:escapeText(o),value:i});
    });
    if(!rows.length){libraryNotice('Нет открытых базовых адресов без путей и параметров.');profileExportPreview(snapshot,selected);return;}
    rows.push({title:'Готово → предпросмотр',subtitle:'Выберите только несекретные адреса; логины, ключи и пути исключены.',value:'go'});
    Lampa.Select.show({title:'Какие адреса передать?',items:rows,onBack:profileReturn,onSelect:function(row){
      profileReturn();
      if(row.value==='go'){profileExportPreview(snapshot,selected);return;}
      if(Number.isInteger(row.value)&&row.value>=0&&row.value<4){selected[row.value]=!selected[row.value];profileChooseOrigins(snapshot,selected);}
    }});
  }
  function profileTransferMenu(){
    if(profileBusy||remotePairBusy||!profileIdle()){libraryNotice('Завершите текущую настройку или воспроизведение.');return;}
    if(!Lampa.Select||typeof Lampa.Select.show!=='function'||!Lampa.Modal||typeof Lampa.Modal.open!=='function'||typeof window.$!=='function'){
      libraryNotice('Перенос профиля недоступен в этом клиенте Lampa.');return;
    }
    var items=[
      {title:'Экспорт оформления',subtitle:'Без адресов и ключей',value:'export'},
      {title:'Экспорт с выбранными адресами',subtitle:'Отдельно выберите открытые базовые адреса парсеров',value:'origins'},
      {title:'Импорт через QR или по сети',subtitle:'Сканируйте QR или откройте адрес в браузере и введите 8 цифр',value:'import'}
    ];
    if(!nativeAvailable())items.push({title:'Ввести текст профиля',subtitle:'Запасной способ без сетевой сессии',value:'manual'});
    Lampa.Select.show({title:'Перенос настроек CrabServer',items:items,onBack:profileReturn,onSelect:function(row){
      profileReturn();if(!profileIdle())return;
      if(row.value==='import')profileBegin('import','');
      else if(row.value==='manual')profileManualImport();
      else if(row.value==='export')profileExportPreview(profileSnapshot(),[false,false,false,false]);
      else if(row.value==='origins')profileChooseOrigins(profileSnapshot(),[false,false,false,false]);
    }});
  }
  function parserProblem() {
    if (window.lampa_settings && window.lampa_settings.torrents_use === false || !Lampa.Component || typeof Lampa.Component.get !== 'function' || !Lampa.Component.get('torrents') || !Lampa.Activity || typeof Lampa.Activity.push !== 'function') return 'В этой версии Lampa поиск раздач недоступен.';
    if (String(readParser('parser_use', false)) !== 'true') return 'Включите «Использовать парсер» в Настройки Lampa → Парсер. Сохранённые адреса не удалены.';
    if (String(readParser('parser_torrent_type', 'jackett') || 'jackett') !== 'jackett') return 'В Настройки Lampa → Парсер выберите тип Jackett. Сохранённые адреса не удалены.';
    return '';
  }
  function parserEnabled() {
    return !parserProblem();
  }
  function userParserProfiles() {
    return parserEnabled() ? savedUserParserProfiles() : [];
  }
  function savedUserParserProfiles() {
    var seen = Object.create(null);
    return USER_PARSER_KEYS.map(function (k, i) {
      var url = userParserUrl(Lampa.Storage.get(k, ''));
      return {
        slot: 'custom' + i,
        name: 'Мой парсер ' + (i + 1),
        url: url,
        custom: true
      };
    }).filter(function (p) {
      if (!p.url || seen[p.url]) return false;
      seen[p.url] = true;
      return true;
    });
  }
  function nativeSlot(slot) {
    return {
      url: slot === 'two' ? 'jackett_url_two' : 'jackett_url',
      key: slot === 'two' ? 'jackett_key_two' : 'jackett_key'
    };
  }
  function availableNativeSlot() {
    var owned = Lampa.Storage.get(OWNED_PARSER_KEY, null);
    if (typeof owned === 'string') {
      try {
        owned = JSON.parse(owned);
      } catch (e) {
        owned = null;
      }
    }
    var slots = owned && owned.slot === 'two' ? ['two', 'one'] : ['one', 'two'];
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i],
        keys = nativeSlot(slot),
        url = String(readParser(keys.url, '') || '').trim(),
        key = String(readParser(keys.key, '') || '').trim();
      if (!key && (!url || owned && owned.slot === slot && owned.url === url)) return slot;
    }
    return '';
  }
  function parserProfiles() {
    if (!parserEnabled()) return [];
    var slots = [{
      slot: 'one',
      name: 'Свой Jackett 1',
      key: 'jackett_url'
    }, {
      slot: 'two',
      name: 'Свой Jackett 2',
      key: 'jackett_url_two'
    }];
    return slots.map(function (p) {
      return {
        slot: p.slot,
        name: p.name,
        url: localParserUrl(readParser(p.key, ''))
      };
    }).filter(function (p) {
      return p.url;
    }).concat(userParserProfiles());
  }
  function approvedProfile(profile) {
    return parserProfiles().some(function (p) {
      return p.slot === profile.slot && p.url === profile.url && !!p.custom === !!profile.custom;
    });
  }
  function parserSelect(profile, background) {
    if (!approvedProfile(profile)) return false;
    var slot = profile.slot;
    if (profile.custom) {
      slot = availableNativeSlot();
      if (!slot) {
        libraryNotice('Нет свободного профиля Jackett без ключа. Освободите основной или дополнительный профиль в настройках Lampa.');
        return false;
      }
      var k = nativeSlot(slot);
      // This slot was empty or owned by this plugin and must not contain credentials.
      Lampa.Storage.set(k.url, profile.url);
      Lampa.Storage.set(OWNED_PARSER_KEY, {
        slot: slot,
        url: profile.url
      });
    }
    Lampa.Storage.set('parser_use_link', slot);
    if (!background) Lampa.Storage.set('torrents_sort', 'Seeders');
    return true;
  }
  // R31: status is a recent, read-only neutral API check, not a film search or a guarantee of playability.
  var PARSER_AUTO_KEY = 'crabserver_parser_auto_r31', PARSER_MANUAL_KEY = 'crabserver_parser_manual_r31';
  var parserHealth = Object.create(null), parserHealthSequence = 0, parserMenuSequence = 0;
  var parserAutoPending = false, parserAutoLast = '', parserAutoTimer = null, parserAutoRevision = 0;
  function autoParserRequested() {
    return String(Lampa.Storage.get(PARSER_AUTO_KEY, false)) === 'true';
  }
  function parserPreferenceSnapshot() {
    var keys = ['parser_use','parser_torrent_type','parser_use_link','jackett_url','jackett_url_two','jackett_key','jackett_key_two'];
    return JSON.stringify(keys.map(function(k){return String(readParser(k,''));}).concat(USER_PARSER_KEYS.map(function(k){return String(Lampa.Storage.get(k,''));})));
  }
  function currentParserOwner() {
    var owned = Lampa.Storage.get(OWNED_PARSER_KEY, null);
    if (typeof owned === 'string') { try { owned = JSON.parse(owned); } catch (ignore) { owned = null; } }
    return owned;
  }
  function autoOwnsSelection() {
    var slot = String(readParser('parser_use_link','one') || 'one');
    if(slot!=='one' && slot!=='two')return false;
    var keys = nativeSlot(slot), url = String(readParser(keys.url,'') || '').trim(), key = String(readParser(keys.key,'') || '').trim(), owned = currentParserOwner();
    return !key && (!url || owned && owned.slot === slot && owned.url === url);
  }
  function parserIsIdle() {
    try {
      if (window.document && window.document.hidden || Lampa.Player && typeof Lampa.Player.opened === 'function' && Lampa.Player.opened()) return false;
      var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
      return !active || active.component !== 'torrents';
    } catch (ignore) { return false; }
  }
  function selectedManualParser() {
    var saved = Lampa.Storage.get(PARSER_MANUAL_KEY, null);
    if (typeof saved === 'string') { try { saved = JSON.parse(saved); } catch (ignore) { saved = null; } }
    if (!saved) return null;
    var activeSlot = String(readParser('parser_use_link','one') || 'one'), activeUrl = userParserUrl(readParser(nativeSlot(activeSlot).url,''));
    if (activeSlot !== saved.nativeSlot || activeUrl !== saved.url) return null;
    return parserProfiles().filter(function(p){return p.slot === saved.slot && p.url === saved.url && !!p.custom === !!saved.custom;})[0] || null;
  }
  function parserSelectManual(profile) {
    if (!parserSelect(profile)) return false;
    parserAutoRevision++;
    if (autoParserRequested()) Lampa.Storage.set(PARSER_AUTO_KEY,false);
    Lampa.Storage.set(PARSER_MANUAL_KEY,{slot:profile.slot,url:profile.url,custom:!!profile.custom,nativeSlot:String(readParser('parser_use_link','one') || 'one')});
    return true;
  }
  function clearParserManual() {
    if (Lampa.Storage.get(PARSER_MANUAL_KEY,null)) Lampa.Storage.set(PARSER_MANUAL_KEY,null);
  }
  function parserStatus(profile) {
    var result = parserHealth[profile.url], age = result ? Date.now() - result.at : -1;
    if (!result || result.scope !== scopeRevision || age < 0 || age > 60000) return '⚪ Не проверен';
    return result.ok ? '🟢 Доступен · '+result.ms+' мс' : '🔴 Ответ не подтверждён';
  }
  function visibleParserProfiles() {
    var saved = savedUserParserProfiles(), native = parserEnabled() ? parserProfiles().filter(function(p){return !p.custom;}) : [];
    // Hide the native alias which the plugin itself filled; retain user-configured native profiles.
    var owner = currentParserOwner();
    return native.filter(function(p){return !owner || owner.slot !== p.slot || userParserUrl(owner.url) !== p.url || !saved.some(function(q){return q.url===p.url;});}).concat(saved);
  }
  function parserMenuCompactDraw(item) {
    // Limit compact spacing to our own Select menu; no global stylesheet or native menu changes.
    try {
      var node=element(item),title=node&&node.querySelector('.selectbox-item__title'),sub=node&&node.querySelector('.selectbox-item__subtitle');
      if(!node||!node.style)return;
      var selected=node.classList&&node.classList.contains('selected');
      node.style.padding='0.68em '+(selected?'2.9em':'1.4em')+' 0.68em 1.4em';
      if(title&&title.style&&window.innerWidth>=1000)title.style.fontSize='1.15em';
      if(sub&&sub.style){sub.style.marginTop='.28em';sub.style.lineHeight='1.25';if(window.innerWidth>=1000)sub.style.fontSize='1em';}
    } catch(ignore){}
  }
  function parserRows(profiles) {
    var slot = String(readParser('parser_use_link','one') || 'one'), activeUrl = userParserUrl(readParser(nativeSlot(slot).url,''));
    return profiles.map(function(p,i){
      var status=p.custom?parserStatus(p):'Штатный профиль Lampa';
      // Zero-width break opportunities are display-only for old Select builds without onDraw.
      var displayUrl=p.url.length>60?p.url.replace(/(.{24})(?=.)/g,'$1\u200b'):p.url;
      return {title:p.name,subtitle:escapeText(displayUrl)+' · '+status,selected:parserEnabled() && (p.custom?p.url===activeUrl:p.slot===slot),value:i,
        onDraw:function(item){
          // Current Lampa Select supports onDraw; old builds retain the readable text fallback.
          parserMenuCompactDraw(item);
          try{
            var node=element(item), sub=node&&node.querySelector('.selectbox-item__subtitle'), doc=sub&&sub.ownerDocument;
            if(!sub||!doc)return;
            if(sub.style){sub.style.whiteSpace='normal';sub.style.wordBreak='break-word';sub.style.overflowWrap='anywhere';sub.style.maxWidth='100%';}
            var long=p.url.length>60;
            if(!p.custom&&!long)return;
            sub.textContent=long?'':p.url+' · ';
            if(p.custom){
              var colour=status.indexOf('🟢')===0?'#25c768':status.indexOf('🔴')===0?'#ed4545':'#9ba6b7';
              var mark=doc.createElement('span');mark.style.color=colour;mark.textContent='● ';
              sub.appendChild(mark);
            }
            var text=doc.createElement('span');text.textContent=status.replace(/^🟢 |^🔴 |^⚪ /,'');text.style.whiteSpace='nowrap';
            sub.appendChild(text);
            if(long){
              var addr=doc.createElement('span');addr.textContent=p.url;addr.title=p.url;addr.style.display='block';addr.style.whiteSpace='nowrap';addr.style.overflow='hidden';addr.style.textOverflow='ellipsis';addr.style.maxWidth='100%';sub.appendChild(addr);
            }
          }catch(ignore){}
        }};
    });
  }
  function checkPersonalParsers(profiles, done) {
    var revision = scopeRevision, sequence = ++parserHealthSequence;
    var saved = savedUserParserProfiles();
    Object.keys(parserHealth).forEach(function(url){if(!saved.some(function(p){return p.url===url;}))delete parserHealth[url];});
    if(typeof fetch!=='function'||typeof AbortController!=='function'){done([]);return;}
    Promise.all(profiles.map(function(p){
      return probeUserParser(p).then(function(result){
        if (revision===scopeRevision && sequence===parserHealthSequence && savedUserParserProfiles().some(function(q){return q.slot===p.slot && q.url===p.url;})){
          parserHealth[p.url]={at:Date.now(),scope:revision,ok:!!result,ms:result?Math.max(0,result.ms):0};
        }
        return result;
      });
    })).then(function(results){done(results);},function(){done([]);});
  }
  function verifyActiveParserServer(done) {
    var url = activeLibraryServer(), revision = scopeRevision, finished = false, timer, controller;
    function valid(){return url && url === activeLibraryServer() && revision === scopeRevision && String(Lampa.Storage.get('torrserver_auth',false)) !== 'true' && internalClientEnabled();}
    function finish(ok){if(finished)return;finished=true;clearTimeout(timer);done(!!ok && !!valid());}
    if (!valid() || typeof fetch !== 'function' || typeof AbortController !== 'function') {finish(false);return;}
    timer = setTimeout(function(){if(controller)controller.abort();finish(false);},5500);
    probe(url,function(result){
      if(finished || !valid() || !result || result.kind !== 'CrabServer'){finish(false);return;}
      try{
        controller=new AbortController();
        fetch(url+'/settings',{method:'POST',body:'{"action":"get"}',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'},credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal}).then(function(resp){
          if(resp.status!==200 || resp.redirected) throw new Error('settings');
          return resp.json();
        }).then(function(data){finish(!!data && typeof data.CacheSize!=='undefined');},function(){finish(false);});
      } catch(ignore){finish(false);}
    });
  }
  function scheduleAutoParser() {
    if(remoteModeBlocks())return;
    if (!autoParserRequested() || parserAutoTimer || parserAutoPending || !parserEnabled()) return;
    if (current.state !== 'online' || current.kind !== 'CrabServer' || current.url !== activeLibraryServer() || !parserIsIdle()) return;
    var profiles = userParserProfiles(), url = activeLibraryServer(), revision = scopeRevision, choice = parserPreferenceSnapshot(), generation = parserAutoRevision;
    // Do not change a native choice not owned by us, or a remembered explicit manual selection.
    if (!profiles.length || !availableNativeSlot() || !autoOwnsSelection() || selectedManualParser() || !internalClientEnabled()) return;
    var attempt = JSON.stringify([url,revision,profiles]);
    if (parserAutoLast === attempt) return;
    parserAutoTimer=setTimeout(function(){
      parserAutoTimer=null;
      function relevant(){return generation===parserAutoRevision && autoParserRequested() && parserEnabled() && parserIsIdle() && revision===scopeRevision && url===activeLibraryServer() && current.state==='online' && current.kind==='CrabServer' && current.url===url && choice===parserPreferenceSnapshot() && autoOwnsSelection() && !selectedManualParser();}
      if(!relevant())return;
      parserAutoPending=true;
      verifyActiveParserServer(function(ok){
        if(!ok || !relevant()){parserAutoPending=false;return;}
        parserAutoLast=attempt;
        checkPersonalParsers(profiles,function(results){
          if(!relevant()){parserAutoPending=false;return;}
          var best=results.filter(function(r){return r && approvedProfile(r.profile);}).sort(function(a,b){return a.ms-b.ms;})[0];
          if(!best){parserAutoPending=false;return;}
          // The server might have disappeared while the parser check was running.
          verifyActiveParserServer(function(stillOnline){
            parserAutoPending=false;
            if(stillOnline && relevant() && parserSelect(best.profile,true)) libraryNotice('CrabServer: автовыбор — '+best.profile.name+' · '+Math.max(0,best.ms)+' мс');
          });
        });
      });
    },0);
  }
  function toggleAutoParser() {
    if (autoParserRequested()) {
      Lampa.Storage.set(PARSER_AUTO_KEY,false);parserAutoRevision++;parserAutoLast='';
      libraryNotice('Автовыбор при подключении выключен. Штатные настройки Lampa не изменены.');
      return;
    }
    if (!Lampa.Select || typeof Lampa.Select.show!=='function') return;
    Lampa.Select.show({title:'Автовыбор личного парсера при подключении?',items:[
      {title:'Разрешаю автоматический выбор',subtitle:'Только мои сохранённые разрешённые источники. Проверка без ключей; только при доступном выбранном CrabServer. Штатный поиск Lampa включается вами отдельно.',value:'yes'},
      {title:'Отмена',value:'no'}
    ],onBack:returnToSettings,onSelect:function(a){
      returnToSettings();
      if(a.value!=='yes')return;
      Lampa.Storage.set(PARSER_AUTO_KEY,true);clearParserManual();parserAutoRevision++;parserAutoLast='';
      var problem=parserProblem();
      if(problem){libraryNotice(problem);return;}
      if(!autoOwnsSelection()){libraryNotice('Текущий профиль Lampa задан вручную. Для смены выберите «Автовыбор» в списке парсеров.');return;}
      scheduleAutoParser();
    }});
  }
  function probeUserParser(profile) {
    return new Promise(function (resolve) {
      if (typeof fetch !== 'function' || typeof AbortController !== 'function') {
        resolve(null);
        return;
      }
      var controller = new AbortController(),
        done = false,
        started = Date.now();
      var timer = setTimeout(function () {
        controller.abort();
        finish(null);
      }, 3500);
      function finish(value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(value);
      }
      // Neutral API connectivity check, no film identifier or credentials.
      var endpoint = profile.url + '/api/v2.0/indexers/all/results?apikey=&Query=crabserver-connectivity-check';
      try {
        fetch(endpoint, {
          method: 'GET',
          credentials: 'omit',
          redirect: 'error',
          cache: 'no-store',
          signal: controller.signal
        }).then(function (r) {
          if (r.status !== 200 || r.redirected) throw new Error('bad response');
          return r.json();
        }).then(function (data) {
          finish(data && Array.isArray(data.Results) ? {
            profile: profile,
            ms: Date.now() - started
          } : null);
        }, function () {
          finish(null);
        });
      } catch (e) {
        finish(null);
      }
    });
  }
  function autoParser(onReady, onFail) {
    function fail(message) {
      libraryNotice(message);
      if (typeof onFail === 'function') onFail();
    }
    if(parserProblem()){fail(parserProblem());return;}
    if(typeof fetch!=='function'||typeof AbortController!=='function'){fail('В этом клиенте нельзя безопасно измерить ответ. Выберите личный источник вручную.');return;}
    var profiles = userParserProfiles();
    if (!profiles.length) {
      fail('Сначала добавьте адреса своих разрешённых парсеров в настройках CrabServer.');
      return;
    }
    if (!availableNativeSlot()) {
      fail('Нет свободного профиля Jackett без ключа.');
      return;
    }
    libraryNotice('Проверяю доступность ваших парсеров…');
    var preferences = parserPreferenceSnapshot(), revision = scopeRevision;
    checkPersonalParsers(profiles,function (results) {
      if (revision !== scopeRevision || preferences !== parserPreferenceSnapshot() || !parserEnabled()) { fail('Настройки изменились. Повторите автовыбор.'); return; }
      var good = results.filter(function (r) {
        return r && approvedProfile(r.profile);
      }).sort(function (a, b) {
        return a.ms - b.ms;
      });
      if (!good.length) {
        fail('Ни один парсер не подтвердил совместимый API Jackett.');
        return;
      }
      onReady(good[0].profile);
    });
  }
  function settingsParserMenu() {
    if (!Lampa.Select || typeof Lampa.Select.show !== 'function') return;
    var profiles=visibleParserProfiles(), problem=parserProblem(), ticket=++parserMenuSequence;
    var items=parserRows(profiles);
    if (userParserProfiles().length) {
      items.unshift({title:'Проверить доступность',subtitle:'Обновить статус личных адресов · без поиска фильма',value:'check'});
      items.unshift({title:'Автовыбор',subtitle:'Самый быстрый подтверждённый личный источник сейчас',value:'auto'});
    }
    if(problem) items.push({title:'Парсер недоступен',subtitle:problem,value:'help'});
    items.push({title:'Редактировать личные адреса',subtitle:'До четырёх адресов · QR-ввод в настройках CrabServer',value:'edit'});
    function back(){if(ticket===parserMenuSequence)parserMenuSequence++;returnToSettings();}
    function apply(p,manual){
      if (!(manual ? parserSelectManual(p) : parserSelect(p))) return;
      if(!manual)clearParserManual();
      libraryNotice('Выбран '+escapeText(p.name));
      try{if(Lampa.Settings && typeof Lampa.Settings.update==='function' && Lampa.Controller && typeof Lampa.Controller.enabled==='function' && Lampa.Controller.enabled().name==='settings_component')Lampa.Settings.update();}catch(ignore){}
    }
    Lampa.Select.show({title:'Мои парсеры',items:items,onDraw:parserMenuCompactDraw,onBack:back,onSelect:function(a){
      if(ticket!==parserMenuSequence)return;
      back();
      if(a.value==='help'){libraryNotice(parserProblem());return;}
      if(a.value==='edit'){manageParserFields();return;}
      if(parserProblem()){libraryNotice(parserProblem());return;}
      var context=Lampa.Activity&&Lampa.Activity.active&&Lampa.Activity.active(), waitTicket=parserMenuSequence;
      function same(){return waitTicket===parserMenuSequence && (!context || Lampa.Activity.active()===context) && (!Lampa.Controller || typeof Lampa.Controller.enabled!=='function' || Lampa.Controller.enabled().name==='settings_component');}
      if(a.value==='check'||a.value==='auto'){
        verifyActiveParserServer(function(ok){
          if(!same())return;
          if(!ok){libraryNotice('Сначала подтвердите доступность выбранного CrabServer.');return;}
          if(a.value==='auto'){autoParser(function(p){if(same())verifyActiveParserServer(function(ready){if(ready&&same())apply(p,false);});});return;}
          checkPersonalParsers(userParserProfiles(),function(){if(same())settingsParserMenu();});
        });
        return;
      }
      var p=profiles[Number(a.value)];
      if(p&&approvedProfile(p))apply(p,true);
    }});
    if(problem)libraryNotice(problem);
  }
  // Optional metadata-only adapter to the native Lampa parser. Use only the
  // four user-configured, approved sources. No automatic playback or media probing.
  var MERGED_MODE_KEY = 'crabserver_merge_sources_test',
    mergedTicket = 0,
    mergedWrapper = null;
  function smartRequested() {
    return String(Lampa.Storage.get(MERGED_MODE_KEY, false)) === 'true';
  }
  function mergeEnabled() {
    return smartRequested() && freshBandwidth() > 0;
  }
  function normalizedInfoHash(value) {
    var hash = String(value || '').trim();
    if (/^[a-f0-9]{40}$/i.test(hash)) return hash.toLowerCase();
    if (!/^[A-Z2-7]{32}$/i.test(hash)) return '';
    var abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
      bits = 0,
      acc = 0,
      hex = '';
    hash = hash.toUpperCase();
    for (var i = 0; i < hash.length; i++) {
      acc = acc << 5 | abc.indexOf(hash[i]);
      bits += 5;
      if (bits >= 8) {
        bits -= 8;
        hex += ('0' + (acc >> bits & 255).toString(16)).slice(-2);
      }
    }
    return hex.length === 40 ? hex : '';
  }
  function resultIdentity(row) {
    var direct = normalizedInfoHash(row.InfoHash || row.Infohash);
    if (direct) return 'btih:' + direct;
    var magnet = String(row.MagnetUri || row.Magnet || '');
    var match = magnet.match(/[?&]xt=([^&]+)/i),
      value = '';
    if (match) {
      try {
        value = decodeURIComponent(match[1]);
      } catch (ignore) {}
    }
    if (/^urn:btih:/i.test(value)) {
      var hash = normalizedInfoHash(value.slice(9));
      if (hash) return 'btih:' + hash;
    }
    var link = String(row.downloadUrl || row.Link || '');
    return /^https?:\/\//i.test(link) && link.length <= 2048 ? 'url:' + link : '';
  }
  function mergeMetadata(groups) {
    var seen = Object.create(null),
      result = [];
    groups.forEach(function (group) {
      if (!Array.isArray(group)) return;
      group.forEach(function (row) {
        if (!row || typeof row.Title !== 'string' || !row.Title.trim()) return;
        var id = resultIdentity(row),
          index = id && Object.prototype.hasOwnProperty.call(seen, id) ? seen[id] : -1;
        if (index < 0) {
          if (id) seen[id] = result.length;
          result.push(row);
          return;
        }
        var current = result[index],
          nextSeeds = Number(row.Seeders),
          oldSeeds = Number(current.Seeders);
        // Keep one coherent observation. Never add peer counts or mix metadata.
        if (isFinite(nextSeeds) && (!isFinite(oldSeeds) || nextSeeds > oldSeeds)) result[index] = row;
      });
    });
    return result;
  }
  function collectMetadata(profiles, request, onComplete, timeout) {
    var groups = [],
      pending = profiles.length,
      good = 0,
      finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      onComplete({
        Results: mergeMetadata(groups),
        sources: good,
        total: profiles.length
      });
    }
    var timer = setTimeout(finish, timeout || 4500);
    if (!pending) {
      finish();
      return;
    }
    profiles.forEach(function (profile, index) {
      var settled = false;
      function settle(data) {
        if (settled || finished) return;
        settled = true;
        if (data && Array.isArray(data.Results)) {
          groups[index] = data.Results;
          good++;
        }
        if (--pending === 0) finish();
      }
      try {
        request(profile, index, settle, function () {
          settle(null);
        });
      } catch (ignore) {
        settle(null);
      }
    });
  }
  function installMergedAdapter() {
    var parser = Lampa.Parser;
    if (!parser || typeof parser.get !== 'function' || typeof parser.jackett !== 'function') return false;
    if (mergedWrapper && parser.get === mergedWrapper) return true;
    var nativeGet = parser.get;
    var wrapper = function (params, done, fail) {
      var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
      if (!params || !params.crabserver_local_parser || !params.crabserver_merged || !active || active.component !== 'torrents' || !active.crabserver_merged || !mergeEnabled()) return nativeGet.apply(this, arguments);
      var ticket = ++mergedTicket,
        profiles = userParserProfiles();
      function relevant() {
        return ticket === mergedTicket && Lampa.Activity.active() === active && active.crabserver_merged && mergeEnabled();
      }
      collectMetadata(profiles, function (profile, index, ok, error) {
        if (!approvedProfile(profile)) {
          error();
          return;
        }
        parser.jackett(params, profile.url, '', index, function (data) {
          if (!approvedProfile(profile)) {
            error();
            return;
          }
          ok(data);
        }, error);
      }, function (result) {
        if (!relevant()) return;
        if (!result.sources) {
          if (typeof fail === 'function') fail('Объединённый поиск недоступен. Выберите обычный парсер.');
          return;
        }
        libraryNotice('Источники: ' + result.sources + ' из ' + result.total + ' · без дублей: ' + result.Results.length);
        if (typeof done === 'function') done({
          Results: result.Results
        });
      }, 4500);
    };
    try {
      parser.get = wrapper;
      if (parser.get !== wrapper) return false;
      mergedWrapper = wrapper;
      return true;
    } catch (ignore) {
      return false;
    }
  }
  function refreshParserMode(card, merged) {
    if (card) card.crabserver_merged = !!merged;
    if (Lampa.Activity && typeof Lampa.Activity.refresh === 'function') Lampa.Activity.refresh();
  }
  function nativeRoute(movie, profile, merged, manual, clearManual) {
    if (!movie || !requireInternalClient()) return;
    var title = String(movie.title || movie.name || ''),
      original = String(movie.original_title || movie.original_name || title);
    if (!title && !original) return;
    if (merged) {
      if (!mergeEnabled() || !userParserProfiles().length || !installMergedAdapter()) return;
    } else if (!(manual ? parserSelectManual(profile) : parserSelect(profile))) return;
    if(clearManual)clearParserManual();
    var info = {};
    Object.keys(movie).forEach(function (k) {
      info[k] = movie[k];
    });
    info.title = title;
    info.original_title = original;
    if (!Array.isArray(info.genres)) info.genres = [];
    // Open Lampa's own torrent screen, which uses the active user-configured server profile.
    Lampa.Activity.push({
      url: '',
      title: merged ? 'CrabServer · общий список' : 'CrabServer · раздачи',
      component: 'torrents',
      search: original || title,
      search_one: title || original,
      search_two: original || title,
      movie: info,
      page: 1,
      crabserver_local_parser: true,
      crabserver_merged: !!merged
    });
  }
  function parserMenu(movie, card, fromList, presenceChecked) {
    if (!Lampa.Select || typeof Lampa.Select.show !== 'function' || !requireInternalClient()) return;
    if(!fromList && !presenceChecked && libraryPresenceScope()) {
      var requestTicket=++parserMenuSequence;
      refreshLibraryPresence().then(function(){
        if(requestTicket===parserMenuSequence && (!card || Lampa.Activity.active()===card) &&
           !(window.document&&window.document.hidden) &&
           !(Lampa.Player&&Lampa.Player.opened&&Lampa.Player.opened()))parserMenu(movie,card,false,true);
      });
      return;
    }
    var profiles = visibleParserProfiles(), items = parserRows(profiles), ticket=++parserMenuSequence;
    if (mergeEnabled() && userParserProfiles().length && installMergedAdapter()) items.unshift({
      title: 'Все мои парсеры',
      subtitle: 'Объединённый список разрешённых источников',
      value: 'merged'
    });
    if (userParserProfiles().length) items.unshift({
      title: 'Проверить доступность',
      subtitle: 'Обновить статус личных адресов без поиска фильма',
      value: 'check'
    });
    if (userParserProfiles().length) items.unshift({
      title: 'Автовыбор парсера',
      subtitle: 'Проверить сохранённые адреса без API-ключей и выбрать быстрый доступный Jackett',
      value: 'auto'
    });
    if (!fromList && libraryPresenceKnown()) items.push({
      title: 'Моя библиотека CrabServer',
      subtitle: 'Уже добавленные файлы',
      value: 'library'
    });
    var blocked = parserProblem();
    items.push({
      title: blocked ? 'Парсер недоступен' : 'Настроить свой парсер',
      subtitle: blocked || 'Настройки Lampa → Парсер. Добавьте собственный Jackett или адрес в настройках CrabServer.',
      value: 'help'
    });
    function back() {
      if(ticket===parserMenuSequence)parserMenuSequence++;
      if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');
    }
    Lampa.Select.show({
      title: 'Смотреть через CrabServer — парсер',
      items: items,
      onDraw: parserMenuCompactDraw,
      onBack: back,
      onSelect: function (a) {
        if(ticket!==parserMenuSequence)return;
        if (a.value === 'help') {
          back();
          libraryNotice(parserProblem() || 'Откройте настройки CrabServer и добавьте адреса разрешённых парсеров');
          return;
        }
        if (a.value === 'library') {
          back();
          openLibrary(card);
          return;
        }
        if (a.value === 'merged') {
          back();
          openLibrary(card, function () {
            if (fromList) {
              if (requireInternalClient() && installMergedAdapter()) refreshParserMode(card, true);
            } else nativeRoute(movie, null, true);
          });
          return;
        }
        if (a.value === 'check') {
          back();
          var waitTicket=parserMenuSequence;
          openLibrary(card,function(){
            if(waitTicket!==parserMenuSequence)return;
            checkPersonalParsers(userParserProfiles(),function(){if(waitTicket===parserMenuSequence && Lampa.Activity.active()===card)parserMenu(movie,card,fromList);});
          });
          return;
        }
        if (a.value === 'auto') {
          back();
          openLibrary(card, function () {
            autoParser(function (p) {
              if (Lampa.Activity.active() !== card) return;
              if (fromList) {
                if (requireInternalClient() && parserSelect(p)){clearParserManual();refreshParserMode(card, false);}
              } else nativeRoute(movie, p,false,false,true);
            });
          });
          return;
        }
        var p = profiles[Number(a.value)];
        if (!p || !approvedProfile(p)) {
          back();
          if(parserProblem())libraryNotice(parserProblem());
          return;
        }
        back();
        openLibrary(card, function () {
          if (!approvedProfile(p)) return;
          if (fromList) {
            if (requireInternalClient() && parserSelectManual(p)) refreshParserMode(card, false);
          } else nativeRoute(movie, p, false, true);
        });
      }
    });
  }
  // Explicit card action starts a bounded availability check only for user-configured addresses.
  // Manual switching remains in the list. Never select a provider not configured by the user.
  var directTicket = 0;
  function openDirectCard(movie, card) {
    if(!smartServerRequested()) {openDirectCardSelected(movie,card);return;}
    if(!requireInternalClient())return;
    var ticket=++smartServerCardTicket, activity=card||Lampa.Activity.active();
    // Do not allow the startup task to commit while this card is opening its
    // original route. An older card callback is invalidated before aborting.
    if(smartServerTask)smartServerStop('replaced');
    smartServerRun(activity,function(reason){
      // A skipped check (e.g. status scan busy, no bridge) must not suppress
      // the original card action. Suppress only stale/playing/hidden contexts.
      try {
        if(reason!=='playback' && reason!=='hidden' && ticket===smartServerCardTicket && Lampa.Activity.active()===activity &&
           !(window.document&&window.document.hidden) &&
           !(Lampa.Player&&Lampa.Player.opened&&Lampa.Player.opened()))openDirectCardSelected(movie,card);
      } catch(ignore) {}
    });
  }
  function openDirectCardSelected(movie, card) {
    if (!requireInternalClient()) return;
    var ticket = ++directTicket;
    function stillActive() {
      return ticket === directTicket && (!card || Lampa.Activity.active() === card) && internalClientEnabled();
    }
    function fallback() {
      if (stillActive()) parserMenu(movie, card, false);
    }
    openLibrary(card, function () {
      if (!stillActive()) return;
      var manual = selectedManualParser();
      if (manual) { nativeRoute(movie,manual); return; }
      if (mergeEnabled() && userParserProfiles().length) {
        if (installMergedAdapter()) {
          nativeRoute(movie, null, true);
          return;
        }
        libraryNotice('Объединённый поиск: эта версия Lampa не поддерживает адаптер.');
      }
      if (userParserProfiles().length) {
        autoParser(function (p) {
          if (stillActive() && approvedProfile(p)) nativeRoute(movie, p);
        }, fallback);
      } else {
        var slot = String(readParser('parser_use_link', 'one') || 'one'),
          profiles = parserProfiles();
        var current = profiles.filter(function (p) {
          return !p.custom && p.slot === slot;
        })[0] || profiles[0];
        if (current && approvedProfile(current)) nativeRoute(movie, current);else fallback();
      }
    });
  }
  function addLibraryButton(e) {
    if (!e || e.type !== 'complite' || !libraryEnabled() || !libraryCapable()) return;
    var root = e.body || e.object && e.object.activity && e.object.activity.render && e.object.activity.render();
    if (!root || typeof root.find !== 'function' || typeof window.$ !== 'function') return;
    if (root.find('.view--crabserver-library').length) return;
    var container = root.find('.full-start-new__buttons').first();
    if (!container.length) container = root.find('.full-start__buttons').first();
    if (!container.length) return;
    var button = window.$('<div class="full-start__button selector view--crabserver-library"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5h16v14H4z"/><path d="m10 9 5 3-5 3z"/></svg><span>Смотреть через CrabServer</span></div>');
    button.on('hover:enter', function () {
      var card = Lampa.Activity && typeof Lampa.Activity.active === 'function' ? Lampa.Activity.active() : null;
      var movie = e.data && e.data.movie;
      if (movie && Lampa.Select && typeof Lampa.Select.show === 'function') openDirectCard(movie, card);else openLibrary(card);
    });
    container.prepend(button);
  }
  var filterRevision = 0;
  function addParserSwitcher(e) {
    if (!e || e.component !== 'torrents' || e.type !== 'start' && e.type !== 'init') return;
    var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
    if (!active || !active.crabserver_local_parser) return;
    var ticket = ++filterRevision,
      tries = 0;
    function render() {
      if (ticket !== filterRevision || Lampa.Activity.active() !== active || ++tries > 20) return;
      var root = active.activity && active.activity.render && active.activity.render();
      var filter = root && root.find && root.find('.torrent-filter').first();
      if (!filter || !filter.length) {
        setTimeout(render, 250);
        return;
      }
      if (filter.find('.crab-local-parser-switch').length) return;
      if (typeof window.$ !== 'function') return;
      var slot = String(readParser('parser_use_link', 'one'));
      var activeUrl = userParserUrl(readParser(nativeSlot(slot).url, ''));
      var custom = userParserProfiles().filter(function (p) {
        return p.url === activeUrl;
      })[0];
      var label = active.crabserver_merged ? 'Все мои парсеры' : custom ? custom.name : slot === 'two' ? 'Jackett 2' : 'Jackett 1';
      var btn = window.$('<div class="simple-button simple-button--filter selector crab-local-parser-switch">Парсер: ' + label + '</div>');
      btn.on('hover:enter', function () {
        parserMenu(active.movie, active, true);
      });
      filter.append(btn);
    }
    render();
  }

  // Independent MediaInfo hints; uses only already-present file metadata and names.
  // Inspiration: IPTVgeek/lampa-plugins/mediainfo (no upstream code copied).
  // Mark the existing resolution chip, not HDR, audio, subtitles or the whole row.
  // The numeric badges are independent signals, not measured download speeds.
  // Reference bands: <=50 red, 200 amber, >=1000 green; invert for peers.
  function releaseCountColor(value, descending) {
    var count = String(value || '').trim().replace(/[\s\u00a0\u202f]/g, '');
    if (!/^\d+$/.test(count)) return '';
    var n = Number(count);
    var fraction = n <= 50 ? 0 : n < 200 ? 0.5 * (n - 50) / 150 : 0.5 + 0.5 * Math.min(1, (n - 200) / 800);
    if (descending) fraction = 1 - fraction;
    var red = [255, 119, 124],
      amber = [255, 206, 120],
      green = [101, 232, 161];
    var a = fraction < 0.5 ? red : amber,
      b = fraction < 0.5 ? amber : green;
    var t = fraction < 0.5 ? fraction * 2 : (fraction - 0.5) * 2;
    return 'rgb(' + a.map(function (c, i) {
      return Math.round(c + (b[i] - c) * t);
    }).join(', ') + ')';
  }
  function paintReleaseCount(row, selector, descending) {
    if (!row.querySelector) return;
    var badge = row.querySelector(selector);
    if (!badge || !badge.style) return;
    var color = releaseCountColor(badge.textContent, descending);
    if (!color) return;
    if (badge.parentElement && badge.parentElement.style) badge.parentElement.style.setProperty('color', color, 'important');
    badge.style.setProperty('background-color', color, 'important');
    badge.style.setProperty('color', '#201c19', 'important');
  }
  function releaseSizeColor(bytes) {
    var n = Number(bytes);
    if (!isFinite(n) || n <= 0) return '';
    var gib = n / 1073741824;
    var fraction = gib <= 3 ? 0 : gib < 12 ? 0.5 * (gib - 3) / 9 : 0.5 + 0.5 * Math.min(1, (gib - 12) / 28);
    var green = [101, 232, 161],
      amber = [255, 206, 120],
      red = [255, 119, 124];
    var a = fraction < 0.5 ? green : amber,
      b = fraction < 0.5 ? amber : red;
    var t = fraction < 0.5 ? fraction * 2 : (fraction - 0.5) * 2;
    return 'rgb(' + a.map(function (c, i) {
      return Math.round(c + (b[i] - c) * t);
    }).join(', ') + ')';
  }
  function paintReleaseSize(row, data) {
    if (!row.querySelector || !data) return;
    var badge = row.querySelector('.torrent-item__size'),
      color = releaseSizeColor(data.Size);
    if (!badge || !badge.style || !color) return;
    badge.style.setProperty('background-color', color, 'important');
    badge.style.setProperty('color', '#201c19', 'important');
  }
  // Initial focus uses displayed metadata only. Never fetches or starts media
  // and never overrides a user who has already interacted with the list.
  var BANDWIDTH_KEY = 'crabserver_bandwidth_mbps';
  var SPEED_RESULT_KEY = 'crabserver_bandwidth_measurement',
    SPEED_ATTEMPT_KEY = 'crabserver_bandwidth_attempt';
  var SPEED_BYTES = 6000000,
    SPEED_DAY = 86400000,
    speedTestRunning = false,
    speedRow = null;
  function freshBandwidth() {
    var saved = Lampa.Storage.get(SPEED_RESULT_KEY, {});
    var mbps = saved && Number(saved.mbps),
      age = Date.now() - Number(saved && saved.at);
    return isFinite(mbps) && mbps > 0 && age >= 0 && age < SPEED_DAY ? mbps : 0;
  }
  function connectionBudget() {
    var measured = freshBandwidth();
    if (measured) return measured;
    var c = window.navigator && window.navigator.connection;
    var estimate = c && Number(c.downlink);
    return isFinite(estimate) && estimate > 0 ? estimate : 0;
  }
  function measureBandwidthSample(request, clock) {
    var ctrl = new AbortController(),
      start = clock(),
      timer = setTimeout(function () {
        ctrl.abort();
      }, 8000);
    var url = 'https://speed.cloudflare.com/__down?bytes=' + SPEED_BYTES;
    function consume(resp) {
      if (!resp || resp.status !== 200 || resp.redirected || !resp.body || !resp.body.getReader) throw Error('speed test unsupported');
      var reader = resp.body.getReader(),
        count = 0;
      function read() {
        return reader.read().then(function (part) {
          if (part.done) {
            if (count !== SPEED_BYTES) throw Error('incomplete sample');
            return count;
          }
          count += part.value.byteLength;
          if (count > SPEED_BYTES) {
            ctrl.abort();
            throw Error('oversize sample');
          }
          return read();
        });
      }
      return read();
    }
    return Promise.resolve().then(function () {
      return request(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: ctrl.signal
      });
    }).then(consume).then(function (bytes) {
      var ms = clock() - start;
      if (!isFinite(ms) || ms < 10) throw Error('invalid duration');
      var value = bytes * 8 / (ms * 1000);
      if (!isFinite(value) || value <= 0 || value > 10000) throw Error('invalid speed');
      return Math.round(value * 10) / 10;
    }).then(function (v) {
      clearTimeout(timer);
      return v;
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }
  function runBandwidthTest(manual, enableAfter) {
    if(remoteModeBlocks())return;
    if (speedTestRunning || typeof fetch !== 'function' || typeof AbortController !== 'function') return;
    if (!manual) {
      if (!smartRequested()) return;
      var last = Number(Lampa.Storage.get(SPEED_ATTEMPT_KEY, 0));
      if (last > 0 && Date.now() - last < SPEED_DAY) return;
      var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
      if (active && active.component !== 'main' && active.component !== 'category') return;
      if (window.document && window.document.hidden) return;
    }
    speedTestRunning = true;
    Lampa.Storage.set(SPEED_ATTEMPT_KEY, Date.now());
    if (manual) libraryNotice('Измерение скорости…');
    renderBandwidth();
    measureBandwidthSample(fetch, function () {
      return window.performance && window.performance.now ? window.performance.now() : Date.now();
    }).then(function (value) {
      Lampa.Storage.set(SPEED_RESULT_KEY, {
        mbps: value,
        at: Date.now()
      });
      if (enableAfter) Lampa.Storage.set(MERGED_MODE_KEY, true);
      if (manual) libraryNotice('Измерено примерно ' + value + ' Мбит/с.');
    }, function () {
      if (manual) libraryNotice('Замер недоступен. Умный поиск не включён.');
    }).then(function () {
      speedTestRunning = false;
      renderBandwidth();
    }, function () {
      speedTestRunning = false;
      renderBandwidth();
    });
  }
  function rankInitialCandidate(entries, speed) {
    if (!isFinite(speed) || speed <= 0) return null;
    var ceiling = speed * 0.65,
      best = null,
      bestScore = -1;
    for (var i = 0; i < entries.length; i++) {
      var data = entries[i].data || {},
        bitrate = Number(data.bitrate),
        seeds = Number(data.Seeders),
        peers = Number(data.Peers);
      if (!isFinite(bitrate) || bitrate <= 0 || bitrate > ceiling || !isFinite(seeds) || seeds < 100) continue;
      // Use reported availability only. A healthy band wins over a higher
      // bitrate with a sparse listing; never interpret reported seeds as live peers.
      var band = seeds >= 500 ? 2 : seeds >= 200 ? 1 : 0;
      var availability = Math.min(1, Math.log(1 + seeds) / Math.log(1001));
      var balance = isFinite(peers) && peers >= 0 ? seeds / (seeds + peers + 1) : 0.5;
      var score = band + 0.70 * availability + 0.20 * balance + 0.10 * bitrate / ceiling;
      if (score > bestScore) {
        best = entries[i];
        bestScore = score;
      }
    }
    return best;
  }
  function markInitialRecommendation(row) {
    if (!row || !row.querySelector || !row.ownerDocument || !row.ownerDocument.createElement || row.querySelector('.crabserver-recommended')) return;
    var bitrate = row.querySelector('.torrent-item__bitrate') || row.querySelector('.bitrate');
    if (!bitrate || !bitrate.parentNode) return;
    var badge = row.ownerDocument.createElement('span');
    badge.className = 'crabserver-recommended';
    badge.textContent = 'РЕКОМЕНДУЕМ';
    if (badge.style) {
      badge.style.marginRight = '.5em';
      badge.style.color = '#75e8a4';
      badge.style.fontSize = '.9em';
      badge.style.fontWeight = 'bold';
      badge.style.whiteSpace = 'nowrap';
    }
    bitrate.parentNode.insertBefore(badge, bitrate);
  }
  var initialFocus = null;
  function queueInitialFocus(active, row, data) {
    if (!active || !active.crabserver_merged || !mergeEnabled() || !row || !data || !row.ownerDocument) return;
    if (!initialFocus || initialFocus.active !== active) {
      if (initialFocus && initialFocus.finish) initialFocus.finish();
      var state = {
        active: active,
        entries: [],
        done: false,
        interacted: false,
        timer: null
      };
      var doc = row.ownerDocument;
      function interaction() {
        state.interacted = true;
        state.finish();
      }
      state.finish = function () {
        clearTimeout(state.timer);
        state.done = true;
        doc.removeEventListener('keydown', interaction, true);
        doc.removeEventListener('pointerdown', interaction, true);
      };
      initialFocus = state;
      doc.addEventListener('keydown', interaction, true);
      doc.addEventListener('pointerdown', interaction, true);
      // Rendering can precede activation of the content controller, especially
      // on slower TVs. Retry only within a bounded initial window.
      var deadline = Date.now() + 2000;
      function attempt() {
        if (state.done) return;
        if (state.interacted || Lampa.Activity.active() !== active || !active.crabserver_merged || !mergeEnabled()) {
          state.finish();
          return;
        }
        var ctrl = Lampa.Controller,
          enabled = ctrl && typeof ctrl.enabled === 'function' && ctrl.enabled();
        var root = element(active.activity && active.activity.render && active.activity.render());
        if (enabled && enabled.name === 'content' && root && root.contains && typeof ctrl.collectionFocus === 'function') {
          var best = rankInitialCandidate(state.entries.filter(function (entry) {
            return root.contains(entry.row) && entry.row.offsetParent !== null;
          }), connectionBudget());
          if (best) {
            state.finish();
            ctrl.collectionFocus(best.row, root);
            markInitialRecommendation(best.row);
            return;
          }
        }
        if (Date.now() >= deadline) {
          state.finish();
          return;
        }
        state.timer = setTimeout(attempt, 150);
      }
      state.timer = setTimeout(attempt, 450);
    }
    if (!initialFocus.done) initialFocus.entries.push({
      row: row,
      data: data
    });
  }
  function speedGuide(value) {
    return 'Минимум: 10 Мбит/с  ·  Ваша скорость: ' + (value > 0 ? value + ' Мбит/с' : '—') + '  ·  Рекомендуемая: 50 Мбит/с';
  }
  function renderBandwidth() {
    if (!speedRow || !speedRow.querySelector) return;
    var name = speedRow.querySelector('.settings-param__name'),
      description = speedRow.querySelector('.settings-param__descr');
    var saved = Lampa.Storage.get(SPEED_RESULT_KEY, {}),
      v = Number(saved && saved.mbps);
    if (name) name.textContent = 'Умный поиск раздач · ' + (speedTestRunning ? 'замер…' : mergeEnabled() ? 'Да' : smartRequested() ? 'ожидает замера' : 'Нет');
    if (description) description.textContent = 'Рекомендует подходящий вариант по измеренной скорости интернета. ' + speedGuide(isFinite(v) && v > 0 ? v : 0) + (v > 0 && !freshBandwidth() ? ' · замер устарел' : '');
    if (speedRow.style) speedRow.style.opacity = speedTestRunning ? '.6' : '';
  }
  function toggleSmartSearch() {
    if (speedTestRunning) return;
    if (smartRequested()) {
      Lampa.Storage.set(MERGED_MODE_KEY, false);
      renderBandwidth();
      return;
    }
    runBandwidthTest(true, true);
  }
  function renameLibraryAction(event) {
    if (!event || event.type !== 'onlong' || !Array.isArray(event.menu)) return;
    var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
    if (!active || active.component !== 'torrents' || !active.crabserver_local_parser) return;
    event.menu.forEach(function (action) {
      if (action && action.tomy === true) action.title = 'Добавить в мою библиотеку CrabServer';
    });
  }
  function highlightReleaseQuality(event) {
    if (!event || event.type !== 'render') return;
    var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
    if (!active || active.component !== 'torrents' || !active.crabserver_local_parser) return;
    var row = element(event.item);
    if (!row || !row.querySelectorAll) return;
    paintReleaseCount(row, '.torrent-item__seeds span', false);
    paintReleaseCount(row, '.torrent-item__grabs span', true);
    paintReleaseSize(row, event.element);
    queueInitialFocus(active, row, event.element);
    var chips = row.querySelectorAll('.torrent-item__ffprobe .m-resolution');
    for (var i = 0; i < chips.length; i++) {
      var chip = chips[i],
        label = String(chip.textContent || '').trim();
      if (!/^(?:8K|4K|2K|UHD|FHD|HD|SD|LD|4320p|2160p|1440p|1080p|720p|480p|360p)$/i.test(label) || !chip.style) continue;
      chip.style.setProperty('background-color', '#75e8a4', 'important');
      chip.style.setProperty('color', '#092619', 'important');
      chip.style.setProperty('border-color', '#75e8a4', 'important');
    }
  }
  // Single native file chooser only; preserve native row, size, focus and handlers.
  var oneFileList=null,oneFileRow=null,oneFileModal=null,oneFileStyle=null,ONE_FILE_CLASS='crab-r38-file-dialog';
  function oneFileReset(){
    if(oneFileModal&&oneFileModal.classList)oneFileModal.classList.remove(ONE_FILE_CLASS);
    if(oneFileStyle&&oneFileStyle.parentNode)oneFileStyle.parentNode.removeChild(oneFileStyle);
    oneFileList=oneFileRow=oneFileModal=oneFileStyle=null;
  }
  function oneFileHas(n,c){return !!(n&&n.classList&&n.classList.contains(c));}
  function oneFileCompact(e,row,path){
    var p=e.params,el=e.element,f=p&&p.files,items=e.items,list=row.parentNode;
    if(!Array.isArray(items)||items.length!==1||items[0]!==el||!Array.isArray(f)||f.length!==1||!f[0]||f[0].path!==path||el.id==null||f[0].id!==el.id||!isFinite(Number(el.length))||Number(el.length)<=0||p.seasons||p.movie&&p.movie.name||el.episode||!oneFileHas(list,'torrent-files')||!oneFileHas(row,'selector'))return null;
    var file=oneFileHas(row,'torrent-file'),serial=oneFileHas(row,'torrent-serial');
    if(file===serial)return null;
    var body=row.querySelector(file?'.torrent-file__title':'.torrent-serial__body'),size=row.querySelector(file?'.torrent-file__size':'.torrent-serial__size');
    if(!body||!size||!String(size.textContent||'').trim())return null;
    if(list.children.length===1&&list.children[0]===row){oneFileList=list;oneFileRow=row;}
    return body;
  }
  function oneFileUpdate(e){
    var list=oneFileList,row=oneFileRow,root=e&&element(e.html),updated=e&&element(e.new_html);
    oneFileReset();
    if(!list||list!==updated||!oneFileHas(root,'modal')||!oneFileHas(root,'modal--large')||oneFileHas(root,ONE_FILE_CLASS)||!root.contains(list)||list.children.length!==1||list.children[0]!==row)return;
    var n=list.parentNode;
    if(!oneFileHas(n,'scroll__body')||!oneFileHas(n=n.parentNode,'scroll__content')||!oneFileHas(n=n.parentNode,'scroll')||!oneFileHas(n=n.parentNode,'modal__body')||!oneFileHas(n=n.parentNode,'modal__content')||n.parentNode!==root)return;
    var doc=window.document;if(!doc||!doc.head||!doc.createElement||doc.getElementById(ONE_FILE_CLASS))return;
    var style=doc.createElement('style');style.id=ONE_FILE_CLASS;
    style.textContent='@media(min-width:481px){.modal.'+ONE_FILE_CLASS+'>.modal__content{width:86%;max-width:48em;box-sizing:border-box;height:auto;min-height:0}}@media(min-width:481px) and (max-width:900px){.modal.'+ONE_FILE_CLASS+'>.modal__content{width:98%}}';
    doc.head.appendChild(style);oneFileList=list;oneFileRow=row;oneFileStyle=style;oneFileModal=root;root.classList.add(ONE_FILE_CLASS);
  }
  function localMediaInfo(event) {
    if (String(Lampa.Storage.get('crabserver_local_mediainfo', true)) === 'false' || !event || event.type !== 'render' || !event.element || !event.item) return;
    var el = event.element,
      path = el.path || el.path_human || '';
    if (typeof path !== 'string' || !/\.(mkv|mp4|webm|mov|avi|m4v|ts|m2ts|mpeg|mpg|wmv)$/i.test(path)) return;
    var row = element(event.item);
    if (!row || !row.querySelector || !row.appendChild || row.querySelector('.crab-local-mediainfo')) return;
    var compact=oneFileCompact(event,row,path);
    var name = (compact?path.split(/[\\\/]/).pop():path).slice(-512).replace(/_/g, ' '),
      inferred = [],
      observed = [];
    var hints = [[/\b(?:2160p|4k|uhd)\b/i, '2160p/4K'], [/\b1080[pi]\b/i, '1080p/i'], [/\b720p\b/i, '720p'], [/\b(?:hevc|[xh][. ]?265)\b/i, 'HEVC'], [/\b(?:avc|[xh][. ]?264)\b/i, 'AVC'], [/\bav1\b/i, 'AV1'], [/\b(?:hdr10\+?|hdr|hlg)\b/i, 'HDR'], [/\b(?:dolby[ ._-]*vision|dovi|dv)\b/i, 'Dolby Vision']];
    hints.forEach(function (pair) {
      if (pair[0].test(name)) inferred.push(pair[1]);
    });
    if(compact){var res=inferred.filter(function(x){return /^(2160p|1080p|720p)/.test(x);}),codec=inferred.filter(function(x){return /^(HEVC|AVC|AV1)$/.test(x);});inferred=inferred.filter(function(x){return !(res.length>1&&res.indexOf(x)>=0||codec.length>1&&codec.indexOf(x)>=0);});}
    function number(value, limit) {
      var n = Number(value);
      return isFinite(n) && n > 0 && n <= limit ? Math.round(n) : 0;
    }
    function word(value) {
      return typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,23}$/i.test(value) ? value.toUpperCase() : '';
    }
    // Older Lampa may reuse shared ffprobe across several files. Only trust it for one-file lists.
    if (Array.isArray(event.items) && event.items.length === 1) {
      var probeData = el.ffprobe,
        streams = Array.isArray(probeData) ? probeData : probeData && probeData.streams;
      if (Array.isArray(streams)) streams.slice(0, 64).forEach(function (st) {
        if (!st || typeof st !== 'object' || observed.length >= 12) return;
        var codec = word(st.codec_name),
          lang = word(st.tags && st.tags.language);
        if (st.codec_type === 'video' && (!st.disposition || Number(st.disposition.attached_pic) !== 1)) {
          var w = number(st.width, 16384),
            h = number(st.height, 16384);
          if (w && h || codec) observed.push('Видео: ' + (w && h ? w + '×' + h : '') + (w && h && codec ? ' · ' : '') + codec);
        } else if (st.codec_type === 'audio') {
          var channels = number(st.channels, 32);
          if (codec || channels || lang) observed.push('Аудио: ' + [codec, channels ? channels + ' кан.' : '', lang].filter(Boolean).join(' · '));
        } else if (st.codec_type === 'subtitle' && (codec || lang)) observed.push('Субтитры: ' + [codec, lang].filter(Boolean).join(' · '));
      });
    }
    if (!observed.length && !inferred.length && !compact) return;
    var wrap = window.document.createElement('div');
    wrap.className = 'crab-local-mediainfo';
    wrap.style.cssText = 'font-size:.76em;line-height:1.45;margin-top:.35em;opacity:.85;white-space:normal;overflow-wrap:anywhere'+(compact?';word-wrap:break-word;max-width:100%':'');
    wrap.textContent = observed.length ? 'MediaInfo: ' + observed.join(' | ') : inferred.length ? 'По имени файла: ' + inferred.join(' · ') : 'Качество и кодек не определены';
    (compact || row.querySelector('.torrent-serial__content') || row).appendChild(wrap);
  }
  // Poster resolution from user-approved release metadata. No media downloads,
  // no third-party defaults, no Parser.get monkey patch and no native setting writes.
  var QUALITY_KEY = 'crabserver_card_quality', qualityRunning = false, qualityObserver, qualityMutation, qualityTimer, qualitySweepTimer, qualityJobs = [],
    qualityCards = [], qualityQueue = [], qualityCache = Object.create(null), qualityOrder = [], qualityRequests = [], qualityDetail = null, qualityScope = '', qualityLast = 0, qualityPriorityPass = null, qualityPrioritySerial = 0;
  var QUALITY_LIMIT = 12, QUALITY_INTERVAL = 1200, QUALITY_TTL = 30 * 60 * 1000, QUALITY_NEGATIVE = 3 * 60 * 1000, QUALITY_BYTES = 524288;
  function qualityParallelism() {
    var n=window.navigator||{}, ua=String(n.userAgent||''), android=/Android\s+([0-9]+)/i.exec(ua);
    if (/Android/i.test(ua)&&(!android||Number(android[1])<=8) || isBrowserTV() || Number(n.deviceMemory)>0&&Number(n.deviceMemory)<=2 || Number(n.hardwareConcurrency)>0&&Number(n.hardwareConcurrency)<=2) return 1;
    return 2;
  }
  function qualityBusy(){ return qualityJobs.length>0; }
  function qualityCancelAll(){ qualityJobs.slice().forEach(function(j){j.cancel();}); }
  function qualityEnabled() { return String(Lampa.Storage.get(QUALITY_KEY, false)) === 'true'; }
  function qualityWords(v) {
    var s = String(v || '').slice(0, 512).toLowerCase().replace(/ё/g, 'е');
    return s.replace(/[^0-9a-z\u00c0-\u024f\u0400-\u052f\u0370-\u03ff\u3040-\u30ff\u3400-\u9fff]+/g, ' ').trim().replace(/\s+/g, ' ');
  }
  function qualityMovie(m) {
    if (!m || m.adult || m.blocked || m.lgbt || m.media_type === 'person' || m.media_type==='collection' || typeof m.gender !== 'undefined') return null;
    var serial=m.media_type==='tv'||!!m.original_name||!!m.first_air_date||Number(m.number_of_seasons)>0;
    var id = String(m.id || ''), year = String(serial?m.first_air_date||m.release_year||'':m.release_date||m.release_year||'').slice(0,4),
      title=String(serial?m.name||m.original_name||'':m.title||m.original_title||'').trim().slice(0,160), names=[];
    var source=String(m.source||'tmdb');
    if (!/^[a-z0-9_-]{1,60}$/i.test(id)||!/^[a-z0-9_-]{1,24}$/i.test(source)||!/^(?:19|20)\d{2}$/.test(year)||!title) return null;
    var original=serial?m.original_name:m.original_title;
    [title,original].forEach(function(v){var n=qualityWords(v);if(n&&names.indexOf(n)<0)names.push(n);});
    if(!names.length)return null;
    names.sort(function(a,b){return b.length-a.length;});
    var imdb=/^tt\d{5,12}$/.test(String(m.imdb_id||''))?String(m.imdb_id):'';
    return {key:source+':'+(serial?'tv:':'')+id+':'+year,title:title,original:String(original||title).slice(0,160),names:names,year:year,imdb:imdb,serial:serial};
  }
  function qualityReleaseTail(movie, title) {
    if (!movie || typeof title !== 'string' || title.length > 512) return null;
    // .ts at the end can be a transport-stream extension, not TeleSync.
    var clean = title.replace(/\.(?:mkv|mp4|avi|m4v|mov|webm|mpeg|mpg|m2ts|ts|wmv)$/i, '');
    var n = qualityWords(clean);
    for (var i = 0; i < movie.names.length; i++) {
      var name = movie.names[i];
      if (n.indexOf(name + ' ') !== 0) continue;
      var rest = n.slice(name.length + 1);
      // A dual-language release may include the other complete movie title before its year.
      for (var j = 0; j < movie.names.length; j++) {
        var alt = movie.names[j];
        if (rest.indexOf(alt + ' ') === 0) { rest = rest.slice(alt.length + 1); break; }
      }
      if (rest === movie.year) return '';
      if (rest.indexOf(movie.year + ' ') === 0) return rest.slice(5);
    }
    return null;
  }
  function qualityResolution(meta) {
    var streams = Array.isArray(meta) ? meta : meta && meta.streams;
    if (!Array.isArray(streams)) return '';
    var video = streams.filter(function (st) { return st && st.codec_type === 'video' && (!st.disposition || Number(st.disposition.attached_pic) !== 1); });
    if (video.length !== 1) return '';
    var w = Number(video[0].width), h = Number(video[0].height);
    if (!(w > 0 && h > 0 && w <= 16384 && h <= 16384)) return '';
    if (w >= 7600 && h >= 3000 || h >= 4200 && w >= 5500) return '8K';
    if (w >= 3800 && h >= 1500 || h >= 2100 && w >= 3000) return '4K';
    if (w >= 2500 && h >= 1000 || h >= 1400 && w >= 1900) return 'QHD';
    if (w >= 1900 && h >= 760 || h >= 1060 && w >= 1400) return 'FHD';
    if (w >= 1260 && h >= 500 || h >= 700 && w >= 900) return 'HD';
    if (w >= 480 && h >= 240) return 'SD';
    return '';
  }
  function qualityClassify(movie, title, trustedMeta) {
    var tail = qualityReleaseTail(movie, title);
    if (tail === null) return null;
    var t = ' ' + tail + ' ', type = '', camera = false;
    function has(re) { return re.test(t); }
    if (has(/ (?:hdcam|hd cam|camrip|cam rip|cam) /)) { type = 'CAMRip'; camera = true; }
    else if (has(/ (?:hdts|hd ts|telesync|tele sync|ts) /)) { type = 'TS'; camera = true; }
    else if (has(/ (?:telecine|tele cine|hdtc|hd tc|tc|dvdscr|dvd scr|screener) /)) { type = 'TC/SCR'; camera = true; }
    else if (has(/ (?:blu ray|bluray|bdremux|bd remux|bdrip|bd rip|remux) /)) type = 'BluRay';
    else if (has(/ (?:web dl|webdl|web d l) /)) type = 'WEB-DL';
    else if (has(/ (?:webrip|web rip) /)) type = 'WEBRip';
    else if (has(/ (?:hdtv|hd tv) /)) type = 'HDTV';
    else if (has(/ (?:dvdrip|dvd rip|dvd) /)) type = 'DVD';
    var observed = qualityResolution(trustedMeta), resolution = observed;
    // No resolution from catalog poster, bitrate, HDR or file size.
    if (!resolution) {
      if (has(/ (?:4320p|8k) /)) resolution='8K';
      else if (has(/ (?:2160p|4k|uhd) /)) resolution='4K';
      else if (has(/ (?:1440p|qhd) /)) resolution='QHD';
      else if (has(/ (?:1080p|1080i|fhd|full hd) /)) resolution='FHD';
      else if (has(/ (?:720p|720i|hd) /)) resolution='HD';
      else if (has(/ (?:576p|576i|480p|480i|sd) /)) resolution='SD';
    }
    var rank = {'8K':60,'4K':50,'QHD':40,'FHD':30,'HD':20,'SD':10}, label = camera ? type : resolution || type;
    if (!label) return null;
    // A cinema recording never outranks a non-camera release regardless of pixel count.
    return {label:label, type:type, resolution:resolution, verified:!!observed && !camera, camera:camera, score:camera ? (type==='CAMRip'?1:type==='TS'?2:3) : (rank[resolution] || 8) * 10 + (observed?2:0) + (type?1:0)};
  }
  function qualityBest(movie, list) {
    if (!Array.isArray(list)) return null;
    var best = null;
    list.slice(0, 256).forEach(function (r) {
      if (!r || typeof r.Title !== 'string') return;
      // If the source explicitly reports zero seeders, do not claim a version is available.
      if (r.Seeders !== undefined && r.Seeders !== null && r.Seeders !== '' && isFinite(Number(r.Seeders)) && Number(r.Seeders) <= 0) return;
      var next = qualityClassify(movie, r.Title, null);
      if (next && (!best || next.score > best.score)) best=next;
    });
    return best;
  }
  function qualityProfile() {
    try {
      var personal = userParserProfiles(), slot = String(readParser('parser_use_link', 'one') || 'one'), active = userParserUrl(readParser(nativeSlot(slot).url, ''));
      // Use exactly one explicitly configured source; never copy API keys into the request.
      var preferred = personal.filter(function (p) {return p.url === active;})[0];
      if (preferred) return preferred;
      if (personal.length) return personal[0];
      if (active && !String(readParser(nativeSlot(slot).key, '') || '').trim()) return parserProfiles().filter(function (p) { return !p.custom && p.url === active && p.slot === slot; })[0] || null;
    } catch (ignore) {}
    return null;
  }
  function qualityTrackScope() {
    var profile=qualityProfile(),scope=profile?profile.slot+'|'+profile.url:'';
    if (scope !== qualityScope) {
      qualityScope=scope; qualityCache=Object.create(null);qualityOrder=[];qualityQueue=[];
      qualityCancelAll();
      qualityCards.forEach(function (c) {qualityRender(c.node,c.movie,false);});
      if (qualityDetail) qualityRender(qualityDetail.node,qualityDetail.movie,true);
    }
    return profile;
  }
  function qualityLookup(movie) {
    var old = qualityCache[movie.key], now=Date.now();
    if(!old||old.until<=now)return null;
    if(movie.serial&&old.episodes){
      var e=old.episodes[old.latestEpisode];
      if(!e||e.latestUntil<=now)return null;
      old.best=e.bestUntil>now?e.best:e.latest;
    }
    return old;
  }
  function qualityRenderStored(movie){
    qualityCards.forEach(function(c){if(c.movie.key===movie.key)qualityRender(c.node,c.movie,false);});
    if (qualityDetail && qualityDetail.movie.key===movie.key) qualityRender(qualityDetail.node,movie,true);
  }
  function qualityStoreEpisode(movie,best,ttl){
    // Only the most recently actually verified episode is displayed, never the
    // highest-numbered or highest-quality episode across the series. Within one
    // episode retain a stronger still-fresh observation without extending its TTL.
    if(!best||!best.verified||!/^S\d{2}E\d{2,3}$/.test(String(best.episode||'')))return;
    var now=Date.now(),entry=qualityLookup(movie),ep=best.episode;
    if(!entry||!entry.episodes)entry={episodes:Object.create(null),episodeOrder:[]};
    var prior=entry.episodes[ep], keep=prior&&prior.bestUntil>now&&prior.best.score>best.score;
    entry.episodes[ep]={best:keep?prior.best:best,bestUntil:keep?prior.bestUntil:now+ttl,latest:best,latestUntil:now+ttl};
    entry.episodeOrder=entry.episodeOrder.filter(function(k){var e=entry.episodes[k];if(k===ep)return false;if(!e||e.latestUntil<=now){delete entry.episodes[k];return false;}return true;});
    entry.episodeOrder.push(ep);while(entry.episodeOrder.length>12)delete entry.episodes[entry.episodeOrder.shift()];
    entry.latestEpisode=ep;entry.best=entry.episodes[ep].best;entry.until=now+ttl;
    if(!Object.prototype.hasOwnProperty.call(qualityCache,movie.key))qualityOrder.push(movie.key);
    qualityCache[movie.key]=entry;while(qualityOrder.length>250)delete qualityCache[qualityOrder.shift()];
    qualityRenderStored(movie);
  }
  function qualityStore(movie, best, ttl, merge) {
    if(movie.serial){qualityStoreEpisode(movie,best,ttl);return;}
    var old=qualityLookup(movie);
    if (merge && old && old.best && (!best || old.best.score>=best.score)) return;
    if (!Object.prototype.hasOwnProperty.call(qualityCache,movie.key)) qualityOrder.push(movie.key);
    qualityCache[movie.key]={best:best,until:Date.now()+ttl};
    while (qualityOrder.length>250) delete qualityCache[qualityOrder.shift()];
    qualityRenderStored(movie);
  }
  function qualityBadgeText(s) {
    var t=String(s||'').trim().replace(/^[≈~✓ ]+|[≈~✓ ]+$/g,'');
    if(t.length>40)return false;
    var parts=t.replace(/[·|+]/g,' ').replace(/FULL HD/gi,'FHD').replace(/WEB[ -]?DL/gi,'WEB-DL').replace(/BLU[ -]?RAY/gi,'BLURAY').split(/\s+/);
    var primary=/^(?:8K|4K|2K|QHD|UHD|FHD|HD|SD|4320P|2160P|1440P|1080[PI]|720[PI]|576[PI]|480[PI]|CAMRIP|HDCAM|CAM|HDTS|TS|TELESYNC|HDTC|TC|TC\/SCR|WEB-DL|WEBRIP|BLURAY|BDRIP|REMUX|HDTV|DVD(?:RIP)?)$/i;
    return parts.some(function(x){return primary.test(x);})&&parts.every(function(x){return primary.test(x)||/^(?:HDR10|HDR|DV|HEVC|H264|H265|AV1|10BIT)$/i.test(x);});
  }
  // Resolution coexistence: explicit semantic badges are evidence of an
  // existing quality display, never evidence of another plugin's identity.
  var qualityOwnerToken={},qualityStyleToken="q"+Math.random().toString(36).slice(2), QUALITY_BADGE_SELECTOR='.card__quality,.card__quality-badge,[data-quality-badge]';
  function qualityOwnedNode(node){return !!node&&node.__csR36QualityOwner===qualityOwnerToken;}
  function qualityOwnedTree(node){for(var n=node;n;n=n.parentNode)if(qualityOwnedNode(n))return true;return false;}
  function qualityForeign(poster){
    if(!poster||!poster.querySelectorAll)return false;
    var nodes=poster.querySelectorAll(QUALITY_BADGE_SELECTOR);
    for(var i=0;i<nodes.length;i++){
      var n=nodes[i];if(qualityOwnedTree(n))continue;
      if(n.matches&&n.matches('button,a,input,select,.selector')||n.querySelector&&n.querySelector('button,a,input,select,.selector'))continue;
      if(qualityBadgeText(n.textContent))return true;
    }
    return false;
  }
  function qualityForeignCached(poster,movie){
    if(!poster)return false;
    var old=poster.__csR36QualityRenderState;
    if(!qualityMutation||!old||old.owner!==qualityOwnerToken||old.key!==movie.key||poster.__csR36QualityDirty){
      old={owner:qualityOwnerToken,key:movie.key,foreign:qualityForeign(poster)};poster.__csR36QualityRenderState=old;delete poster.__csR36QualityDirty;
    }
    return old.foreign;
  }
  function qualityOwnBadge(poster){var badge=poster&&poster.__csR36QualityBadge;return qualityOwnedNode(badge)&&badge.parentNode===poster?badge:null;}
  function qualityPristine(badge){return qualityOwnedNode(badge)&&!(badge.children&&badge.children.length)&&!(badge.childNodes&&badge.childNodes.length>1)&&String(badge.textContent||'')===String(badge.__csR36QualityText||'');}
  function qualityDropBadge(poster){if(!poster)return;var badge=qualityOwnBadge(poster);if(badge&&!qualityPristine(badge))return;if(badge)badge.remove();delete poster.__csR36QualityBadge;}
  function qualityDropPoster(poster){if(!poster)return;qualityDropBadge(poster);if(poster.__csR36QualityRenderState&&poster.__csR36QualityRenderState.owner===qualityOwnerToken)delete poster.__csR36QualityRenderState;delete poster.__csR36QualityDirty;}
  function qualityPoster(root, detail) {return root && root.querySelector && root.querySelector(detail ? '.full-start-new__poster,.full-start__poster' : '.card__view');}
  function qualityRender(root,movie,detail) {
    var poster=qualityPoster(root,detail);if(!poster)return;
    var badge=qualityOwnBadge(poster);
    if(!qualityRunning){qualityDropPoster(poster);return;}
    var cached=qualityLookup(movie),result=cached&&cached.best;
    if(qualityForeignCached(poster,movie)||!result){qualityDropBadge(poster);return;}
    if(badge&&!qualityPristine(badge))return;
    if(!badge){badge=window.document.createElement('div');badge.className='cs-quality-badge';badge.__csR36QualityOwner=qualityOwnerToken;badge.setAttribute('data-cs-quality-owner','r36');badge.setAttribute('data-cs-quality-scope',qualityStyleToken);poster.appendChild(badge);poster.__csR36QualityBadge=badge;}
    var text=result.label+(result.verified?' ✓':'')+(result.episode?' · '+result.episode:'');if(badge.textContent!==text)badge.textContent=text;badge.__csR36QualityText=text;
    var tone=result.camera?'camera':result.label==='4K'||result.label==='8K'?'high':'normal';
    if(!badge.getAttribute||badge.getAttribute('data-cs-quality-tone')!==tone)badge.setAttribute('data-cs-quality-tone',tone);
    var hint=(result.episode?'Проверен отдельный эпизод '+result.episode+': ':'Найдена версия: ')+result.label+(result.type && result.type!==result.label?' · '+result.type:'')+' · '+(result.verified?'разрешение подтверждено MediaInfo':'по маркировке раздачи');
    if(!badge.getAttribute||badge.getAttribute('title')!==hint)badge.setAttribute('title',hint);
    if(!badge.getAttribute||badge.getAttribute('aria-label')!==hint)badge.setAttribute('aria-label',hint);
  }
  function qualityAllowed() {
    if(!qualityRunning||!qualityEnabled()||!parserEnabled()||!window.document||window.document.hidden)return false;
    try {if(Lampa.Player&&Lampa.Player.opened&&Lampa.Player.opened())return false; if(Lampa.Modal&&Lampa.Modal.opened&&Lampa.Modal.opened())return false; var c=Lampa.Controller&&Lampa.Controller.enabled&&Lampa.Controller.enabled(); if(c && /^(?:settings|select|input|keyboard|modal)/.test(c.name||''))return false;}catch(ignore){}
    return true;
  }
  function qualityConnected(node){return !!(node&&(typeof node.isConnected==='boolean'?node.isConnected:window.document&&window.document.body&&window.document.body.contains(node)));}
  // Visibility/geometry is stable inside one synchronous sweep or pump only.
  // Discard the memo before yielding, so scroll/activity changes always recheck.
  function qualityPriorityBatch(run){
    if(qualityPriorityPass)return run();
    qualityPriorityPass={id:++qualityPrioritySerial,movies:Object.create(null)};
    try{return run();}finally{qualityPriorityPass=null;}
  }
  function qualityPriority(c) {
    if(!c)return 0;
    if(!qualityPriorityPass)return qualityPriorityNow(c);
    if(c.__csQualityPriorityStamp!==qualityPriorityPass.id){c.__csQualityPriorityStamp=qualityPriorityPass.id;c.__csQualityPriorityValue=qualityPriorityNow(c);}
    return c.__csQualityPriorityValue;
  }
  function qualityPriorityNow(c) {
    if(!qualityConnected(c.node)||qualityForeignCached(qualityPoster(c.node,!!c.detail),c.movie))return 0;
    if(c.detail)return 3;
    var r=c.node.getBoundingClientRect&&c.node.getBoundingClientRect(), near=qualityParallelism()===2?160:0;
    if(r&&r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<window.innerHeight&&r.left<window.innerWidth)return 2;
    if(!r&&qualityObserver&&c.visible)return 2;
    if(near&&r&&r.width>0&&r.height>0&&r.bottom>-near&&r.right>-near&&r.top<window.innerHeight+near&&r.left<window.innerWidth+near)return 1;
    return 0;
  }
  function qualityVisible(c){return qualityPriority(c)>0;}
  function qualityMoviePriority(movie){
    var memo=qualityPriorityPass&&qualityPriorityPass.movies;
    if(memo&&Object.prototype.hasOwnProperty.call(memo,movie.key))return memo[movie.key];
    var p=0;qualityCards.forEach(function(c){if(c.movie.key===movie.key)p=Math.max(p,qualityPriority(c));});
    if(qualityDetail&&qualityDetail.movie.key===movie.key)p=Math.max(p,qualityPriority(qualityDetail));
    if(memo)memo[movie.key]=p;
    return p;
  }
  function qualityRelevant(movie){return qualityMoviePriority(movie)>0;}
  function qualityEnqueue(c){
    if(!qualityRunning||c.movie.serial||qualityLookup(c.movie)||!qualityScope||qualityJobs.some(function(j){return j.movie.key===c.movie.key;})||qualityQueue.some(function(m){return m.key===c.movie.key;})||!qualityVisible(c))return;
    if(qualityQueue.length>=12){
      var worst=0;
      for(var i=1;i<qualityQueue.length;i++)if(qualityMoviePriority(qualityQueue[i])<qualityMoviePriority(qualityQueue[worst]))worst=i;
      if(qualityPriority(c)<=qualityMoviePriority(qualityQueue[worst]))return;
      qualityQueue.splice(worst,1);
    }
    qualityQueue.push(c.movie);qualitySchedule();
  }
  function qualitySchedule(){
    if(qualityTimer||qualityJobs.length>=qualityParallelism()||cardInfoJob||!qualityRunning||!qualityQueue.length)return;
    if(!qualityAllowed())return;
    qualityRequests=qualityRequests.filter(function(t){return Date.now()-t<60000;});
    var wait=Math.max(0,qualityLast+QUALITY_INTERVAL-Date.now());if(qualityRequests.length>=QUALITY_LIMIT)wait=Math.max(wait,qualityRequests[0]+60000-Date.now()+10);
    qualityTimer=setTimeout(function(){qualityTimer=null;qualityPump();},wait);
  }
  function qualityReadResponse(r) {
    if(!r||r.status!==200||r.redirected) return Promise.reject(new Error('invalid response'));
    var len=Number(r.headers&&r.headers.get&&r.headers.get('content-length'));if(len>QUALITY_BYTES)return Promise.reject(new Error('large response'));
    if(!r.body||typeof r.body.getReader!=='function'||typeof TextDecoder!=='function') {
      // A browser lacking bounded streaming may still handle explicitly small bodies.
      if(!(len>0&&len<=QUALITY_BYTES))return Promise.reject(new Error('unbounded response'));
      return r.text().then(function(s){if(s.length>QUALITY_BYTES)throw new Error('large response');return JSON.parse(s);});
    }
    var reader=r.body.getReader(), decoder=new TextDecoder('utf-8'),total=0,s='';
    function next(){return reader.read().then(function(part){if(part.done)return JSON.parse(s+decoder.decode());total+=part.value.byteLength;if(total>QUALITY_BYTES){reader.cancel();throw new Error('large response');}s+=decoder.decode(part.value,{stream:true});return next();});}
    return next();
  }
  function qualityPump() {return qualityPriorityBatch(qualityPumpNow);}
  function qualityPumpNow() {
    if(!qualityAllowed()||qualityJobs.length>=qualityParallelism()||cardInfoJob)return;
    var profile=qualityTrackScope();if(!profile||typeof fetch!=='function'||typeof AbortController!=='function')return;
    qualityQueue=qualityQueue.filter(function(m){return !m.serial&&qualityRelevant(m)&&!qualityLookup(m)&&!qualityJobs.some(function(j){return j.movie.key===m.key;});});
    if(!qualityQueue.length)return;
    qualityRequests=qualityRequests.filter(function(t){return Date.now()-t<60000;});if(qualityRequests.length>=QUALITY_LIMIT||Date.now()-qualityLast<QUALITY_INTERVAL){qualitySchedule();return;}
    var selected=0;for(var i=1;i<qualityQueue.length;i++)if(qualityMoviePriority(qualityQueue[i])>qualityMoviePriority(qualityQueue[selected]))selected=i;
    var m=qualityQueue.splice(selected,1)[0],controller=new AbortController(),job={movie:m,controller:controller,scope:qualityScope,cancel:function(){controller.abort();finish(null,false);}};
    qualityJobs.push(job);qualityLast=Date.now();qualityRequests.push(qualityLast);
    var timeout=setTimeout(function(){controller.abort();finish(null,false,true);},4000),finished=false;
    function finish(v,ok,timedOut){
      if(finished)return;finished=true;clearTimeout(timeout);qualityJobs=qualityJobs.filter(function(j){return j!==job;});
      if(qualityRunning&&qualityEnabled()&&job.scope===qualityScope&&(!controller.signal.aborted||timedOut))qualityStore(m,v,ok&&v?QUALITY_TTL:ok?QUALITY_NEGATIVE:60000,true);
      cardInfoSchedule();qualitySchedule();qualityDeferSweep();
    }
    var endpoint=profile.url+'/api/v2.0/indexers/all/results?apikey=&Query='+encodeURIComponent(m.title+' '+m.year)+'&title='+encodeURIComponent(m.title)+'&title_original='+encodeURIComponent(m.original)+'&year='+m.year+'&is_serial=1&Category%5B%5D=2000';
    try{fetch(endpoint,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal}).then(qualityReadResponse).then(function(data){if(!data||!Array.isArray(data.Results))return finish(null,false);finish(qualityBest(m,data.Results),true);},function(){finish(null,false);});}catch(ignore){finish(null,false);}
    qualitySchedule();
  }
  function qualityInspect(node) {
    if(!node||!node.classList)return;
    var c=node.__csQualityCard, unsupported=node.classList.contains('card--collection')||node.classList.contains('card--category')||node.classList.contains('card-episode');
    var m=unsupported?null:qualityMovie(node.card_data);
    if(!m||!qualityPoster(node,false)){
      if(c){if(qualityObserver)qualityObserver.unobserve(node);qualityCards=qualityCards.filter(function(x){return x!==c;});delete node.__csQualityCard;var poster=qualityPoster(node,false);qualityDropPoster(poster);}
      return;
    }
    if(c&&c.movie.key!==m.key){if(qualityObserver)qualityObserver.unobserve(node);qualityCards=qualityCards.filter(function(x){return x!==c;});c=null;}
    if(!c){c={node:node,movie:m,visible:false};node.__csQualityCard=c;qualityCards.push(c);var poster=qualityPoster(node,false);if(poster)poster.__csR36QualityDirty=true;if(qualityObserver)qualityObserver.observe(node);}
    qualityRender(node,m,false);
  }
  function qualitySweep() {return qualityPriorityBatch(qualitySweepNow);}
  function qualitySweepNow() {
    if(!qualityRunning)return;qualityTrackScope();
    qualityCards=qualityCards.filter(function(c){if(qualityConnected(c.node))return true;if(qualityObserver)qualityObserver.unobserve(c.node);var poster=qualityPoster(c.node,false);qualityDropPoster(poster);delete c.node.__csQualityCard;return false;});
    var doc=window.document,nodes=doc.querySelectorAll('.card');for(var i=0;i<nodes.length;i++)qualityInspect(nodes[i]);
    // Register the whole card set before building per-pass key priorities, so a
    // newly recycled duplicate cannot make the key's priority artificially low.
    qualityCards.forEach(qualityEnqueue);
    qualityQueue=qualityQueue.filter(function(m){return qualityRelevant(m)&&!qualityLookup(m);});
    qualityJobs.slice().forEach(function(j){if(!qualityRelevant(j.movie))j.cancel();});
    if(qualityDetail&&qualityConnected(qualityDetail.node)){qualityRender(qualityDetail.node,qualityDetail.movie,true);qualityEnqueue(qualityDetail);}
    qualitySchedule();
  }
  function qualityDeferSweep(){if(!qualityRunning||qualitySweepTimer)return;qualitySweepTimer=setTimeout(function(){qualitySweepTimer=null;qualitySweep();},qualityParallelism()===1?180:65);}
  function qualityFull(e){if(!qualityRunning||!e||e.type!=='complite'||!e.data||!e.data.movie)return;var m=qualityMovie(e.data.movie),root=element(e.body);if(qualityDetail&&qualityDetail.node!==root)qualityDropPoster(qualityPoster(qualityDetail.node,true));qualityDetail=m&&root?{movie:m,node:root,detail:true}:null;qualityDeferSweep();}
  function qualityObserveRelease(e){
    if(!qualityRunning||!e||e.type!=='render'||!e.element)return;
    try{var a=Lampa.Activity.active(),m=a&&a.component==='torrents'&&!a.from_search&&qualityMovie(a.movie); if(!m||m.serial)return;qualityTrackScope();
    if(e.element.Seeders!==undefined&&e.element.Seeders!==null&&e.element.Seeders!==''&&isFinite(Number(e.element.Seeders))&&Number(e.element.Seeders)<=0)return;
    var best=qualityClassify(m,e.element.Title,null);if(best)qualityStore(m,best,QUALITY_TTL,true);}catch(ignore){}
  }
  function qualityLocalFile(el){
    try{
      var slot=String(Lampa.Storage.get('torrserver_use_link','one')),configured=normalize(Lampa.Storage.get(slot==='two'?'torrserver_url_two':'torrserver_url',''));
      if(!configured||typeof URL!=='function'||typeof el.url!=='string')return false;
      var base=new URL(configured),stream=new URL(el.url);
      if(base.username||base.password||base.search||base.hash||stream.username||stream.password||stream.hash||base.origin!==stream.origin||base.pathname!=='/'||!/^\/stream(?:\/[^/]+)?$/.test(stream.pathname))return false;
      var hash=String(el.torrent_hash||''),id=Number(el.id);
      if(!/^[a-f0-9]{40}$/i.test(hash)||!isFinite(id)||Math.floor(id)!==id||id<1||id>2147483647||stream.searchParams.getAll('link').length!==1||stream.searchParams.get('link')!==hash||stream.searchParams.getAll('index').length!==1||stream.searchParams.get('index')!==String(id))return false;
      var h=base.hostname;if(h==='localhost'||h==='127.0.0.1'||h==='[::1]')return true;
      return !!privateTvAddress(base.origin.replace(/^https:/,'http:'));
    }catch(ignore){return false;}
  }
  function qualityEpisode(movie,path,el){
    if(!movie.serial||!qualityLocalFile(el))return '';
    var tail=qualityReleaseTail(movie,path);
    if(tail===null)return '';
    var hit=/(?:^| )s(\d{1,2})e(\d{1,3})(?: |$)/.exec(tail);
    if(!hit||(tail.match(/s\d{1,2}e\d{1,3}/g)||[]).length!==1||/s\d{1,2}e\d{1,3}e\d|s\d{1,2}e\d{1,3} (?:e\d|s\d)|s\d{1,2}e\d{1,3}\s+\d{1,3}(?: |$)/.test(tail))return '';
    var season=Number(hit[1]),episode=Number(hit[2]);
    if(season<1||episode<1||season!==Number(el.season)||episode!==Number(el.episode))return '';
    return 'S'+('0'+season).slice(-2)+'E'+(episode<10?'0':'')+episode;
  }
  function qualityObserveFile(e){
    if(!qualityRunning||!e||e.type!=='render'||!e.element||!Array.isArray(e.items)||e.items.length!==1)return;
    try{var a=Lampa.Activity.active(),m=a&&a.component==='torrents'&&qualityMovie(a.movie);if(!m)return;
    qualityTrackScope();
    var path=String(e.element.path||e.element.path_human||'').split(/[\\/]/).pop(),x=qualityClassify(m,path,e.element.ffprobe);
    if(!x||!x.verified)return;
    if(m.serial){x.episode=qualityEpisode(m,path,e.element);if(!x.episode)return;}
    qualityStore(m,x,QUALITY_TTL,true);}catch(ignore){}
  }
  function qualityStop(){
    qualityRunning=false;clearTimeout(qualityTimer);qualityTimer=null;clearTimeout(qualitySweepTimer);qualitySweepTimer=null;qualityQueue=[];
    qualityCancelAll();cardInfoSchedule();
    if(qualityObserver){qualityObserver.disconnect();qualityObserver=null;}if(qualityMutation){qualityMutation.disconnect();qualityMutation=null;}
    qualityCards.forEach(function(c){qualityRender(c.node,c.movie,false);delete c.node.__csQualityCard;});qualityCards=[];
    if(qualityDetail){qualityRender(qualityDetail.node,qualityDetail.movie,true);qualityDetail=null;}
  }
  function qualityStart(){
    if(!qualityEnabled()){qualityStop();return;}if(qualityRunning){qualityDeferSweep();return;}
    var doc=window.document;if(!doc||!doc.body||!doc.querySelectorAll)return;
    qualityRunning=true;
    if(!doc.getElementById('cs-quality-r36-owned-style')){var style=doc.createElement('style');style.id='cs-quality-r36-owned-style';style.textContent='.cs-quality-badge[data-cs-quality-owner="r36"]{box-sizing:border-box;position:absolute;top:.42em;right:.42em;z-index:4;pointer-events:none;border-radius:.5em;padding:.31em .49em;font-size:.92em;line-height:1.15;font-weight:800;letter-spacing:.035em;text-shadow:0 1px 2px #0008;color:#b8e4ff;background:rgba(13,20,33,.90);border:1px solid #a6d9ff99;box-shadow:0 2px 6px #0009;white-space:nowrap}.cs-quality-badge[data-cs-quality-owner="r36"][data-cs-quality-tone="high"]{border-color:#83edb4b5;color:#98f7bf}.cs-quality-badge[data-cs-quality-owner="r36"][data-cs-quality-tone="camera"]{border-color:#ff7f8ab5;color:#ff9ea6}';style.textContent=style.textContent.split('[data-cs-quality-owner="r36"]').join('[data-cs-quality-scope="'+qualityStyleToken+'"]');(doc.head||doc.body).appendChild(style);}
    if(typeof window.IntersectionObserver==='function')qualityObserver=new window.IntersectionObserver(function(entries){entries.forEach(function(e){var c=e.target.__csQualityCard;if(!c)return;c.visible=e.isIntersecting&&e.intersectionRatio>=.2;if(e.isIntersecting){qualityRender(c.node,c.movie,false);qualityPriorityBatch(function(){qualityEnqueue(c);});}});qualitySchedule();},{threshold:[0,.2],rootMargin:qualityParallelism()===2?'160px':'0px'});
    if(typeof window.MutationObserver==='function'){qualityMutation=new window.MutationObserver(function(records){var relevant=false;records.forEach(function(r){var target=r.target;if(qualityOwnedTree(target))return;var posterTarget=target&&target.closest&&target.closest('.card__view,.full-start-new__poster,.full-start__poster');function changed(n){if(qualityOwnedTree(n))return;if(posterTarget){relevant=true;posterTarget.__csR36QualityDirty=true;return;}if(n.nodeType===1&&(n.matches&&n.matches('.card')||n.querySelector&&n.querySelector('.card')))relevant=true;}for(var i=0;i<r.addedNodes.length;i++)changed(r.addedNodes[i]);for(var j=0;j<r.removedNodes.length;j++)changed(r.removedNodes[j]);});if(relevant)qualityDeferSweep();});qualityMutation.observe(doc.body,{childList:true,subtree:true});}
    qualitySweep();
  }
  function qualityChanged(){if(qualityEnabled()){qualityStart();qualityDeferSweep();}else qualityStop();}
  function qualitySettings(){
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:QUALITY_KEY,type:'trigger',default:false},field:{name:'Отображать качество на карточках',description:'По маркировке доступных раздач из выбранного личного парсера. CAMRip/TS красным; если уже есть явная плашка качества, свою не показываем. Видимые карточки в приоритете. Для сериалов — последняя проверенная локальная серия (SxxExx), не качество всего сериала.'},onChange:qualityChanged});
    if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){if(!e)return;var name=String(e.name||'');if(name===QUALITY_KEY)qualityChanged();else if(/^crabserver_parser_url_[1-4]$|^parser_use_link$|^parser_use$|^parser_torrent_type$|^jackett_url(?:_two)?$|^jackett_key(?:_two)?$/.test(name)&&qualityRunning){qualityTrackScope();qualityDeferSweep();}});
    if(Lampa.Listener&&Lampa.Listener.follow){Lampa.Listener.follow('full',qualityFull);Lampa.Listener.follow('torrent',qualityObserveRelease);Lampa.Listener.follow('torrent_file',qualityObserveFile);Lampa.Listener.follow('activity',function(){qualityDeferSweep();});}
    if(Lampa.Settings&&Lampa.Settings.listener)Lampa.Settings.listener.follow('close',qualityDeferSweep);
    if(window.document&&window.document.addEventListener)window.document.addEventListener('visibilitychange',function(){if(!qualityRunning)return;if(window.document.hidden){qualityQueue=[];qualityCancelAll();clearTimeout(qualityTimer);qualityTimer=null;}else qualityDeferSweep();});
    qualityStart();
  }

  // Card type and TV schedule information from the app's own catalog, independent of resolution.
  var CARD_INFO_KEY='crabserver_card_type_info', cardInfoRunning=false, cardInfoCards=[],cardInfoDetail=null,cardInfoObserver,cardInfoMutation,cardInfoSweepTimer,cardInfoTimer,cardInfoJob,cardInfoQueue=[],cardInfoCache=Object.create(null),cardInfoOrder=[];
  function cardInfoEnabled(){return String(Lampa.Storage.get(CARD_INFO_KEY,true))==='true';}
  function cardInfoNum(v,max,zero){if(v===null||v===undefined||v==='')return null;var n=Number(v);return isFinite(n)&&Math.floor(n)===n&&n>=(zero?0:1)&&n<=max?n:null;}
  function cardInfoKind(d){
    if(!d||d.adult||d.blocked||d.lgbt||d.media_type==='person'||typeof d.gender!=='undefined'||d.media_type==='collection'||!d.id)return '';
    if(d.media_type==='tv'||d.original_name||d.first_air_date||Number(d.number_of_seasons)>0)return 'tv';
    if(d.media_type==='movie'||d.original_title||d.release_date||d.release_year&&d.title)return 'movie';return '';
  }
  function cardInfoIdentity(d){var kind=cardInfoKind(d);if(!kind)return null;var id=String(d.id),source=String(d.source||'tmdb').toLowerCase();if(!/^[a-z0-9_-]{1,60}$/i.test(id)||!/^[a-z0-9_-]{1,24}$/.test(source))return null;return {kind:kind,id:id,source:source,key:source+':'+kind+':'+id,raw:d};}
  function cardInfoDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return '';var t=new Date(v+'T00:00:00Z');return isFinite(t.getTime())&&t.toISOString().slice(0,10)===v?v:'';}
  function cardInfoToday(){var d=new Date();function pad(n){return ('0'+n).slice(-2);}return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function cardInfoStatus(v){var s=String(v||'').trim().toLowerCase().replace(/ё/g,'е');if(/^(ended|завершен|завершена|completed)$/.test(s))return 'Завершён';if(/^(canceled|cancelled|закрыт|отменен)$/.test(s))return 'Закрыт';if(/^(returning series|returning|продолжается)$/.test(s))return 'Продолжается';if(/^(in production|в производстве)$/.test(s))return 'В производстве';if(/^(planned|анонсирован|pilot)$/.test(s))return 'Ожидается';return '';}
  function cardInfoSummary(raw){
    raw=raw||{};var seasons=cardInfoNum(raw.number_of_seasons,500,true),total=cardInfoNum(raw.number_of_episodes,100000,true),map=Object.create(null),seasonRows=raw.seasons, status=cardInfoStatus(raw.status);
    if(Array.isArray(seasonRows))seasonRows.slice(0,501).forEach(function(s){if(!s)return;var n=cardInfoNum(s.season_number,500,false),count=cardInfoNum(s.episode_count,10000,true);if(n!==null&&count!==null)map[n]=count;});
    else if(seasonRows&&typeof seasonRows==='object')Object.keys(seasonRows).slice(0,501).forEach(function(k){var n=cardInfoNum(k,500,false),count=cardInfoNum(seasonRows[k],10000,true);if(n!==null&&count!==null)map[n]=count;});
    var last=raw.last_episode_to_air||{},next=raw.next_episode_to_air||{},lastSeason=cardInfoNum(last.season_number,500,false),lastEpisode=cardInfoNum(last.episode_number,10000,false),lastDate=cardInfoDate(last.air_date),nextSeason=cardInfoNum(next.season_number,500,false),today=cardInfoToday();
    if(lastDate&&lastDate>today){lastSeason=null;lastEpisode=null;lastDate='';}
    var current=lastSeason!==null?lastSeason:nextSeason!==null?nextSeason:null;
    // Without an official current/last season, the highest listed season may be a future announcement.
    var currentTotal=current!==null&&Object.prototype.hasOwnProperty.call(map,current)?map[current]:null;
    return {seasons:seasons,total:total,status:status,current:current,currentTotal:currentTotal,lastEpisode:lastEpisode,lastSeason:lastSeason,lastDate:lastDate,nextDate:cardInfoDate(next.air_date),map:map,progress:null};
  }
  function cardInfoAired(summary,episodes,today){
    if(!summary||summary.current===null||!Array.isArray(episodes)||!episodes.length)return null;
    today=cardInfoDate(today)||cardInfoToday();var seen=Object.create(null),count=0,known=0,unknown=0;
    episodes.slice(0,10000).forEach(function(e){if(!e||cardInfoNum(e.season_number,500,false)!==summary.current)return;var number=cardInfoNum(e.episode_number,10000,false);if(number===null||seen[number])return;seen[number]=true;known++;var day=cardInfoDate(e.air_date);
      if(day&&day<today){count++;return;}if(day&&day>today)return;
      if(summary.lastSeason===summary.current&&summary.lastEpisode!==null&&number===summary.lastEpisode&&summary.lastDate&&summary.lastDate<=today){count++;return;}
      // A schedule entry for today or without a date does not prove publication.
      unknown++;
    });
    if(!known)return null;
    var total=summary.currentTotal!==null?summary.currentTotal:known;
    if(known>total||count>total)return null;
    var exact=summary.currentTotal!==null&&known===total&&unknown===0;
    return {aired:count,total:summary.currentTotal!==null?total:null,exact:exact};
  }
  function cardInfoMerge(raw,detail){var out={};['number_of_seasons','number_of_episodes','seasons','status','last_episode_to_air','next_episode_to_air'].forEach(function(k){if(raw&&raw[k]!==undefined&&raw[k]!==null)out[k]=raw[k];if(detail&&detail[k]!==undefined&&detail[k]!==null)out[k]=detail[k];});return out;}
  function cardInfoCacheRead(m){var c=cardInfoCache[m.key];return c&&c.until>Date.now()?c:null;}
  function cardInfoCacheWrite(m,info,phase,failed){if(!Object.prototype.hasOwnProperty.call(cardInfoCache,m.key))cardInfoOrder.push(m.key);cardInfoCache[m.key]={info:info,phase:phase,until:Date.now()+(failed?180000:info.status==='Завершён'||info.status==='Закрыт'?21600000:1800000)};while(cardInfoOrder.length>200)delete cardInfoCache[cardInfoOrder.shift()];cardInfoCards.forEach(function(c){if(c.movie.key===m.key)cardInfoRender(c.node,c.movie,false);});if(cardInfoDetail&&cardInfoDetail.movie.key===m.key)cardInfoRender(cardInfoDetail.node,cardInfoDetail.movie,true);}
  function cardInfoLines(s){var lines=[],parts=[];if(s.seasons!==null)parts.push(s.seasons+' сез.');if(s.total!==null)parts.push(s.total+' сер.');if(parts.length)lines.push(parts.join(' · '));
    if(s.current!==null){var line='Сезон '+s.current,p=s.progress;
      if(p&&p.total!==null&&(p.exact||p.aired>0))line+=' · '+(p.exact?'':'≥')+p.aired+'/'+p.total+' вышло';
      else if(s.lastSeason===s.current&&s.lastEpisode!==null)line+=' · посл. '+s.lastEpisode+(s.currentTotal!==null&&s.lastEpisode<=s.currentTotal?'/'+s.currentTotal:'')+' сер.';
      else if(s.currentTotal!==null)line+=' · '+s.currentTotal+' сер.';
      lines.push(line);
    }return lines;
  }
  var cardInfoOwnerToken={},cardInfoStyleToken="i"+Math.random().toString(36).slice(2), CARD_TYPE_SELECTOR='.card__type,.card__media-type,[data-card-media-type]';
  function cardInfoOwned(n){return !!n&&n.__csR36InfoOwner===cardInfoOwnerToken;}
  function cardInfoMark(n){n.__csR36InfoOwner=cardInfoOwnerToken;n.__csR36InfoText="";n.setAttribute('data-cs-info-owned','r36');n.setAttribute('data-cs-info-scope',cardInfoStyleToken);return n;}
  function cardInfoOwnedTree(node){for(var n=node;n;n=n.parentNode)if(cardInfoOwned(n)||(typeof qualityOwnedNode==='function'&&qualityOwnedNode(n)))return true;return false;}
  function cardInfoTypePresent(poster){
    var nodes=poster.querySelectorAll(CARD_TYPE_SELECTOR);
    for(var i=0;i<nodes.length;i++){var n=nodes[i];if(cardInfoOwnedTree(n))continue;if(n.matches&&n.matches('button,a,input,select,.selector')||n.querySelector&&n.querySelector('button,a,input,select,.selector'))continue;if(/^(?:TV|MOV|MOVIE|ФИЛЬМ|СЕРИАЛ)$/i.test(String(n.textContent||'').trim()))return true;}
    return false;
  }
  function cardInfoPristine(n){if(!cardInfoOwned(n))return false;var children=n.children||[],nodes=n.childNodes;if(!children.length)return !(nodes&&nodes.length>1)&&String(n.textContent||'')===String(n.__csR36InfoText||'');if(nodes)for(var j=0;j<nodes.length;j++)if(nodes[j].nodeType!==1)return false;for(var i=0;i<children.length;i++)if(!cardInfoPristine(children[i]))return false;return true;}
  function cardInfoWriteText(n,text){if(!cardInfoPristine(n))return;if(n.textContent!==text)n.textContent=text;n.__csR36InfoText=text;}
  function cardInfoDropFooter(poster){
    if(!poster)return;
    if(cardInfoPristine(poster.__csR36SeriesPanel)){poster.__csR36SeriesPanel.remove();delete poster.__csR36SeriesPanel;}
    if(cardInfoPristine(poster.__csR36SeriesStatus)){poster.__csR36SeriesStatus.remove();delete poster.__csR36SeriesStatus;}
  }
  function cardInfoDropType(poster){var type=poster&&poster.__csR36TypeBadge;if(cardInfoOwned(type)&&type.parentNode===poster){if(!cardInfoPristine(type))return;type.remove();}if(poster)delete poster.__csR36TypeBadge;}
  function cardInfoRestore(poster){if(!poster)return;cardInfoDropFooter(poster);cardInfoDropType(poster);}
  function cardInfoRender(root,m,detail){
    var poster=qualityPoster(root,detail);if(!poster)return;if(!cardInfoRunning||!m){cardInfoRestore(poster);return;}
    var doc=window.document,type=poster.__csR36TypeBadge;
    if(cardInfoTypePresent(poster))cardInfoDropType(poster);else{
      if(!cardInfoOwned(type)||type.parentNode!==poster){type=cardInfoMark(doc.createElement('div'));type.className='cs-card-type';poster.appendChild(type);poster.__csR36TypeBadge=type;}
      if(cardInfoPristine(type)){var typeText=m.kind==='tv'?'Сериал':'Фильм';cardInfoWriteText(type,typeText);if(type.getAttribute('data-cs-kind')!==m.kind)type.setAttribute('data-cs-kind',m.kind);}
    }
    if(m.kind!=='tv'){cardInfoDropFooter(poster);return;}
    var entry=cardInfoCacheRead(m),summary=entry?entry.info:cardInfoSummary(m.raw),lines=cardInfoLines(summary),status=summary.status;
    if(!lines.length&&!status){cardInfoDropFooter(poster);return;}
    // List: footer after the existing title and year; details: in the text column, never over the artwork.
    var host=detail&&root.querySelector('.full-start-new__right,.full-start__right,.files__info')||(!detail?root:poster.parentNode),age=!detail&&root.querySelector('.card__age');
    if(!host||host===poster||poster.contains(host))return;
    var panel=cardInfoOwned(poster.__csR36SeriesPanel)?poster.__csR36SeriesPanel:null,tag=cardInfoOwned(poster.__csR36SeriesStatus)?poster.__csR36SeriesStatus:null;
    if(panel&&panel.parentNode!==host){if(!cardInfoPristine(panel))return;panel.remove();panel=null;delete poster.__csR36SeriesPanel;}
    if(tag&&(!age||tag.parentNode!==age||!status)){if(!cardInfoPristine(tag))return;tag.remove();tag=null;delete poster.__csR36SeriesStatus;}
    if(age&&status){if(!tag){tag=cardInfoMark(doc.createElement('span'));tag.className='cs-series-state-inline';age.appendChild(tag);poster.__csR36SeriesStatus=tag;}cardInfoWriteText(tag,status);var tagTone=status==='Завершён'?'done':status==='Закрыт'?'closed':'ongoing';if(tag.getAttribute('data-cs-series-state')!==tagTone)tag.setAttribute('data-cs-series-state',tagTone);}
    if(!lines.length&&(!status||age)){if(panel){if(!cardInfoPristine(panel))return;panel.remove();delete poster.__csR36SeriesPanel;}return;}
    if(!panel){panel=cardInfoMark(doc.createElement('div'));panel.className='cs-series-panel';if(detail)panel.classList.add('cs-series-panel--detail');var details=detail&&host.querySelector('.full-start-new__details');if(details&&details.parentNode===host)host.insertBefore(panel,details.nextSibling);else host.appendChild(panel);poster.__csR36SeriesPanel=panel;}
    var signature=lines.join('|')+'|'+status+'|'+Boolean(age);
    if(panel.getAttribute('data-cs-signature')!==signature&&cardInfoPristine(panel)){panel.setAttribute('data-cs-signature',signature);panel.textContent='';if(status&&!age){var state=cardInfoMark(doc.createElement('div'));state.className='cs-series-state';cardInfoWriteText(state,status);state.setAttribute('data-cs-series-state',status==='Завершён'?'done':status==='Закрыт'?'closed':'ongoing');panel.appendChild(state);}lines.forEach(function(line){var el=cardInfoMark(doc.createElement('div'));el.className='cs-series-line';cardInfoWriteText(el,line);panel.appendChild(el);});panel.setAttribute('title',lines.join(' · ')+(status?' · '+status:'')+' · данные каталога');panel.setAttribute('aria-label',panel.getAttribute('title'));}
  }
  function cardInfoVisible(c){if(!c||!qualityConnected(c.node))return false;if(c.detail)return true;if(cardInfoObserver)return !!c.visible;var r=c.node.getBoundingClientRect&&c.node.getBoundingClientRect();return !!(r&&r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<window.innerHeight&&r.left<window.innerWidth);}
  function cardInfoRelevant(m){return cardInfoCards.some(function(c){return c.movie.key===m.key&&cardInfoVisible(c);})||!!(cardInfoDetail&&cardInfoDetail.movie.key===m.key&&cardInfoVisible(cardInfoDetail));}
  function cardInfoMayFetch(m){return m&&m.kind==='tv'&&/^(tmdb|cub)$/.test(m.source)&&/^\d{1,10}$/.test(m.id)&&Lampa.TMDB&&typeof Lampa.TMDB.api==='function'&&typeof Lampa.TMDB.key==='function'&&typeof fetch==='function'&&typeof AbortController==='function';}
  function cardInfoAllowed(){if(!cardInfoRunning||!cardInfoEnabled()||!window.document||window.document.hidden)return false;try{if(Lampa.Player&&Lampa.Player.opened&&Lampa.Player.opened())return false;if(Lampa.Modal&&Lampa.Modal.opened&&Lampa.Modal.opened())return false;var c=Lampa.Controller&&Lampa.Controller.enabled&&Lampa.Controller.enabled();if(c&&/^(?:settings|select|input|keyboard|modal)/.test(c.name||''))return false;}catch(ignore){}return true;}
  function cardInfoTryTimetable(m,info){if(info.current===null||!Lampa.TimeTable||typeof Lampa.TimeTable.get!=='function')return null;try{var episodes=Lampa.TimeTable.get(m.raw);if(Array.isArray(episodes)){var p=cardInfoAired(info,episodes);if(p&&p.exact)return p;}}catch(ignore){}return null;}
  function cardInfoPhase(m){
    var cached=cardInfoCacheRead(m);if(cached)return cached.phase==='season'?'season':cached.phase==='detail'?'detail':null;
    var info=cardInfoSummary(m.raw),complete=info.seasons!==null&&info.total!==null&&!!info.status&&info.current!==null&&info.currentTotal!==null;
    var cachedProgress=cardInfoTryTimetable(m,info);if(cachedProgress){info.progress=cachedProgress;cardInfoCacheWrite(m,info,complete?'done':'detail',false);return complete?null:'detail';}
    if(complete){cardInfoCacheWrite(m,info,'season',false);return 'season';}
    return 'detail';
  }
  function cardInfoEnqueue(c){if(!cardInfoRunning||!cardInfoVisible(c)||!cardInfoMayFetch(c.movie)||cardInfoJob&&cardInfoJob.movie.key===c.movie.key||cardInfoQueue.some(function(m){return m.key===c.movie.key;}))return;var phase=cardInfoPhase(c.movie);if(!phase)return;if(cardInfoQueue.length>=12){if(!c.detail)return;cardInfoQueue.pop();}if(c.detail)cardInfoQueue.unshift(c.movie);else cardInfoQueue.push(c.movie);cardInfoSchedule();}
  function cardInfoSchedule(){if(cardInfoTimer||cardInfoJob||!cardInfoRunning||!cardInfoQueue.length)return;qualityRequests=qualityRequests.filter(function(t){return Date.now()-t<60000;});var wait=Math.max(0,qualityLast+QUALITY_INTERVAL-Date.now());if(qualityRequests.length>=QUALITY_LIMIT)wait=Math.max(wait,qualityRequests[0]+60000-Date.now()+10);cardInfoTimer=setTimeout(function(){cardInfoTimer=null;cardInfoPump();},Math.max(100,wait));}
  function cardInfoPump(){
    if(!cardInfoAllowed()||cardInfoJob||qualityBusy())return;
    while(cardInfoQueue.length&&(!cardInfoRelevant(cardInfoQueue[0])||!cardInfoMayFetch(cardInfoQueue[0])||!cardInfoPhase(cardInfoQueue[0])))cardInfoQueue.shift();if(!cardInfoQueue.length)return;
    qualityRequests=qualityRequests.filter(function(t){return Date.now()-t<60000;});if(qualityRequests.length>=QUALITY_LIMIT||Date.now()-qualityLast<QUALITY_INTERVAL){cardInfoSchedule();return;}
    var m=cardInfoQueue.shift(),phase=cardInfoPhase(m),entry=cardInfoCacheRead(m),info=entry?entry.info:cardInfoSummary(m.raw),controller=new AbortController(),job={movie:m,controller:controller};if(!phase)return;
    // No new catalog credentials or endpoints: use the same metadata route configured in Lampa.
    var path='tv/'+m.id+(phase==='season'&&info.current!==null?'/season/'+info.current:'');var endpoint;
    try{endpoint=String(Lampa.TMDB.api(path+'?api_key='+encodeURIComponent(Lampa.TMDB.key())));var url=new URL(endpoint);if(!/^https?:$/.test(url.protocol)||url.username||url.password||url.hash)throw new Error('bad catalog route');if(url.hostname==='api.themoviedb.org'&&url.protocol==='http:'){url.protocol='https:';endpoint=url.href;}}catch(ignore){cardInfoCacheWrite(m,info,'done',true);cardInfoSchedule();return;}
    cardInfoJob=job;qualityLast=Date.now();qualityRequests.push(qualityLast);var done=false,timer=setTimeout(function(){controller.abort();finish(null,true);},4000);
    function finish(data,timedOut){if(done)return;done=true;clearTimeout(timer);if(cardInfoJob===job)cardInfoJob=null;
      if(cardInfoRunning&&cardInfoEnabled()&&(!controller.signal.aborted||timedOut)&&cardInfoRelevant(m)){
        if(phase==='detail'&&data&&String(data.id)===m.id&&!data.adult&&!data.blocked){info=cardInfoSummary(cardInfoMerge(m.raw,data));var p=cardInfoTryTimetable(m,info);if(p)info.progress=p;cardInfoCacheWrite(m,info,info.current!==null&&!p?'season':'done',false);}
        else if(phase==='season'&&data&&cardInfoNum(data.season_number,500,false)===info.current&&Array.isArray(data.episodes)){if(info.currentTotal===null){var unique=Object.create(null);data.episodes.slice(0,10000).forEach(function(e){if(e&&cardInfoNum(e.season_number,500,false)===info.current){var n=cardInfoNum(e.episode_number,10000,false);if(n!==null)unique[n]=true;}});var count=Object.keys(unique).length;if(count>0)info.currentTotal=count;}var progress=cardInfoAired(info,data.episodes);if(progress)info.progress=progress;cardInfoCacheWrite(m,info,'done',!progress);}
        else cardInfoCacheWrite(m,info,'done',true);
      }
      qualitySchedule();cardInfoSchedule();cardInfoDefer();
    }
    try{fetch(endpoint,{method:'GET',credentials:'omit',redirect:'error',cache:'default',signal:controller.signal}).then(qualityReadResponse).then(function(data){finish(data,false);},function(){finish(null,false);});}catch(ignore){finish(null,false);}
  }
  function cardInfoInspect(node){if(!node||!node.classList)return;var c=node.__csCardInfo,skip=node.classList.contains('card--collection')||node.classList.contains('card--category')||node.classList.contains('card-episode'),m=skip?null:cardInfoIdentity(node.card_data);if(!m||!qualityPoster(node,false)){if(c){if(cardInfoObserver)cardInfoObserver.unobserve(node);cardInfoCards=cardInfoCards.filter(function(x){return x!==c;});delete node.__csCardInfo;cardInfoRestore(qualityPoster(node,false));}return;}
    if(c&&c.movie.key!==m.key){if(cardInfoObserver)cardInfoObserver.unobserve(node);cardInfoCards=cardInfoCards.filter(function(x){return x!==c;});c=null;cardInfoRestore(qualityPoster(node,false));}
    if(!c){c={node:node,movie:m,visible:false};node.__csCardInfo=c;cardInfoCards.push(c);if(cardInfoObserver)cardInfoObserver.observe(node);}else c.movie=m;
    cardInfoRender(node,m,false);if(cardInfoVisible(c))cardInfoEnqueue(c);
  }
  function cardInfoSweep(){if(!cardInfoRunning)return;cardInfoCards=cardInfoCards.filter(function(c){if(qualityConnected(c.node))return true;if(cardInfoObserver)cardInfoObserver.unobserve(c.node);cardInfoRestore(qualityPoster(c.node,false));delete c.node.__csCardInfo;return false;});var nodes=window.document.querySelectorAll('.card');for(var i=0;i<nodes.length;i++)cardInfoInspect(nodes[i]);if(cardInfoDetail&&cardInfoVisible(cardInfoDetail)){cardInfoRender(cardInfoDetail.node,cardInfoDetail.movie,true);cardInfoEnqueue(cardInfoDetail);}if(cardInfoJob&&!cardInfoRelevant(cardInfoJob.movie))cardInfoJob.controller.abort();cardInfoSchedule();}
  function cardInfoDefer(){if(!cardInfoRunning||cardInfoSweepTimer)return;cardInfoSweepTimer=setTimeout(function(){cardInfoSweepTimer=null;cardInfoSweep();},180);}
  function cardInfoFull(e){if(!cardInfoRunning||!e||e.type!=='complite'||!e.data||!e.data.movie)return;var m=cardInfoIdentity(e.data.movie),root=element(e.body);if(cardInfoDetail&&cardInfoDetail.node!==root)cardInfoRestore(qualityPoster(cardInfoDetail.node,true));cardInfoDetail=m&&root?{movie:m,node:root,detail:true}:null;if(cardInfoDetail&&m.kind==='tv'){var info=cardInfoSummary(m.raw),old=cardInfoCacheRead(m);if(info.seasons!==null&&info.total!==null&&info.status){var progress=cardInfoTryTimetable(m,info);if(progress)info.progress=progress;else if(old&&old.info.current===info.current&&old.info.progress)info.progress=old.info.progress;cardInfoCacheWrite(m,info,info.current!==null&&!info.progress?'season':'done',false);}}cardInfoDefer();}
  function cardInfoStop(){cardInfoRunning=false;clearTimeout(cardInfoTimer);cardInfoTimer=null;clearTimeout(cardInfoSweepTimer);cardInfoSweepTimer=null;cardInfoQueue=[];if(cardInfoJob){cardInfoJob.controller.abort();cardInfoJob=null;}if(cardInfoObserver){cardInfoObserver.disconnect();cardInfoObserver=null;}if(cardInfoMutation){cardInfoMutation.disconnect();cardInfoMutation=null;}cardInfoCards.forEach(function(c){cardInfoRestore(qualityPoster(c.node,false));delete c.node.__csCardInfo;});cardInfoCards=[];if(cardInfoDetail){cardInfoRestore(qualityPoster(cardInfoDetail.node,true));cardInfoDetail=null;}qualitySchedule();}
  function cardInfoStart(){if(!cardInfoEnabled()){cardInfoStop();return;}if(cardInfoRunning){cardInfoDefer();return;}var doc=window.document;if(!doc||!doc.body||!doc.querySelectorAll)return;cardInfoRunning=true;
    if(!doc.getElementById('cs-card-info-r36-owned-style')){var style=doc.createElement('style');style.id='cs-card-info-r36-owned-style';style.textContent='.cs-card-type[data-cs-info-owned="r36"],.cs-quality-badge[data-cs-quality-owner="r36"]{box-sizing:border-box;position:absolute;top:.42em;z-index:3;pointer-events:none;white-space:nowrap;line-height:1.15;font-size:.86em;font-weight:700;letter-spacing:.015em;text-shadow:0 1px 2px #0008;border:1px solid rgba(255,255,255,.30);border-radius:.5em;padding:.35em .52em;background:rgba(13,20,33,.88);color:#eaf2ff;box-shadow:0 2px 6px #0008}.cs-card-type[data-cs-info-owned="r36"]{left:.42em}.cs-card-type[data-cs-info-owned="r36"][data-cs-kind="tv"]{border-color:#9bbaff88;color:#dce7ff}.cs-series-panel[data-cs-info-owned="r36"]{pointer-events:none;position:static;box-sizing:border-box;display:block;margin-top:.38em;padding:0;border:0;background:none;color:#b9c9e7;line-height:1.24;font-size:.82em;max-width:100%;white-space:normal}.cs-series-line[data-cs-info-owned="r36"]{white-space:normal;overflow-wrap:anywhere;font-weight:600}.cs-series-line[data-cs-info-owned="r36"]+.cs-series-line[data-cs-info-owned="r36"]{margin-top:.18em;color:#e0eaff;font-weight:500}.cs-series-state[data-cs-info-owned="r36"],.cs-series-state-inline[data-cs-info-owned="r36"]{font-weight:700;color:#c6d9fc;line-height:1.18}.cs-series-state[data-cs-info-owned="r36"]{margin-bottom:.20em}.cs-series-state-inline[data-cs-info-owned="r36"]{margin-left:.5em;white-space:nowrap;font-size:.9em}.cs-series-state-inline[data-cs-info-owned="r36"]:before{content:"·";margin-right:.45em;color:#a8b8ce}.cs-series-state[data-cs-info-owned="r36"][data-cs-series-state="done"],.cs-series-state-inline[data-cs-info-owned="r36"][data-cs-series-state="done"]{color:#8cf0b7}.cs-series-state[data-cs-info-owned="r36"][data-cs-series-state="closed"],.cs-series-state-inline[data-cs-info-owned="r36"][data-cs-series-state="closed"]{color:#ffb18e}.card--small .cs-series-panel[data-cs-info-owned="r36"]{font-size:.72em}.card--small .cs-card-type[data-cs-info-owned="r36"],.card--small .cs-quality-badge[data-cs-quality-owner="r36"]{font-size:.65em}.cs-series-panel--detail[data-cs-info-owned="r36"]{font-size:.98em;margin:.55em 0;line-height:1.4}@media(max-width:600px){.cs-card-type[data-cs-info-owned="r36"],.cs-quality-badge[data-cs-quality-owner="r36"]{font-size:10px;font-size:max(10px,.77em);padding:.30em .38em}.cs-series-panel[data-cs-info-owned="r36"]{font-size:9px;font-size:max(9px,.74em)}.cs-series-state-inline[data-cs-info-owned="r36"]{font-size:9px}.cs-series-panel--detail[data-cs-info-owned="r36"]{font-size:12px}}';style.textContent=style.textContent.split('[data-cs-info-owned="r36"]').join('[data-cs-info-scope="'+cardInfoStyleToken+'"]');style.textContent=style.textContent.split('[data-cs-quality-owner="r36"]').join('[data-cs-quality-scope="'+(typeof qualityStyleToken==='string'?qualityStyleToken:'none')+'"]');(doc.head||doc.body).appendChild(style);}
    if(typeof window.IntersectionObserver==='function')cardInfoObserver=new window.IntersectionObserver(function(entries){entries.forEach(function(e){var c=e.target.__csCardInfo;if(!c)return;c.visible=e.isIntersecting&&e.intersectionRatio>=.2;if(c.visible){cardInfoRender(c.node,c.movie,false);cardInfoEnqueue(c);}});},{threshold:[.2]});
    if(typeof window.MutationObserver==='function'){cardInfoMutation=new window.MutationObserver(function(records){var relevant=false;records.forEach(function(r){var t=r.target;if(cardInfoOwnedTree(t))return;var marker=t&&t.closest&&t.closest(CARD_TYPE_SELECTOR);function changed(n){if(cardInfoOwnedTree(n))return;if(marker){relevant=true;return;}if(n.nodeType===1&&(n.matches&&n.matches('.card,'+CARD_TYPE_SELECTOR)||n.querySelector&&n.querySelector('.card,'+CARD_TYPE_SELECTOR)))relevant=true;}for(var i=0;i<r.addedNodes.length;i++)changed(r.addedNodes[i]);for(var j=0;j<r.removedNodes.length;j++)changed(r.removedNodes[j]);});if(relevant)cardInfoDefer();});cardInfoMutation.observe(doc.body,{childList:true,subtree:true});}
    cardInfoDefer();
  }
  function cardInfoChanged(){if(cardInfoEnabled())cardInfoStart();else cardInfoStop();}
  function cardInfoSettings(){Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:CARD_INFO_KEY,type:'trigger',default:true},field:{name:'Тип карточки и сведения о сериале',description:'Фильм / Сериал, число сезонов и серий, выход серий и статус по данным каталога Lampa (TMDB).'},onChange:cardInfoChanged});if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){if(e&&e.name===CARD_INFO_KEY)cardInfoChanged();});if(Lampa.Listener&&Lampa.Listener.follow){Lampa.Listener.follow('full',cardInfoFull);Lampa.Listener.follow('activity',cardInfoDefer);}if(Lampa.Settings&&Lampa.Settings.listener)Lampa.Settings.listener.follow('close',cardInfoDefer);if(window.document&&window.document.addEventListener)window.document.addEventListener('visibilitychange',function(){if(!cardInfoRunning)return;if(window.document.hidden){if(cardInfoJob)cardInfoJob.controller.abort();cardInfoQueue=[];clearTimeout(cardInfoTimer);cardInfoTimer=null;}else cardInfoDefer();});cardInfoStart();}

  var __assign = (this && this.__assign) || function () {
      __assign = Object.assign || function(t) {
          for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
            t[p] = s[p];
          }
          return t;
      };
      return __assign.apply(this, arguments);
  };
  var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
      function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
      return new (P || (P = Promise))(function (resolve, reject) {
          function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
          function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
          function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
          step((generator = generator.apply(thisArg, _arguments || [])).next());
      });
  };
  var __generator = (this && this.__generator) || function (thisArg, body) {
      var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
      return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
      function verb(n) { return function (v) { return step([n, v]); }; }
      function step(op) {
          if (f) throw new TypeError("Generator is already executing.");
          while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
            case 0: case 1: t = op; break;
            case 4: _.label++; return { value: op[1], done: false };
            case 5: _.label++; y = op[1]; op = [0]; continue;
            case 7: op = _.ops.pop(); _.trys.pop(); continue;
            default:
            if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
            if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
            if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
            if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
            if (t[2]) _.ops.pop();
            _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
          } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
          if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
      }
  };
  var __read = (this && this.__read) || function (o, n) {
      var m = typeof Symbol === "function" && o[Symbol.iterator];
      if (!m) return o;
      var i = m.call(o), r, ar = [], e;
      try {
          while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
      }
      catch (error) { e = { error: error }; }
      finally {
          try {
            if (r && !r.done && (m = i["return"])) m.call(i);
          }
          finally { if (e) throw e.error; }
      }
      return ar;
  };
  var __values = (this && this.__values) || function(o) {
      var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
      if (m) return m.call(o);
      if (o && typeof o.length === "number") return {
          next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
          }
      };
      throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
  };
function createFailoverGate() {
var WAIT = 20000, MAX_GAP = 7000, STALL = 5000, MIN_FAILURES = 3, CACHE_AGE = 3000, MAX_PLAN_AGE = 12000;
var s = null, next = 0;
var finite = function (v) { return typeof v === "number" && Number.isFinite(v); };
function canonical(value) {
var m = /^http:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/.exec(value || "");
if (!m)
return "";
var _a = __read(m.slice(1).map(Number), 5), a = _a[0], b = _a[1], c = _a[2], d = _a[3], p = _a[4];
if (value !== "http://".concat(a, ".").concat(b, ".").concat(c, ".").concat(d, ":").concat(p) || [a, b, c, d].some(function (x) { return x > 255; }) || p < 1 || p > 65535 || p === 8091)
return "";
return a === 127 && b === 0 && c === 0 && d === 1 || d >= 1 && d <= 254 && (a === 10 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168) ? value : "";
}
function validSession(a) {
return !!a && a.authorizedLocalFile === true && a.internal === true && a.direct === true && a.visible === true && a.playing === true && !a.switching && !!canonical(a.primary) && !!canonical(a.reserve) && a.primary !== a.reserve && a.reserveApproved === true && /^[a-f0-9]{40}$/.test(a.hash || "") && Number.isSafeInteger(a.fileId) && a.fileId > 0 && Number.isSafeInteger(a.length) && a.length > 0 && finite(a.duration) && a.duration > 0;
}
function same(a) {
if (!s || !validSession(a))
return false;
return a.token === s.token && a.primary === s.primary && a.reserve === s.reserve && a.hash === s.hash && a.fileId === s.fileId && a.length === s.length;
}
function timeOkay(a, now) {
return finite(now) && now >= 0 && finite(a.position) && a.position >= 0 && a.position < a.duration;
}
function reset() {
s.firstFailure = null;
s.lastFailure = null;
s.count = 0;
s.plan = null;
}
function begin(a, now, health) {
cancel();
if (!validSession(a) || !timeOkay(a, now) || health !== "healthy")
return false;
s = {
token: a.token,
primary: a.primary,
reserve: a.reserve,
hash: a.hash,
fileId: a.fileId,
length: a.length,
lastNow: now,
lastPosition: a.position,
lastProgress: now,
handled: false,
plan: null,
firstFailure: null,
lastFailure: null,
count: 0
};
return true;
}
function cancel() {
s = null;
next++;
}
// `health` values from an independently verified exact endpoint:
// down = explicit 502/503/504 or native no-response confirmation; *never* raw CORS/fetch errors.
function sample(a, now, health) {
if (!same(a) || !timeOkay(a, now) || now < s.lastNow) {
cancel();
return null;
}
if (s.handled)
return null;
if (Math.abs(a.position - s.lastPosition) > 0.25) {
s.lastProgress = now;
s.lastPosition = a.position;
s.plan = null;
}
s.lastNow = now;
if (health !== "down") {
reset();
return null;
}
if (s.lastFailure === null || now - s.lastFailure > MAX_GAP) {
reset();
s.firstFailure = now;
}
if (s.lastFailure !== now)
s.count++;
s.lastFailure = now;
if (now - s.firstFailure < WAIT || s.count < MIN_FAILURES || !a.fatal && now - s.lastProgress < STALL)
return null;
if (s.plan)
return s.plan;
s.plan = Object.freeze({
attempt: ++next,
primary: s.primary,
reserve: s.reserve,
hash: s.hash,
fileId: s.fileId,
length: s.length,
position: a.position,
createdAt: now
});
return s.plan;
}
function fullCoverage(ranges, length, truncated) {
var e_1, _a;
if (truncated !== false || !Array.isArray(ranges) || ranges.length === 0 || ranges.length > 256)
return false;
var end = 0;
try {
for (var ranges_1 = __values(ranges), ranges_1_1 = ranges_1.next(); !ranges_1_1.done; ranges_1_1 = ranges_1.next()) {
var interval = ranges_1_1.value;
if (!Array.isArray(interval) || interval.length !== 2 || !interval.every(Number.isSafeInteger) || interval[0] !== end || interval[1] <= end || interval[1] > length)
return false;
end = interval[1];
}
}
catch (e_1_1) { e_1 = { error: e_1_1 }; }
finally {
try {
if (ranges_1_1 && !ranges_1_1.done && (_a = ranges_1.return)) _a.call(ranges_1);
}
finally { if (e_1) throw e_1.error; }
}
return end === length;
}
function finish(a, now, plan, primaryHealth, reserveResult, actions) {
if (!same(a) || !timeOkay(a, now) || now < s.lastNow) {
cancel();
return false;
}
if (primaryHealth !== "down") {
reset();
return false;
}
if (!s.plan || s.plan !== plan || s.handled || now - plan.createdAt > MAX_PLAN_AGE || Math.abs(a.position - plan.position) > 0.25 || !a.fatal && now - s.lastProgress < STALL) {
s.plan = null;
return false;
}
var response = reserveResult && reserveResult.body;
var valid = reserveResult && finite(reserveResult.observedAt) && reserveResult.observedAt >= plan.createdAt && now - reserveResult.observedAt >= 0 && now - reserveResult.observedAt <= CACHE_AGE && reserveResult.url === s.reserve && reserveResult.responseUrl === s.reserve + "/cache" && reserveResult.leaseVerified === true && reserveResult.kind === "CrabServer" && reserveResult.status === 200 && reserveResult.redirected === false && response && response.Hash === s.hash && response.FileId === s.fileId && response.FileLength === s.length && fullCoverage(response.Ranges, s.length, response.Truncated);
s.handled = true;
try {
actions.savePosition({
token: s.token,
hash: s.hash,
fileId: s.fileId,
position: plan.position
});
}
catch (e) {
actions.notice("Не удалось сохранить позицию. Переключение отменено.");
return false;
}
if (!valid) {
actions.notice("Резервный сервер не подтвердил полностью доступный тот же файл. Позиция сохранена.");
return false;
}
// No implicit add, no process/server switch. Adapter may resume exact already-cached authorized test file.
try {
if (actions.resumeCached({
token: s.token,
reserve: s.reserve,
hash: s.hash,
fileId: s.fileId,
length: s.length,
position: plan.position
}) === true)
return true;
}
catch (e) { }
actions.notice("Не удалось продолжить воспроизведение. Позиция сохранена.");
return false;
}
return {
begin: begin,
cancel: cancel,
sample: sample,
finish: finish,
fullCoverage: fullCoverage,
canonical: canonical
};
}
// Review-only adapter: deliberately not loaded or enabled by the R26 plugin.
// The caller must pass an explicit test-file authorization and selected-server lease.
function buildFailoverAdapter(createFailoverGate) {
var validHash = function (h) { return typeof h === 'string' && /^[a-f0-9]{40}$/.test(h); };
var number = function (v) { return typeof v === 'number' && Number.isFinite(v); };
var canonical = createFailoverGate().canonical;
var HEALTH_URL = 'http://127.0.0.1:8091/health';
function parseNativeLease(response, expectedUrl, expectedRevision) {
if (!response || response.currentUrl !== HEALTH_URL || typeof response.body !== 'string' || response.body.length > 2048)
return null;
try {
var o = JSON.parse(response.body), h = o.health;
if (o.protocol !== 1 || !h || h.url !== expectedUrl || canonical(h.url) !== expectedUrl || !Number.isSafeInteger(h.revision) || h.revision !== expectedRevision || !number(h.ageMs) || h.ageMs < 0 || h.ageMs > 5000 || !['up', 'down', 'unknown'].includes(h.state))
return null;
return h.state;
}
catch (_unused) {
return null;
}
}
function parseNativeHealth(response, expectedUrl, expectedRevision) {
return parseNativeLease(response, expectedUrl, expectedRevision) || 'unknown';
}
function healthSignal(web, native, expectedUrl) {
// A verified, direct response always overrides stale speculation.
if (web && web.kind === 'response') {
if (web.url !== expectedUrl + '/echo' || web.redirected !== false)
return 'unknown';
if (web.status === 200 && typeof web.body === 'string' && /^(?:1\.2\s+)?CrabServer[\s.:_-]+v?\d+(?:\.\d+)*(?:[-+][\w.-]+)?$/i.test(web.body.trim()))
return 'healthy';
if ([502, 503, 504].includes(web.status) && native !== 'up')
return 'down';
return 'unknown';
}
// CORS errors and network errors in fetch alone are ambiguous.
if (web && web.kind === 'no-response' && native === 'down')
return 'down';
return 'unknown';
}
function parseReserveCache(response, expectedUrl, leaseVerified) {
if (!response || response.url !== expectedUrl + '/cache' || response.redirected !== false || response.status !== 200 || typeof response.body !== 'string' || response.body.length > 65536 || leaseVerified !== true)
return null;
try {
return {
url: expectedUrl,
responseUrl: response.url,
kind: 'CrabServer',
redirected: false,
status: 200,
leaseVerified: true,
body: JSON.parse(response.body)
};
}
catch (_unused2) {
return null;
}
}
function directStream(value, server, hash, id, allowPreload) {
if (typeof value !== 'string' || !canonical(server) || !validHash(hash) || !Number.isSafeInteger(id) || id < 1)
return false;
try {
var u = new URL(value);
if (u.origin !== server || u.username || u.password || u.hash || !/^\/stream(?:\/[^/]+)?$/.test(u.pathname))
return false;
var params = Array.from(u.searchParams.keys());
return params.length === 3 && u.searchParams.getAll('link').length === 1 && u.searchParams.get('link') === hash && u.searchParams.getAll('index').length === 1 && u.searchParams.get('index') === String(id) && (u.searchParams.has('play') && u.searchParams.get('play') === '' || allowPreload && u.searchParams.has('preload') && u.searchParams.get('preload') === '');
}
catch (_unused3) {
return false;
}
}
function begin(Lampa, auth, document) {
try {
if (!auth || auth.authorizedLocalFile !== true || auth.reserveApproved !== true || !validHash(auth.hash) || !canonical(auth.primary) || !canonical(auth.reserve) || auth.primary === auth.reserve || !Number.isSafeInteger(auth.revision) || auth.revision < 1 || !Number.isSafeInteger(auth.fileId) || auth.fileId < 1 || !Number.isSafeInteger(auth.length) || auth.length < 1 || !Lampa.Player.opened() || document.hidden || String(Lampa.Storage.field('internal_torrclient')) !== 'true')
return null;
var work = Lampa.Player.playdata(), video = Lampa.PlayerVideo.video();
if (!work || !video || video.tagName !== 'VIDEO' || video.paused || video.ended || video.seeking || document.pictureInPictureElement || !number(video.duration) || video.duration <= 0 || work.torrent_hash !== auth.hash || work.id !== auth.fileId || work.length !== auth.length || !directStream(work.url, auth.primary, auth.hash, auth.fileId, true) || !directStream(video.currentSrc, auth.primary, auth.hash, auth.fileId, false) || work.iptv || work.tv || work.url_reserve || work.error || work.quality || work.translate || Array.isArray(work.subtitles) && work.subtitles.length > 0 || Array.isArray(work.playlist) && work.playlist.length > 1 || !work.timeline || work.timeline.stop_recording || work.timeline.waiting_for_user || typeof work.timeline.handler !== 'function')
return null;
return {
Lampa: Lampa,
document: document,
auth: Object.freeze(__assign({}, auth)),
work: work,
video: video,
oldWorkUrl: work.url,
oldSrc: video.currentSrc,
duration: video.duration
};
}
catch (_unused4) {
return null;
}
}
function same(session, signal) {
return !!session && !(signal !== null && signal !== void 0 && signal.aborted) && session.Lampa.Player.opened() && session.Lampa.Player.playdata() === session.work && session.Lampa.PlayerVideo.video() === session.video && !session.document.hidden && !session.document.pictureInPictureElement && session.work.url === session.oldWorkUrl && session.work.torrent_hash === session.auth.hash && session.work.id === session.auth.fileId && session.work.length === session.auth.length;
}
function savePosition(session, position) {
if (!session || !number(position) || position < 0 || position >= session.duration || session.work.timeline.stop_recording)
throw Error('timeline unavailable');
var t = session.work.timeline;
t.time = position;
t.duration = session.duration;
t.percent = Math.min(100, Math.round(position / session.duration * 100));
// The existing Lampa timeline save handler, only for recording already enabled by the user.
t.handler(t.percent, t.time, t.duration);
session.lastSavedPosition = position;
}
function waitEvent(element, name, signal, timeout) {
if (timeout === void 0) { timeout = 5000; }
return new Promise(function (resolve, reject) {
var done = false;
var cleanup = function () {
clearTimeout(timer);
element.removeEventListener(name, ok);
element.removeEventListener('error', bad);
signal === null || signal === void 0 || signal.removeEventListener('abort', cancel);
};
var finish = function (error) {
if (done)
return;
done = true;
cleanup();
error ? reject(error) : resolve();
};
var ok = function () { return finish(); }, bad = function () { return finish(Error('video error')); }, cancel = function () { return finish(Error('cancelled')); };
var timer = setTimeout(function () { return finish(Error(name + ' timeout')); }, timeout);
element.addEventListener(name, ok, {
once: true
});
element.addEventListener('error', bad, {
once: true
});
if (signal) {
signal.addEventListener('abort', cancel, {
once: true
});
if (signal.aborted)
cancel();
}
});
}
function resumeCached(session, plan, signal) {
return __awaiter(this, void 0, void 0, function () {
var v, t, url, touched, changedRecording, pauseOnAbort, metadata, seek, _unused5_1;
return __generator(this, function (_a) {
switch (_a.label) {
case 0:
// Isolated direct-HTML5 path; leave Torserver global selection unchanged
// because native Torrent.close()/viewed callbacks use it to address the source.
if (!same(session, signal) || !plan || plan.hash !== session.auth.hash || plan.fileId !== session.auth.fileId || plan.length !== session.auth.length || plan.reserve !== session.auth.reserve || !number(plan.position) || plan.position < 0 || plan.position >= session.duration)
return [2 /*return*/, false];
v = session.video, t = session.work.timeline;
if (t.stop_recording || t.waiting_for_user || v.currentSrc !== session.oldSrc || v.paused || v.ended || v.seeking || Math.abs(v.currentTime - plan.position) > .25)
return [2 /*return*/, false];
url = plan.reserve + '/stream?link=' + plan.hash + '&index=' + plan.fileId + '&play';
touched = false, changedRecording = false;
pauseOnAbort = function () {
if (touched && session.Lampa.Player.playdata() === session.work && session.Lampa.PlayerVideo.video() === v && v.currentSrc === url)
v.pause();
};
signal === null || signal === void 0 || signal.addEventListener('abort', pauseOnAbort);
_a.label = 1;
case 1:
_a.trys.push([1, 6, 7, 8]);
// Freeze local timeline during load, so a timeupdate at zero cannot overwrite our saved position.
if (session.lastSavedPosition !== plan.position)
savePosition(session, plan.position);
t.stop_recording = true;
changedRecording = true;
metadata = waitEvent(v, 'loadedmetadata', signal);
v.pause();
v.src = url;
touched = true;
v.load();
return [4 /*yield*/, metadata];
case 2:
_a.sent();
if (!same(session, signal) || v.currentSrc !== url || !number(v.duration) || Math.abs(v.duration - session.duration) > 1)
throw Error('different or cancelled media');
if (!(Math.abs(v.currentTime - plan.position) > .15)) return [3 /*break*/, 4];
seek = waitEvent(v, 'seeked', signal);
v.currentTime = plan.position;
return [4 /*yield*/, seek];
case 3:
_a.sent();
_a.label = 4;
case 4:
if (!same(session, signal) || v.currentSrc !== url || v.seeking || Math.abs(v.currentTime - plan.position) > .75)
throw Error('seek failed');
t.continued = true;
t.time = plan.position;
t.duration = session.duration;
t.percent = Math.min(100, Math.round(plan.position / session.duration * 100));
// Keep old player data URL until seek succeeded; no global storage changes.
session.work.url = url;
t.stop_recording = false;
changedRecording = false;
t.handler(t.percent, t.time, t.duration);
if (signal !== null && signal !== void 0 && signal.aborted || !session.Lampa.Player.opened() || session.Lampa.Player.playdata() !== session.work || session.Lampa.PlayerVideo.video() !== v || v.currentSrc !== url)
return [2 /*return*/, false];
return [4 /*yield*/, v.play()];
case 5:
_a.sent();
if (signal !== null && signal !== void 0 && signal.aborted)
pauseOnAbort();
return [2 /*return*/, !(signal !== null && signal !== void 0 && signal.aborted) && session.Lampa.Player.opened() && session.Lampa.Player.playdata() === session.work && session.Lampa.PlayerVideo.video() === v && v.currentSrc === url && !v.paused];
case 6:
_unused5_1 = _a.sent();
// Never re-open the old server or play a guessed fallback. If the user
// already changed player/source, don't interfere.
if (touched && session.Lampa.Player.playdata() === session.work && session.Lampa.PlayerVideo.video() === v && v.currentSrc === url)
v.pause();
return [2 /*return*/, false];
case 7:
signal === null || signal === void 0 || signal.removeEventListener('abort', pauseOnAbort);
if (changedRecording && session.work.timeline === t)
t.stop_recording = false;
return [7 /*endfinally*/];
case 8: return [2 /*return*/];
}
});
});
}
return {
parseNativeLease: parseNativeLease,
parseNativeHealth: parseNativeHealth,
healthSignal: healthSignal,
parseReserveCache: parseReserveCache,
directStream: directStream,
begin: begin,
same: same,
savePosition: savePosition,
resumeCached: resumeCached
};
}
// Review-only scheduler. All I/O is dependency-injected. Explicit authorization
// for a synthetic test file and a preapproved reserve is required on each arm.
function createReviewController(d, gateFactory, adapterFactory) {
var gate = gateFactory(), adapter = adapterFactory(gateFactory);
var current = null;
function cancel() {
var c = current;
current = null;
gate.cancel();
if (c) {
d.clearTimeout(c.timer);
c.abort.abort();
}
}
function live(c, checkMedia) {
if (checkMedia === void 0) { checkMedia = true; }
if (current !== c || c.abort.signal.aborted)
return false;
try {
return d.selected() === c.session.auth.primary && adapter.same(c.session, c.abort.signal) && (!checkMedia || !c.session.video.paused && !c.session.video.seeking && !c.session.video.ended && c.session.video.currentSrc === c.session.oldSrc);
}
catch (_unused6) {
return false;
}
}
function state(c) {
var s = c.session, v = s.video, a = s.auth;
return __assign(__assign({}, a), { token: c.token, internal: true, direct: true, visible: !d.document.hidden, playing: !v.paused && !v.ended && !v.seeking, switching: false, position: v.currentTime, duration: s.duration, fatal: !!v.error });
}
function lease(c) {
return __awaiter(this, void 0, void 0, function () {
var snapshot;
return __generator(this, function (_a) {
switch (_a.label) {
case 0: return [4 /*yield*/, d.readCompanion(c.abort.signal)];
case 1:
snapshot = _a.sent();
return [2 /*return*/, live(c) && snapshot && !snapshot.scanning && Array.isArray(snapshot.servers) && snapshot.servers.some(function (x) { return x.url === c.session.auth.reserve && x.kind === 'CrabServer'; })];
}
});
});
}
function probe(c) {
return __awaiter(this, void 0, void 0, function () {
var _a, primary, revision, _b, web, native, exact, value;
return __generator(this, function (_c) {
switch (_c.label) {
case 0:
_a = c.session.auth, primary = _a.primary, revision = _a.revision;
return [4 /*yield*/, Promise.all([d.fetchBounded(primary + '/echo', 'GET', null, 512, c.abort.signal), d.readNativeHealth(c.abort.signal)])];
case 1:
_b = __read.apply(void 0, [_c.sent(), 2]), web = _b[0], native = _b[1];
exact = d.requireNativeRevision ? adapter.parseNativeLease(native, primary, revision) : adapter.parseNativeHealth(native, primary, revision);
if (d.requireNativeRevision && exact === null)
return [2 /*return*/, 'cancelled'];
value = adapter.healthSignal(web, exact, primary);
// Production: neither web 503 nor a fetch failure by itself is sufficient;
// exact current native identity, revision and matching state are mandatory.
if (d.requireNativeRevision)
return [2 /*return*/, exact === 'up' && value === 'healthy' || exact === 'down' && value === 'down' ? value : 'unknown'];
return [2 /*return*/, value];
}
});
});
}
function schedule(c) {
if (live(c))
c.timer = d.setTimeout(function () { return void tick(c); }, 4000);
else if (current === c)
cancel();
}
function tick(c) {
return __awaiter(this, void 0, void 0, function () {
var health, plan, approved, r, verified, _a, echo, cache, healthNow, accept_1, handled_1, ok, _unused7_1;
return __generator(this, function (_b) {
switch (_b.label) {
case 0:
_b.trys.push([0, 9, , 10]);
if (!live(c)) {
if (current === c)
cancel();
return [2 /*return*/];
}
return [4 /*yield*/, probe(c)];
case 1:
health = _b.sent();
if (health === 'cancelled' || !live(c)) {
if (current === c)
cancel();
return [2 /*return*/];
}
plan = gate.sample(state(c), d.clock(), health);
if (!plan) {
schedule(c);
return [2 /*return*/];
}
return [4 /*yield*/, lease(c)];
case 2:
approved = _b.sent();
if (!live(c)) {
if (current === c)
cancel();
return [2 /*return*/];
}
r = c.session.auth.reserve;
verified = null;
if (!approved) return [3 /*break*/, 4];
return [4 /*yield*/, Promise.all([d.fetchBounded(r + '/echo', 'GET', null, 512, c.abort.signal), d.fetchBounded(r + '/cache', 'POST', {
action: 'get',
hash: plan.hash,
playback_file: plan.fileId
}, 65536, c.abort.signal)])];
case 3:
_a = __read.apply(void 0, [_b.sent(), 2]), echo = _a[0], cache = _a[1];
if (adapter.healthSignal(echo, 'unknown', r) === 'healthy') {
verified = adapter.parseReserveCache(cache, r, true);
if (verified)
verified.observedAt = d.clock();
}
_b.label = 4;
case 4:
if (!live(c)) {
if (current === c)
cancel();
return [2 /*return*/];
}
return [4 /*yield*/, probe(c)];
case 5:
healthNow = _b.sent();
if (healthNow === 'cancelled' || !live(c)) {
if (current === c)
cancel();
return [2 /*return*/];
}
accept_1 = null, handled_1 = false;
gate.finish(state(c), d.clock(), plan, healthNow, verified, {
savePosition: function (p) {
handled_1 = true;
adapter.savePosition(c.session, p.position);
},
notice: function (msg) {
handled_1 = true;
if (current === c)
d.notice(msg);
},
resumeCached: function (p) {
accept_1 = p;
return true;
}
});
if (!accept_1) return [3 /*break*/, 7];
return [4 /*yield*/, adapter.resumeCached(c.session, accept_1, c.abort.signal)];
case 6:
ok = _b.sent();
if (current === c && !c.abort.signal.aborted && !ok)
d.notice('Не удалось продолжить воспроизведение. Позиция сохранена.');
if (current === c)
cancel();
return [3 /*break*/, 8];
case 7:
if (handled_1) {
if (current === c)
cancel();
}
else
schedule(c);
_b.label = 8;
case 8: return [3 /*break*/, 10];
case 9:
_unused7_1 = _b.sent();
if (current === c)
cancel();
return [3 /*break*/, 10];
case 10: return [2 /*return*/];
}
});
});
}
function arm(auth) {
return __awaiter(this, void 0, void 0, function () {
var session, c, health, _unused8_1;
return __generator(this, function (_a) {
switch (_a.label) {
case 0:
cancel();
session = adapter.begin(d.Lampa, auth, d.document);
if (!session)
return [2 /*return*/, false];
c = {
session: session,
token: {},
abort: new AbortController(),
timer: null
};
current = c;
_a.label = 1;
case 1:
_a.trys.push([1, 4, , 5]);
return [4 /*yield*/, lease(c)];
case 2:
if (!(_a.sent()) || !live(c)) {
if (current === c)
cancel();
return [2 /*return*/, false];
}
return [4 /*yield*/, probe(c)];
case 3:
health = _a.sent();
if (!live(c) || !gate.begin(state(c), d.clock(), health)) {
if (current === c)
cancel();
return [2 /*return*/, false];
}
schedule(c);
return [2 /*return*/, true];
case 4:
_unused8_1 = _a.sent();
if (current === c)
cancel();
return [2 /*return*/, false];
case 5: return [2 /*return*/];
}
});
});
}
return {
arm: arm,
cancel: cancel
};
}
// Bounded pre-arm retries for real Lampa readiness/scanner startup. Once armed,
// or after manual cancellation, this work object can never be re-armed.
function installProductionFailover(d, gateFactory, adapterFactory, controllerFactory) {
var adapter = adapterFactory(gateFactory), gate = gateFactory();
var active = null, generation = 0, pending = null, timer = null, armed = null;
var states = new WeakMap(), player = d.Lampa.Player, videoApi = d.Lampa.PlayerVideo;
var now = d.clock || (function () { return Date.now(); }), delay = d.setTimeout || setTimeout, unschedule = d.clearTimeout || clearTimeout;
var currentWork = function () {
try {
return player.playdata();
}
catch (_unused9) {
return null;
}
};
function mark(work) {
if (work && typeof work === 'object') {
var state = states.get(work) || {};
state.done = true;
states.set(work, state);
}
}
function cancel(markCurrent) {
generation++;
if (markCurrent)
mark(currentWork());
if (timer !== null) {
unschedule(timer);
timer = null;
}
pending = null;
armed = null;
if (active)
active.cancel();
active = null;
}
function addresses() {
if (!d.enabled() || !d.android() || !d.canRun() || d.document.hidden || d.authEnabled())
return null;
var slot = d.slot();
var primary = gate.canonical(d.getUrl(slot));
var reserve = gate.canonical(d.getUrl(slot === 'two' ? 'one' : 'two'));
if (!primary || !reserve || primary === reserve || d.selected() !== primary)
return null;
return {
primary: primary,
reserve: reserve
};
}
function sameAddresses(a, b) {
return !!a && !!b && a.primary === b.primary && a.reserve === b.reserve;
}
function retry(work, state, ms, backoff) {
if (backoff === void 0) { backoff = false; }
if (backoff)
state.notBefore = Math.max(state.notBefore || 0, now() + ms);
if (state.done || currentWork() !== work || now() >= state.deadline || state.attempts >= 4) {
mark(work);
return;
}
if (timer !== null)
return;
timer = delay(function () {
timer = null;
if (currentWork() === work)
void tryArm();
}, ms);
}
function tryArm() {
return __awaiter(this, void 0, void 0, function () {
var work, v, auth, state, a, eligible, identity, id, selection, a, currentAddresses, controller, ok, _unused1_1;
return __generator(this, function (_a) {
switch (_a.label) {
case 0:
try {
a = addresses();
if (!a || !player.opened())
return [2 /*return*/];
work = currentWork();
if (!work || typeof work !== 'object' || pending === work || armed === work)
return [2 /*return*/];
state = states.get(work);
if (!state) {
state = __assign(__assign({}, a), { deadline: now() + 20000, attempts: 0, revision: null, done: false, identity: null, notBefore: 0 });
states.set(work, state);
}
if (state.done)
return [2 /*return*/];
if (now() >= state.deadline || state.attempts >= 4 || !sameAddresses(a, state)) {
mark(work);
return [2 /*return*/];
}
if (now() < state.notBefore) {
retry(work, state, state.notBefore - now());
return [2 /*return*/];
}
v = videoApi.video();
if (!v || v.paused || v.ended || v.seeking || v.readyState < 1) {
retry(work, state, 600);
return [2 /*return*/];
}
// Strict original identity checks: no request for unknown/mismatched
// media, path, hash, length, auth, playlist, subtitles, or external player.
auth = __assign(__assign({}, a), { authorizedLocalFile: true, reserveApproved: true, hash: work.torrent_hash, fileId: work.id, length: work.length, revision: state.revision || 1 });
eligible = adapter.begin(d.Lampa, auth, d.document);
if (!eligible) {
retry(work, state, 600);
return [2 /*return*/];
}
identity = [work.url, v.currentSrc, auth.hash, auth.fileId, auth.length, v];
if (state.identity && identity.some(function (x, i) { return x !== state.identity[i]; })) {
mark(work);
return [2 /*return*/];
}
state.identity = identity;
}
catch (_unused0) {
if (work)
mark(work);
return [2 /*return*/];
}
if (timer !== null) {
unschedule(timer);
timer = null;
}
pending = work;
state.attempts++;
id = ++generation;
_a.label = 1;
case 1:
_a.trys.push([1, 4, , 5]);
return [4 /*yield*/, d.readSelection()];
case 2:
selection = _a.sent();
if (id !== generation || currentWork() !== work)
return [2 /*return*/];
if (!selection) {
pending = null;
retry(work, state, 1500, true);
return [2 /*return*/];
}
if (selection.kind !== 'CrabServer' || selection.url !== auth.primary || !Number.isSafeInteger(selection.revision) || selection.revision < 1 || state.revision !== null && state.revision !== selection.revision) {
mark(work);
cancel(false);
return [2 /*return*/];
}
auth.revision = selection.revision;
state.revision = selection.revision;
a = addresses();
if (!sameAddresses(a, state) || videoApi.video() !== v) {
mark(work);
cancel(false);
return [2 /*return*/];
}
if (!adapter.begin(d.Lampa, auth, d.document)) {
pending = null;
retry(work, state, 600);
return [2 /*return*/];
}
currentAddresses = function () { return sameAddresses(addresses(), state) ? state.primary : ''; };
controller = controllerFactory(__assign(__assign({}, d), { selected: currentAddresses, requireNativeRevision: true }), gateFactory, adapterFactory);
active = controller;
return [4 /*yield*/, controller.arm(auth)];
case 3:
ok = _a.sent();
if (id !== generation || currentWork() !== work) {
controller.cancel();
return [2 /*return*/];
}
pending = null;
if (ok) {
armed = work;
mark(work);
}
else {
controller.cancel();
if (active === controller)
active = null;
retry(work, state, 1500, true);
}
return [3 /*break*/, 5];
case 4:
_unused1_1 = _a.sent();
if (id === generation) {
pending = null;
if (active)
active.cancel();
active = null;
retry(work, state, 1500, true);
}
return [3 /*break*/, 5];
case 5: return [2 /*return*/];
}
});
});
}
function internalLoading() {
try {
if (typeof d.internalLoading === 'function')
return d.internalLoading() === true;
var rendered = player.render && player.render();
return !!(rendered && rendered.hasClass && rendered.hasClass('player--loading'));
}
catch (_unused10) {
return false;
}
}
['ready', 'start'].forEach(function (e) { return player.listener.follow(e, tryArm); });
['loadeddata', 'play', 'timeupdate'].forEach(function (e) { return videoApi.listener.follow(e, tryArm); });
player.listener.follow('create', function () { return cancel(false); });
['close', 'destroy', 'external'].forEach(function (e) { return player.listener.follow(e, function () { return cancel(true); }); });
videoApi.listener.follow('pause', function () {
// Official Player.loading(true) toggles this class before Video.pause().
// Ignore only a known internal startup pause, never a pause after arming.
if (!armed && internalLoading())
cancel(false);
else
cancel(true);
});
['rewind', 'destroy'].forEach(function (e) { return videoApi.listener.follow(e, function () { return cancel(true); }); });
d.document.addEventListener('visibilitychange', function () {
if (d.document.hidden)
cancel(true);
});
if (d.Lampa.Storage.listener)
d.Lampa.Storage.listener.follow('change', function (e) {
if (e && ['crabserver_failover_auto', 'torrserver_use_link', 'torrserver_url', 'torrserver_url_two', 'torrserver_auth', 'internal_torrclient', 'player_torrent', 'player'].includes(e.name))
cancel(true);
});
return {
cancel: function () { return cancel(true); }
};
}
// Only a user's explicit failover preference gesture owns a temporary
// player_torrent change. No global, IPTV, URL, or running-player modification.
function createFailoverPlayerChoice(Lampa, notice) {
var S = Lampa.Storage, AUTO = 'crabserver_failover_auto', PLAYER = 'player_torrent', BACKUP = 'crabserver_failover_player_previous';
var writing = false;
var enabled = function () { return String(S.get(AUTO, false)) === 'true'; };
var player = function () { return String((typeof S.field === 'function' ? S.field(PLAYER) : S.get(PLAYER, 'inner')) || ''); };
var opened = function () {
try {
return !!Lampa.Player.opened();
}
catch (e) {
return true;
}
};
var validPrevious = function (v) { return typeof v === 'string' && v !== 'inner' && /^[a-z0-9_-]{1,48}$/i.test(v); };
function rawBackup() {
var v = S.get(BACKUP, '');
return v && v !== 'null' ? v : null;
}
function backup() {
var b = rawBackup();
return b && b.protocol === 1 && validPrevious(b.previous) && typeof b.pending === 'boolean' ? b : null;
}
function write(k, v) {
var before = writing;
writing = true;
try {
S.set(k, v);
}
finally {
writing = before;
}
}
function clearBackup() {
if (rawBackup() !== null)
write(BACKUP, '');
}
function disable() {
if (enabled())
write(AUTO, false);
}
function restore() {
var b = backup();
if (!b)
return;
if (player() !== 'inner') {
clearBackup();
return;
}
if (opened()) {
if (!b.pending)
write(BACKUP, {
protocol: 1,
previous: b.previous,
pending: true
});
return;
}
// Consume ownership before restoring, so a failed/double action cannot
// overwrite a later manual choice.
clearBackup();
write(PLAYER, b.previous);
}
function change(value) {
var on = String(value) === 'true';
// SettingsApi invokes onChange only after the actual toggle Storage.set.
if (on !== enabled())
return;
if (on) {
if (opened()) {
disable();
notice('Чтобы включить автопереключение сервера, завершите просмотр.');
return;
}
var prev = player(), b_1 = backup();
if (prev === 'inner') {
// Already built-in: do not claim ownership of a user's own choice.
// A duplicate enable retains the existing plugin-owned backup.
if (b_1 && b_1.pending)
write(BACKUP, {
protocol: 1,
previous: b_1.previous,
pending: false
});
return;
}
if (!validPrevious(prev)) {
clearBackup();
disable();
return;
}
try {
write(BACKUP, {
protocol: 1,
previous: prev,
pending: false
});
write(PLAYER, 'inner');
if (player() !== 'inner') {
clearBackup();
disable();
}
}
catch (e) {
clearBackup();
disable();
}
}
else {
restore();
}
}
function manual(e) {
if (writing || !e || e.name !== PLAYER)
return;
var value = player();
if (value !== 'inner') {
clearBackup();
if (enabled()) {
disable();
notice('Автопереключение сервера отключено: выбран другой плеер для торрентов.');
}
}
}
function settle() {
var _backup;
// Pending restore was explicitly authorized by the prior Off gesture.
if (!enabled() && (_backup = backup()) !== null && _backup !== void 0 && _backup.pending && !opened())
restore();
}
// Existing R27 settings do not grant permission to rewrite the player on
// startup. Keep an existing built-in setup; fail closed if it is external.
var b = backup();
if (rawBackup() !== null && !b)
clearBackup();
if (enabled() && player() !== 'inner') {
clearBackup();
disable();
}
else if (!enabled() && b && !b.pending)
clearBackup();
else if (!enabled() && b && b.pending && !opened())
restore();
if (S.listener && S.listener.follow)
S.listener.follow('change', manual);
if (Lampa.Player.listener && Lampa.Player.listener.follow)
Lampa.Player.listener.follow('close', settle);
return {
change: change,
settle: settle,
usesInner: function () { return player() === 'inner'; }
};
}
var HEALTH_URL = 'http://127.0.0.1:8091/health';
function readHealth(signal) {
return new Promise(function (resolve) {
if (!nativeAvailable() || signal.aborted) {
resolve(null);
return;
}
var req, done = false, timer;
var cancel = function () { return finish(null); };
function finish(x) {
if (done)
return;
done = true;
window.clearTimeout(timer);
signal.removeEventListener('abort', cancel);
if (req && req.clear)
req.clear();
resolve(x);
}
signal.addEventListener('abort', cancel, {
once: true
});
timer = window.setTimeout(cancel, 2200);
try {
req = new Lampa.Reguest();
req.timeout(1500);
req.native(HEALTH_URL, function (res) {
try {
if (typeof res === 'string')
res = JSON.parse(res);
finish(res);
}
catch (_unused11) {
finish(null);
}
}, cancel, null, {
method: 'GET',
type: 'GET',
dataType: 'json',
returnHeaders: true,
timeout: 1500,
headers: {}
});
}
catch (_unused12) {
cancel();
}
});
}
function reviewCompanion(signal) {
return new Promise(function (resolve) {
if (signal.aborted) {
resolve(null);
return;
}
var stop = function () { };
var cancel = function () {
stop();
finish(null);
};
function finish(x) {
signal.removeEventListener('abort', cancel);
resolve(x);
}
signal.addEventListener('abort', cancel, {
once: true
});
stop = readCompanion(finish);
});
}
function boundedRequest(url, method, body, limit, outer) {
return __awaiter(this, void 0, void 0, function () {
var abort, cancel, timer, res, text, reader, decoder, total, _a, done, value, _unused13_1;
return __generator(this, function (_b) {
switch (_b.label) {
case 0:
abort = new AbortController(), cancel = function () { return abort.abort(); };
outer.addEventListener('abort', cancel, {
once: true
});
if (outer.aborted)
cancel();
timer = window.setTimeout(cancel, 1800);
_b.label = 1;
case 1:
_b.trys.push([1, 7, 8, 9]);
return [4 /*yield*/, fetch(url, {
method: method,
body: body === null ? undefined : JSON.stringify(body),
headers: body === null ? {} : {
'Content-Type': 'text/plain;charset=UTF-8'
},
credentials: 'omit',
cache: 'no-store',
redirect: 'error',
mode: 'cors',
targetAddressSpace: 'local',
signal: abort.signal
})];
case 2:
res = _b.sent();
if (res.url !== url || res.redirected || !res.body && res.status === 200)
return [2 /*return*/, null];
text = '';
if (!(res.status === 200)) return [3 /*break*/, 6];
reader = res.body.getReader(), decoder = new TextDecoder();
total = 0;
_b.label = 3;
case 3:
if (!true) return [3 /*break*/, 5];
return [4 /*yield*/, reader.read()];
case 4:
_a = _b.sent(), done = _a.done, value = _a.value;
if (done)
return [3 /*break*/, 5];
total += value.byteLength;
if (total > limit) {
abort.abort();
return [2 /*return*/, null];
}
text += decoder.decode(value, {
stream: true
});
return [3 /*break*/, 3];
case 5:
text += decoder.decode();
_b.label = 6;
case 6: return [2 /*return*/, {
kind: 'response',
url: res.url,
status: res.status,
redirected: res.redirected,
body: text
}];
case 7:
_unused13_1 = _b.sent();
return [2 /*return*/, {
kind: 'no-response'
}];
case 8:
window.clearTimeout(timer);
outer.removeEventListener('abort', cancel);
return [7 /*endfinally*/];
case 9: return [2 /*return*/];
}
});
});
}
var FAILOVER_AUTO = 'crabserver_failover_auto';
function installR27Failover() {
// API absent on old WebViews: fail closed rather than use unbounded or
// unabortable native requests. Syntax is transpiled separately.
if (!nativeAvailable() || !Lampa.Player || !Lampa.Player.listener || !Lampa.PlayerVideo || !Lampa.PlayerVideo.listener || typeof AbortController !== 'function' || typeof TextDecoder !== 'function' || typeof fetch !== 'function' || typeof WeakSet !== 'function' || typeof WeakMap !== 'function')
return;
var playerChoice = createFailoverPlayerChoice(Lampa, libraryNotice);
Lampa.SettingsApi.addParam({
component: COMPONENT,
param: {
name: FAILOVER_AUTO,
type: 'trigger',
default: false
},
field: {
name: 'Автопереключение сервера',
description: 'При включении тип плеера для торрентов автоматически изменится на встроенный плеер Lampa. После 20 секунд недоступности продолжится тот же файл, если он уже целиком доступен на втором сохранённом сервере.'
},
onChange: playerChoice.change
});
installProductionFailover({
Lampa: Lampa,
document: window.document,
clock: function () { return performance.now(); },
setTimeout: function (fn, ms) { return window.setTimeout(fn, ms); },
clearTimeout: function (id) { return window.clearTimeout(id); },
enabled: function () { return !remoteModeBlocks() && String(Lampa.Storage.get(FAILOVER_AUTO, false)) === 'true'; },
android: nativeAvailable,
canRun: function () { return String(Lampa.Storage.get('internal_torrclient', false)) === 'true' && playerChoice.usesInner(); },
authEnabled: function () { return String(Lampa.Storage.get('torrserver_auth', false)) === 'true'; },
slot: function () { return String(Lampa.Storage.get('torrserver_use_link', 'one')) === 'two' ? 'two' : 'one'; },
getUrl: function (slot) { return normalize(Lampa.Storage.get(slot === 'two' ? 'torrserver_url_two' : 'torrserver_url', '')); },
selected: activeLibraryServer,
readSelection: function () { return new Promise(function (resolve) { return readAppSelection(resolve); }); },
readNativeHealth: readHealth,
readCompanion: reviewCompanion,
fetchBounded: boundedRequest,
notice: libraryNotice
}, createFailoverGate, buildFailoverAdapter, createReviewController);
}
  // Optional, read-only diagnostics in Lampa's own info panel.
  // Never modify player state, start torrents, or keep an inactive torrent alive.
  function createPlaybackDiagnostics(d) {
    var L = d.Lampa, doc = d.document, enabled = d.enabled;
    var active = null, row = null, timer = null, disposed = false;
    var canonical = d.canonical;
    function integer(v) { return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0; }
    function parseStream(value, hash, file) {
      try {
        var u = new URL(value);
        if (!canonical(u.origin) || u.username || u.password || u.hash ||
            !/^\/stream(?:\/[^/]+)?$/.test(u.pathname) ||
            u.searchParams.getAll('link').length !== 1 || u.searchParams.get('link') !== hash ||
            u.searchParams.getAll('index').length !== 1 || u.searchParams.get('index') !== String(file) ||
            !((u.searchParams.getAll('play').length === 1 && u.searchParams.get('play') === '') ||
              (u.searchParams.getAll('preload').length === 1 && u.searchParams.get('preload') === '')) ||
            Array.from(u.searchParams.keys()).length !== 3) return '';
        return u.origin;
      } catch (_) { return ''; }
    }
    function snapshot() {
      try {
        if (disposed || !enabled() || doc.hidden || doc.pictureInPictureElement ||
            !L.Player.opened() || d.authEnabled()) return null;
        var info = d.element(L.PlayerInfo.render()), v = L.PlayerVideo.video(), w = L.Player.playdata();
        if (!info || !info.classList.contains('info--visible') || !v || v.tagName !== 'VIDEO' ||
            !w || w.iptv || w.tv || v.ended || !/^[a-f0-9]{40}$/.test(w.torrent_hash || '') ||
            !integer(w.id) || w.id < 1 || !integer(w.length) || w.length < 1) return null;
        var url = parseStream(v.currentSrc, w.torrent_hash, w.id);
        if (!url || parseStream(w.url, w.torrent_hash, w.id) !== url ||
            d.addresses().indexOf(url) === -1) return null;
        var parent = info.querySelector('.player-info__values');
        return parent ? { work:w, video:v, url:url, hash:w.torrent_hash, file:w.id,
          length:w.length, src:v.currentSrc, parent:parent } : null;
      } catch (_) { return null; }
    }
    function same(a,b) { return !!a && !!b && a.work === b.work && a.video === b.video &&
        a.url === b.url && a.src === b.src && a.hash === b.hash && a.file === b.file &&
        a.length === b.length && a.parent === b.parent; }
    function cacheStats(response, q) {
      if (!response || response.kind !== 'response' || response.url !== q.url + '/cache' ||
          response.status !== 200 || response.redirected !== false || typeof response.body !== 'string'
          || response.body.length > 65536) return null;
      try {
        var c = JSON.parse(response.body);
        if (!c || !/^CrabServer \d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(String(c.Server || '')) ||
            c.Hash !== q.hash || c.FileId !== q.file || c.FileLength !== q.length ||
            !integer(c.Capacity) || c.Capacity <= 0 || !integer(c.Filled) || c.Filled > c.Capacity) return null;
        return { capacity:c.Capacity, filled:c.Filled,
          ahead:integer(c.Ahead) && c.Ahead <= q.length && c.Ahead <= c.Filled ? c.Ahead : null,
          speed:c.Torrent && integer(c.Torrent.download_speed) ? c.Torrent.download_speed : null };
      } catch (_) { return null; }
    }
    function bufferedSeconds(v) {
      try {
        var t = v.currentTime;
        if (typeof t !== 'number' || !Number.isFinite(t) || t < 0 || !v.buffered) return null;
        for (var i = 0; i < v.buffered.length; i++) {
          if (v.buffered.start(i) <= t && t <= v.buffered.end(i)) {
            var seconds = v.buffered.end(i)-t;
            return Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : null;
          }
        }
        return 0;
      } catch (_) { return null; }
    }
    function mib(v) { if(v > 0 && v < 104858) return v < 1024 ? v + ' Б' : (v/1024).toFixed(1).replace('.', ',') + ' КиБ'; return (v/1048576).toFixed(v < 10485760 ? 1 : 0).replace('.', ',') + ' МиБ'; }
    // A missing /cache response cannot distinguish server, transport or browser policy.
    function responseEvidence(result, q) {
      var stats=cacheStats(result,q);
      if(stats)return {kind:'verified',stats:stats};
      if(result&&result.kind==='no-response')return {kind:'no-response'};
      if(result&&result.kind==='response'&&result.url===q.url+'/cache'&&result.redirected===false&&integer(result.status)&&result.status>=100&&result.status<=599){
        return result.status===200?{kind:'invalid-response'}:{kind:'http',status:result.status};
      }
      return {kind:'unknown'};
    }
    function recordEvidence(a,result,now) {
      var e=responseEvidence(result,a);
      a.stats=e.stats||null;a.updated=now;a.evidence=e;
      a.noResponses=e.kind==='no-response'?Math.min(9,a.noResponses+1):0;
    }
    function playbackSample(a,now) {
      var v=a.video,seconds=bufferedSeconds(v),t=v.currentTime;
      var low=!v.error&&!v.paused&&!v.seeking&&!v.ended&&v.readyState<3&&seconds===0&&typeof t==='number'&&Number.isFinite(t);
      // A seek/start transition, hidden panel or delayed timer is not a sustained starvation sample.
      if(!low||a.lastSample===null||now-a.lastSample>2500||now<a.lastSample||a.lastTime!==null&&Math.abs(t-a.lastTime)>.5)a.lowSince=null;
      if(low&&a.lowSince===null)a.lowSince=now;
      a.lastSample=now;a.lastTime=typeof t==='number'&&Number.isFinite(t)?t:null;
      a.starved=low&&a.lowSince!==null&&now-a.lowSince>=2000;
    }
    function onlineState(){
      try{var online=d.networkOnline&&d.networkOnline();return typeof online==='boolean'?online:null;}catch(_){return null;}
    }
    function describe(video, stats, loading, diagnosis) {
      var seconds = bufferedSeconds(video);
      var state = video.error ? 'Ошибка плеера' : video.seeking ? 'Перемотка' :
        video.paused ? 'Пауза' : video.readyState < 3 ? 'Буферизация' : 'Воспроизведение';
      var values = [state], ev=diagnosis&&diagnosis.evidence, waiting=state==='Буферизация'||state==='Ошибка плеера';
      if (seconds !== null) values.push('Буфер видео: ' + seconds + ' с');
      if (stats) {
        values.push('Кэш раздачи: ' + mib(stats.filled) + ' / ' + mib(stats.capacity));
        if (stats.ahead !== null) values.push('Запас сервера: ' + mib(stats.ahead));
        if (state === 'Буферизация' && stats.speed === 0) values.push('Сервер сейчас не загружает данные (по замеру)');
      } else {
        values.push(loading ? 'Кэш: проверка…' : 'Статистика сервера недоступна');
        if(ev&&ev.kind==='no-response'){
          values.push(diagnosis.noResponses>=2?'Нет ответа на проверку сервера ('+diagnosis.noResponses+' подряд); проверьте CrabServer и локальную сеть, причина не установлена':'Нет ответа на проверку; причина пока неизвестна');
        }else if(ev&&ev.kind==='http'){
          var hint=ev.status>=500?'проверьте CrabServer':ev.status===401||ev.status===403?'проверьте доступ к серверу':ev.status===404?'проверьте адрес и версию сервера':'проверьте ответ сервера';
          values.push('Сервер ответил HTTP '+ev.status+'; '+hint);
        }else if(ev&&ev.kind==='invalid-response')values.push('Ответ HTTP 200 не подтверждает статистику этого файла; проверьте версию сервера');
      }
      if(waiting&&diagnosis){
        if(diagnosis.online===false)values.push('Браузер сообщает, что он не в сети; проверьте подключение к локальной сети');
        if(video.error&&Number(video.error.code)===2)values.push('Плеер сообщил об ошибке получения данных (код 2); проверьте связь с выбранным сервером');
        if(state==='Буферизация'&&diagnosis.starved){
          if(stats&&stats.ahead===0)values.push('Буфер видео менее 1 с не менее 2 с; запас сервера 0 по замеру; проверьте, растёт ли запас в CrabServer');
          else if(stats&&stats.ahead>0)values.push('Буфер видео менее 1 с не менее 2 с, хотя сервер сообщает запас; проверьте встроенный плеер и поток');
          else values.push('Буфер видео менее 1 с не менее 2 с; проверьте статистику CrabServer');
        }
        // Every warning is evidence, never attribution to the router, peers or internet.
        values.push('Точная причина не установлена');
      }
      return values.join(' · ');
    }
    function clear() {
      if (timer !== null) { d.clearTimeout(timer); timer = null; }
      if (active && active.abort) active.abort.abort();
      active = null;
      if (row && row.parentNode) row.parentNode.removeChild(row);
      row = null;
    }
    // Only the already eligible, opt-in player diagnostics call this; state
    // transitions are compared in memory, and the journal gets fixed codes.
    function journalPlayback(a,online){
      if(typeof d.journal!=='function')return;
      try{
        var v=a.video,ev=a.evidence,waiting=!!v.error||!v.paused&&!v.seeking&&v.readyState<3,prev=a.journalState||{},next={};
        if(waiting&&a.starved&&!v.error)next.buffer=a.stats&&a.stats.ahead===0?'play_buffer_low_empty':a.stats&&a.stats.ahead>0?'play_buffer_low_reserve':'play_buffer_low_unknown';
        if(ev&&ev.kind==='no-response'&&a.noResponses>=2)next.cache='play_cache_no_response';
        else if(ev&&ev.kind==='http'){next.cache='play_cache_http';next.status=ev.status;}
        else if(ev&&ev.kind==='invalid-response')next.cache='play_cache_invalid';
        if(waiting&&online===false)next.online='play_browser_offline';
        if(v.error){var code=Number(v.error.code);if(code!==1)next.error=code===2?'play_error_network':code===3?'play_error_decode':code===4?'play_error_unsupported':'play_error_other';}
        ['buffer','cache','online','error'].forEach(function(k){if(next[k]&&(next[k]!==prev[k]||k==='cache'&&next.status!==prev.status))d.journal(next[k],next[k]==='play_cache_http'?next.status:undefined);});
        if(prev.buffer&&!next.buffer&&!v.error&&!v.paused&&!v.seeking&&!v.ended&&v.readyState>=3&&bufferedSeconds(v)>=1)d.journal('play_buffer_recovered');
        if(prev.cache&&!next.cache&&ev&&ev.kind==='verified')d.journal('play_cache_recovered');
        a.journalState=next;
      }catch(_){}
    }
    function paint(a) {
      if (!row || row.parentNode !== a.parent) {
        if (row && row.parentNode) row.parentNode.removeChild(row);
        row = doc.createElement('div');
        row.className = 'crabserver-playback-diagnostics';
        row.style.cssText = 'flex-basis:100%;font-size:1.13em;opacity:.92;line-height:1.55;pointer-events:none;overflow-wrap:anywhere;white-space:normal;margin-top:.25em;';
        a.parent.appendChild(row);
      }
      var online=onlineState();journalPlayback(a,online);
      var label = describe(a.video,a.stats,a.loading,{evidence:a.evidence,noResponses:a.noResponses,starved:a.starved,online:online});
      if (row.textContent !== label) row.textContent = label;
    }
    function refresh() {
      var q = snapshot();
      if (!q) { clear(); return; }
      if (!same(active, q)) {
        clear();
        active = q; active.stats = null; active.loading = true; active.pending = false;
        active.next = 0; active.evidence=null;active.noResponses=0;active.lowSince=null;active.lastSample=null;active.lastTime=null;active.starved=false;
      }
      var a = active;
      var now = d.now();
      if (a.evidence && now-a.updated>12000){a.stats=null;a.evidence=null;a.noResponses=0;}
      playbackSample(a,now);
      paint(a);
      if (!a.pending && now >= a.next) {
        a.pending = true; a.abort = new AbortController();
        var abort = a.abort;
        Promise.resolve(d.request(a.url + '/cache', 'POST',
          {action:'get',hash:a.hash,playback_file:a.file},65536,abort.signal)).then(function(result) {
          if (active !== a || abort.signal.aborted || !same(a,snapshot())) return;
          recordEvidence(a,result,d.now());
        }, function () {
          if(active===a&&!abort.signal.aborted&&same(a,snapshot()))recordEvidence(a,null,d.now());
        }).then(function () {
          if (active !== a) return;
          a.pending=false; a.abort=null; a.loading=false; a.next=d.now()+5000;
          if (!same(a,snapshot())) { clear(); return; }
          paint(a);
        });
      }
      if (timer === null) timer = d.setTimeout(function(){timer=null;refresh();},1000);
    }
    // Panel toggles can precede DOM class updates, so let Lampa finish its event.
    var wakeTimer = null;
    function wake() {
      if (disposed || wakeTimer !== null || timer !== null || !enabled() || doc.hidden) return;
      try {
        var info=d.element(L.PlayerInfo.render());
        if (!info || !info.classList.contains('info--visible')) return;
      } catch (_) { return; }
      wakeTimer=d.setTimeout(function(){wakeTimer=null;refresh();},0);
    }
    function stop() {
      if (wakeTimer !== null) { d.clearTimeout(wakeTimer); wakeTimer=null; }
      clear();
    }
    function bind() {
      ['ready','start'].forEach(function(e){L.Player.listener.follow(e,wake);});
      ['create','close','destroy','external'].forEach(function(e){L.Player.listener.follow(e,stop);});
      ['loadeddata','play','pause','timeupdate','rewind','error'].forEach(function(e){L.PlayerVideo.listener.follow(e,wake);});
      L.PlayerVideo.listener.follow('destroy',stop);
      if (L.PlayerPanel && L.PlayerPanel.listener) L.PlayerPanel.listener.follow('visible',function(e){
        if (e && e.status === false) stop(); else wake();
      });
      if (L.Storage.listener) L.Storage.listener.follow('change',function(e){
        if(e && ['crabserver_playback_diagnostics','torrserver_url','torrserver_url_two','torrserver_use_link','torrserver_auth','player','player_torrent'].indexOf(e.name)!==-1){stop();wake();}
      });
      doc.addEventListener('visibilitychange',function(){if(doc.hidden)stop();else wake();});
      wake();
    }
    return {bind:bind,refresh:refresh,stop:stop,describe:describe,bufferedSeconds:bufferedSeconds,
      parseStream:parseStream,cacheStats:cacheStats,responseEvidence:responseEvidence,dispose:function(){disposed=true;stop();}};
  }
  function installPlaybackDiagnostics() {
    var key = 'crabserver_playback_diagnostics';
    if (!Lampa.Player || !Lampa.Player.listener || !Lampa.PlayerVideo || !Lampa.PlayerVideo.listener ||
        !Lampa.PlayerInfo || !Lampa.PlayerInfo.render || typeof AbortController !== 'function' ||
        typeof TextDecoder !== 'function' || typeof fetch !== 'function' || typeof URL !== 'function') return;
    var local = createFailoverGate().canonical;
    function canonical(s) {
      if (local(s)) return s;
      var m = /^http:\/\/localhost:(\d{1,5})$/.exec(s || '');
      return m && +m[1] > 0 && +m[1] <= 65535 && +m[1] !== 8091 && String(+m[1]) === m[1] ? s : '';
    }
    var controller = createPlaybackDiagnostics({
      Lampa:Lampa,document:window.document,element:element,canonical:canonical,
      enabled:function(){return !remoteModeBlocks()&&String(Lampa.Storage.get(key,false))==='true'&&torrentPlayerInner();},
      authEnabled:function(){return String(Lampa.Storage.get('torrserver_auth',false))==='true';},
      addresses:function(){return ['torrserver_url','torrserver_url_two'].map(function(k){
        return canonical(normalize(Lampa.Storage.get(k,'')));
      }).filter(Boolean);},
      request:boundedRequest,now:function(){return Date.now();},
      networkOnline:function(){return window.navigator&&typeof window.navigator.onLine==='boolean'?window.navigator.onLine:null;},
      journal:supportJournalRecord,
      setTimeout:function(fn,ms){return window.setTimeout(fn,ms);},
      clearTimeout:function(id){window.clearTimeout(id);}
    });
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:key,type:'trigger',default:false},
      field:{name:'Диагностика воспроизведения',description:'Дополнительные показатели кэша и буфера в информационной панели встроенного плеера Lampa. Не изменяет настройки сервера.'},
      onRender:function(item){diagnosticsRow=element(item);setOwnRowVisible(diagnosticsRow,torrentPlayerInner());},
      onChange:function(){controller.stop();controller.refresh();}});
    controller.bind();
  }
  // Style only the modern stock Lampa preloader for an already selected local
  // CrabServer stream. No extra request, timer, observer, player or transport.
  function createPreloadVisual(d) {
    var L = d.Loading, doc = d.document, active = null, originals = null, wrappers = null;
    var ROOT = '.media-loading.media-loading--standalone', STYLE = 'cs-preload-visual-style';
    var CSS = [
      '.cs-preload-visual .media-loading__shade{background:rgba(7,12,22,.86)}',
      '.cs-preload-visual .media-loading__backdrop{opacity:.42}',
      '.cs-preload-visual .media-loading__content{display:flex;flex-direction:column;align-items:stretch;box-sizing:border-box;width:88%;max-width:740px;max-height:92%;padding:27px 30px 24px;text-align:left;background:#101d31;color:#f5f8ff;border:1px solid #334661;border-radius:20px;box-shadow:0 12px 40px rgba(0,0,0,.32);font-size:17px;line-height:1.35;overflow:hidden}',
      '.cs-preload-visual .media-loading__mark{display:none!important;animation:none!important}',
      '.cs-preload-visual .cs-preload-intro{min-width:0;pointer-events:none}',
      '.cs-preload-visual .cs-preload-brand{display:flex;align-items:center;color:#8fbbff;font-size:.81em;font-weight:700;letter-spacing:.11em;text-transform:uppercase}',
      '.cs-preload-visual .cs-preload-brand:before{content:"";display:inline-block;flex:none;width:.65em;height:.65em;margin-right:.65em;border-radius:50%;background:#76d8a4}',
      '.cs-preload-visual .cs-preload-title{margin:.5em 0 .76em;color:#f5f8ff;font-size:1.62em;font-weight:700;line-height:1.24;overflow:hidden;overflow-wrap:anywhere;word-break:break-word;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;max-height:2.5em}',
      '.cs-preload-visual .cs-preload-head{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:.6em;min-width:0}',
      '.cs-preload-visual .cs-preload-stage{max-width:77%;padding-bottom:.3em;color:#d1e1fa;font-weight:500;overflow-wrap:break-word}',
      '.cs-preload-visual .cs-preload-percent{font-weight:700;color:#9ac2ff;font-size:2.2em;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;margin-left:.5em}',
      '.cs-preload-visual .cs-preload-bar{box-sizing:border-box;width:100%;height:.64em;overflow:hidden;border-radius:999px;background:#293b56;border:1px solid #425675}',
      '.cs-preload-visual .cs-preload-fill{display:block;width:0;height:100%;background:#79aafa;border-radius:999px}',
      '.cs-preload-visual .cs-preload-hint{margin:.58em 0 .4em;color:#aabedc;font-size:.79em;line-height:1.35}',
      '.cs-preload-visual .media-loading__status{position:static;left:auto;bottom:auto;transform:none;width:100%;max-width:100%;min-height:0;display:block;box-sizing:border-box;margin:.35em 0 0;padding:0;border-radius:0;background:none;box-shadow:none;text-shadow:none;color:#edf4ff;font-size:1em;line-height:1.35;white-space:normal;overflow:visible}',
      '.cs-preload-visual .media-loading__row{width:100%;min-width:0;box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;white-space:normal;margin:0!important;padding:.65em 0;border-top:1px solid #334661;font-size:1em!important}',
      '.cs-preload-visual .media-loading__row--extra{padding-bottom:.05em}',
      '.cs-preload-visual .media-loading__separator,.cs-preload-visual .media-loading__percent,.cs-preload-visual .media-loading__peers-icon,.cs-preload-visual .media-loading__seeds .media-loading__label,.cs-preload-visual .media-loading__seeds .media-loading__dot{display:none!important}',
      '.cs-preload-visual .media-loading__peers,.cs-preload-visual .media-loading__speed,.cs-preload-visual .media-loading__seeds,.cs-preload-visual .media-loading__buffer,.cs-preload-visual .media-loading__eta{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;flex:1 1 0;min-width:0;max-width:100%;padding-right:.55em;box-sizing:border-box;overflow-wrap:anywhere;word-break:break-word;color:#f0f5ff;font-size:1em;font-weight:600;font-variant-numeric:tabular-nums}',
      '.cs-preload-visual .media-loading__peers{order:2}.cs-preload-visual .media-loading__speed{order:1}',
      '.cs-preload-visual .media-loading__buffer{flex:1.55 1 0}',
      '.cs-preload-visual .media-loading__peers:before,.cs-preload-visual .media-loading__speed:before,.cs-preload-visual .media-loading__seeds:before,.cs-preload-visual .media-loading__buffer:before,.cs-preload-visual .media-loading__eta:before{display:block;color:#aabedc;font-size:.76em;line-height:1.25;font-weight:500;margin-bottom:.35em;white-space:normal}',
      '.cs-preload-visual .media-loading__peers:before{content:"Пиры · актив. / всего"}.cs-preload-visual .media-loading__speed:before{content:"Скорость"}.cs-preload-visual .media-loading__seeds:before{content:"Сиды"}.cs-preload-visual .media-loading__buffer:before{content:"Предзагрузка"}.cs-preload-visual .media-loading__eta:before{content:"Осталось"}',
      '.cs-preload-visual .cs-preload-status-idle .media-loading__row{opacity:.7}',
      '.cs-preload-visual .cs-preload-controls-hint{margin:.75em 0 0;color:#91a7c7;font-size:.72em;line-height:1.3;text-align:center;pointer-events:none}',
      '@media(min-width:1200px){.cs-preload-visual .media-loading__content{width:70%;max-width:940px;font-size:22px;padding:35px 42px 28px;border-radius:25px}}',
      '@media(max-width:600px){.cs-preload-visual .media-loading__content{width:92%;max-width:92%;font-size:14px;padding:16px 16px 14px;border-radius:15px}.cs-preload-visual .cs-preload-title{font-size:1.42em}.cs-preload-visual .cs-preload-percent{font-size:2em}.cs-preload-visual .media-loading__row{padding:.52em 0}.cs-preload-visual .media-loading__row--extra{padding-bottom:.05em}.cs-preload-visual .media-loading__buffer{flex:1.7 1 0}.cs-preload-visual .media-loading__eta{padding-right:0}}',
      '@media(max-height:480px){.cs-preload-visual .media-loading__content{width:88%;max-width:760px;padding:12px 18px;font-size:14px}.cs-preload-visual .cs-preload-title{margin:.28em 0 .35em;font-size:1.35em;-webkit-line-clamp:1;max-height:1.25em}.cs-preload-visual .cs-preload-head{margin-bottom:.4em}.cs-preload-visual .cs-preload-hint{margin:.35em 0 .16em}.cs-preload-visual .media-loading__row{padding:.4em 0}.cs-preload-visual .cs-preload-controls-hint{margin:.3em 0 0}}'
    ].join('');
    function safeInteger(n) { return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0; }
    function key(options) {
      try {
        var m = options && options.media, server = d.active();
        if (!m || !server || doc.hidden || m.iptv || m.tv || typeof m.url !== 'string' ||
            m.url.length > 4096 || m.url.indexOf(server + '/stream') !== 0 ||
            !/^[a-f0-9]{40}$/.test(m.torrent_hash || '') || !safeInteger(m.id) || m.id < 1 ||
            !safeInteger(m.length) || m.length < 1) return null;
        var u = new URL(m.url);
        if (u.origin !== server || u.username || u.password || u.hash ||
            !/^\/stream(?:\/[^/]+)?$/.test(u.pathname) ||
            Array.from(u.searchParams.keys()).length !== 3 ||
            u.searchParams.getAll('link').length !== 1 || u.searchParams.get('link') !== m.torrent_hash ||
            u.searchParams.getAll('index').length !== 1 || u.searchParams.get('index') !== String(m.id) ||
            u.searchParams.getAll('preload').length !== 1 || u.searchParams.get('preload') !== '') return null;
        return {media:m, url:m.url, server:server, hash:m.torrent_hash, id:m.id, length:m.length};
      } catch (_) { return null; }
    }
    function same(q) {
      var now = key({media:q.media});
      return !!now && now.url === q.url && now.server === q.server && now.hash === q.hash &&
        now.id === q.id && now.length === q.length;
    }
    function stockRoots() {
      return Array.prototype.slice.call(doc.body.querySelectorAll(ROOT));
    }
    function close() {
      var a = active; active = null;
      if (!a) return;
      a.root.classList.remove('cs-preload-visual');
      a.status.classList.remove('cs-preload-status-idle');
      if (a.intro.parentNode) a.intro.parentNode.removeChild(a.intro);
      if (a.hint.parentNode) a.hint.parentNode.removeChild(a.hint);
    }
    function styleReady() {
      var style = doc.getElementById(STYLE);
      if (!style) {
        style = doc.createElement('style'); style.id = STYLE;
        style.textContent = CSS;
        (doc.head || doc.body).appendChild(style);
      }
      // If the client's policy rejects inline styles, leave its stock screen.
      return style.tagName === 'STYLE' && style.textContent === CSS && !!style.sheet;
    }
    function el(name, cls, text) {
      var e = doc.createElement(name);
      e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    }
    function title(m) {
      var c = m.card || m.movie || {};
      var t = m.first_title || c.title || c.name || m.title || '';
      return typeof t === 'string' && t.trim() ? t.trim().slice(0, 180) : 'Подготовка видео';
    }
    function mount(q, before) {
      if (!same(q)) return;
      var roots = stockRoots();
      if (roots.length !== 1 || before.indexOf(roots[0]) !== -1) return;
      var root = roots[0], content = root.querySelector('.media-loading__content'),
        status = root.querySelector('.media-loading__status');
      // These classes are the modern stock MediaLoading contract in the upstream
      // source. Other loaders are not touched, even if Loading.start is exported.
      if (!content || !status || status.parentNode !== content || !root.querySelector('.media-loading__mark') ||
          !['.media-loading__row--main','.media-loading__row--extra','.media-loading__percent',
            '.media-loading__speed','.media-loading__peers-value','.media-loading__seeds',
            '.media-loading__buffer','.media-loading__eta'].every(function(sel){return !!status.querySelector(sel);}) ||
          !styleReady()) return;
      var intro = el('div','cs-preload-intro'), brand = el('div','cs-preload-brand','CrabServer · предзагрузка'),
        name = el('div','cs-preload-title',title(q.media)), head = el('div','cs-preload-head'),
        stage = el('span','cs-preload-stage','Подключение к раздаче…'), percent = el('strong','cs-preload-percent','—'),
        bar = el('div','cs-preload-bar'), fill = el('span','cs-preload-fill'),
        sub = el('div','cs-preload-hint','Ожидаем фактические данные сервера'),
        hint = el('div','cs-preload-controls-hint','Назад — отменить');
      bar.setAttribute('role','progressbar'); bar.setAttribute('aria-label','Предзагрузка видео');
      bar.setAttribute('aria-valuemin','0'); bar.setAttribute('aria-valuemax','100');
      bar.appendChild(fill); head.appendChild(stage); head.appendChild(percent);
      [brand,name,head,bar,sub].forEach(function(e){intro.appendChild(e);});
      // Commit only after every element is ready; cleanup is possible even if a
      // conflicting client's DOM is changed during the insertion.
      active = {q:q,root:root,status:status,intro:intro,hint:hint,stage:stage,percent:percent,bar:bar,fill:fill,sub:sub};
      content.insertBefore(intro,status); content.appendChild(hint);
      status.classList.add('cs-preload-status-idle'); root.classList.add('cs-preload-visual');
    }
    function update(progress, detail) {
      var a = active;
      if (!a) return;
      if (!doc.body.contains(a.root) || !same(a.q) ||
          !a.root.contains(a.intro) || !a.root.contains(a.status)) { close(); return; }
      // Only a valid stock setProgress() sample based on server byte counts.
      // An old/string-only contract, invalid size, or inconsistent percentage
      // reverts to the original loader; never show our own fictitious sample.
      if (!detail || typeof detail !== 'object' || !safeInteger(detail.preloaded) ||
          !safeInteger(detail.preload_size) || detail.preload_size === 0 ||
          detail.preloaded > detail.preload_size || typeof progress !== 'number' ||
          !Number.isFinite(progress) || progress < 0 || progress > 100) { close(); return; }
      var measured = detail.preloaded * 100 / detail.preload_size;
      if (Math.abs(measured - progress) > .05) { close(); return; }
      var label = Math.round(progress) + '%', width = String(progress) + '%';
      if (a.percent.textContent !== label) a.percent.textContent = label;
      if (a.fill.style.width !== width) a.fill.style.width = width;
      a.bar.setAttribute('aria-valuenow',String(Math.round(progress)));
      a.stage.textContent = 'Заполнение буфера';
      a.sub.textContent = 'Запуск автоматически, когда Lampa завершит предзагрузку';
      a.status.classList.remove('cs-preload-status-idle');
    }
    function safeClose() { try { close(); } catch (_) { active = null; } }
    function bind() {
      if (originals || !L || !doc || !doc.body || typeof URL !== 'function' ||
          !Number.isSafeInteger || !Array.from || !['start','stop','setProgress','setText'].every(function(n){return typeof L[n] === 'function';})) return false;
      originals = {start:L.start,stop:L.stop,setProgress:L.setProgress,setText:L.setText};
      wrappers = {
        start:function() {
          safeClose();
          var q = null, before = null;
          try { q = key(arguments[2]); if(q) before = stockRoots(); } catch (_) { q = null; }
          var result = originals.start.apply(this, arguments);
          if(q) try { mount(q,before); } catch (_) { safeClose(); }
          return result;
        },
        setProgress:function(progress,detail) {
          var result = originals.setProgress.apply(this, arguments);
          try { update(progress,detail); } catch (_) { safeClose(); }
          return result;
        },
        setText:function() {
          var result = originals.setText.apply(this, arguments);
          safeClose(); return result;
        },
        stop:function() {
          safeClose(); return originals.stop.apply(this, arguments);
        }
      };
      try {
        Object.keys(wrappers).forEach(function(n){L[n] = wrappers[n]; if(L[n] !== wrappers[n]) throw Error('loading API not writable');});
        return true;
      } catch (_) {
        Object.keys(wrappers).forEach(function(n){try{if(L[n] === wrappers[n]) L[n] = originals[n];}catch(_e){}});
        originals = null; wrappers = null; return false;
      }
    }
    return {bind:bind};
  }
  function installPreloadVisual() {
    var gate = createFailoverGate().canonical;
    // Use only identity already obtained by the R31 server status check; no
    // request is made just for decoration. Unknown/auth/other server => stock.
    var controller = createPreloadVisual({Loading:Lampa.Loading,document:window.document,active:function(){
      try {
        var url = activeLibraryServer();
        var local = gate(url) || (/^http:\/\/localhost:(\d{1,5})$/.test(url) &&
          +url.split(':').pop() > 0 && +url.split(':').pop() <= 65535 &&
          +url.split(':').pop() !== 8091 && String(+url.split(':').pop()) === url.split(':').pop() ? url : '');
        if (!local || !internalClientEnabled() || String(Lampa.Storage.get('torrserver_auth',false)) === 'true' ||
            current.state !== 'online' || current.kind !== 'CrabServer' || current.url !== url) return '';
        return local;
      } catch (_) { return ''; }
    }});
    controller.bind();
  }

  function ownSettingsGroups() {
    return [
      ['Подключение','crabserver_check_header_run','crabserver_discovery_run','crabserver_discovery_use','crabserver_remote_server_v1',SMART_SERVER,'crabserver_connection_diagnostics'],
      ['Парсеры','crabserver_manage_parsers','crabserver_parser_remote_input','crabserver_parser_auto_r31_button'],
      ['Просмотр','crabserver_open_library',MERGED_MODE_KEY,LIBRARY_BUTTON,QUALITY_KEY,CARD_INFO_KEY,'crabserver_local_mediainfo'],
      ['Дополнительно',FAILOVER_AUTO,'crabserver_playback_diagnostics','crabserver_profile_transfer',PLUGIN_LINK_AUTO]
    ];
  }
  function syncOwnSettingsHeadings(body) {
    try {
      if(!body || body!==settingsBody || !body.querySelectorAll)return;
      var groups=ownSettingsGroups(),rows=body.querySelectorAll('.settings-param[data-name]'),found=[],parent=null,last=-1;
      for(var i=0;i<rows.length;i++){
        var row=rows[i],key=row.getAttribute('data-name');
        for(var g=0;g<groups.length;g++)if(groups[g].indexOf(key)>0){
          if(g<last || parent&&parent!==row.parentNode)return;
          last=g;parent=row.parentNode;(found[g]||(found[g]=[])).push(row);break;
        }
      }
      if(!parent || !found[0] || found[0][0].getAttribute('data-name')!=='crabserver_check_header_run')return;
      var doc=parent.ownerDocument;
      for(var j=0;j<groups.length;j++){
        var list=found[j]||[],heading=body.querySelector('[data-cs-settings-heading="'+j+'"]'),visible=list.some(function(r){
          return !r.hidden&&r.style.display!=='none'&&!r.classList.contains('hide');
        });
        if(heading&&heading._csSettingsHeading!==true)continue;
        if(!list.length){if(heading&&heading.parentNode)heading.parentNode.removeChild(heading);continue;}
        if(!heading){
          heading=doc.createElement('div');heading.className='settings-param-title';
          heading._csSettingsHeading=true;heading.setAttribute('data-cs-settings-heading',String(j));
          heading.setAttribute('role','heading');heading.setAttribute('aria-level','2');
          heading.style.cssText='padding:.35em 2em .6em;margin:1.35em 0 .4em;border-bottom:1px solid rgba(127,127,127,.8)';
          var span=doc.createElement('span');span.textContent=groups[j][0];
          span.style.cssText='color:inherit;font-weight:700;font-size:1.3em;letter-spacing:.075em;text-transform:uppercase';heading.appendChild(span);
        }
        if(heading.nextSibling!==list[0])parent.insertBefore(heading,list[0]);
        heading.hidden=!visible;heading.style.display=visible?'':'none';
      }
    } catch(ignore) {}
  }
  // SettingsApi exposes its component's ordered registration array. Keep other
  // rows at their existing indices and keep each original parameter object.
  function orderOwnSettings() {
    try {
      var api=Lampa.SettingsApi;
      if(typeof api.getParam!=='function')return;
      var rows=api.getParam(COMPONENT);
      if(!Array.isArray(rows)||api.getParam(COMPONENT)!==rows)return;
      var order=[];ownSettingsGroups().forEach(function(group){order=order.concat(group.slice(1));});
      var slots=[],ordered=[],seen=[];
      for(var i=0;i<rows.length;i++){
        var row=rows[i],rank=row&&row.component===COMPONENT&&row.param?order.indexOf(row.param.name):-1;
        if(rank<0)continue;
        if(seen[rank]||!Object.getOwnPropertyDescriptor(rows,String(i)).writable)return;
        seen[rank]=true;slots.push(i);ordered.push({rank:rank,row:row});
      }
      ordered.sort(function(a,b){return a.rank-b.rank;});
      for(var j=0;j<slots.length;j++)rows[slots[j]]=ordered[j].row;
    } catch(ignore) {}
  }
  function init() {
    if (initialized) return;
    initialized = true;
    if (Number(Lampa.Storage.get(BANDWIDTH_KEY, 0)) !== 0) Lampa.Storage.set(BANDWIDTH_KEY, 0);
    // Lampa appends a component without before/after to the settings list.
    Lampa.SettingsApi.addComponent({
      component: COMPONENT,
      name: 'CrabServer / TorrServer',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h2M7 16.5h2"/></svg>'
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_check_header_run',
        type: 'button'
      },
      field: {
        name: 'CrabServer: проверка…',
        description: 'Нажмите для проверки соединения'
      },
      onRender: function (item) {
        detailRow = element(item);
        render();
      },
      onChange: function () {
        check(false);
      }
    });
    try { installRemoteMode(); } catch(ignore) {}
    try { installConnectionDiagnostics(); } catch(ignore) {}
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {name: PLUGIN_LINK_AUTO, type: 'trigger', default: true},
      field: {
        name: 'Автообновление ссылки плагина',
        description: 'При запуске проверяет стабильный выпуск и при необходимости обновляет только эту установленную ссылку. Новый код загрузится при следующем запуске Lampa.'
      },
      onChange: function () { if (pluginLinkApproved()) checkPluginVersion(); }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_discovery_run',
        type: 'button'
      },
      field: {
        name: 'Повторить поиск',
        description: isBrowserTV() ? 'Поиск доступных серверов домашней сети' : 'Проверить сохранённые адреса и домашнюю сеть через CrabServer TV'
      },
      onRender: function (item) {
        searchRow = element(item);
        renderSearchControl();
      },
      onChange: function(){if(!statusAvailable())manualFind();}
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_discovery_use',
        type: 'button'
      },
      field: {
        name: 'Выбрать сервер',
        description: 'Сначала найдите сервер'
      },
      onRender: function (item) {
        applyRow = element(item);
        render();
      },
      onChange: function(){if(!smartChooserHidden())useFound();}
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_open_library',
        type: 'button'
      },
      field: {
        name: 'Моя библиотека CrabServer',
        description: 'Открыть уже добавленные файлы выбранного сервера.'
      },
      onRender:function(item){libraryRow=element(item);render();refreshLibraryPresence();},
      onChange: function () {
        if(libraryPresenceKnown())openLibrary(null);
      }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: LIBRARY_BUTTON,
        type: 'trigger',
        default: true
      },
      field: {
        name: 'Кнопка просмотра в карточке',
        description: 'Показывает кнопку «Смотреть через CrabServer» в карточке фильма или сериала.'
      }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_local_mediainfo',
        type: 'trigger',
        default: true
      },
      field: {
        name: 'MediaInfo в списке файлов',
        description: 'Показывает имеющиеся сведения о видео и дорожках, либо признаки по имени. Без фоновой загрузки.'
      }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: MERGED_MODE_KEY,
        type: 'button'
      },
      field: {
        name: 'Умный поиск раздач',
        description: 'Рекомендует подходящий вариант по измеренной скорости интернета.'
      },
      onRender: function (item) {
        speedRow = element(item);
        renderBandwidth();
      },
      onChange: toggleSmartSearch
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_manage_parsers',
        type: 'button'
      },
      field: {
        name: 'Мои парсеры',
        description: 'Выбрать, проверить и редактировать четыре личных адреса.'
      },
      onRender: function (item) {
        try {
          var el = element(item),
            descr = el && el.querySelector('.settings-param__descr');
          if (descr) descr.textContent = 'Заполнено: ' + USER_PARSER_KEYS.filter(function (k) {
            return !!userParserUrl(Lampa.Storage.get(k, ''));
          }).length + ' из 4 · выбор, проверка и редактирование';
        } catch (e) {}
      },
      onChange: settingsParserMenu
    });
    Lampa.SettingsApi.addParam({
      component:COMPONENT,param:{name:'crabserver_parser_auto_r31_button',type:'button'},
      field:{name:'Автовыбор парсера при подключении',description:'По умолчанию выключен. Штатный поиск Lampa включите один раз самостоятельно.'},
      onRender:function(item){try{var el=element(item),desc=el&&el.querySelector('.settings-param__descr');if(desc)desc.textContent=(autoParserRequested()?'Включён':'Выключен')+' · '+(parserProblem()||'Только личные адреса, без изменения ручного выбора');}catch(ignore){}},
      onChange:toggleAutoParser
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_parser_remote_input',
        type: 'button'
      },
      field: {
        name: 'Настроить парсеры с ПК или телефона',
        description: 'Одна QR-форма для четырёх адресов. Пустые поля не меняются. Одноразовый код и адрес на экране.'
      },
      onChange: remoteParserMenu
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,param:{name:'crabserver_profile_transfer',type:'button'},
      field:{name:'Перенос настроек через QR',description:'Передача оформления и выбранных открытых базовых адресов между устройствами. Без ключей, серверов и плеера.'},
      onChange:profileTransferMenu
    });
    Lampa.SettingsApi.addParam({
      component: 'parser',
      param: {
        name: 'crabserver_native_parser_select',
        type: 'button'
      },
      field: {
        name: 'CrabServer — выбрать парсер',
        description: 'Выбрать вручную или автоматически из личных адресов в настройках CrabServer.'
      },
      onRender: function (item) {
        try {
          var el = element(item),
            slot = String(readParser('parser_use_link', 'one') || 'one'),
            url = userParserUrl(readParser(nativeSlot(slot).url, '')),
            desc = el && el.querySelector('.settings-param__descr');
          if (desc && url) desc.textContent = 'Текущая ссылка: ' + url + ' · сменить';
        } catch (e) {}
      },
      onChange: settingsParserMenu
    });
    if (Lampa.Storage.listener && Lampa.Storage.listener.follow) Lampa.Storage.listener.follow('change',function(e){
      if(e&&/^(torrserver_url|torrserver_url_two|torrserver_use_link|torrserver_auth|internal_torrclient|crabserver_library_button)$/.test(String(e.name||''))){
        invalidateLibraryPresence();render();
        if(libraryRow)refreshLibraryPresence();
      }
      if(e&&e.name==='player_torrent')render();
      if(e && /^(parser_use|parser_torrent_type|internal_torrclient|crabserver_parser_url_[1-4])$/.test(String(e.name||''))){
        parserAutoRevision++;parserAutoLast='';
        if(autoParserRequested())scheduleAutoParser();
      }
    });
    if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
      Lampa.Listener.follow('full', addLibraryButton);
      Lampa.Listener.follow('activity', addParserSwitcher);
      Lampa.Listener.follow('activity', function (e) {
        if (e && (e.type === 'start' || e.type === 'init') && (e.component === 'main' || e.component === 'category')) {
          setTimeout(function () {
            runBandwidthTest(false);
          }, 5000);
          scheduleSelectionRecovery(500);
        }
      });
      Lampa.Listener.follow('activity', updateLibraryEmpty);
      Lampa.Listener.follow('torrent', function (e) {
        try {
          renameLibraryAction(e);
          highlightReleaseQuality(e);
        } catch (ignore) {}
      });
      Lampa.Listener.follow('torrent_file', function (e) {
        try {
          if(e&&(e.type==='list_open'||e.type==='list_close'))oneFileReset();
          localMediaInfo(e);
        } catch (ignore) {}
      });
    }
    if(Lampa.Modal&&Lampa.Modal.listener&&typeof Lampa.Modal.listener.follow==='function'){Lampa.Modal.listener.follow('update',oneFileUpdate);Lampa.Modal.listener.follow('close',oneFileReset);}
    if (Lampa.Settings && Lampa.Settings.listener) {
      Lampa.Settings.listener.follow('open', function (e) {
        var root = element(e.body);
        if(e.name!==COMPONENT){libraryRow=null;diagnosticsRow=null;nativeSmartRow=null;searchRow=null;settingsBody=null;compatibilityRow=null;}
        if (e.name === 'main') {
          detailRow = null;
          applyRow = null;
          placeOwnSettingsRow(root);
          mainRow = root && root.querySelector('[data-component="' + COMPONENT + '"]');
          render();
          check(false);
        } else if (e.name === COMPONENT) {
          settingsBody=root;render();syncOwnSettingsHeadings(root);refreshOwnSettingsFocus();refreshLibraryPresence();
        } else {
          detailRow = null;
          applyRow = null;
        }
      });
      Lampa.Settings.listener.follow('close', function () {
        mainRow = null;
        detailRow = null;
        applyRow = null;
        searchRow = null;
        speedRow = null;
        libraryRow = null;diagnosticsRow = null;nativeSmartRow=null;settingsBody=null;compatibilityRow=null;
        if(settingsFocusTimer!==null){clearTimeout(settingsFocusTimer);settingsFocusTimer=null;}
        if (searchTimer) {
          clearTimeout(searchTimer);
          searchTimer = null;
        }
      });
    }
    try { qualitySettings(); } catch (ignore) {}
    try { cardInfoSettings(); } catch (ignore) {}
    try { installSmartServer(); } catch(ignore) {}
    installR27Failover();
    try { installPlaybackDiagnostics(); } catch (ignore) {}
    try { installPreloadVisual(); } catch (ignore) {}
    orderOwnSettings();
    // Check saved endpoints at startup; one bounded discovery only if none responds.
    check(true, false, true);
    scheduleSelectionRecovery(1200);
    startForegroundSelectionPoll();
    setTimeout(brandInstalledPlugin, 1000);
    setTimeout(checkPluginVersion, 1500);
    installLifecycleRecovery();
    reportLampaOrigin(function (ok) {
      if (!ok && nativeAvailable() && currentWebOrigin()) setTimeout(function () {
        reportLampaOrigin();
      }, 2500);
    });
    if (smartRequested()) setTimeout(function () {
      runBandwidthTest(false);
    }, 5000);
  }
  // R36 candidate: one event-bound revalidation of the selected private endpoint.
  // Network metadata is only a wake hint, not proof of a different WLAN.
  var lifecycleRecovery=null, lifecycleLast=-1;
  function lifecycleIdle(){
    try{return !!(window.document&&!window.document.hidden&&Lampa.Player&&typeof Lampa.Player.opened==='function'&&!Lampa.Player.opened())&&
      (Lampa.Platform&&Lampa.Platform.is('android')||isBrowserTV())&&
      !(window.navigator&&window.navigator.onLine===false); }catch(ignore){return false;}
  }
  function cancelLifecycleRecovery(){
    var job=lifecycleRecovery;lifecycleRecovery=null;
    if(!job)return;clearTimeout(job.timer);clearTimeout(job.watchdog);
    if(job.controller)try{job.controller.abort();}catch(ignore){}
  }
  function scheduleLifecycleRecovery(){
    if(remoteModeBlocks())return;
    if(!lifecycleIdle()||lifecycleRecovery||typeof fetch!=='function'||typeof AbortController!=='function'||typeof TextDecoder!=='function')return;
    var now=Date.now(),url=connectionSelectedAddress();
    if(!url||smartServerConfig().auth||lifecycleLast>=0&&now>=lifecycleLast&&now-lifecycleLast<10000)return;
    lifecycleLast=now;
    var job={url:url,signature:selectionSignature(),revision:scopeRevision,attempt:0,deadline:now+7000,timer:null,watchdog:null,controller:null};
    lifecycleRecovery=job;
    function valid(){return lifecycleRecovery===job&&lifecycleIdle()&&job.revision===scopeRevision&&job.signature===selectionSignature()&&job.url===connectionSelectedAddress();}
    function finish(r){
      if(!valid()){if(lifecycleRecovery===job)cancelLifecycleRecovery();return;}
      var response=r&&r.kind==='response'&&r.url===job.url+'/echo'&&!r.redirected;
      var status=response?Number(r.status):0,identity=status===200&&typeof r.body==='string'?identify(r.body.trim()):null;
      if(!identity&&(!r||r.kind==='no-response')&&job.attempt<2&&Date.now()+1500<job.deadline){job.timer=setTimeout(next,1500);return;}
      cancelLifecycleRecovery();
      compatibilityObserve(status,!!response);
      if(identity){
        recordServer({kind:identity.kind,url:job.url,detail:identity.detail});
        current={state:'online',kind:identity.kind,url:job.url,detail:identity.detail};
        supportJournalConnection('online',identity.kind);render();
      }else{
        // Never infer that a different server, router or player caused the failure.
        parserAutoLast='';parserAutoRevision++;smartServerVerifiedSig='';invalidateLibraryPresence();
        current={state:'offline',lifecycleUnconfirmed:true,kind:'',url:job.url,detail:status?'Ответ HTTP '+status+'; доступ к выбранному серверу из Lampa не подтверждён':'Ответ выбранного сервера из Lampa не подтверждён'};
        supportJournalConnection('offline','');render();
      }
    }
    function next(){
      if(!valid()||Date.now()>=job.deadline){if(lifecycleRecovery===job)cancelLifecycleRecovery();return;}
      // Do not race another status/discovery operation or explicit diagnosis.
      if(busy||selectionBusy||connectionDiagnostic){cancelLifecycleRecovery();return;}
      job.attempt++;job.controller=new AbortController();var settled=false;
      function complete(r){if(settled)return;settled=true;clearTimeout(job.watchdog);job.watchdog=null;finish(r);}
      job.watchdog=setTimeout(function(){job.controller.abort();complete({kind:'no-response'});},2100);
      try{boundedRequest(job.url+'/echo','GET',null,256,job.controller.signal).then(complete,function(){complete({kind:'no-response'});});}catch(ignore){complete({kind:'no-response'});}
    }
    job.timer=setTimeout(next,500);
  }
  function installLifecycleRecovery(){
    var doc=window.document;
    if(doc&&doc.addEventListener)doc.addEventListener('visibilitychange',function(){
      if(doc.hidden){cancelLifecycleRecovery();cancelSelectionRecovery();invalidateLibraryPresence();}
      else{scheduleLifecycleRecovery();scheduleSelectionRecovery(1200,true);}
    });
    if(window.addEventListener){
      window.addEventListener('online',function(){scheduleLifecycleRecovery();scheduleSelectionRecovery(1200,true);});
      window.addEventListener('offline',function(){cancelLifecycleRecovery();cancelSelectionRecovery();lifecycleLast=-1;});
      window.addEventListener('pageshow',function(e){if(e&&e.persisted)scheduleLifecycleRecovery();});
      window.addEventListener('pagehide',cancelLifecycleRecovery);
    }
    try{var connection=window.navigator&&window.navigator.connection;if(connection&&typeof connection.addEventListener==='function')connection.addEventListener('change',scheduleLifecycleRecovery);}catch(ignore){}
    if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){if(e&&/^(torrserver_url|torrserver_url_two|torrserver_use_link|torrserver_auth|player_torrent|internal_torrclient)$/.test(String(e.name||'')))cancelLifecycleRecovery();});
    if(Lampa.Settings&&Lampa.Settings.listener&&Lampa.Settings.listener.follow)Lampa.Settings.listener.follow('close',cancelLifecycleRecovery);
    if(Lampa.Player&&Lampa.Player.listener&&Lampa.Player.listener.follow)['create','start','ready','external','destroy','close'].forEach(function(e){Lampa.Player.listener.follow(e,cancelLifecycleRecovery);});
  }
  // R35: one explicitly requested, read-only browser check of the selected
  // local server. No discovery, alternate slot, credential or parser request.
  var connectionDiagnostic=null;
  function connectionSelectedAddress(){
    var selected=activeLibraryServer();
    if(!selected)return '';
    try{var u=new URL(selected);return u.origin===selected&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?selected:'';}catch(ignore){return '';}
  }
  function connectionSnapshot(){
    var config=smartServerConfig(),raw=config[config.slot],url=connectionSelectedAddress(),origin=currentWebOrigin(),player='',client='unknown',parser='unknown',profiles=[],active='',recent=0,ok=0,failed=0,parserOn=false,activeKnown=false,activeHealth='unverified';
    try{player=String(readParser('player_torrent','')||Lampa.Storage.get('player_torrent','')||'');}catch(ignore){}
    try{client=String(readParser('internal_torrclient',''))==='true'?'on':String(readParser('internal_torrclient',''))==='false'?'off':'unknown';}catch(ignore){}
    try{
      parserOn=String(readParser('parser_use',false))==='true';
      parser=parserEnabled()?'on':parserOn?'incompatible':'off';
      profiles=savedUserParserProfiles();
      active=userParserUrl(readParser(nativeSlot(String(readParser('parser_use_link','one')||'one')==='two'?'two':'one').url,''));
      activeKnown=!!active;
      profiles.forEach(function(p){var h=parserHealth[p.url],age=h?Date.now()-h.at:-1;if(h&&h.scope===scopeRevision&&age>=0&&age<=60000){recent++;if(h.ok)ok++;else failed++;if(p.url===active)activeHealth=h.ok?'verified':'not-confirmed';}});
    }catch(ignore){}
    return {url:url,selected:!!raw,scope:scopeRevision,signature:JSON.stringify([config,origin,player,client,parser,profiles.map(function(p){return p.url;}),active]),
      origin:origin,player:player==='inner'?'inner':player?'other':'unknown',client:client,auth:config.auth,parser:parser,
      parserCount:profiles.length,parserRecent:recent,parserOK:ok,parserFailed:failed,activeKnown:activeKnown,activeHealth:activeHealth};
  }
  function connectionSame(s){try{var next=connectionSnapshot();return s.scope===next.scope&&s.signature===next.signature&&s.url===next.url;}catch(ignore){return false;}}
  function connectionResult(s,r){
    var outcome='unknown',server='Ответ не подтверждён',advice='Повторите проверку, убедитесь, что CrabServer запущен, а устройства находятся в одной домашней сети.',http=0,identity=null;
    if(!s.url){outcome=s.selected?'unsupported-address':'no-selection';server=s.selected?'Адрес не является поддерживаемым локальным адресом':'Сервер не выбран';advice='Откройте «Выбрать сервер». Проверяются только выбранные локальные адреса, без поиска по сети.';}
    else if(r&&r.kind==='unsupported'){outcome='unsupported-client';server='В этом клиенте нет нужного API браузерной проверки';advice='Используйте обычный статус CrabServer и проверьте соединение на другом поддерживаемом клиенте.';}
    else if(r&&r.kind==='response'&&r.url===s.url+'/echo'&&!r.redirected&&Number.isInteger(r.status)&&r.status>=100&&r.status<=599){
      http=r.status;
      if(http===200&&typeof r.body==='string')identity=identify(r.body.trim());
      if(identity){outcome='verified';server=identity.kind+' ответил на /echo (HTTP 200)';advice='Выбранный сервер отвечает. Это не проверка потока видео или источников.';}
      else if(http===200){outcome='unknown-response';server='Получен HTTP 200, но тип сервера не подтверждён';advice='Проверьте, что выбран адрес именно CrabServer или TorrServer.';}
      else if(http===401||http===403){outcome='access-denied';server='HTTP '+http+' — сервер ответил, доступ не подтверждён';advice='Проверьте разрешённый сайт Lampa и настройки доступа в CrabServer. Не отключайте защиту.';}
      else {outcome='http-error';server='HTTP '+http+' — получен ответ, проверка сервера не прошла';advice='Проверьте выбранный адрес и состояние сервера. HTTP-ответ не доказывает конкретную причину сбоя.';}
    }else if(r&&r.kind==='no-response'){
      outcome='no-response';server='Браузер не предоставил ответа';advice='Возможны недоступность сервера, ошибка сети, TLS или ограничение браузера (CORS). Точная причина не установлена.';
    }else {outcome='unknown-response';server='Ответ не удалось проверить';advice='Проверьте выбранный адрес. Ответ не распознан или не соответствует безопасному формату; точная причина не установлена.';}
    var origin=s.origin?/^https:/i.test(s.origin)?'Сайт Lampa использует HTTPS':'Сайт Lampa использует HTTP':'Встроенный клиент или неизвестный origin';
    if(outcome==='verified')origin+=' · /echo доступен из этого клиента. Другие API и воспроизведение не проверялись.';
    else if(http)origin+=' · HTTP-ответ доступен, совместимость других API не подтверждена.';
    else if(s.url)origin+=' · доступ из Lampa не подтверждён.';
    if(s.url&&/^https:/i.test(s.origin)&&/^http:/i.test(s.url)&&outcome!=='verified')origin+=' HTTPS→HTTP может ограничиваться браузером; это не подтверждённая причина.';
    if(s.url&&/^https?:\/\/(?:[a-z0-9-]+\.)*bylampa\.online\.?(?::[0-9]+)?$/i.test(s.origin)&&outcome!=='verified')advice+=' Для этого сайта проверьте совместимость с защитой CrabServer; защиту не отключайте.';
    if(s.auth)origin+=' Авторизация включена; эта проверка не отправляет логин или пароль.';
    try{if(typeof navigator!=='undefined'&&navigator.onLine===false)origin+=' Браузер сообщил, что он не в сети (не доказательство сбоя сервера).';}catch(ignore){}
    var player=s.player==='inner'?'Встроенный плеер Lampa':s.player==='other'?'Внешний или другой плеер':'Тип плеера не определён';
    player+=' · встроенный клиент торрентов: '+(s.client==='on'?'включён':s.client==='off'?'выключен':'не определён')+'. Ничего не изменено.';
    var parser=s.parser==='on'?'Парсер включён':s.parser==='off'?'Парсер выключен':s.parser==='incompatible'?'Текущая конфигурация не поддерживает проверку':'Состояние не определено';
    parser+=' · личных адресов: '+s.parserCount+'. '+(s.activeKnown?'Выбран адрес.':'Выбранный адрес не подтверждён.');
    parser+=' Последняя проверка (до 60 с): '+(s.parserRecent?'доступно '+s.parserOK+', ответ не подтверждён '+s.parserFailed:'не проверено')+'.';
    if(s.activeKnown)parser+=' Выбранный адрес: '+(s.activeHealth==='verified'?'последняя проверка успешна':s.activeHealth==='not-confirmed'?'последний ответ не подтверждён':'не проверено')+'.';
    parser+=' Для новой проверки откройте «Мои парсеры» → «Проверить доступность». Здесь запросов к парсерам нет.';
    return {outcome:outcome,rows:[{title:'Сервер',value:server},{title:'Доступ из Lampa',value:origin},{title:'Плеер',value:player},{title:'Парсеры',value:parser},{title:'Что проверить',value:advice}]};
  }
  function connectionAbort(reason){
    var t=connectionDiagnostic;if(!t)return;
    connectionDiagnostic=null;t.cancelled=true;
    if(t.timer!==null){clearTimeout(t.timer);t.timer=null;}if(t.controller)try{t.controller.abort();}catch(ignore){}
    if(reason)try{t.status.text('Проверка отменена: '+reason+'. Откройте заново.');t.body.empty();}catch(ignore){}
  }
  function connectionIdle(){try{return !(window.document&&window.document.hidden)&&!(Lampa.Player&&typeof Lampa.Player.opened==='function'&&Lampa.Player.opened());}catch(ignore){return false;}}
  function openConnectionDiagnostics(cached){
    if(remoteModeBlocks()){remoteMenu();return;}
    if(!connectionIdle()||!Lampa.Modal||typeof Lampa.Modal.open!=='function'||typeof Lampa.Modal.close!=='function'||typeof window.$!=='function')return;
    if(connectionDiagnostic)return;
    var s=connectionSnapshot(),last=cached&&cached.snapshot&&cached.result&&connectionSame(cached.snapshot)?cached.result:null,box=window.$('<div style="line-height:1.45;word-break:break-word"></div>'),status=window.$('<div style="font-weight:bold;padding:.4em 0"></div>'),body=window.$('<div></div>');
    box.append(status).append(body);status.text('Проверяем выбранный сервер…');
    var t={snapshot:s,controller:null,timer:null,cancelled:false,pending:true,status:status,body:body,result:null},closed=false;
    connectionDiagnostic=t;
    function close(){if(closed)return false;closed=true;if(connectionDiagnostic===t)connectionAbort();Lampa.Modal.close();returnToSettings();return true;}
    function visible(){try{var n=element(box);return (!n||typeof n.isConnected!=='boolean'||n.isConnected)&&(!Lampa.Modal.opened||Lampa.Modal.opened());}catch(ignore){return false;}}
    function finish(r){
      if(!t.pending||connectionDiagnostic!==t||t.cancelled||!connectionIdle()||!visible()||!connectionSame(s)){if(connectionDiagnostic===t)connectionAbort('состояние изменилось');return;}
      t.pending=false;if(t.timer!==null){clearTimeout(t.timer);t.timer=null;}
      // Parser data is recent stored evidence, not a new check; refresh only
      // these display fields at completion. No URL/credential/body in the UI.
      var out=connectionResult(connectionSnapshot(),r);renderResult(out,false);
      if(s.url)compatibilityObserve(r&&r.status,r&&r.kind==='response'&&r.url===s.url+'/echo'&&!r.redirected);
      if(typeof supportJournalRecord==='function')try{supportJournalRecord(out.outcome==='verified'?'connection_check_ok':out.outcome==='access-denied'?'connection_check_auth':'connection_check_unconfirmed');}catch(ignore){}
    }
    function renderResult(out,history){
      t.result=out;status.text(history?'Последняя проверка (повтор не выполнялся)':'Проверка завершена');
      out.rows.forEach(function(item){var row=window.$('<div style="padding:.45em 0;border-bottom:1px solid rgba(255,255,255,.1)"><div style="font-weight:bold"></div><div style="opacity:.85"></div></div>');row.children().eq(0).text(item.title);row.children().eq(1).text(item.value);body.append(row);});
    }
    var buttons=[{name:'Закрыть',onSelect:close}];
    if(typeof openSupportJournal==='function')buttons.push({name:'Журнал и отчёт',onSelect:function(){var result=!t.cancelled&&!t.pending?t.result:null;if(close())openSupportJournal(function(){if(result&&connectionIdle()&&connectionSame(s))openConnectionDiagnostics({snapshot:s,result:result});else returnToSettings();});}});
    try{Lampa.Modal.open({title:'Диагностика подключения',html:box,size:'medium',align:'center',onBack:close,buttons:buttons});}catch(ignore){connectionAbort();return;}
    if(last){t.pending=false;renderResult(last,true);return;}
    if(!s.url){finish(null);return;}
    if(typeof AbortController!=='function'||typeof TextDecoder!=='function'||typeof fetch!=='function'){finish({kind:'unsupported'});return;}
    try{
      t.controller=new AbortController();
      t.timer=setTimeout(function(){if(t.pending&&!t.cancelled){t.controller.abort();finish({kind:'no-response'});}},2100);
      boundedRequest(s.url+'/echo','GET',null,256,t.controller.signal).then(finish,function(){finish({kind:'no-response'});});
    }catch(ignore){finish({kind:'no-response'});}
  }
  // R36 candidate: passive compatibility guidance in the existing diagnostics
  // row. No install-age inference, prompt, version guess, storage or new request.
  var compatibilityRow=null, compatibilityStatus=0, compatibilitySelection=null;
  var compatibilityDescription='Проверить выбранный сервер, доступ из Lampa, плеер и состояние парсеров. Без изменения настроек.';
  function compatibilityHint(){
    if(typeof fetch!=='function'||typeof AbortController!=='function'||typeof TextDecoder!=='function'||typeof URL!=='function')
      return 'Браузерная проверка недоступна: в клиенте нет нужных API. Проверьте обновления Lampa или системного WebView.';
    if(compatibilitySelection!==null&&compatibilitySelection!==selectionSignature())return '';
    if(compatibilityStatus===401)return 'При проверке выбранного адреса получен HTTP 401. Проверьте параметры доступа к серверу.';
    if(compatibilityStatus===403)return 'При проверке выбранного адреса получен HTTP 403. Проверьте разрешение доступа из Lampa; не отключайте защиту.';
    if(compatibilityStatus===404)return 'При проверке выбранного адреса получен HTTP 404. Проверьте адрес и порт сервера.';
    if(compatibilityStatus===429)return 'При проверке выбранного адреса получен HTTP 429. Повторите проверку позже.';
    if(compatibilityStatus>=500&&compatibilityStatus<=599)return 'При проверке выбранного адреса получен HTTP '+compatibilityStatus+'. Проверьте состояние сервера и повторите диагностику.';
    if(compatibilityStatus>=400&&compatibilityStatus<=499)return 'При проверке выбранного адреса получен HTTP '+compatibilityStatus+'. Откройте диагностику подключения.';
    return '';
  }
  function renderCompatibilityHint(){
    try{var row=compatibilityRow&&compatibilityRow.querySelector('.settings-param__descr');if(!row)return;
      var hint=compatibilityHint(),text=hint||compatibilityDescription;if(row.textContent!==text)row.textContent=text;
    }catch(ignore){}
  }
  function compatibilityObserve(status, confirmed){
    compatibilityStatus=confirmed&&typeof status==='number'&&isFinite(status)&&Math.floor(status)===status&&status>=400&&status<=599?status:0;
    compatibilitySelection=compatibilityStatus?selectionSignature():null;
    renderCompatibilityHint();
  }
  function compatibilityReset(){compatibilityObserve(0,false);}
  function installConnectionDiagnostics(){
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:'crabserver_connection_diagnostics',type:'button'},
      field:{name:'Диагностика подключения',description:compatibilityDescription},onRender:function(item){compatibilityRow=element(item);renderCompatibilityHint();},onChange:openConnectionDiagnostics});
    if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){if(e&&/^(torrserver_url|torrserver_url_two|torrserver_use_link|torrserver_auth)$/.test(String(e.name||'')))compatibilityReset();});
    function cancel(){connectionAbort('состояние изменилось');}
    if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){if(e&&/^(torrserver_url|torrserver_url_two|torrserver_use_link|torrserver_auth|internal_torrclient|player_torrent|parser_use|parser_torrent_type|parser_use_link|jackett_url|jackett_url_two|crabserver_parser_url_[1-4])$/.test(String(e.name||'')))cancel();});
    if(Lampa.Settings&&Lampa.Settings.listener&&Lampa.Settings.listener.follow){Lampa.Settings.listener.follow('close',cancel);Lampa.Settings.listener.follow('open',cancel);}
    if(Lampa.Listener&&Lampa.Listener.follow)Lampa.Listener.follow('activity',function(e){if(e&&(e.type==='start'||e.type==='init'))cancel();});
    if(Lampa.Player&&Lampa.Player.listener&&Lampa.Player.listener.follow)['create','start','ready','external','close','destroy'].forEach(function(e){Lampa.Player.listener.follow(e,cancel);});
    if(Lampa.Modal&&Lampa.Modal.listener&&Lampa.Modal.listener.follow)Lampa.Modal.listener.follow('close',cancel);
    if(window.document&&window.document.addEventListener)window.document.addEventListener('visibilitychange',function(){if(window.document.hidden)cancel();});
    if(window.addEventListener){window.addEventListener('offline',cancel);window.addEventListener('online',cancel);}
  }
  var started = false,
    listenerAdded = false,
    attempts = 0,
    retryTimer;
  function tryStart(readySignal) {
    if (started) return;
    if (typeof Lampa !== 'undefined' && Lampa.Listener && !listenerAdded) {
      listenerAdded = true;
      try {
        Lampa.Listener.follow('app', function (e) {
          if (e.type === 'ready') tryStart(true);
        });
      } catch (e) {}
    }
    var available = typeof Lampa !== 'undefined' && Lampa.Storage && typeof Lampa.Storage.get === 'function' && Lampa.SettingsApi && typeof Lampa.SettingsApi.addComponent === 'function' && typeof Lampa.SettingsApi.addParam === 'function';
    // Some builds load plugins after the ready event, without window.appready.
    // Once APIs have been present for a short period, register anyway.
    if (available && (window.appready || readySignal || attempts >= 4)) {
      started = true;
      if (retryTimer) clearTimeout(retryTimer);
      try {
        init();
      } catch (error) {
        if (typeof console !== 'undefined' && console.error) console.error(error);
      }
    } else if (attempts < 40) {
      attempts++;
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(function () {
        tryStart(false);
      }, 500);
    } else {
      started = true;
      if (typeof console !== 'undefined' && console.warn) console.warn('CrabServer: SettingsApi недоступен. Проверьте обновления клиента Lampa; меню плагина зарегистрировать не удалось.');
    }
  }
  tryStart(false);
})();
/* Статус CrabServer/TorrServer в самом низу настроек Lampa */
(function () {
  'use strict';

  // The old filename and guard keep existing installation URLs compatible.
  if (window.crabserver_settings_loaded) return;
  window.crabserver_settings_loaded = true;
  var COMPONENT = 'crabserver_settings_status';
  var AUTO = 'crabserver_discovery_auto';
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
  var current = {
    state: 'checking',
    kind: '',
    url: '',
    detail: ''
  };
  function normalize(url) {
    url = String(url || '').replace(/^\s+|\s+$/g, '').replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) url = 'http://' + url;
    // Do not send requests to other protocols or embedded credentials.
    return /^https?:\/\/[^\s/@?#]+(?:\/[^\s?#]*)?$/i.test(url) ? url : '';
  }
  function addresses() {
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
  function autoEnabled() {
    return String(Lampa.Storage.get(AUTO, false)) === 'true';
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
  function readAppSelection(done) {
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
          finish(parseSelection(JSON.parse(response.body)));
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
    var slot = selectionSlot(selection),
      key = slot === 'two' ? 'torrserver_url_two' : 'torrserver_url',
      old = normalize(Lampa.Storage.get(key, ''));
    if (old !== selection.url) {
      var previous = Lampa.Storage.get(SELECTION_SLOT, null);
      var backup = previous && previous.slot === slot && previous.url === old ? previous.previous : old;
      Lampa.Storage.set(SELECTION_SLOT, {
        slot: slot,
        url: selection.url,
        previous: backup || ''
      });
      Lampa.Storage.set(key, selection.url);
    }
    Lampa.Storage.set('torrserver_use_link', slot);
    Lampa.Storage.set(SELECTION_LAST, {
      revision: selection.revision,
      url: selection.url
    });
    activateInternalClient(selection.kind, selection.url);
    libraryNotice('Выбран в CrabServer TV: ' + selection.url);
    return true;
  }
  function syncAppSelection() {
    if (selectionBusy || !canSyncSelection()) return;
    selectionBusy = true;
    readAppSelection(function (selection) {
      if (!selection || !canSyncSelection() || selectionHandled(selection)) {
        selectionBusy = false;
        return;
      }
      var previous = activeLibraryServer(),
        revision = scopeRevision;
      // Exact read-only WebView probe is required even after native discovery.
      probe(selection.url, function (result) {
        selectionBusy = false;
        if (!result || result.kind !== selection.kind || !canSyncSelection() || revision !== scopeRevision || previous !== activeLibraryServer()) return;
        if (commitAppSelection(selection)) check(false);
      });
    });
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
    return {readManifest:readManifest, migrate:migrate, own:own,
      manifest:manifest, artifactVersion:artifactVersion, pin:pin,
      chooseArtifact:chooseArtifact};
  }

  var PLUGIN_RELEASE_CODE = 32,
    PLUGIN_LINK_AUTO = 'crabserver_plugin_auto_link';
  var pluginVersionBusy = false;
  function pluginLinkApproved() {
    try { return String(Lampa.Storage.get(PLUGIN_LINK_AUTO, false)) === 'true'; }
    catch (ignore) { return false; }
  }
  // Bounded unauthenticated read of fixed project-owned HTTPS URLs only.
  // Never create a script element or evaluate downloaded bytes.
  function readPluginPublicText(url, max) {
    var abort = new AbortController(), timer;
    function consume() {
      return fetch(url, {method:'GET',mode:'cors',credentials:'omit',
        cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:abort.signal})
      .then(async function (res) {
        if (!res || res.status !== 200 || res.redirected !== false || res.url !== url ||
            !res.body || typeof res.body.getReader !== 'function') return null;
        var length = res.headers && res.headers.get('content-length');
        if (length && (/^\d+$/.test(length) && +length > max)) {
          abort.abort(); return null;
        }
        var reader = res.body.getReader(),
          decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),
          text = '', total = 0;
        while (true) {
          var chunk = await reader.read();
          if (chunk.done) break;
          total += chunk.value.byteLength;
          if (total > max) { abort.abort(); return null; }
          text += decoder.decode(chunk.value, {stream:true});
        }
        return text + decoder.decode();
      });
    }
    var timeout = new Promise(function (resolve) {
      timer = setTimeout(function () { abort.abort(); resolve(null); }, max <= 2048 ? 4000 : 7000);
    });
    return Promise.race([Promise.resolve().then(consume).catch(function () { return null; }),timeout])
      .then(function (value) { clearTimeout(timer); return value; },
        function () { clearTimeout(timer); return null; });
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
    if (!item.configured || String(Lampa.Storage.get('torrserver_auth', false)) !== 'true') return '';
    var pair = Lampa.Storage.get('torrserver_login', '') + ':' + Lampa.Storage.get('torrserver_password', '');
    return 'Basic ' + btoa(unescape(encodeURIComponent(pair)));
  }
  function browserEcho(item, done) {
    var xhr,
      finished = false;
    function end(status, text) {
      if (finished) return;
      finished = true;
      done(status, String(text || '').replace(/^\s+|\s+$/g, ''));
    }
    try {
      xhr = new XMLHttpRequest();
      xhr.open('GET', item.url + '/echo', true);
      xhr.timeout = 7000;
      // Do not send stored credentials to an inferred, unconfigured address.
      var auth = configuredAuth(item);
      if (auth) xhr.setRequestHeader('Authorization', auth);
      xhr.onload = function () {
        end(xhr.status, xhr.responseText);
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
    if (!nativeAvailable()) {
      browserEcho(item, done);
      return;
    }
    var finished = false,
      timer,
      url = item.url + '/echo',
      headers = {};
    function finish(status, text, fallback) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (fallback) browserEcho(item, done);else done(status, String(text || '').replace(/^\s+|\s+$/g, ''));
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
        finish(200, res.body, false);
      }, function (err) {
        var status = Number(err && (err.status || err.code));
        if (status >= 400 && status <= 599) finish(status, '', false);else finish(0, '', true);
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
    return (current.kind || 'CrabServer / TorrServer') + ': ' + (current.state === 'online' ? 'доступен' : current.state === 'found' ? 'найден — подключить' : current.state === 'scanning' ? 'поиск в сети…' : current.state === 'auth' ? 'нужна авторизация' : current.state === 'offline' ? 'нет связи' : 'проверка…');
  }
  function color() {
    return current.state === 'online' ? '#25c768' : current.state === 'found' || current.state === 'scanning' ? '#e5b34d' : current.state === 'auth' ? '#e5b34d' : current.state === 'offline' ? '#ed4545' : '';
  }
  function recordServer(result) {
    if (!result || !result.url) return;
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
  function renderSearchControl() {
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }
    if (!searchRow || !searchRow.querySelector) return;
    var name = searchRow.querySelector('.settings-param__name'),
      remaining = searchRemaining();
    if (name) {
      name.textContent = 'Найти сервер сейчас';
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
    return {
      name: (status.kind || 'CrabServer') + ': ' + (status.state === 'online' || status.state === 'found' ? 'доступен' : status.state === 'offline' ? 'недоступен' : status.state === 'auth' ? 'нужна авторизация' : 'проверка…'),
      description: (status.url ? status.url : '') + (status.state === 'found' ? ' · ещё не выбран' : '') + (status.state === 'offline' && status.detail ? ' · ' + status.detail : '')
    };
  }
  function render() {
    renderSearchControl();
    if (mainRow) {
      var mainName = mainRow.querySelector('.settings-folder__name');
      if (mainName) {
        mainName.textContent = label();
        mainName.style.color = color();
      }
    }
    if (applyRow) {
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
  function show(state, kind, url, detail) {
    if(state==='offline'||state==='auth'){parserAutoLast='';parserAutoRevision++;}
    current = {
      state: state,
      kind: kind || '',
      url: url || '',
      detail: detail || ''
    };
    render();
    if (state==='online' && kind==='CrabServer' && url===activeLibraryServer()) scheduleAutoParser();
  }
  function check(allowScan, manual, startup) {
    if (busy) return;
    if (isBrowserTV() && !autoEnabled() && !manual) allowScan=false;
    if (allowScan && searchRemaining()) {
      if (!startup) return;
      allowScan = false;
    }
    if (allowScan) markSearchStarted();
    busy = true;
    found = null;
    show('checking');
    var list = addresses(),
      i = 0,
      auth = null;
    function fail(detail) {
      busy = false;
      if (auth) show('auth', '', auth, detail || '');else show('offline', '', '', detail || '');
    }
    function remember(result) {
      if (result) {
        found = result;
        recordServer(result);
        Lampa.Storage.set(LAST, result.url);
        busy = false;
        show('found', result.kind, result.url, result.detail);
      }
    }
    function fallback() {
      if (!autoEnabled() && !manual || !allowScan || !nativeAvailable()) {
        if (allowScan && (autoEnabled() || manual) && isBrowserTV()) {
          var tvRevision=scopeRevision,tvResults=[];
          show('scanning','','','Поиск в домашней сети');
          scanCancel=scanBrowserTV(list.map(function(x){return x.url;}),function(r){tvResults.push(r);recordServer(r);},function(reason){
            scanCancel=null;
            if(tvRevision!==scopeRevision || reason==='cancelled'){fail('Поиск отменён');return;}
            if(tvResults.length){remember(tvResults[0]);return;}
            if(reason==='unavailable'){Lampa.Storage.set(SEARCH_AT,0);renderSearchControl();}
            fail(tvFallbackNote(reason)+'. Нажмите «Найти сервер сейчас», чтобы указать IP.');
          });
        } else browserFallback();
        return;
      }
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
      getEcho(item, function (status, text) {
        var identity = status === 200 && identify(text);
        if (identity) {
          busy = false;
          recordServer({
            kind: identity.kind,
            url: item.url,
            detail: identity.detail
          });
          if (!item.configured) {
            found = {
              kind: identity.kind,
              url: item.url,
              detail: identity.detail
            };
            show('found', identity.kind, item.url, identity.detail);
          } else {
            show('online', identity.kind, item.url, identity.detail);
            if (startup && item.url === activeLibraryServer()) activateInternalClient(identity.kind, item.url);
          }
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
    if (busy || searchRemaining()) return;
    markSearchStarted();
    busy = true;
    found = null;
    servers = [];
    var list = addresses(),
      i = 0,
      primaryOnline = null;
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
      getEcho(item, function (status, text) {
        if (!alive()) return;
        var identity = status === 200 && identify(text);
        if (identity) {
          var result = {
            kind: identity.kind,
            url: item.url,
            detail: identity.detail
          };
          recordServer(result);
          if (!primaryOnline && item.configured) primaryOnline = result;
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
        var origin = currentWebOrigin();
        if (/^https?:\/\/(?:[a-z0-9-]+\.)*bylampa\.online\.?(?::[0-9]+)?$/i.test(origin)) Lampa.Noty.show('Домен byLampa блокируется встроенным WAF CrabServer 0.4.0. Для прямого режима выберите поддерживаемый источник Lampa.');else Lampa.Noty.show('CrabServer отвечает, но WebView не прошёл проверку. Разрешите точный адрес Lampa в CrabServer TV.');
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
    if (busy || !candidate) return;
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
            subtitle: escapeText(item.detail || ''),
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

  // The card shortcut opens only the user's already-populated local library.
  // It never searches the film title, adds a torrent or requests an external provider.
  function activeLibraryServer() {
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
      if (/^https?:\/\/(?:[a-z0-9-]+\.)*bylampa\.online\.?(?::[0-9]+)?$/i.test(currentWebOrigin())) libraryNotice('Проверьте WAF CrabServer: ядро 0.4.0 блокирует домен byLampa.');else libraryNotice('CrabServer недоступен из Lampa. Проверьте адрес и разрешение доступа');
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
        if (typeof onVerified === 'function') {
          onVerified();
          return;
        }
        if (Lampa.Router && typeof Lampa.Router.call === 'function') Lampa.Router.call('mytorrents', {
          title: 'Моя библиотека CrabServer'
        });else Lampa.Activity.push({
          url: '',
          title: 'Моя библиотека CrabServer',
          component: 'mytorrents',
          page: 1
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
      done(null);
      return;
    }
    var endpoint = 'http://127.0.0.1:8091' + path,
      ended = false,
      req,
      timer;
    function finish(body) {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      if (req && req.clear) req.clear();
      done(body);
    }
    timer = setTimeout(function () {
      finish(null);
    }, 2500);
    try {
      req = new Lampa.Reguest();
      req.timeout(1800);
      req.native(endpoint, function (res) {
        try {
          if (typeof res === 'string') res = JSON.parse(res);
          if (!res || res.currentUrl !== endpoint || typeof res.body !== 'string' || res.body.length > 4096) return finish(null);
          finish(JSON.parse(res.body));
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
        timeout: 1800,
        headers: {}
      });
    } catch (e) {
      finish(null);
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
  function remoteParserMenu() {
    if (!nativeAvailable() || !Lampa.Modal || typeof Lampa.Modal.open !== 'function' || !Lampa.Select || typeof window.$ !== 'function') {
      libraryNotice('Для ввода с ПК требуется CrabServer TV и Android-клиент Lampa. Обновите приложение до версии 1.0.2.');
      return;
    }
    if (remotePairBusy) return;
    startRemoteParser(4, function () {
      var items = USER_PARSER_KEYS.map(function (k, i) {
        return {
          title: 'Мой парсер ' + (i + 1),
          subtitle: escapeText(userParserUrl(Lampa.Storage.get(k, '')) || 'Пусто'),
          value: i
        };
      });
      Lampa.Select.show({
        title: 'Ввод по одному (нужен CrabServer TV 0.1.13 для всех четырёх)',
        items: items,
        onBack: function () {
          Lampa.Controller.toggle('settings_component');
        },
        onSelect: function (a) {
          Lampa.Controller.toggle('settings_component');
          if (Number.isInteger(a.value) && a.value >= 0 && a.value < 4) startRemoteParser(a.value);
        }
      });
    });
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
    pairRequest('/pair/start/' + slot, function (raw) {
      session = pairingSession(raw, slot);
      if (!session) {
        if (typeof onUnsupported === 'function') {
          finish();
          onUnsupported();
        } else fail('Запустите CrabServer TV. Нужна домашняя Wi-Fi или Ethernet сеть.');
        return;
      }
      var box = window.$('<div style="text-align:center;line-height:1.6"><div class="cs-pair-qr" style="width:220px;max-width:100%;margin:0 auto;background:white;color:black"></div><div class="cs-pair-address" style="font-size:1.15em;word-break:break-all"></div><div class="cs-pair-code" style="font-size:1.4em;font-weight:bold"></div><div class="cs-pair-state">Откройте адрес на ПК или сканируйте QR телефоном. Введите нужные ссылки.</div><div><span class="cs-pair-ttl"></span> · Только домашняя сеть · Не вводите пароли или ключи.</div></div>');
      var page = session.url + '?code=' + session.code;
      box.find('.cs-pair-ttl').text(session.ttlSeconds === 300 ? '5 минут' : '2 минуты');
      box.find('.cs-pair-address').text(session.url);
      box.find('.cs-pair-code').text('Код: ' + session.code);
      try {
        if (Lampa.Utils && typeof Lampa.Utils.qrcode === 'function') {
          Lampa.Utils.qrcode(page, box.find('.cs-pair-qr'));
          box.find('.cs-pair-qr svg').css({
            width: '100%',
            height: 'auto'
          });
        }
      } catch (e) {}
      modalOpen = true;
      Lampa.Modal.open({
        title: slot === 4 ? 'Ввод с ПК или телефона' : 'Мой парсер ' + (slot + 1) + ' · ПК или телефон',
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
  function parserMenu(movie, card, fromList) {
    if (!Lampa.Select || typeof Lampa.Select.show !== 'function' || !requireInternalClient()) return;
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
    if (!fromList) items.push({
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
    container.append(button);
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
  function localMediaInfo(event) {
    if (String(Lampa.Storage.get('crabserver_local_mediainfo', true)) === 'false' || !event || event.type !== 'render' || !event.element || !event.item) return;
    var el = event.element,
      path = el.path || el.path_human || '';
    if (typeof path !== 'string' || !/\.(mkv|mp4|webm|mov|avi|m4v|ts|m2ts|mpeg|mpg|wmv)$/i.test(path)) return;
    var row = element(event.item);
    if (!row || !row.querySelector || !row.appendChild || row.querySelector('.crab-local-mediainfo')) return;
    var name = path.slice(-512).replace(/_/g, ' '),
      inferred = [],
      observed = [];
    var hints = [[/\b(?:2160p|4k|uhd)\b/i, '2160p/4K'], [/\b1080[pi]\b/i, '1080p/i'], [/\b720p\b/i, '720p'], [/\b(?:hevc|[xh][. ]?265)\b/i, 'HEVC'], [/\b(?:avc|[xh][. ]?264)\b/i, 'AVC'], [/\bav1\b/i, 'AV1'], [/\b(?:hdr10\+?|hdr|hlg)\b/i, 'HDR'], [/\b(?:dolby[ ._-]*vision|dovi|dv)\b/i, 'Dolby Vision']];
    hints.forEach(function (pair) {
      if (pair[0].test(name)) inferred.push(pair[1]);
    });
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
    if (!observed.length && !inferred.length) return;
    var wrap = window.document.createElement('div');
    wrap.className = 'crab-local-mediainfo';
    wrap.style.cssText = 'font-size:.76em;line-height:1.45;margin-top:.35em;opacity:.85;white-space:normal;overflow-wrap:anywhere';
    wrap.textContent = observed.length ? 'MediaInfo: ' + observed.join(' | ') : 'По имени файла: ' + inferred.join(' · ');
    (row.querySelector('.torrent-serial__content') || row).appendChild(wrap);
  }
  // Poster resolution from user-approved release metadata. No media downloads,
  // no third-party defaults, no Parser.get monkey patch and no native setting writes.
  var QUALITY_KEY = 'crabserver_card_quality', qualityRunning = false, qualityObserver, qualityMutation, qualityTimer, qualitySweepTimer, qualityJob,
    qualityCards = [], qualityQueue = [], qualityCache = Object.create(null), qualityOrder = [], qualityRequests = [], qualityDetail = null, qualityScope = '', qualityLast = 0;
  var QUALITY_LIMIT = 12, QUALITY_INTERVAL = 1200, QUALITY_TTL = 30 * 60 * 1000, QUALITY_NEGATIVE = 3 * 60 * 1000, QUALITY_BYTES = 524288;
  function qualityEnabled() { return String(Lampa.Storage.get(QUALITY_KEY, false)) === 'true'; }
  function qualityWords(v) {
    var s = String(v || '').slice(0, 512).toLowerCase().replace(/ё/g, 'е');
    return s.replace(/[^0-9a-z\u00c0-\u024f\u0400-\u052f\u0370-\u03ff\u3040-\u30ff\u3400-\u9fff]+/g, ' ').trim().replace(/\s+/g, ' ');
  }
  function qualityMovie(m) {
    if (!m || m.adult || m.blocked || m.lgbt || m.media_type === 'person' || m.media_type === 'tv' || m.original_name || m.first_air_date || Number(m.number_of_seasons) > 0 || typeof m.gender !== 'undefined') return null;
    var id = String(m.id || ''), year = String(m.release_date || m.release_year || '').slice(0, 4), title = String(m.title || m.original_title || '').trim().slice(0, 160), names = [];
    if (!/^[a-z0-9_-]{1,60}$/i.test(id) || !/^(?:19|20)\d{2}$/.test(year) || !title) return null;
    [m.title, m.original_title].forEach(function (v) { var n = qualityWords(v); if (n && names.indexOf(n) < 0) names.push(n); });
    if (!names.length) return null;
    names.sort(function (a,b) { return b.length-a.length; });
    var imdb = /^tt\d{5,12}$/.test(String(m.imdb_id || '')) ? String(m.imdb_id) : '';
    return { key: String(m.source || 'tmdb').replace(/[^a-z0-9_-]/gi,'').slice(0,24) + ':' + id + ':' + year, title:title, original:String(m.original_title || title).slice(0,160), names:names, year:year, imdb:imdb };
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
    var profile = qualityProfile(), scope = profile ? profile.url : '';
    if (scope !== qualityScope) {
      qualityScope=scope; qualityCache=Object.create(null);qualityOrder=[];qualityQueue=[];
      if (qualityJob) qualityJob.controller.abort();
      qualityCards.forEach(function (c) {qualityRender(c.node,c.movie,false);});
      if (qualityDetail) qualityRender(qualityDetail.node,qualityDetail.movie,true);
    }
    return profile;
  }
  function qualityLookup(movie) {
    var old = qualityCache[movie.key];
    return old && old.until > Date.now() ? old : null;
  }
  function qualityStore(movie, best, ttl, merge) {
    var old=qualityLookup(movie);
    if (merge && old && old.best && (!best || old.best.score>=best.score)) return;
    if (!Object.prototype.hasOwnProperty.call(qualityCache,movie.key)) qualityOrder.push(movie.key);
    qualityCache[movie.key]={best:best,until:Date.now()+ttl};
    while (qualityOrder.length>250) delete qualityCache[qualityOrder.shift()];
    qualityCards.forEach(function(c){if(c.movie.key===movie.key)qualityRender(c.node,c.movie,false);});
    if (qualityDetail && qualityDetail.movie.key===movie.key) qualityRender(qualityDetail.node,movie,true);
  }
  function qualityBadgeText(s) {
    var t=String(s||'').trim().replace(/^[≈~✓ ]+|[≈~✓ ]+$/g,'');
    if(t.length>40)return false;
    var parts=t.replace(/[·|+]/g,' ').replace(/FULL HD/gi,'FHD').replace(/WEB[ -]?DL/gi,'WEB-DL').replace(/BLU[ -]?RAY/gi,'BLURAY').split(/\s+/);
    var primary=/^(?:8K|4K|2K|QHD|UHD|FHD|HD|SD|4320P|2160P|1440P|1080[PI]|720[PI]|576[PI]|480[PI]|CAMRIP|HDCAM|CAM|HDTS|TS|TELESYNC|HDTC|TC|TC\/SCR|WEB-DL|WEBRIP|BLURAY|BDRIP|REMUX|HDTV|DVD(?:RIP)?)$/i;
    return parts.some(function(x){return primary.test(x);})&&parts.every(function(x){return primary.test(x)||/^(?:HDR10|HDR|DV|HEVC|H264|H265|AV1|10BIT)$/i.test(x);});
  }
  function qualitySuppress(root, hide) {
    if (!root || !root.querySelectorAll) return;
    var existing = root.querySelectorAll('[data-cs-quality-hidden]');
    if (!hide) { for(var x=0;x<existing.length;x++) existing[x].removeAttribute('data-cs-quality-hidden'); return; }
    var nodes=root.querySelectorAll('.card__quality,.card__quality-badge,.card-quality,.quality-badge,.quality,[data-quality-badge], [class*="quality"], .badge, div, span');
    for(var i=0;i<nodes.length;i++) {
      var n=nodes[i];
      if (n.classList && n.classList.contains('cs-quality-badge')) continue;
      if (n.closest && n.closest('.cs-quality-badge')) continue;
      // Do not conceal controls, whole cards or unrelated plugin features.
      if (n.matches && n.matches('button,a,input,select,.selector,.card__view,.full-start-new__poster,.full-start__poster')) continue;
      if (n.querySelector && n.querySelector('button,a,input,select,.selector')) continue;
      var known=n.matches&&n.matches('.card__quality,.card__quality-badge,.card-quality,.quality-badge,.quality,[data-quality-badge],[class*="quality"],.badge');
      var floating=false;try{floating=window.getComputedStyle&&window.getComputedStyle(n).position==='absolute';}catch(ignore){}
      if(n.classList&&n.classList.contains('card__quality') || (known||floating)&&qualityBadgeText(n.textContent))n.setAttribute('data-cs-quality-hidden','1');
    }
  }
  function qualityPoster(root, detail) {return root && root.querySelector && root.querySelector(detail ? '.full-start-new__poster,.full-start__poster' : '.card__view');}
  function qualityRender(root,movie,detail) {
    var poster=qualityPoster(root,detail);if(!poster)return;
    var badge=poster.querySelector('.cs-quality-badge');
    if (!qualityRunning) {if(badge)badge.remove();qualitySuppress(poster,false);return;}
    qualitySuppress(poster,true);
    var cached=qualityLookup(movie), result=cached&&cached.best;
    if(!result){if(badge)badge.remove();return;}
    if(!badge){badge=window.document.createElement('div');badge.className='cs-quality-badge';poster.appendChild(badge);}
    var text=result.label+(result.verified?' ✓':'');if(badge.textContent!==text)badge.textContent=text;
    badge.setAttribute('data-cs-quality-tone',result.camera?'camera':result.label==='4K'||result.label==='8K'?'high':'normal');
    var hint='Найдена версия: '+result.label+(result.type && result.type!==result.label?' · '+result.type:'')+' · '+(result.verified?'разрешение подтверждено MediaInfo':'по маркировке раздачи');
    badge.setAttribute('title',hint);badge.setAttribute('aria-label',hint);
  }
  function qualityAllowed() {
    if(!qualityRunning||!qualityEnabled()||!parserEnabled()||!window.document||window.document.hidden)return false;
    try {if(Lampa.Player&&Lampa.Player.opened&&Lampa.Player.opened())return false; if(Lampa.Modal&&Lampa.Modal.opened&&Lampa.Modal.opened())return false; var c=Lampa.Controller&&Lampa.Controller.enabled&&Lampa.Controller.enabled(); if(c && /^(?:settings|select|input|keyboard|modal)/.test(c.name||''))return false;}catch(ignore){}
    return true;
  }
  function qualityConnected(node){return !!(node&&(typeof node.isConnected==='boolean'?node.isConnected:window.document&&window.document.body&&window.document.body.contains(node)));}
  function qualityVisible(c) {
    if (!c || !qualityConnected(c.node)) return false;
    if (c.detail) return true;
    if (qualityObserver) return !!c.visible;
    var r=c.node.getBoundingClientRect&&c.node.getBoundingClientRect();return !!(r&&r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<window.innerHeight&&r.left<window.innerWidth);
  }
  function qualityRelevant(movie) {return qualityCards.some(function(c){return c.movie.key===movie.key&&qualityVisible(c);}) || !!(qualityDetail&&qualityDetail.movie.key===movie.key&&qualityVisible(qualityDetail));}
  function qualityEnqueue(c) {
    if(!qualityRunning||!qualityVisible(c)||qualityLookup(c.movie)||!qualityScope||qualityJob&&qualityJob.movie.key===c.movie.key||qualityQueue.some(function(m){return m.key===c.movie.key;}))return;
    if(qualityQueue.length>=12){if(!c.detail)return;qualityQueue.pop();}if(c.detail)qualityQueue.unshift(c.movie);else qualityQueue.push(c.movie);qualitySchedule();
  }
  function qualitySchedule() {
    if(qualityTimer||qualityJob||cardInfoJob||!qualityRunning||!qualityQueue.length)return;
    qualityRequests=qualityRequests.filter(function(t){return Date.now()-t<60000;});
    var wait=Math.max(0,qualityLast+QUALITY_INTERVAL-Date.now());if(qualityRequests.length>=QUALITY_LIMIT)wait=Math.max(wait,qualityRequests[0]+60000-Date.now()+10);
    qualityTimer=setTimeout(function(){qualityTimer=null;qualityPump();},Math.max(100,wait));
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
  function qualityPump() {
    if(!qualityAllowed()||qualityJob||cardInfoJob)return;
    var profile=qualityTrackScope();if(!profile||typeof fetch!=='function'||typeof AbortController!=='function')return;
    while(qualityQueue.length && (!qualityRelevant(qualityQueue[0])||qualityLookup(qualityQueue[0])))qualityQueue.shift();
    if(!qualityQueue.length)return;
    qualityRequests=qualityRequests.filter(function(t){return Date.now()-t<60000;});if(qualityRequests.length>=QUALITY_LIMIT||Date.now()-qualityLast<QUALITY_INTERVAL){qualitySchedule();return;}
    var m=qualityQueue.shift(), controller=new AbortController(), job={movie:m,controller:controller,scope:qualityScope};qualityJob=job;qualityLast=Date.now();qualityRequests.push(qualityLast);
    var timeout=setTimeout(function(){controller.abort();finish(null,false,true);},4000), finished=false;
    function finish(v,ok,timedOut){if(finished)return;finished=true;clearTimeout(timeout);if(qualityJob===job)qualityJob=null;if(qualityRunning&&qualityEnabled()&&job.scope===qualityScope&&(!controller.signal.aborted||timedOut)&&qualityRelevant(m))qualityStore(m,v,ok&&v?QUALITY_TTL:ok?QUALITY_NEGATIVE:60000,true);cardInfoSchedule();qualitySchedule();qualityDeferSweep();}
    // The movie catalog supplies identity/title only; the resolution comes solely from the release list.
    var endpoint=profile.url+'/api/v2.0/indexers/all/results?apikey=&Query='+encodeURIComponent(m.title+' '+m.year)+'&title='+encodeURIComponent(m.title)+'&title_original='+encodeURIComponent(m.original)+'&year='+m.year+'&is_serial=1&Category%5B%5D=2000';
    try{fetch(endpoint,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal}).then(qualityReadResponse).then(function(data){if(!data||!Array.isArray(data.Results))return finish(null,false);finish(qualityBest(m,data.Results),true);},function(){finish(null,false);});}catch(ignore){finish(null,false);}
  }
  function qualityInspect(node) {
    if(!node||!node.classList)return;
    var c=node.__csQualityCard, unsupported=node.classList.contains('card--collection')||node.classList.contains('card--category')||node.classList.contains('card--tv');
    var m=unsupported?null:qualityMovie(node.card_data);
    if(!m||!qualityPoster(node,false)){
      if(c){if(qualityObserver)qualityObserver.unobserve(node);qualityCards=qualityCards.filter(function(x){return x!==c;});delete node.__csQualityCard;var poster=qualityPoster(node,false);if(poster){var badge=poster.querySelector('.cs-quality-badge');if(badge)badge.remove();qualitySuppress(poster,false);}}
      return;
    }
    if(c&&c.movie.key!==m.key){if(qualityObserver)qualityObserver.unobserve(node);qualityCards=qualityCards.filter(function(x){return x!==c;});c=null;}
    if(!c){c={node:node,movie:m,visible:false};node.__csQualityCard=c;qualityCards.push(c);if(qualityObserver)qualityObserver.observe(node);}
    qualityRender(node,m,false);if(qualityVisible(c))qualityEnqueue(c);
  }
  function qualitySweep() {
    if(!qualityRunning)return;qualityTrackScope();
    qualityCards=qualityCards.filter(function(c){if(qualityConnected(c.node))return true;if(qualityObserver)qualityObserver.unobserve(c.node);delete c.node.__csQualityCard;return false;});
    var doc=window.document,nodes=doc.querySelectorAll('.card');for(var i=0;i<nodes.length;i++)qualityInspect(nodes[i]);
    if(qualityJob&&!qualityRelevant(qualityJob.movie))qualityJob.controller.abort();
    if(qualityDetail&&qualityVisible(qualityDetail)){qualityRender(qualityDetail.node,qualityDetail.movie,true);qualityEnqueue(qualityDetail);}
    qualitySchedule();
  }
  function qualityDeferSweep(){if(!qualityRunning||qualitySweepTimer)return;qualitySweepTimer=setTimeout(function(){qualitySweepTimer=null;qualitySweep();},180);}
  function qualityFull(e){if(!qualityRunning||!e||e.type!=='complite'||!e.data||!e.data.movie)return;var m=qualityMovie(e.data.movie),root=element(e.body);qualityDetail=m&&root?{movie:m,node:root,detail:true}:null;qualityDeferSweep();}
  function qualityObserveRelease(e){
    if(!qualityRunning||!e||e.type!=='render'||!e.element)return;
    try{var a=Lampa.Activity.active(),m=a&&a.component==='torrents'&&!a.from_search&&qualityMovie(a.movie); if(!m)return;
    if(e.element.Seeders!==undefined&&e.element.Seeders!==null&&e.element.Seeders!==''&&isFinite(Number(e.element.Seeders))&&Number(e.element.Seeders)<=0)return;
    var best=qualityClassify(m,e.element.Title,null);if(best)qualityStore(m,best,QUALITY_TTL,true);}catch(ignore){}
  }
  function qualityObserveFile(e){
    if(!qualityRunning||!e||e.type!=='render'||!e.element||!Array.isArray(e.items)||e.items.length!==1)return;
    try{var a=Lampa.Activity.active(),m=a&&a.component==='torrents'&&qualityMovie(a.movie);if(!m)return;var path=String(e.element.path||e.element.path_human||'').split(/[\\/]/).pop();var x=qualityClassify(m,path,e.element.ffprobe);if(x&&x.verified)qualityStore(m,x,QUALITY_TTL,true);}catch(ignore){}
  }
  function qualityStop(){
    qualityRunning=false;clearTimeout(qualityTimer);qualityTimer=null;clearTimeout(qualitySweepTimer);qualitySweepTimer=null;qualityQueue=[];
    if(qualityJob){qualityJob.controller.abort();qualityJob=null;cardInfoSchedule();}
    if(qualityObserver){qualityObserver.disconnect();qualityObserver=null;}if(qualityMutation){qualityMutation.disconnect();qualityMutation=null;}
    qualityCards.forEach(function(c){qualityRender(c.node,c.movie,false);delete c.node.__csQualityCard;});qualityCards=[];
    if(qualityDetail){qualityRender(qualityDetail.node,qualityDetail.movie,true);qualityDetail=null;}
    if(window.document&&window.document.querySelectorAll){var all=window.document.querySelectorAll('[data-cs-quality-hidden],.cs-quality-badge');for(var i=0;i<all.length;i++){if(all[i].classList.contains('cs-quality-badge'))all[i].remove();else all[i].removeAttribute('data-cs-quality-hidden');}}
  }
  function qualityStart(){
    if(!qualityEnabled()){qualityStop();return;}if(qualityRunning){qualityDeferSweep();return;}
    var doc=window.document;if(!doc||!doc.body||!doc.querySelectorAll)return;
    qualityRunning=true;
    if(!doc.getElementById('cs-quality-style')){var style=doc.createElement('style');style.id='cs-quality-style';style.textContent='[data-cs-quality-hidden="1"]{display:none!important}.cs-quality-badge{box-sizing:border-box;position:absolute;top:.42em;right:.42em;z-index:4;pointer-events:none;border-radius:.5em;padding:.31em .49em;font-size:.92em;line-height:1.15;font-weight:800;letter-spacing:.035em;text-shadow:0 1px 2px #0008;color:#b8e4ff;background:rgba(13,20,33,.90);border:1px solid #a6d9ff99;box-shadow:0 2px 6px #0009;white-space:nowrap}.cs-quality-badge[data-cs-quality-tone="high"]{border-color:#83edb4b5;color:#98f7bf}.cs-quality-badge[data-cs-quality-tone="camera"]{border-color:#ff7f8ab5;color:#ff9ea6}';(doc.head||doc.body).appendChild(style);}
    if(typeof window.IntersectionObserver==='function')qualityObserver=new window.IntersectionObserver(function(entries){entries.forEach(function(e){var c=e.target.__csQualityCard;if(!c)return;c.visible=e.isIntersecting&&e.intersectionRatio>=.2;if(c.visible){qualityRender(c.node,c.movie,false);qualityEnqueue(c);}});},{threshold:[.2]});
    if(typeof window.MutationObserver==='function'){qualityMutation=new window.MutationObserver(function(records){var relevant=false;records.forEach(function(r){var target=r.target;if(target&&target.closest&&target.closest('.cs-quality-badge'))return;var posterTarget=target&&target.closest&&target.closest('.card__view,.full-start-new__poster,.full-start__poster');for(var i=0;i<r.addedNodes.length;i++){var n=r.addedNodes[i];if(n.nodeType!==1){if(posterTarget)relevant=true;continue;}if(n.classList&&n.classList.contains('cs-quality-badge'))continue;if(n.matches&&n.matches('.card,[class*="quality"]')||n.querySelector&&n.querySelector('.card,[class*="quality"]')||target&&target.closest&&target.closest('.card__view,.full-start-new__poster,.full-start__poster'))relevant=true;}if(r.removedNodes.length)for(var j=0;j<r.removedNodes.length;j++){var x=r.removedNodes[j];if(x.nodeType===1&&(x.matches&&x.matches('.card')||x.querySelector&&x.querySelector('.card')))relevant=true;}});if(relevant)qualityDeferSweep();});qualityMutation.observe(doc.body,{childList:true,subtree:true});}
    qualityDeferSweep();
  }
  function qualityChanged(){if(qualityEnabled()){qualityStart();qualityDeferSweep();}else qualityStop();}
  function qualitySettings(){
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:QUALITY_KEY,type:'trigger',default:false},field:{name:'Отображать качество на карточках',description:'По маркировке доступных раздач из выбранного личного парсера. CAMRip/TS красным; штатные и распознанные дубли скрываются. Проверяются только видимые карточки.'},onChange:qualityChanged});
    if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){if(!e)return;var name=String(e.name||'');if(name===QUALITY_KEY)qualityChanged();else if(/^crabserver_parser_url_[1-4]$|^parser_use_link$|^parser_use$|^parser_torrent_type$|^jackett_url(?:_two)?$|^jackett_key(?:_two)?$/.test(name)&&qualityRunning){qualityTrackScope();qualityDeferSweep();}});
    if(Lampa.Listener&&Lampa.Listener.follow){Lampa.Listener.follow('full',qualityFull);Lampa.Listener.follow('torrent',qualityObserveRelease);Lampa.Listener.follow('torrent_file',qualityObserveFile);Lampa.Listener.follow('activity',function(){qualityDeferSweep();});}
    if(Lampa.Settings&&Lampa.Settings.listener)Lampa.Settings.listener.follow('close',qualityDeferSweep);
    if(window.document&&window.document.addEventListener)window.document.addEventListener('visibilitychange',function(){if(!qualityRunning)return;if(window.document.hidden){if(qualityJob)qualityJob.controller.abort();qualityQueue=[];clearTimeout(qualityTimer);qualityTimer=null;}else qualityDeferSweep();});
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
  function cardInfoDropFooter(poster){
    if(!poster)return;
    if(poster.__csSeriesPanel){poster.__csSeriesPanel.remove();delete poster.__csSeriesPanel;}
    if(poster.__csSeriesStatus){poster.__csSeriesStatus.remove();delete poster.__csSeriesStatus;}
    var old=poster.querySelector('.cs-series-panel');if(old)old.remove();
  }
  function cardInfoRestore(poster){if(!poster)return;cardInfoDropFooter(poster);var nodes=poster.querySelectorAll('.cs-card-type');for(var i=0;i<nodes.length;i++)nodes[i].remove();var hidden=poster.querySelectorAll('[data-cs-type-hidden]');for(var j=0;j<hidden.length;j++)hidden[j].removeAttribute('data-cs-type-hidden');}
  function cardInfoHideNative(poster){var nodes=poster.querySelectorAll('.card__type,.card-type,.card__media-type');for(var i=0;i<nodes.length;i++)if(/^(?:TV|MOV|MOVIE|ФИЛЬМ|СЕРИАЛ)$/i.test(String(nodes[i].textContent||'').trim()))nodes[i].setAttribute('data-cs-type-hidden','1');}
  function cardInfoRender(root,m,detail){
    var poster=qualityPoster(root,detail);if(!poster)return;if(!cardInfoRunning||!m){cardInfoRestore(poster);return;}
    cardInfoHideNative(poster);var doc=window.document,type=poster.querySelector('.cs-card-type');if(!type){type=doc.createElement('div');type.className='cs-card-type';poster.appendChild(type);}var typeText=m.kind==='tv'?'Сериал':'Фильм';if(type.textContent!==typeText)type.textContent=typeText;type.setAttribute('data-cs-kind',m.kind);
    if(m.kind!=='tv'){cardInfoDropFooter(poster);return;}
    var entry=cardInfoCacheRead(m),summary=entry?entry.info:cardInfoSummary(m.raw),lines=cardInfoLines(summary),status=summary.status;
    if(!lines.length&&!status){cardInfoDropFooter(poster);return;}
    // List: footer after the existing title and year; details: in the text column, never over the artwork.
    var host=detail&&root.querySelector('.full-start-new__right,.full-start__right,.files__info')||(!detail?root:poster.parentNode),age=!detail&&root.querySelector('.card__age');
    if(!host||host===poster||poster.contains(host))return;
    var panel=poster.__csSeriesPanel,tag=poster.__csSeriesStatus;
    if(panel&&panel.parentNode!==host){panel.remove();panel=null;delete poster.__csSeriesPanel;}
    if(tag&&(!age||tag.parentNode!==age||!status)){tag.remove();tag=null;delete poster.__csSeriesStatus;}
    if(age&&status){if(!tag){tag=doc.createElement('span');tag.className='cs-series-state-inline';age.appendChild(tag);poster.__csSeriesStatus=tag;}if(tag.textContent!==status)tag.textContent=status;tag.setAttribute('data-cs-series-state',status==='Завершён'?'done':status==='Закрыт'?'closed':'ongoing');}
    if(!lines.length&&(!status||age)){if(panel){panel.remove();delete poster.__csSeriesPanel;}return;}
    if(!panel){panel=doc.createElement('div');panel.className='cs-series-panel';if(detail)panel.classList.add('cs-series-panel--detail');var details=detail&&host.querySelector('.full-start-new__details');if(details&&details.parentNode===host)host.insertBefore(panel,details.nextSibling);else host.appendChild(panel);poster.__csSeriesPanel=panel;}
    var signature=lines.join('|')+'|'+status+'|'+Boolean(age);
    if(panel.getAttribute('data-cs-signature')!==signature){panel.setAttribute('data-cs-signature',signature);panel.textContent='';if(status&&!age){var state=doc.createElement('div');state.className='cs-series-state';state.textContent=status;state.setAttribute('data-cs-series-state',status==='Завершён'?'done':status==='Закрыт'?'closed':'ongoing');panel.appendChild(state);}lines.forEach(function(line){var el=doc.createElement('div');el.className='cs-series-line';el.textContent=line;panel.appendChild(el);});panel.setAttribute('title',lines.join(' · ')+(status?' · '+status:'')+' · данные каталога');panel.setAttribute('aria-label',panel.getAttribute('title'));}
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
    if(!cardInfoAllowed()||cardInfoJob||qualityJob)return;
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
  function cardInfoSweep(){if(!cardInfoRunning)return;cardInfoCards=cardInfoCards.filter(function(c){if(qualityConnected(c.node))return true;if(cardInfoObserver)cardInfoObserver.unobserve(c.node);delete c.node.__csCardInfo;return false;});var nodes=window.document.querySelectorAll('.card');for(var i=0;i<nodes.length;i++)cardInfoInspect(nodes[i]);if(cardInfoDetail&&cardInfoVisible(cardInfoDetail)){cardInfoRender(cardInfoDetail.node,cardInfoDetail.movie,true);cardInfoEnqueue(cardInfoDetail);}if(cardInfoJob&&!cardInfoRelevant(cardInfoJob.movie))cardInfoJob.controller.abort();cardInfoSchedule();}
  function cardInfoDefer(){if(!cardInfoRunning||cardInfoSweepTimer)return;cardInfoSweepTimer=setTimeout(function(){cardInfoSweepTimer=null;cardInfoSweep();},180);}
  function cardInfoFull(e){if(!cardInfoRunning||!e||e.type!=='complite'||!e.data||!e.data.movie)return;var m=cardInfoIdentity(e.data.movie),root=element(e.body);cardInfoDetail=m&&root?{movie:m,node:root,detail:true}:null;if(cardInfoDetail&&m.kind==='tv'){var info=cardInfoSummary(m.raw),old=cardInfoCacheRead(m);if(info.seasons!==null&&info.total!==null&&info.status){var progress=cardInfoTryTimetable(m,info);if(progress)info.progress=progress;else if(old&&old.info.current===info.current&&old.info.progress)info.progress=old.info.progress;cardInfoCacheWrite(m,info,info.current!==null&&!info.progress?'season':'done',false);}}cardInfoDefer();}
  function cardInfoStop(){cardInfoRunning=false;clearTimeout(cardInfoTimer);cardInfoTimer=null;clearTimeout(cardInfoSweepTimer);cardInfoSweepTimer=null;cardInfoQueue=[];if(cardInfoJob){cardInfoJob.controller.abort();cardInfoJob=null;}if(cardInfoObserver){cardInfoObserver.disconnect();cardInfoObserver=null;}if(cardInfoMutation){cardInfoMutation.disconnect();cardInfoMutation=null;}cardInfoCards.forEach(function(c){cardInfoRestore(qualityPoster(c.node,false));delete c.node.__csCardInfo;});cardInfoCards=[];if(cardInfoDetail){cardInfoRestore(qualityPoster(cardInfoDetail.node,true));cardInfoDetail=null;}qualitySchedule();}
  function cardInfoStart(){if(!cardInfoEnabled()){cardInfoStop();return;}if(cardInfoRunning){cardInfoDefer();return;}var doc=window.document;if(!doc||!doc.body||!doc.querySelectorAll)return;cardInfoRunning=true;
    if(!doc.getElementById('cs-card-info-style')){var style=doc.createElement('style');style.id='cs-card-info-style';style.textContent='[data-cs-type-hidden="1"]{display:none!important}.cs-card-type,.cs-quality-badge{box-sizing:border-box;position:absolute;top:.42em;z-index:3;pointer-events:none;white-space:nowrap;line-height:1.15;font-size:.86em;font-weight:700;letter-spacing:.015em;text-shadow:0 1px 2px #0008;border:1px solid rgba(255,255,255,.30);border-radius:.5em;padding:.35em .52em;background:rgba(13,20,33,.88);color:#eaf2ff;box-shadow:0 2px 6px #0008}.cs-card-type{left:.42em}.cs-card-type[data-cs-kind="tv"]{border-color:#9bbaff88;color:#dce7ff}.cs-series-panel{pointer-events:none;position:static;box-sizing:border-box;display:block;margin-top:.38em;padding:0;border:0;background:none;color:#b9c9e7;line-height:1.24;font-size:.82em;max-width:100%;white-space:normal}.cs-series-line{white-space:normal;overflow-wrap:anywhere;font-weight:600}.cs-series-line+.cs-series-line{margin-top:.18em;color:#e0eaff;font-weight:500}.cs-series-state,.cs-series-state-inline{font-weight:700;color:#c6d9fc;line-height:1.18}.cs-series-state{margin-bottom:.20em}.cs-series-state-inline{margin-left:.5em;white-space:nowrap;font-size:.9em}.cs-series-state-inline:before{content:"·";margin-right:.45em;color:#a8b8ce}.cs-series-state[data-cs-series-state="done"],.cs-series-state-inline[data-cs-series-state="done"]{color:#8cf0b7}.cs-series-state[data-cs-series-state="closed"],.cs-series-state-inline[data-cs-series-state="closed"]{color:#ffb18e}.card--small .cs-series-panel{font-size:.72em}.card--small .cs-card-type,.card--small .cs-quality-badge{font-size:.65em}.cs-series-panel--detail{font-size:.98em;margin:.55em 0;line-height:1.4}@media(max-width:600px){.cs-card-type,.cs-quality-badge{font-size:10px;font-size:max(10px,.77em);padding:.30em .38em}.cs-series-panel{font-size:9px;font-size:max(9px,.74em)}.cs-series-state-inline{font-size:9px}.cs-series-panel--detail{font-size:12px}}';(doc.head||doc.body).appendChild(style);}
    if(typeof window.IntersectionObserver==='function')cardInfoObserver=new window.IntersectionObserver(function(entries){entries.forEach(function(e){var c=e.target.__csCardInfo;if(!c)return;c.visible=e.isIntersecting&&e.intersectionRatio>=.2;if(c.visible){cardInfoRender(c.node,c.movie,false);cardInfoEnqueue(c);}});},{threshold:[.2]});
    if(typeof window.MutationObserver==='function'){cardInfoMutation=new window.MutationObserver(function(records){var relevant=false;records.forEach(function(r){var t=r.target;if(t&&t.closest&&t.closest('.cs-card-type,.cs-series-panel,.cs-series-state-inline,.cs-quality-badge'))return;for(var i=0;i<r.addedNodes.length;i++){var n=r.addedNodes[i];if(n.nodeType!==1)continue;if(n.classList&&(n.classList.contains('cs-card-type')||n.classList.contains('cs-series-panel')||n.classList.contains('cs-series-state-inline')||n.classList.contains('cs-quality-badge')))continue;if(n.matches&&n.matches('.card,.card__type,.card-type')||n.querySelector&&n.querySelector('.card,.card__type,.card-type'))relevant=true;}for(var j=0;j<r.removedNodes.length;j++){var x=r.removedNodes[j];if(x.nodeType===1&&(x.matches&&x.matches('.card')||x.querySelector&&x.querySelector('.card')))relevant=true;}});if(relevant)cardInfoDefer();});cardInfoMutation.observe(doc.body,{childList:true,subtree:true});}
    cardInfoDefer();
  }
  function cardInfoChanged(){if(cardInfoEnabled())cardInfoStart();else cardInfoStop();}
  function cardInfoSettings(){Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:CARD_INFO_KEY,type:'trigger',default:true},field:{name:'Тип карточки и сведения о сериале',description:'Фильм / Сериал, число сезонов и серий, выход серий и статус по данным каталога Lampa (TMDB).'},onChange:cardInfoChanged});if(Lampa.Storage.listener&&Lampa.Storage.listener.follow)Lampa.Storage.listener.follow('change',function(e){if(e&&e.name===CARD_INFO_KEY)cardInfoChanged();});if(Lampa.Listener&&Lampa.Listener.follow){Lampa.Listener.follow('full',cardInfoFull);Lampa.Listener.follow('activity',cardInfoDefer);}if(Lampa.Settings&&Lampa.Settings.listener)Lampa.Settings.listener.follow('close',cardInfoDefer);if(window.document&&window.document.addEventListener)window.document.addEventListener('visibilitychange',function(){if(!cardInfoRunning)return;if(window.document.hidden){if(cardInfoJob)cardInfoJob.controller.abort();cardInfoQueue=[];clearTimeout(cardInfoTimer);cardInfoTimer=null;}else cardInfoDefer();});cardInfoStart();}

  function createFailoverGate() {
    const WAIT = 20000,
      MAX_GAP = 7000,
      STALL = 5000,
      MIN_FAILURES = 3,
      CACHE_AGE = 3000,
      MAX_PLAN_AGE = 12000;
    let s = null,
      next = 0;
    const finite = v => typeof v === "number" && Number.isFinite(v);
    function canonical(value) {
      const m = /^http:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{1,5})$/.exec(value || "");
      if (!m) return "";
      const [a, b, c, d, p] = m.slice(1).map(Number);
      if (value !== `http://${a}.${b}.${c}.${d}:${p}` || [a, b, c, d].some(x => x > 255) || p < 1 || p > 65535 || p === 8091) return "";
      return a === 127 && b === 0 && c === 0 && d === 1 || d >= 1 && d <= 254 && (a === 10 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168) ? value : "";
    }
    function validSession(a) {
      return !!a && a.authorizedLocalFile === true && a.internal === true && a.direct === true && a.visible === true && a.playing === true && !a.switching && !!canonical(a.primary) && !!canonical(a.reserve) && a.primary !== a.reserve && a.reserveApproved === true && /^[a-f0-9]{40}$/.test(a.hash || "") && Number.isSafeInteger(a.fileId) && a.fileId > 0 && Number.isSafeInteger(a.length) && a.length > 0 && finite(a.duration) && a.duration > 0;
    }
    function same(a) {
      if (!s || !validSession(a)) return false;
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
      if (!validSession(a) || !timeOkay(a, now) || health !== "healthy") return false;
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
      if (s.handled) return null;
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
      if (s.lastFailure !== now) s.count++;
      s.lastFailure = now;
      if (now - s.firstFailure < WAIT || s.count < MIN_FAILURES || !a.fatal && now - s.lastProgress < STALL) return null;
      if (s.plan) return s.plan;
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
      if (truncated !== false || !Array.isArray(ranges) || ranges.length === 0 || ranges.length > 256) return false;
      let end = 0;
      for (const interval of ranges) {
        if (!Array.isArray(interval) || interval.length !== 2 || !interval.every(Number.isSafeInteger) || interval[0] !== end || interval[1] <= end || interval[1] > length) return false;
        end = interval[1];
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
      const response = reserveResult && reserveResult.body;
      const valid = reserveResult && finite(reserveResult.observedAt) && reserveResult.observedAt >= plan.createdAt && now - reserveResult.observedAt >= 0 && now - reserveResult.observedAt <= CACHE_AGE && reserveResult.url === s.reserve && reserveResult.responseUrl === s.reserve + "/cache" && reserveResult.leaseVerified === true && reserveResult.kind === "CrabServer" && reserveResult.status === 200 && reserveResult.redirected === false && response && response.Hash === s.hash && response.FileId === s.fileId && response.FileLength === s.length && fullCoverage(response.Ranges, s.length, response.Truncated);
      s.handled = true;
      try {
        actions.savePosition({
          token: s.token,
          hash: s.hash,
          fileId: s.fileId,
          position: plan.position
        });
      } catch (e) {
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
        }) === true) return true;
      } catch (e) {}
      actions.notice("Не удалось продолжить воспроизведение. Позиция сохранена.");
      return false;
    }
    return {
      begin,
      cancel,
      sample,
      finish,
      fullCoverage,
      canonical
    };
  }
  // Review-only adapter: deliberately not loaded or enabled by the R26 plugin.
  // The caller must pass an explicit test-file authorization and selected-server lease.
  function buildFailoverAdapter(createFailoverGate) {
    const validHash = h => typeof h === 'string' && /^[a-f0-9]{40}$/.test(h);
    const number = v => typeof v === 'number' && Number.isFinite(v);
    const canonical = createFailoverGate().canonical;
    const HEALTH_URL = 'http://127.0.0.1:8091/health';
    function parseNativeLease(response, expectedUrl, expectedRevision) {
      if (!response || response.currentUrl !== HEALTH_URL || typeof response.body !== 'string' || response.body.length > 2048) return null;
      try {
        const o = JSON.parse(response.body),
          h = o.health;
        if (o.protocol !== 1 || !h || h.url !== expectedUrl || canonical(h.url) !== expectedUrl || !Number.isSafeInteger(h.revision) || h.revision !== expectedRevision || !number(h.ageMs) || h.ageMs < 0 || h.ageMs > 5000 || !['up', 'down', 'unknown'].includes(h.state)) return null;
        return h.state;
      } catch (_unused) {
        return null;
      }
    }
    function parseNativeHealth(response, expectedUrl, expectedRevision) {
      return parseNativeLease(response, expectedUrl, expectedRevision) || 'unknown';
    }
    function healthSignal(web, native, expectedUrl) {
      // A verified, direct response always overrides stale speculation.
      if (web && web.kind === 'response') {
        if (web.url !== expectedUrl + '/echo' || web.redirected !== false) return 'unknown';
        if (web.status === 200 && typeof web.body === 'string' && /^(?:1\.2\s+)?CrabServer[\s.:_-]+v?\d+(?:\.\d+)*(?:[-+][\w.-]+)?$/i.test(web.body.trim())) return 'healthy';
        if ([502, 503, 504].includes(web.status) && native !== 'up') return 'down';
        return 'unknown';
      }
      // CORS errors and network errors in fetch alone are ambiguous.
      if (web && web.kind === 'no-response' && native === 'down') return 'down';
      return 'unknown';
    }
    function parseReserveCache(response, expectedUrl, leaseVerified) {
      if (!response || response.url !== expectedUrl + '/cache' || response.redirected !== false || response.status !== 200 || typeof response.body !== 'string' || response.body.length > 65536 || leaseVerified !== true) return null;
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
      } catch (_unused2) {
        return null;
      }
    }
    function directStream(value, server, hash, id, allowPreload) {
      if (typeof value !== 'string' || !canonical(server) || !validHash(hash) || !Number.isSafeInteger(id) || id < 1) return false;
      try {
        const u = new URL(value);
        if (u.origin !== server || u.username || u.password || u.hash || !/^\/stream(?:\/[^/]+)?$/.test(u.pathname)) return false;
        const params = Array.from(u.searchParams.keys());
        return params.length === 3 && u.searchParams.getAll('link').length === 1 && u.searchParams.get('link') === hash && u.searchParams.getAll('index').length === 1 && u.searchParams.get('index') === String(id) && (u.searchParams.has('play') && u.searchParams.get('play') === '' || allowPreload && u.searchParams.has('preload') && u.searchParams.get('preload') === '');
      } catch (_unused3) {
        return false;
      }
    }
    function begin(Lampa, auth, document) {
      try {
        if (!auth || auth.authorizedLocalFile !== true || auth.reserveApproved !== true || !validHash(auth.hash) || !canonical(auth.primary) || !canonical(auth.reserve) || auth.primary === auth.reserve || !Number.isSafeInteger(auth.revision) || auth.revision < 1 || !Number.isSafeInteger(auth.fileId) || auth.fileId < 1 || !Number.isSafeInteger(auth.length) || auth.length < 1 || !Lampa.Player.opened() || document.hidden || String(Lampa.Storage.field('internal_torrclient')) !== 'true') return null;
        const work = Lampa.Player.playdata(),
          video = Lampa.PlayerVideo.video();
        if (!work || !video || video.tagName !== 'VIDEO' || video.paused || video.ended || video.seeking || document.pictureInPictureElement || !number(video.duration) || video.duration <= 0 || work.torrent_hash !== auth.hash || work.id !== auth.fileId || work.length !== auth.length || !directStream(work.url, auth.primary, auth.hash, auth.fileId, true) || !directStream(video.currentSrc, auth.primary, auth.hash, auth.fileId, false) || work.iptv || work.tv || work.url_reserve || work.error || work.quality || work.translate || Array.isArray(work.subtitles) && work.subtitles.length > 0 || Array.isArray(work.playlist) && work.playlist.length > 1 || !work.timeline || work.timeline.stop_recording || work.timeline.waiting_for_user || typeof work.timeline.handler !== 'function') return null;
        return {
          Lampa,
          document,
          auth: Object.freeze({
            ...auth
          }),
          work,
          video,
          oldWorkUrl: work.url,
          oldSrc: video.currentSrc,
          duration: video.duration
        };
      } catch (_unused4) {
        return null;
      }
    }
    function same(session, signal) {
      return !!session && !(signal !== null && signal !== void 0 && signal.aborted) && session.Lampa.Player.opened() && session.Lampa.Player.playdata() === session.work && session.Lampa.PlayerVideo.video() === session.video && !session.document.hidden && !session.document.pictureInPictureElement && session.work.url === session.oldWorkUrl && session.work.torrent_hash === session.auth.hash && session.work.id === session.auth.fileId && session.work.length === session.auth.length;
    }
    function savePosition(session, position) {
      if (!session || !number(position) || position < 0 || position >= session.duration || session.work.timeline.stop_recording) throw Error('timeline unavailable');
      const t = session.work.timeline;
      t.time = position;
      t.duration = session.duration;
      t.percent = Math.min(100, Math.round(position / session.duration * 100));
      // The existing Lampa timeline save handler, only for recording already enabled by the user.
      t.handler(t.percent, t.time, t.duration);
      session.lastSavedPosition = position;
    }
    function waitEvent(element, name, signal, timeout = 5000) {
      return new Promise((resolve, reject) => {
        let done = false;
        const cleanup = () => {
          clearTimeout(timer);
          element.removeEventListener(name, ok);
          element.removeEventListener('error', bad);
          signal === null || signal === void 0 || signal.removeEventListener('abort', cancel);
        };
        const finish = error => {
          if (done) return;
          done = true;
          cleanup();
          error ? reject(error) : resolve();
        };
        const ok = () => finish(),
          bad = () => finish(Error('video error')),
          cancel = () => finish(Error('cancelled'));
        const timer = setTimeout(() => finish(Error(name + ' timeout')), timeout);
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
          if (signal.aborted) cancel();
        }
      });
    }
    async function resumeCached(session, plan, signal) {
      // Isolated direct-HTML5 path; leave Torserver global selection unchanged
      // because native Torrent.close()/viewed callbacks use it to address the source.
      if (!same(session, signal) || !plan || plan.hash !== session.auth.hash || plan.fileId !== session.auth.fileId || plan.length !== session.auth.length || plan.reserve !== session.auth.reserve || !number(plan.position) || plan.position < 0 || plan.position >= session.duration) return false;
      const v = session.video,
        t = session.work.timeline;
      if (t.stop_recording || t.waiting_for_user || v.currentSrc !== session.oldSrc || v.paused || v.ended || v.seeking || Math.abs(v.currentTime - plan.position) > .25) return false;
      const url = plan.reserve + '/stream?link=' + plan.hash + '&index=' + plan.fileId + '&play';
      let touched = false,
        changedRecording = false;
      const pauseOnAbort = () => {
        if (touched && session.Lampa.Player.playdata() === session.work && session.Lampa.PlayerVideo.video() === v && v.currentSrc === url) v.pause();
      };
      signal === null || signal === void 0 || signal.addEventListener('abort', pauseOnAbort);
      try {
        // Freeze local timeline during load, so a timeupdate at zero cannot overwrite our saved position.
        if (session.lastSavedPosition !== plan.position) savePosition(session, plan.position);
        t.stop_recording = true;
        changedRecording = true;
        const metadata = waitEvent(v, 'loadedmetadata', signal);
        v.pause();
        v.src = url;
        touched = true;
        v.load();
        await metadata;
        if (!same(session, signal) || v.currentSrc !== url || !number(v.duration) || Math.abs(v.duration - session.duration) > 1) throw Error('different or cancelled media');
        if (Math.abs(v.currentTime - plan.position) > .15) {
          const seek = waitEvent(v, 'seeked', signal);
          v.currentTime = plan.position;
          await seek;
        }
        if (!same(session, signal) || v.currentSrc !== url || v.seeking || Math.abs(v.currentTime - plan.position) > .75) throw Error('seek failed');
        t.continued = true;
        t.time = plan.position;
        t.duration = session.duration;
        t.percent = Math.min(100, Math.round(plan.position / session.duration * 100));
        // Keep old player data URL until seek succeeded; no global storage changes.
        session.work.url = url;
        t.stop_recording = false;
        changedRecording = false;
        t.handler(t.percent, t.time, t.duration);
        if (signal !== null && signal !== void 0 && signal.aborted || !session.Lampa.Player.opened() || session.Lampa.Player.playdata() !== session.work || session.Lampa.PlayerVideo.video() !== v || v.currentSrc !== url) return false;
        await v.play();
        if (signal !== null && signal !== void 0 && signal.aborted) pauseOnAbort();
        return !(signal !== null && signal !== void 0 && signal.aborted) && session.Lampa.Player.opened() && session.Lampa.Player.playdata() === session.work && session.Lampa.PlayerVideo.video() === v && v.currentSrc === url && !v.paused;
      } catch (_unused5) {
        // Never re-open the old server or play a guessed fallback. If the user
        // already changed player/source, don't interfere.
        if (touched && session.Lampa.Player.playdata() === session.work && session.Lampa.PlayerVideo.video() === v && v.currentSrc === url) v.pause();
        return false;
      } finally {
        signal === null || signal === void 0 || signal.removeEventListener('abort', pauseOnAbort);
        if (changedRecording && session.work.timeline === t) t.stop_recording = false;
      }
    }
    return {
      parseNativeLease,
      parseNativeHealth,
      healthSignal,
      parseReserveCache,
      directStream,
      begin,
      same,
      savePosition,
      resumeCached
    };
  }
  // Review-only scheduler. All I/O is dependency-injected. Explicit authorization
  // for a synthetic test file and a preapproved reserve is required on each arm.
  function createReviewController(d, gateFactory, adapterFactory) {
    const gate = gateFactory(),
      adapter = adapterFactory(gateFactory);
    let current = null;
    function cancel() {
      const c = current;
      current = null;
      gate.cancel();
      if (c) {
        d.clearTimeout(c.timer);
        c.abort.abort();
      }
    }
    function live(c, checkMedia = true) {
      if (current !== c || c.abort.signal.aborted) return false;
      try {
        return d.selected() === c.session.auth.primary && adapter.same(c.session, c.abort.signal) && (!checkMedia || !c.session.video.paused && !c.session.video.seeking && !c.session.video.ended && c.session.video.currentSrc === c.session.oldSrc);
      } catch (_unused6) {
        return false;
      }
    }
    function state(c) {
      const s = c.session,
        v = s.video,
        a = s.auth;
      return {
        ...a,
        token: c.token,
        internal: true,
        direct: true,
        visible: !d.document.hidden,
        playing: !v.paused && !v.ended && !v.seeking,
        switching: false,
        position: v.currentTime,
        duration: s.duration,
        fatal: !!v.error
      };
    }
    async function lease(c) {
      const snapshot = await d.readCompanion(c.abort.signal);
      return live(c) && snapshot && !snapshot.scanning && Array.isArray(snapshot.servers) && snapshot.servers.some(x => x.url === c.session.auth.reserve && x.kind === 'CrabServer');
    }
    async function probe(c) {
      const {
        primary,
        revision
      } = c.session.auth;
      const [web, native] = await Promise.all([d.fetchBounded(primary + '/echo', 'GET', null, 512, c.abort.signal), d.readNativeHealth(c.abort.signal)]);
      const exact = d.requireNativeRevision ? adapter.parseNativeLease(native, primary, revision) : adapter.parseNativeHealth(native, primary, revision);
      if (d.requireNativeRevision && exact === null) return 'cancelled';
      const value = adapter.healthSignal(web, exact, primary);
      // Production: neither web 503 nor a fetch failure by itself is sufficient;
      // exact current native identity, revision and matching state are mandatory.
      if (d.requireNativeRevision) return exact === 'up' && value === 'healthy' || exact === 'down' && value === 'down' ? value : 'unknown';
      return value;
    }
    function schedule(c) {
      if (live(c)) c.timer = d.setTimeout(() => void tick(c), 4000);else if (current === c) cancel();
    }
    async function tick(c) {
      try {
        if (!live(c)) {
          if (current === c) cancel();
          return;
        }
        const health = await probe(c);
        if (health === 'cancelled' || !live(c)) {
          if (current === c) cancel();
          return;
        }
        const plan = gate.sample(state(c), d.clock(), health);
        if (!plan) {
          schedule(c);
          return;
        }
        // Preflight reserve only after same-device companion still validates it.
        const approved = await lease(c);
        if (!live(c)) {
          if (current === c) cancel();
          return;
        }
        const r = c.session.auth.reserve;
        let verified = null;
        if (approved) {
          const [echo, cache] = await Promise.all([d.fetchBounded(r + '/echo', 'GET', null, 512, c.abort.signal), d.fetchBounded(r + '/cache', 'POST', {
            action: 'get',
            hash: plan.hash,
            playback_file: plan.fileId
          }, 65536, c.abort.signal)]);
          if (adapter.healthSignal(echo, 'unknown', r) === 'healthy') {
            verified = adapter.parseReserveCache(cache, r, true);
            if (verified) verified.observedAt = d.clock();
          }
        }
        if (!live(c)) {
          if (current === c) cancel();
          return;
        }
        const healthNow = await probe(c);
        if (healthNow === 'cancelled' || !live(c)) {
          if (current === c) cancel();
          return;
        }
        let accept = null,
          handled = false;
        gate.finish(state(c), d.clock(), plan, healthNow, verified, {
          savePosition(p) {
            handled = true;
            adapter.savePosition(c.session, p.position);
          },
          notice(msg) {
            handled = true;
            if (current === c) d.notice(msg);
          },
          resumeCached(p) {
            accept = p;
            return true;
          }
        });
        if (accept) {
          const ok = await adapter.resumeCached(c.session, accept, c.abort.signal);
          if (current === c && !c.abort.signal.aborted && !ok) d.notice('Не удалось продолжить воспроизведение. Позиция сохранена.');
          if (current === c) cancel();
        } else if (handled) {
          if (current === c) cancel();
        } else schedule(c);
      } catch (_unused7) {
        if (current === c) cancel();
      }
    }
    async function arm(auth) {
      cancel();
      const session = adapter.begin(d.Lampa, auth, d.document);
      if (!session) return false;
      const c = {
        session,
        token: {},
        abort: new AbortController(),
        timer: null
      };
      current = c;
      try {
        if (!(await lease(c)) || !live(c)) {
          if (current === c) cancel();
          return false;
        }
        const health = await probe(c);
        if (!live(c) || !gate.begin(state(c), d.clock(), health)) {
          if (current === c) cancel();
          return false;
        }
        schedule(c);
        return true;
      } catch (_unused8) {
        if (current === c) cancel();
        return false;
      }
    }
    return {
      arm,
      cancel
    };
  }
  // Bounded pre-arm retries for real Lampa readiness/scanner startup. Once armed,
  // or after manual cancellation, this work object can never be re-armed.
  function installProductionFailover(d, gateFactory, adapterFactory, controllerFactory) {
    const adapter = adapterFactory(gateFactory),
      gate = gateFactory();
    let active = null,
      generation = 0,
      pending = null,
      timer = null,
      armed = null;
    const states = new WeakMap(),
      player = d.Lampa.Player,
      videoApi = d.Lampa.PlayerVideo;
    const now = d.clock || (() => Date.now()),
      delay = d.setTimeout || setTimeout,
      unschedule = d.clearTimeout || clearTimeout;
    const currentWork = () => {
      try {
        return player.playdata();
      } catch (_unused9) {
        return null;
      }
    };
    function mark(work) {
      if (work && typeof work === 'object') {
        const state = states.get(work) || {};
        state.done = true;
        states.set(work, state);
      }
    }
    function cancel(markCurrent) {
      generation++;
      if (markCurrent) mark(currentWork());
      if (timer !== null) {
        unschedule(timer);
        timer = null;
      }
      pending = null;
      armed = null;
      if (active) active.cancel();
      active = null;
    }
    function addresses() {
      if (!d.enabled() || !d.android() || !d.canRun() || d.document.hidden || d.authEnabled()) return null;
      const slot = d.slot();
      const primary = gate.canonical(d.getUrl(slot));
      const reserve = gate.canonical(d.getUrl(slot === 'two' ? 'one' : 'two'));
      if (!primary || !reserve || primary === reserve || d.selected() !== primary) return null;
      return {
        primary,
        reserve
      };
    }
    function sameAddresses(a, b) {
      return !!a && !!b && a.primary === b.primary && a.reserve === b.reserve;
    }
    function retry(work, state, ms, backoff = false) {
      if (backoff) state.notBefore = Math.max(state.notBefore || 0, now() + ms);
      if (state.done || currentWork() !== work || now() >= state.deadline || state.attempts >= 4) {
        mark(work);
        return;
      }
      if (timer !== null) return;
      timer = delay(() => {
        timer = null;
        if (currentWork() === work) void tryArm();
      }, ms);
    }
    async function tryArm() {
      let work, v, auth, state;
      try {
        const a = addresses();
        if (!a || !player.opened()) return;
        work = currentWork();
        if (!work || typeof work !== 'object' || pending === work || armed === work) return;
        state = states.get(work);
        if (!state) {
          state = {
            ...a,
            deadline: now() + 20000,
            attempts: 0,
            revision: null,
            done: false,
            identity: null,
            notBefore: 0
          };
          states.set(work, state);
        }
        if (state.done) return;
        if (now() >= state.deadline || state.attempts >= 4 || !sameAddresses(a, state)) {
          mark(work);
          return;
        }
        if (now() < state.notBefore) {
          retry(work, state, state.notBefore - now());
          return;
        }
        v = videoApi.video();
        if (!v || v.paused || v.ended || v.seeking || v.readyState < 1) {
          retry(work, state, 600);
          return;
        }
        // Strict original identity checks: no request for unknown/mismatched
        // media, path, hash, length, auth, playlist, subtitles, or external player.
        auth = {
          ...a,
          authorizedLocalFile: true,
          reserveApproved: true,
          hash: work.torrent_hash,
          fileId: work.id,
          length: work.length,
          revision: state.revision || 1
        };
        const eligible = adapter.begin(d.Lampa, auth, d.document);
        if (!eligible) {
          retry(work, state, 600);
          return;
        }
        const identity = [work.url, v.currentSrc, auth.hash, auth.fileId, auth.length, v];
        if (state.identity && identity.some((x, i) => x !== state.identity[i])) {
          mark(work);
          return;
        }
        state.identity = identity;
      } catch (_unused0) {
        if (work) mark(work);
        return;
      }
      if (timer !== null) {
        unschedule(timer);
        timer = null;
      }
      pending = work;
      state.attempts++;
      const id = ++generation;
      try {
        const selection = await d.readSelection();
        if (id !== generation || currentWork() !== work) return;
        if (!selection) {
          pending = null;
          retry(work, state, 1500, true);
          return;
        }
        if (selection.kind !== 'CrabServer' || selection.url !== auth.primary || !Number.isSafeInteger(selection.revision) || selection.revision < 1 || state.revision !== null && state.revision !== selection.revision) {
          mark(work);
          cancel(false);
          return;
        }
        auth.revision = selection.revision;
        state.revision = selection.revision;
        const a = addresses();
        if (!sameAddresses(a, state) || videoApi.video() !== v) {
          mark(work);
          cancel(false);
          return;
        }
        if (!adapter.begin(d.Lampa, auth, d.document)) {
          pending = null;
          retry(work, state, 600);
          return;
        }
        const currentAddresses = () => sameAddresses(addresses(), state) ? state.primary : '';
        const controller = controllerFactory({
          ...d,
          selected: currentAddresses,
          requireNativeRevision: true
        }, gateFactory, adapterFactory);
        active = controller;
        const ok = await controller.arm(auth);
        if (id !== generation || currentWork() !== work) {
          controller.cancel();
          return;
        }
        pending = null;
        if (ok) {
          armed = work;
          mark(work);
        } else {
          controller.cancel();
          if (active === controller) active = null;
          retry(work, state, 1500, true);
        }
      } catch (_unused1) {
        if (id === generation) {
          pending = null;
          if (active) active.cancel();
          active = null;
          retry(work, state, 1500, true);
        }
      }
    }
    function internalLoading() {
      try {
        if (typeof d.internalLoading === 'function') return d.internalLoading() === true;
        const rendered = player.render && player.render();
        return !!(rendered && rendered.hasClass && rendered.hasClass('player--loading'));
      } catch (_unused10) {
        return false;
      }
    }
    ['ready', 'start'].forEach(e => player.listener.follow(e, tryArm));
    ['loadeddata', 'play', 'timeupdate'].forEach(e => videoApi.listener.follow(e, tryArm));
    player.listener.follow('create', () => cancel(false));
    ['close', 'destroy', 'external'].forEach(e => player.listener.follow(e, () => cancel(true)));
    videoApi.listener.follow('pause', () => {
      // Official Player.loading(true) toggles this class before Video.pause().
      // Ignore only a known internal startup pause, never a pause after arming.
      if (!armed && internalLoading()) cancel(false);else cancel(true);
    });
    ['rewind', 'destroy'].forEach(e => videoApi.listener.follow(e, () => cancel(true)));
    d.document.addEventListener('visibilitychange', () => {
      if (d.document.hidden) cancel(true);
    });
    if (d.Lampa.Storage.listener) d.Lampa.Storage.listener.follow('change', e => {
      if (e && ['crabserver_failover_auto', 'torrserver_use_link', 'torrserver_url', 'torrserver_url_two', 'torrserver_auth', 'internal_torrclient', 'player_torrent', 'player'].includes(e.name)) cancel(true);
    });
    return {
      cancel: () => cancel(true)
    };
  }
  // Only a user's explicit failover preference gesture owns a temporary
  // player_torrent change. No global, IPTV, URL, or running-player modification.
  function createFailoverPlayerChoice(Lampa, notice) {
    const S = Lampa.Storage,
      AUTO = 'crabserver_failover_auto',
      PLAYER = 'player_torrent',
      BACKUP = 'crabserver_failover_player_previous';
    let writing = false;
    const enabled = () => String(S.get(AUTO, false)) === 'true';
    const player = () => String((typeof S.field === 'function' ? S.field(PLAYER) : S.get(PLAYER, 'inner')) || '');
    const opened = () => {
      try {
        return !!Lampa.Player.opened();
      } catch (e) {
        return true;
      }
    };
    const validPrevious = v => typeof v === 'string' && v !== 'inner' && /^[a-z0-9_-]{1,48}$/i.test(v);
    function rawBackup() {
      const v = S.get(BACKUP, '');
      return v && v !== 'null' ? v : null;
    }
    function backup() {
      const b = rawBackup();
      return b && b.protocol === 1 && validPrevious(b.previous) && typeof b.pending === 'boolean' ? b : null;
    }
    function write(k, v) {
      const before = writing;
      writing = true;
      try {
        S.set(k, v);
      } finally {
        writing = before;
      }
    }
    function clearBackup() {
      if (rawBackup() !== null) write(BACKUP, '');
    }
    function disable() {
      if (enabled()) write(AUTO, false);
    }
    function restore() {
      const b = backup();
      if (!b) return;
      if (player() !== 'inner') {
        clearBackup();
        return;
      }
      if (opened()) {
        if (!b.pending) write(BACKUP, {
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
      const on = String(value) === 'true';
      // SettingsApi invokes onChange only after the actual toggle Storage.set.
      if (on !== enabled()) return;
      if (on) {
        if (opened()) {
          disable();
          notice('Чтобы включить автопереключение сервера, завершите просмотр.');
          return;
        }
        const prev = player(),
          b = backup();
        if (prev === 'inner') {
          // Already built-in: do not claim ownership of a user's own choice.
          // A duplicate enable retains the existing plugin-owned backup.
          if (b && b.pending) write(BACKUP, {
            protocol: 1,
            previous: b.previous,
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
        } catch (e) {
          clearBackup();
          disable();
        }
      } else {
        restore();
      }
    }
    function manual(e) {
      if (writing || !e || e.name !== PLAYER) return;
      const value = player();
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
      if (!enabled() && (_backup = backup()) !== null && _backup !== void 0 && _backup.pending && !opened()) restore();
    }
    // Existing R27 settings do not grant permission to rewrite the player on
    // startup. Keep an existing built-in setup; fail closed if it is external.
    const b = backup();
    if (rawBackup() !== null && !b) clearBackup();
    if (enabled() && player() !== 'inner') {
      clearBackup();
      disable();
    } else if (!enabled() && b && !b.pending) clearBackup();else if (!enabled() && b && b.pending && !opened()) restore();
    if (S.listener && S.listener.follow) S.listener.follow('change', manual);
    if (Lampa.Player.listener && Lampa.Player.listener.follow) Lampa.Player.listener.follow('close', settle);
    return {
      change,
      settle,
      usesInner: () => player() === 'inner'
    };
  }
  const HEALTH_URL = 'http://127.0.0.1:8091/health';
  function readHealth(signal) {
    return new Promise(resolve => {
      if (!nativeAvailable() || signal.aborted) {
        resolve(null);
        return;
      }
      let req,
        done = false,
        timer;
      const cancel = () => finish(null);
      function finish(x) {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        if (req && req.clear) req.clear();
        resolve(x);
      }
      signal.addEventListener('abort', cancel, {
        once: true
      });
      timer = window.setTimeout(cancel, 2200);
      try {
        req = new Lampa.Reguest();
        req.timeout(1500);
        req.native(HEALTH_URL, res => {
          try {
            if (typeof res === 'string') res = JSON.parse(res);
            finish(res);
          } catch (_unused11) {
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
      } catch (_unused12) {
        cancel();
      }
    });
  }
  function reviewCompanion(signal) {
    return new Promise(resolve => {
      if (signal.aborted) {
        resolve(null);
        return;
      }
      let stop = () => {};
      const cancel = () => {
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
  async function boundedRequest(url, method, body, limit, outer) {
    const abort = new AbortController(),
      cancel = () => abort.abort();
    outer.addEventListener('abort', cancel, {
      once: true
    });
    if (outer.aborted) cancel();
    const timer = window.setTimeout(cancel, 1800);
    try {
      const res = await fetch(url, {
        method,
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
      });
      if (res.url !== url || res.redirected || !res.body && res.status === 200) return null;
      let text = '';
      if (res.status === 200) {
        const reader = res.body.getReader(),
          decoder = new TextDecoder();
        let total = 0;
        while (true) {
          const {
            done,
            value
          } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > limit) {
            abort.abort();
            return null;
          }
          text += decoder.decode(value, {
            stream: true
          });
        }
        text += decoder.decode();
      }
      return {
        kind: 'response',
        url: res.url,
        status: res.status,
        redirected: res.redirected,
        body: text
      };
    } catch (_unused13) {
      return {
        kind: 'no-response'
      };
    } finally {
      window.clearTimeout(timer);
      outer.removeEventListener('abort', cancel);
    }
  }
  var FAILOVER_AUTO = 'crabserver_failover_auto';
  function installR27Failover() {
    // API absent on old WebViews: fail closed rather than use unbounded or
    // unabortable native requests. Syntax is transpiled separately.
    if (!nativeAvailable() || !Lampa.Player || !Lampa.Player.listener || !Lampa.PlayerVideo || !Lampa.PlayerVideo.listener || typeof AbortController !== 'function' || typeof TextDecoder !== 'function' || typeof fetch !== 'function' || typeof WeakSet !== 'function' || typeof WeakMap !== 'function') return;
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
      Lampa,
      document: window.document,
      clock: () => performance.now(),
      setTimeout: (fn, ms) => window.setTimeout(fn, ms),
      clearTimeout: id => window.clearTimeout(id),
      enabled: () => String(Lampa.Storage.get(FAILOVER_AUTO, false)) === 'true',
      android: nativeAvailable,
      canRun: () => String(Lampa.Storage.get('internal_torrclient', false)) === 'true' && playerChoice.usesInner(),
      authEnabled: () => String(Lampa.Storage.get('torrserver_auth', false)) === 'true',
      slot: () => String(Lampa.Storage.get('torrserver_use_link', 'one')) === 'two' ? 'two' : 'one',
      getUrl: slot => normalize(Lampa.Storage.get(slot === 'two' ? 'torrserver_url_two' : 'torrserver_url', '')),
      selected: activeLibraryServer,
      readSelection: () => new Promise(resolve => readAppSelection(resolve)),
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
    function describe(video, stats, loading) {
      var seconds = bufferedSeconds(video);
      var state = video.error ? 'Ошибка плеера' : video.seeking ? 'Перемотка' :
        video.paused ? 'Пауза' : video.readyState < 3 ? 'Буферизация' : 'Воспроизведение';
      var values = [state];
      if (seconds !== null) values.push('Буфер видео: ' + seconds + ' с');
      if (stats) {
        values.push('Кэш раздачи: ' + mib(stats.filled) + ' / ' + mib(stats.capacity));
        if (stats.ahead !== null) values.push('Запас сервера: ' + mib(stats.ahead));
        if (state === 'Буферизация' && stats.speed === 0) values.push('Сервер сейчас не загружает данные');
      } else values.push(loading ? 'Кэш: проверка…' : 'Статистика сервера недоступна');
      return values.join(' · ');
    }
    function clear() {
      if (timer !== null) { d.clearTimeout(timer); timer = null; }
      if (active && active.abort) active.abort.abort();
      active = null;
      if (row && row.parentNode) row.parentNode.removeChild(row);
      row = null;
    }
    function paint(a) {
      if (!row || row.parentNode !== a.parent) {
        if (row && row.parentNode) row.parentNode.removeChild(row);
        row = doc.createElement('div');
        row.className = 'crabserver-playback-diagnostics';
        row.style.cssText = 'flex-basis:100%;font-size:1.13em;opacity:.92;line-height:1.55;pointer-events:none;overflow-wrap:anywhere;white-space:normal;margin-top:.25em;';
        a.parent.appendChild(row);
      }
      var label = describe(a.video, a.stats, a.loading);
      if (row.textContent !== label) row.textContent = label;
    }
    function refresh() {
      var q = snapshot();
      if (!q) { clear(); return; }
      if (!same(active, q)) {
        clear();
        active = q; active.stats = null; active.loading = true; active.pending = false;
        active.next = 0;
      }
      var a = active;
      var now = d.now();
      if (a.stats && now - a.updated > 12000) a.stats = null;
      paint(a);
      if (!a.pending && now >= a.next) {
        a.pending = true; a.abort = new AbortController();
        var abort = a.abort;
        Promise.resolve(d.request(a.url + '/cache', 'POST',
          {action:'get',hash:a.hash,playback_file:a.file},65536,abort.signal)).then(function(result) {
          if (active !== a || abort.signal.aborted || !same(a,snapshot())) return;
          a.stats = cacheStats(result,a); a.updated=d.now();
        }, function () {
          if (active === a) a.stats=null;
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
      parseStream:parseStream,cacheStats:cacheStats,dispose:function(){disposed=true;stop();}};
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
      enabled:function(){return String(Lampa.Storage.get(key,false))==='true';},
      authEnabled:function(){return String(Lampa.Storage.get('torrserver_auth',false))==='true';},
      addresses:function(){return ['torrserver_url','torrserver_url_two'].map(function(k){
        return canonical(normalize(Lampa.Storage.get(k,'')));
      }).filter(Boolean);},
      request:boundedRequest,now:function(){return Date.now();},
      setTimeout:function(fn,ms){return window.setTimeout(fn,ms);},
      clearTimeout:function(id){window.clearTimeout(id);}
    });
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:key,type:'trigger',default:false},
      field:{name:'Диагностика воспроизведения',description:'Дополнительные показатели кэша и буфера в информационной панели встроенного плеера Lampa. Не изменяет настройки сервера.'},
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
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_lampa_origin',
        type: 'button'
      },
      field: {
        name: 'Адрес сайта Lampa',
        description: escapeText(currentWebOrigin() || 'Не определён') + ' · для настройки доступа в CrabServer TV'
      },
      onChange: function () {
        if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(escapeText(currentWebOrigin() || 'Адрес сайта не определён'));
      }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {name: PLUGIN_LINK_AUTO, type: 'trigger', default: false},
      field: {
        name: 'Автообновление ссылки плагина',
        description: 'При запуске проверяет стабильный выпуск и при необходимости обновляет только эту установленную ссылку. Новый код загрузится при следующем запуске Lampa.'
      },
      onChange: function () { if (pluginLinkApproved()) checkPluginVersion(); }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: AUTO,
        type: 'trigger',
        default: false
      },
      field: {
        name: 'Автопоиск при запуске',
        description: 'Один поиск, если сохранённые адреса не отвечают'
      },
      onChange: function () {
        if (autoEnabled()) {
          check(true);
        } else {
          scopeRevision++;
          if (scanCancel) scanCancel();
        }
      }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_discovery_run',
        type: 'button'
      },
      field: {
        name: 'Найти сервер сейчас',
        description: isBrowserTV() ? 'Поиск доступных серверов домашней сети' : 'Проверить сохранённые адреса и домашнюю сеть через CrabServer TV'
      },
      onRender: function (item) {
        searchRow = element(item);
        renderSearchControl();
      },
      onChange: manualFind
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
      onChange: useFound
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: {
        name: 'crabserver_open_library',
        type: 'button'
      },
      field: {
        name: 'Моя библиотека CrabServer',
        description: 'Открыть уже добавленные файлы локального сервера.'
      },
      onChange: function () {
        openLibrary(null);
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
        name: 'Ввести с ПК или телефона',
        description: 'Одна QR-форма для всех четырёх адресов. Пустые поля не меняются. В CrabServer TV 1.0.2 — 5 минут.'
      },
      onChange: remoteParserMenu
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
          setTimeout(syncAppSelection, 500);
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
          localMediaInfo(e);
        } catch (ignore) {}
      });
    }
    if (Lampa.Settings && Lampa.Settings.listener) {
      Lampa.Settings.listener.follow('open', function (e) {
        var root = element(e.body);
        if (e.name === 'main') {
          detailRow = null;
          applyRow = null;
          mainRow = root && root.querySelector('[data-component="' + COMPONENT + '"]');
          render();
          check(false);
        } else if (e.name === COMPONENT) {
          render();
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
        if (searchTimer) {
          clearTimeout(searchTimer);
          searchTimer = null;
        }
      });
    }
    try { qualitySettings(); } catch (ignore) {}
    try { cardInfoSettings(); } catch (ignore) {}
    installR27Failover();
    try { installPlaybackDiagnostics(); } catch (ignore) {}
    try { installPreloadVisual(); } catch (ignore) {}
    // Check saved endpoints at startup, then opt-in discovery if needed; no background polling.
    check(true, false, true);
    setTimeout(syncAppSelection, 1200);
    setTimeout(checkPluginVersion, 1500);
    if (window.document && window.document.addEventListener) window.document.addEventListener('visibilitychange', function () {
      if (!window.document.hidden) setTimeout(syncAppSelection, 500);
    });
    reportLampaOrigin(function (ok) {
      if (!ok && nativeAvailable() && currentWebOrigin()) setTimeout(function () {
        reportLampaOrigin();
      }, 2500);
    });
    if (smartRequested()) setTimeout(function () {
      runBandwidthTest(false);
    }, 5000);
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
      if (typeof console !== 'undefined' && console.warn) console.warn('CrabServer: SettingsApi недоступен');
    }
  }
  tryStart(false);
})();
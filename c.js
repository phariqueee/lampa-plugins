/* Статус CrabServer/TorrServer в самом низу настроек Lampa */
(function () {
  'use strict';
  // The old filename and guard keep existing installation URLs compatible.
  if (window.crabserver_settings_loaded) return;
  window.crabserver_settings_loaded = true;

  var COMPONENT = 'crabserver_settings_status';
  var AUTO = 'crabserver_discovery_auto';
  var SUBNET = 'crabserver_discovery_subnet';
  var LAST = 'crabserver_discovery_last';
  var SCAN_PORT = 8090, CONCURRENCY = 10, SCAN_TIMEOUT = 1200;
  var found = null, applyRow = null;
  var scanCancel = null, scopeRevision = 0;
  var suggested = '';
  var initialized = false, busy = false;
  var mainRow = null, detailRow = null;
  var current = { state: 'checking', kind: '', url: '', detail: '' };

  function normalize(url) {
    url = String(url || '').replace(/^\s+|\s+$/g, '').replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) url = 'http://' + url;
    // Do not send requests to other protocols or embedded credentials.
    return /^https?:\/\/[^\s/@?#]+(?:\/[^\s?#]*)?$/i.test(url) ? url : '';
  }

  function addresses() {
    var list = [], seen = {};
    function add(url, configured) {
      url = normalize(url);
      if (url && !seen[url]) {
        seen[url] = true;
        list.push({ url: url, configured: configured });
      }
    }
    add(Lampa.Storage.get('torrserver_url', ''), true);
    add(Lampa.Storage.get('torrserver_url_two', ''), true);
    add('http://127.0.0.1:8090', false);
    return list;
  }

  // A single, explicitly selected RFC1918 IPv4 /24. No public addresses, ranges
  // larger than /24, DNS guessing, credentials, or additional ports.
  function privatePrefix(value) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\.0(?:\/24)?)?$/.exec(String(value || '').replace(/^\s+|\s+$/g, ''));
    if (!m) return '';
    var a = +m[1], b = +m[2], c = +m[3];
    if (a > 255 || b > 255 || c > 255) return '';
    if (!(a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168))) return '';
    return a + '.' + b + '.' + c;
  }

  function suggestPrefix() {
    var list = addresses();
    for (var i = 0; i < list.length; i++) {
      var m = /^https?:\/(?:\/)(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})(?::\d+)?(?:\/|$)/i.exec(list[i].url);
      if (list[i].configured && m && +m[2] <= 254) {
        var prefix = privatePrefix(m[1]);
        if (prefix) return prefix + '.0/24';
      }
    }
    return '';
  }

  function chosenPrefix(useSuggestion) {
    var stored = String(Lampa.Storage.get(SUBNET, '') || '');
    var prefix = privatePrefix(stored || (useSuggestion ? suggested : ''));
    // Freeze the selected /24 instead of silently tracking later address changes.
    if (prefix && !stored && useSuggestion) Lampa.Storage.set(SUBNET, prefix + '.0/24');
    return prefix;
  }

  function cachedAddress(prefix) {
    var value = String(Lampa.Storage.get(LAST, ''));
    var m = /^http:\/\/(\d+\.\d+\.\d+)\.(\d+):8090$/.exec(value);
    return m && m[1] === prefix && +m[2] >= 1 && +m[2] <= 254 ? value : '';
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
    var controller = new AbortController(), finished = false, timer;
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      done(result);
    }
    timer = setTimeout(function () { controller.abort(); finish(null); }, SCAN_TIMEOUT);
    try {
      fetch(url + '/echo', {
        method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store',
        targetAddressSpace: 'local', signal: controller.signal
      }).then(function (response) {
        if (response.status !== 200 || response.redirected) return null;
        return response.text();
      }).then(function (text) {
        var identity = text && identify(String(text).replace(/^\s+|\s+$/g, ''));
        finish(identity ? { kind: identity.kind, detail: identity.detail, url: url } : null);
      }, function () { finish(null); });
    } catch (e) { finish(null); }
    return function () { if (!finished) { controller.abort(); finish(null); } };
  }

  function discover(prefix, skip, done) {
    // At most 254 hosts, one port, ten simultaneous requests. Stop after a
    // validated result (or cancel). No background polling.
    var urls = [], i, cursor = 0, active = 0, stopped = false, cancels = [];
    for (i = 1; i <= 254; i++) {
      var url = 'http://' + prefix + '.' + i + ':' + SCAN_PORT;
      if (skip.indexOf(url) === -1) urls.push(url);
    }
    function finish(result, cancelled) {
      if (stopped) return;
      stopped = true;
      var pending = cancels.slice(); cancels = [];
      for (var j = 0; j < pending.length; j++) pending[j]();
      done(result, cancelled);
    }
    function pump() {
      if (stopped) return;
      if (cursor >= urls.length && active === 0) { finish(null, false); return; }
      while (!stopped && active < CONCURRENCY && cursor < urls.length) {
        active++;
        var cancel = probe(urls[cursor++], function (result) {
          active--;
          if (stopped) return;
          if (result) finish(result, false);
          else setTimeout(pump, 0);
        });
        if (!stopped) cancels.push(cancel); else cancel();
      }
    }
    // Start asynchronously, after scanCancel is installed.
    setTimeout(pump, 0);
    return function () { finish(null, true); };
  }

  function configuredAuth(item) {
    if (!item.configured || String(Lampa.Storage.get('torrserver_auth', false)) !== 'true') return '';
    var pair = Lampa.Storage.get('torrserver_login', '') + ':' + Lampa.Storage.get('torrserver_password', '');
    return 'Basic ' + btoa(unescape(encodeURIComponent(pair)));
  }

  function browserEcho(item, done) {
    var xhr, finished = false;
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
      xhr.onload = function () { end(xhr.status, xhr.responseText); };
      xhr.onerror = xhr.ontimeout = xhr.onabort = function () { end(0); };
      xhr.send(null);
    } catch (e) { end(0); }
  }

  // The Android client exposes a native HTTP bridge. Use it only for the
  // user's configured endpoints and loopback, not for a range of unknown IPs:
  // the bridge does not expose a no-redirect setting.
  function getEcho(item, done) {
    var supported = false;
    try {
      supported = typeof AndroidJS !== 'undefined' &&
        typeof AndroidJS.httpReq === 'function' &&
        Lampa.Platform && Lampa.Platform.is('android') &&
        typeof Lampa.Reguest === 'function';
    } catch (e) {}
    if (!supported) { browserEcho(item, done); return; }

    var finished = false, timer, url = item.url + '/echo', headers = {};
    function finish(status, text, fallback) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (fallback) browserEcho(item, done);
      else done(status, String(text || '').replace(/^\s+|\s+$/g, ''));
    }
    function sameUrl(a, b) {
      if (a === b) return true;
      try { return new URL(a).href === new URL(b).href; } catch (e) { return false; }
    }
    timer = setTimeout(function () { finish(0, '', true); }, 6500);
    try {
      var auth = configuredAuth(item);
      if (auth) headers.Authorization = auth;
      var req = new Lampa.Reguest();
      req.timeout(5000);
      req.native(url, function (res) {
        if (typeof res === 'string') {
          try { res = JSON.parse(res); } catch (e) { res = null; }
        }
        if (!res || !res.currentUrl || !sameUrl(res.currentUrl, url) || typeof res.body !== 'string') {
          finish(0, '', true);
          return;
        }
        finish(200, res.body, false);
      }, function (err) {
        var status = Number(err && (err.status || err.code));
        if (status >= 400 && status <= 599) finish(status, '', false);
        else finish(0, '', true);
      }, null, {method:'GET', type:'GET', dataType:'json', returnHeaders:true, timeout:5000, headers:headers});
    } catch (e) { finish(0, '', true); }
  }

  function identify(text) {
    var crab = /^(?:1\.2\s+)?CrabServer[\s.:_-]+v?(\d+(?:\.\d+)*(?:[-+][\w.-]+)?)$/i.exec(text);
    if (crab) return { kind: 'CrabServer', detail: 'v' + crab[1] };
    var torr = /^(MatriX\.\d+(?:\.\d+)*(?:[-+][\w.-]+)?)$/i.exec(text);
    if (torr) return { kind: 'TorrServer', detail: torr[1] };
    var legacy = /^(1\.2\.\d+(?:\.\d+)*)$/.exec(text);
    if (legacy) return { kind: 'TorrServer', detail: legacy[1] };
    return null;
  }

  function element(value) {
    return value && (value.nodeType ? value : value[0]);
  }

  function label() {
    return (current.kind || 'CrabServer / TorrServer') + ': ' +
      (current.state === 'online' ? 'доступен' :
       current.state === 'found' ? 'найден — подключить' :
       current.state === 'scanning' ? 'поиск в сети…' :
       current.state === 'auth' ? 'нужна авторизация' :
       current.state === 'offline' ? 'нет связи' : 'проверка…');
  }

  function color() {
    return current.state === 'online' ? '#25c768' :
      current.state === 'found' || current.state === 'scanning' ? '#e5b34d' :
      current.state === 'auth' ? '#e5b34d' :
      current.state === 'offline' ? '#ed4545' : '';
  }

  function render() {
    if (mainRow) {
      var mainName = mainRow.querySelector('.settings-folder__name');
      if (mainName) {
        mainName.textContent = label();
        mainName.style.color = color();
      }
    }
    if (applyRow) {
      var applyDescr = applyRow.querySelector('.settings-param__descr');
      if (applyDescr) applyDescr.textContent = found
        ? found.kind + ' · ' + found.url + ' · ' + found.detail
        : 'Сначала найдите сервер';
    }
    if (detailRow) {
      var descr = detailRow.querySelector('.settings-param__descr');
      if (descr) {
        descr.textContent = label() + (current.detail ? ' · ' + current.detail : '') +
          (current.url ? ' · ' + current.url : '');
        descr.style.color = color();
      }
    }
  }

  function show(state, kind, url, detail) {
    current = { state: state, kind: kind || '', url: url || '', detail: detail || '' };
    render();
  }

  function check(allowScan, manual) {
    if (busy) return;
    busy = true;
    found = null;
    show('checking');
    var list = addresses(), i = 0, auth = null;
    function fail(detail) {
      busy = false;
      if (auth) show('auth', '', auth, detail || '');
      else show('offline', '', '', detail || '');
    }
    function remember(result) {
      if (result) {
        found = result;
        Lampa.Storage.set(LAST, result.url);
        busy = false;
        show('found', result.kind, result.url, result.detail);
      }
    }
    function fallback() {
      // Only a user-selected private /24 may be searched.
      var prefix = chosenPrefix(!!manual);
      if ((!autoEnabled() && !manual) || !prefix) {
        fail(manual && !prefix ? 'Укажите домашнюю подсеть /24' : '');
        return;
      }
      var revision = scopeRevision;
      var canScan = allowScan && (autoEnabled() || manual);
      var last = cachedAddress(prefix);
      function scan() {
        if (revision !== scopeRevision) { fail('Поиск отменён'); return; }
        if (!canScan) { fail(''); return; }
        if (typeof fetch !== 'function' || typeof AbortController !== 'function') {
          fail('Поиск не поддерживается этим клиентом'); return;
        }
        show('scanning', '', prefix + '.0/24');
        var skip = list.map(function (item) { return item.url; });
        if (last) skip.push(last);
        scanCancel = discover(prefix, skip, function (result, cancelled) {
          scanCancel = null;
          if (result && revision === scopeRevision) remember(result);
          else fail(cancelled ? 'Поиск отменён' : 'Сервер не найден в выбранной подсети');
        });
      }
      if (last && list.every(function (item) { return item.url !== last; })) {
        var cachedCancelled = false, cachedDone = false;
        var cancelCached = probe(last, function (result) {
          cachedDone = true;
          scanCancel = null;
          if (cachedCancelled || scopeRevision !== revision) { fail('Поиск отменён'); return; }
          if (result) remember(result); else scan();
        });
        if (!cachedDone) scanCancel = function () { cachedCancelled = true; cancelCached(); };
      } else scan();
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
          if (!item.configured) {
            found = { kind: identity.kind, url: item.url, detail: identity.detail };
            show('found', identity.kind, item.url, identity.detail);
          } else show('online', identity.kind, item.url, identity.detail);
        } else {
          if (status === 401 && !auth) auth = item.url;
          next();
        }
      });
    }
    next();
  }

  function useFound() {
    if (busy || !found) return;
    if (String(Lampa.Storage.get('torrserver_auth', false)) === 'true') {
      show('found', found.kind, found.url, 'Проверьте авторизацию в настройках TorrServer; адрес не изменён');
      return;
    }
    var candidate = found, revision = scopeRevision;
    busy = true;
    function apply(result) {
      busy = false;
      if (revision !== scopeRevision || candidate !== found) {
        found = null; show('offline', '', '', 'Подсеть изменилась, повторите поиск'); return;
      }
      if (!result) { found = null; show('offline', '', '', 'Найденный сервер больше не отвечает'); return; }
      // A deliberate click on this button is the only write to connection settings.
      Lampa.Storage.set('torrserver_url', candidate.url);
      Lampa.Storage.set('torrserver_use_link', 'one');
      found = null;
      check(false);
    }
    if (candidate.url === 'http://127.0.0.1:8090') {
      getEcho({url: candidate.url, configured: false}, function (status, text) {
        apply(status === 200 && identify(text));
      });
    } else {
      var prefix = chosenPrefix(false);
      if (!prefix || cachedAddress(prefix) !== candidate.url) {
        busy = false;
        found = null; show('offline', '', '', 'Подсеть изменилась, повторите поиск'); return;
      }
      probe(candidate.url, apply);
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    suggested = suggestPrefix();
    // Lampa appends a component without before/after to the settings list.
    Lampa.SettingsApi.addComponent({
      component: COMPONENT,
      name: 'CrabServer / TorrServer',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h2M7 16.5h2"/></svg>'
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: { name: 'crabserver_check_header_run', type: 'button' },
      field: { name: 'Проверить сейчас', description: 'Проверка соединения' },
      onRender: function (item) { detailRow = element(item); render(); },
      onChange: function () { check(false); }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: { name: SUBNET, type: 'input', values: '', default: suggested, placeholder: '192.168.1.0/24' },
      field: { name: 'Домашняя подсеть', description: 'Только ваша локальная сеть, например 192.168.1.0/24' },
      onChange: function () {
        scopeRevision++;
        if (scanCancel) scanCancel();
        if (found) { found = null; show('offline', '', '', 'Подсеть изменена, повторите поиск'); }
      }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: { name: AUTO, type: 'trigger', default: false },
      field: { name: 'Автопоиск при запуске', description: 'Один поиск, если сохранённые адреса не отвечают' },
      onChange: function () {
        if (autoEnabled()) { chosenPrefix(true); check(true); }
        else { scopeRevision++; if (scanCancel) scanCancel(); }
      }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: { name: 'crabserver_discovery_run', type: 'button' },
      field: { name: 'Найти сервер сейчас', description: 'Поиск только по выбранной домашней подсети, порт 8090' },
      onChange: function () { check(true, true); }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: { name: 'crabserver_discovery_cancel', type: 'button' },
      field: { name: 'Остановить поиск' },
      onChange: function () { if (scanCancel) scanCancel(); }
    });
    Lampa.SettingsApi.addParam({
      component: COMPONENT,
      param: { name: 'crabserver_discovery_use', type: 'button' },
      field: { name: 'Подключить найденный сервер', description: 'Сначала найдите сервер' },
      onRender: function (item) { applyRow = element(item); render(); },
      onChange: useFound
    });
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
      });
    }
    // Check saved endpoints at startup, then opt-in discovery if needed; no background polling.
    check(true);
  }

  var started = false, listenerAdded = false, attempts = 0, retryTimer;
  function tryStart(readySignal) {
    if (started) return;
    if (typeof Lampa !== 'undefined' && Lampa.Listener && !listenerAdded) {
      listenerAdded = true;
      try { Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') tryStart(true);
      }); } catch (e) {}
    }
    var available = typeof Lampa !== 'undefined' && Lampa.Storage &&
      typeof Lampa.Storage.get === 'function' && Lampa.SettingsApi &&
      typeof Lampa.SettingsApi.addComponent === 'function' &&
      typeof Lampa.SettingsApi.addParam === 'function';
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
      retryTimer = setTimeout(function () { tryStart(false); }, 500);
    } else {
      started = true;
      if (typeof console !== 'undefined' && console.warn) console.warn('CrabServer: SettingsApi недоступен');
    }
  }
  tryStart(false);
})();


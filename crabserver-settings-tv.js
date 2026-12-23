/* Статус CrabServer/TorrServer в самом низу настроек Lampa */
(function () {
  'use strict';
  // Diagnostic build deliberately has its own guard and component ID.
  if (window.crabserver_settings_tv_diag_loaded) return;
  window.crabserver_settings_tv_diag_loaded = true;
  var BUILD = 'TV-1';

  var COMPONENT = 'crabserver_settings_tv_test';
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

  function getEcho(item, done) {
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
      if (item.configured && String(Lampa.Storage.get('torrserver_auth', false)) === 'true') {
        var pair = Lampa.Storage.get('torrserver_login', '') + ':' + Lampa.Storage.get('torrserver_password', '');
        xhr.setRequestHeader('Authorization', 'Basic ' + btoa(unescape(encodeURIComponent(pair))));
      }
      xhr.onload = function () { end(xhr.status, xhr.responseText); };
      xhr.onerror = xhr.ontimeout = xhr.onabort = function () { end(0); };
      xhr.send(null);
    } catch (e) { end(0); }
  }

  function identify(text) {
    var crab = /^CrabServer[\s.:_-]+v?(\d+(?:\.\d+)*(?:[-+][\w.-]+)?)$/i.exec(text);
    if (crab) return { kind: 'CrabServer', detail: 'v' + crab[1] };
    var torr = /^(MatriX\.\d+(?:\.\d+)*(?:[-+][\w.-]+)?)$/i.exec(text);
    if (torr) return { kind: 'TorrServer', detail: torr[1] };
    return null;
  }

  function element(value) {
    return value && (value.nodeType ? value : value[0]);
  }

  function label() {
    return '[TV TEST] ' + (current.kind || 'CrabServer / TorrServer') + ': ' +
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
      name: 'CrabServer TV TEST',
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
      param: { name: SUBNET, type: 'input', default: suggested, placeholder: '192.168.1.0/24' },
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
    // Secondary diagnostic inside the built-in server settings, without changing connection options.
    Lampa.SettingsApi.addParam({
      component: 'server',
      param: { name: 'crabserver_tv_diag_probe', type: 'button' },
      field: { name: 'CrabServer TV TEST', description: 'Диагностика регистрации настроек ' + BUILD },
      onChange: function () { notify('Раздел сервера: API работает'); }
    });
    if (Lampa.Settings && Lampa.Settings.listener) {
      Lampa.Settings.listener.follow('open', function (e) {
        var root = element(e.body);
        if (e.name === 'main') {
          detailRow = null;
          applyRow = null;
          mainRow = root && root.querySelector('[data-component="' + COMPONENT + '"]');
          render();
          if (!mainRow) notify('Раздел TV TEST не найден в главном меню');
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

  function notify(message) {
    var text = 'CrabServer ' + BUILD + ': ' + message;
    if (typeof console !== 'undefined' && console.log) console.log(text);
    if (typeof Lampa !== 'undefined' && Lampa.Noty && typeof Lampa.Noty.show === 'function') {
      try { Lampa.Noty.show(text); } catch (e) {}
    }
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
        notify('плагин загружен, настройки зарегистрированы');
      } catch (error) {
        notify('ошибка регистрации (смотри журнал)');
        if (typeof console !== 'undefined' && console.error) console.error(error);
      }
    } else if (attempts < 40) {
      attempts++;
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(function () { tryStart(false); }, 500);
    } else {
      started = true;
      notify('SettingsApi недоступен');
    }
  }
  tryStart(false);
})();

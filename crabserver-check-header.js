/* Статус CrabServer/TorrServer в самом низу настроек Lampa */
(function () {
  'use strict';
  // The old filename and guard keep existing installation URLs compatible.
  if (window.crabserver_check_header_loaded) return;
  window.crabserver_check_header_loaded = true;

  var COMPONENT = 'crabserver_check_header';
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
    return (current.kind || 'CrabServer / TorrServer') + ': ' +
      (current.state === 'online' ? 'доступен' :
       current.state === 'auth' ? 'нужна авторизация' :
       current.state === 'offline' ? 'нет связи' : 'проверка…');
  }

  function color() {
    return current.state === 'online' ? '#25c768' :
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

  function check() {
    if (busy) return;
    busy = true;
    show('checking');
    var list = addresses(), i = 0, auth = null;
    function next() {
      if (i === list.length) {
        busy = false;
        if (auth) show('auth', '', auth, '');
        else show('offline');
        return;
      }
      var item = list[i++];
      getEcho(item, function (status, text) {
        var identity = status === 200 && identify(text);
        if (identity) {
          busy = false;
          show('online', identity.kind, item.url, identity.detail);
        } else {
          if (status === 401 && !auth) auth = item.url;
          next();
        }
      });
    }
    next();
  }

  function init() {
    if (initialized) return;
    initialized = true;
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
      onChange: check
    });
    if (Lampa.Settings && Lampa.Settings.listener) {
      Lampa.Settings.listener.follow('open', function (e) {
        var root = element(e.body);
        if (e.name === 'main') {
          detailRow = null;
          mainRow = root && root.querySelector('[data-component="' + COMPONENT + '"]');
          render();
          check();
        } else if (e.name === COMPONENT) {
          render();
        } else {
          detailRow = null;
        }
      });
      Lampa.Settings.listener.follow('close', function () {
        mainRow = null;
        detailRow = null;
      });
    }
    // Always check saved endpoints once Lampa is ready; no background polling.
    check();
  }

  if (window.appready) init();
  else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
})();

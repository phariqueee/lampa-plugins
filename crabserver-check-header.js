/* Постоянный статус CrabServer в шапке Lampa + ручная проверка */
(function () {
  'use strict';

  if (window.crabserver_check_header_loaded) return;
  window.crabserver_check_header_loaded = true;

  var STYLE_ID = 'crabserver-header-style';
  var WIDGET_ID = 'crabserver-header-status';
  var CHECK_INTERVAL = 30000;
  var busy = false;

  function normalize(url) {
    url = String(url || '').replace(/^\s+|\s+$/g, '').replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) url = 'http://' + url;
    return url;
  }

  function addresses() {
    var list = [], seen = {};
    function add(url, label) {
      url = normalize(url);
      if (url && !seen[url]) {
        seen[url] = true;
        list.push({ url: url, label: label });
      }
    }
    add(Lampa.Storage.get('torrserver_url', ''), 'Основной адрес');
    add(Lampa.Storage.get('torrserver_url_two', ''), 'Дополнительный адрес');
    add('http://127.0.0.1:8090', 'Это устройство');
    return list;
  }

  function request(method, url, body, done) {
    var xhr = new XMLHttpRequest(), finished = false;
    function end(status, text) {
      if (!finished) {
        finished = true;
        done(status, text || '');
      }
    }
    try {
      xhr.open(method, url, true);
      xhr.timeout = 7000;
      if (Lampa.Storage.get('torrserver_auth', false) + '' === 'true') {
        var pair = Lampa.Storage.get('torrserver_login', '') + ':' + Lampa.Storage.get('torrserver_password', '');
        xhr.setRequestHeader('Authorization', 'Basic ' + btoa(unescape(encodeURIComponent(pair))));
      }
      if (body) xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.onload = function () { end(xhr.status, xhr.responseText); };
      xhr.onerror = xhr.ontimeout = function () { end(0); };
      xhr.send(body || null);
    } catch (e) { end(0); }
  }

  function addStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      '#' + WIDGET_ID + '{display:flex;align-items:center;gap:7px;max-width:42vw;margin:0 12px;padding:5px 9px;border-radius:8px;background:rgba(127,127,127,.13);color:inherit;font-size:13px;line-height:1.25;white-space:nowrap;overflow:hidden;}' +
      '#' + WIDGET_ID + ' .crabserver-dot{width:9px;height:9px;min-width:9px;border-radius:50%;background:#999;box-shadow:0 0 7px currentColor;}' +
      '#' + WIDGET_ID + '.is-online .crabserver-dot{background:#25c768;color:#25c768;}' +
      '#' + WIDGET_ID + '.is-offline .crabserver-dot{background:#ed4545;color:#ed4545;}' +
      '#' + WIDGET_ID + ' .crabserver-label{overflow:hidden;text-overflow:ellipsis;}' +
      '@media(max-width:600px){#' + WIDGET_ID + '{max-width:48vw;margin:0 5px;padding:4px 6px;font-size:11px;gap:5px;}}';
    document.head.appendChild(style);
  }

  function findHeader() {
    return document.querySelector('.head__actions') ||
      document.querySelector('.head .head__right') ||
      document.querySelector('.head') ||
      document.querySelector('header');
  }

  function renderWidget() {
    addStyles();
    var host = findHeader();
    if (!host) return false;
    var widget = document.getElementById(WIDGET_ID);
    if (!widget) {
      widget = document.createElement('div');
      widget.id = WIDGET_ID;
      widget.innerHTML = '<span class="crabserver-dot"></span><span class="crabserver-label">CrabServer: проверка…</span>';
      host.appendChild(widget);
    } else if (widget.parentNode !== host) {
      host.appendChild(widget);
    }
    return true;
  }

  function showState(state, address, detail) {
    renderWidget();
    var widget = document.getElementById(WIDGET_ID);
    if (!widget) return;
    widget.classList.remove('is-online', 'is-offline');
    widget.classList.add(state === 'online' ? 'is-online' : state === 'offline' ? 'is-offline' : '');
    var label = widget.querySelector('.crabserver-label');
    if (label) {
      label.textContent = 'CrabServer: ' + (state === 'online' ? 'доступен' : state === 'offline' ? 'недоступен' : 'проверка…') +
        (address ? ' · ' + address : '') + (detail ? ' · ' + detail : '');
      label.title = label.textContent;
    }
  }

  function verifyAddress(item, done) {
    request('GET', item.url + '/echo', null, function (status, text) {
      var version = /CrabServer\s+([\d.]+)/.exec(text);
      if (status === 200 && version) {
        done(true, item, 'v' + version[1]);
      } else {
        done(false, item, status === 401 ? 'нужна авторизация' : status ? 'HTTP ' + status : 'нет ответа');
      }
    });
  }

  function checkHeader() {
    if (busy) return;
    busy = true;
    var list = addresses();
    showState('checking', list.length ? list[0].url : '', '');
    var index = 0;
    function next() {
      if (index >= list.length) {
        busy = false;
        showState('offline', list.length ? list[0].url : 'адрес не задан', '');
        return;
      }
      var item = list[index++];
      verifyAddress(item, function (ok, found, detail) {
        if (ok) {
          busy = false;
          showState('online', found.url, detail);
        } else next();
      });
    }
    next();
  }

  function init() {
    renderWidget();
    checkHeader();
    setInterval(function () {
      renderWidget();
      checkHeader();
    }, CHECK_INTERVAL);

    // Lampa may rebuild the header while navigating between screens.
    var observer = new MutationObserver(function () {
      if (!document.getElementById(WIDGET_ID)) renderWidget();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    Lampa.SettingsApi.addComponent({
      component: 'crabserver_check_header',
      name: 'CrabServer',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12l5 5L20 6"/></svg>'
    });
    Lampa.SettingsApi.addParam({
      component: 'crabserver_check_header',
      param: { name: 'crabserver_check_header_run', type: 'button' },
      field: { name: 'Проверить сейчас', description: 'Обновить статус CrabServer в шапке' },
      onChange: checkHeader
    });
  }

  if (window.appready) init();
  else Lampa.Listener.follow('app', function (e) {
    if (e.type === 'ready') init();
  });
})();
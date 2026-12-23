/* Проверка связи Lampa с CrabServer */
(function () {
  'use strict';

  function normalize(url) {
    url = String(url || '').replace(/^\s+|\s+$/g, '').replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) url = 'http://' + url;
    return url;
  }

  function addresses() {
    var list = [], seen = {};
    function add(url, label) {
      url = normalize(url);
      if (url && !seen[url]) { seen[url] = true; list.push({ url: url, label: label }); }
    }
    add(Lampa.Storage.get('torrserver_url', ''), 'Основной адрес');
    add(Lampa.Storage.get('torrserver_url_two', ''), 'Дополнительный адрес');
    add('http://127.0.0.1:8090', 'Это устройство');
    return list;
  }

  function request(method, url, body, done) {
    var xhr = new XMLHttpRequest(), finished = false;
    function end(status, text) { if (!finished) { finished = true; done(status, text || ''); } }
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

  function check(item, done) {
    function result(title, hint) {
      done({ title: title, subtitle: item.label + ': ' + item.url + (hint ? '. ' + hint : '') });
    }
    request('GET', item.url + '/echo', null, function (status, text) {
      var found = /CrabServer\s+([\d.]+)/.exec(text);
      if (status === 0) {
        var mixed = window.location.protocol === 'https:' && item.url.indexOf('http:') === 0;
        return result('❌ Нет ответа', mixed ? 'Lampa открыта по HTTPS и может блокировать HTTP-адрес' : 'Проверьте, что сервер запущен, адрес, порт и брандмауэр');
      }
      if (status === 401) return result('⚠️ Нужна авторизация', 'Проверьте логин и пароль в настройках TorrServer');
      if (status !== 200) return result('❌ Ошибка HTTP ' + status);
      if (!found) return result('⚠️ Отвечает не CrabServer', 'Ответ: ' + text.slice(0, 40).replace(/[<>&]/g, ''));
      request('POST', item.url + '/torrents', JSON.stringify({ action: 'list' }), function (code) {
        if (code === 200) result('✅ CrabServer ' + found[1] + ' доступен');
        else result('⚠️ CrabServer ' + found[1] + ' виден, но список недоступен', code === 401 ? 'Проверьте логин и пароль' : 'Код ' + code);
      });
    });
  }

  function run() {
    var list = addresses(), results = [], left = list.length;
    var previous = Lampa.Controller.enabled().name;
    function close() { Lampa.Controller.toggle(previous); }
    Lampa.Noty.show('Проверяю CrabServer…');
    list.forEach(function (item, i) {
      check(item, function (res) {
        results[i] = res;
        if (--left) return;
        Lampa.Select.show({ title: 'Проверка CrabServer', items: results, onSelect: close, onBack: close });
      });
    });
  }

  function init() {
    Lampa.SettingsApi.addComponent({
      component: 'crabserver_check',
      name: 'CrabServer',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12l5 5L20 6"/></svg>'
    });
    Lampa.SettingsApi.addParam({
      component: 'crabserver_check',
      param: { name: 'crabserver_check_run', type: 'button' },
      field: { name: 'Проверить связь', description: 'Видит ли Lampa сервер CrabServer' },
      onChange: run
    });
  }

  if (window.crabserver_check_loaded) return;
  window.crabserver_check_loaded = true;
  if (window.appready) init();
  else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
})();

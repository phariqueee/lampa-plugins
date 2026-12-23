/* phariqueee — open licensed video torrent discovery, independent of server discovery. */
(function () {
  'use strict';
  if (window.crab_open_torrent_parser_loaded) return;
  window.crab_open_torrent_parser_loaded = true;
  var COMPONENT = 'crab_open_torrent_parser', ENABLE = 'crab_open_torrent_enabled';
  var QUERY = 'crab_open_torrent_query', INDEXER = 'crab_open_torrent_indexer';
  var sessionKey = '';
  var COLLECTIONS = {prelinger:'Prelinger Archives', nasa:'NASA', FedFlix:'FedFlix'};
  var MAX = 8, latest = 0, pending = [], started = false, listener = false, attempts=0;
  function own(object,k) {return !!object && Object.prototype.hasOwnProperty.call(object,k);}
  function string(x) {return typeof x === 'string' ? x : '';}
  function plain(x,n) {return string(x).replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n || 180);}
  function esc(x) {return String(x || '').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function queryString(x) {
    // Remove query operators and control characters; no arbitrary search syntax.
    return plain(x,120).replace(/["\\:*?(){}\[\]^~!+\-\/|&]/g,' ').replace(/\s+/g,' ').trim();
  }
  function id(x) {return /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(string(x)) ? x : '';}
  function license(x) {
    var s=string(x).trim().replace(/^http:/i,'https:');
    if (/^https:\/\/creativecommons\.org\/licenses\/(?:by|by-sa)\/(?:1\.0|2\.0|2\.5|3\.0|4\.0)\/?$/i.test(s)) return s;
    if (/^https:\/\/creativecommons\.org\/(?:publicdomain\/(?:mark|zero)\/1\.0|licenses\/publicdomain)\/?$/i.test(s)) return s;
    return '';
  }
  function collection(x) {
    var arr=Array.isArray(x)?x:[x];
    for(var i=0;i<arr.length;i++) if(own(COLLECTIONS,arr[i]))return COLLECTIONS[arr[i]];
    return '';
  }
  function restricted(x) {return x===true || x===1 || /^(?:true|yes|1)$/i.test(string(x));}
  function number(x) {return /^(?:0|[1-9]\d{0,8})$/.test(String(x)) ? Number(x) : null;}
  function resultFromMetadata(doc,expected) {
    var m=doc && doc.metadata, files=doc && doc.files;
    if (!m || m.identifier!==expected || m.mediatype!=='movies' || !collection(m.collection) || restricted(m['access-restricted-item']) || restricted(m.is_dark) || restricted(doc.is_dark) || !Array.isArray(files)) return null;
    var lic=license(m.licenseurl), title=plain(m.title); if (!lic || !title) return null;
    var torrent=files.find(function(f){return f && f.name===expected+'_archive.torrent' && f.format==='Archive BitTorrent' && !restricted(f.private) && /^[a-f0-9]{40}$/i.test(string(f.btih));});
    if(!torrent) return null;
    var video=files.some(function(f){return f && !restricted(f.private) && /\.(?:mp4|m4v|mkv|mov|avi|mpeg|mpg|webm|ogv)$/i.test(string(f.name));});
    if(!video) return null;
    return {identifier:expected,title:title,creator:plain(m.creator,100)||'Автор на странице источника',collection:collection(m.collection),license:lic,hash:torrent.btih.toLowerCase(),url:'https://archive.org/download/'+encodeURIComponent(expected)+'/'+encodeURIComponent(torrent.name),details:'https://archive.org/details/'+encodeURIComponent(expected),seeders:null,peers:null};
  }
  function ordered(rows) {
    return rows.slice().sort(function(a,b){var ak=a.seeders===null?-1:a.seeders,bk=b.seeders===null?-1:b.seeders;
      if(ak!==bk)return bk-ak;var ap=a.peers===null?-1:a.peers,bp=b.peers===null?-1:b.peers;
      return bp-ap || a.title.localeCompare(b.title);});
  }
  function cancel() {latest++;pending.forEach(function(c){try{c.abort();}catch(e){}});pending=[];}
  function request(url,kind,timeout) {
    if(typeof fetch!=='function'||typeof AbortController!=='function')return Promise.reject(new Error('unsupported'));
    var ctrl=new AbortController();pending.push(ctrl);
    var timer=setTimeout(function(){ctrl.abort();},timeout||8000);
    function cleaned(){clearTimeout(timer);pending=pending.filter(function(x){return x!==ctrl;});}
    return fetch(url,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl.signal,referrerPolicy:'no-referrer'}).then(function(r){
      if(r.status!==200||r.redirected)throw new Error('HTTP '+r.status);
      var len=Number(r.headers&&r.headers.get('content-length'));if(len>3000000)throw new Error('too large');
      return r.text();
    }).then(function(data){cleaned();if(data.length>3000000)throw new Error('too large');return kind==='json'?JSON.parse(data):data;},function(e){cleaned();throw e;});
  }
  function searchUrl(q) {
    var filters='mediatype:movies AND (collection:prelinger OR collection:nasa OR collection:FedFlix) AND licenseurl:* AND title:("'+q+'")';
    return 'https://archive.org/advancedsearch.php?q='+encodeURIComponent(filters)+'&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=licenseurl&rows='+MAX+'&output=json';
  }
  function archiveSearch(q,ticket) {
    return request(searchUrl(q),'json').then(function(data){
      if(ticket!==latest)throw new Error('cancelled');
      if(!data||!data.response||!Array.isArray(data.response.docs))throw new Error('invalid catalog');
      var ids=[];data.response.docs.slice(0,MAX).forEach(function(v){if(v&&id(v.identifier)&&license(v.licenseurl)&&ids.indexOf(v.identifier)===-1)ids.push(v.identifier);});
      var out=[],cursor=0,errors=0;
      function worker(){if(ticket!==latest||cursor>=ids.length)return Promise.resolve();var item=ids[cursor++];
        return request('https://archive.org/metadata/'+encodeURIComponent(item),'json').then(function(d){var r=resultFromMetadata(d,item);if(r)out.push(r);},function(){errors++;}).then(worker);}
      return Promise.all([worker(),worker(),worker()]).then(function(){if(ticket!==latest)throw new Error('cancelled');if(errors===ids.length&&errors)throw new Error('metadata unavailable');return {rows:ordered(out),partial:errors>0};});
    });
  }
  // Optional Torznab stats enrichment. Only a user-configured local single indexer is queried,
  // and only once the archive has returned verified open-licensed hashes. Ignore any unverified
  // release links/magnets: they are never offered or sent to CrabServer.
  function localEndpoint(address) {
    try {
      var u=new URL(String(address||''));
      if (!/^(?:http|https):$/.test(u.protocol)||u.username||u.password||u.search||u.hash) return '';
      var host=u.hostname, a=host.split('.').map(Number);
      var local=host==='localhost'||host==='[::1]'||(/^\d+\.\d+\.\d+\.\d+$/.test(host)&&a.length===4&&a.every(function(x){return x>=0&&x<=255;})&&(a[0]===127||a[0]===10||(a[0]===192&&a[1]===168)||(a[0]===172&&a[1]>=16&&a[1]<=31)));
      if(!local||!/^\/api\/v2\.0\/indexers\/(?!all(?:\/|$))[A-Za-z0-9_-]+\/results\/torznab\/api\/?$/i.test(u.pathname))return '';
      return u.href.replace(/\/$/,'');
    } catch(e){return '';}
  }
  function statsFromXml(xml,rows) {
    if(typeof DOMParser!=='function'||/<!DOCTYPE|<!ENTITY/i.test(xml))return rows;
    var doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.getElementsByTagName('parsererror').length)return rows;
    var items=doc.getElementsByTagName('item'), hits={};
    for(var i=0;i<Math.min(items.length,100);i++){
      var attrs=items[i].getElementsByTagNameNS('*','attr'), hash='',seeders=null,peers=null;
      for(var j=0;j<attrs.length;j++){
        var name=String(attrs[j].getAttribute('name')||'').toLowerCase(), val=attrs[j].getAttribute('value');
        if(name==='infohash'&&/^[a-f0-9]{40}$/i.test(val||''))hash=val.toLowerCase();
        if(name==='seeders')seeders=number(val);
        if(name==='peers')peers=number(val);
      }
      if(!hash||(seeders===null&&peers===null))continue;
      var previous=hits[hash];if(!previous||(seeders===null?-1:seeders)>(previous.seeders===null?-1:previous.seeders))hits[hash]={seeders:seeders,peers:peers};
    }
    rows.forEach(function(r){if(own(hits,r.hash)){r.seeders=hits[r.hash].seeders;r.peers=hits[r.hash].peers;}});return ordered(rows);
  }
  function setKey(value) {
    var v=String(value||'').trim();if(!v){sessionKey='';return true;}
    if(!/^[A-Za-z0-9._-]{8,256}$/.test(v))return false;sessionKey=v;return true;
  }
  function enrich(q,rows,ticket) {
    var base=localEndpoint(Lampa.Storage.get(INDEXER,''));
    if(!base||!rows.length||ticket!==latest)return Promise.resolve(rows);
    var key=sessionKey;if(!key)return Promise.resolve(rows);
    return request(base+'?t=search&apikey='+encodeURIComponent(key)+'&q='+encodeURIComponent(q)+'&limit=100','xml',5000).then(function(text){return ticket===latest?statsFromXml(text,rows):rows;},function(){return rows;});
  }
  function notice(t){if(Lampa.Noty&&Lampa.Noty.show)Lampa.Noty.show(t);}
  function controller(name){if(Lampa.Controller&&Lampa.Controller.toggle)Lampa.Controller.toggle(name||'content');}
  function capable(){return Lampa.Storage&&Lampa.Select&&typeof Lampa.Select.show==='function'&&Lampa.Torrent&&typeof Lampa.Torrent.start==='function';}
  function enabled(){return String(Lampa.Storage.get(ENABLE,true))!=='false';}
  function selectedServer(){var slot=String(Lampa.Storage.get('torrserver_use_link','one'))==='two'?'two':'one';try{var v=String(Lampa.Storage.get(slot==='two'?'torrserver_url_two':'torrserver_url','')).trim();if(!/^https?:\/\//i.test(v))v='http://'+v;var u=new URL(v), h=u.hostname,a=h.split('.').map(Number);if(!/^(?:http|https):$/.test(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!=='/')return '';
    if(!(h==='localhost'||h==='[::1]'||(/^\d+\.\d+\.\d+\.\d+$/.test(h)&&a.length===4&&a.every(function(x){return x>=0&&x<=255;})&&(a[0]===127||a[0]===10||(a[0]===192&&a[1]===168)||(a[0]===172&&a[1]>=16&&a[1]<=31)))))return '';
    return u.origin;}catch(e){return '';}}
  function openSelected(row,focus) {
    if(Lampa.Platform&&Lampa.Platform.is('android')&&String(Lampa.Storage.get('internal_torrclient',false))!=='true'){notice('Сначала включите встроенный клиент Lampa через настройки CrabServer');controller(focus);return;}
    var server=selectedServer(); if(!server){notice('Сначала выберите локальный сервер в CrabServer');controller(focus);return;}
    if(typeof fetch!=='function'||typeof AbortController!=='function'){notice('Сетевые запросы недоступны');return;}
    cancel();var ticket=latest,ctrl=new AbortController();pending.push(ctrl);var timer=setTimeout(function(){ctrl.abort();},5000);
    function done(){clearTimeout(timer);pending=pending.filter(function(item){return item!==ctrl;});}
    fetch(server+'/echo',{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl.signal}).then(function(resp){if(resp.status!==200||resp.redirected)throw new Error('echo');return resp.text();}).then(function(echo){if(!/^(?:1\.2\s+)?CrabServer[\s.:_-]+v?\d+(?:\.\d+)*(?:[-+][\w.-]+)?$/i.test(String(echo).trim()))throw new Error('not CrabServer');return fetch(server+'/settings',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'},body:'{"action":"get"}',credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl.signal});}).then(function(resp){if(resp.status!==200||resp.redirected)throw new Error('server');return resp.json();}).then(function(settings){if(!settings||typeof settings.CacheSize==='undefined')throw new Error('response');done();if(ticket!==latest||selectedServer()!==server)return;controller(focus);Lampa.Torrent.start({title:esc(row.title),Link:row.url},{title:esc(row.title),original_title:esc(row.title)});}).catch(function(){done();if(ticket===latest){notice('Нет прямого доступа к серверу. Проверьте разрешённый адрес Lampa и настройки CrabServer');controller(focus);}});
  }
  function licenseLabel(url){return /\/by-sa\//i.test(url)?'CC BY-SA':/\/by\//i.test(url)?'CC BY':/\/zero\//i.test(url)?'CC0':'Public domain';}
  function chooseRows(rows,focus,partial) {
    if(!rows.length){notice('Открытых раздач с подтверждённой лицензией не найдено');controller(focus);return;}
    var items=rows.map(function(r,i){return {title:esc(r.title),subtitle:esc(r.collection+' · '+licenseLabel(r.license)+' · сиды '+(r.seeders===null?'—':r.seeders)+' · пиры '+(r.peers===null?'—':r.peers)),index:i};});
    Lampa.Select.show({title:'Открытые раздачи'+(partial?' (частично)':''),items:items,onBack:function(){cancel();controller(focus);},onSelect:function(item){var r=rows[item.index];if(!r)return;Lampa.Select.show({title:r.title,items:[{title:'Открыть в CrabServer',subtitle:esc(r.creator+' · '+r.license)},{title:'Источник и лицензия',subtitle:esc(r.details)}],onBack:function(){chooseRows(rows,focus,partial);},onSelect:function(choice){if(choice.title==='Открыть в CrabServer')openSelected(r,focus);else{try{if(Lampa.Android&&typeof Lampa.Android.openBrowser==='function')Lampa.Android.openBrowser(r.details);else if(typeof window.open==='function')window.open(r.details,'_blank','noopener,noreferrer');else notice(esc(r.details));}catch(e){notice(esc(r.details));}chooseRows(rows,focus,partial);}}});}});
  }
  function search(title,focus) {
    if(!enabled()||!capable())return;var q=queryString(title);if(q.length<2){notice('Введите название для поиска');return;}
    cancel();var ticket=latest,activity=Lampa.Activity&&Lampa.Activity.active?Lampa.Activity.active():null;notice('Ищу открытые раздачи…');
    function visible(){return ticket===latest&&(!activity||!Lampa.Activity||!Lampa.Activity.active||Lampa.Activity.active()===activity);}
    archiveSearch(q,ticket).then(function(result){if(!visible())return;return enrich(q,result.rows,ticket).then(function(rows){if(visible())chooseRows(rows,focus,result.partial);});}).catch(function(){if(visible()){notice('Каталог недоступен. Повторите поиск позже');controller(focus);}});
  }
  function cardButton(e) {
    if(!enabled()||!capable()||!e||e.type!=='complite'||!e.data||!e.data.movie)return;
    var root=e.body||(e.object&&e.object.activity&&e.object.activity.render&&e.object.activity.render());if(!root||typeof root.find!=='function'||typeof window.$!=='function'||root.find('.view--crab-open-torrent').length)return;
    var c=root.find('.full-start-new__buttons').first();if(!c.length)c=root.find('.full-start__buttons').first();if(!c.length)return;
    var movie=e.data.movie,title=movie.original_title||movie.original_name||movie.title||movie.name;
    var btn=window.$('<div class="full-start__button selector view--crab-open-torrent"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M10 7v6M7 10h6"/></svg><span>Открытые раздачи</span></div>');btn.on('hover:enter',function(){search(title,'content');});c.append(btn);
  }
  function init() {
    if(started||!capable()||!Lampa.SettingsApi||!Lampa.Listener)return;started=true;
    if(Lampa.Manifest) Lampa.Manifest.plugins={type:'other',version:'1.0.0',name:'Открытые раздачи',description:'Поиск открыто лицензированного видео в архивах и статистика локального Torznab',component:COMPONENT};
    Lampa.SettingsApi.addComponent({component:COMPONENT,name:'Открытые раздачи',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg>'});
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:ENABLE,type:'trigger',default:true},field:{name:'Кнопка в карточке',description:'Поиск только по открытым каталогам с лицензией'}});
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:QUERY,type:'input',default:'',values:'',placeholder:'Введите название'},field:{name:'Название для поиска'}});
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:'crab_open_torrent_run',type:'button'},field:{name:'Найти открытые раздачи'},onChange:function(){search(Lampa.Storage.get(QUERY,''),'settings_component');}});
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:INDEXER,type:'input',default:'',values:'',placeholder:'Не настроен'},field:{name:'Torznab (необязательно)',description:'Один законный локальный индексатор; только статистика по подтверждённым хешам'}});
    Lampa.SettingsApi.addParam({component:COMPONENT,param:{name:'crab_open_torrent_key_session',type:'button'},field:{name:'Ключ локального Torznab',description:'Необязательно. Введите один раз до перезапуска, ключ не сохраняется.'},onChange:function(){if(!Lampa.Input||typeof Lampa.Input.edit!=='function'){notice('В этом клиенте ввод ключа недоступен');return;}Lampa.Input.edit({title:'Ключ локального Torznab (только на текущий запуск)',value:'',password:true,nosave:true,confirmOnly:true},function(value){if(setKey(value))notice(value?'Ключ принят на текущий запуск':'Ключ очищен');else notice('Некорректный формат ключа');});}});
    Lampa.Listener.follow('full',cardButton);
  }
  function start(){if(started)return;if(typeof Lampa!=='undefined'&&Lampa.Listener){if(!listener){listener=true;Lampa.Listener.follow('app',function(e){if(e.type==='ready')init();});}if(window.appready||attempts>=4)init();}if(!started&&attempts++<40)setTimeout(start,500);}
  start();
})();

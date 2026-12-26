const fs=require('fs'),crypto=require('crypto'),path=require('path');
let p=process.argv[2]||path.join(__dirname,'baseline-r38.js'),out=process.argv[3]||path.join(__dirname,'candidate-r39.js'),s=fs.readFileSync(p,'utf8');
function r(a,b){if(s.split(a).length!==2)throw Error('anchor: '+a.slice(0,100));s=s.replace(a,b);}
r("remoteOwnedWrite=false,remoteJob=null,remoteRow=null,remoteStatus='unchecked';","remoteOwnedWrite=false,remoteJob=null,remoteRow=null,remoteStatus='unchecked',remoteRaw=null;");
r("  function remotePlan(){",`  function remoteReserve(v){return v===''||typeof v==='string'&&v.length<=254&&/^(?:https?:\\/\\/)?[a-z0-9.\\[\\]:-]+\\/?$/i.test(v)&&(remoteLocalBefore(v)||!!remoteUrl(v));}
  function remoteSlotView(s,k){var v=s[k],label=k==='one'?'Основной':'Резервный';return label+' · '+(k===s.selected?'выбран · ':'')+(v===''?'свободен':remoteReserve(v)?v.replace(/^https?:\\/\\//i,'').replace(/\\/$/,''):'адрес скрыт');}
  function remotePlan(){`);
r("    if(s[s.vacant]!=='')return {error:'Оба слота заняты либо свободен только выбранный слот. Освободите невыбранный адрес в настройках TorrServer самостоятельно. Ничего не заменяем.'};","    if(s[s.vacant]!==''&&(!s[s.selected]||!remoteReserve(s[s.vacant])))return {snapshot:s,error:'Сначала выберите домашний сервер. Для временного подключения нужен безопасный адрес в другом слоте (без пути, параметров и логина). Ничего не изменено.'};");
r("x.home!==x.slot&&remoteLocalBefore(x.homeValue)&&(x.present===true||x.present===false||x.present===null);","x.home!==x.slot&&remoteLocalBefore(x.homeValue)&&(x.present===true||x.present===false||x.present===null)&&(x.prior===undefined||typeof x.prior==='string'&&x.prior!==''&&x.prior!==x.url&&remoteReserve(x.prior)&&x.present!==false&&!!x.homeValue);");
r("var raw=store.getItem(REMOTE_KEY);remoteAvailable=true;","var raw=store.getItem(REMOTE_KEY);remoteRaw=raw;remoteAvailable=true;");
r("homeValue:x.homeValue,present:x.present,detached:x.detached===true};","homeValue:x.homeValue,present:x.present,detached:x.detached===true};if(x.prior!==undefined)remoteMode.prior=x.prior;");
r("  function remotePersist(x){try{if(!remoteAvailable)return false;var data=JSON.stringify(x);window.localStorage.setItem(REMOTE_KEY,data);return window.localStorage.getItem(REMOTE_KEY)===data;}catch(_){return false;}}",`  function remoteOwnMarker(){try{return remoteAvailable&&window.localStorage.getItem(REMOTE_KEY)===remoteRaw;}catch(_){return false;}}
  function remotePersist(x){try{if(!remoteOwnMarker())return false;var data=JSON.stringify(x);window.localStorage.setItem(REMOTE_KEY,data);if(window.localStorage.getItem(REMOTE_KEY)!==data)return false;remoteRaw=data;return true;}catch(_){return false;}}`);
r("try{if(!remoteAvailable)return false;window.localStorage.removeItem(REMOTE_KEY);","try{if(!remoteOwnMarker())return false;window.localStorage.removeItem(REMOTE_KEY);");
r("remoteMode=null;remoteBroken=false;remoteStatus='unchecked';return true;","remoteMode=null;remoteRaw=null;remoteBroken=false;remoteStatus='unchecked';return true;");
r("!remoteBroken&&!!remoteMode&&!remoteMode.detached&&remoteMatch","!remoteBroken&&!!remoteMode&&remoteOwnMarker()&&!remoteMode.detached&&remoteMatch");
r("    if(x.present===false&&typeof Lampa.Storage.erase==='function')","    if(x.prior!==undefined)return remoteSet(k,x.prior);\n    if(x.present===false&&typeof Lampa.Storage.erase==='function')");
r("var s=remoteSnapshot();if(!s||s[x.slot]!==x.url)return false;","var s=remoteSnapshot();if(!remoteOwnMarker()||!s||s[x.slot]!==x.url)return false;\n    if(x.prior!==undefined&&(s[x.home]!==x.homeValue||x.detached))return false;");
r("if(!now||now.selected!==x.home||now[x.slot]!==x.url||now[x.home]!==s[x.home])return false;","if(!remoteOwnMarker()||!now||now.selected!==x.home||now[x.slot]!==x.url||now[x.home]!==s[x.home])return false;");
r("var x=remoteMode,s=remoteSnapshot();if(!s){remoteDetachNotice();return;}","var x=remoteMode,s=remoteSnapshot();if(!remoteOwnMarker()){remoteBroken=true;remoteCancel();remoteRender();return;}if(!s){remoteDetachNotice();return;}");
r("      if(!remoteForget())remoteDetachNotice();else if(notify)", "      if(x.prior!==undefined&&(s[x.slot]!==x.prior||s[x.home]!==x.homeValue||s.selected!==x.home)){remoteDetachNotice();return;}\n      if(!remoteForget())remoteDetachNotice();else if(notify)");
r("if(!remoteMatch(x,s)||s.credentials){remoteCancel();remoteDetachNotice();","if(!remoteMatch(x,s)||s.credentials){remoteCancel();if(!(x.prior!==undefined&&s[x.home]===x.homeValue&&s.selected===x.home&&!s.credentials))remoteDetachNotice();else remoteStatus='unchecked';");
r("var s=job.snapshot,x={v:1,url:url,slot:s.vacant,home:s.selected,homeValue:s[s.selected],present:s.present,detached:false};\n    if(!remoteMarkerValid(x)||!remotePersist(x))return false;", "var s=job.snapshot,x={v:1,url:url,slot:s.vacant,home:s.selected,homeValue:s[s.selected],present:s.present,detached:false};\n    if(s[s.vacant]!=='')x.prior=s[s.vacant];\n    if(!remoteMarkerValid(x))return false;if(!remotePersist(x)){if(!remoteOwnMarker())remoteBroken=true;return false;}");
r("if(!remoteSnapshotSame(s,remoteSnapshot())||!remoteSet(remoteSlotKey(x.slot),url))","if(!remoteOwnMarker()||!remoteSnapshotSame(s,remoteSnapshot())||!remoteSet(remoteSlotKey(x.slot),url))");
r("if(!stage||stage[x.slot]!==url","if(!remoteOwnMarker()||!stage||stage[x.slot]!==url");
r("if(!remoteSet('torrserver_use_link',x.slot)||!remoteMatch","if(!remoteSet('torrserver_use_link',x.slot)||!remoteOwnMarker()||!remoteMatch");
r("if(a&&a[x.home]===x.homeValue&&a[x.slot]===url)","if(remoteOwnMarker()&&a&&a[x.home]===x.homeValue&&a[x.slot]===url)");
r("if(a&&a.selected===x.home&&a[x.home]===x.homeValue&&a[x.slot]===url&&remoteClearSlot(x))","if(remoteOwnMarker()&&a&&a.selected===x.home&&a[x.home]===x.homeValue&&a[x.slot]===url&&remoteClearSlot(x))");
r("else if(a&&a[x.slot]==='')remoteForget();","else if(remoteOwnMarker()&&a&&a[x.slot]===(x.prior||'')&&a[x.home]===x.homeValue&&a.selected===x.home)remoteForget();");
r("  function remoteInput(){\n    var plan=remotePlan();if(plan.error){libraryNotice(plan.error);return;}","  function remoteInput(approved){\n    var plan=remotePlan();if(plan.error){if(plan.snapshot)remoteConfirm('Слоты TorrServer',[{title:remoteSlotView(plan.snapshot,'one'),subtitle:remoteSlotView(plan.snapshot,'two')+' · '+plan.error,value:'no'}],function(){});else libraryNotice(plan.error);return;}\n    var s=plan.snapshot;if(s[s.vacant]!==''&&!approved){remoteConfirm('Временно использовать другой слот?',[{title:remoteSlotView(s,s.selected),subtitle:'Домашний адрес останется без изменений.',value:'no'},{title:remoteSlotView(s,s.vacant),subtitle:'Временно заменить. Прежний адрес сохранится локально; при выходе восстановим, если настройки не менялись.',value:'next'},{title:'Отмена',value:'no'}],function(v){if(v==='next'&&remoteSnapshotSame(s,remoteSnapshot()))remoteInput(true);});return;}");
r("subtitle:url+' · HTTPS /echo отвечает; домашний адрес сохранится. Не проверено воспроизведение. Чтобы вернуться, откройте этот режим.'","subtitle:url+' · HTTPS /echo отвечает; домашний адрес сохранится. '+(job.snapshot[job.snapshot.vacant]?'Другой слот будет заменён временно: '+remoteSlotView(job.snapshot,job.snapshot.vacant)+'. ':'')+'Не проверено воспроизведение. Чтобы вернуться, откройте этот режим.'");
r("if(!url){remoteCancel();","if(!url||url===job.snapshot[job.snapshot.vacant]){remoteCancel();");
r("subtitle:'Только ранее сохранённый слот, если его не меняли. Другие настройки не затрагиваем.'","subtitle:x&&x.prior?'Сохранённый адрес: '+x.prior+' · если настройки изменились, восстановите его вручную в прежнем слоте.':'Только ранее сохранённый слот, если его не меняли. Другие настройки не затрагиваем.'");
r("if(broken){if(remoteForget())","if(broken){if(x&&x.prior!==undefined){libraryNotice('Резервная копия сохранена. Проверьте прежний адрес и слот вручную.');return;}if(remoteForget())");
r("if(!x)return;if(!remoteRestoreIfOwned(x,false)){","if(!x)return;if(!remoteRestoreIfOwned(x,false)){");
r("if(window.addEventListener){window.addEventListener('pagehide',remoteInvalidate);","if(window.addEventListener){window.addEventListener('storage',function(e){if(e&&e.key===REMOTE_KEY&&!remoteOwnMarker()){remoteCancel();remoteBroken=true;remoteRender();render();}});window.addEventListener('pagehide',remoteInvalidate);");
r("if(!remoteClearSlot(x))return false;\n      return remoteForget();","if(!remoteClearSlot(x))return false;\n      var end=remoteSnapshot();if(!end||end[x.slot]!==(x.prior||'')||end[x.home]!==s[x.home]||end.selected!==x.home)return false;\n      return remoteForget();");
r("&&remoteClearSlot(x))remoteForget();","&&remoteClearSlot(x)){var end=remoteSnapshot();if(end&&end[x.slot]===(x.prior||'')&&end[x.home]===x.homeValue&&end.selected===x.home)remoteForget();}");
s=s.replaceAll('Нужен свободный слот без общей авторизации.','Без общей авторизации. Другой слот можно использовать временно.');
r("remoteStatus='unchecked',remoteRaw=null;","remoteStatus='unchecked',remoteRaw=null,remotePending=false;");
r("  function remoteSlotView", `  function remoteBackupId(){try{var b=new Uint8Array(16);window.crypto.getRandomValues(b);return Array.prototype.map.call(b,function(v){return ('0'+v.toString(16)).slice(-2);}).join('');}catch(_){return '';}}
  function remoteBackup(x,mode,done){
    var id=x.backup,db,ended=false,timer=setTimeout(function(){finish(false);},4000);
    function finish(v){if(ended)return;ended=true;clearTimeout(timer);if(db)db.close();done(v);}
    try{var req=window.indexedDB.open('crabserver-private-remote',1);
      req.onupgradeneeded=function(){if(!req.result.objectStoreNames.contains('reserve'))req.result.createObjectStore('reserve');};
      req.onerror=req.onblocked=function(){finish(false);};
      req.onsuccess=function(){db=req.result;if(ended){db.close();return;}try{
        var tx=db.transaction('reserve',mode==='read'?'readonly':'readwrite'),st=tx.objectStore('reserve'),result=false,record={url:x.url,home:x.home,slot:x.slot,homeValue:x.homeValue,prior:x.prior};
        function same(v){return v&&v.url===x.url&&v.home===x.home&&v.slot===x.slot&&v.homeValue===x.homeValue&&remoteReserve(v.prior)&&v.prior!==''&&v.prior!==x.url;}
        tx.onabort=tx.onerror=function(){finish(false);};tx.oncomplete=function(){finish(result);};
        if(mode==='write')st.add(record,id);
        var q=st.get(id);q.onsuccess=function(){var v=q.result;if(!same(v))return;
          if(mode==='read')result=v.prior;else if(v.prior===x.prior){result=true;if(mode==='remove')st.delete(id);}
        };
      }catch(_){finish(false);}};
    }catch(_){finish(false);}
  }
  function remoteSlotView`);
r("&&(x.prior===undefined||typeof x.prior==='string'&&x.prior!==''&&x.prior!==x.url&&remoteReserve(x.prior)&&x.present!==false&&!!x.homeValue);","&&(x.backup===undefined?x.prior===undefined:typeof x.backup==='string'&&/^[a-f0-9]{32}$/.test(x.backup)&&x.present!==false&&!!x.homeValue&&(x.prior===undefined||x.prior!==''&&x.prior!==x.url&&remoteReserve(x.prior)));");
r("if(x.prior!==undefined)remoteMode.prior=x.prior;","if(x.backup!==undefined){remoteMode.backup=x.backup;var m=remoteMode;remotePending=true;remoteBackup(m,'read',function(v){remotePending=false;if(remoteMode!==m||!remoteOwnMarker()||!v){remoteBroken=true;remoteRender();return;}m.prior=v;remoteReconcile(false);remoteRender();render();});}");
r("var data=JSON.stringify(x);window.localStorage.setItem","var m={};Object.keys(x).forEach(function(k){if(k!=='prior')m[k]=x[k];});var data=JSON.stringify(m);window.localStorage.setItem");
r("remoteMode=null;remoteRaw=null;remoteBroken=false;","var old=remoteMode;if(old&&old.backup&&old.prior!==undefined)remoteBackup(old,'remove',function(){});remoteMode=null;remoteRaw=null;remoteBroken=false;");
r("return !!remoteMode||remoteBroken;","return !!remoteMode||remoteBroken||remotePending;");
r("!remoteBroken&&!!remoteMode&&remoteOwnMarker()","!remoteBroken&&!remotePending&&!!remoteMode&&remoteOwnMarker()");
r("if(remoteOwnedWrite||!remoteMode)return;","if(remoteOwnedWrite||remotePending||!remoteMode)return;");
r("if(!remoteOwnMarker()||!s||s[x.slot]!==x.url)return false;","if(remotePending||remoteBroken||!remoteOwnMarker()||!s||s[x.slot]!==x.url||x.backup&&x.prior===undefined)return false;");
r("if(s[s.vacant]!=='')x.prior=s[s.vacant];\n    if(!remoteMarkerValid(x))return false;if(!remotePersist(x))","if(s[s.vacant]!==''){x.prior=s[s.vacant];x.backup=job.backup;if(!x.backup||job.prior!==x.prior)return false;}\n    if(!remoteMarkerValid(x))return false;if(!remotePersist(x))");
r("  function remoteConfirm(title,items,choose,onBack){",`  function remoteActivate(job,url,done){
    var s=job.snapshot,prior=s[s.vacant];if(!prior){done(remoteCommit(job,url));return;}
    var id=remoteBackupId(),x={backup:id,url:url,home:s.selected,slot:s.vacant,homeValue:s[s.selected],prior:prior};
    if(!id||!remoteOwnMarker()||!remoteSnapshotSame(s,remoteSnapshot())||remoteJob!==job){done(false);return;}
    remoteBackup(x,'write',function(ok){if(!ok){done(false);return;}remoteBackup(x,'read',function(v){
      if(v!==prior||remoteJob!==job||!remoteOwnMarker()){remoteBackup(x,'remove',function(){});done(false);return;}
      job.backup=id;job.prior=prior;var result=remoteCommit(job,url);if(!result&&(!remoteMode||remoteMode.backup!==id)&&remoteOwnMarker())remoteBackup(x,'remove',function(){});done(result);
    });});
  }
  function remoteConfirm(title,items,choose,onBack){`);
r("if(v==='yes'){if(remoteCommit(job,url)){libraryNotice('Удалённый сервер выбран. Для воспроизведения используйте Lampa.');return;}libraryNotice('Настройки изменились или не сохранились. Проверьте выбор вручную.');}remoteCancel();","if(v==='yes'){if(job.activating)return;job.activating=true;remoteActivate(job,url,function(ok){if(ok){libraryNotice('Удалённый сервер выбран. Для воспроизведения используйте Lampa.');return;}libraryNotice('Настройки изменились или резервная копия не сохранилась. Проверьте выбор вручную.');if(remoteJob===job)remoteCancel();});return;}remoteCancel();");
r("if(s[s.vacant]!==''&&!approved){","if(s[s.vacant]!==''&&!approved){if(!window.indexedDB||!window.crypto||typeof window.crypto.getRandomValues!=='function'){remoteConfirm('Слоты TorrServer',[{title:remoteSlotView(s,'one'),subtitle:remoteSlotView(s,'two')+' · Локальная резервная копия недоступна. Освободите невыбранный слот вручную.',value:'no'}],function(){});return;}");
r("if(broken){if(x&&x.prior!==undefined)","if(broken){if(x&&x.backup)");
r("if(!remoteModeBlocks()){remoteInput();return;}","if(remotePending){libraryNotice('Проверяем локальную резервную копию. Подождите.');return;}if(!remoteModeBlocks()){remoteInput();return;}");
r("  function remoteBackupId(){","  function remoteBackupAvailable(){try{return !!window.indexedDB&&!!window.crypto&&typeof window.crypto.getRandomValues==='function';}catch(_){return false;}}\n  function remoteBackupId(){");
r("!window.indexedDB||!window.crypto||typeof window.crypto.getRandomValues!=='function'","!remoteBackupAvailable()");
r("subtitle:x&&x.prior?'Сохранённый адрес: '+x.prior+' · если настройки изменились, восстановите его вручную в прежнем слоте.'","subtitle:x&&x.prior?'Сохранённый '+(x.slot==='one'?'основной':'резервный')+' адрес: '+x.prior+' · если настройки изменились, восстановите его вручную в этом слоте.'");
r("  // slot, no search or implicit fallback. Marker is local-only, never journaled.","  // slot, no search or implicit fallback. Previous origin only in private IndexedDB.");
r("return !!x&&x.v===1&&!!x.url","return !!x&&(x.v===1&&x.backup===undefined||x.v===2&&!!x.backup)&&!!x.url");
r("remoteMode={v:1,url:x.url","remoteMode={v:x.v,url:x.url");
r("if(s[s.vacant]!==''){x.prior=s[s.vacant];x.backup=job.backup;","if(s[s.vacant]!==''){x.v=2;x.prior=s[s.vacant];x.backup=job.backup;");
r("var REMOTE_KEY='crabserver_remote_mode_v1',","var REMOTE_KEY='crabserver_remote_mode_v1',REMOTE_POINTER='crabserver_remote_backup_v2',");
r("  function remoteBackupAvailable(){","  function remotePointer(id,op){try{var s=window.localStorage,v=s.getItem(REMOTE_POINTER);if(op==='read')return v;if(op==='set'&&v===null){s.setItem(REMOTE_POINTER,id);return s.getItem(REMOTE_POINTER)===id;}if(op==='remove'&&v===id){s.removeItem(REMOTE_POINTER);return s.getItem(REMOTE_POINTER)===null;}return !op&&v===id;}catch(_){return false;}}\n  function remoteBackupAvailable(){");
r("mode==='read'?'readonly':'readwrite'","mode==='read'||mode==='recover'?'readonly':'readwrite'");
r("homeValue:x.homeValue,prior:x.prior};","homeValue:x.homeValue,present:x.present,prior:x.prior};");
r("v.homeValue===x.homeValue&&remoteReserve(v.prior)","v.homeValue===x.homeValue&&v.present===x.present&&remoteReserve(v.prior)");
r("var v=q.result;if(!same(v))return;","var v=q.result;if(mode==='recover'){if(v){v.v=2;v.backup=id;if(remoteMarkerValid(v)&&v.prior!==undefined)result=v;}return;}if(!same(v))return;");
r("if(raw===null||raw===undefined||raw==='')return;","if(raw===null||raw===undefined||raw===''){var id=remotePointer(null,'read');if(id===null)return;if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id)){remoteBroken=true;return;}remotePending=true;remoteBackup({backup:id},'recover',function(m){remotePending=false;if(!m||!remotePointer(id)||!remoteOwnMarker()){remoteBroken=true;remoteRender();return;}remoteMode=m;if(!remotePersist(m)){remoteBroken=true;remoteRender();return;}remoteReconcile(false);remoteRender();render();});return;}");
r("if(x.backup!==undefined){remoteMode.backup=x.backup;","if(x.backup!==undefined){remoteMode.backup=x.backup;if(!remotePointer(x.backup)){remoteBroken=true;return;}");
r("if(remoteMode!==m||!remoteOwnMarker()||!v)","if(remoteMode!==m||!remoteOwnMarker()||!remotePointer(m.backup)||!v)");
r("try{if(!remoteOwnMarker())return false;window.localStorage.removeItem(REMOTE_KEY);","try{if(!remoteOwnMarker()||remoteMode&&remoteMode.backup&&!remotePointer(remoteMode.backup)||!remoteMode&&remotePointer(null,'read')!==null)return false;window.localStorage.removeItem(REMOTE_KEY);");
r("var old=remoteMode;if(old&&old.backup&&old.prior!==undefined)remoteBackup(old,'remove',function(){});remoteMode=null;remoteRaw=null;","var old=remoteMode;remoteRaw=null;if(old&&old.backup){if(!remotePointer(old.backup,'remove')){remoteBroken=true;return false;}if(old.prior!==undefined)remoteBackup(old,'remove',function(){});}remoteMode=null;");
r("!!remoteMode&&remoteOwnMarker()&&!remoteMode.detached","!!remoteMode&&remoteOwnMarker()&&(!remoteMode.backup||remotePointer(remoteMode.backup))&&!remoteMode.detached");
r("x.backup&&x.prior===undefined","x.backup&&(x.prior===undefined||!remotePointer(x.backup))");
r("if(!remoteOwnMarker()){remoteBroken=true;remoteCancel();","if(!remoteOwnMarker()||x.backup&&!remotePointer(x.backup)){remoteBroken=true;remoteCancel();");
r("x.backup=job.backup;if(!x.backup||job.prior!==x.prior)","x.backup=job.backup;if(!x.backup||!remotePointer(x.backup)||job.prior!==x.prior)");
r("homeValue:s[s.selected],prior:prior};","homeValue:s[s.selected],present:s.present,prior:prior};");
r("job.backup=id;job.prior=prior;","if(!remotePointer(id,'set')){if(!remotePointer(id))remoteBackup(x,'remove',function(){});else remoteBroken=true;done(false);return;}job.backup=id;job.prior=prior;");
r("&&remoteOwnMarker())remoteBackup(x,'remove',function(){});done(result);","&&remoteOwnMarker()&&remotePointer(id,'remove'))remoteBackup(x,'remove',function(){});done(result);");
r("e.key===REMOTE_KEY&&!remoteOwnMarker()","(e.key===REMOTE_KEY&&!remoteOwnMarker()||e.key===REMOTE_POINTER&&remoteMode&&remoteMode.backup&&!remotePointer(remoteMode.backup))");
r("window.localStorage.getItem(REMOTE_KEY)===remoteRaw;","window.localStorage.getItem(REMOTE_KEY)===remoteRaw&&(!remoteMode||!remoteMode.backup||remotePointer(remoteMode.backup));");
r("if(!remoteMarkerValid(x)){remoteBroken=true;return;}remoteMode=","if(!remoteMarkerValid(x)||x.v===1&&remotePointer(null,'read')!==null){remoteBroken=true;return;}remoteMode=");
r("if(!remoteOwnMarker()||remoteMode&&remoteMode.backup&&!remotePointer(remoteMode.backup)||!remoteMode&&remotePointer(null,'read')!==null)","if(!remoteOwnMarker()||!remoteMode&&remotePointer(null,'read')!==null)");
r("&&(!remoteMode.backup||remotePointer(remoteMode.backup))&&!remoteMode.detached","&&!remoteMode.detached");
r("x.backup&&(x.prior===undefined||!remotePointer(x.backup))","x.backup&&x.prior===undefined");
r("if(!remoteOwnMarker()||x.backup&&!remotePointer(x.backup)){","if(!remoteOwnMarker()){");
const desc='Подключить свой HTTPS-сервер вручную. Без общей авторизации. Другой слот можно использовать временно. Нет своего сервера? Аренда TorrServer: tsarea.tv. Есть ограниченный демодоступ. Сторонний сервис; условия на сайте.';
if(s.split("'"+desc+"'").length!==3)throw Error('description');
s=s.replaceAll("'"+desc+"'","REMOTE_DESCRIPTION");
r("  function remoteRender(){","  var REMOTE_DESCRIPTION='Свой HTTPS-сервер без общей авторизации; другой слот можно занять временно. Аренда TorrServer: tsarea.tv (ограниченный демодоступ). Условия на сайте стороннего сервиса.';\n  function remoteRender(){");
r("Сначала выберите домашний сервер. Для временного подключения нужен безопасный адрес в другом слоте (без пути, параметров и логина). Ничего не изменено.","Выберите домашний сервер. Другой адрес должен быть без пути, параметров и логина. Ничего не изменено.");
r("Домашний адрес останется без изменений.","Домашний адрес не меняется.");
r("Временно заменить. Прежний адрес сохранится локально; при выходе восстановим, если настройки не менялись.","Временно заменить; прежний адрес сохраним и восстановим, если настройки не менялись.");
r("Локальная резервная копия недоступна. Освободите невыбранный слот вручную.","Копия недоступна. Освободите другой слот вручную.");
r("Настройки изменились или резервная копия не сохранилась. Проверьте выбор вручную.","Настройки или копия не подтвердились. Проверьте выбор вручную.");
r("Проверяем локальную резервную копию. Подождите.","Проверяем локальную копию…");
r("Резервная копия сохранена. Проверьте прежний адрес и слот вручную.","Копия сохранена. Проверьте прежний адрес вручную.");
r("если настройки изменились, восстановите его вручную в этом слоте.","при изменениях восстановите адрес вручную.");
r("  function remoteInput(approved){","  function remoteSlots(s,msg){remoteConfirm('Слоты TorrServer',[{title:remoteSlotView(s,'one'),subtitle:remoteSlotView(s,'two')+' · '+msg,value:'no'}],function(){});}\n  function remoteInput(approved){");
r("if(plan.snapshot)remoteConfirm('Слоты TorrServer',[{title:remoteSlotView(plan.snapshot,'one'),subtitle:remoteSlotView(plan.snapshot,'two')+' · '+plan.error,value:'no'}],function(){});","if(plan.snapshot)remoteSlots(plan.snapshot,plan.error);");
r("remoteConfirm('Слоты TorrServer',[{title:remoteSlotView(s,'one'),subtitle:remoteSlotView(s,'two')+' · Копия недоступна. Освободите другой слот вручную.',value:'no'}],function(){});","remoteSlots(s,'Копия недоступна. Освободите другой слот вручную.');");
r("Клиент не поддерживает безопасное отслеживание изменений настроек.","Клиент не поддерживает надёжное отслеживание настроек.");
r("Настройки серверов не удалось однозначно прочитать. Ничего не изменено.","Не удалось прочитать настройки серверов. Ничего не изменено.");
r("В Lampa сохранены общие данные авторизации. Удалённый режим их не использует и не очищает. Нужен отдельный клиент без этих данных.","В Lampa есть общая авторизация. Не меняем и не передаём её. Нужен клиент без этих данных.");
r("Введите полный HTTPS-адрес: только домен или публичный IPv4 и необязательный порт. Без пути, параметров и логина.","Введите HTTPS-домен или публичный IPv4, порт по желанию. Без пути, параметров и логина.");
r("Проверяем только указанный сервер…","Проверяем указанный сервер…");
r("Другой слот будет заменён временно: ","Временно заменим: ");
r("Не проверено воспроизведение. Чтобы вернуться, откройте этот режим.","Воспроизведение не проверено. Возврат в этом разделе.");
r("Удалённый сервер выбран. Для воспроизведения используйте Lampa.","Сервер выбран. Воспроизведение — в Lampa.");
r("Удалённый режим завершён: адрес изменён в Lampa. Настройки не изменены.","Адрес изменён в Lampa. Удалённый режим завершён.");
r("Удалённый режим остановлен: в Lampa появилась авторизация. Домашний выбор восстановлен, данные авторизации не изменены.","Появилась авторизация. Домашний выбор восстановлен, авторизация не изменена.");
r("Домашний адрес или выбор изменён. Выберите домашний сервер в настройках TorrServer, затем завершите режим.","Настройки изменились. Восстановите домашний выбор в TorrServer, затем завершите режим.");
r("if(remoteOwnedWrite||remotePending||!remoteMode)return;","if(remoteOwnedWrite||remotePending||remoteBroken||!remoteMode||remoteMode.backup&&remoteMode.prior===undefined)return;");
r("Копия сохранена. Проверьте прежний адрес вручную.","Копия не подтверждена. Адреса не меняем.");
r("var s=job.snapshot,x={v:1,url:url","var s=job.snapshot;if(!s[s.vacant]&&remotePointer(null,'read')!==null)return false;var x={v:1,url:url");
r("e.key===REMOTE_POINTER&&remoteMode&&remoteMode.backup&&!remotePointer(remoteMode.backup)","e.key===REMOTE_POINTER&&(!remoteMode||remoteMode.backup&&!remotePointer(remoteMode.backup))");
fs.writeFileSync(out,s);console.log(out,Buffer.byteLength(s),crypto.createHash('sha256').update(s).digest('hex'));

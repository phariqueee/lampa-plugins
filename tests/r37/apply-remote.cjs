const fs=require('fs'),path=require('path'),crypto=require('crypto');const root=__dirname,src=fs.readFileSync(path.join(root,'baseline-r36.js'),'utf8');if(crypto.createHash('sha256').update(src).digest('hex')!=='374506ad72f1e4962de854bc20b0a315745b7022960028aa4f6f377c912f7779')throw Error('wrong baseline');let s=src;const block=fs.readFileSync(path.join(root,'remote-block.txt'),'utf8').replace(/^\ufeff/,'').trimEnd();function one(a,b){if(s.split(a).length!==2)throw Error('anchor: '+a);s=s.replace(a,b)}function guard(header,statement){one('\n'+header,'\n'+header+'\n    '+statement)}
one('  function normalize(url) {',block+'\n  function normalize(url) {');
// Suppress the existing home server paths, including native bridge, while the
// local marker is active / detached / damaged. Remote requests are explicit only.
guard('  function addresses() {','if (remoteModeBlocks()) return [];');
guard('  function canSyncSelection() {','if (remoteModeBlocks()) return false;');
guard('  function scheduleSelectionRecovery(delay, resumeOnly) {','if (remoteModeBlocks()) return;');
guard('  function startForegroundSelectionPoll() {','if (remoteModeBlocks()) return;');
guard('  function configuredAuth(item) {',"if (remoteModeBlocks()) return '';");
guard('  function browserEcho(item, done) {',"if (remoteModeBlocks()) {done(0,'',false);return;}");
guard('  function getEcho(item, done) {',"if (remoteModeBlocks()) {done(0,'',false);return;}");
guard('  function label() {','if (remoteModeBlocks()) return remoteLabel();');
guard('  function color() {',"if(remoteModeBlocks())return remoteIsActive()&&remoteStatus==='verified'?'#25c768':'#e5b34d';");
guard('  function recordServer(result) {','if (remoteModeBlocks()) return;');
guard('  function renderSearchControl() {','if(remoteModeBlocks()){if(searchTimer){clearTimeout(searchTimer);searchTimer=null;}setOwnRowVisible(searchRow,false);return;}');
guard('  function detailStatus(status) {','if(remoteModeBlocks())return {name:remoteLabel(),description:remoteDescription()};');
guard('  function render() {','remoteRender();');
one('      setOwnRowVisible(applyRow,!smartChooserHidden());','      setOwnRowVisible(applyRow,!remoteModeBlocks()&&!smartChooserHidden());');
one('    setOwnRowVisible(diagnosticsRow,torrentPlayerInner());','    setOwnRowVisible(diagnosticsRow,!remoteModeBlocks()&&torrentPlayerInner());');
one('  function supportJournalRecord(code,status){try{','  function supportJournalRecord(code,status){if(remoteModeBlocks())return false;try{');
guard('  function show(state, kind, url, detail) {','if(remoteModeBlocks()){render();return;}');
guard('  function check(allowScan, manual, startup) {','if(remoteModeBlocks()){render();return;}');
guard('  function manualFind() {','if(remoteModeBlocks()){remoteMenu();return;}');
guard('  function reportLampaOrigin(done) {','if(remoteModeBlocks()){if(done)done(false);return;}');
guard('  function connectCandidate(candidate, replaceSlot) {','if(remoteModeBlocks())return;');
guard('  function useFound() {','if(remoteModeBlocks()){remoteMenu();return;}');
guard('  function showChooser() {','if(remoteModeBlocks())return;');
guard('  function smartServerEnabled() {','if(remoteModeBlocks())return false;');
guard('  function acceptNativeSmartMode(mode){','if(remoteModeBlocks())return false;');
guard('  function refreshNativeSmartMode(){','if(remoteModeBlocks())return Promise.resolve(null);');
guard('  function smartServerRun(activity, done, startupOnly) {',"if(remoteModeBlocks()){if(done)done('remote-mode');return;}");
guard('  function smartServerStartup() {','if(remoteModeBlocks())return;');
guard('  function smartServerSettingChange(value) {',"if(remoteModeBlocks()){libraryNotice('Домашний умный выбор приостановлен. Сначала завершите удалённый режим.');return;}");
one('      if(!e||smartServerOwnedWrite)return;','      if(!e||smartServerOwnedWrite||remoteModeBlocks())return;');
guard('  function activeLibraryServer() {',"if(remoteModeBlocks())return '';");
guard('  function scheduleAutoParser() {','if(remoteModeBlocks())return;');
guard('  function runBandwidthTest(manual, enableAfter) {','if(remoteModeBlocks())return;');
one("      enabled: () => String(Lampa.Storage.get(FAILOVER_AUTO, false)) === 'true',","      enabled: () => !remoteModeBlocks() && String(Lampa.Storage.get(FAILOVER_AUTO, false)) === 'true',");
one("      enabled:function(){return String(Lampa.Storage.get(key,false))==='true'&&torrentPlayerInner();},","      enabled:function(){return !remoteModeBlocks()&&String(Lampa.Storage.get(key,false))==='true'&&torrentPlayerInner();},");
one('    try { installConnectionDiagnostics(); } catch(ignore) {}','    try { installRemoteMode(); } catch(ignore) {}\n    try { installConnectionDiagnostics(); } catch(ignore) {}');
guard('  function scheduleLifecycleRecovery(){','if(remoteModeBlocks())return;');
guard('  function openConnectionDiagnostics(cached){','if(remoteModeBlocks()){remoteMenu();return;}');
one('  var PLUGIN_RELEASE_CODE = 36,','  var PLUGIN_RELEASE_CODE = 37,');
// R37 clarification only; exact UI text and existing fallback controls retained.
one("var message=reason==='no-bridge'?'Для сетевого импорта нужен CrabServer TV на Android.':'Не удалось открыть сетевой импорт. Проверьте связь с CrabServer TV и домашнюю сеть.';", "var message=reason==='no-bridge'?'Для сетевого импорта нужен CrabServer TV 1.0.5 или новее на Android.':'Не удалось открыть сетевой импорт. Для сетевого переноса профиля нужен CrabServer TV 1.0.5 или новее. Если уже установлена — проверьте связь и домашнюю сеть.';");
one("libraryNotice(message+' Короткий код и адрес недоступны.');", "libraryNotice(message+' Короткий код и адрес недоступны.'+(Lampa.Input&&typeof Lampa.Input.edit==='function'?' Доступен текст профиля.':''));");
one("      if(mode==='export')profileShowQr(code);\n      else profileImportFallback('no-bridge');", "      if(mode==='export'){libraryNotice('Для сетевого экспорта нужен CrabServer TV 1.0.5 или новее на Android. Доступен текст профиля.');profileShowQr(code);}\n      else profileImportFallback('no-bridge');");
one("          if(mode==='export')profileShowQr(code);\n          else profileImportFallback('response');", "          if(mode==='export'){libraryNotice('Не удалось открыть сетевой экспорт. Для сетевого переноса профиля нужен CrabServer TV 1.0.5 или новее. Если уже установлена — проверьте связь и домашнюю сеть. Доступен текст профиля.');profileShowQr(code);}\n          else profileImportFallback('response');");
for(const f of ['pretransform-r37.js'])fs.writeFileSync(path.join(root,f),s);console.log('candidate',crypto.createHash('sha256').update(s).digest('hex'),Buffer.byteLength(s));

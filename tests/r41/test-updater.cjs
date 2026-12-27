'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),Module=require('node:module');
const baseline=process.argv[3]?fs.readFileSync(process.argv[3],'utf8'):require('../r40/pinned-r40.cjs')().toString('utf8');
let source=fs.readFileSync(process.argv[2]||__dirname+'/../../c.js','utf8');
const interim=process.argv.includes('--interim');
const marker=/^  var PLUGIN_RELEASE_CODE = (\d+),$/gm;
function version(s) {const m=[...s.matchAll(marker)];assert.equal(m.length,1);return Number(m[0][1]);}
assert.equal(crypto.createHash('sha256').update(baseline).digest('hex'),'6eb9d66d617ca1e6d8cd4f88efefbeeadd020bb68f4a83a2282e1d3dc1dd13a5');
if(interim) {assert.equal(version(source),40);source=source.replace(marker,'  var PLUGIN_RELEASE_CODE = 41,');}
assert.equal(version(source),41);
const size=Buffer.byteLength(source,'utf8');
const m=new Module('acorn-r41-updater');
m._compile(process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'],'acorn-r41-updater.js');
m.exports.parse(source,{ecmaVersion:5});
const page='https://phariqueee.github.io/lampa-plugins/c.js';
const raw='https://raw.githubusercontent.com/phariqueee/lampa-plugins/';
const cdn='https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@';
const manifests=[raw+'main/plugin-update.json','https://phariqueee.github.io/lampa-plugins/plugin-update.json',cdn+'lampa-plugin/plugin-update.json'];
function cdnPin(v){return cdn+'r'+v+'/c.js';}
function rawPin(v){return raw+'r'+v+'/c.js';}
function publish(release,v=version(release)){
  return Object.fromEntries([...manifests.map(u=>[u,JSON.stringify({versionCode:v,ref:'r'+v})]),[page,release],[raw+'main/c.js',release],[cdn+'lampa-plugin/c.js',release],[cdnPin(v),release],[rawPin(v),release]]);
}
function sourceBlock(s) {
  const start=s.indexOf('  function createPluginLinkMigration('),end=s.indexOf('  function collectCompanion(',start);
  assert(start>=0&&end>start,'updater boundaries');
  return s.slice(start,end);
}
function environment(text,opts={}) {
  const list=opts.list||[{url:opts.url||cdnPin(version(text)),status:1,name:'Custom player plugin label',author:'phariqueee',custom:{keep:'data'}},{url:'https://example.test/other.js',status:0,name:'other'}];
  let persisted=opts.persisted??JSON.stringify(list),saves=0;
  let storage={...(opts.storage||{})},readURLs=[],notices=[],optsSeen=[];
  function response(url,data) {
    if(data===undefined||data===null||data instanceof Error)return Promise.reject(data||Error('offline'));
    let override={};
    if(typeof data==='object'&&!Buffer.isBuffer(data)){override=data.override||{};data=data.data;}
    const bytes=Buffer.isBuffer(data)?data:Buffer.from(data,'utf8');
    const parts=[];
    for(let i=0;i<bytes.length;i+=19997)parts.push(bytes.subarray(i,i+19997));
    return Promise.resolve({status:200,redirected:false,url,headers:{get:()=>opts.noContentLength?null:String(bytes.length)},
      body:{getReader:()=>({read:async()=>parts.length?{done:false,value:parts.shift()}:{done:true}})},...override});
  }
  const Lampa={Plugins:{get:()=>list.slice(),save(){saves++;if(opts.failSave&&saves===1)throw Error('save');if(!opts.noPersist)persisted=JSON.stringify(list);}},
    Storage:{value:key=>key==='plugins'?persisted:storage[key],
      get:(key,def)=>Object.prototype.hasOwnProperty.call(storage,key)?storage[key]:def,set:(key,val)=>{storage[key]=val;}}};
  const ctx={Lampa,Promise,URL,AbortController,TextDecoder,setTimeout,clearTimeout,libraryNotice:s=>notices.push(s),fetch:(u,config)=>{
    optsSeen.push(config);readURLs.push(u);opts.onRead?.(u,{list,storage,persist:()=>persisted=JSON.stringify(list)});
    return response(u,opts.responses?.[u]);
  }};
  const exported=vm.runInNewContext(sourceBlock(text)+'\n({checkPluginVersion,readPluginPublicText,createPluginLinkMigration})',ctx);
  return {run:exported.checkPluginVersion,read:exported.readPluginPublicText,factory:exported.createPluginLinkMigration,list,storage,readURLs,optsSeen,notices,saves:()=>saves,persisted:()=>persisted};
}
const checked=[];
async function test(name,fn){await fn();checked.push(name);console.log('PASS '+name);}
function unchanged(e,expected) {assert.equal(e.saves(),0);assert.equal(e.persisted(),expected);}
const markerKey='crabserver_plugin_auto_fallback',enabledKey='crabserver_plugin_auto_link';
const future=source.replace(marker,'  var PLUGIN_RELEASE_CODE = 42,')+'\n// '+ 'ю'.repeat(35000)+'\n';
assert(Buffer.byteLength(future)>524288 && Buffer.byteLength(future)<1048576);
(async()=>{
  if (!interim){
    await test('R41 actual combined release bytes fit the immutable R40 512 KiB reader',()=>{assert(size<=524288,`actual UTF-8 bytes ${size}`);assert(size>100000);});
    await test('exact old R40 startup migrates pinned R40 -> canonical R41, one save and no metadata loss',async()=>{
      const e=environment(baseline,{responses:publish(source)}),before=JSON.parse(e.persisted());
      await e.run();before[0].url=page;assert.deepEqual(e.list,before);assert.equal(e.persisted(),JSON.stringify(before));assert.equal(e.saves(),1);
      assert.equal(e.readURLs.length,7);assert.equal(e.storage.crabserver_plugin_notice_version,41);
    });
    await test('exact old R40 startup accepts final UTF-8 streamed artifact at old byte cap and pins R41 when Pages stale',async()=>{
      const r=publish(source);r[page]=baseline;r[manifests[2]]=JSON.stringify({versionCode:40,ref:'r40'});
      const e=environment(baseline,{url:page,responses:r,noContentLength:true}),before=JSON.parse(e.persisted());
      await e.run();before[0].url=cdnPin(41);assert.deepEqual(e.list,before);assert.equal(e.persisted(),JSON.stringify(before));assert.equal(e.saves(),1);
    });
    await test('exact old R40 startup refuses a valid-looking R41 artifact 1+ byte over its cap',async()=>{
      const oversized=source+'\n//'+ 'x'.repeat(Math.max(0,524289-size))+'\n';
      assert(Buffer.byteLength(oversized)>524288);
      const e=environment(baseline,{responses:publish(oversized),noContentLength:true}),before=e.persisted();
      await e.run();unchanged(e,before);
    });
  } else console.log('INTERIM ONLY: exact old-R40 transition tests require parent-compacted combined candidate.');
  await test('future R42 beyond old 512 KiB ceiling accepted by actual new R41 bounded reader, canonical verified and unrelated entries preserved',async()=>{
    const e=environment(source,{responses:publish(future),noContentLength:true}),before=JSON.parse(e.persisted());
    await e.run();before[0].url=page;assert.deepEqual(e.list,before);assert.equal(e.persisted(),JSON.stringify(before));assert.equal(e.saves(),1);
    assert.equal(e.storage[markerKey],'');assert(e.optsSeen.every(x=>x.redirect==='error'&&x.credentials==='omit'&&x.cache==='no-store'));
  });
  await test('R42 with Pages stale and jsDelivr pinned offline uses matching raw version-pinned backup, records exact auto fallback',async()=>{
    const r=publish(future);r[page]=source;r[cdnPin(42)]=Error('CDN unavailable');r[manifests[2]]='{"versionCode":41,"ref":"r41"}';
    const e=environment(source,{responses:r}),before=JSON.parse(e.persisted());await e.run();
    before[0].url=rawPin(42);assert.deepEqual(e.list,before);assert.equal(e.saves(),1);assert.equal(e.storage[markerKey],rawPin(42));
  });
  await test('R42 with Pages down and raw pin down uses matching jsDelivr pinned backup',async()=>{
    const r=publish(future);r[page]=null;r[rawPin(42)]=null;
    const e=environment(source,{responses:r});await e.run();assert.equal(e.list[0].url,cdnPin(42));assert.equal(e.storage[markerKey],cdnPin(42));assert.equal(e.saves(),1);
  });
  await test('same-version conflicting bytes at either pin or stable mirror stop all writes',async()=>{
    for(const url of [cdnPin(42),rawPin(42),page,raw+'main/c.js',cdn+'lampa-plugin/c.js']){
      const r=publish(future);r[url]=future+'\n// different bytes';const e=environment(source,{responses:r}),before=e.persisted();await e.run();unchanged(e,before);
    }
  });
  await test('both pinned sources current but all stable branches stale/unavailable: no mutation',async()=>{
    const r=publish(future);r[page]=source;r[raw+'main/c.js']=null;r[cdn+'lampa-plugin/c.js']=source;
    const e=environment(source,{responses:r}),before=e.persisted();await e.run();unchanged(e,before);
  });
  await test('both pins unavailable: current canonical stays, existing noncanonical is not rewritten',async()=>{
    const r=publish(future);r[cdnPin(42)]=null;r[rawPin(42)]=null;
    for(const url of [page,cdnPin(41),rawPin(41)]){const e=environment(source,{url,responses:r}),before=e.persisted();await e.run();unchanged(e,before);}
  });
  await test('same-version tracked raw fallback restores verified Pages and clears marker',async()=>{
    const e=environment(source,{url:rawPin(41),responses:publish(source),storage:{[markerKey]:rawPin(41)}});await e.run();
    assert.equal(e.list[0].url,page);assert.equal(e.storage[markerKey],'');assert.equal(e.saves(),1);
  });
  await test('same-version tracked CDN fallback switches only to corroborated raw pin if both Pages and CDN pin are unavailable',async()=>{
    const r=publish(source);r[page]=null;r[cdnPin(41)]=null;
    const e=environment(source,{url:cdnPin(41),responses:r,storage:{[markerKey]:cdnPin(41)}});await e.run();
    assert.equal(e.list[0].url,rawPin(41));assert.equal(e.storage[markerKey],rawPin(41));assert.equal(e.saves(),1);
  });
  await test('same-version existing verified fallback remains selected when Pages is unavailable',async()=>{
    const r=publish(source);r[page]=null;
    const e=environment(source,{url:rawPin(41),responses:r,storage:{[markerKey]:rawPin(41)}}),before=e.persisted();await e.run();unchanged(e,before);assert.equal(e.storage[markerKey],rawPin(41));
  });
  await test('same-version manually pinned link with no marker, stale marker, opted-out marker, and canonical link do not trigger artifact downloads',async()=>{
    for(const opts of [{url:cdnPin(41)},{url:rawPin(41),storage:{[markerKey]:cdnPin(41)}},{url:rawPin(41),storage:{[markerKey]:rawPin(41),[enabledKey]:false}},{url:page},{url:page,storage:{[markerKey]:rawPin(41)}}]){
      const e=environment(source,{...opts,responses:publish(source)}),before=e.persisted();await e.run();unchanged(e,before);assert.deepEqual(e.readURLs,manifests);
    }
  });
  await test('explicit opt-out, disable, duplicate, encoded alias or mismatching persisted list prevents artifact reads and changes',async()=>{
    const entry=u=>({url:u,status:1,name:'user'});
    for(const opts of [
      {storage:{[enabledKey]:false}},
      {list:[{...entry(cdnPin(41)),status:0}]},
      {list:[entry(cdnPin(41)),entry(rawPin(41))]},
      {list:[entry(cdnPin(41)),entry(rawPin(41)+'?query')]},
      {list:[entry(raw+'r0041/c.js')]},
      {persisted:'[]'}
    ]){
      const e=environment(source,{...opts,responses:publish(future)}),before=e.persisted();await e.run();unchanged(e,before);assert.deepEqual(e.readURLs,manifests);
    }
  });
  await test('user withdrawal or concurrent edit while reads pending prevents save and marker',async()=>{
    for(const event of ['optout','entry','foreign']){
      const e=environment(source,{responses:publish(future),onRead:(u,x)=>{if(u===page){
        if(event==='optout')x.storage[enabledKey]=false;
        else if(event==='entry'){x.list[0].status=0;x.persist();}
        else{x.list[1].name='changed';x.persist();}
      }}});await e.run();assert.equal(e.saves(),0);assert.equal(e.storage[markerKey],undefined);assert.equal(e.list[0].url,cdnPin(41));
    }
  });
  await test('save failure rolls back only own URL and never records marker',async()=>{
    const e=environment(source,{responses:publish(future),failSave:true}),before=e.persisted();await e.run();
    assert.equal(e.persisted(),before);assert.equal(e.saves(),2);assert.equal(e.storage[markerKey],undefined);
  });
  await test('new cap rejects streamed actual UTF-8 content over 1 MiB, even when JS character count fits',async()=>{
    const over=source.replace(marker,'  var PLUGIN_RELEASE_CODE = 42,')+'\n//'+ 'ю'.repeat(290000)+'\n';
    assert(Buffer.byteLength(over)>1048576);assert(over.length<=1048576);
    const e=environment(source,{responses:publish(over),noContentLength:true}),before=e.persisted();await e.run();unchanged(e,before);
  });
  await test('read rejects oversized Content-Length, invalid UTF8, redirect/final URL mismatch and non-200',async()=>{
    for(const data of [
      {data:'a',override:{headers:{get:()=>String(1048577)}}},
      Buffer.from([255]),{data:'a',override:{redirected:true}},{data:'a',override:{url:'https://evil.test'}},{data:'a',override:{status:403}}
    ]){
      const e=environment(source,{responses:{[page]:data}});assert.equal(await e.read(page,1048576),null);
    }
  });
  await test('untrusted malformed/duplicate/future manifest, missing target and stale manifest never cause downgrade',async()=>{
    for(const text of ['{"versionCode":40,"ref":"r40"}','{"versionCode":42,"ref":"r43"}','{"versionCode":42,"versionCode":41,"ref":"r41"}','{"versionCode":43,"ref":"r43"}']){
      const responses=Object.fromEntries(manifests.map(u=>[u,text]));const e=environment(source,{responses}),before=e.persisted();await e.run();unchanged(e,before);
    }
  });
  console.log(`PASS ${checked.length} actual production updater groups; candidate ${size} UTF-8 bytes; SHA256 ${crypto.createHash('sha256').update(source).digest('hex')}; full ES5 parse`);
})().catch(err=>{console.error(err);process.exitCode=1;});

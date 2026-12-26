const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../../c.js','utf8');
const original=fs.readFileSync(__dirname+'/r31.js','utf8');
const block=source.slice(source.indexOf('  function createPluginLinkMigration('),source.indexOf('\n  var PLUGIN_RELEASE_CODE = 40,'));
const production=source.slice(source.indexOf('\n  var PLUGIN_RELEASE_CODE = 40,'),source.indexOf('  // No persistent timer:'));
const {createPluginLinkMigration:create}=vm.runInNewContext(block+'\n({createPluginLinkMigration})',{Promise,Number,Array,JSON,URL});
const page='https://phariqueee.github.io/lampa-plugins/c.js';
const cdn='https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@';
const raw='https://raw.githubusercontent.com/phariqueee/lampa-plugins/';
const manifestURLs=[raw+'main/plugin-update.json','https://phariqueee.github.io/lampa-plugins/plugin-update.json',cdn+'lampa-plugin/plugin-update.json'];
const artifacts=[page,raw+'main/c.js',cdn+'lampa-plugin/c.js',cdn+'r40/c.js'];
const r32=fs.readFileSync(__dirname+'/c.js.orig','utf8'),r33=fs.readFileSync(__dirname+'/r33.js','utf8'),r34=fs.readFileSync(__dirname+'/r34.js','utf8'),old=fs.readFileSync(__dirname+'/r35.js','utf8'),r36=fs.readFileSync(__dirname+'/r36.js','utf8'),r37=fs.readFileSync(__dirname+'/r37.js','utf8'),r38=fs.readFileSync(__dirname+'/r38.js','utf8'),r39=fs.readFileSync(__dirname+'/r39.js','utf8'),newer=source;
function fake(version=32){return JSON.stringify({versionCode:version,ref:'r'+version})}
function entry(url=cdn+'cs/c.js',status=1){return{url,status,name:'Краб',author:'phariqueee',custom:{keep:'data'}}}
function environment(opts={}) {
  let list=opts.list||[entry(),{url:'https://example.test/other.js',status:0,name:'other'}];
  let persisted=opts.persisted??JSON.stringify(list),approved=opts.approved!==false,reads=[],saves=0;
  let responses=new Map(Object.entries(opts.responses||{[page]:newer,[raw+'main/c.js']:newer,[cdn+'lampa-plugin/c.js']:newer,[cdn+'r40/c.js']:newer}));
  const plugins={get:()=>opts.clones?JSON.parse(JSON.stringify(list)):list.slice(),save(){saves++;if(opts.failSave&&saves===1)throw Error('save');if(opts.noPersist)return;persisted=JSON.stringify(list)}};
  let controller=create({plugins:opts.noAPI?null:plugins,storage:opts.noStorage?{}:{value:()=>persisted},approved:()=>approved,
    read:(u,m)=>{reads.push([u,m]);opts.onRead?.(u,{list,setApproved:v=>approved=v,persist:()=>persisted=JSON.stringify(list)});let val=responses.get(u);return val instanceof Error?Promise.reject(val):Promise.resolve(val)}});
  return {controller,list,reads,saves:()=>saves,persisted:()=>persisted,setApproved:v=>approved=v};
}
let n=0;async function test(name,fn){await fn();n++;console.log('PASS '+name)}
(async()=>{
  let h=environment().controller;
  await test('exact R31/R32/R33/R34/R35 markers and R36/R37 markers; no ambiguity',()=>{assert.equal(h.artifactVersion(original),31);assert.equal(h.artifactVersion(r32),32);assert.equal(h.artifactVersion(r33),33);assert.equal(h.artifactVersion(r34),34);assert.equal(h.artifactVersion(old),35);assert.equal(h.artifactVersion(r36),36);assert.equal(h.artifactVersion(r37),37);assert.equal(h.artifactVersion(r38),38);assert.equal(h.artifactVersion(r39),39);assert.equal(h.artifactVersion(newer),40);assert.equal(h.artifactVersion(newer+'\n  var PLUGIN_RELEASE_CODE = 32,\n'),0);assert.equal(h.artifactVersion('no plugin'),0);assert.equal(h.artifactVersion(newer+'x'.repeat(540000)),0)});
  await test('strict manifest accepts only two canonical keys and exact matching ref',()=>{assert.equal(h.manifest(fake(32)),32);assert.equal(h.manifest('{ "ref": "r32", "versionCode": 32 }'),32);for(const s of ['{"versionCode":32,"ref":"r33"}','{"versionCode":32,"ref":"r32","url":"https://evil.test"}','{"versionCode":"32","ref":"r32"}','{"versionCode":1,"ref":"r1"}','{"versionCode":32,"versionCode":33,"ref":"r33"}','{"versionCode":32,"ref":"r32","ref":"r32"}','{"versionCode":3.2e1,"ref":"r32"}','[]','null','garbage'])assert.equal(h.manifest(s),0,s)});
  await test('all three stable manifests, no preview and max valid version wins despite stale/TLS failures',async()=>{let e=environment({responses:{[manifestURLs[0]]:Error('TLS'),[manifestURLs[1]]:fake(31),[manifestURLs[2]]:fake(32)}});assert.equal(await e.controller.readManifest(),32);assert.deepEqual(e.reads.map(x=>x[0]),manifestURLs);assert(e.reads.every(x=>x[1]===2048));assert.equal(e.saves(),0)});
  await test('all invalid manifests result zero',async()=>{let e=environment({responses:Object.fromEntries(manifestURLs.map(u=>[u,'bad']))});assert.equal(await e.controller.readManifest(),0);assert.equal(e.saves(),0)});
  await test('opt-out no artifacts, no writes',async()=>{let e=environment({approved:false});assert.equal(await e.controller.migrate(40,39),'not-approved');assert.equal(e.reads.length,0);assert.equal(e.saves(),0)});
  await test('same/older version no writes',async()=>{let e=environment();for(let x of [30,31,32,33,34,35,36,37,38,39,0,1000000])assert.equal(await e.controller.migrate(x,39),'not-newer');assert.equal(e.reads.length,0);assert.equal(e.saves(),0)});
  await test('preserve serving current permanent Pages, no duplicate and no save',async()=>{let e=environment({list:[entry(page)]});assert.equal(await e.controller.migrate(40,39),'already-current');assert.equal(e.list[0].url,page);assert.equal(e.saves(),0)});
  await test('serving permanent Pages stays unchanged when pinned CDN is down',async()=>{let e=environment({list:[entry(page)],responses:{[page]:newer,[raw+'main/c.js']:Error('TLS'),[cdn+'lampa-plugin/c.js']:newer,[cdn+'r40/c.js']:Error('offline')}});assert.equal(await e.controller.migrate(40,39),'already-current');assert.equal(e.saves(),0)});
  await test('old CS CDN alias migrates to verified permanent Pages, preserves exact metadata and other plugin',async()=>{let e=environment();let before=structuredClone(e.list);assert.equal(await e.controller.migrate(40,39),'updated');before[0].url=page;assert.deepEqual(e.list,before);assert.equal(e.persisted(),JSON.stringify(before));assert.equal(e.saves(),1);assert.deepEqual(e.reads.map(x=>x[0]),artifacts)});
  await test('a known R29 pinned alias migrates to permanent Pages',async()=>{let e=environment({list:[entry(cdn+'r29/c.js')]});assert.equal(await e.controller.migrate(40,39),'updated');assert.equal(e.list[0].url,page)});
  await test('R33/R34/R35/R36/R37/R38/R39 installed by stable or pinned URL upgrades normally to R40 without duplicate entry',async()=>{for(const u of [page,cdn+'r33/c.js',cdn+'r34/c.js',cdn+'r35/c.js',cdn+'r36/c.js',cdn+'r37/c.js',cdn+'r38/c.js',cdn+'r39/c.js']){let e=environment({list:[entry(u)]});assert.equal(await e.controller.migrate(40,39),u===page?'already-current':'updated');assert.equal(e.list.length,1);assert.equal(e.list[0].url,page);}});
  await test('Huawei unavailable or stale Pages falls back only to matching verified stable release',async()=>{for(const stale of [old,Error('TLS')]){let e=environment({list:[entry(page)],responses:{[page]:stale,[raw+'main/c.js']:Error('TLS'),[cdn+'lampa-plugin/c.js']:newer,[cdn+'r40/c.js']:newer}});assert.equal(await e.controller.migrate(40,39),'updated');assert.equal(e.list[0].url,cdn+'r40/c.js');assert.equal(e.saves(),1)}});
  await test('pinned already current and Pages stale, no save',async()=>{let e=environment({list:[entry(cdn+'r40/c.js')],responses:{[page]:old,[raw+'main/c.js']:old,[cdn+'lampa-plugin/c.js']:newer,[cdn+'r40/c.js']:newer}});assert.equal(await e.controller.migrate(40,39),'already-current');assert.equal(e.saves(),0)});
  await test('pinned target missing, wrong marker, or too big; no mutation',async()=>{for(const bad of [null,old,newer+'x'.repeat(530000)]){let e=environment({responses:{[page]:newer,[raw+'main/c.js']:newer,[cdn+'lampa-plugin/c.js']:newer,[cdn+'r40/c.js']:bad}});assert.equal(await e.controller.migrate(40,39),'artifact-unverified');assert.equal(e.saves(),0);assert.equal(e.list[0].url,cdn+'cs/c.js')}});
  await test('no stable source matching pinned, no mutation',async()=>{let e=environment({responses:{[page]:old,[raw+'main/c.js']:old,[cdn+'lampa-plugin/c.js']:Error('TLS'),[cdn+'r40/c.js']:newer}});assert.equal(await e.controller.migrate(40,39),'artifact-unverified');assert.equal(e.saves(),0)});
  await test('conflicting same-version stable bytes; reject even with one match',async()=>{let e=environment({responses:{[page]:newer+'\n//x',[raw+'main/c.js']:newer,[cdn+'lampa-plugin/c.js']:newer,[cdn+'r40/c.js']:newer}});assert.equal(await e.controller.migrate(40,39),'artifact-unverified');assert.equal(e.saves(),0)});
  await test('disabled own plugin remains unchanged',async()=>{for(let value of [false,0,'0',undefined]){let x=entry();x.status=value;let e=environment({list:[x]});assert.equal(await e.controller.migrate(40,39),'ambiguous-or-unsupported');assert.equal(e.saves(),0);assert.equal(e.reads.length,0)}});
  await test('duplicate enabled/disabled own aliases; no write, no remove',async()=>{for(let status of [0,1]){let e=environment({list:[entry(page),entry(cdn+'r29/c.js',status)]});assert.equal(await e.controller.migrate(40,39),'ambiguous-or-unsupported');assert.equal(e.saves(),0);assert.equal(e.list.length,2)}});
  await test('unrecognized host or arbitrary SHA never writable',async()=>{for(let url of ['https://evil.test/c.js',cdn+'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef/c.js',cdn+'r0031/c.js',cdn+'r999999/c.js','https://phariqueee.github.io.evil.test/lampa-plugins/c.js',page+'?x=1',page+'#x',cdn+'r31/c.js?x=1','http://phariqueee.github.io/lampa-plugins/c.js']){let e=environment({list:[entry(url)]});assert.equal(await e.controller.migrate(40,39),'ambiguous-or-unsupported',url);assert.equal(e.saves(),0);assert.equal(e.reads.length,0)}});
  await test('ambiguous query alias alongside valid own URL prevents migration',async()=>{let e=environment({list:[entry(page),entry(cdn+'r31/c.js?x=1')]});assert.equal(await e.controller.migrate(40,39),'ambiguous-or-unsupported');assert.equal(e.saves(),0)});
  await test('normalized and encoded own lookalikes alongside valid entry block migration',async()=>{for(const url of ['HTTPS://PHARIQUEEE.GITHUB.IO/lampa-plugins/c.js','http://phariqueee.github.io/lampa-plugins/c.js','https://phariqueee.github.io/lampa-plugins/%63.js','https://cdn.jsdelivr.net/gh/PHARIQUEEE/lampa-plugins@r31/c.js']){let e=environment({list:[entry(page),entry(url)]});assert.equal(await e.controller.migrate(40,39),'ambiguous-or-unsupported',url);assert.equal(e.saves(),0)}});
  await test('no own entry / unsupported public API or persisted list diverges',async()=>{for(let options of [{list:[entry('https://another.test/plugin.js')]},{noAPI:true},{noStorage:true},{persisted:'[]'},{persisted:'junk'}]){let e=environment(options);assert.equal(await e.controller.migrate(40,39),'ambiguous-or-unsupported');assert.equal(e.saves(),0)}});
  await test('non-shallow get (incompatible old app) aborts at write',async()=>{let e=environment({clones:true});assert.equal(await e.controller.migrate(40,39),'changed');assert.equal(e.saves(),0)});
  await test('consent withdrawn while network pending; no writes',async()=>{let e=environment({onRead:(u,x)=>x.setApproved(false)});assert.equal(await e.controller.migrate(40,39),'not-approved');assert.equal(e.saves(),0)});
  await test('user disables or alters plugin / foreign list while request pending; no writes',async()=>{for(let op of [x=>x.list[0].status=0,x=>x.list[0].url='https://else.test',x=>x.list[1].name='new name',x=>x.list.push(entry(page))]){let e=environment({onRead:(u,x)=>{if(u===page){op(x);x.persist()}}});assert.equal(await e.controller.migrate(40,39),'changed');assert.equal(e.saves(),0)}});
  await test('failed save rolls back only own URL and persists prior JSON',async()=>{let e=environment({failSave:true});let before=e.persisted();assert.equal(await e.controller.migrate(40,39),'save-rolled-back');assert.equal(e.persisted(),before);assert.equal(e.list[0].url,cdn+'cs/c.js');assert.equal(e.saves(),2)});
  await test('silent persist failure detected and prior entry rolled back',async()=>{let e=environment({noPersist:true});let before=e.persisted();assert.equal(await e.controller.migrate(40,39),'save-rolled-back');assert.equal(e.persisted(),before);assert.equal(e.list[0].url,cdn+'cs/c.js');assert.equal(e.saves(),2)});
  await test('production reader rejects redirect, wrong final URL, absent body, non-200, over-limit, malformed UTF-8',async()=>{
    function response(data,changes={}) {let chunks=Array.isArray(data)?data:[Buffer.from(data)];return{status:200,redirected:false,url:page,headers:{get:()=>null},body:{getReader:()=>({read:async()=>chunks.length?{done:false,value:chunks.shift()}:{done:true}})},...changes}}
    let responses=[],calls=[];let ctx={Promise,fetch:(u,opts)=>{calls.push([u,opts]);return Promise.resolve(responses.shift())},AbortController,TextDecoder,setTimeout,clearTimeout};
    let {readPluginPublicText:read}=vm.runInNewContext(production+'\n({readPluginPublicText})',ctx);
    responses.push(response('hello'));
    assert.equal(await read(page,16),'hello');assert.equal(calls[0][1].redirect,'error');assert.equal(calls[0][1].credentials,'omit');assert.equal(calls[0][1].cache,'no-store');
    for(let res of [response('x',{redirected:true}),response('x',{url:'https://example.test'}),response('x',{body:null}),response('x',{status:302}),response('x'.repeat(30)),response([Uint8Array.from([0xff])]),response('x',{headers:{get:()=>1000}})]){
      responses.push(res);assert.equal(await read(page,16),null);
    }
    let bytes=Buffer.from('Привет');responses.push(response([bytes.subarray(0,1),bytes.subarray(1)]));assert.equal(await read(page,64),'Привет');
  });
  await test('integrated production code checks fixed stable manifests, defaults on, preserves explicit off',()=>{
    assert(source.includes("name: PLUGIN_LINK_AUTO, type: 'trigger', default: true"));
    assert(!production.includes('plugin-channel-preview'));
    assert(!production.includes('Plugins.add')&&!production.includes('Plugins.push'));
    assert(source.includes('setTimeout(checkPluginVersion, 1500)'));
  });
  console.log(n+' migration tests passed');
})().catch(err=>{console.error(err);process.exitCode=1});

'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const a=process.argv[2]||path.join(__dirname,'baseline-headings.js'),b=process.argv[3]||path.join(__dirname,'candidate-r39-smart.js');
let s=fs.readFileSync(a,'utf8');
function once(x,y){if(s.split(x).length!==2)throw Error('anchor changed: '+x);s=s.replace(x,y);}
function region(start,end,replacement){let i=s.indexOf(start),j=s.indexOf(end,i+start.length);if(i<0||j<0||s.indexOf(start,i+1)>=0)throw Error('region changed: '+start);s=s.slice(0,i)+replacement+s.slice(j);}
once('nativeManualPending=false,nativeLegacyBlocked=false;','nativeManualPending=false,nativeLegacyBlocked=false,nativeSmartSeenAt=-1,nativeSmartUnsupported=false;');
region('  function renderNativeSmartMode(){','  function acceptNativeSmartMode(mode){',`  function smartPluginCapable(){
    return typeof Promise==='function'&&typeof fetch==='function'&&typeof AbortController==='function'&&
      typeof TextDecoder==='function'&&typeof Number.isFinite==='function'&&typeof Object.assign==='function';
  }
  function smartNativeReadable(){
    return nativeAvailable()&&typeof Promise==='function'&&typeof Number.isSafeInteger==='function';
  }
  function renderNativeSmartMode(){
    var row=nativeSmartRow,desc=row&&row.querySelector&&row.querySelector('.settings-param__descr');
    if(!row||!desc)return;
    if(!smartModeAndroid()){
      setOwnRowVisible(row,smartPluginCapable()&&!remoteModeBlocks());return;
    }
    var mode=nativeModeFresh(),age=Date.now()-nativeSmartSeenAt;
    var visible=smartNativeReadable()&&!nativeSmartUnsupported&&!!(mode||nativeSmartSeenAt>=0&&age>=0&&age<300000);
    setOwnRowVisible(row,visible);
    if(!visible)return;
    var text='Состояние не подтверждено. Настройка в CrabServer TV.';
    if(mode&&!mode.configured)text='Не настроено в CrabServer TV.';
    else if(mode)text=(mode.enabled?'Вкл':'Выкл')+' · настройка в CrabServer TV.';
    if(mode&&mode.configured&&mode.enabled&&!smartServerConsent()&&!remoteModeBlocks())text='Вкл · ручной выбор сохранён. Настройка в CrabServer TV.';
    if(mode&&mode.configured&&mode.enabled&&remoteModeBlocks())text='Вкл в CrabServer TV · удалённый режим, умный выбор приостановлен.';
    if(desc.textContent!==text)desc.textContent=text;
  }
`);
once('nativeSmartMode=mode;nativeSmartModeAt=Date.now();','nativeSmartMode=mode;nativeSmartModeAt=nativeSmartSeenAt=Date.now();nativeSmartUnsupported=false;');
once('if(!nativeAvailable()){nativeSmartModeAt=-1;renderNativeSmartMode();render();return Promise.resolve(null);}','if(!smartNativeReadable()){nativeSmartModeAt=-1;renderNativeSmartMode();render();return Promise.resolve(null);}');
once("},function(){finish(null);},null,{method:'GET',type:'GET',dataType:'json',returnHeaders:true,timeout:1500,headers:{}});","},function(e){if(!ended&&e&&e.status===404&&(!e.currentUrl||e.currentUrl===endpoint))nativeSmartUnsupported=true;finish(null);},null,{method:'GET',type:'GET',dataType:'json',returnHeaders:true,timeout:1500,headers:{}});");
const from='      },onRender:function(item){nativeSmartRow=element(item);renderNativeSmartMode();refreshNativeSmartMode();},';
const to=`      },onRender:function(item){
        nativeSmartRow=element(item);var row=nativeSmartRow;
        if(row&&row.classList&&row.removeAttribute){
          row.classList.remove('selector');row.classList.remove('settings-param--button');
          row.removeAttribute('tabindex');row.removeAttribute('data-static');row.removeAttribute('data-type');
          row.setAttribute('role','status');
        }
        renderNativeSmartMode();if(smartNativeReadable())refreshNativeSmartMode();
      }});`;
let i=s.indexOf(from),j=s.indexOf('\n    }else{',i);
if(i<0||j<0)throw Error('native registration anchor');s=s.slice(0,i)+to+s.slice(j);
once('      },onChange:smartServerSettingChange});','      },onRender:function(item){nativeSmartRow=element(item);renderNativeSmartMode();},onChange:smartServerSettingChange});');
once('    remoteRender();\n    renderSearchControl();','    remoteRender();\n    renderSearchControl();\n    renderNativeSmartMode();');
once("body.querySelectorAll('.settings-param.selector[data-name]')","body.querySelectorAll('.settings-param[data-name]')");
fs.writeFileSync(b,s);console.log(fs.statSync(b).size,crypto.createHash('sha256').update(s).digest('hex'));

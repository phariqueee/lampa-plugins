'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const a=process.argv[2]||path.join(__dirname,'baseline-r38.js'),b=process.argv[3]||path.join(__dirname,'candidate-r39.js');
let s=fs.readFileSync(a,'utf8');
function once(x,y){if(s.split(x).length!==2)throw Error('anchor changed: '+x);s=s.replace(x,y);}
const start='  // SettingsApi exposes its component';
const code=`  function ownSettingsGroups() {
    return [
      ['Подключение','crabserver_check_header_run','crabserver_discovery_run','crabserver_discovery_use','crabserver_remote_server_v1',SMART_SERVER,'crabserver_connection_diagnostics'],
      ['Парсеры','crabserver_manage_parsers','crabserver_parser_remote_input','crabserver_parser_auto_r31_button'],
      ['Просмотр','crabserver_open_library',MERGED_MODE_KEY,LIBRARY_BUTTON,QUALITY_KEY,CARD_INFO_KEY,'crabserver_local_mediainfo'],
      ['Дополнительно',FAILOVER_AUTO,'crabserver_playback_diagnostics','crabserver_profile_transfer',PLUGIN_LINK_AUTO]
    ];
  }
  function syncOwnSettingsHeadings(body) {
    try {
      if(!body || body!==settingsBody || !body.querySelectorAll)return;
      var groups=ownSettingsGroups(),rows=body.querySelectorAll('.settings-param.selector[data-name]'),found=[],parent=null,last=-1;
      for(var i=0;i<rows.length;i++){
        var row=rows[i],key=row.getAttribute('data-name');
        for(var g=0;g<groups.length;g++)if(groups[g].indexOf(key)>0){
          if(g<last || parent&&parent!==row.parentNode)return;
          last=g;parent=row.parentNode;(found[g]||(found[g]=[])).push(row);break;
        }
      }
      if(!parent || !found[0] || found[0][0].getAttribute('data-name')!=='crabserver_check_header_run')return;
      var doc=parent.ownerDocument;
      for(var j=0;j<groups.length;j++){
        var list=found[j]||[],heading=body.querySelector('[data-cs-settings-heading="'+j+'"]'),visible=list.some(function(r){
          return !r.hidden&&r.style.display!=='none'&&!r.classList.contains('hide');
        });
        if(heading&&heading._csSettingsHeading!==true)continue;
        if(!list.length){if(heading&&heading.parentNode)heading.parentNode.removeChild(heading);continue;}
        if(!heading){
          heading=doc.createElement('div');heading.className='settings-param-title';
          heading._csSettingsHeading=true;heading.setAttribute('data-cs-settings-heading',String(j));
          heading.setAttribute('role','heading');heading.setAttribute('aria-level','2');
          heading.style.padding='1em 2em .45em';
          var span=doc.createElement('span');span.textContent=groups[j][0];
          span.style.color='inherit';span.style.fontWeight='600';heading.appendChild(span);
        }
        if(heading.nextSibling!==list[0])parent.insertBefore(heading,list[0]);
        heading.hidden=!visible;heading.style.display=visible?'':'none';
      }
    } catch(ignore) {}
  }
`;
once(start,code+start);
const order=`var order=['crabserver_check_header_run','crabserver_discovery_run','crabserver_discovery_use','crabserver_remote_server_v1',SMART_SERVER,'crabserver_connection_diagnostics',
        'crabserver_manage_parsers','crabserver_parser_remote_input','crabserver_parser_auto_r31_button',
        'crabserver_open_library',MERGED_MODE_KEY,LIBRARY_BUTTON,QUALITY_KEY,CARD_INFO_KEY,'crabserver_local_mediainfo',
        FAILOVER_AUTO,'crabserver_playback_diagnostics','crabserver_profile_transfer',PLUGIN_LINK_AUTO];`;
once(order,'var order=[];ownSettingsGroups().forEach(function(group){order=order.concat(group.slice(1));});');
once('var c=Lampa.Controller, active=c&&c.enabled&&c.enabled(), body=settingsBody;','var c=Lampa.Controller, active=c&&c.enabled&&c.enabled(), body=settingsBody;\n        syncOwnSettingsHeadings(body);');
once('settingsBody=root;render();refreshOwnSettingsFocus();refreshLibraryPresence();','settingsBody=root;render();syncOwnSettingsHeadings(root);refreshOwnSettingsFocus();refreshLibraryPresence();');
fs.writeFileSync(b,s);console.log(fs.statSync(b).size,crypto.createHash('sha256').update(s).digest('hex'));

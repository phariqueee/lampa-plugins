'use strict';
const fs=require('fs'),crypto=require('crypto'),path=require('path');
const a=process.argv[2]||path.join(__dirname,'baseline-r37.js'),b=process.argv[3]||path.join(__dirname,'candidate-r38-settings.js');
let s=fs.readFileSync(a,'utf8');
const insert='  function init() {';
const code=`  // SettingsApi exposes its component's ordered registration array. Keep other
  // rows at their existing indices and keep each original parameter object.
  function orderOwnSettings() {
    try {
      var api=Lampa.SettingsApi;
      if(typeof api.getParam!=='function')return;
      var rows=api.getParam(COMPONENT);
      if(!Array.isArray(rows)||api.getParam(COMPONENT)!==rows)return;
      var order=['crabserver_check_header_run','crabserver_discovery_run','crabserver_discovery_use','crabserver_remote_server_v1',SMART_SERVER,'crabserver_connection_diagnostics',
        'crabserver_manage_parsers','crabserver_parser_remote_input','crabserver_parser_auto_r31_button',
        'crabserver_open_library',MERGED_MODE_KEY,LIBRARY_BUTTON,QUALITY_KEY,CARD_INFO_KEY,'crabserver_local_mediainfo',
        FAILOVER_AUTO,'crabserver_playback_diagnostics','crabserver_profile_transfer',PLUGIN_LINK_AUTO];
      var slots=[],ordered=[],seen=[];
      for(var i=0;i<rows.length;i++){
        var row=rows[i],rank=row&&row.component===COMPONENT&&row.param?order.indexOf(row.param.name):-1;
        if(rank<0)continue;
        if(seen[rank]||!Object.getOwnPropertyDescriptor(rows,String(i)).writable)return;
        seen[rank]=true;slots.push(i);ordered.push({rank:rank,row:row});
      }
      ordered.sort(function(a,b){return a.rank-b.rank;});
      for(var j=0;j<slots.length;j++)rows[slots[j]]=ordered[j].row;
    } catch(ignore) {}
  }
`;
function once(x,y){if(s.split(x).length!==2)throw Error('anchor changed '+x);s=s.replace(x,y);}
once(insert,code+insert);
const anchor='    try { installPreloadVisual(); } catch (ignore) {}';
once(anchor,anchor+'\n    orderOwnSettings();');
fs.writeFileSync(b,s);console.log(fs.statSync(b).size,crypto.createHash('sha256').update(s).digest('hex'));

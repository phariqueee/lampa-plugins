/* Lampa Paste Link — separate opt-in extension, no clipboard reads on startup. */
(function(){
  'use strict';
  if(window.lampa_paste_link_loaded)return;
  window.lampa_paste_link_loaded=true;
  var installed=false,attempts=0,timer;
  function notify(message){
    try{if(Lampa.Noty&&typeof Lampa.Noty.show==='function')Lampa.Noty.show(message);}catch(ignore){}
  }
  function linkText(value){
    var text=typeof value==='string'?value.trim():'';
    if(!text||text.length>2048||/[\s\x00-\x1f\x7f]/.test(text)||!/^https?:\/\//i.test(text))return '';
    try{
      var parsed=new URL(text);
      if(!parsed.hostname||parsed.username||parsed.password||!/^https?:$/.test(parsed.protocol))return '';
      return text;
    }catch(ignore){return '';}
  }
  function isPluginAddress(params){
    if(!params||params.password||typeof params.title!=='string')return false;
    var known=['Введите адрес плагина','Введите ссылку на плагин','Enter plugin URL','Enter plugin address'];
    try{if(Lampa.Lang&&typeof Lampa.Lang.translate==='function')known.push(Lampa.Lang.translate('extensions_set_url'));}catch(ignore){}
    return known.indexOf(params.title)>=0;
  }
  function place(keyboard){
    if(!keyboard||typeof keyboard.value!=='function'||typeof document==='undefined')return;
    var windows=document.querySelectorAll('.settings-input'),root=windows[windows.length-1];
    if(!root||root.querySelector('.lampa-paste-link'))return;
    var bar=root.querySelector('.search__bar');
    if(!bar)return;
    var container=document.createElement('div'),busy=false,buttons=[],selected=0,cursor=null;
    var nativeField=root.querySelector('input.simple-keyboard-input, textarea.simple-keyboard-input')||
      root.querySelector('.search__bar input[type="text"], .search__bar input[type="url"], .search__bar textarea')||
      root.querySelector('.search__bar input:not([type])');
    var nativeMarker=null,nativeMeasure=null;
    var virtualField=root.querySelector('.search__input');
    var virtualKeyboard=root.querySelector('.simple-keyboard');
    var instances=window.SimpleKeyboardInstances||{};
    var instance=null;
    Object.keys(instances).some(function(key){
      var candidate=instances[key];
      if(candidate&&candidate.keyboardDOM===virtualKeyboard&&typeof candidate.setCaretPosition==='function'&&typeof candidate.getInput==='function'){instance=candidate;return true;}
      return false;
    });
    container.className='lampa-paste-link';
    container.style.cssText='display:flex;align-items:center;margin-left:.4em;gap:.4em;flex:0 0 auto;';
    function makeButton(label,title,icon,action){
      var b=document.createElement('div');
      b.className='selector';
      b.setAttribute('role','button');b.setAttribute('aria-label',label);b.setAttribute('title',title);
      b.style.cssText='display:flex;align-items:center;justify-content:center;width:3.4em;height:3.4em;background:rgba(255,255,255,.1);color:#fff;border-radius:.4em;border:0;box-shadow:none;flex-shrink:0;cursor:pointer;';
      b.innerHTML='<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg>';
      var index=buttons.length;
      buttons.push(b);container.appendChild(b);
      function focus(on){b.style.background=on?'#fff':'rgba(255,255,255,.1)';b.style.color=on?'#1c2327':'#fff';if(on)selected=index;}
      b.pasteFocus=focus;
      var lastActivation=0,lastKind='';
      function activate(e){
        var kind=e&&e.type||'',now=Date.now();
        if(kind&&lastKind&&kind!==lastKind&&now-lastActivation<120)return;
        lastActivation=now;lastKind=kind;action();
      }
      if(window.$&&typeof window.$==='function')window.$(b).on('hover:enter',activate).on('hover:focus',function(){focus(true);}).on('hover:blur',function(){focus(false);});
      b.addEventListener('mousedown',function(e){e.preventDefault();});
      b.addEventListener('click',activate);
      return b;
    }
    makeButton('Вставить ссылку','Вставить','<path d="M8 5H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/><rect x="8" y="2" width="8" height="6" rx="1.5"/><path d="M8 13h8M8 17h8"/>',paste);
    makeButton('Курсор влево','Влево','<path d="M20 12H4m7-7-7 7 7 7"/>',function(){move(-1);});
    makeButton('Курсор вправо','Вправо','<path d="M4 12h16m-7-7 7 7-7 7"/>',function(){move(1);});
    if(virtualField){virtualField.style.minWidth='0';virtualField.style.flex='1 1 0%';}
    if(nativeField){nativeField.style.minWidth='0';if(virtualKeyboard){virtualKeyboard.style.minWidth='0';virtualKeyboard.style.flex='1 1 0%';}}
    bar.appendChild(container);
    function clamp(n,len){return Math.max(0,Math.min(len,n));}
    function paint(){
      if(!alive()||cursor===null||!instance||!virtualField)return;
      var value=instance.getInput()||'';
      cursor=clamp(cursor,value.length);
      virtualField.textContent='';
      virtualField.classList.remove('filled');
      virtualField.appendChild(document.createTextNode(value.slice(0,cursor).replace(/ /g,'\u00a0')));
      var marker=document.createElement('span');
      marker.style.cssText='display:inline-block;width:0;height:1.05em;border-left:2px solid currentColor;vertical-align:-.12em;';
      virtualField.appendChild(marker);
      virtualField.appendChild(document.createTextNode(value.slice(cursor).replace(/ /g,'\u00a0')));
      if(marker.scrollIntoView)marker.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function hideNativeMarker(){
      if(nativeMarker)nativeMarker.style.display='none';
    }
    function paintNative(){
      if(!alive()||!nativeField||cursor===null||document.activeElement===nativeField)return;
      if(typeof window.getComputedStyle!=='function'||typeof nativeField.getBoundingClientRect!=='function')return;
      try{
        var style=window.getComputedStyle(nativeField);
        if(!nativeMarker){
          nativeMarker=document.createElement('span');
          nativeMarker.setAttribute('aria-hidden','true');
          nativeMarker.style.cssText='position:fixed;pointer-events:none;z-index:9999;width:2px;background:currentColor;color:#fff;';
          bar.appendChild(nativeMarker);
          nativeMeasure=document.createElement('canvas').getContext('2d');
        }
        var rect=nativeField.getBoundingClientRect();
        nativeMeasure.font=style.font||[style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
        var text=nativeField.value.slice(0,cursor),width=nativeMeasure.measureText(text).width;
        var left=rect.left+(parseFloat(style.paddingLeft)||0)+width-(nativeField.scrollLeft||0);
        left=Math.max(rect.left+2,Math.min(rect.right-2,left));
        nativeMarker.style.left=left+'px';
        nativeMarker.style.top=(rect.top+rect.height*.20)+'px';
        nativeMarker.style.height=(rect.height*.60)+'px';
        nativeMarker.style.display='block';
      }catch(ignore){}
    }
    if(nativeField){
      nativeField.addEventListener('focus',function(){
        hideNativeMarker();
        if(cursor!==null){
          var position=clamp(cursor,nativeField.value.length);
          // Focus is initiated by the user, never by either cursor button.
          try{nativeField.setSelectionRange(position,position);}catch(ignore){}
        }
      });
      nativeField.addEventListener('input',function(){
        cursor=typeof nativeField.selectionStart==='number'?nativeField.selectionStart:nativeField.value.length;
        hideNativeMarker();
      });
      nativeField.addEventListener('keyup',function(){
        if(typeof nativeField.selectionStart==='number')cursor=nativeField.selectionStart;
      });
      nativeField.addEventListener('blur',function(){
        if(typeof nativeField.selectionStart==='number')cursor=nativeField.selectionStart;
        paintNative();
      });
    }
    function move(delta){
      if(!alive())return;
      if(instance){
        var value=instance.getInput()||'';
        cursor=clamp((cursor===null?value.length:cursor)+delta,value.length);
        instance.setCaretPosition(cursor,cursor);paint();
      }else if(nativeField&&typeof nativeField.setSelectionRange==='function'){
        try {
          var pos=cursor===null?(typeof nativeField.selectionStart==='number'?nativeField.selectionStart:nativeField.value.length):cursor;
          cursor=clamp(pos+delta,nativeField.value.length);
          nativeField.setSelectionRange(cursor,cursor);
          paintNative();
        }catch(ignore){notify('Не удалось переместить курсор в системном поле');}
      }else notify('В этой версии клавиатуры перемещение курсора недоступно');
    }
    if(instance&&typeof instance.handleButtonClicked==='function'){
      var originalClick=instance.handleButtonClicked;
      instance.handleButtonClicked=function(key){
        if(cursor===null||!alive())return originalClick.apply(this,arguments);
        var value=instance.getInput()||'';
        cursor=clamp(cursor,value.length);
        if(key==='{BKSP}'||key==='{SPACE}'){
          var next=key==='{BKSP}'?value.slice(0,Math.max(0,cursor-1))+value.slice(cursor):value.slice(0,cursor)+' '+value.slice(cursor);
          cursor=clamp(cursor+(key==='{BKSP}'?-1:1),next.length);
          keyboard.value(next);instance.setCaretPosition(cursor,cursor);paint();return;
        }
        instance.setCaretPosition(cursor,cursor);
        var result=originalClick.apply(this,arguments);
        var current=instance.getCaretPosition?instance.getCaretPosition():cursor;
        if(typeof current==='number')cursor=clamp(current,(instance.getInput()||'').length);
        instance.setCaretPosition(cursor,cursor);paint();
        return result;
      };
      if(keyboard.listener&&typeof keyboard.listener.follow==='function')keyboard.listener.follow('change',function(){setTimeout(paint,0);});
    }
    function alive(){return document.documentElement.contains(root)&&root.contains(container);}
    function apply(value){if(!alive())return false;var url=linkText(value);if(!url){notify('В буфере нет корректной HTTP(S)-ссылки');return false;}keyboard.value(url);if(instance){cursor=url.length;instance.setCaretPosition(cursor,cursor);paint();}else if(nativeField){cursor=url.length;try{nativeField.setSelectionRange(cursor,cursor);}catch(ignore){}paintNative();}notify('Ссылка вставлена');return true;}
    function fallback(){
      if(!alive())return;
      // No new field, no focus stealing, no automatic keyboard invocation.
      // An insecure origin cannot read the Android clipboard programmatically.
      if(nativeField)notify('Удержи строку ввода и выбери «Вставить» в системном меню.');
      else notify('Для вставки через системное меню выбери системную клавиатуру.');
    }
    function paste(){
      if(busy||!alive())return;
      if(window.navigator&&window.navigator.clipboard&&typeof window.navigator.clipboard.readText==='function'){
        busy=true;
        try{
          Promise.resolve(window.navigator.clipboard.readText()).then(function(value){busy=false;apply(value);},function(){busy=false;fallback();});
        }catch(ignore){busy=false;fallback();}
      }else fallback();
    }
    if(keyboard.listener&&typeof keyboard.listener.follow==='function'&&Lampa.Controller&&typeof Lampa.Controller.add==='function'){
      keyboard.listener.follow('up',function(){
        if(!alive())return;
        function select(index){
          selected=clamp(index,buttons.length-1);
          buttons.forEach(function(b,i){b.pasteFocus(i===selected);});
          Lampa.Controller.collectionFocus(buttons[selected],container);
        }
        Lampa.Controller.add('paste_link_button',{
          toggle:function(){Lampa.Controller.collectionSet(container);select(selected);},
          update:function(){},
          left:function(){select(selected-1);},
          right:function(){select(selected+1);},
          down:function(){buttons[selected].pasteFocus(false);keyboard.toggle();},
          back:function(){buttons[selected].pasteFocus(false);keyboard.listener.send('back');}
        });
        Lampa.Controller.toggle('paste_link_button');
      });
    }
  }
  function install(){
    if(installed)return true;
    if(typeof Lampa==='undefined'||!Lampa.Input||typeof Lampa.Input.edit!=='function')return false;
    var original=Lampa.Input.edit;
    Lampa.Input.edit=function(params){
      var keyboard=original.apply(this,arguments);
      if(isPluginAddress(params))try{place(keyboard);}catch(ignore){}
      return keyboard;
    };
    installed=true;return true;
  }
  function start(){
    if(install()||++attempts>=40){clearTimeout(timer);return;}
    timer=setTimeout(start,500);
  }
  start();
})();

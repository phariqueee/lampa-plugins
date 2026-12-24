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
    var nativeField=root.querySelector('input.simple-keyboard-input, textarea.simple-keyboard-input');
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
      if(window.$&&typeof window.$==='function')window.$(b).on('hover:enter',action).on('hover:focus',function(){focus(true);}).on('hover:blur',function(){focus(false);});
      b.addEventListener('click',action);
      return b;
    }
    makeButton('Вставить ссылку','Вставить','<path d="M8 5H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/><rect x="8" y="2" width="8" height="6" rx="1.5"/><path d="M8 13h8M8 17h8"/>',paste);
    makeButton('Курсор влево','Влево','<path d="M20 12H4m7-7-7 7 7 7"/>',function(){move(-1);});
    makeButton('Курсор вправо','Вправо','<path d="M4 12h16m-7-7 7 7-7 7"/>',function(){move(1);});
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
    function move(delta){
      if(!alive())return;
      if(instance){
        var value=instance.getInput()||'';
        cursor=clamp((cursor===null?value.length:cursor)+delta,value.length);
        instance.setCaretPosition(cursor,cursor);paint();
      }else if(nativeField&&typeof nativeField.setSelectionRange==='function'){
        try {
          var pos=typeof nativeField.selectionStart==='number'?nativeField.selectionStart:nativeField.value.length;
          pos=clamp(pos+delta,nativeField.value.length);
          nativeField.setSelectionRange(pos,pos);
          nativeField.focus();
          nativeField.setSelectionRange(pos,pos);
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
    function apply(value){if(!alive())return false;var url=linkText(value);if(!url){notify('В буфере нет корректной HTTP(S)-ссылки');return false;}keyboard.value(url);if(instance){cursor=url.length;instance.setCaretPosition(cursor,cursor);paint();}notify('Ссылка вставлена');return true;}
    function fallback(){
      if(!alive())return;
      // HTTP and some TV WebViews prohibit programmatic reads. Offer a real
      // editable field and use only the explicit Android/browser paste event.
      var existing=root.querySelector('input.simple-keyboard-input, textarea.simple-keyboard-input');
      var field=existing||root.querySelector('.lampa-paste-native-field');
      if(!field){
        field=document.createElement('input');field.type='text';field.className='lampa-paste-native-field';
        field.setAttribute('inputmode','url');field.setAttribute('autocomplete','off');field.setAttribute('placeholder','Вставить через системное меню');
        field.style.cssText='display:block;width:100%;margin-top:.4em;padding:.6em;border-radius:.4em;background:rgba(255,255,255,.1);color:white;border:1px solid rgba(255,255,255,.25);font-size:1em;box-sizing:border-box;';
        bar.parentNode.insertBefore(field,bar.nextSibling);
      }
      if(!field.lampaPasteLinkBound){
        field.lampaPasteLinkBound=true;
        field.addEventListener('paste',function(event){
          var data=event.clipboardData;
          if(!data||typeof data.getData!=='function')return;
          var url=linkText(data.getData('text/plain'));
          if(!url){event.preventDefault();notify('В буфере нет корректной ссылки');return;}
          event.preventDefault();apply(url);
          if(!existing&&field.parentNode)field.parentNode.removeChild(field);
          try{field.blur();keyboard.toggle();}catch(ignore){}
        });
        if(!existing)field.addEventListener('input',function(){
          // The OS keyboard can paste via a normal input event. Do not
          // automatically submit or install the pasted address.
          if(linkText(field.value))apply(field.value);
        });
      }
      try{field.focus();field.select();}catch(ignore){}
      notify('Прямой доступ к буферу ограничен. Удержи поле и выбери «Вставить» в системном меню.');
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

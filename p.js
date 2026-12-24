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
    var container=document.createElement('div'),button=document.createElement('div'),busy=false;
    container.className='lampa-paste-link';
    container.style.cssText='display:flex;align-items:center;margin-left:.4em;flex:0 0 auto;';
    button.className='selector';
    button.setAttribute('role','button');button.setAttribute('aria-label','Вставить ссылку');button.setAttribute('title','Вставить');
    button.style.cssText='display:flex;align-items:center;justify-content:center;width:3.4em;height:3.4em;background:rgba(255,255,255,.1);color:#fff;border-radius:.4em;border:0;box-shadow:none;flex-shrink:0;cursor:pointer;';
    button.innerHTML='<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/><rect x="8" y="2" width="8" height="6" rx="1.5"/><path d="M8 13h8M8 17h8"/></svg>';
    container.appendChild(button);bar.appendChild(container);
    function alive(){return document.documentElement.contains(root)&&root.contains(container);}
    function apply(value){if(!alive())return false;var url=linkText(value);if(!url){notify('В буфере нет корректной HTTP(S)-ссылки');return false;}keyboard.value(url);notify('Ссылка вставлена');return true;}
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
    function focus(on){button.style.background=on?'rgba(255,255,255,.3)':'rgba(255,255,255,.1)';}
    if(window.$&&typeof window.$==='function'){
      window.$(button).on('hover:enter',paste).on('hover:focus',function(){focus(true);}).on('hover:blur',function(){focus(false);});
    }
    button.addEventListener('click',paste);
    if(keyboard.listener&&typeof keyboard.listener.follow==='function'&&Lampa.Controller&&typeof Lampa.Controller.add==='function'){
      keyboard.listener.follow('up',function(){
        if(!alive())return;
        Lampa.Controller.add('paste_link_button',{
          toggle:function(){Lampa.Controller.collectionSet(container);Lampa.Controller.collectionFocus(button,container);focus(true);},
          update:function(){},
          down:function(){focus(false);keyboard.toggle();},
          back:function(){focus(false);keyboard.listener.send('back');}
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

// Classic script: recovery still works if a module or one of its imports fails.
// No third-party service is required for solo play.
(()=>{
  const get=id=>document.getElementById(id);
  let finished=false,timer,originalStart,retryHandler;
  const fail=()=>{
    if(finished)return;
    clearTimeout(timer);
    get('boot').classList.add('boot-error');
    // Opening the game on its own only works where the Lunatics Only lock allows it
    // (jcwlunacy.net itself, the JCW Lunacy app, or a local server); elsewhere it
    // would just show the members sign, so the link stays hidden there.
    const ua=globalThis.navigator?.userAgent||'',host=location.hostname;
    const direct=/^https:\/\/(www\.)?jcwlunacy\.net$/.test(location.origin)||['','localhost','127.0.0.1','[::1]'].includes(host)||/; wv\)/.test(ua)||(/(iPhone|iPad|iPod)/.test(ua)&&/AppleWebKit/.test(ua)&&!/Safari\//.test(ua));
    get('boot-detail').textContent=direct?'The game could not finish loading. Retry, or open it directly if you are playing inside another site. Your saved progress is kept.':'The game could not finish loading. Check your connection, then retry. Your saved progress is kept.';
    if(!retryHandler){originalStart=get('boot-start').onclick;retryHandler=()=>location.reload();}
    get('boot-start').disabled=false;get('boot-start').textContent='RETRY LOADING';get('boot-start').onclick=retryHandler;
    get('boot-direct').hidden=!direct;get('boot-direct').href=location.href;
  };
  globalThis.lunacyBoot={
    stage(message){if(!finished)get('boot-detail').textContent=message;},
    ready(){finished=true;clearTimeout(timer);if(get('boot-start').onclick===retryHandler)get('boot-start').onclick=originalStart;get('boot').classList.remove('boot-error');get('boot-direct').hidden=true;get('boot-detail').textContent='SOLO · LOCAL · ONLINE · UP TO 4 PLAYERS';},
    fail
  };
  timer=setTimeout(fail,25000);
  import('./main.js?v=0.26.1').catch(error=>{console.error('Game startup failed:',error);fail();});
})();

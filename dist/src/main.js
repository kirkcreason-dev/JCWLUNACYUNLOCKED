import {loadGameJson} from './resource-loader.js?v=0.26.1';
import {fighterPortrait,fighterAtlas} from './fighter-artwork.js?v=0.26.1';
import {RenderBudget} from './render-budget.js?v=0.26.1';
import {Coach} from './coach.js?v=0.26.1';
import {loadGameImage} from './image-loader.js?v=0.26.1';
import {fighterProfile} from './fighter-profile.js?v=0.26.1';
import {Championship,STAGES,championshipLabel,championshipArena} from './championship.js?v=0.26.1';
import {SecretFighters} from './secret-fighters.js?v=0.26.1';
import {Match,STEP,emptyInput,isPoleMode,isLocalMode,isEliminationMode,isTeamMode,TEAM_SIZE} from './engine.js?v=0.26.1';
import {SquadSession,seatsOf,squadTeams,cpuSeats,teamOfSeat} from './online-squad.js?v=0.26.1';
import {Renderer,formatTitle} from './render.js?v=0.26.1';
import {Input} from './input.js?v=0.26.1';
import {Sound} from './audio.js?v=0.26.1';
import {ARENAS} from './arenas.js?v=0.26.1';
import {touchContext} from './touch-ui.js?v=0.26.1';
import {OnlineSession} from './online.js?v=0.26.1';
import {connectFirebase} from './firebase-online.js?v=0.26.1';
import {SnapshotBuffer,SquadSnapshotBuffer} from './online-protocol.js?v=0.26.1';
import {RosterSelection} from './roster-selection.js?v=0.26.1';
import {retainMatchArtwork} from './artwork-cache.js?v=0.26.1';
import {phoneLayout,canvasSize,resizeCanvas} from './phone-layout.js?v=0.26.1';
import {FramePacer} from './frame-pacer.js?v=0.26.1';
import {loadOptionalArtwork} from './optional-artwork.js?v=0.26.1';
import {Haptics} from './haptics.js?v=0.26.1';
import {ArcadeRewards,ARCADE_REWARDS} from './arcade-rewards.js?v=0.26.1';
import {fullscreenElement,toggleFullscreen} from './screen-mode.js?v=0.26.1';
import {ArcadeRun,resultTicket} from './arcade-run.js?v=0.26.1';
import {MatchRecord} from './match-record.js?v=0.26.1';
const haptics=new Haptics();let arcadeRewards=null,arcadeRuns=null,matchRecord=null;
const loadingScreen=document.getElementById('match-loading');
const $=id=>document.getElementById(id);
const selection=$('selection'),pauseScreen=$('pause'),resultScreen=$('result'),helpScreen=$('help'),creditsScreen=$('credits');
let coach=null,creditsPending=false;
let championships=null,championshipBout=null;
let roster=[],atlases={},arenas=[],renderer,match=null,chosen=0,arena=0,paused=false,helpWasPaused=false,arcadeOpponents=[],arcadeIndex=0,session=0,loading=false,returnFocus=null;
let onlineBusy=false,onlineStarted=false,onlineFailed=false,localIndex=0,snapshotBuffer=null;
// Team play: the input seat this browser drives (P1 = 0 … P4 = 3) and squad room state.
let localPlayer=0,squadBuffer=null,squadDrops=new Set();
const netMode=mode=>mode==='online'||mode==='squad';
const pairMode=mode=>mode==='tag'||mode==='tornado';
const teamPanelMode=mode=>isEliminationMode(mode)||pairMode(mode);
const teamSize=mode=>pairMode(mode)?2:TEAM_SIZE;
let rosterSelection=null,secrets=null,playable=[];
let artworkState=null;
let runtimeFault=null,graphicsWaiting=false;
/* ---- site bridge: tell jcwlunacy.net (the page that embeds this game) how
   each match went, so the Juggalo Locker can count wins and hand out badges.
   Presentation only: nothing here changes gameplay, saving or online play. */
let tally=null,lastPinAttacker=null;
const newTally=()=>({specials:0,reversals:0,kickouts:0,secondWinds:0,pins:0,taps:0,timeouts:0,weapons:0});
function siteReport(report){
  try{if(window.parent&&window.parent!==window)window.parent.postMessage(Object.assign({type:'jcw-game',game:'lunacy',v:1},report),'*');}catch(error){}
}
const net=new OnlineSession({connect:connectFirebase,prepare:prepareOnline,start:startOnline,
  snapshot:packet=>snapshotBuffer?.receive(packet,performance.now()),status:onlineStatus,ended:onlineEnded});
const squad=new SquadSession({connect:connectFirebase,prepare:prepareSquad,start:startSquad,lobby:squadLobby,dropped:squadDropped,
  snapshot:packet=>squadBuffer?.receive(packet,performance.now()),status:squadStatus,ended:squadEnded,
  fill:used=>shuffledFrom(playable,used)});
const imagePromises=new Map();
const sound=new Sound($('theme-audio'));
const coarse=matchMedia('(any-pointer:coarse)');
let preferences={muted:false,music:'theme',touch:'auto',repeat:true,haptics:true,quality:'auto',musicVolume:.22,effectsVolume:.7,hints:true},touchSignature='',touchEscapeMode=false;
const framePacer=new FramePacer(),renderBudget=new RenderBudget();
const batteryDisplay=()=>preferences.quality==='battery'||renderBudget.limited;
let viewportPending=false,lastPhoneOrientation=null,lastControlGeometry='';
try{const saved=JSON.parse(localStorage.getItem('lunacy-controls-v3')||'null');if(saved&&typeof saved==='object')preferences={...preferences,...saved};}catch{}
function savePreferences(){try{localStorage.setItem('lunacy-controls-v3',JSON.stringify(preferences));}catch{}}
const input=new Input(force=>togglePause(force));
// Controller play: once a gamepad is in use during a match, the on-screen buttons and
// header go away and the ring fills the screen; SELECT or a tap on the ring goes full screen.
let padMode=false,padTip=null;
const padPlay=()=>Boolean(padMode&&match&&selection.hidden);
input.onSelect=()=>{if(padPlay())goFullscreen();};
async function goFullscreen(){const result=await toggleFullscreen($('cabinet'),document);if(result==='fitted'&&padPlay())status('This browser keeps its own bars; the ring already fills the rest of the screen.');updateTouch();scheduleViewport();pauseMenuLabels();}
function pauseMenuLabels(){$('pause-fullscreen').textContent=fullscreenElement(document)?'EXIT FULL SCREEN':'FULL SCREEN';$('pause-touch').hidden=!(padMode&&coarse.matches);}
function checkPadMode(){
  if(input.padInUse===padMode)return;
  padMode=input.padInUse;updateTouch();scheduleViewport();pauseMenuLabels();
  if(padPlay()&&padTip!==match){padTip=match;renderer?.popups.push({screen:true,text:fullscreenElement(document)?'CONTROLLER MODE · START PAUSES':'TAP THE RING FOR FULL SCREEN',life:3.2,color:'#b0ff20'});}
}
const loadingImage=loadGameImage;
function requestArtwork(bannerKeys=[],effectKeys=[]){
  if(!artworkState)return;
  void loadOptionalArtwork({
    banners:artworkState.banners,combatFx:artworkState.combatFx,state:artworkState,bannerKeys,effectKeys,
    loadImage:loadingImage,
    loadManifest:()=>loadGameJson('./assets/fx/manifest.json',{attempts:1}),
    onChange:()=>framePacer.invalidate()
  });
}
function status(text){$('announcement').textContent=text;}
function modalState(){const active=[loadingScreen,helpScreen,creditsScreen,resultScreen,pauseScreen].find(el=>!el.hidden);$('cabinet').classList.toggle('selecting',!selection.hidden);$('cabinet').classList.toggle('modal-open',Boolean(active));selection.inert=Boolean(active)||loading;for(const el of [loadingScreen,helpScreen,creditsScreen,resultScreen,pauseScreen])el.inert=Boolean(active&&el!==active);updateTouch();return active;}
function showModal(element,button){returnFocus=document.activeElement;element.hidden=false;modalState();button?.focus();}
function hideModal(element){element.hidden=true;const active=modalState();if(active)active.querySelector('button')?.focus();else returnFocus?.focus?.();}
let touchArtRequest=null;
function updateTouch(){
  const showing=Boolean(match&&selection.hidden&&(coarse.matches||preferences.touch==='on')&&!(padMode&&preferences.touch!=='on'));
  if(showing&&!touchArtRequest)touchArtRequest=loadingImage('./assets/ui/touch-control-sheet.png').then(()=>{$('touch-controls').classList.add('control-art');}).catch(()=>{});
  $('touch-controls').hidden=!showing;$('cabinet').classList.toggle('playing-touch',showing);
  $('cabinet').classList.toggle('in-match',Boolean(match&&selection.hidden));
  $('touch-controls').inert=loading||paused||match?.phase==='done'||!helpScreen.hidden||!resultScreen.hidden||!pauseScreen.hidden||!creditsScreen.hidden;
  $('touch-controls').classList.toggle('inactive',$('touch-controls').inert);
  updatePhoneLayout(showing);framePacer.invalidate();
}
const phoneNodes={header:document.querySelector('.topbar'),network:$('network-banner'),stage:$('stage-wrap'),dpad:$('dpad'),actions:document.querySelector('.action-pad'),weapon:document.querySelector('[data-key="weapon"]'),taunt:document.querySelector('[data-key="taunt"]'),hint:$('touch-hint')};
function updatePhoneLayout(showing){
  const cabinet=$('cabinet'),viewport=globalThis.visualViewport;
  // Do not rearrange the interface while a user is pinch-zooming it.
  const unzoomed=!viewport||Math.abs(viewport.scale-1)<.01;
  const nativeFull=Boolean(fullscreenElement(document));
  const width=!nativeFull&&unzoomed&&viewport?viewport.width:innerWidth,height=!nativeFull&&unzoomed&&viewport?viewport.height:innerHeight;
  const small=width<=1024&&(width<=650||height<=600)&&height>=200,pad=padPlay()&&!showing&&height>=200;
  const enabled=(showing&&small)||pad;
  $('cabinet').classList.toggle('pad-play',pad);
  let layout=null;
  if(enabled){
    const css=getComputedStyle(cabinet),safe=Object.fromEntries(['top','right','bottom','left'].map(k=>[k,parseFloat(css.getPropertyValue(`--safe-${k}`))||0]));
    layout=phoneLayout({width,height,safe,online:!$('network-banner').hidden,controller:pad});
    cabinet.dataset.phoneLayout=layout.mode;
    cabinet.classList.toggle('phone-short',layout.short);
    cabinet.style.setProperty('--phone-height',`${height}px`);
    cabinet.classList.toggle('phone-online',!$('network-banner').hidden);
    const geometry=JSON.stringify([layout.dpad,layout.actions]);if(geometry!==lastControlGeometry){input.clearTouch();lastControlGeometry=geometry;}
    Object.assign(cabinet.style,{width:`${width}px`,height:`${height}px`,left:`${!nativeFull&&unzoomed&&viewport?viewport.offsetLeft:0}px`,top:`${!nativeFull&&unzoomed&&viewport?viewport.offsetTop:0}px`});
    for(const [key,node] of Object.entries(phoneNodes)){
      const r=layout[key];Object.assign(node.style,{left:`${r.x}px`,top:`${r.y}px`,width:`${r.width}px`,height:`${r.height}px`});
    }
    const rotated=lastPhoneOrientation&&lastPhoneOrientation!==layout.mode;lastPhoneOrientation=layout.mode;
    if(rotated){input.clear();match?.clearInputs();if(net.active){net.capture(emptyInput());net.sendInput(true);}else if(squad.active){squad.capture(emptyInput());squad.sendInput(true);}else if(match&&!paused)togglePause(true);}
  }else{
    delete cabinet.dataset.phoneLayout;lastPhoneOrientation=null;lastControlGeometry='';cabinet.classList.remove('phone-online','phone-short');cabinet.style.removeProperty('--phone-height');
    for(const node of [cabinet,...Object.values(phoneNodes)])for(const key of ['left','top','width','height'])node.style.removeProperty(key);
  }
  document.body.classList.toggle('phone-match',enabled);
  if(renderer){
    // A controller on a big screen keeps the full desktop HUD; phones keep the phone HUD.
    renderer.portrait=layout?.mode==='portrait';renderer.compact=layout?.mode==='landscape'&&(!pad||small);renderer.logicalHeight=layout?1280*layout.stage.height/layout.stage.width:720;
    renderer.lowPower=showing||batteryDisplay();
    const cssWidth=layout?.stage.width||$('stage-wrap').getBoundingClientRect().width;
    resizeCanvas(renderer.canvas,canvasSize({cssWidth,aspect:layout?layout.stage.width/layout.stage.height:undefined,portrait:renderer.portrait,touch:showing||(pad&&small),dpr:devicePixelRatio||1,quality:batteryDisplay()?'battery':'auto'}));
  }
}
function scheduleViewport(){viewportPending=true;}
function updateTouchContext(){
  if(!match||$('touch-controls').hidden)return;
  const context=touchContext(match,localIndex),signature=JSON.stringify(context);if(signature===touchSignature)return;touchSignature=signature;
  if(context.escape!==touchEscapeMode){input.clearTouch();touchEscapeMode=context.escape;}
  $('touch-grapple').dataset.state=context.grabLabel;$('touch-escape').dataset.state=context.escapeLabel;
  $('touch-hint').textContent=context.hint;$('grab-label').textContent=context.grabLabel;$('grab-detail').textContent=context.grabDetail;
  $('touch-grapple').setAttribute('aria-label',context.grabLabel==='CLAIM'?'Hold to retrieve pole weapon':context.grabLabel==='SUPERPLEX'?'Throw opponent off top rope':context.grabLabel==='RELEASE'?'Release hold':context.grabLabel==='PIN'?'Pin opponent':context.grabLabel==='BREAK'?'Break grapple':context.grabLabel==='CLIMB'?'Climb top rope':context.grabLabel==='DIVE'?'Top rope dive':'Grapple');
  $('heavy-detail').textContent=context.heavy;$('weapon-detail').textContent=context.weaponDetail;
  $('touch-special').classList.toggle('ready',context.ready);$('touch-special').style.setProperty('--charge',`${context.meter}%`);
  $('finish-detail').textContent=context.ready?'READY!':`${context.meter}%`;
  $('touch-special').setAttribute('aria-label',context.ready?'Finisher ready':`Finisher charging: ${context.meter} percent`);
  $('touch-controls').classList.toggle('escaping',context.escape);$('touch-escape').hidden=!context.escape;
  $('escape-label').textContent=context.escapeLabel;$('escape-fill').style.width=`${context.escapeProgress*100}%`;
}
function rosterPageSize(){return matchMedia('(max-width:650px) and (orientation:portrait)').matches?6:matchMedia('(max-width:1000px), (max-height:600px)').matches?8:12;}
function renderRosterPage(){
  if(!rosterSelection)return;
  const positions=rosterSelection.visible,visible=positions.map(p=>playable[p]),focus=visible.includes(chosen)?chosen:visible[0];
  Array.from($('roster').children).forEach((b,i)=>{b.hidden=!visible.includes(i);if(!b.hidden){const img=b.querySelector('img');if(!img.getAttribute('src'))img.src=img.dataset.src;}b.setAttribute('aria-pressed',String(i===chosen));b.tabIndex=i===focus?0:-1;b.disabled=onlineBusy;});
  $('roster-page').textContent=`${positions[0]+1}–${positions.at(-1)+1} OF ${playable.length} · PAGE ${rosterSelection.page+1}/${rosterSelection.pages}`;
  $('roster-prev').disabled=onlineBusy||rosterSelection.page===0;$('roster-next').disabled=onlineBusy||rosterSelection.page===rosterSelection.pages-1;
  $('roster-select').value=String(chosen);$('selected-fighter').textContent=roster[chosen].name.toUpperCase();
}
function setSelectionPanel(panel){
  selection.dataset.panel=panel;$('show-roster').setAttribute('aria-pressed',String(panel==='roster'));$('show-setup').setAttribute('aria-pressed',String(panel==='setup'));
}
function resizeRoster(){if(rosterSelection){rosterSelection.resize(rosterPageSize());renderRosterPage();}}
function choose(index){if(!rosterSelection?.choose(playable.indexOf(index)))return;chosen=index;const f=roster[index];
  renderRosterPage();
  $('portrait').src=fighterPortrait(f);$('portrait').alt=f.name;$('fighter-name').textContent=f.name;$('fighter-style').textContent=`${f.style.toUpperCase()} · ${fighterProfile(f).label}`;
  $('fighter-traits').textContent=fighterProfile(f).tip;
  $('finisher-name').textContent=f.websiteStats?.finisher||f.finisher;
  $('stats').replaceChildren();
  if(f.websiteStats){
    for(const key of ['power','speed','technique','toughness']){
      const value=f.websiteStats[key],stat=document.createElement('div');stat.className='stat';
      const name=document.createElement('span');name.textContent=key.toUpperCase();
      const track=document.createElement('i');track.className='stat-track';track.setAttribute('aria-hidden','true');
      const fill=document.createElement('i');fill.className='stat-fill';fill.style.width=`${value*10}%`;track.append(fill);
      const score=document.createElement('b');score.textContent=`${value}/10`;stat.append(name,track,score);$('stats').append(stat);
    }
  }else{const note=document.createElement('p');note.className='stats-unlisted';note.textContent='Website ratings not listed. Original game balance.';$('stats').append(note);}
  const approvedSource=f.websiteStats?.source==='User-supplied approval table';
  $('stats-source').textContent=approvedSource?'USER-APPROVED RATINGS':f.websiteStats?'JCW WEBSITE RATINGS ↗':'JCW ROSTER ↗';
  if(approvedSource)$('stats-source').removeAttribute('href');else $('stats-source').setAttribute('href','https://jcwlunacy.net/');
  syncTeams();updateOpponent();
}
/* ---- 4-on-4 elimination teams ----
   Your team (and Player 2's in local play) picks from unlocked fighters; the CPU team may
   include secret fighters, like CPU opponents elsewhere. Slot 1 of your team follows the
   fighter chosen on the roster screen. All eight wrestlers are always different. */
let teams=null;
const teamSelect=(side,slot)=>$(`team-${side?'b':'a'}-${slot}`);
function teamPool(side){return side===0||isLocalMode($('mode').value)?playable.slice():roster.map((_,i)=>i);}
function shuffledFrom(pool,used){const free=pool.filter(i=>!used.has(i));for(let i=free.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[free[i],free[j]]=[free[j],free[i]];}return free;}
function shuffleTeams(){
  const size=teamSize($('mode').value),used=new Set([chosen]),a=[chosen,...shuffledFrom(teamPool(0),used).slice(0,size-1)];a.forEach(i=>used.add(i));
  teams=[a,shuffledFrom(teamPool(1),used).slice(0,size)];renderTeams();
}
function syncTeams(){
  if(!roster.length||!playable.length)return;
  if(!teams){shuffleTeams();return;}
  // Keep every slot legal for the current mode, slot 1 on the chosen fighter, and no repeats.
  // Tag and tornado use the first two slots of each team; elimination uses all four.
  const size=teamSize($('mode').value),used=new Set([chosen]),fixed=[[chosen],[]];
  for(const side of [0,1])for(let slot=side?0:1;slot<size;slot++){const id=teams[side][slot];if(teamPool(side).includes(id)&&!used.has(id)){used.add(id);fixed[side][slot]=id;}}
  for(const side of [0,1])for(let slot=0;slot<size;slot++)if(fixed[side][slot]===undefined){const id=shuffledFrom(teamPool(side),used)[0];used.add(id);fixed[side][slot]=id;}
  teams=fixed;renderTeams();
}
const TEAM_RULES={
  elimination:'Survivor-style: one wrestler per team in the ring. Pin, submit or knock out your opponent to eliminate them, and their next teammate comes in. The winner stays in with the damage taken plus a short breather. Last team with a wrestler left wins.',
  tag:'Tag team: one legal wrestler per side, and you control BOTH wrestlers on your team. Get to your own corner (yours is on the left) and press TAUNT to tag; you take over your partner. One pin, submission or knockout wins the match.',
  tornado:'Tornado tag: all four wrestlers in the ring at once, you and a CPU partner against two CPU wrestlers. Pinned, submitted or knocked out wrestlers are eliminated; hit a wrestler who is pinning your partner to break it up. Last team standing wins.'
};
function renderTeams(){
  if(!teams)return;
  const mode=$('mode').value,size=teamSize(mode);
  for(const side of [0,1])for(let slot=0;slot<TEAM_SIZE;slot++){
    const select=teamSelect(side,slot);if(!select)continue;
    select.hidden=slot>=size;if(slot>=size)continue;
    select.replaceChildren(...teamPool(side).map(i=>{const o=document.createElement('option');o.value=i;o.textContent=roster[i].name.toUpperCase();return o;}));
    select.value=String(teams[side][slot]);select.disabled=onlineBusy||(side===0&&slot===0);
  }
  const local=isLocalMode(mode);$('team-a-label').textContent=local?'PLAYER 1 TEAM':mode==='tag'?'YOUR TEAM · YOU PLAY BOTH':pairMode(mode)?'YOU + CPU PARTNER':'YOUR TEAM';$('team-b-label').textContent=local?'PLAYER 2 TEAM':'CPU TEAM';
  $('team-rules').textContent=TEAM_RULES[pairMode(mode)?mode:'elimination'];
}
function pickTeamSlot(side,slot,id){
  if(!teams||!teamPool(side).includes(id)||(id===chosen&&!(side===0&&slot===0))){renderTeams();return;} // your lead wrestler is set on the roster screen
  // Picking a wrestler already on a team swaps the two slots when both teams allow it.
  for(const s of [0,1]){const at=teams[s].indexOf(id);if(at<0||(s===side&&at===slot))continue;
    const old=teams[side][slot];if(teamPool(s).includes(old)&&!(s===0&&at===0))teams[s][at]=old;else teams[s][at]=undefined;}
  teams[side][slot]=id;
  syncTeams();updateOpponent();
}
function updateChampionship(){
  const active=$('mode').value==='championship';$('championship-panel').hidden=!active;
  if(!active){$('arena').parentElement.hidden=false;if(!loading)$('fight').textContent='FIGHT';return;}if(!championships)return;
  const run=championships.load(roster[chosen].id,$('difficulty').value);
  $('arena').parentElement.hidden=Boolean(run&&run.phase!=='dethroned');
  $('championship-status').textContent=run?championshipLabel(run):'ROAD TO THE BELT · FIVE MATCHES';
  $('championship-record').textContent=run?`${run.titles} title wins · ${run.defenses} defenses this reign · Best: ${run.best}`:'Win five best-of-three matches, then defend your title.';
  $('championship-save').textContent=championships.saved?'Progress saves after each match on this browser. Each fighter and difficulty has its own run.':'Saving unavailable: progress lasts only for this session.';
  $('championship-road').replaceChildren();
  for(let i=0;i<5;i++){const item=document.createElement('li');const name=run?(roster.find(f=>f.id===run.path[i])?.name||'COMPLETED BOUT'):'Opponent revealed when you start';item.textContent=`${run&&i<run.stage?'✓ ':''}${STAGES[i]} · ${name}`;if(run?.phase==='road'&&i===run.stage)item.setAttribute('aria-current','step');$('championship-road').append(item);}
  $('fight').textContent=run?.phase==='defend'?'DEFEND YOUR TITLE':run?.phase==='road'?'CONTINUE CHAMPIONSHIP':'START CHAMPIONSHIP';
}
function refreshSavedArcade(){
  // A saved run for a still-locked secret fighter stays hidden until the belt is won.
  const latest=arcadeRuns?.latest(),run=latest&&(!secrets||secrets.playable(latest.fighter))?latest:null,button=$('resume-arcade');button.hidden=!run;
  if(run){const fighter=roster.find(f=>f.id===run.fighter);button.textContent=`RESUME ARCADE · ${fighter.name.toUpperCase()} · ${run.difficulty.toUpperCase()} · ${run.index}/${run.opponents.length}`;}
}
function flushProgress(){matchRecord?.flush();arcadeRuns?.flush();arcadeRewards?.flush();championships?.flush();}
function updateMatchRecord(){
  if(!matchRecord)return;const record=matchRecord.load();
  const label=`GAME WINS: ${record.wins} · LOSSES: ${record.losses}`;
  $('game-record').textContent=label;
  $('record-save').textContent=matchRecord.saved?'Complete solo and online matches · saved on this browser':'Saving unavailable: this record lasts for this session.';
  $('result-record').textContent=label;
}
function updateArcadeRewards(){
  if(!arcadeRewards||!roster[chosen])return;
  const id=roster[chosen].id,difficulty=$('difficulty').value;
  $('arcade-rewards').hidden=$('mode').value!=='arcade';
  $('arcade-medals').replaceChildren();
  for(const [level,reward] of Object.entries(ARCADE_REWARDS)){
    const earned=Boolean(arcadeRewards.get(id,level)),item=document.createElement('li');
    item.dataset.medal=earned?reward.medal:'locked';item.textContent=`${earned?'✓ ':''}${level.toUpperCase()} · ${reward.medal.toUpperCase()} · ${reward.title}`;$('arcade-medals').append(item);
  }
  $('arcade-save').textContent=(arcadeRewards.triple(id)?'TRIPLE CROWN EARNED! ':`Beat all ${roster.length-1} opponents to earn this difficulty’s medal and portrait frame. `)+(arcadeRewards.saved?'Medals save on this browser.':'Saving unavailable: medals last for this session.');
  const run=arcadeRuns?.load(id,difficulty),continuing=run&&run.index<run.opponents.length;
  $('arcade-progress').textContent=continuing?`SAVED RUN · ${run.index} / ${run.opponents.length} opponents defeated${run.checkpoint?` · Falls ${run.checkpoint.wins.join(' – ')}`:''}`:'Start a run and take on the full roster.';
  $('arcade-new').hidden=!continuing;$('arcade-new').disabled=loading;
  $('arcade-save').textContent+=' '+(arcadeRuns?.saved?'Completed opponents and falls save here. An interrupted round restarts.':'Run saving unavailable: keep this tab open.');
  if($('mode').value==='arcade'&&!loading)$('fight').textContent=continuing?'CONTINUE ARCADE RUN':'START ARCADE RUN';
  $('portrait').dataset.arcadeMedal=arcadeRewards.triple(id)?'triple':arcadeRewards.get(id,difficulty)?ARCADE_REWARDS[difficulty].medal:'none';
}
function updateOpponent(){
  if(!roster.length)return;
  const mode=$('mode').value,opponent=teamPanelMode(mode)&&teams?roster[teams[1][0]]:roster[Number($('opponent').value)||0];
  $('team-panel').hidden=!teamPanelMode(mode);
  $('versus-name').textContent=mode==='online'?'ROOM CODES + QUICK MATCH':mode==='squad'?'UP TO 4 PLAYERS · ROOM CODES':mode==='championship'?'FIVE WINS TO THE BELT':mode==='arcade'?`${roster.length-1} OPPONENTS. ONE CHAMPION.`:isEliminationMode(mode)?`4 ON 4 · ${opponent.name.toUpperCase()} LEADS OFF`:pairMode(mode)&&teams?`VS ${teams[1].map(i=>roster[i].name.toUpperCase()).join(' & ')}`:`VS ${opponent.name.toUpperCase()}`;
  $('versus-avatar').hidden=['arcade','online','championship','squad'].includes(mode);$('versus-avatar').src=fighterPortrait(opponent);
  $('versus-label').textContent=mode==='online'?'ONLINE MULTIPLAYER':mode==='squad'?'ONLINE 4 PLAYER':mode==='championship'?'CHAMPIONSHIP':mode==='arcade'?'ARCADE RUN':pairMode(mode)?(mode==='tag'?'TAG TEAM · CPU TEAM':'TORNADO TAG · CPU TEAM'):isEliminationMode(mode)?(isLocalMode(mode)?'PLAYER 2 TEAM':'CPU TEAM'):isLocalMode(mode)?'PLAYER 2':mode==='practice'?'PRACTICE PARTNER':'CPU OPPONENT';
  $('pole-rules').hidden=!isPoleMode(mode);
  updateChampionship();updateArcadeRewards();
}
function refreshPlayable(){
  // Secret fighters are hidden from the pick list until the belt has been won on this browser.
  playable=secrets?secrets.indices():roster.map((_,i)=>i);
  rosterSelection=new RosterSelection(playable.length,rosterPageSize());
  $('roster-count').textContent=`${playable.length} FIGHTERS`;
  $('show-roster').textContent=`FIGHTERS · ${playable.length}`;
  $('roster-select').replaceChildren(...playable.map(i=>{const option=document.createElement('option');option.value=i;option.textContent=roster[i].name.toUpperCase();return option;}));
  const hidden=secrets?secrets.present.filter(f=>!secrets.playable(f.id)):[];
  $('secret-note').hidden=!hidden.length;
  $('secret-note').textContent=hidden.length?`${hidden.length} SECRET FIGHTER${hidden.length===1?'':'S'} · WIN THE CHAMPIONSHIP BELT TO UNLOCK`:'';
  Array.from($('roster').children).forEach((b,i)=>{b.dataset.secret=secrets?.isSecret(roster[i].id)?'true':'false';});
  if(!playable.includes(chosen))chosen=playable[0]??0;
}
function buildRoster(){
  roster.forEach((f,i)=>{
    const b=document.createElement('button');b.className='fighter-card';b.style.setProperty('--fighter',f.color);b.setAttribute('aria-label',f.name);b.setAttribute('aria-pressed','false');
    const img=document.createElement('img');img.dataset.src=fighterPortrait(f);img.alt='';img.decoding='async';const name=document.createElement('span');name.textContent=f.name.toUpperCase();b.append(img,name);b.onclick=()=>choose(i);$('roster').append(b);
    const option=document.createElement('option');option.value=i;option.textContent=f.name.toUpperCase();$('opponent').append(option);
  });refreshPlayable();$('opponent').value=String(playable.find(i=>i!==chosen)??1);choose(chosen);
  $('roster-select').onchange=()=>choose(Number($('roster-select').value));
  $('roster-prev').onclick=()=>{rosterSelection.turn(-1);renderRosterPage();};
  $('roster-next').onclick=()=>{rosterSelection.turn(1);renderRosterPage();};
  $('show-roster').onclick=()=>setSelectionPanel('roster');$('show-setup').onclick=()=>setSelectionPanel('setup');
  $('confirm-fighter').onclick=()=>{setSelectionPanel('setup');$('mode').focus();};
  $('mode').onchange=()=>{const mode=$('mode').value;$('difficulty-label').hidden=isLocalMode(mode)||['practice','online'].includes(mode);$('opponent').parentElement.hidden=['arcade','online','championship','squad'].includes(mode)||teamPanelMode(mode);if(teamPanelMode(mode))syncTeams();$('opponent-label').textContent=isLocalMode(mode)?'PLAYER 2':'OPPONENT';$('online-lobby').hidden=mode!=='online';$('squad-lobby').hidden=mode!=='squad';$('fight').hidden=netMode(mode);updateOpponent();};
  $('opponent').onchange=updateOpponent;
  for(const side of [0,1])for(let slot=0;slot<TEAM_SIZE;slot++)teamSelect(side,slot).onchange=event=>pickTeamSlot(side,slot,Number(event.target.value));
  $('team-shuffle').onclick=()=>{shuffleTeams();updateOpponent();};$('difficulty').onchange=()=>{updateChampionship();updateArcadeRewards();};
  $('roster').addEventListener('keydown',event=>{
    const columns=getComputedStyle($('roster')).gridTemplateColumns.split(' ').length,current=Array.from($('roster').children).indexOf(event.target);
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns,PageUp:-rosterSelection.pageSize,PageDown:rosterSelection.pageSize}[event.key],position=playable.indexOf(current);
    if(position>=0&&(delta||event.key==='Home'||event.key==='End')){event.preventDefault();choose(playable[event.key==='Home'?0:event.key==='End'?playable.length-1:(position+delta+playable.length)%playable.length]);$('roster').children[chosen].focus();}
  });
}
async function loadFighter(index){
  if(atlases[index])return;
  if(!imagePromises.has(index)){
    let pending;
    pending=loadingImage(fighterAtlas(roster[index])).then(image=>{
      // A match can be changed while an image is decoding. Do not let a stale
      // completion repopulate the cache after retainMatchArtwork evicted it.
      if(imagePromises.get(index)===pending)atlases[index]=image;
      else if(typeof image.src==='string'){try{image.src='';}catch{}}
      return image;
    }).catch(error=>{if(imagePromises.get(index)===pending)imagePromises.delete(index);throw error;});
    imagePromises.set(index,pending);
  }
  await imagePromises.get(index);
}
async function loadArena(index){
  if(arenas[index])return;
  const key=`arena-${index}`;
  if(!imagePromises.has(key)){
    let pending;
    pending=loadingImage(ARENAS[index].src).then(image=>{
      if(imagePromises.get(key)===pending){arenas[index]=image;framePacer.invalidate();}
      else if(typeof image.src==='string'){try{image.src='';}catch{}}
      return image;
    }).catch(error=>{if(imagePromises.get(key)===pending)imagePromises.delete(key);throw error;});
    imagePromises.set(key,pending);
  }
  await imagePromises.get(key);
}
async function startMatch(freshArcade=false){
  if(netMode($('mode').value)||net.active||squad.active||onlineBusy)return;
  if(loading)return;if(runtimeFault&&!renderer.contextLost)renderer.resetSurface();runtimeFault=null;loading=true;pauseScreen.hidden=true;loadingScreen.hidden=false;$('cancel-loading').focus();input.clear();match?.clearInputs();sound.stopEffects();modalState();const thisSession=++session;$('fight').disabled=true;$('fight').textContent='ENTERING THE RING…';
  try{
    const mode=$('mode').value;arena=Number($('arena').value);
    if(secrets&&!secrets.playable(roster[chosen].id)){choose(playable[0]);}
    const arcadeBout=mode==='arcade'?arcadeRuns.start(roster[chosen].id,$('difficulty').value,arena,{fresh:freshArcade}):null;
    if(arcadeBout){arcadeOpponents=arcadeBout.opponents.map(id=>roster.findIndex(f=>f.id===id));arcadeIndex=arcadeBout.index;}
    championshipBout=mode==='championship'?championships.start(roster[chosen].id,$('difficulty').value,arena):null;
    if(teamPanelMode(mode))syncTeams();
    const matchTeams=teamPanelMode(mode)?teams.map(t=>t.slice(0,teamSize(mode))):null;
    const opponent=championshipBout?roster.findIndex(f=>f.id===championshipBout.opponent):mode==='arcade'?arcadeOpponents[arcadeIndex]:matchTeams?matchTeams[1][0]:Number($('opponent').value);
    if(championshipBout)arena=championshipArena(championshipBout);
    if(arcadeBout)arena=(arcadeBout.arena+arcadeIndex)%ARENAS.length;
    // The previous match is covered by the menu: free it before decoding the next pair.
    // Tag partners wait on the apron and tornado puts all four in at once: load every one.
    const needed=[...new Set(pairMode(mode)?matchTeams.flat():[chosen,opponent])];
    retainMatchArtwork(atlases,arenas,imagePromises,needed,arena);
    const artwork=await Promise.allSettled([...needed.map(i=>loadFighter(i)),loadArena(arena)]);
    const failed=artwork.find(r=>r.status==='rejected');if(failed)throw failed.reason;
    if(thisSession!==session)return;
    if(renderer.contextLost)throw new Error('Graphics are still recovering. Try again or reload.');
    if(runtimeFault)renderer.resetSurface();runtimeFault=null;graphicsWaiting=false;
    last=performance.now();accumulator=0;framePacer.invalidate();
    localIndex=0;localPlayer=0;renderer.localIndex=0;renderer.localPlayer=0;onlineStarted=false;onlineFailed=false;$('network-banner').hidden=true;$('pause-button').setAttribute('aria-label','Pause match');
    match=new Match(roster,chosen,opponent,{mode,difficulty:$('difficulty').value,arcadeIndex,championshipLabel:championshipBout?championshipLabel(championshipBout):null,teams:matchTeams});
    match.championshipBout=championshipBout;match.arcadeBout=arcadeBout;tally=newTally();lastPinAttacker=null;match.resultTicket=arcadeBout?.ticket||championshipBout?.ticket||resultTicket();
    if(arcadeBout)arcadeRuns.restore(arcadeBout,match);
    retainMatchArtwork(atlases,arenas,imagePromises,matchArt(match),arena);
    coach?.start();creditsPending=false;creditsScreen.hidden=true;paused=false;selection.hidden=true;pauseScreen.hidden=true;resultScreen.hidden=true;helpScreen.hidden=true;modalState();input.active=true;input.setMode(mode);if(coarse.matches||preferences.touch==='on')input.scheme='touch';renderer.reset();touchSignature='';$('pause-button').hidden=false;updateTouch();sound.resume();
    $('footer-status').textContent=championshipBout?championshipLabel(championshipBout):isPoleMode(mode)?'WEAPON ON A POLE · CLAIM THE CHAIR, THEN WIN TWO FALLS':mode==='tag'?'TAG TEAM · TAUNT IN YOUR CORNER TO TAG · ONE FALL':mode==='tornado'?'TORNADO TAG · ALL FOUR IN THE RING · LAST TEAM STANDING':isEliminationMode(mode)?`4 ON 4 ELIMINATION · LAST TEAM STANDING${isLocalMode(mode)?' · PLAYER 1 VS PLAYER 2':''}`:isLocalMode(mode)?'LOCAL VERSUS · TWO PLAYERS. ONE RING.':mode==='arcade'?`ARCADE RUN · OPPONENT ${arcadeIndex+1} OF ${roster.length-1}`:mode==='practice'?'PRACTICE · FULL METER · AUTO RESET':'VS CPU · BEST OF THREE';
    document.activeElement?.blur();status(pairMode(mode)?`${formatTitle(match)}. ${matchTeams[0].map(i=>roster[i].name).join(' and ')} versus ${matchTeams[1].map(i=>roster[i].name).join(' and ')}.`:`Round ${match.round}. ${roster[chosen].name} versus ${roster[opponent].name}.`);
    if(match.phase==='done')finishMatch();
  }catch(error){if(thisSession===session)recoverRuntime(error,false,'The next match could not load. Retry when your connection is ready. Saved arcade opponents and falls are kept.');}
  finally{if(thisSession===session){loading=false;loadingScreen.hidden=true;modalState();$('fight').disabled=false;updateChampionship();updateArcadeRewards();}}
}
function togglePause(force){
  if(loading||runtimeFault||!match||match.phase==='done'||!selection.hidden||!helpScreen.hidden)return;
  if(netMode(match.options.mode)){
    input.clear();net.capture(emptyInput());net.sendInput(true);squad.capture(emptyInput());squad.sendInput(true);
    if(force===true||onlineFailed)return;
    $('pause-art').hidden=true;$('pause-title').textContent='ONLINE MATCH CONTINUES';$('pause-detail').textContent=match.options.mode==='squad'?(squad.host?'You are hosting: leaving ends the match for everyone. Return to the fight or leave.':'The others are still in the ring. If you leave, the CPU takes over your wrestler.'):'The other player is still in the ring. Return to the fight or leave the match.';$('pause-detail').hidden=false;
    $('restart').hidden=true;$('resume').hidden=false;
    if(pauseScreen.hidden)showModal(pauseScreen,$('resume'));else hideModal(pauseScreen);
    updateTouch();return;
  }
  $('reload-game').hidden=true;$('restart').textContent=match.options.mode==='arcade'?'RESTART ROUND':'RESTART MATCH';$('pause-art').hidden=false;$('pause-title').textContent='MATCH PAUSED';$('pause-detail').hidden=true;$('restart').hidden=false;$('resume').hidden=false;
  paused=force===true?true:!paused;input.clear();match.clearInputs();if(paused){showModal(pauseScreen,$('resume'));sound.suspend();}else{pauseScreen.hidden=true;modalState();sound.resume();document.activeElement?.blur();}updateTouch();
}
function quit(){flushProgress();if(runtimeFault&&!renderer.contextLost)renderer.resetSurface();loading=false;loadingScreen.hidden=true;graphicsWaiting=false;$('fight').disabled=false;creditsPending=false;creditsScreen.hidden=true;sound.stopEffects();retainMatchArtwork(atlases,arenas,imagePromises,[],arena);session++;runtimeFault=null;net.leave().catch(()=>{});squad.leave().catch(()=>{});onlineStarted=false;onlineFailed=false;setOnlineBusy(false);snapshotBuffer=null;squadBuffer=null;squadDrops=new Set();$('squad-room').hidden=true;$('squad-start').hidden=true;localIndex=0;localPlayer=0;renderer.localIndex=0;renderer.localPlayer=0;match=null;paused=false;input.active=false;input.clear();selection.hidden=false;pauseScreen.hidden=true;resultScreen.hidden=true;helpScreen.hidden=true;modalState();renderer.reset();sound.resume();$('pause-button').hidden=true;$('network-banner').hidden=true;$('room-share').hidden=true;$('online-status').textContent='Create a room, join a friend, or try Quick Match.';$('squad-status').textContent='Create a 4-player room or join one with a code.';updateTouch();$('footer-status').textContent='SELECT YOUR FIGHTER. SETTLE IT IN THE RING.';updateChampionship();updateArcadeRewards();updateMatchRecord();refreshSavedArcade();($('mode').value==='online'?$('online-quick'):$('mode').value==='squad'?$('squad-create'):$('fight')).focus();}
// Which side this browser plays for. Team modes count the team, not one wrestler.
const mySide=()=>match?.routed?teamOfSeat(localPlayer):localIndex;
function winnerFighter(m){return m.fighters.find((f,i)=>(m.brawl?f.side:i)===m.winner&&!f.out)||m.fighters.find(f=>f.side===m.winner)||m.fighters[m.winner];}
function finishMatch(){
  if(match.resultShown)return;
  matchRecord.record(match,mySide());updateMatchRecord();
  input.active=false;input.clear();$('pause-button').hidden=true;
  const won=match.winner===mySide(),arcade=match.options.mode==='arcade',champion=arcade&&won&&arcadeIndex===arcadeOpponents.length-1;
  $('result-win-art').hidden=!(won||isLocalMode(match.options.mode));
  $('result-title').textContent=champion?'LUNACY CHAMPION':`${match.fighters[match.winner].definition.name.toUpperCase()} WINS`;
  $('result-method').textContent=champion?'ENTIRE ROSTER DEFEATED':match.method;
  $('result-detail').textContent=`${match.wins[0]} — ${match.wins[1]}${arcade?` · ${Math.min(arcadeOpponents.length,arcadeIndex+(won?1:0))} of ${arcadeOpponents.length} opponents defeated`:''}`;
  if(match.teams){
    const local=isLocalMode(match.options.mode),side=match.winner,online=match.options.mode==='squad',title=formatTitle(match);
    const names=s=>match.teams[s].map(i=>roster[i].name).join(' & '),seats=s=>s?'P2 + P4':'P1 + P3';
    $('result-title').textContent=online?(won?'YOUR TEAM WINS':`${seats(side)} WIN`):local?`PLAYER ${side+1} TEAM WINS`:won?'YOUR TEAM WINS':'CPU TEAM WINS';
    if(match.format==='elimination'){
      const survivors=match.teams[side].slice(match.slot[side]).map(i=>roster[i].name);
      $('result-method').textContent=survivors.length===1?`${title} · SOLE SURVIVOR: ${survivors[0].toUpperCase()}`:`${title} · ${match.method}`;
      $('result-detail').textContent=`Survivors: ${survivors.join(', ')} · ${match.out[1-side].length} eliminated vs ${match.out[side].length} · ${match.round} falls`;
    }else{
      const survivors=match.brawl?match.fighters.filter(f=>f.side===side&&!f.out).map(f=>f.definition.name):[];
      $('result-method').textContent=`${title} · ${match.method}${survivors.length===1&&match.brawl?` · SOLE SURVIVOR: ${survivors[0].toUpperCase()}`:''}`;
      $('result-detail').textContent=`${names(side)} defeat ${names(1-side)}${online?` · ${seats(side)}`:''}`;
    }
  }
  const winner=winnerFighter(match).definition;$('winner-portrait').src=fighterPortrait(winner);$('winner-portrait').alt=winner.name;
  $('rematch').textContent=match.options.mode==='squad'?'BACK TO 4-PLAYER LOBBY':match.options.mode==='online'?'BACK TO ONLINE LOBBY':arcade&&won&&!champion?'NEXT OPPONENT':arcade?(won?'NEW ARCADE RUN':'RETRY OPPONENT'):'REMATCH';
  $('championship-belt').hidden=true;creditsPending=false;$('show-credits').hidden=true;$('secret-unlock').hidden=true;resultScreen.classList.remove('champion-result');
  let siteOutcome=null,siteRun=null,siteReward=null;
  if(match.options.mode==='championship'){
    const result=championships.settle(match.championshipBout,won);
    if(result){
      const {run,outcome}=result;siteOutcome=outcome;siteRun={titles:run.titles,defenses:run.defenses,best:run.best};
      const revealed=outcome==='crowned'&&secrets?secrets.unlock(run.fighter):[];
      $('secret-unlock').hidden=!revealed.length;
      if(revealed.length){$('secret-unlock').textContent=`SECRET FIGHTERS UNLOCKED · ${revealed.map(f=>f.name.toUpperCase()).join(' · ')} · ${secrets.saved?'Saved on this browser.':'Session only — saving unavailable.'}`;refreshPlayable();choose(chosen);}
      $('result-title').textContent=outcome==='crowned'?'LUNACY CHAMPION!':outcome==='defended'?'TITLE DEFENDED!':outcome==='dethroned'?'THE BELT CHANGES HANDS':won?'ONE STEP CLOSER':'YOUR RUN CONTINUES';
      $('result-method').textContent=`${championshipLabel(match.championshipBout)} · ${match.method}`;
      $('result-detail').textContent=`${match.wins[0]} — ${match.wins[1]} · ${run.titles} title wins · ${run.defenses} defenses · Best: ${run.best}. ${championships.saved?'Progress saved.':'Session only — browser saving unavailable.'}`;
      $('championship-belt').hidden=!['crowned','defended'].includes(outcome);
      if(['crowned','defended'].includes(outcome)){resultScreen.classList.add('champion-result');$('show-credits').hidden=false;sound.celebrate();}
      creditsPending=outcome==='crowned';
      $('rematch').textContent=outcome==='dethroned'?'CHASE THE BELT':run.phase==='defend'?'DEFEND YOUR TITLE':won?'NEXT CHAMPIONSHIP MATCH':'RETRY THIS MATCH';
          if(creditsPending)$('rematch').textContent='CELEBRATE · VIEW CREDITS';
    }else{$('result-detail').textContent+=' · This run changed in another window; continue from the saved match.';$('rematch').textContent='CONTINUE SAVED RUN';}
  }
  $('arcade-reward-result').hidden=true;
  if(champion){
    const reward=arcadeRewards.award({fighter:match.fighters[0].definition.id,difficulty:match.options.difficulty,defeated:arcadeOpponents.map(i=>roster[i].id),mode:match.options.mode,won});
    siteReward=reward?{medal:reward.medal,fresh:reward.fresh,triple:arcadeRewards.triple(winner.id)}:null;
    if(reward){const box=$('arcade-reward-result');box.hidden=false;box.dataset.medal=arcadeRewards.triple(winner.id)?'triple':reward.medal;box.textContent=`${reward.medal.toUpperCase()} MEDAL · ${reward.title}${arcadeRewards.triple(winner.id)?' · TRIPLE CROWN!':''} · ${reward.fresh?'PORTRAIT FRAME EARNED':'MEDAL ALREADY EARNED'} · ${arcadeRewards.saved?'Saved on this browser.':'Session only — saving unavailable.'}`;sound.celebrate();updateArcadeRewards();}
  }
  if(arcade){
    const saved=arcadeRuns.settle(match.arcadeBout,won);
    $('result-detail').textContent+=saved?(arcadeRuns.saved?' · Progress saved.':' · Session only — saving unavailable.'):' · Continue from the saved run.';
  }
  showModal(resultScreen,$('rematch'));status($('result-title').textContent);match.resultShown=true;
  try{const mode=match.options.mode,mine=match.teams&&match.routed?match.teams[mySide()][localPlayer>>1]??match.teams[mySide()][0]:null;
    const me=mine!=null?roster[mine]:match.fighters[localIndex].definition,them=match.routed?roster[match.teams[1-mySide()][0]]:match.fighters[1-localIndex].definition;
    siteReport({won,local:isLocalMode(mode),mode,pole:isPoleMode(mode),difficulty:match.options.difficulty,method:match.method,wins:match.wins.slice(),
      fighter:me.id,fighterName:me.name,opponent:them.id,opponentName:them.name,rosterSize:roster.length,arena,arenaCount:ARENAS.length,
      arcadeChampion:champion,medal:siteReward,championship:siteOutcome,run:siteRun,tally:tally||newTally()});}catch(error){}
  if(creditsPending)openCredits();
}
function setOnlineBusy(busy){
  onlineBusy=busy;
  for(const id of ['online-quick','online-create','online-join','join-code','squad-create','squad-join','squad-code','squad-format','mode','arena','roster-select','confirm-fighter','show-roster','show-setup','resume-arcade'])$(id).disabled=busy;
  document.querySelectorAll('.fighter-card').forEach(button=>button.disabled=busy);
  renderRosterPage();
  const squadMode=$('mode').value==='squad';$('online-cancel').hidden=!busy||squadMode;$('squad-cancel').hidden=!busy||!squadMode;
}
function onlineStatus(message,code){
  $('online-status').textContent=message;
  if(code){$('room-code').textContent=code;$('room-share').hidden=onlineStarted;}
  if(onlineStarted){$('network-banner').textContent=message;$('network-banner').hidden=false;}
}
async function beginOnline(kind){
  if(onlineBusy)return;
  const ticket=++session;onlineFailed=false;setOnlineBusy(true);$('room-share').hidden=true;
  try{await net.begin(kind,chosen,Number($('arena').value),$('join-code').value);}
  catch(error){if(ticket===session){$('online-status').textContent=/permission|denied/i.test(error.message)?'Online rooms are unavailable. The game’s Firebase access needs checking.':error.message;}}
  finally{if(ticket===session&&!net.active)setOnlineBusy(false);}
}
async function prepareOnline(meta,role){
  const ticket=session;
  retainMatchArtwork(atlases,arenas,imagePromises,[meta.host.fighter,meta.guest.fighter],meta.arena);
  await Promise.all([loadFighter(meta.host.fighter),loadFighter(meta.guest.fighter),loadArena(meta.arena)]);
  if(ticket!==session||!net.active)throw Object.assign(new Error('Cancelled'),{cancelled:true});
  arena=meta.arena;localIndex=role==='host'?0:1;renderer.localIndex=localIndex;
  match=new Match(roster,meta.host.fighter,meta.guest.fighter,{mode:'online'});match.resultTicket=resultTicket();
  retainMatchArtwork(atlases,arenas,imagePromises,match.ids,arena);
  snapshotBuffer=role==='guest'?new SnapshotBuffer(match.ids):null;
  renderer.reset();touchSignature='';input.setMode('online');input.clear();
}
function startOnline(meta,role){
  if(!match||!net.active)return;
  onlineStarted=true;paused=false;onlineFailed=false;tally=newTally();lastPinAttacker=null;selection.hidden=true;pauseScreen.hidden=true;helpScreen.hidden=true;resultScreen.hidden=true;
  input.active=true;if(coarse.matches||preferences.touch==='on')input.scheme='touch';
  $('room-share').hidden=true;$('pause-button').hidden=false;$('pause-button').setAttribute('aria-label','Match menu');
  $('network-banner').hidden=false;$('network-banner').textContent=`ONLINE · YOU ARE P${localIndex+1} · ROOM ${net.code}`;
  $('footer-status').textContent='ONLINE VERSUS · BEST OF THREE';modalState();updateTouch();sound.resume();document.activeElement?.blur();
  status(`Online match. You are player ${localIndex+1}.`);
}
function onlineEnded(message){
  setOnlineBusy(false);$('room-share').hidden=true;$('online-status').textContent=message;onlineStarted=false;
  if(match?.phase==='done')return;
  if(!match||!selection.hidden){match=null;renderer?.reset();return;}
  onlineFailed=true;paused=true;input.active=false;input.clear();
  $('network-banner').textContent=message;$('pause-art').hidden=true;$('pause-title').textContent='CONNECTION ENDED';$('pause-detail').textContent=message;$('pause-detail').hidden=false;
  $('resume').hidden=true;$('restart').hidden=true;showModal(pauseScreen,$('quit'));sound.suspend();
}
/* ---- four-player online rooms ---- */
const FORMAT_NAMES={tag:'TAG TEAM · TAUNT IN YOUR CORNER TO TAG',tornado:'TORNADO TAG · ALL 4 IN THE RING',elimination:'ELIMINATION · ONE-ON-ONE, NEXT IN'};
function squadStatus(message,code){
  $('squad-status').textContent=message;
  if(code){$('squad-room-code').textContent=code;$('squad-room').hidden=onlineStarted;}
  if(onlineStarted){$('network-banner').textContent=message;$('network-banner').hidden=false;}
}
function squadLobby(meta,seat){
  $('squad-room').hidden=false;$('squad-room-type').textContent=FORMAT_NAMES[meta.format]||'';
  const seats=seatsOf(meta);
  $('squad-seats').replaceChildren(...seats.map((s,n)=>{
    const li=document.createElement('li');li.dataset.team=String(teamOfSeat(n));li.dataset.open=String(!s);li.dataset.you=String(n===seat);
    li.textContent=`P${n+1}${n===seat?' (YOU)':''} · ${s?roster[s.fighter]?.name.toUpperCase():'OPEN · CPU IF EMPTY'}`;return li;
  }));
  const people=seats.filter(Boolean).length;
  $('squad-start').hidden=seat!==0;$('squad-start').disabled=false;
  $('squad-status').textContent=seat===0?`${people} OF 4 IN THE ROOM · Share code ${squad.code}. The match starts when all four are in, or press START NOW.`:`${people} OF 4 IN THE ROOM · YOU ARE P${seat+1} · Waiting for the host to start.`;
}
async function beginSquad(kind){
  if(onlineBusy)return;
  const ticket=++session;onlineFailed=false;setOnlineBusy(true);$('squad-room').hidden=true;
  try{await squad.begin(kind,chosen,{arena:Number($('arena').value),format:$('squad-format').value,code:$('squad-code').value});}
  catch(error){if(ticket===session){$('squad-status').textContent=/permission|denied/i.test(error.message)?'Online rooms are unavailable. The game’s Firebase access needs checking.':error.message;}}
  finally{if(ticket===session&&!squad.active)setOnlineBusy(false);}
}
async function prepareSquad(meta,seat){
  const ticket=session,teamIds=squadTeams(meta),all=teamIds.flat();
  retainMatchArtwork(atlases,arenas,imagePromises,all,meta.arena);
  await Promise.all([...all.map(i=>loadFighter(i)),loadArena(meta.arena)]);
  if(ticket!==session||!squad.active)throw Object.assign(new Error('Cancelled'),{cancelled:true});
  arena=meta.arena;localPlayer=seat;renderer.localPlayer=seat;
  match=new Match(roster,teamIds[0][0],teamIds[1][0],{mode:'squad',format:meta.format,teams:teamIds,cpuPlayers:[...cpuSeats(meta),...squadDrops],difficulty:$('difficulty').value});
  match.resultTicket=resultTicket();localIndex=localFighter();renderer.localIndex=localIndex;
  squadBuffer=seat===0?null:new SquadSnapshotBuffer(teamIds);
  renderer.reset();touchSignature='';input.setMode('online');input.clear();
}
function startSquad(meta,seat){
  if(!match||!squad.active)return;
  onlineStarted=true;paused=false;onlineFailed=false;tally=newTally();lastPinAttacker=null;selection.hidden=true;pauseScreen.hidden=true;helpScreen.hidden=true;resultScreen.hidden=true;
  input.active=true;if(coarse.matches||preferences.touch==='on')input.scheme='touch';
  $('squad-room').hidden=true;$('squad-start').hidden=true;$('pause-button').hidden=false;$('pause-button').setAttribute('aria-label','Match menu');
  const team=teamOfSeat(seat)?'P2 + P4':'P1 + P3';
  $('network-banner').hidden=false;$('network-banner').textContent=`ONLINE 4 PLAYER · YOU ARE P${seat+1} (${team}) · ROOM ${squad.code}`;
  $('footer-status').textContent=`ONLINE · ${formatTitle(match)} · ${team} IS YOUR TEAM`;modalState();updateTouch();sound.resume();document.activeElement?.blur();
  status(`Online four-player ${formatTitle(match).toLowerCase()}. You are player ${seat+1}.`);
}
function squadDropped(seat){
  // Host only: a friend left mid-match, so the CPU takes their wrestler.
  squadDrops.add(seat);match?.cpuPlayers?.add(seat);
  if(onlineStarted){$('network-banner').textContent=`P${seat+1} LEFT · THE CPU TAKES OVER · ROOM ${squad.code}`;status(`Player ${seat+1} left. The CPU takes over their wrestler.`);}
}
function squadEnded(message){
  setOnlineBusy(false);$('squad-room').hidden=true;$('squad-start').hidden=true;$('squad-status').textContent=message;onlineStarted=false;
  if(match?.phase==='done')return;
  if(!match||!selection.hidden){match=null;renderer?.reset();return;}
  onlineFailed=true;paused=true;input.active=false;input.clear();
  $('network-banner').textContent=message;$('pause-art').hidden=true;$('pause-title').textContent='CONNECTION ENDED';$('pause-detail').textContent=message;$('pause-detail').hidden=false;
  $('resume').hidden=true;$('restart').hidden=true;showModal(pauseScreen,$('quit'));sound.suspend();
}
// The wrestler this browser controls right now (team play), or the nearest stand-in
// while it waits on the apron, between falls, or after being eliminated.
function localFighter(){
  if(!match?.routed)return localIndex;
  const i=match.fighters.findIndex(f=>f.player===localPlayer);
  return i>=0?i:Math.min(teamOfSeat(localPlayer),match.fighters.length-1);
}
function teamCoach(){
  if(!match?.routed||match.phase!=='fight')return '';
  const mine=match.fighters.find(f=>f.player===localPlayer);
  if(match.brawl&&mine?.out)return 'ELIMINATED · CHEER ON YOUR PARTNER';
  if(!mine)return match.format==='tag'?'ON THE APRON · YOUR PARTNER MUST TAG YOU IN':match.out?.[teamOfSeat(localPlayer)]?.includes(match.teams[teamOfSeat(localPlayer)][localPlayer>>1])?'ELIMINATED · CHEER ON YOUR TEAM':'WAITING · YOUR TEAMMATE IS IN THE RING';
  if(match.format==='tag'&&match.canTag(match.fighters.indexOf(mine)))return 'IN YOUR CORNER · TAUNT TO TAG YOUR PARTNER';
  return '';
}
function prepareNextFall(m,next){
  // The next wrestler's sheet decodes while the elimination banner plays; the fall waits for it.
  if(next.every(i=>atlases[i]))return;
  m.waiting=true;const thisSession=session;
  retainMatchArtwork(atlases,arenas,imagePromises,[...new Set([...m.ids,...next])],arena);
  Promise.all(next.map(i=>loadFighter(i))).then(()=>{if(match===m&&thisSession===session)m.waiting=false;})
    .catch(error=>{if(match===m&&thisSession===session)recoverRuntime(error,false,'The next wrestler could not load. Retry the match when your connection is ready.');});
}
function matchEvents(events){
  // Persist the fall before optional sound, effects or UI work can fail.
  if(match?.arcadeBout&&events.some(e=>e.type==='roundEnd'))arcadeRuns.checkpoint(match.arcadeBout,match);
  for(const e of events){
    if(e.type==='elimination'&&e.next)prepareNextFall(match,e.next);
    if(e.type==='round'&&match?.teams)retainMatchArtwork(atlases,arenas,imagePromises,matchArt(match),arena);
  }
  const banners=new Set(),effects=new Set();
  for(const e of events){
    if(e.type==='special')banners.add('lunacy');
    if(e.type==='kickout')banners.add('kickout');
    if(e.type==='reversal'||e.type==='secondWind')banners.add(e.type);
    if(e.type==='roundEnd'){
      if(e.method==='PINFALL')banners.add('pinfall');
      if(e.method==='TAP OUT')banners.add('tapout');
      if(e.method==='TIME LIMIT')banners.add('timeout');
    }
    if(e.type==='block')effects.add('guard');
    if(e.type==='slam'||e.type==='land')effects.add('ground');
    if(e.type==='hit')effects.add(e.move==='light'?'chips':'impact');
  }
  requestArtwork([...banners],[...effects]);
  if(tally){for(const e of events){
    if(e.type==='special'&&e.index===localIndex)tally.specials++;
    if(e.type==='reversal'&&e.index===localIndex)tally.reversals++;
    if(e.type==='secondWind'&&e.index===localIndex)tally.secondWinds++;
    if(e.type==='weapon'&&e.index===localIndex)tally.weapons++;
    if(e.type==='pin')lastPinAttacker=e.index;
    if(e.type==='kickout'&&lastPinAttacker!=null&&lastPinAttacker!==localIndex)tally.kickouts++;
    if(e.type==='roundEnd'&&e.winner===localIndex){if(e.method==='PINFALL')tally.pins++;else if(e.method==='TAP OUT')tally.taps++;else if(e.method==='TIME LIMIT')tally.timeouts++;}
  }}
  coach?.receive(events,localIndex);renderer.receive(events,match);sound.play(events,match);
  if(input.scheme==='touch'&&events.some(e=>['hit','slam','reversal','secondWind'].includes(e.type)&&(e.index===localIndex||e.attacker===localIndex)))haptics.pulse(events.some(e=>e.type==='slam')?50:32);
  for(const e of events){if(e.type==='fight')status('Fight!');if(e.type==='reversal')status(`Player ${e.index+1} reverses the strike. Counterattack!`);if(e.type==='secondWind')status(`Player ${e.index+1} gets a second wind: 25 Lunacy meter.`);if(e.type==='ropeBreak')status('Rope break. The hold is released.');if(e.type==='pinRelease')status('Hold released.');if(e.type==='count')status(`Pin count ${e.count}`);if(e.type==='roundEnd')status(e.winner==null?'Round drawn':match.teams&&match.format!=='elimination'?`${match.teams[e.winner].map(i=>roster[i].name).join(' and ')} win by ${e.method.toLowerCase()}`:`${match.fighters[e.winner].definition.name} wins the round by ${e.method.toLowerCase()}`);if(e.type==='tag')status(`Tag! ${roster[e.to]?.name} is the legal wrestler.`);if(e.type==='elimination'&&e.live)status(`${e.eliminated.map(x=>roster[x.id]?.name).join(', ')} eliminated.`);if(e.type==='pinBreak')status('The pin is broken up!');if(e.type==='suddenDeath')status('Sudden death. The next finish wins.');}
}
// Which players are pinned, held or down right now (controller mashing counts as kick-out taps).
function escapeState(){
  if(!match||match.phase!=='fight')return [false,false];
  const pinned=match.pin?(match.pin.defender??1-match.pin.attacker):null;
  const esc=i=>Boolean(match.fighters[i])&&(pinned===i||match.fighters[i].state==='down');
  return isLocalMode(match.options.mode)?[esc(0),esc(1)]:[esc(localIndex),false];
}
// Artwork a match needs on screen: tag partners stand on the apron, so keep the whole team.
function matchArt(m){return m.teams&&m.format!=='elimination'?m.teams.flat():m.ids;}
function recoverRuntime(error,graphics=false,detail=null){
  if(graphics)graphicsWaiting=true;
  if(runtimeFault)return;
  runtimeFault=error instanceof Error?error:new Error(String(error));
  console.error('Recoverable game runtime error',runtimeFault);
  try{localStorage.setItem('lunacy-last-error-v1',JSON.stringify({date:new Date().toISOString(),message:runtimeFault.message,stack:runtimeFault.stack?.slice(0,2500),mode:match?.options.mode,round:match?.round,arcadeIndex,fighters:match?.ids}));}catch{}
  paused=true;helpScreen.hidden=true;resultScreen.hidden=true;creditsScreen.hidden=true;helpWasPaused=true;input.active=false;input.clear();match?.clearInputs?.();sound.suspend();accumulator=0;
  if(net.active||squad.active){onlineFailed=true;net.leave().catch(()=>{});squad.leave().catch(()=>{});}
  $('pause-art').hidden=true;$('pause-title').textContent=graphics?'RESTORING THE RING':'MATCH PAUSED';
  $('pause-detail').textContent=detail||(graphics?'Graphics were interrupted. Your match is paused while the screen recovers.':'The match stopped after an error. Retry to continue; saved arcade opponents and falls are kept.');
  $('pause-detail').hidden=false;$('resume').hidden=true;$('restart').hidden=netMode(match?.options.mode);$('restart').textContent='RETRY MATCH';$('reload-game').hidden=false;
  $('footer-status').textContent='MATCH PAUSED · YOUR SAVED RUN IS KEPT.';
  try{showModal(pauseScreen,$('restart').hidden?$('quit'):$('restart'));}catch{pauseScreen.hidden=false;}
}
function graphicsRestored(){
  framePacer.invalidate();if(!graphicsWaiting)return;graphicsWaiting=false;runtimeFault=null;last=performance.now();accumulator=0;
  if(loading)return;
  if(match?.options.mode==='online'){onlineEnded('Graphics recovered. Return to the lobby to reconnect.');return;}
  if(match?.options.mode==='squad'){squadEnded('Graphics recovered. Return to the lobby to reconnect.');return;}
  if(!match||!selection.hidden||match.phase==='done'){pauseScreen.hidden=true;modalState();if(match?.phase==='done'){if(match.resultShown)showModal(resultScreen,$('rematch'));else finishMatch();}return;}
  paused=true;input.active=true;$('pause-title').textContent='RING RESTORED';$('pause-detail').textContent='Your match is ready. Resume when you are.';$('pause-detail').hidden=false;$('resume').hidden=false;$('reload-game').hidden=true;
  showModal(pauseScreen,$('resume'));
}
$('online-quick').onclick=()=>beginOnline('quick');$('online-create').onclick=()=>beginOnline('create');$('online-join').onclick=()=>beginOnline('join');
$('join-code').addEventListener('input',()=>{$('join-code').value=$('join-code').value.toUpperCase().replace(/[^A-Z-]/g,'');});
$('join-code').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();beginOnline('join');}});
$('squad-create').onclick=()=>beginSquad('create');$('squad-join').onclick=()=>beginSquad('join');
$('squad-code').addEventListener('input',()=>{$('squad-code').value=$('squad-code').value.toUpperCase().replace(/[^A-Z0-9-]/g,'');});
$('squad-code').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();beginSquad('join');}});
$('squad-start').onclick=async()=>{$('squad-start').disabled=true;if(!await squad.launch())$('squad-start').disabled=false;};
$('squad-cancel').onclick=()=>{session++;squad.leave().catch(()=>{});setOnlineBusy(false);$('squad-room').hidden=true;$('squad-start').hidden=true;$('squad-status').textContent='Room left. Create or join another 4-player room.';};
$('online-cancel').onclick=()=>{session++;net.leave().catch(()=>{});setOnlineBusy(false);$('room-share').hidden=true;$('online-status').textContent='Room left. Create or join another match.';};
addEventListener('pagehide',()=>{flushProgress();net.leave().catch(()=>{});squad.leave().catch(()=>{});});
$('fight').onclick=()=>startMatch();$('pause-button').onclick=()=>togglePause();$('resume').onclick=()=>togglePause();$('restart').onclick=()=>startMatch();$('reload-game').onclick=()=>{flushProgress();location.reload();};$('cancel-loading').onclick=quit;$('arcade-new').onclick=()=>startMatch(true);$('quit').onclick=quit;$('result-quit').onclick=quit;
function openCredits(){$('credits-victory').textContent=`${match.fighters[match.winner].definition.name.toUpperCase()} · ${match.wins[0]} — ${match.wins[1]} · ${championships.saved?'YOUR TITLE IS SAVED':'TITLE HELD FOR THIS SESSION'}`;creditsPending=false;resultScreen.hidden=true;showModal(creditsScreen,$('credits-defend'));status('Championship credits. Your title is saved.');}
$('show-credits').onclick=openCredits;
$('credits-back').onclick=()=>{creditsScreen.hidden=true;$('rematch').textContent='DEFEND YOUR TITLE';showModal(resultScreen,$('rematch'));};
$('credits-defend').onclick=()=>startMatch();
$('resume-arcade').onclick=()=>{
  if(loading||onlineBusy||net.active)return;
  const run=arcadeRuns?.latest();if(!run||(secrets&&!secrets.playable(run.fighter))){refreshSavedArcade();return;}
  $('mode').value='arcade';$('difficulty').value=run.difficulty;$('arena').value=String(run.arena);
  choose(roster.findIndex(f=>f.id===run.fighter));$('mode').onchange();setSelectionPanel('setup');return startMatch();
};
$('rematch').onclick=()=>{if(creditsPending){openCredits();return;}if(netMode(match.options.mode)){quit();return;}startMatch();};
$('arena').onchange=async()=>{arena=Number($('arena').value);const requested=arena;retainMatchArtwork(atlases,arenas,imagePromises,match?matchArt(match):[],arena);try{await loadArena(requested);if(arena===requested)framePacer.invalidate();}catch{if(arena===requested)status('Arena could not load. Press FIGHT to retry.');}};
$('controls').onclick=()=>{if(loading||runtimeFault||!helpScreen.hidden)return;helpWasPaused=paused;if(match){if(!netMode(match.options.mode))paused=true;input.clear();match.clearInputs();net.capture(emptyInput());net.sendInput(true);squad.capture(emptyInput());squad.sendInput(true);}sound.suspend();showModal(helpScreen,$('close-help'));};
function closeHelp(){paused=helpWasPaused;hideModal(helpScreen);input.clear();match?.clearInputs();if(!paused)sound.resume();updateTouch();}
$('close-help').onclick=closeHelp;
function soundLabel(){const on=sound.enabled;$('sound').textContent=on?'SOUND ON':'SOUND OFF';$('sound').setAttribute('aria-pressed',String(on));$('sound').setAttribute('aria-label',on?'Mute sound':'Enable sound');}
$('sound').onclick=async()=>{const on=await sound.enable();preferences.muted=!on;savePreferences();soundLabel();if(paused)sound.suspend();};
let bootTimers=[];
function finishBoot(){
  bootTimers.forEach(clearTimeout);bootTimers=[];$('boot').hidden=true;$('opening').inert=false;document.querySelector('.topbar').inert=false;sound.music.volume=sound.musicVolume;$('enter-game').focus();
}
$('boot-start').onclick=()=>{
  if($('boot').classList.contains('boot-running'))return;
  $('boot').classList.add('boot-running');$('boot-start').disabled=true;$('boot-skip').hidden=false;$('boot-skip').focus();
  if(!preferences.muted){sound.music.volume=.08;sound.start().then(()=>{soundLabel();sound.bootChime();});}
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduced)$('boot').dataset.slide='all';
  else for(const [slide,at] of [['emblem',0],['wordmark',1000],['hatchet',2100],['records',3200]]){if(at===0)$('boot').dataset.slide=slide;else bootTimers.push(setTimeout(()=>{$('boot').dataset.slide=slide;},at));}
  bootTimers.push(setTimeout(finishBoot,reduced?1400:4400));
};
$('boot-skip').onclick=finishBoot;
document.querySelector('.topbar').inert=true;
$('enter-game').onclick=async()=>{
  $('opening').hidden=true;selection.hidden=false;$('cabinet').classList.remove('at-title');modalState();
  if(!preferences.muted)void sound.start().then(soundLabel);soundLabel();$('fight').focus();
};
$('pause-fullscreen').onclick=()=>goFullscreen();
$('pause-touch').onclick=()=>{input.padInUse=false;checkPadMode();};
$('stage-wrap').addEventListener('pointerdown',e=>{
  // Controller play: a tap on the ring goes full screen (a tap is the gesture browsers
  // require); once full screen, a tap opens the match menu.
  if(!padPlay()||[loadingScreen,helpScreen,creditsScreen,resultScreen,pauseScreen].some(el=>!el.hidden)||e.target.closest?.('button'))return;
  if(!fullscreenElement(document)&&($('cabinet').requestFullscreen||$('cabinet').webkitRequestFullscreen))goFullscreen();else togglePause();
});
$('fullscreen').onclick=async()=>{const result=await toggleFullscreen($('cabinet'),document);if(result==='fitted')status('Game fitted to your screen. This browser does not offer native fullscreen.');updateTouch();scheduleViewport();};
addEventListener('resize',scheduleViewport);globalThis.visualViewport?.addEventListener('resize',scheduleViewport);globalThis.visualViewport?.addEventListener('scroll',scheduleViewport);coarse.addEventListener('change',updateTouch);
for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,()=>{pauseMenuLabels();if(fullscreenElement(document)&&renderer)renderer.popups=renderer.popups.filter(p=>p.text!=='TAP THE RING FOR FULL SCREEN');$('fullscreen').setAttribute('aria-label',fullscreenElement(document)?'Exit fullscreen':'Enter fullscreen');input.clearTouch();updateTouch();scheduleViewport();});
sound.setMix(preferences.musicVolume,preferences.effectsVolume);
for(const [id,key] of [['music-volume','musicVolume'],['effects-volume','effectsVolume']]){$(id).value=Math.round((key==='musicVolume'?sound.musicVolume:sound.effectsVolume)*100);$(id).oninput=()=>{preferences[key]=Number($(id).value)/100;sound.setMix(preferences.musicVolume,preferences.effectsVolume);savePreferences();};}
$('music').value=preferences.music==='fight-club'?'fight-club':'theme';sound.setTrack($('music').value);
$('music').onchange=()=>{preferences.music=$('music').value;sound.setTrack(preferences.music);savePreferences();};
$('touch-setting').value=preferences.touch==='on'?'on':'auto';
$('touch-setting').onchange=()=>{preferences.touch=$('touch-setting').value;savePreferences();updateTouch();};
$('repeat-hit').checked=preferences.repeat!==false;input.repeatHit=$('repeat-hit').checked;
$('repeat-hit').onchange=()=>{input.repeatHit=$('repeat-hit').checked;preferences.repeat=input.repeatHit;savePreferences();};
haptics.enabled=preferences.haptics!==false;
$('haptics').checked=haptics.enabled;$('haptics').disabled=!haptics.supported;$('test-haptics').disabled=!haptics.supported;
$('haptics-status').textContent=haptics.supported?'Tap TEST VIBRATION. Device settings can suppress vibration.':'This browser does not support vibration. Visual hit feedback stays available.';
$('haptics').onchange=()=>{preferences.haptics=$('haptics').checked;haptics.enabled=preferences.haptics;haptics.activate();if(haptics.enabled)haptics.pulse(40,{test:true});else haptics.stop();savePreferences();};
$('test-haptics').onclick=()=>{haptics.activate();$('haptics-status').textContent=haptics.pulse(100,{test:true})?'Vibration requested. If you felt nothing, check device vibration settings.':haptics.enabled?'This browser or device declined vibration.':'Turn on touch vibration to test it.';};
document.addEventListener('pointerdown',e=>{haptics.activate();if(input.active&&e.pointerType==='touch'&&e.target.closest?.('#touch-controls'))haptics.pulse(12);},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){haptics.stop();flushProgress();}else if(!selection.hidden){updateMatchRecord();refreshSavedArcade();}});
$('coach-enabled').checked=preferences.hints!==false;
$('coach-enabled').onchange=()=>{preferences.hints=$('coach-enabled').checked;savePreferences();};
$('reset-coach').onclick=()=>{coach?.reset();preferences.hints=true;$('coach-enabled').checked=true;savePreferences();status('First-match tips reset.');};
$('quality').value=preferences.quality==='battery'?'battery':'auto';
$('quality').onchange=()=>{preferences.quality=$('quality').value;savePreferences();updateTouch();};
// Trap focus within the active modal and restore it when the modal closes.
addEventListener('keydown',e=>{
  const modal=[loadingScreen,helpScreen,creditsScreen,resultScreen,pauseScreen].find(el=>!el.hidden);if(!modal)return;
  if(e.code==='Escape'&&!creditsScreen.hidden){e.preventDefault();$('credits-back').click();return;}
  if(e.code==='Escape'&&!helpScreen.hidden){e.preventDefault();closeHelp();return;}
  if(e.key==='Tab'){const buttons=Array.from(modal.querySelectorAll('button:not([disabled]),select:not([disabled]),input:not([disabled]),summary,a[href]')).filter(el=>!el.hidden),first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
});
let last=performance.now(),accumulator=0;
function loop(now){
  try{
    if(runtimeFault||loading||document.hidden){last=now;accumulator=0;return;}
    // Resize and repaint in this same frame. A separate resize callback can
    // otherwise clear a just-drawn canvas until the following browser frame.
    checkPadMode();
    if(viewportPending){viewportPending=false;updateTouch();resizeRoster();}
    input.beginFrame?.();
    const delta=Math.min((now-last)/1000,.10);last=now;
    input.escaping=escapeState();
    if(match?.options.mode==='online'&&onlineStarted&&!onlineFailed){
      if(match.phase!=='done'){
        accumulator+=delta;
        while(accumulator>=STEP){
          const raw=input.read(),mine=!pauseScreen.hidden||!helpScreen.hidden?emptyInput():raw[0];
          if(net.role==='guest')net.capture(mine);
          else if(net.role==='host'){
            match.step([mine,net.readRemote()||emptyInput()],STEP);
            const events=match.drainEvents();matchEvents(events);net.sendSnapshot(match,events);
          }
          accumulator-=STEP;
        }
      }
      if(net.role==='guest'){
        net.sendInput();snapshotBuffer?.apply(match,now);matchEvents(snapshotBuffer?.drainEvents()||[]);
      }else if(net.role==='host')net.sendSnapshot(match,[],match.phase==='done');
      if(match.phase==='done'&&resultScreen.hidden)finishMatch();
    }else if(match?.options.mode==='squad'&&onlineStarted&&!onlineFailed){
      if(match.phase!=='done'){
        accumulator+=delta;
        while(accumulator>=STEP){
          const raw=input.read(),mine=!pauseScreen.hidden||!helpScreen.hidden?emptyInput():raw[0];
          if(!squad.host)squad.capture(mine);
          else{
            match.step([mine,squad.readRemote(1)||emptyInput(),squad.readRemote(2)||emptyInput(),squad.readRemote(3)||emptyInput()],STEP);
            localIndex=localFighter();const events=match.drainEvents();matchEvents(events);squad.sendSnapshot(match,events);
          }
          accumulator-=STEP;
        }
      }
      if(!squad.host){squad.sendInput();squadBuffer?.apply(match,now);localIndex=localFighter();matchEvents(squadBuffer?.drainEvents()||[]);}
      else squad.sendSnapshot(match,[],match.phase==='done');
      renderer.localIndex=localIndex;
      if(match.phase==='done'&&resultScreen.hidden)finishMatch();
    }else if(match&&!netMode(match.options.mode)&&!paused&&match.phase!=='done'){
      accumulator+=delta;
      while(accumulator>=STEP){const controls=input.read();if(paused){accumulator=0;break;}match.step(controls,STEP);accumulator-=STEP;if(match.routed){localIndex=localFighter();renderer.localIndex=localIndex;}
        const events=match.drainEvents();matchEvents(events);if(match.phase==='done')finishMatch();
      }
    }else{accumulator=0;if(match)input.read();}
    sound.updateMovement(match,paused||!selection.hidden);
    if(renderer){
      const menu=!selection.hidden||!$('opening').hidden;
      const drawDelta=framePacer.frame(now,{animated:Boolean(match&&!paused&&match.phase!=='done'&&!menu),hidden:document.hidden,fps:batteryDisplay()?30:60});
      if(drawDelta!==null){updateTouchContext();renderer.scheme=input.scheme;renderer.coachText=teamCoach()||coach?.text(match,input.scheme,preferences.hints!==false)||'';const drawStart=performance.now();renderer.draw(match,arena,drawDelta,menu);if(match&&!menu&&!paused&&drawDelta>0&&renderBudget.observe(performance.now()-drawStart)){updateTouch();$('quality-note').textContent='Automatic display reduced rendering work for smoother play. Match timing stays the same.';}}
    }
  }catch(error){recoverRuntime(error);}
  finally{requestAnimationFrame(loop);}
}
async function init(){
  try{
    globalThis.lunacyBoot?.stage('Loading the fighter roster…');
    roster=await loadGameJson('./assets/roster.json?v=0.26.1');if(!Array.isArray(roster)||roster.length!==40||roster.some(f=>!f.id||!f.animations?.idle?.length))throw new Error('The fighter roster is incomplete.');let campaignStorage=null;try{campaignStorage=globalThis.localStorage;}catch{}coach=new Coach(campaignStorage);championships=new Championship(roster,campaignStorage);arcadeRewards=new ArcadeRewards(roster,campaignStorage);arcadeRuns=new ArcadeRun(roster,campaignStorage);matchRecord=new MatchRecord(campaignStorage);secrets=new SecretFighters(roster,campaignStorage);secrets.adopt(championships);buildRoster();updateMatchRecord();
    ARENAS.forEach((a,i)=>{const option=document.createElement('option');option.value=i;option.textContent=a.name;$('arena').append(option);});
    globalThis.lunacyBoot?.stage('Preparing the arena…');
    const banners={},combatFx={};artworkState={banners,combatFx,pending:new Map()};
    renderer=new Renderer($('game'),roster,atlases,arenas,banners,combatFx,{onContextLost:()=>recoverRuntime(new Error('The graphics surface was reset.'),true),onContextRestored:graphicsRestored});updateTouch();$('fight').disabled=false;updateChampionship();updateArcadeRewards();refreshSavedArcade();$('enter-game').disabled=false;$('enter-game').textContent='ENTER THE LUNACY';$('boot-start').disabled=false;$('boot-start').textContent='PRESS START';$('boot-start').focus();globalThis.lunacyBoot?.ready();requestAnimationFrame(loop);
    // Menu setup is independent of decorative arena downloads.
    void loadArena(0).catch(()=>status('Arena preview unavailable. FIGHT will retry.'));
    // The logo is tiny compared with the optional effects. Load it for branding,
    // then fetch announcements/effects only when a match actually needs them.
    requestArtwork(['unlocked','reversal','secondWind','timeout'],[]);
  }catch(error){globalThis.lunacyBoot?.fail(error);$('boot-detail').textContent='Game files could not load. Check your connection, then retry. Your saved progress is kept.';$('boot-start').textContent='RELOAD GAME';$('boot-start').disabled=false;$('boot-start').onclick=()=>location.reload();$('enter-game').textContent='RELOAD GAME';$('enter-game').disabled=false;$('enter-game').onclick=()=>location.reload();$('fight').textContent='RELOAD GAME';$('fight').disabled=false;$('fight').onclick=()=>location.reload();$('footer-status').textContent='GAME FILES COULD NOT LOAD. USE THE INCLUDED LOCAL SERVER OR GITHUB PAGES.';console.error(error);}
}
init();

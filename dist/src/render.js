import {ArenaSurface} from './arena-surface.js?v=0.26.0';
import {drawMatchHud,formatTitle,teamNames,SIDE_COLORS} from './hud-panels.js?v=0.26.0';
import {FLOOR,LEFT,RIGHT,throwBreakWindow,escapeTarget,MOVEMENT_PACE,attackTiming,weaponRemaining,isLocalMode,POLE_RETRIEVE_TIME,defenderOf} from './engine.js?v=0.26.0';
import {ARENAS} from './arenas.js?v=0.26.0';
import {weaponGrip} from './weapon-grips.js?v=0.26.0';
import {attackPose} from './attack-animation.js?v=0.26.0';
import {arenaCamera} from './phone-layout.js?v=0.26.0';
import {drawArenaWordmarks} from './branding.js?v=0.26.0';
const fit=(n,min,max)=>Math.max(min,Math.min(max,n));
const ease=n=>{n=fit(n,0,1);return n*n*(3-2*n);};
// Ring distance covered by one walk/run frame, matching the engine's normal pace.
const WALK_STEP=24.5,RUN_STEP=28,CARRY_RUN_STEP=34,TOP_SPEED=245*MOVEMENT_PACE*1.48;
export {formatTitle};
export class Renderer {
  constructor(canvas,roster,atlases,arenas,banners={},combatFx={},options={}){
    this.bannerArt=banners;this.combatFx=combatFx;this.canvas=canvas;this.arenaSurface=new ArenaSurface({createSurface:options.createSurface,snapshot:options.snapshotSurface});this.onContextLost=options.onContextLost||(()=>{});this.onContextRestored=options.onContextRestored||(()=>{});
    // Present complete frames. Desynchronized drawing can expose the clear or
    // partly painted HUD while the browser scans out the canvas.
    this.ctx=canvas.getContext?.('2d',{alpha:false,desynchronized:false})||canvas.getContext?.('2d');
    if(!this.ctx)throw new Error('2D canvas unavailable');
    this.contextLost=false;this.shade=null;this.shadeHeight=0;
    canvas.addEventListener?.('contextlost',event=>{event.preventDefault?.();this.contextLost=true;this.onContextLost();});
    canvas.addEventListener?.('contextrestored',()=>{this.contextLost=false;this.shade=null;this.arenaSurface.invalidate();this.reset();this.onContextRestored();});
    this.roster=roster;this.atlases=atlases;this.arenas=arenas;this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;this.scheme='keyboard';this.reset();
  }
  resetSurface(){
    // An interrupted draw can leave nested canvas transforms on the save stack.
    // Reset only on recovery, never on ordinary frames or viewport notifications.
    this.canvas.width=this.canvas.width;this.ctx=this.canvas.getContext('2d');this.shade=null;this.arenaSurface.invalidate();this.reset();
  }
  reset(){this.motionState=[];this.camera=null;this.particles=[];this.popups=[];this.spriteFx=[];this.healthTrail=[100,100];this.healthWait=[0,0];this.lastHealth=[100,100];this.lastMeter=[0,0];this.shakeOffset=[0,0];this.clock=0;this.graphic=null;}
  receive(events,match=null){const P=i=>`P${(match?.fighters?.[i]?.player??i)+1}`;for(const e of events){
    this.combatEffect(e,match);
    if(e.type==='elimination'&&e.live)for(const out of e.eliminated||[])this.popups.push({screen:true,text:`${(match?.roster[out.id]?.name||'WRESTLER').toUpperCase()} ELIMINATED · ${e.method||''}`.replace(/ · $/,''),life:1.6,color:SIDE_COLORS[out.side]});
    if(e.type==='tag')this.popups.push({text:'TAG!',x:e.side?RIGHT-80:LEFT+80,y:330,life:1,color:SIDE_COLORS[e.side]});
    if(e.type==='pinBreak')this.popups.push({text:'PIN BROKEN UP!',x:640,y:300,life:1,color:'#8ee7ff'});
    if(e.type==='suddenDeath')this.popups.push({screen:true,text:'SUDDEN DEATH · NEXT FINISH WINS',life:1.8,color:'#ffe197'});
    if(['hit','slam','block'].includes(e.type)){
      const color=e.type==='block'?'#7bd6ff':e.type==='slam'?'#fa258c':'#c1ff32';const y=e.type==='slam'?FLOOR-10:FLOOR-135-(e.z||0);
      if(!this.reduced)for(let i=0;i<(this.lowPower?6:14);i++){const a=Math.random()*Math.PI*2,s=50+Math.random()*300;this.particles.push({x:e.x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.20+Math.random()*.24,max:.45,color,size:2+Math.random()*5});}
      const particleCap=this.lowPower?48:128;
      if(this.particles.length>particleCap)this.particles.splice(0,this.particles.length-particleCap);
      if(e.type==='hit'&&e.combo>1){
        this.popups=this.popups.filter(p=>p.kind!=='combo'||p.attacker!==e.attacker);
        this.popups.push({kind:'combo',attacker:e.attacker,text:e.ender?'3 HIT · KNOCKDOWN':`${e.combo} HIT`,x:e.x,y:y-90,life:.65,color:'#c1ff32'});
      }
      else if(e.type==='hit'&&e.counter)this.popups.push({text:'COUNTER',x:e.x,y:y-90,life:.65,color:'#ffe197'});
      else if(e.type==='hit'&&e.running)this.popups.push({text:'RUNNING HIT',x:e.x,y:y-90,life:.65,color:'#c1ff32'});
    }
    if(e.type==='hit'&&['counter','aerial'].includes(e.move))this.popups.push({text:e.move==='counter'?'GUARD COUNTER':'AIR STRIKE',x:e.x,y:FLOOR-235-(e.z||0),life:.7,color:'#8ee7ff'});
    if(e.type==='special'){this.graphic={key:'lunacy',life:.8};if(e.name)this.popups.push({text:e.name,x:640,y:245,life:1,color:'#b0ff20'});}
    if(e.type==='round')this.reset();
    if(e.type==='ropeRebound')this.popups.push({text:'REBOUND',x:e.x<640?300:980,y:445,life:.4,color:'#b0ff20'});
    if(e.type==='throwBreak')this.popups.push({text:'THROW BREAK',x:640,y:300,life:.9,color:'#8ee7ff'});
    if(e.type==='notReady')this.popups.push({text:'BUILD YOUR LUNACY METER',x:640,y:225,life:.7,color:'#e8dfea'});
    if(e.type==='kickout')this.graphic={key:'kickout',life:1};
    if(e.type==='holdBreak')this.popups.push({text:'HOLD ESCAPED',x:640,y:320,life:1,color:'#8ee7ff'});
    if(e.type==='ropeBreak')this.popups.push({text:'ROPE BREAK',x:640,y:320,life:1,color:'#8ee7ff'});
    if(e.type==='pinRelease')this.popups.push({text:'HOLD RELEASED',x:640,y:320,life:.7,color:'#e8dfea'});
    if(e.type==='weapon')this.popups.push({text:e.name==='none'?'BARE HANDS':e.name.toUpperCase(),x:640,y:300,life:.7,color:'#ffe197'});
    if(e.type==='weaponBreak')this.popups.push({text:`${(e.name||'guitar').toUpperCase()} BROKEN`,x:640,y:300,life:.8,color:'#ffe197'});
    if(e.type==='taunt')this.popups.push({text:`+${e.amount||12} LUNACY`,x:640,y:300,life:.8,color:'#b0ff20'});
    if(e.type==='poleClaim')this.popups.push({text:`P${e.index+1} CLAIMED THE CHAIR`,x:640,y:275,life:1.1,color:'#ffe197'});
    if(e.type==='poleHint')this.popups.push({text:'CLIMB THE MARKED CORNER · HOLD GRAB',x:640,y:275,life:.7,color:'#ffe197'});
    if(e.type==='slam'&&e.superplex)this.popups.push({text:'SUPERPLEX!',x:e.x,y:370,life:1,color:'#ffe197'});
    if(e.type==='guardBreak')this.popups.push({text:'GUARD BREAK',x:640,y:340,life:.85,color:'#fa2484'});
    if(e.type==='reversal')this.popups.push({screen:true,art:'reversal',label:`${P(e.index)} · +12 LUNACY`,text:`${P(e.index)} · REVERSAL! +12 LUNACY`,life:.9,color:'#8ee7ff'});
    if(e.type==='secondWind')this.popups.push({screen:true,art:'secondWind',label:`${P(e.index)} · +25 LUNACY`,text:`${P(e.index)} · SECOND WIND! +25 LUNACY`,life:1.25,color:'#ffe197'});
    // A disconnected peer or a very long arcade session must not turn event
    // bursts into an ever-growing presentation queue.
    if(this.popups.length>48)this.popups.splice(0,this.popups.length-48);
  }}
  text(text,x,y,size=24,color='#f5f0e6',align='left',italic=false){const c=this.ctx;c.font=`${italic?'italic ':''}900 ${size}px Arial, sans-serif`;c.textAlign=align;c.fillStyle=color;c.fillText(text,x,y);}
  hudShade(height){
    if(this.shade&&this.shadeHeight===height)return this.shade;
    const shade=this.ctx.createLinearGradient(0,0,0,210);shade.addColorStop(0,'#08060cf5');shade.addColorStop(.65,'#08060caa');shade.addColorStop(1,'#08060c00');
    this.shade=shade;this.shadeHeight=height;return shade;
  }
  draw(match,arena=0,dt=1/60,menu=false){
    if(this.contextLost||!this.ctx)return false;
    const c=this.ctx,height=this.logicalHeight||(this.portrait?960:720);
    c.save();c.scale((this.canvas.width||1280)/1280,(this.canvas.height||height)/height);
    // An opaque repaint replaces the old frame without a cleared intermediate.
    c.save();c.fillStyle='#130b18';c.fillRect(0,0,1280,height);
    const bg=this.arenas[arena]||this.arenas[0];
    // One arena, in the same camera space as the fighters, on every layout.
    // The camera sits a little closer than the full ring and pans with the
    // pair; it never shows past the arena edges or a second backdrop.
    if(match&&!menu){const camera=arenaCamera(match.fighters,{portrait:this.portrait,compact:this.compact,floor:FLOOR,height,previous:this.camera,dt});this.camera=camera;c.translate(camera.x,camera.y);c.scale(camera.zoom,camera.zoom);}
    this.clock+=dt;this.frameDt=dt;
    if(dt>0){const shake=!this.reduced&&!menu?Math.min(match?.shake||0,this.lowPower?4:8):0;this.shakeOffset=shake?[(Math.random()-.5)*shake,(Math.random()-.5)*shake*.55]:[0,0];}
    c.translate(...this.shakeOffset);
    if(bg)this.arenaSurface.draw(c,bg,arena,this.bannerArt.unlocked);
    if(match&&!menu){
      // Downed opponent is below the attacker during a pin; neither sheet contains an extra wrestler.
      if(match.fighters.some(f=>f.definition.animations.climb))this.corners();
      if(match.pole)this.pole(match);
      if(match.format==='tag')this.apron(match);
      for(const i of this.drawOrder(match))this.fighter(match.fighters[i],i,match);
      this.effects(dt);c.restore();c.save();
      // Shade is created in screen coordinates, independent of the phone camera.
      c.fillStyle=this.hudShade(height);c.fillRect(0,0,1280,210);
      this.hud(match,arena,dt);this.combatNotices(match);this.banners(match);this.announcements(dt);
    }
    c.restore();c.restore();
  }
  drawOrder(match){
    if(match.fighters.length===2)return match.pin?[defenderOf(match.pin),match.pin.attacker]:match.grapple?[match.grapple.attacker,defenderOf(match.grapple)]:match.fighters[0].move&&!match.fighters[1].move?[1,0]:[0,1];
    // Four in the ring: eliminated bodies at the back, held wrestlers above their holders.
    const rank=(f,i)=>f.out?0:match.pin&&defenderOf(match.pin)===i?1:match.grapple&&defenderOf(match.grapple)===i?3:match.pin?.attacker===i?3:f.move?2.5:2;
    return match.fighters.map((f,i)=>i).sort((a,b)=>rank(match.fighters[a],a)-rank(match.fighters[b],b)||a-b);
  }
  apron(match){
    // The partner waits outside the ropes in their own corner, ready for the tag.
    for(const side of [0,1]){
      const partner=match.partnerOf?.(side);if(!partner||!this.atlases[partner.id])continue;
      const def=match.roster[partner.id],legal=match.fighters[side];
      const f={id:partner.id,definition:def,x:side?RIGHT+58:LEFT-58,z:0,facing:side?-1:1,state:'idle',t:this.clock+side,hp:partner.hp,weapon:'none',invincible:0,walkDirection:0,player:legal?.player,side};
      this.fighter(f,side,match,{alpha:.9,scale:.92,apron:true});
      if(match.phase==='fight'&&legal&&legal.player===(this.localPlayer??0)&&!match.cpuPlayers?.has(legal.player)&&match.canTag?.(side))this.text('TAUNT TO TAG',f.x,FLOOR-262,16,SIDE_COLORS[side],'center',true);
    }
  }
  combatNotices(match){
    if(match.phase!=='fight'||match.pin||match.grapple)return;
    let notice;for(let i=this.popups.length-1;i>=0;i--)if(this.popups[i].screen){notice=this.popups[i];break;}if(!notice)return;
    // Screen coordinates keep the cue clear of every phone camera and HUD rail.
    const c=this.ctx,phone=this.portrait||this.compact,y=phone?250:185;
    const art=this.bannerArt[notice.art];
    if(art){
      // Draw the supplied artwork unchanged, framing its lettering in the HUD gap.
      // Screen blending suppresses the black backdrop without editing source pixels.
      const sy=art.height*.18,sh=art.height*.64,width=phone?520:460,height=width*sh/art.width,top=phone?224:151;
      c.save();c.globalAlpha=fit(notice.life*3,0,1);
      c.fillStyle='#100a19eb';c.fillRect(640-width/2-14,top-3,width+28,height+34);
      c.globalCompositeOperation='screen';
      c.drawImage(art,0,sy,art.width,sh,640-width/2,top,width,height);c.restore();
      c.save();c.globalAlpha=fit(notice.life*3,0,1);this.text(notice.label,640,top+height+22,phone?25:21,notice.color,'center',true);c.restore();return;
    }
    c.save();c.globalAlpha=fit(notice.life*3,0,1);c.fillStyle='#100a19ed';c.fillRect(200,y-34,880,49);
    this.text(notice.text,640,y,phone?36:25,notice.color,'center',true);c.restore();
  }
  // Presentation-only motion memory for one wrestler slot: how far they really moved
  // since the last drawn frame drives the step cycle, lean, turn pop and landing squash.
  // The simulation, saves and online snapshots never read any of it.
  motion(f,index,match){
    const dt=this.frameDt||0;let s=this.motionState[index];
    // A new wrestler in the slot (tag, next fall) or a reset position starts clean.
    if(!s||s.id!==f.id||Math.abs(f.x-s.x)>90)s=this.motionState[index]={id:f.id,x:f.x,z:f.z,facing:f.facing,state:f.state,stride:0,speed:0,lean:0,turn:1,land:1};
    if(dt<=0)return s;
    const dx=f.x-s.x,grounded=f.z===0,walking=(f.state==='walk'||f.state==='run')&&match.phase==='fight',loose=!this.reduced&&!f.out;
    s.speed+=(dx/dt-s.speed)*(1-Math.exp(-16*dt));
    if(walking){
      // Legs follow the ground actually covered, so feet do not skate while speed ramps
      // up, and only shuffle slowly when a rope or an opponent is in the way.
      const carrying=f.weapon&&f.weapon!=='none',step=f.state==='run'?(carrying?CARRY_RUN_STEP:RUN_STEP):WALK_STEP;
      const rate=(f.state==='run'&&!carrying?13:10)*f.definition.speed*MOVEMENT_PACE;
      s.stride+=Math.max(Math.abs(dx)/step,dt*rate*.3);
    }else s.stride=0;
    if(loose){
      if(f.facing!==s.facing&&grounded&&['idle','walk','run'].includes(f.state))s.turn=0;
      const landed=s.z>0&&grounded&&['jump','idle','walk','run','block'].includes(f.state);
      if(landed)s.land=0;
      if(landed||(s.state==='run'&&f.state!=='run'&&grounded&&Math.abs(s.speed)>260&&['idle','walk','block'].includes(f.state)))this.dust(f.x,Math.sign(s.speed)||f.facing);
    }
    s.turn=Math.min(1,s.turn+dt/.12);s.land=Math.min(1,s.land+dt/.16);
    // Lean into the direction of travel: on the mat while walking or running, and through a jump.
    const target=loose&&((walking&&grounded)||(f.state==='jump'&&!grounded))?fit(s.speed*f.facing/(TOP_SPEED*f.definition.speed),-1,1)*.05:0;
    s.lean+=(target-s.lean)*(1-Math.exp(-14*dt));
    s.x=f.x;s.z=f.z;s.facing=f.facing;s.state=f.state;
    return s;
  }
  dust(x,direction){
    for(let i=0;i<(this.lowPower?3:6);i++)this.particles.push({x:x-direction*(8+Math.random()*26),y:FLOOR-2-Math.random()*6,vx:-direction*(20+Math.random()*70),vy:-30-Math.random()*70,life:.16+Math.random()*.16,max:.34,color:'#d8cde2',size:2+Math.random()*3});
  }
  fighter(f,index,match,look={}){
    const c=this.ctx,def=f.definition,atlas=this.atlases[f.id],animations=def.animations;
    if(!atlas)return;
    // Eliminated four-way wrestlers stay down a moment, then roll out of the ring.
    const fade=f.out?1-fit(((f.outTime||0)-.7)/.8,0,1):look.alpha??1;if(fade<=0)return;
    let anim='idle',progress=null,rotation=0,offsetX=0,offsetY=0,scaleX=1,scaleY=1,centered=false,attackFrame=null,propGuitar=false;
    const s=look.apron?null:this.motion(f,index,match),lively=Boolean(s)&&!this.reduced&&!f.out;
    // Extra body motion on top of the sprite frame: lift, lean (toward facing), squash, hit shake.
    let lift=0,lean=lively?s.lean:0,bodyX=1,bodyY=1,shake=0;
    switch(f.state){
      case 'walk':anim='walk';break;
      case 'run':anim='run';break;
      case 'equip':anim='idle';break;
      case 'ropeTaunt':case 'taunt':anim='taunt';progress=fit(f.t,0,.999);break;
      case 'climb':anim=animations.ropePose&&f.t<.12?'ropePose':'climb';progress=fit((f.t-(animations.ropePose?.12:0))/(animations.ropePose?.68:.8),0,.999);break;
      case 'perch':anim='climb';progress=.999;break;
      case 'dive':anim='dive';progress=f.t<.18?0:.999;centered=true;break;
      case 'jump':anim='jump';progress=def.edition?(f.vz>300?.28:f.vz>-300?.55:.88):.5;break;
      case 'block':anim=animations.grapple?'grapple':'lift';progress=0;scaleX=.98;break;
      case 'light':case 'heavy':case 'special':{
        const pose=attackPose(def,f.move||f.state,f.t,f.attackStyle);attackFrame=pose.frame;offsetX=pose.offsetX;propGuitar=pose.propGuitar;
        // Heavy strikes and weapon swings pull back during the wind-up, drive forward on
        // contact and settle through recovery. Range and timing are the engine's, unchanged.
        const timing=lively&&f.state==='heavy'&&f.move?attackTiming(f.move,f.attackStyle):null;
        if(timing){
          const hit=timing.startup+timing.active;
          const drive=f.t<timing.startup?-.45*ease(f.t/timing.startup):f.t<hit?1:1-ease((f.t-hit)/timing.recovery);
          offsetX+=12*drive;lean+=.055*drive;
        }
        break;
      }
      case 'hurt':if(!this.reduced&&f.t<.10){scaleX=1.035;scaleY=.97;offsetX=-5;}if(lively)lean-=.11*Math.exp(-f.t*9);anim=f.exhausted&&animations.exhausted?'exhausted':'hurt';break;
      case 'down':{
        const fall=f.fallFace==='front'?'fallFront':'fallBack';
        if(animations[fall]&&f.t<(f.fallDuration||0)){anim=fall;progress=fit(f.t/f.fallDuration,0,.999);}
        else{anim=f.hp===0&&animations.ko?'ko':'down';progress=f.fallFace==='front'?0:.999;}break;
      }
      case 'pinned':anim='down';progress=.999;break;
      case 'rise':anim=f.fallFace==='back'&&animations.riseBack?'riseBack':'rise';progress=fit(f.t/.5,0,.999);break;
      case 'grapple':{const t=match.grapple?.time||0;anim=t<.22&&animations.grapple?'grapple':'lift';progress=fit(t/.84,0,.999);break;}
      case 'grabbed':anim='hurt';progress=0;break;
      case 'lifted':centered=true;if(animations.lifted){anim='lifted';progress=fit(((match.grapple?.time||.84)-.32)/.52,0,.999);}else{anim='idle';progress=0;rotation=-Math.PI/2*fit(((match.grapple?.time||.84)-.32)/.42,0,1);}break;
      case 'thrown':centered=true;if(animations.thrown){anim='thrown';progress=.55;}else{anim='idle';progress=0;rotation=-Math.PI/2+Math.sin(f.t*5)*.13;}break;
      case 'throw':anim='throw';progress=.6+fit(f.t/.5,0,.999)*.399;break;
      case 'pin':anim='pin';progress=match.pin?.kind==='submission'?.6:Math.min(.999,fit(f.t/.24,0,1));break;
      case 'defeat':anim=animations.defeat?'defeat':'rise';progress=animations.defeat?.999:.35;break;
      case 'victory':anim='victory';progress=def.edition?fit(f.t/1.5,0,.999):null;break;
    }
    if(['idle','walk','run','equip'].includes(f.state)&&f.weapon&&f.weapon!=='none'){
      const carry='carry'+f.weapon[0].toUpperCase()+f.weapon.slice(1);if(animations[carry]){anim=carry;progress=['idle','equip'].includes(f.state)?0:null;}
    }
    if(look.scale){scaleX*=look.scale;scaleY*=look.scale;}
    if(match.phase==='intro'&&animations.entry&&match.phaseTime<1.3){
      anim=match.phaseTime<.75?'entry':'walk';progress=match.phaseTime<.75?fit(match.phaseTime/.75,0,.999):null;
      offsetX=-150*(1-fit(match.phaseTime/1.3,0,1));
    }
    if(match.phase==='roundEnd'&&f.state==='down'&&animations.kneel&&f.hp>0&&match.phaseTime>1.5){anim='kneel';progress=fit((match.phaseTime-1.5)/.8,0,.999);}
    if(f.facing===-1&&animations[anim+'Reverse'])anim+='Reverse';
    const fs=animations[anim]?.length?animations[anim]:animations.idle;
    const striding=Boolean(s)&&progress===null&&match.phase==='fight'&&(f.state==='walk'||f.state==='run');
    let fi=striding?Math.floor(s.stride)%fs.length:progress===null?Math.floor(f.t*(anim.startsWith('run')?13*f.definition.speed*MOVEMENT_PACE:anim.startsWith('walk')||anim.startsWith('carry')?10*f.definition.speed*MOVEMENT_PACE:anim==='hurt'?7:4))%fs.length:Math.min(fs.length-1,Math.floor(progress*fs.length));
    if((anim==='walk'||anim==='run'||anim.startsWith('carry'))&&f.walkDirection*f.facing<0)fi=fs.length-1-fi;
    const entry=attackFrame||fs[fi];
    if(!entry)return;
    if(f.state==='idle'&&!this.reduced){const breath=Math.sin(f.t*3.4+index)*.008;scaleY=1+breath;scaleX=1-breath*.4;if(lively)lean+=Math.sin(f.t*1.9+index*2)*.007;}
    if(lively){
      // Two small bounces per step cycle; a run leaves the mat a little more than a walk.
      if(striding)lift-=(f.state==='run'?4:2)*Math.abs(Math.sin(s.stride/fs.length*Math.PI*2));
      if(s.turn<1)bodyX*=.6+.4*ease(s.turn);                       // quick pivot when turning round
      if(f.state==='jump'&&f.z>0){const v=Math.abs(fit(f.vz/615,-1,1));bodyY*=1+.05*v;bodyX*=1-.035*v;}
      if(s.land<1){const k=1-ease(s.land);bodyY*=1-.09*k;bodyX*=1+.06*k;}   // landing squash
      // A body hitting the mat bounces once before it settles.
      if(f.state==='down'){const u=(f.t-(f.fallDuration||0))/.2;if(u>0&&u<1)lift-=8*Math.sin(Math.PI*u)*(1-u*.5);}
      // Hit-stop: the wrestler taking the blow rattles while the frame holds.
      if(match.hitStop>0&&(f.state==='hurt'||f.state==='block'))shake=(Math.floor(this.clock*60)%2?1:-1)*(f.state==='hurt'?3:1.5);
    }
    const posed=lift!==0||lean!==0||bodyX!==1||bodyY!==1||shake!==0;
    // Shadows anchor feet to the canvas floor, independently of animation crop bounds.
    c.save();c.globalAlpha=.35*fade*(1-fit(f.z/400,0,.8));c.fillStyle='#050305';c.beginPath();c.ellipse(f.x,FLOOR+3,f.state==='down'||f.state==='pinned'?88:45,10,0,0,Math.PI*2);c.fill();c.restore();
    const carrying=['idle','walk','run','equip'].includes(f.state),carryArt=animations['carry'+f.weapon?.[0]?.toUpperCase()+f.weapon?.slice(1)];
    // The pose turns about the feet, in ring space, so a held weapon moves with the body.
    if(posed){c.save();c.translate(f.x+shake,FLOOR-f.z+lift);c.rotate(lean*f.facing);c.scale(bodyX,bodyY);c.translate(-f.x,f.z-FLOOR);}
    if((def.overlayWeapons?.includes(f.weapon)&&((carrying&&!carryArt?.length)||(['heavy','special'].includes(f.state)&&f.attackStyle===f.weapon)))||(def.overlayWeapons&&f.weapon==='chair'&&carrying&&!carryArt?.length))this.weaponProp(f,entry,offsetX);
    c.save();c.globalAlpha=fade;c.translate(f.x+offsetX*f.facing,FLOOR-f.z+offsetY);c.scale(f.facing*scaleX,scaleY);c.rotate(rotation);
    if(entry.flipX)c.scale(-1,1);
    if(entry.drawScale)c.scale(entry.drawScale,entry.drawScale);
    if(f.state==='special'&&!this.reduced&&!this.lowPower){c.shadowColor=def.color;c.shadowBlur=30;}
    if(f.invincible>0&&Math.floor(f.invincible*18)%2)c.globalAlpha=.65*fade;
    if(entry.groundAngle!==undefined){
      const angle=entry.groundAngle;c.translate(0,-(Math.abs(Math.cos(angle))*entry.h+Math.abs(Math.sin(angle))*entry.w)/2);c.rotate(angle);
      c.drawImage(atlas,entry.x,entry.y,entry.w,entry.h,-entry.w/2,-entry.h/2,entry.w,entry.h);
    }else c.drawImage(atlas,entry.x,entry.y,entry.w,entry.h,centered?-entry.w/2:-(entry.anchorX??entry.w/2),centered?-entry.h/2:-(entry.anchorY??entry.h),entry.w,entry.h);
    if(propGuitar){
      const prop=animations.propGuitar[0];
      c.save();c.translate(entry.w-entry.anchorX-(def.guitarGrip?.xFromRight??19),-entry.h*(def.guitarGrip?.height??(def.id==='vincenzo'?.80:.62)));c.rotate(-Math.PI/2);
      c.drawImage(atlas,prop.x,prop.y,prop.w,prop.h,-prop.w*.5,-20,prop.w,prop.h);c.restore();
    }
    c.restore();
    if(posed)c.restore();

    if(f.state==='block'){
      c.save();c.strokeStyle=f.guard<25?'#ff5072':'#85dfff';c.lineWidth=3;c.globalAlpha=.6;c.beginPath();c.ellipse(f.x+f.facing*45,FLOOR-118,24,90,0,-Math.PI/2,Math.PI/2,f.facing<0);c.stroke();c.restore();
    }
    if(match.phase==='intro'&&!look.apron){const side=f.side??index,player=f.player??index;this.text(match.routed&&match.cpuPlayers?.has(player)?'CPU':`P${player+1}`,f.x,FLOOR+28,18,side?'#fa6daf':'#b0ff20','center');}
  }
  weaponProp(f,entry,offsetX=0){
    const c=this.ctx,timing=f.move?attackTiming(f.move,f.attackStyle):null,grip=weaponGrip(f,entry,offsetX);
    const active=timing&&f.t>=timing.startup&&f.t<timing.startup+timing.active;
    // Art changes pose at the same phase boundary as the hand; the prop shares
    // that exact grip and is painted behind the fist instead of floating above it.
    const windup=timing&&f.t<timing.startup;
    let angle=active?1.42:windup?-.38:2.7;
    if(f.weapon==='bottle')angle=active?1.42+Math.PI:windup?Math.PI-.38:-.35;
    if(f.weapon==='trashcan')angle=active?-1.42:windup?-.25:-.18;
    c.save();c.translate(f.x+f.facing*grip.x,FLOOR-f.z-grip.y);c.scale(f.facing,1);c.rotate(angle);
    if(f.weapon==='bottle')c.translate(0,48);
    if(f.weapon==='trashcan')c.translate(0,55);
    if(f.weapon==='bat')c.translate(0,-8);
    if(f.weapon==='guitar')c.translate(0,-15);
    this.weaponShape(f.weapon);c.restore();
  }
  weaponShape(weapon){
    const c=this.ctx;c.lineWidth=3;c.strokeStyle='#24162b';
    if(weapon==='chair'){c.fillStyle='#8e919f';c.fillRect(-18,-45,36,30);c.strokeRect(-18,-45,36,30);c.fillRect(-20,-7,40,9);c.strokeRect(-20,-7,40,9);c.strokeStyle='#cbd2da';c.lineWidth=5;for(const sign of [-1,1]){c.beginPath();c.moveTo(sign*14,-15);c.lineTo(sign*19,31);c.stroke();}}
    if(weapon==='bottle'){c.fillStyle='#d1f599';c.fillRect(-6,-57,12,20);c.fillStyle='#4e9b48';c.fillRect(-13,-39,26,51);c.strokeRect(-13,-39,26,51);c.fillStyle='#fff0bd';c.fillRect(-11,-25,22,18);c.fillStyle='#d0b16b';c.fillRect(-7,-60,14,6);}
    if(weapon==='bat'){const grain=c.createLinearGradient(-10,0,10,0);grain.addColorStop(0,'#715039');grain.addColorStop(.4,'#edce96');grain.addColorStop(1,'#9a7447');c.fillStyle=grain;c.beginPath();c.moveTo(-4,15);c.lineTo(-10,-72);c.quadraticCurveTo(0,-88,10,-72);c.lineTo(4,15);c.closePath();c.fill();c.stroke();c.strokeStyle='#4e3830';c.lineWidth=2;for(let y=0;y<13;y+=4){c.beginPath();c.moveTo(-4,y);c.lineTo(4,y);c.stroke();}}
    if(weapon==='guitar'){c.fillStyle='#efcc8b';c.fillRect(-5,-34,10,69);c.strokeRect(-5,-34,10,69);c.fillStyle='#743225';c.beginPath();c.moveTo(-6,-25);c.bezierCurveTo(-38,-29,-25,-56,-16,-57);c.bezierCurveTo(-31,-88,31,-88,16,-57);c.bezierCurveTo(25,-56,38,-29,6,-25);c.closePath();c.fill();c.stroke();c.strokeStyle='#e8b76e';c.lineWidth=2;c.stroke();c.fillStyle='#231c19';c.beginPath();c.arc(0,-48,8,0,Math.PI*2);c.fill();c.strokeStyle='#ead5b188';c.lineWidth=1;for(const x of [-2,0,2]){c.beginPath();c.moveTo(x,-55);c.lineTo(x,34);c.stroke();}c.fillStyle='#986842';c.fillRect(-7,30,14,14);}
    if(weapon==='trashcan'){const metal=c.createLinearGradient(-27,0,27,0);metal.addColorStop(0,'#4c5861');metal.addColorStop(.4,'#d0d9db');metal.addColorStop(1,'#66737b');c.fillStyle=metal;c.fillRect(-27,-62,54,74);c.strokeRect(-27,-62,54,74);c.fillStyle='#dce0e3';c.fillRect(-31,-67,62,9);c.strokeStyle='#69757d';for(let x=-18;x<=18;x+=12){c.beginPath();c.moveTo(x,-53);c.lineTo(x,5);c.stroke();}}
  }
  pole(m){
    const p=m.pole,c=this.ctx;
    if(!p.claimed){
      c.save();c.lineWidth=9;c.strokeStyle='#d6b45b';c.beginPath();c.moveTo(p.x,FLOOR-130);c.lineTo(p.x,FLOOR-369);c.lineTo(p.x+(p.x<640?62:-62),FLOOR-369);c.stroke();
      c.translate(p.x+(p.x<640?62:-62),FLOOR-307);this.weaponShape('chair');c.restore();
      this.text('HOLD GRAB',p.x<640?p.x+190:p.x-190,FLOOR-270,18,'#ffe197','center');
      if(p.progress>0){c.fillStyle='#201626';c.fillRect(p.x+(p.x<640?140:-240),FLOOR-253,100,10);c.fillStyle='#b0ff20';c.fillRect(p.x+(p.x<640?140:-240),FLOOR-253,100*fit(p.progress/POLE_RETRIEVE_TIME,0,1),10);}
    }else if(p.looseX!==null){
      c.save();c.translate(p.looseX,FLOOR-12);c.rotate(Math.PI/2);c.scale(.85,.85);this.weaponShape('chair');c.restore();
      this.text('WEAPON · PICK UP',p.looseX,FLOOR+29,16,'#ffe197','center');
    }
  }
  poleStatus(m){const p=m.pole;return !p.claimed?`CHAIR ON ${p.x<640?'LEFT':'RIGHT'} POLE · CLIMB + HOLD GRAB`:p.broken?'CHAIR BROKEN · WIN THE FALL':p.holder!==null?`P${p.holder+1} HAS THE CHAIR · ${4-p.uses} HITS LEFT`:'CHAIR DROPPED · WEAPON TO PICK UP';}
  corners(){
    const c=this.ctx;c.save();
    for(const x of [LEFT+18,RIGHT-18]){
      c.strokeStyle='#342539';c.lineWidth=10;c.beginPath();c.moveTo(x,FLOOR+8);c.lineTo(x,FLOOR-147);c.stroke();
      for(const h of [47,94,140]){c.fillStyle='#17121c';c.fillRect(x-19,FLOOR-h,38,10);c.fillStyle='#b0ff2080';c.fillRect(x-16,FLOOR-h,32,2);}
    }c.restore();
  }
  // Who is behind a wrestler, as shown on the health rail.
  playerLabel(m,i){
    const f=m.fighters[i],player=f?.player??i;
    if(m.options.mode==='squad')return `${player===this.localPlayer?'YOU':m.cpuPlayers?.has(player)?'CPU':'ONLINE'} · P${player+1}`;
    if(m.routed)return player===0?'PLAYER 1':(f?.side??i)===0?'CPU PARTNER':'CPU';
    return m.options.mode==='online'?`${i===(this.localIndex||0)?'YOU':'ONLINE'} · P${i+1}`:i?(isLocalMode(m.options.mode)?'PLAYER 2':'CPU'):'PLAYER 1';
  }
  hud(m,arena,dt=1/60){drawMatchHud(this,m,arena,dt);}
  banners(m){
    const c=this.ctx;let title='',sub='',color='#f6efe5';
    if(m.phase==='fight'&&m.grapple&&m.grapple.time<=throwBreakWindow(m.grapple)){
      const defender=defenderOf(m.grapple),key=this.scheme==='touch'?'BREAK':this.scheme==='gamepad'?'B':isLocalMode(m.options.mode)&&defender===1?'H':'C';
      const y=this.portrait||this.compact?245:190;
      c.fillStyle='#100a19e8';c.fillRect(400,y-33,480,52);
      this.text(`P${(m.fighters[defender]?.player??defender)+1} · TAP ${key} TO BREAK`,640,y,this.portrait||this.compact?32:25,'#8ee7ff','center',true);
    }
    if(m.phase==='intro'&&(m.format==='tag'||m.brawl)){title=m.phaseTime<1.55?formatTitle(m):'FIGHT!';sub=m.phaseTime<1.55?`${teamNames(m,0)}  VS  ${teamNames(m,1)}`:'';color=m.phaseTime<1.55?'#fff3e7':'#b0ff20';}
    else if(m.phase==='intro'){title=m.phaseTime<1.55?m.options.mode==='practice'?'PRACTICE':m.teams?(m.suddenDeath?'SUDDEN DEATH':`FALL ${m.round}`):`ROUND ${m.round}`:'FIGHT!';sub=m.phaseTime<1.55?(m.options.mode==='practice'?'FULL METER · PASSIVE OPPONENT':m.teams?`${m.fighters[0].definition.name.toUpperCase()} VS ${m.fighters[1].definition.name.toUpperCase()} · ${m.remainingOn(0)} ON ${m.remainingOn(1)}`:m.pole?'CLIMB · CLAIM THE CHAIR · WIN TWO FALLS':'FIRST TO TWO FALLS'):'';color=m.phaseTime<1.55?'#fff3e7':'#b0ff20';}
    if(m.phase==='roundEnd'&&m.phaseTime<1.25&&m.method==='TIME LIMIT'&&this.bannerArt.timeout){this.graphicImage('timeout',640,315,750);return;}
    if(m.phase==='roundEnd'&&m.phaseTime<1.25&&['PINFALL','TAP OUT'].includes(m.method)&&this.bannerArt[m.method==='PINFALL'?'pinfall':'tapout']){this.graphicImage(m.method==='PINFALL'?'pinfall':'tapout',640,315,750);return;}
    if(m.phase==='roundEnd'&&(m.format==='tag'||m.brawl)){title=m.roundWinner===null?'DRAW':`${teamNames(m,m.roundWinner)} WIN`;sub=`${formatTitle(m)} · ${m.method}`;}
    else if(m.phase==='roundEnd'){title=m.roundWinner===null?'DRAW':`${m.fighters[m.roundWinner].definition.name.toUpperCase()} WINS`;sub=m.options.mode==='practice'?'PRACTICE · RESETTING':m.method;
      if(m.teams){title=m.suddenDeath?'BOTH TEAMS DOWN':m.roundWinner===null?'BOTH ELIMINATED':`${m.fighters[1-m.roundWinner].definition.name.toUpperCase()} ELIMINATED`;sub=m.suddenDeath?'SUDDEN DEATH FALL NEXT':`${m.method} · ${m.remainingOn(0)} ON ${m.remainingOn(1)}${m.waiting?' · NEXT WRESTLER ON THE WAY':''}`;}}
    if(title){c.save();c.fillStyle='#0a071ac4';c.fillRect(0,280,1280,119);c.shadowColor='#000';c.shadowBlur=this.lowPower?0:18;this.text(title,640,343,title.length>34?34:title.length>20?48:66,color,'center',true);this.text(sub,640,377,17,'#d4c6df','center');c.restore();}
  }
  graphicImage(key,x,y,width){const art=this.bannerArt[key];if(!art)return false;const h=width*art.height/art.width;this.ctx.drawImage(art,x-width/2,y-h/2,width,h);return true;}
  announcements(dt){if(!this.graphic)return;this.graphic.life-=dt;if(this.graphic.life<=0){this.graphic=null;return;}const c=this.ctx;c.save();c.globalAlpha=fit(this.graphic.life*5,0,1);if(!this.graphicImage(this.graphic.key,640,230,560))this.text(this.graphic.key==='kickout'?'KICK OUT!':'LUNACY!',640,250,52,'#b0ff20','center',true);c.restore();}
  combatEffect(e,match){
    if(this.reduced||!['hit','block','slam','land'].includes(e.type))return;
    const f=match?.fighters[e.index],ground=['slam','land'].includes(e.type);
    const key=ground?'ground':e.type==='block'?'guard':e.move==='light'?'chips':'impact';
    const asset=this.combatFx[key],x=Number.isFinite(e.x)?e.x:f?.x;if(!asset||!Number.isFinite(x))return;
    const facing=match?.fighters[e.attacker]?.facing||-(f?.facing||-1);
    this.spriteFx.push({key,x,y:ground?FLOOR+3:FLOOR-135-(e.z||0),facing,age:0,size:ground?(e.type==='slam'?330:180):e.type==='block'?150:180});
    if(this.spriteFx.length>(this.lowPower?8:24))this.spriteFx.shift();
  }
  effects(dt){
    const c=this.ctx;
    const active=[];
    for(const fx of this.spriteFx){
      const a=this.combatFx[fx.key];if(!a?.image||!Number.isFinite(a.fps)||!Number.isFinite(a.frames))continue;
      const frame=Math.floor(fx.age*a.fps);fx.age+=dt;if(frame>=a.frames)continue;active.push(fx);
      c.save();c.translate(fx.x,fx.y);c.scale(fx.facing,1);
      c.drawImage(a.image,(frame%a.columns)*a.cell,Math.floor(frame/a.columns)*a.cell,a.cell,a.cell,-fx.size/2,-fx.size*a.anchorY/a.cell,fx.size,fx.size);c.restore();
    }
    this.spriteFx=active.filter(fx=>fx.age<this.combatFx[fx.key].frames/this.combatFx[fx.key].fps);

    for(const p of this.particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=380*dt;c.globalAlpha=fit(p.life/p.max,0,1);c.fillStyle=p.color;c.fillRect(p.x,p.y,p.size,p.size);}c.globalAlpha=1;this.particles=this.particles.filter(p=>p.life>0);
    // Keep call-outs inside the panned view: the camera may be looking past x=640.
    const cam=this.camera,viewLeft=cam?-cam.x/cam.zoom:0,viewWidth=cam?1280/cam.zoom:1280;
    for(const p of this.popups){p.life-=dt;if(p.screen)continue;p.y-=dt*30;c.globalAlpha=fit(p.life*3,0,1);this.text(p.text,fit(p.x,viewLeft+170,viewLeft+viewWidth-170),p.y,30,p.color,'center',true);}c.globalAlpha=1;this.popups=this.popups.filter(p=>p.life>0);
  }
}

import {ARENAS} from './arenas.js?v=0.26.1';
import {weaponRemaining,escapeTarget,defenderOf} from './engine.js?v=0.26.1';
const clamp=n=>Math.max(0,Math.min(1,n));
export const SIDE_COLORS=['#b0ff20','#fa268b'];
// Names for team play: "JEFF LANE & SHAGGY 2 DOPE".
export const teamNames=(m,side)=>(m.teams?.[side]||[]).map(id=>m.roster[id]?.name.toUpperCase()).join(' & ');
export function formatTitle(m){
  return m.format==='tag'?'TAG TEAM':m.format==='tornado'?'TORNADO TAG':m.teams?`${m.teams[0].length} ON ${m.teams[1].length} ELIMINATION`:'';
}
function label(c,text,x,y,size,color='#f4edf8',align='left',width){
  c.font=`900 ${size}px Arial, sans-serif`;c.textAlign=align;c.fillStyle=color;
  if(width)c.fillText(text,x,y,width);else c.fillText(text,x,y);
}
function panel(c,x,y,w,h,color){
  c.fillStyle='#17101f';c.strokeStyle='#49344e';c.lineWidth=1;
  c.beginPath();c.moveTo(x+9,y);c.lineTo(x+w,y);c.lineTo(x+w,y+h-9);c.lineTo(x+w-9,y+h);c.lineTo(x,y+h);c.lineTo(x,y+9);c.closePath();c.fill();c.stroke();
  c.fillStyle=color;c.fillRect(x+12,y,w-24,2);
}
function bar(c,x,y,w,h,value,color,reverse=false,trail=value){
  c.fillStyle='#382337';c.fillRect(x,y,w,h);
  const fill=(n,col)=>{const width=w*clamp(n);c.fillStyle=col;c.fillRect(reverse?x+w-width:x,y,width,h);};
  fill(trail,'#cbb2ca');fill(value,color);
  c.fillStyle='#ffffff33';c.fillRect(reverse?x+w*(1-clamp(value)):x,y,w*clamp(value),2);
  if(h>=18){c.fillStyle='#100b1938';for(let i=1;i<10;i++)c.fillRect(x+w*i/10,y,1,h);}
}
// Which rail a wrestler belongs to: their team in a four-way, their own index otherwise.
const sideOf=(m,f,i)=>m.brawl?f.side:i;
function trails(r,m,dt){
  r.trailIds??=[];
  for(const [i,f] of m.fighters.entries()){
    // A new wrestler in this slot (tag, next fall) starts from their own health, not the last one's.
    if(r.trailIds[i]!==f.id||r.healthTrail[i]===undefined){r.trailIds[i]=f.id;r.healthTrail[i]=f.hp;r.lastHealth[i]=f.hp;r.healthWait[i]=0;r.lastMeter[i]=f.meter;}
    if(f.hp<r.lastHealth[i])r.healthWait[i]=.3;
    r.lastHealth[i]=f.hp;r.healthWait[i]=Math.max(0,r.healthWait[i]-dt);
    if(r.healthWait[i]===0)r.healthTrail[i]=Math.max(f.hp,r.healthTrail[i]-dt*55);
    if(f.hp>r.healthTrail[i])r.healthTrail[i]=f.hp;
    const side=sideOf(m,f,i);
    if(f.meter>=100&&r.lastMeter[i]<100&&!f.out&&!r.portrait&&!r.compact)r.popups.push({text:`P${(f.player??i)+1} FINISHER READY`,x:side?990:290,y:185,life:1.2,color:SIDE_COLORS[side]});
    r.lastMeter[i]=f.meter;
  }
}
function modeLabel(m){
  return m.options.mode==='championship'?m.options.championshipLabel:m.options.mode==='arcade'?`ARCADE ${(m.options.arcadeIndex||0)+1} / ${m.roster.length-1}`:m.pole?'POLE MATCH':m.options.mode==='practice'?'PRACTICE':m.format==='tag'?'TAG TEAM · ONE FALL':m.teams?`${formatTitle(m)} · ${m.remainingOn(0)} – ${m.remainingOn(1)} LEFT`:'BEST OF 3';
}
const roundLabel=(m,phone)=>m.options.mode==='practice'?'PRACTICE':m.format==='tag'?(phone?'TAG':'TAG TEAM'):m.brawl?'TORNADO':m.teams?`FALL ${m.round}`:`ROUND ${m.round}`;
// Four in the ring: each side's panel lists both partners with their own bars.
function teamRows(r,m,side,x,w,top,rowHeight,big){
  const c=r.ctx,color=SIDE_COLORS[side],right=side===1;
  const members=m.fighters.map((f,i)=>({f,i})).filter(({f})=>f.side===side).sort((a,b)=>a.f.player-b.f.player);
  members.forEach(({f,i},row)=>{
    const y=top+row*rowHeight;
    c.globalAlpha=f.out?.45:1;
    label(c,f.definition.name.toUpperCase(),right?x+w:x,y+(big?28:19),big?27:17,'#f7effa',right?'right':'left',w-(big?170:120));
    label(c,f.out?'ELIMINATED':r.playerLabel(m,i),right?x:x+w,y+(big?26:17),big?19:11,f.out?'#ff8b9f':color,right?'left':'right',big?160:110);
    bar(c,x,y+(big?36:25),w,big?18:13,f.hp/100,color,right,(r.healthTrail[i]??f.hp)/100);
    bar(c,x,y+(big?58:42),w,big?6:4,f.meter/100,f.meter>=100?'#fff0ac':'#d7c7e2',right);
    c.globalAlpha=1;
  });
}
export function drawMatchHud(r,m,arena,dt=1/60){
  trails(r,m,dt);const c=r.ctx,phone=r.portrait||r.compact;
  c.fillStyle='#0c0912';c.fillRect(0,0,1280,phone?(r.compact?164:204):142);
  for(let i=0;i<2;i++){
    const right=Boolean(i),x=i?742:28,w=510,color=SIDE_COLORS[i];
    if(m.brawl){
      const short=r.compact;
      if(phone){panel(c,x-9,8,w+18,short?151:188,color);teamRows(r,m,i,x,w,short?12:16,short?72:88,true);}
      else{panel(c,x-10,10,w+20,126,color);teamRows(r,m,i,x,w,15,58,false);}
      continue;
    }
    const f=m.fighters[i],partner=m.partnerOf?.(i);
    if(phone){
      const short=r.compact,healthY=short?66:76,guardY=short?103:118,meterY=short?120:141;
      panel(c,x-9,8,w+18,short?151:188,color);
      label(c,f.definition.name.toUpperCase(),right?x+w:x,short?46:53,short?36:40,'#f7effa',right?'right':'left',w-8);
      bar(c,x,healthY,w,short?29:32,f.hp/100,color,right,r.healthTrail[i]/100);
      bar(c,x,guardY,w,6,f.guard/100,'#9cdef1',right);
      bar(c,x,meterY,w,short?12:14,f.meter/100,f.meter>=100?'#fff0ac':color,right);
      label(c,f.meter>=100?'FINISH READY':`LUNACY ${Math.floor(f.meter)}%`,x,short?155:184,25,color,'left',w-170);
      label(c,partner?`TAG ${Math.ceil(partner.hp)}%`:m.teams?`${m.remainingOn(i)} LEFT`:`${m.wins[i]} / 2`,x+w,short?155:184,25,'#e7daee','right',155);
    }else{
      panel(c,x-10,10,w+20,126,color);
      label(c,f.definition.name.toUpperCase(),right?x+w:x,41,23,'#f7effa',right?'right':'left',w-130);
      label(c,r.playerLabel(m,i),right?x:x+w,38,11,color,right?'left':'right',118);
      bar(c,x,53,w,23,f.hp/100,color,right,r.healthTrail[i]/100);
      bar(c,x,83,w,4,f.guard/100,'#9cdef1',right);
      const mw=w-150;bar(c,right?x+150:x,98,mw,9,f.meter/100,f.meter>=100?'#fff0ac':color,right);
      label(c,f.meter>=100?'FINISHER READY':`LUNACY ${Math.floor(f.meter)}%`,right?x:x+w,107,12,f.meter>=100?'#fff0ac':'#cdb8d5',right?'left':'right',140);
      label(c,f.weapon==='none'?'BARE HANDS':`${f.weapon.toUpperCase()} · ${weaponRemaining(f)} HITS`,x+w/2,126,11,'#e4cee9','center',partner?130:w-150);
      if(partner)label(c,`PARTNER · ${m.roster[partner.id].name.toUpperCase()} · ${Math.ceil(partner.hp)}%`,right?x+w:x,126,11,color,right?'right':'left',180);
      else{
        // Best of three shows falls won; elimination shows teammates still alive.
        const dots=m.teams?m.teams[i].length:2,lit=m.teams?m.remainingOn(i):m.wins[i];
        for(let n=0;n<dots;n++){const at=right?x+w-n*17:x+n*17;c.fillStyle=lit>n?color:'#55405c';c.fillRect(at-(right?8:0),118,8,8);}
      }
      label(c,`${Math.ceil(f.hp)} HP`,right?x:x+w,126,11,'#ddcde4',right?'left':'right',62);
    }
  }
  const clockY=phone?(r.compact?79:94):74,clockSize=phone?(r.compact?60:76):54;
  panel(c,558,10,164,phone?(r.compact?146:184):126,'#9f6eac');
  label(c,m.options.mode==='practice'?'∞':String(Math.ceil(m.remaining)).padStart(2,'0'),640,clockY,clockSize,m.remaining<15?'#ff8b9f':'#fff3de','center',146);
  label(c,roundLabel(m,phone),640,clockY+(phone?39:29),phone?23:13,'#cdb6d7','center',148);
  if(!phone)label(c,m.teams?(m.format==='tag'?'ONE FALL':`${m.remainingOn(0)} – ${m.remainingOn(1)} LEFT`):modeLabel(m),640,122,9,'#b0ff20','center',146);
  const height=r.logicalHeight||(r.portrait?960:720),bottom=height-(phone?51:60);
  c.fillStyle='#0c0912';c.fillRect(0,bottom,1280,height-bottom);c.fillStyle='#49344e';c.fillRect(28,bottom,1224,1);
  const pinned=m.pin?defenderOf(m.pin):null;
  if(phone){
    const message=m.pole?r.poleStatus(m):m.options.mode==='championship'?m.options.championshipLabel:r.coachText||ARENAS[arena]?.name||'';
    label(c,message,640,bottom+35,m.pole?21:r.coachText?21:27,'#dfd0e7','center',1210);
  }else{
    label(c,ARENAS[arena]?.name||'',32,694,12,'#dfd0e7','left',210);
    const help=(m.pole?r.poleStatus(m):r.coachText)||(r.scheme==='gamepad'?'X HIT   Y HEAVY   B GRAB   RB FINISH':r.scheme==='touch'?'HIT   HEAVY   GRAB   FINISH':'← → MOVE    ↑ JUMP    ↓ BLOCK    Z HIT    X HEAVY    C GRAB    V FINISH');
    const who=`P${(m.fighters[pinned]?.player??pinned)+1}`;
    label(c,m.pin?(r.scheme==='touch'&&pinned===(r.localIndex||0)?'TAP KICK OUT REPEATEDLY':r.scheme==='gamepad'?`${who}: MASH ANY BUTTON TO ESCAPE`:`${who}: ALTERNATE HIT + HEAVY TO ESCAPE`):help,640,694,12,m.pin?'#b0ff20':'#bba9c5','center',730);
    label(c,modeLabel(m),1248,694,12,'#dfd0e7','right',250);
  }
  if(m.pin){
    const p=m.pin,defender=m.fighters[pinned],y=phone?230:180;
    panel(c,420,y,440,phone?96:78,'#b0ff20');
    label(c,p.kind==='submission'?'SUBMISSION':`PIN COUNT  ${p.count||'—'}`,640,y+(phone?46:33),phone?36:24,'#fff3de','center',412);
    bar(c,446,y+(phone?66:52),388,10,p.escape/escapeTarget(defender.hp),'#b0ff20');
  }
}

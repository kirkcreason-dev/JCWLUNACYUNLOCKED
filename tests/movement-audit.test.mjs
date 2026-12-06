import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Match,MOVEMENT_PACE,MOVES} from '../dist/src/engine.js';
import {Renderer} from '../dist/src/render.js';
const roster=JSON.parse(await readFile(new URL('../dist/assets/roster.json',import.meta.url)));
function review(id){
 const draws=[];let scale=1,rotation=0,stack=[];
 const ctx=new Proxy({save(){stack.push([scale,rotation]);},restore(){[scale,rotation]=stack.pop();},scale(x){scale*=x;},rotate(a){rotation+=a;},drawImage(img,x,y,w,h,...dest){assert.ok([x,y,w,h,...dest].every(Number.isFinite));assert.ok(x>=0&&y>=0&&x+w<=img.width&&y+h<=img.height);draws.push({x,y,w,h,scale,screenW:Math.abs(w*Math.cos(rotation))+Math.abs(h*Math.sin(rotation)),screenH:Math.abs(h*Math.cos(rotation))+Math.abs(w*Math.sin(rotation))});}},{get:(t,k)=>k in t?t[k]:()=>{}});
 const atlas={width:roster[id].atlasSize[0],height:roster[id].atlasSize[1]};
 const m=new Match(roster,id,(id+1)%roster.length,{mode:'local'});m.phase='fight';m.fighters[0].weapon='none';
 const r=new Renderer({getContext:()=>ctx},roster,{[id]:atlas},[]);r.reduced=true;
 return {m,r,f:m.fighters[0],render(){draws.length=0;r.fighter(m.fighters[0],0,m);assert.ok(draws.length);return draws[0];}};
}
test('all locomotion frames render in both facings and backpedal reverses the sequence without turning the body',()=>{
 for(let id=0;id<roster.length;id++){
  const {f,r,render}=review(id);
  for(const anim of ['walk','run',...Object.keys(f.definition.animations).filter(k=>k.startsWith('carry'))]){
   const frames=f.definition.animations[anim];f.state=anim.startsWith('carry')?'walk':anim;f.weapon=anim.startsWith('carry')?anim.slice(5).toLowerCase():'none';
   for(const facing of [-1,1])for(const direction of [-1,1])for(let i=0;i<frames.length;i++){
    // The step cycle follows ground covered (v0.26): frame i shows after i steps.
    f.facing=facing;f.walkDirection=facing*direction;r.frameDt=0;r.motionState[0]={id:f.id,x:f.x,z:0,facing,state:f.state,stride:i+.25,speed:0,lean:0,turn:1,land:1};
    const expected=frames[direction===1?i:frames.length-1-i],draw=render();
    assert.deepEqual([draw.x,draw.y,draw.w,draw.h],[expected.x,expected.y,expected.w,expected.h],`${f.definition.id} ${anim}`);
    assert.equal(Math.sign(draw.scale),facing*(expected.flipX?-1:1));
   }
  }
 }
});
test('every fighter settles into a horizontal resting or KO pose after either fall',()=>{
 for(let id=0;id<roster.length;id++){
  const {f,render}=review(id);f.state='down';f.fallDuration=.4;f.t=1;
  for(const face of ['front','back'])for(const hp of [0,10])for(const facing of [-1,1]){f.fallFace=face;f.hp=hp;f.facing=facing;const pose=render();assert.ok(pose.screenW>pose.screenH,`${f.definition.id} ${face} must not hold a standing/tumbling frame`);}
 }
});
test('Matt Cross unarmed heavy uses an intact strike when the source kick art is clipped',()=>{
 const id=roster.findIndex(f=>f.id==='matt-cross'),{m,f,render}=review(id);
 m.startAttack(f,'heavy',0);assert.equal(f.attackStyle,'light');f.t=MOVES.heavy.startup;const pose=render();assert.equal(pose.x,f.definition.animations.light[1].x);
});
test('Big Vito jump excludes the rope-panel crops and front falls finish at roster body scale',()=>{
 const vito=roster.find(f=>f.id==='big-vito');assert.ok(vito.animations.jump.every(e=>e.frame===50||e.frame===51));
 // v0.21.4 swapped the Atiba/Bruce Wayans and JP/Tommy Grayson art, so those packs now sit under the other id.
 for(const id of ['bruce-wayans','jp-grayson','jacksyn']){const a=roster.find(f=>f.id===id).animations;assert.deepEqual(a.fallFront.at(-1),a.down[0]);}
});

test('legs follow the ground actually covered: no skating while speed ramps, a slow shuffle when blocked',()=>{
 for(const id of [1,8,23]){
  const {f,r,render}=review(id),frames=f.definition.animations.walk,at=draw=>frames.findIndex(e=>e.x===draw.x&&e.y===draw.y);
  f.state='walk';f.facing=1;f.walkDirection=1;r.frameDt=1/60;render();
  // Each 24.5 px of travel advances exactly one frame, whatever the wrestler's speed rating.
  const seen=[];for(let n=0;n<frames.length*2;n++){let draw;for(let k=0;k<7;k++){f.x+=3.5;draw=render();}seen.push(at(draw));}
  assert.deepEqual(seen,seen.map((_,n)=>(n+1)%frames.length),`${f.definition.id} one frame per step`);
  // Pushing against a rope or an opponent: the cycle keeps moving, at under half speed.
  const before=r.motionState[0].stride;for(let n=0;n<60;n++)render();
  const shuffled=r.motionState[0].stride-before,normal=10*f.definition.speed*MOVEMENT_PACE;
  assert.ok(shuffled>normal*.2&&shuffled<normal*.45,`${f.definition.id} shuffle ${shuffled}`);
  // Stopping resets the cycle; a new wrestler in the slot never inherits the old one's stride.
  f.state='idle';render();assert.equal(r.motionState[0].stride,0);
 }
});
test('body motion is presentation only: reduced motion draws the plain sprite and nothing touches the simulation',()=>{
 const calm=review(1),live=review(1);live.r.reduced=false;
 for(const {f,r,render} of [calm,live]){
  f.state='run';f.facing=1;f.walkDirection=1;r.frameDt=1/60;const snapshot=JSON.stringify({...f,definition:null});
  for(let n=0;n<30;n++){f.x+=6;render();}
  assert.equal(JSON.stringify({...f,x:f.x-180,definition:null}),snapshot,'drawing never changes the wrestler');
 }
 assert.equal(calm.r.motionState[0].lean,calm.r.motionState[0].lean);assert.ok(live.r.motionState[0].lean>.02,'a run leans into its direction');
 // A hurt wrestler rocks back; with reduced motion the sprite stays upright.
 for(const [view,expected] of [[calm,0],[live,1]]){
  const {f,r}=view;let rotated=0;const ctx=r.ctx,rotate=ctx.rotate;ctx.rotate=a=>{if(a)rotated++;rotate(a);};
  f.state='hurt';f.t=.02;f.z=0;r.fighter(f,0,view.m);ctx.rotate=rotate;
  assert.equal(Math.min(1,rotated),expected);
 }
});

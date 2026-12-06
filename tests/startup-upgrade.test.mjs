import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {loadGameJson} from '../dist/src/resource-loader.js';
import {Input,InputState} from '../dist/src/input.js';
import {Sound} from '../dist/src/audio.js';
import {ArenaSurface} from '../dist/src/arena-surface.js';

test('stalled roster requests and bodies time out even when abort is ignored',async()=>{
  for(const fetcher of [()=>new Promise(()=>{}),async()=>({ok:true,json:()=>new Promise(()=>{})})]){
    let attempts=0;const signals=[];
    await assert.rejects(loadGameJson('roster',{timeout:5,fetcher:(url,options)=>{attempts++;signals.push(options.signal);return fetcher();}}),/timed out/);
    assert.equal(attempts,2);assert.ok(signals.every(signal=>signal.aborted));
  }
});
test('roster retries one failed response and preserves successful JSON without unbounded retries',async()=>{
  const calls=[],data=[{id:'bigfoot'}];
  const result=await loadGameJson('roster',{fetcher:async(_url,options)=>{calls.push(options);return calls.length===1?{ok:false}:{ok:true,json:async()=>data};}});
  assert.equal(result,data);assert.deepEqual(calls.map(c=>c.cache),['default','reload']);
  let failed=0;await assert.rejects(loadGameJson('roster',{fetcher:async()=>{failed++;throw new Error('Blocked');}}),/Blocked/);assert.equal(failed,2);
  await assert.rejects(loadGameJson('roster',{attempts:1,fetcher:async()=>({ok:true,json:()=>{throw Error('Invalid JSON');}})}),/Invalid JSON/);
});
test('denied gamepad access preserves keyboard input and polls once per frame',()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');let polls=0;
  try{
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads(){polls++;throw new DOMException('Denied by policy','SecurityError');}}});
    const input=new InputState();Object.setPrototypeOf(input,Input.prototype);input.pressKey('ArrowRight');
    input.beginFrame();for(let i=0;i<6;i++)assert.equal(input.read()[0].right,true);assert.equal(polls,1);
    input.beginFrame();assert.equal(polls,2);assert.equal(input.read()[0].right,true);
  }finally{if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;}
});
test('pending and denied audio never hold startup or throw into a match',async()=>{
  for(const play of [()=>new Promise(()=>{}),()=>Promise.reject(Error('Autoplay denied')),()=>{throw Error('Codec unavailable');}]){
    const sound=new Sound({play,pause(){},canPlayType:()=>''},{bank:{load:()=>Promise.resolve()}});
    sound.context={state:'suspended',resume:()=>new Promise(()=>{}),suspend(){throw Error('Device closed');}};
    assert.equal(await sound.start(),true);assert.doesNotThrow(()=>sound.suspend());assert.doesNotThrow(()=>sound.resume());
    assert.equal(await sound.setEnabled(false),false);
  }
});

const bootSource=await readFile(new URL('../dist/src/boot.js',import.meta.url),'utf8');
function boot(loader,href='http://localhost:8080/dist/'){
  const nodes=new Map(),timers=new Map();let tick=0,reloads=0;
  const get=id=>{if(!nodes.has(id)){const classes=new Set();nodes.set(id,{disabled:true,hidden:true,textContent:'',onclick:null,classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c)}});}return nodes.get(id);};
  const context=vm.createContext({document:{getElementById:get},location:{href,hostname:new URL(href).hostname,origin:new URL(href).origin,reload:()=>reloads++},console:{error(){}},setTimeout:f=>{timers.set(++tick,f);return tick;},clearTimeout:id=>timers.delete(id),loadModule:loader});
  assert.ok(bootSource.includes("import('./main.js?v="));
  vm.runInContext(bootSource.replace(/import\('\.\/main\.js\?v=[^']+'\)/,'loadModule()'),context);
  return {get,timers,context,get reloads(){return reloads;}};
}
test('a blocked game module shows a visible retry and direct-game link',async()=>{
  const b=boot(()=>Promise.reject(Error('Module blocked')));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(b.get('boot-start').disabled,false);assert.match(b.get('boot-start').textContent,/RETRY/);
  assert.equal(b.get('boot-direct').hidden,false);assert.equal(b.get('boot-direct').href,'http://localhost:8080/dist/');
  assert.match(b.get('boot-detail').textContent,/saved progress/);b.get('boot-start').onclick();assert.equal(b.reloads,1);
});
test('the direct-game link only appears where the Lunatics Only lock lets the game open on its own',async()=>{
  for(const [href,shown] of [['https://jcwlunacy.net/play/',true],['https://www.jcwlunacy.net/x',true],['http://127.0.0.1:8080/',true],['https://kirkcreason-dev.github.io/JCWLUNACYUNLOCKED/dist/',false],['https://example.test/game/',false]]){
    const b=boot(()=>Promise.reject(Error('Module blocked')),href);await new Promise(resolve=>setImmediate(resolve));
    assert.equal(b.get('boot-direct').hidden,!shown,href);assert.match(b.get('boot-start').textContent,/RETRY/);assert.match(b.get('boot-detail').textContent,/saved progress/);
  }
});
test('the game module only starts after the age gate, through the boot watchdog, and the members lock stays first',async()=>{
  const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  assert.ok(html.indexOf('LUNATICS ONLY')<html.indexOf('<link rel="stylesheet"'),'members lock runs before anything else');
  assert.match(html,/function boot\(\)\{var s=document\.createElement\('script'\);s\.src='\.\/src\/boot\.js\?v=[\d.]+';/);
  assert.doesNotMatch(html,/<script[^>]+src="\.\/src\/(boot|main)\.js/,'no script tag may load the game before the date-of-birth check');
  assert.match(html,/if\(flag\(OK\)\)\{boot\(\);return;\}/);
  for(const id of ['boot-detail','boot-direct','age-gate'])assert.match(html,new RegExp(`id="${id}"`));
});
test('a stalled module times out visibly and late successful startup restores Start instead of reload',()=>{
  const b=boot(()=>new Promise(()=>{})),start=()=>{};b.get('boot-start').onclick=start;
  const timeout=[...b.timers.values()][0];timeout();assert.match(b.get('boot-start').textContent,/RETRY/);
  b.context.lunacyBoot.ready();assert.equal(b.get('boot-start').onclick,start);assert.equal(b.get('boot-direct').hidden,true);
  assert.equal(b.timers.size,0);timeout();assert.equal(b.get('boot-direct').hidden,true);
});

function cacheHarness(snapshot){
  let paints=0,allocations=0;const surfaces=[],draws=[];
  const c={fillRect(){},drawImage(){paints++;},save(){},restore(){},scale(){}};
  const cache=new ArenaSurface({createSurface:()=>{allocations++;const surface={getContext:()=>c};surfaces.push(surface);return surface;},snapshot});
  const target={...c,drawImage:image=>draws.push(image)};return {cache,target,surfaces,draws,get paints(){return paints;},get allocations(){return allocations;}};
}
test('arena composition uses one immutable bitmap and rebuilds only for changed arena or branding',async()=>{
  const bitmaps=[];const h=cacheHarness(async()=>{const b={closed:false,close(){this.closed=true;}};bitmaps.push(b);return b;}),a={},b={},logo={};
  h.cache.draw(h.target,a,2,null);await h.cache.pending;const paints=h.paints;
  for(let i=0;i<120;i++)h.cache.draw(h.target,a,2,null);
  assert.equal(h.paints,paints);assert.equal(h.allocations,1);assert.equal(h.draws.at(-1),bitmaps[0]);assert.equal(h.surfaces[0].width,1);
  h.cache.draw(h.target,b,2,logo);await h.cache.pending;assert.equal(h.allocations,2);assert.equal(bitmaps[0].closed,true);
  h.cache.invalidate();assert.equal(bitmaps[1].closed,true);
});
test('late arena snapshots are closed after invalidation and failed snapshots fall back to original art',async()=>{
  let resolve;const h=cacheHarness(()=>new Promise(r=>resolve=r));h.cache.draw(h.target,{},2,null);h.cache.invalidate();
  const stale={closed:false,close(){this.closed=true;}};resolve(stale);await h.cache.pending;assert.equal(stale.closed,true);assert.equal(h.cache.bitmap,null);
  const f=cacheHarness(()=>Promise.reject(Error('Bitmap blocked'))),image={};f.cache.draw(f.target,image,2,null);await f.cache.pending;
  assert.equal(f.cache.disabled,true);for(let i=0;i<10;i++)assert.doesNotThrow(()=>f.cache.draw(f.target,image,2,null));
  assert.equal(f.allocations,1);assert.equal(f.draws.at(-1),image);
});

test('no shipped file uses a name that Brave Shields / uBlock block on github.io',async()=>{
  // uBlock "Badware risks" (on by default in Brave and uBlock Origin) blocks these paths on
  // every github.io site. One blocked module stops the whole game: fullscreen.js did (v0.19–v0.26.0).
  const {readdir}=await import('node:fs/promises');
  const blocked=[/\/fullscreen\.js$/,/\/before\.js$/,/\/js\/esc\.js$/,/\/js\/flscn\.js$/,/\/media\/beep\.mp3$/,/\/iossupport\//];
  const walk=async dir=>(await Promise.all((await readdir(dir,{withFileTypes:true})).map(e=>e.isDirectory()?walk(new URL(e.name+'/',dir)):[new URL(e.name,dir).pathname]))).flat();
  const files=await walk(new URL('../dist/',import.meta.url));
  assert.ok(files.length>200);
  for(const file of files)for(const rule of blocked)assert.doesNotMatch(file,rule,`${file} would be blocked by ad blockers`);
  const main=await readFile(new URL('../dist/src/main.js',import.meta.url),'utf8');
  assert.match(main,/from '\.\/screen-mode\.js\?v=/);assert.doesNotMatch(main,/fullscreen\.js/);
});

// Uses the shipped renderer with a native 2D canvas. No browser/device claim.
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {Match,emptyInput,STEP} from '../dist/src/engine.js';
import {Renderer} from '../dist/src/render.js';
const require=createRequire(import.meta.url);
const {createCanvas,loadImage,GlobalFonts}=await import(pathToFileURL(require.resolve('@napi-rs/canvas',{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||'.']})));
for(const style of ['Regular','Bold','Italic','BoldItalic'])GlobalFonts.registerFromPath(`/usr/share/fonts/truetype/liberation/LiberationSans-${style}.ttf`,'Arial');
const root=new URL('../',import.meta.url),out=new URL('review/',root);await mkdir(out,{recursive:true});
const roster=JSON.parse(await readFile(new URL('dist/assets/roster.json',root)));
const atlases={};for(const i of [0,1,8,11,14,15,23])atlases[i]=await loadImage(await readFile(new URL('dist/'+roster[i].atlas,root)));
const arenas=[await loadImage(await readFile(new URL('dist/assets/arena-0.jpg',root)))];
const banners={unlocked:await loadImage(await readFile(new URL('dist/assets/banners/unlocked.png',root)))};
const label=process.argv[2]||'after';
for(const [name,w,h,portrait,compact] of [['desktop',1280,720,false,false],['portrait',768,576,true,false],['landscape',960,540,false,true]]){
 const canvas=createCanvas(w,h),r=new Renderer(canvas,roster,atlases,arenas,banners,{}, {createSurface:(w,h)=>createCanvas(w,h),snapshotSurface:surface=>loadImage(surface.toBuffer('image/png'))});
 r.portrait=portrait;r.compact=compact;r.logicalHeight=1280*h/w;r.lowPower=portrait||compact;r.reduced=true;
 const m=new Match(roster,0,8,{mode:'cpu',difficulty:'normal'});m.phase='fight';m.remaining=47;m.wins=[1,0];
 Object.assign(m.fighters[0],{x:510,hp:76,meter:100,guard:61,weapon:'none'});Object.assign(m.fighters[1],{x:710,hp:54,meter:68,guard:77,weapon:'none'});
 r.reset();r.draw(m,0,0);await r.arenaSurface?.pending;r.draw(m,0,0);await writeFile(new URL(`${label}-${name}.png`,out),canvas.toBuffer('image/png'));
 if(name==='desktop'){
  for(let n=0;n<30;n++)r.draw(m,0,1/60);
  const times=[];for(let n=0;n<180;n++){const at=performance.now();r.draw(m,0,1/60);times.push(performance.now()-at);}
  times.sort((a,b)=>a-b);const metrics={label,backend:'native canvas; not browser/GPU timing',meanMs:times.reduce((a,b)=>a+b)/times.length,p95Ms:times[Math.floor(times.length*.95)],maxMs:times.at(-1)};
  await writeFile(new URL(`${label}-render-metrics.json`,out),JSON.stringify(metrics,null,2));console.log(JSON.stringify(metrics));
 }
}
console.log('Rendered desktop and two phone ring layouts.');

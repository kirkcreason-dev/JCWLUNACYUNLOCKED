import {ARENAS} from './arenas.js?v=0.26.1';
import {drawArenaWordmarks} from './branding.js?v=0.26.1';

export function paintArena(context,image,index,logo){
  const crop=ARENAS[index]?.crop;
  if(crop)context.drawImage(image,...crop,0,0,1280,720);
  else{context.drawImage(image,0,0,1280,720);drawArenaWordmarks(context,image,index,logo);}
}

// One reusable 1280x720 surface (3.52 MiB), not a cache of six full arenas.
// No pixel readback or fingerprint-sensitive canvas APIs are needed.
export class ArenaSurface{
  constructor({createSurface=()=>globalThis.document?.createElement?.('canvas'),snapshot=globalThis.createImageBitmap?.bind(globalThis)}={}){
    this.createSurface=createSurface;this.snapshot=snapshot;this.bitmap=null;this.key=null;this.pending=null;this.disabled=!snapshot;this.generation=0;
  }
  invalidate(){this.generation++;this.bitmap?.close?.();this.bitmap=null;this.key=null;}
  draw(context,image,index,logo){
    if(!image)return false;
    const same=key=>key&&key.image===image&&key.index===index&&key.logo===logo;
    if(same(this.key)&&this.bitmap){context.drawImage(this.bitmap,0,0,1280,720);return true;}
    if(this.key&&!same(this.key))this.invalidate();
    // Continue with the original image while a snapshot is being created. Never
    // draw a live canvas into another canvas every frame: that can force a copy.
    if(!this.disabled&&!this.pending){
      let surface;
      try{
        surface=this.createSurface(1280,720);if(!surface)throw Error('No cache canvas');surface.width=1280;surface.height=720;
        const c=surface.getContext('2d',{alpha:false});if(!c)throw Error('No cache context');
        c.fillStyle='#130b18';c.fillRect(0,0,1280,720);paintArena(c,image,index,logo);
        const key={image,index,logo},generation=this.generation;this.key=key;
        const task=Promise.resolve(this.snapshot(surface)).then(bitmap=>{
          if(generation===this.generation&&this.key===key)this.bitmap=bitmap;else bitmap.close?.();
        }).catch(()=>{this.disabled=true;this.invalidate();}).finally(()=>{
          surface.width=1;surface.height=1;if(this.pending===task)this.pending=null;
        });this.pending=task;
      }catch{if(surface){surface.width=1;surface.height=1;}this.disabled=true;this.invalidate();}
    }
    paintArena(context,image,index,logo);return true;
  }
}

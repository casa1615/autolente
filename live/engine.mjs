import {Tracker,clip,distance} from './track.mjs';
import {refs} from '../explore.js?v=7';
function plane(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 return c.getContext('2d',{willReadFrequently:true,alpha:false});
}
function crop(img,b,square){
 const w=img.width,h=img.height;
 const cw=Math.min(w,Math.max(b.w*w*1.11,b.h*h*1.16*1.3)),ch=Math.min(h,Math.max(b.h*h*1.16,b.w*w*1.11/1.3));
 const x=clip(b.x*w-cw/2,0,w-cw),y=clip(b.y*h-ch/2,0,h-ch);
 // Use the same centre crop and normalization as the photo classifier.
 const a=Math.min(cw,ch*1.3),d=Math.min(ch,cw/1.3);
 square.drawImage(img,x+(cw-a)/2,y+(ch-d)/2,a,d,0,0,224,224);
 return square.getImageData(0,0,224,224).data;
}
const worker=file=>new Worker(new URL(file,import.meta.url),{type:'module'});
export class Pipeline{
 constructor(render,notice){
  this.render=render;this.notice=notice;
  this.index=new Tracker();this.cache=[];this.list=[];
  this.delay=145;this.power=false;this.generation=0;this.disposed=false;
  this.frame=plane(2,2);this.probe=plane(416,416);this.tile=plane(224,224);
 }
 start(source,still,keep=false){
  this.generation++;this.still=still;this.src=source;this.timer&&clearTimeout(this.timer);
  this.locked=still&&keep&&this.list.length?new Set(this.list.map(t=>t.id)):null;
  if(!keep){
   this.index=new Tracker();this.list=[];this.cache=[];
  }
  this.flat=0;this.motion=null;
  if(!this.detector){
   this.detector=worker('./detect.mjs');
   this.detector.onmessage=e=>this.detections(e.data);
   this.detector.onerror=()=>this.failure();
  }
  this.request();
 }
 failure(){
  if(this.disposed)return;
  this.stop();this.notice('Não foi possível carregar o detector. Confira a conexão e tente novamente.',true);
 }
 stop(){
  this.disposed=true;this.generation++;clearTimeout(this.timer);
  this.detector?.terminate();this.classifier?.terminate();this.cache=[];this.list=[];
  this.frame.canvas.width=this.probe.canvas.width=this.tile.canvas.width=1;
 }
 schedule(ms){
  clearTimeout(this.timer);if(!this.still&&!this.disposed)this.timer=setTimeout(()=>this.request(),ms);
 }
 request(){
  if(this.disposed||this.processing)return;
  const src=this.src,w=src.videoWidth||src.width,h=src.videoHeight||src.height;
  if(!w||!h||src.readyState<2){this.schedule(90);return}
  if(!this.still&&this.orientation!=null&&this.orientation!==(w>h)){
   // New camera coordinates after a physical rotation. Keep the appearance cache,
   // but never apply a previous box or pending result to a different vehicle.
   this.index.tracks=[];this.list=[];this.motion=null;this.render([]);
  }
  this.orientation=w>h;
  const s=Math.min(1,(this.still?1760:this.power?832:1152)/Math.max(w,h));
  const fw=Math.round(w*s),fh=Math.round(h*s),c=this.frame.canvas;
  if(c.width!==fw||c.height!==fh){c.width=fw;c.height=fh}
  this.frame.drawImage(src,0,0,fw,fh);
  const span=this.power&&!this.still?352:416;
  const a=Math.round(fw*span/Math.max(fw,fh)),b=Math.round(fh*span/Math.max(fw,fh));
  const x=Math.floor((416-a)/2),y=Math.floor((416-b)/2);
  this.probe.fillStyle='#727272';this.probe.fillRect(0,0,416,416);
  this.probe.drawImage(c,x,y,a,b);
  const pixels=this.probe.getImageData(0,0,416,416).data;
  // A sparse luminance comparison avoids repeated inference on a parked scene.
  if(!this.still){
   const sample=new Uint8Array(32*24);
   let sum=0;
   for(let j=0;j<sample.length;j++){
    const idx=4*(Math.floor(y+(Math.floor(j/32)+.5)*b/24)*416+Math.floor(x+(j%32+.5)*a/32));
    sample[j]=pixels[idx+1];sum+=Math.abs(sample[j]-(this.motion?.[j]??255));
   }
   if(this.motion&&sum/sample.length<2.4&&performance.now()-this.lastRun<900&&this.index.tracks.every(t=>!t.miss&&t.hits>1&&t.confirmed)){
    this.flat++;this.schedule(this.power?420:220);return;
   }
   this.motion=sample;this.flat=0;
  }
  this.lastRun=performance.now();this.processing={stamp:this.lastRun,generation:this.generation};
  this.detector.postMessage({pixels,w:a,h:b,left:x,top:y},[pixels.buffer]);
 }
 detections({boxes,error}){
  if(this.disposed)return;
  const {stamp,generation}=this.processing;this.processing=null;
  if(error){this.failure();return}
  if(this.generation!==generation){this.request();return}
  const f=this.frame.canvas;
  const age=performance.now()-stamp;
  this.delay=clip(this.delay*.8+age*1.65*.2,110,650);
  if(this.examples){
   // The demo is a contact sheet. Take the main detection in each photo.
   const main=new Map();
   for(const b of boxes){
    const cell=Math.floor(b.y*2)*3+Math.floor(b.x*3);
    const old=main.get(cell);
    if(!old||old.p*old.w*old.h<b.p*b.w*b.h)main.set(cell,{...b,cell});
   }
   boxes=Array.from(main.values()).sort((a,b)=>a.cell-b.cell);
  }
  // Freezing should not promote a one-frame background proposal to a new car.
  const found=this.index.update(boxes,stamp,this.still).filter(t=>
    !this.locked||this.locked.has(t.id)||t.raw.p>=.68);
  if(this.locked)this.index.tracks=found;
  this.list=found.concat(this.index.tracks.filter(t=>t.confirmed&&t.miss===1&&t.hits>2&&stamp-t.last<290&&!this.still)).sort((a,b)=>a.id-b.id);
  for(const t of found){
   const b=t.raw;
   t.small=b.w*f.width<66||b.h*f.height<38;
   if(t.small||t.model||t.manual||t.busy||t.crop||this.failed||t.tries>=3)continue;
   if(!this.still&&(t.occluded||t.hits<2))continue;
   if(t.tries){
    if(!this.still&&(this.power||stamp-t.tested<2300||distance(t.testFp,b.fp)<.055))continue;
    if(this.still&&distance(t.testFp,b.fp)<.022)continue;
   }
   const same=this.cache.find(item=>distance(item.fp,b.fp)<.018);
   if(same){t.model=same.model;t.hints=same.hints;t.unknown=false;continue}
   t.crop=crop(f,b,this.tile);t.testFp=b.fp;t.tested=stamp;
  }
  this.render(this.list);
  this.recognize();
  this.schedule(Math.max(42,(this.power?Math.max(365,this.delay*1.65):this.delay)-age));
 }
 recognize(){
  if(this.disposed||this.busy||this.failed)return;
  const t=this.list.find(t=>t.crop&&!t.miss&&!t.manual);
  if(!t)return;
  if(!this.classifier){
   this.classifier=worker('./recognize.mjs?v=7');
   this.classifier.postMessage({bank:refs.map(({id,img})=>({id,img}))});
   this.classifier.onmessage=e=>this.received(e.data);
   this.classifier.onerror=()=>this.received({error:true});
  }
  const pixels=t.crop;t.crop=null;t.busy=true;t.tries++;this.busy=t;
  this.classifier.postMessage({pixels,id:t.id,fast:this.power&&!this.still,valid:this.index.tracks.map(u=>u.id)},[pixels.buffer]);
 }
 received({id,match,choices,unclear,error,hints}){
  if(this.disposed)return;
  const t=this.busy;this.busy=null;
  if(error){
   this.failed=true;
   for(const a of this.index.tracks){a.unknown=true;a.crop=null}
   this.notice('Reconhecimento indisponível. Toque para escolher o modelo.');this.render(this.list);return;
  }
  if(t&&id===t.id&&this.index.tracks.includes(t)&&!t.manual){
   t.busy=false;t.hints=hints;t.unknown=unclear;t.choices=choices;
   if(match){
    t.model=match;this.cache.unshift({fp:t.testFp,model:match,hints});this.cache.length=Math.min(24,this.cache.length);
   }
   this.render(this.list);
  }
  this.recognize();
 }
}

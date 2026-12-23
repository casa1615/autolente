import {propose} from './data.mjs';
const asset=name=>new URL('libs/'+name,import.meta.url).href;
function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export function sample(){
 const c=canvas(960,470),g=c.getContext('2d');
 g.fillStyle='#1e3246';g.fillRect(0,0,960,470);
 g.fillStyle='#fff';g.fillRect(60,52,840,330);
 g.fillStyle='#1654c4';g.fillRect(60,52,840,68);
 g.textAlign='center';g.font='bold 35px sans-serif';g.fillStyle='white';g.fillText('BRASIL',480,98);
 g.fillStyle='#111';g.font='bold 142px monospace';g.fillText('ABC1D23',480,286);
 g.fillStyle='#bfff42';g.font='bold 26px sans-serif';g.fillText('EXEMPLO FICTÍCIO',480,435);
 return c;
}
export async function decode(file){
 if(!file?.size||file.size>35*1024*1024||/svg|video|pdf/i.test(file.type))throw Error();
 const image=new Image(),url=URL.createObjectURL(file);
 try{
  image.src=url;await image.decode();
  const scale=Math.min(1,2304/Math.max(image.naturalWidth,image.naturalHeight));
  const c=canvas(image.naturalWidth*scale,image.naturalHeight*scale);c.getContext('2d').drawImage(image,0,0,c.width,c.height);
  return c;
 }finally{URL.revokeObjectURL(url)}
}
// The crop rectangle is fixed in the display canvas, regardless of CSS size.
export function viewport(c,slider,image){
 const g=c.getContext('2d'),scale=Math.max(960/image.width,470/image.height);
 let x=0,y=0,prev,zoom=1;
 function paint(){
  const w=image.width*scale*zoom,h=image.height*scale*zoom;
  const dx=Math.max(0,w/2-392),dy=Math.max(0,h/2-97);
  x=Math.max(-dx,Math.min(dx,x));y=Math.max(-dy,Math.min(dy,y));
  g.fillStyle='#0e1a29';g.fillRect(0,0,960,470);g.drawImage(image,(960-w)/2+x,(470-h)/2+y,w,h);
  g.fillStyle='#04112488';g.fillRect(0,0,960,470);g.fillStyle='#fff';g.fillRect(88,138,784,194);
  g.save();g.beginPath();g.rect(88,138,784,194);g.clip();g.drawImage(image,(960-w)/2+x,(470-h)/2+y,w,h);g.restore();
  g.lineWidth=7;g.lineCap='round';g.strokeStyle='#bcff38';
  for(const i of [-1,1])for(const j of [-1,1]){
   const a=480+397*i,b=235+102*j;
   g.beginPath();g.moveTo(a-i*54,b);g.lineTo(a,b);g.lineTo(a,b-j*35);g.stroke();
  }
 }
 slider.value='1';slider.oninput=()=>{
  const z=+slider.value;x*=z/zoom;y*=z/zoom;zoom=z;paint();
 };
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);prev=e};
 c.onpointermove=e=>{
  if(!prev||prev.pointerId!==e.pointerId)return;
  const k=960/c.getBoundingClientRect().width;
  x+=(e.clientX-prev.clientX)*k;y+=(e.clientY-prev.clientY)*k;prev=e;paint();
 };
 c.onpointerup=c.onlostpointercapture=()=>{prev=null};
 paint();
 return ()=>{c.width=960;slider.oninput=c.onpointermove=c.onpointerdown=c.onpointerup=c.onlostpointercapture=null};
}
let library;
async function load(){
 if(!library)library=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=asset('tesseract.min.js');
  s.onload=()=>resolve(globalThis.Tesseract);s.onerror=()=>{library=null;reject(Error())};document.head.append(s);
 });
 return library;
}
export async function read(c,signal){
 const crop=canvas(784,194),ctx=crop.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(c,88,138,784,194,0,0,784,194);
 const original=ctx.getImageData(0,0,784,194);
 const T=await load();if(signal.aborted)throw Error();
 const worker=await T.createWorker('eng',1,{workerPath:asset('worker.min.js'),corePath:asset('tesseract-core-lstm.wasm.js'),langPath:asset(''),workerBlobURL:false,cacheMethod:'none',gzip:false,logger:()=>{},errorHandler:()=>{}},{load_system_dawg:'0',load_freq_dawg:'0'});
 const stop=()=>worker.terminate();
 signal.addEventListener('abort',stop,{once:true});
 try{
  if(signal.aborted)throw Error();
  await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'});
  const seen=new Map();
  for(const threshold of [0,140,90]){
   if(signal.aborted)throw Error();
   if(threshold){
    const pixels=ctx.createImageData(784,194);
    for(let i=0;i<original.data.length;i+=4){
     const v=original.data[i]*.3+original.data[i+1]*.59+original.data[i+2]*.11;
     pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v<threshold?0:255;pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);
   }
   const {data}=await worker.recognize(crop);
   const p=propose(data.text);
   if(p){
    seen.set(p,(seen.get(p)||0)+1);
    if(seen.get(p)>=2)return p;
   }
  }
  return seen.size===1?[...seen.keys()][0]:'';
 }finally{signal.removeEventListener('abort',stop);stop();crop.width=1}
}
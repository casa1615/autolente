import * as ort from '../ai/ort.wasm.min.mjs';
import {clip,overlap,fingerprint} from './track.mjs';
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=new URL('../ai/',import.meta.url).href;
const side=416,count=side*side;
const input=new Float32Array(count*3);
let session;
self.onmessage=async ({data:{pixels,w,h,left,top}})=>{
 try{
  session??=await ort.InferenceSession.create(new URL('../ai/yolox.onnx',import.meta.url).href,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  for(let j=0,k=0;j<count;j++,k+=4){
   input[j]=pixels[k+2];input[count+j]=pixels[k+1];input[count*2+j]=pixels[k];
  }
  const t=new ort.Tensor('float32',input,[1,3,side,side]);
  const {output}=await session.run({images:t});
  const raw=output.data,candidates=[];
  let offset=0;
  for(const stride of [8,16,32]){
   const n=side/stride;
   for(let i=0;i<n*n;i++,offset+=85){
    const score=raw[offset+4]*Math.max(raw[offset+7],raw[offset+12]);
    if(score<.395||raw[offset+10]*raw[offset+4]>score)continue;
    const cx=(i%n+raw[offset])*stride,cy=(Math.floor(i/n)+raw[offset+1])*stride;
    const bw=Math.exp(raw[offset+2])*stride,bh=Math.exp(raw[offset+3])*stride;
    const x1=clip((cx-bw/2-left)/w,0,1),x2=clip((cx+bw/2-left)/w,0,1);
    const y1=clip((cy-bh/2-top)/h,0,1),y2=clip((cy+bh/2-top)/h,0,1);
    if((x2-x1)*w<19||(y2-y1)*h<14||bw/bh<.52||bw/bh>4.8)continue;
    candidates.push({x:(x1+x2)/2,y:(y1+y2)/2,w:x2-x1,h:y2-y1,p:score});
   }
  }
  t.dispose();output.dispose();
  const boxes=[];
  for(const b of candidates.sort((a,b)=>b.p-a.p)){
   if(boxes.some(q=>{
    const iou=overlap(q,b);
    if(iou>.43)return true;
    const inside=iou*(q.w*q.h+b.w*b.h)/((1+iou)*b.w*b.h);
    return inside>.85||inside>.45&&b.p<.7&&b.p<q.p*.8;
   }))continue;
   b.fp=fingerprint(pixels,side,side,{x:(b.x*w+left)/side,y:(b.y*h+top)/side,w:b.w*w/side,h:b.h*h/side});
   boxes.push(b);if(boxes.length===10)break;
  }
  self.postMessage({boxes});
 }catch(e){self.postMessage({error:String(e)})}
};

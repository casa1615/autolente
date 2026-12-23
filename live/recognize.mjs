import {compare} from '../ai/read.mjs';
let refs,prior=new Map();
self.onmessage=async ({data:{id,pixels,bank,valid}})=>{
 if(bank){refs=bank;return}
 try{
  for(const k of prior.keys())if(!valid.includes(k))prior.delete(k);
  const r=await compare(pixels,refs,prior.get(id),()=>{});
  if(r.scores)prior.set(id,r.scores);
  self.postMessage({id,match:r.match?.id,choices:r.choices?.map(c=>c.id),unclear:r.unclear});
 }catch(e){self.postMessage({id,error:String(e)})}
};

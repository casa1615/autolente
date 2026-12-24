import {compare} from '../ai/read.mjs?v=7';
let refs,prior=new Map();
self.onmessage=async ({data:{id,pixels,bank,valid,fast}})=>{
 if(bank){refs=bank;return}
 try{
  for(const k of prior.keys())if(!valid.includes(k))prior.delete(k);
  const r=await compare(pixels,refs,prior.get(id),()=>{},{fast});
  if(r.scores)prior.set(id,r.scores);
  const hints=Object.values(r.scores||{}).filter(x=>x.score>=.10).sort((a,b)=>b.score-a.score).map(x=>[x.r.id,x.r.img]);
  self.postMessage({id,hints,match:r.match?.id,choices:r.choices?.map(c=>c.id),unclear:r.unclear});
 }catch(e){self.postMessage({id,error:String(e)})}
};

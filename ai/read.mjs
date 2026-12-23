import * as ort from './ort.wasm.min.mjs';
ort.env.wasm.numThreads=1;
const folder=new URL('.',import.meta.url);
ort.env.wasm.wasmPaths=folder.href;
let engine;
async function binary(name,Type){
 const response=await fetch(new URL(name,folder));
 if(!response.ok)throw Error(name);
 return new Type(await response.arrayBuffer());
}
const model=name=>ort.InferenceSession.create(new URL(name,folder).href,{executionProviders:['wasm'],graphOptimizationLevel:'basic'});
async function load(){
 const [vision,body,visuals,shapes,mean,penalty]=await Promise.all([model('dino.onnx'),model('carro.onnx'),binary('cars.bin',Int8Array),binary('body.bin',Int8Array),binary('mean.bin',Float32Array),binary('penalties.bin',Float32Array)]);
 return {vision,body,visuals,shapes,mean,penalty};
}
function norm(v){
 let n=0;
 for(const x of v)n+=x*x;
 const f=1/Math.sqrt(n||1);
 for(let j=0;j<v.length;j++)v[j]*=f;
 return v;
}
function cosine(unit,bank,offset){
 let num=0,ss=0;
 for(let i=0;i<unit.length;i++){
  const x=bank[i+offset];num+=x*unit[i];ss+=x*x;
 }
 return num/Math.sqrt(ss||1);
}
// For a centered vehicle, compare overlapping areas on a grid of 16 × 16 patches.
// They cover the outline, glass, upper sides, lights, grille/doors and wheels.
// These are regional descriptors, not detections of individual parts.
const windows=[[1,2,15,14],[3,2,13,7],[1,4,8,8],[8,4,15,8],[1,7,6,11],[10,7,15,11],[5,7,11,12],[1,10,6,14],[10,10,15,14]];
function blocks(emb){
 const vecs=[norm(emb.slice(0,384))];
 for(const [l,t,r,b] of windows){
  const v=new Float32Array(384);
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){
   const off=(1+y*16+x)*384;
   for(let j=0;j<384;j++)v[j]+=emb[off+j];
  }
  vecs.push(norm(v));
 }
 return vecs;
}
async function extract(pixels,session){
 const size=224*224,data=new Float32Array(3*size);
 const avg=[.485,.456,.406],std=[.229,.224,.225];
 for(let i=0;i<size;i++){
  const gray=.299*pixels[i*4]+.587*pixels[i*4+1]+.114*pixels[i*4+2];
  for(let c=0;c<3;c++)data[i+c*size]=((pixels[i*4+c]*.12+gray*.88)/255-avg[c])/std[c];
 }
 const input=new ort.Tensor('float32',data,[1,3,224,224]);
 const {last_hidden_state:out}=await session.vision.run({pixel_values:input});
 const regions=blocks(out.data);
 out.dispose();
 const {parts}=await session.body.run({pixels:input});
 const body=new Float32Array(2048);
 for(let i=0;i<2048;i++)for(let j=0;j<49;j++)body[i]+=parts.data[49*i+j];
 norm(body);
 for(let i=0;i<2048;i++)body[i]-=session.mean[i];
 norm(body);
 parts.dispose();input.dispose();
 return {body,regions};
}
export async function compare(pixels,refs,prior,loaded){
 engine??=load();
 const session=await engine.catch(e=>{engine=null;throw e});
 const {visuals,shapes,penalty}=session;
 if(refs.length!==penalty.length||shapes.length!==refs.length*4096||visuals.length!==refs.length*7680)throw Error('Base incompleta');
 loaded();
 const {body,regions}=await extract(pixels,session);
 const scores={};
 let strongest=0;
 for(let i=0;i<refs.length;i++){
  const r=refs[i];
  for(const pos of [2*i,2*i+1]){
   const d=cosine(regions[0],visuals,pos*3840);
   strongest=Math.max(d,strongest);
   let local=0;
   for(let j=1;j<regions.length;j++)local+=cosine(regions[j],visuals,pos*3840+384*j);
   const auto=cosine(body,shapes,pos*2048);
   const score=.68*auto+.25*d+.07*local/9-penalty[i];
   if(!scores[r.id]||scores[r.id].score<score)scores[r.id]={score,r};
  }
 }
 if(strongest<.7)return {unclear:true};
 const ranked=Object.values(scores).map(({score,r})=>({r,score:prior?.[r.id]?score*.5+prior[r.id].score*.5:score})).sort((a,b)=>b.score-a.score);
 const [first,second]=ranked;
 const gap=first.score-second.score;
 // Abstain on weak matches. No score is presented as a confidence percentage.
 if(first.score<(prior ? .525 : .56)||(first.score<.65&&gap<(prior ? .008 : .015)))return {unclear:true,scores:first.score>.51?scores:null};
 if(first.score>=.60&&gap>=(prior ? .07 : .1))return {match:first.r,scores};
 return {choices:ranked.slice(0,3).filter((x,i)=>i<2||first.score-x.score<.085).map(x=>x.r),scores};
}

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
 const [vision,body,bank,mean,weights,classes]=await Promise.all([
  model('dino.onnx'),model('carro.onnx'),binary('refs.bin',Int8Array),
  binary('center.bin',Float32Array),binary('weights.bin',Float32Array),
  fetch(new URL('classes.json',folder)).then(r=>r.json())
 ]);
 return {vision,body,bank,mean,weights,classes};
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
// The two orientations are averaged before linear ridge classification.
// Raw nearest neighbours select a reference photo, never the final model.
function describe({regions,body},center){
 const result=new Float32Array(5888);
 for(let j=0;j<2048;j++)result[j]=body[j]*Math.sqrt(.4);
 regions.forEach((v,i)=>{
  const off=2048+i*384,scale=Math.sqrt(i===0?.3:.3/9);
  const part=result.subarray(off,off+384);
  for(let j=0;j<384;j++)part[j]=v[j]-center[off+j];
  norm(part);
  for(let j=0;j<384;j++)part[j]*=scale;
 });
 return result;
}
function mirror(pixels){
 const out=new Uint8ClampedArray(pixels.length);
 for(let y=0;y<224;y++)for(let x=0;x<224;x++){
  const i=(224*y+x)*4,j=(224*y+223-x)*4;
  out[j]=pixels[i];out[j+1]=pixels[i+1];out[j+2]=pixels[i+2];out[j+3]=255;
 }
 return out;
}
export async function compare(pixels,refs,prior,loaded,{fast=false}={}){
 engine??=load();
 const session=await engine.catch(e=>{engine=null;throw e});
 const {bank,mean,weights,classes:{images,labels}}=session;
 if(images.length!==refs.length||images.some((key,i)=>key!==refs[i].img)||weights.length!==labels.length*5888||mean.length!==5888||bank.length!==refs.length*4864)throw Error('Base incompleta');
 loaded();
 const views=[await extract(pixels,session)];
 if(!fast)views.push(await extract(mirror(pixels),session));
 const vec=new Float32Array(5888);
 for(const view of views){
  const sample=describe(view,mean);
  for(let j=0;j<vec.length;j++)vec[j]+=sample[j]/views.length;
 }
 const best={};let strongest=-1;
 for(let i=0;i<refs.length;i++){
  const r=refs[i];
  for(const {regions,body} of views)for(const pos of [2*i,2*i+1]){
   const d=cosine(regions[0],bank,pos*2432);
   strongest=Math.max(strongest,d);
   const similarity=.75*cosine(body,bank,pos*2432+384)+.25*d;
   if(!best[r.id]||best[r.id].similarity<similarity)best[r.id]={similarity,r};
  }
 }
 if(strongest<.70)return {unclear:true};
 const scores={};
 labels.forEach((id,k)=>{
  let score=0;
  for(let j=0;j<vec.length;j++)score+=vec[j]*weights[k*vec.length+j];
  if(prior?.[id])score=.5*(score+prior[id].score);
  scores[id]={r:best[id].r,score};
 });
 const ranked=Object.values(scores).sort((a,b)=>b.score-a.score);
 const [first,second]=ranked,gap=first.score-second.score;
 if(first.score<.20||(first.score<.225&&gap<.02))return {unclear:true,scores};
 if(first.score>=.325&&gap>=.145)return {match:first.r,scores};
 return {choices:ranked.slice(0,3).filter((v,i)=>i<2||v.score>=Math.max(.095,first.score*.46)).map(v=>v.r),scores};
}

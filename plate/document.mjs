import {clean,valid,year} from './data.mjs';
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toUpperCase();
export function extract(items,models){
 const fields=items.filter(a=>a.str?.trim()&&a.transform).map(a=>({s:norm(a.str),x:a.transform[4],y:a.transform[5],h:a.height||9}));
 function under(pattern,test){
  const matches=[];
  for(const label of fields.filter(a=>pattern.test(a.s))){
   const list=fields.filter(a=>a.y<label.y-1&&a.y>=label.y-Math.max(28,label.h*4)&&Math.abs(a.x-label.x)<Math.max(24,label.h*3)&&test(a.s));
   list.sort((a,b)=>b.y-a.y);
   if(list.length)matches.push(list[0].s);
  }
  return new Set(matches).size===1?matches[0]:'';
 }
 const plate=clean(under(/^PLACA$/,s=>valid(clean(s))));
 const modelYear=year(under(/^ANO\s*(?:DO\s*)?MODELO$/,s=>year(s)));
 const made=year(under(/^ANO\s*(?:DE\s*)?FABRICACAO$/,s=>year(s)));
 if(!plate||!modelYear)throw Error('document');
 const line=under(/^MARCA\s*\/\s*MODELO/,s=>s.length>3);
 const car=norm(line).replace(/[^A-Z0-9]/g,' ');
 const candidates=Object.entries(models).filter(([,m])=>{
  const [, ...parts]=norm(m.name).split(' ');
  const label=parts.join(' ');
  return car.split(' ').includes(label)||(' '+car+' ').includes(' '+label+' ');
 });
 candidates.sort((a,b)=>b[1].name.length-a[1].name.length);
 return {plate,year:modelYear,made,k:candidates[0]?.[0]||''};
}
export async function fromPdf(file,models){
 if(!file||file.size>12*1024*1024)throw Error('document');
 const pdf=await import('./libs/pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc=new URL('./libs/pdf.worker.min.mjs',import.meta.url).href;
 const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useWorkerFetch:false,verbosity:0});
 try{
  const doc=await task.promise,first=await doc.getPage(1);
  return extract((await first.getTextContent()).items,models);
 }finally{await task.destroy()}
}
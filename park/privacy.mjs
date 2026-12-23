// Export has no access to the original file, file name or metadata.
// Never draw the source on the export surface. Reduce to <= 12 x 12 cells,
// smooth twice, then enlarge only the smoothed colour field.
export async function sanitized(source,title,total,reference){
 if(!source?.width||source.width<2)throw Error('Sem imagem');
 const canvas=document.createElement('canvas'),small=document.createElement('canvas');
 const scale=12/Math.max(source.width,source.height);
 const w=small.width=Math.max(1,Math.round(source.width*scale));
 const h=small.height=Math.max(1,Math.round(source.height*scale));
 const g=small.getContext('2d',{alpha:false,willReadFrequently:true});
 g.imageSmoothingQuality='high';g.drawImage(source,0,0,w,h);
 const data=g.getImageData(0,0,w,h);
 for(let pass=0;pass<2;pass++){
  const from=data.data.slice();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){
   let sum=0,n=0;
   for(let i=Math.max(y-1,0);i<=Math.min(h-1,y+1);i++)for(let j=Math.max(x-1,0);j<=Math.min(w-1,x+1);j++){
    sum+=from[(i*w+j)*4+c];n++;
   }
   data.data[(y*w+x)*4+c]=sum/n;
  }
 }
 g.putImageData(data,0,0);
 canvas.width=1080;canvas.height=1080;
 const ctx=canvas.getContext('2d',{alpha:false});
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(small,0,0,1080,1080);
 ctx.fillStyle='rgba(5,18,34,.64)';ctx.fillRect(0,0,1080,1080);
 const label=(msg,y,size,color='white')=>{
  ctx.font='bold '+size+'px Manrope, sans-serif';ctx.fillStyle=color;ctx.fillText(msg,75,y,930);
 };
 label('AutoLente AI    /    Estacionamento',132,40);
 label(title,438,62,'#bcff38');label('Total das cotações disponíveis',577,36);
 label(total,665,64);label(reference,756,32);
 label('Imagem desfocada por privacidade',984,30,'#dedfe5');
 const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.9));
 if(!blob||blob.type!=='image/jpeg')throw Error('Sem cópia segura');
 return new File([blob],'autolente-resumo.jpg',{type:blob.type});
}
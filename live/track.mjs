// All coordinates are relative to the source image (centre, width and height).
export const clip=(n,a,b)=>Math.max(a,Math.min(b,n));
export function overlap(a,b){
 const w=Math.min(a.x+a.w/2,b.x+b.w/2)-Math.max(a.x-a.w/2,b.x-b.w/2);
 const h=Math.min(a.y+a.h/2,b.y+b.h/2)-Math.max(a.y-a.h/2,b.y-b.h/2);
 const area=Math.max(0,w)*Math.max(0,h);
 return area/(a.w*a.h+b.w*b.h-area||1);
}
export function fingerprint(data,w,h,b){
 const cells=[];
 for(let y=0;y<4;y++)for(let x=0;x<6;x++){
  const sums=[0,0,0];
  for(let j=0;j<3;j++)for(let i=0;i<3;i++){
   const px=clip(Math.floor(w*(b.x+((x+(i+.5)/3)/6-.5)*b.w*.84)),0,w-1);
   const py=clip(Math.floor(h*(b.y+((y+(j+.5)/3)/4-.5)*b.h*.82)),0,h-1);
   const p=(py*w+px)*4;
   for(let c=0;c<3;c++)sums[c]+=data[p+c];
  }
  cells.push(...sums.map(v=>v/2295));
 }
 return cells;
}
export function distance(a,b){
 if(!a||!b||a.length!==b.length)return 1;
 let sum=0;
 for(let j=0;j<a.length;j++)sum+=Math.abs(a[j]-b[j]);
 return sum/a.length;
}
// Rectangular minimum cost matching. Each track can also choose a missed frame.
function assignment(cost){
 const n=cost.length,m=cost[0].length;
 const u=new Float64Array(n+1),v=new Float64Array(m+1);
 const p=new Int32Array(m+1),way=new Int32Array(m+1);
 for(let i=1;i<=n;i++){
  p[0]=i;
  let j0=0;
  const min=new Float64Array(m+1).fill(Infinity),used=new Uint8Array(m+1);
  do{
   used[j0]=1;
   const i0=p[j0];
   let delta=Infinity,j1=0;
   for(let j=1;j<=m;j++)if(!used[j]){
    const c=cost[i0-1][j-1]-u[i0]-v[j];
    if(c<min[j]){min[j]=c;way[j]=j0}
    if(min[j]<delta){delta=min[j];j1=j}
   }
   for(let j=0;j<=m;j++)if(used[j]){u[p[j]]+=delta;v[j]-=delta}else min[j]-=delta;
   j0=j1;
  }while(p[j0]!==0);
  do{
   const j1=way[j0];p[j0]=p[j1];j0=j1;
  }while(j0);
 }
 const result=new Int32Array(n).fill(-1);
 for(let j=1;j<=m;j++)if(p[j])result[p[j]-1]=j-1;
 return result;
}
function cost(t,b,time){
 const dt=clip(time-t.last,0,520);
 const predicted={...t.box,x:t.box.x+t.vx*dt,y:t.box.y+t.vy*dt};
 const shape=Math.abs(Math.log(b.w/predicted.w))+Math.abs(Math.log(b.h/predicted.h));
 const move=Math.hypot((predicted.x-b.x)/Math.max(.065,b.w,predicted.w),(predicted.y-b.y)/Math.max(.065,b.h,predicted.h));
 const diff=distance(t.fp,b.fp);
 if(move>1.15+.18*t.miss||shape>1.36||diff>.36||diff>.235&&move>.45)return 5;
 return .34*(1-overlap(predicted,b))+.26*move+.13*shape+1.28*diff+.035*t.miss;
}
export class Tracker{
 constructor(){this.tracks=[];this.next=1}
 update(boxes,time,still=false){
  const used=new Set();
  const tracks=this.tracks;
  const plan=tracks.length?assignment(tracks.map(t=>boxes.map(b=>cost(t,b,time)).concat(tracks.map(()=>.825)))):[];
  for(let i=0;i<tracks.length;i++){
   const j=plan[i],t=tracks[i],b=boxes[j];
   if(!b){t.miss++;t.consecutive=0;continue}
   used.add(j);
   const dt=Math.max(25,time-t.last);
   const boost=t.hits<3?.78:.52;
   for(const a of ['x','y']){
    const speed=(b[a]-t.raw[a])/dt;
    t['v'+a]=clip(t['v'+a]*(1-boost)+speed*boost,-.003,.003);
   }
   const close=boxes.some(q=>q!==b&&overlap(q,b)>.28);
   if(!close&&distance(t.fp,b.fp)<.20)t.fp=t.fp.map((f,k)=>.82*f+.18*b.fp[k]);
   const f=still||t.miss?1:.78;
   for(const a of ['x','y','w','h'])t.box[a]=t.box[a]*(1-f)+b[a]*f;
   t.raw=b;t.hits++;t.consecutive++;t.miss=0;t.last=time;t.occluded=close;
  }
  this.tracks=tracks.filter(t=>!t.miss||!still&&t.miss<=5&&time-t.last<1350);
  for(let j=0;j<boxes.length;j++)if(!used.has(j)){
   const b=boxes[j];
   if(this.tracks.some(t=>!t.miss&&overlap(t.box,b)>.56))continue;
   // A weak, partly overlapping proposal must not start a new identity.
   if(b.p<.66&&boxes.some(q=>q.p>b.p+.12&&overlap(q,b)>.135))continue;
   this.tracks.push({id:this.next++,box:{...b},raw:b,fp:b.fp,vx:0,vy:0,hits:1,consecutive:1,last:time,miss:0,tries:0,occluded:false});
  }
  for(const t of this.tracks)if(!t.miss&&(still||t.raw.p>=.66||t.consecutive>=(t.raw.p<.53?5:4)))t.confirmed=true;
  return this.tracks.filter(t=>!t.miss&&t.confirmed);
 }
}

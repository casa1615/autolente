import {clip} from './track.mjs';
import {carName,esc} from '../explore.js?v=7';
import {cardSummary} from '../fichas.js?v=7';
const stage=document.querySelector('#labels'),wires=document.querySelector('#wires');
const buttons=new Map();
const area=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
function corners({x,y,w,h}){
 const r=x+w,b=y+h,d=Math.min(23,w*.24,h*.32);
 return '<path stroke-width="3.25" d="M'+(x+d)+' '+y+'H'+x+'v'+d+'M'+(r-d)+' '+y+'H'+r+'v'+d+'M'+(x+d)+' '+b+'H'+x+'v-'+d+'M'+(r-d)+' '+b+'H'+r+'v-'+d+'"/>';
}
function text(t){
 const model=t.model,summary=model?cardSummary(model,t.version):null;
 const title=model?carName(model):t.choices?.length?'Qual modelo?':t.unknown?'Não identificado':t.small?'Aproxime-se':'Analisando…';
 const lines=summary?[summary.motor,summary.km,summary.price]:t.choices?.length?[...t.choices.slice(0,2).map(carName),'Comparar opções']:t.unknown||t.small?['Escolher modelo']:['Buscando modelo'];
 return '<strong><i>'+t.id+'</i>'+esc(title)+'</strong>'+lines.map(x=>'<span>'+esc(x)+'</span>').join('');
}
function cardPosition(t,frame,all,placed,W,H,bounds){
 const {w,h}=frame,mid=frame.x+w/2,cy=frame.y+h/2;
 const width=bounds.width,height=bounds.height;
 const {l,r,top,bt}=bounds;
 const fit=(x,y)=>({x:clip(x,l,r-width),y:clip(y,top,bt-height),w:width,h:height});
 let best,low=Infinity;
 // Keep a card on its previous side whenever that space remains available.
 function consider(x,y){
  const c=fit(x,y);
  let p=Math.hypot(c.x+width/2-mid,c.y+height/2-cy);
  if(t.offset)p+=1.55*Math.hypot(c.x-mid-t.offset.x,c.y-cy-t.offset.y);
  for(const q of placed)p+=area(c,{x:q.x-4,y:q.y-4,w:q.w+8,h:q.h+8})*4;
  for(const q of all)p+=area(c,q)*.049;
  if(p<low){best=c;low=p}
 }
 if(t.offset)consider(mid+t.offset.x,cy+t.offset.y);
 for(const x of [mid-width/2,frame.x,frame.x+w-width]){
  consider(x,frame.y-9-height);consider(x,frame.y+h+9);
 }
 consider(frame.x-10-width,cy-height/2);consider(frame.x+w+10,cy-height/2);
 if(low>200||!t.offset)for(let y=top;y<=bt-height+15;y+=15)for(let x=l;x<=r-width+22;x+=22)consider(x,y);
 t.offset={x:best.x-mid,y:best.y-cy};
 return best;
}
export function clearLabels(){stage.replaceChildren();wires.replaceChildren();buttons.clear()}
export function draw(list,rect,open){
 const W=stage.clientWidth,H=stage.clientHeight;
 const edge=document.querySelector('#top').getBoundingClientRect(),bar=document.querySelector('#controls').getBoundingClientRect();
 const wide=matchMedia('(max-height:570px)').matches;
 const top=edge.bottom+5,bt=wide?H-50:bar.top-70,l=Math.max(6,edge.left-10),r=wide?bar.left-6:W-l;
 const frames=list.map(t=>{
  if(rect.slots){
   const b=t.raw,i=b.cell,s=rect.slots[i];
   return {x:s.x+((b.x*3-i%3-b.w*1.5)*540-16)*s.w/508,y:s.y+((b.y*2-Math.floor(i/3)-b.h)*475-18)*s.h/294,w:b.w*1620*s.w/508,h:b.h*950*s.h/294,t,s};
  }
  const b=t.box,x=rect.x+(b.x-b.w/2)*rect.w,y=rect.y+(b.y-b.h/2)*rect.h;
  return {x,y,w:b.w*rect.w,h:b.h*rect.h,t};
 }).filter(f=>f.x+f.w>3&&f.x<W-3&&f.y+f.h>3&&f.y<H-3);
 const current=new Set(frames.map(f=>f.t.id));
 for(const [id,el] of buttons)if(!current.has(id)){el.remove();buttons.delete(id)}
 const dense=frames.length>2||W<365;
 const width=rect.slots?Math.min(193,rect.slots[0].dx-10):Math.min(dense?173:211,frames.length>1?Math.floor((r-l-6)/2):r-l);
 let svg='';
 for(const b of frames){
  const t=b.t;
  let el=buttons.get(t.id);
  if(!el){
   el=document.createElement('button');el.className='carLabel';el.dataset.track=t.id;
   el.onclick=()=>open(t);el.style.width=width+'px';
   buttons.set(t.id,el);stage.append(el);
  }
  const html=text(t);
  if(el.lastText!==html){el.innerHTML=html;el.lastText=html;el.setAttribute('aria-label','Carro '+t.id+' · '+el.innerText.replaceAll('\n',' '))}
  el.classList.toggle('dense',dense);el.style.width=width+'px';
 }
 const placed=[];
 // IDs stay in track creation order. Never assign recognition by screen order.
 for(const b of frames){
  const t=b.t,el=buttons.get(t.id),height=Math.max(el.offsetHeight,dense?(H<365||!wide&&H<740?54:73):84);
  const c=b.s?{x:b.s.x+(b.s.w-width)/2,y:b.s.y+b.s.h+3,w:width,h:height}:cardPosition(t,b,frames,placed,W,H,{width,height,l,r,top,bt});
  placed.push(c);
  el.style.transform='translate3d('+Math.round(c.x)+'px,'+Math.round(c.y)+'px,0)';
  const cx=clip(b.x+b.w/2,c.x+9,c.x+c.w-9),cy=clip(b.y+b.h/2,c.y+5,c.y+c.h-5);
  const endX=clip(cx,b.x,b.x+b.w),endY=clip(cy,b.y,b.y+b.h);
  svg+=corners(b)+'<path d="M'+cx+' '+cy+'L'+endX+' '+endY+'" stroke-width="1.5"/><circle cx="'+endX+'" cy="'+endY+'" r="3" fill="var(--lime)" stroke="none"/>';
  if(frames.length>1)svg+='<g transform="translate('+clip(b.x+11,10,W-10)+' '+clip(b.y+11,10,H-10)+')" stroke="none"><circle r="9" fill="var(--lime)"/><text text-anchor="middle" y="3.7" fill="#17210b" font-size="10" font-weight="800">'+t.id+'</text></g>';
 }
 wires.innerHTML=svg;
 return frames.length;
}

import {mount as mountPlate} from '../plate/page.mjs?v=7';
import {parking} from '../park/lot.mjs?v=7';
import {Pipeline} from './engine.mjs?v=7';
import {draw,clearLabels} from './overlay.mjs?v=7';
import {ficha,priceMonth} from '../fichas.js?v=7';
import {brandGuide,carName,filterCars,photo,thumb,esc,info,catalog} from '../explore.js?v=7';
const $=q=>document.querySelector(q);
const view=$('#cameraView'),video=$('#feed'),still=$('#still'),panel=$('#panel'),content=$('#content');
const file=$('#photoFile'),lens=$('#changeLens'),freeze=$('#freeze'),quality=$('#quality'),intro=$('#intro');
const md=navigator.mediaDevices,full=$('#full'),shown=$('#hint');
const modes={start:'AutoLente AI',waiting:'Preparando',live:'Ao vivo',frozen:'Congelada',photo:'Galeria',demo:'Exemplo'};
let stream,activeDevice,session=0,state='start',pipe,list=[],rect=null,noticeTimer,watching,lastSize='',previousFileUrl;
let low=navigator.connection?.saveData===true;
let disposePlate=null,photoKey=null;
let powerPref=false,lot,lotCount=0;
function parkLabel(){
 const label=state==='live'?'Contar agora':state==='waiting'?'Aguarde':lotCount?'Contagem':'Estacionamento';
 $('#lotLabel').textContent=label+(lotCount?' · '+lotCount:'');
 $('#lotOpen').disabled=state==='waiting';
}
function setState(s){
 state=s;parkLabel();view.dataset.mode=s;$('#mode').textContent=modes[s];intro.hidden=s!=='start';
 const live=s==='live',waiting=s==='waiting';
 video.hidden=!live;still.hidden=live||waiting||s==='start';
 freeze.querySelector('use').setAttribute('href',live?'#pause':'#play');
 freeze.querySelector('b').textContent=live?'Congelar':'Ativar câmera';
 lens.disabled=!live;freeze.disabled=waiting;quality.hidden=!live;
}
function announce(message,fatal=false){
 if(fatal){startPage('Não foi possível analisar',message);return}
 clearTimeout(noticeTimer);shown.textContent=message;
 noticeTimer=setTimeout(()=>{noticeTimer=null;status()},3200);
}
function status(){
 if(noticeTimer||state==='start'||state==='waiting')return;
 const n=list.length;
 const msg=n?(n===1?'1 veículo':n+' veículos')+' · '+(list.some(t=>t.busy||t.crop||!t.tries&&!t.small&&!t.manual&&!t.model)?'Identificando…':'Toque para conferir'):
 state==='live'?'Enquadre os carros com boa luz':'Nenhum carro detectado. Tente outra imagem.';
 if(shown.textContent!==msg)shown.textContent=msg;
}
function layout(){
 const obj=state==='live'?video:still;
 const width=state==='live'?video.videoWidth:still.width,height=state==='live'?video.videoHeight:still.height;
 if(!width||!height||state==='start'||state==='waiting')return;
 const W=view.clientWidth,H=view.clientHeight;
 let w=W,h=H,x=0,y=0;
 const wide=matchMedia('(max-height:570px)').matches;
 if(state==='demo'){
  const control=$('#controls').getBoundingClientRect();
  y=$('#top').getBoundingClientRect().bottom+10;
  h=(wide?H-55:control.top-77)-y;
  w=wide?control.left-6:W;
  const cols=w/h>1.18?3:2;
  const dx=Math.min(270,w/cols),dy=Math.min(245,h*cols/6);
  const iw=Math.max(32,Math.min(dx-12,(dy-(H<365||!wide&&H<740?60:80))*508/294));
  const ih=iw*294/508;
  x=(w-dx*cols)/2;
  y+=(h-dy*6/cols)/2;
  const slots=Array.from($('#examples').children,(img,i)=>{
   const box={x:x+dx*(i%cols+.5)-iw/2,y:y+Math.floor(i/cols)*dy,w:iw,h:ih,dx};
   Object.assign(img.style,{left:box.x+'px',top:box.y+'px',width:iw+'px',height:ih+'px'});
   return box;
  });
  rect={slots};
  if(list.length)draw(list,rect,details);
  return;
 }
 const fit=Math.min(w/width,h/height),fill=Math.max(w/width,h/height);
 // Fill similar screens. Keep the complete image on substantially different screens.
 const s=(state==='live'||state==='frozen')&&fill/fit<1.24?fill:fit;
 rect={x:x+(w-width*s)/2,y:y+(h-height*s)/2,w:width*s,h:height*s};
 Object.assign(obj.style,{left:rect.x+'px',top:rect.y+'px',width:rect.w+'px',height:rect.h+'px'});
 const key=W+'x'+H+'-'+width+'x'+height;
 if(lastSize!==key){for(const t of list)t.offset=null;lastSize=key}
 if(list.length)draw(list,rect,details);
}
function render(items){
 list=items;
 if(watching&&panel.open&&content.querySelector('#manualModel')&&!content.querySelector('#ficha')&&
    (watching.model||watching.choices?.length)){const item=watching;watching=null;carPanel(item)}
 if(rect)draw(items,rect,details);
 status();
}
function stopCamera(){
 const active=stream;stream=null;
 if(active)for(const t of active.getTracks()){t.onended=null;t.stop()}
 video.pause();video.srcObject=null;
}
function reset(){
 disposePlate?.();disposePlate=null;
 ++session;photoKey=null;
 if(panel.open)panel.close();
 stopCamera();
 pipe?.stop();pipe=null;
 clearTimeout(noticeTimer);noticeTimer=null;shown.textContent='';
 watching=null;$('#examples').replaceChildren();clearLabels();list=[];rect=null;still.width=still.height=1;
 if(previousFileUrl)URL.revokeObjectURL(previousFileUrl);
 previousFileUrl=null;
 return session;
}
const defaultExpl=$('#explain').textContent;
function startPage(title='Câmera ao vivo',text=defaultExpl){
 reset();setState('start');$('#heading').textContent=title;$('#explain').textContent=text;
}
async function localKey(){
  // Only the digest of the decoded photo lives in memory for this count.
  // It never reaches storage or the sharing feature.
  try{
   const pixels=still.getContext('2d').getImageData(0,0,still.width,still.height).data;
   const size=still.width+'x'+still.height;
   const hash=await crypto.subtle.digest('SHA-256',pixels);
   return size+':'+Array.from(new Uint8Array(hash)).join('.');
  }catch{return null}
}
function analyze(keep=false){
 layout();
 if(!keep||!pipe){pipe?.stop();pipe=new Pipeline(render,announce)}
 pipe.examples=state==='demo';pipe.power=low;
 shown.textContent='Localizando os veículos…';
 pipe.start(state==='live'?video:still,state!=='live',keep);
 if(state!=='live')lot?.frozen();
}
function fullscreen(){
 if(document.fullscreenEnabled&&!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});
}
full.hidden=!document.fullscreenEnabled;
full.onclick=()=>document.fullscreenElement?document.exitFullscreen().catch(()=>{}):fullscreen();
document.addEventListener('fullscreenchange',()=>{full.setAttribute('aria-label',document.fullscreenElement?'Sair da tela inteira':'Tela inteira');layout()});
function constraints(){
 return {width:{ideal:low?854:1280},height:{ideal:low?480:720},frameRate:{ideal:low?12:24,max:low?18:30}};
}
async function openCamera(device,side='environment'){
 const token=reset();setState('waiting');shown.textContent='Aguardando acesso à câmera…';
 if(!md?.getUserMedia){startPage('Câmera indisponível','Abra o link seguro no Safari ou Chrome. Você também pode usar a galeria.');return}
 try{
  const source=device?{deviceId:{exact:device}}:{facingMode:{ideal:side}};
  let s;
  try{s=await md.getUserMedia({video:{...source,...constraints()},audio:false})}
  catch(e){
   if(e.name!=='OverconstrainedError'||session!==token)throw e;
   s=await md.getUserMedia({video:source,audio:false});
  }
  if(session!==token||document.hidden){s.getTracks().forEach(t=>t.stop());return}
  stream=s;
  const track=s.getVideoTracks()[0];
  track.onended=()=>{if(session===token)startPage('Câmera interrompida','O acesso foi encerrado. Ative a câmera para continuar.')};
  activeDevice=track.getSettings?.().deviceId;
  video.muted=true;video.srcObject=s;video.hidden=false;
  await video.play();
  if(session!==token)return;
  if(!video.videoWidth)await new Promise(resolve=>video.addEventListener('loadeddata',resolve,{once:true}));
  if(session!==token)return;
  setState('live');analyze();
  if(track.getSettings?.().facingMode==='user')announce('Câmera frontal em uso. Toque em Lente para trocar.');
 }catch(e){
  if(session!==token)return;
  const msg=e.name==='NotAllowedError'?'Permita a câmera nas configurações deste site e tente de novo. Você também pode escolher uma foto.':
   e.name==='NotFoundError'?'Não encontramos essa câmera. Use a galeria ou tente a câmera padrão.':'Confira se outro aplicativo está usando a câmera. Tente novamente ou escolha uma foto.';
  startPage(e.name==='NotAllowedError'?'Acesso não permitido':'Câmera indisponível',msg);
 }
}
function capture(tapped=false){
 if(state!=='live'||!video.videoWidth||video.readyState<2)return false;
 const factor=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
 still.width=video.videoWidth*factor;still.height=video.videoHeight*factor;
 still.getContext('2d').drawImage(video,0,0,still.width,still.height);
 stopCamera();setState('frozen');analyze(true);
 if(!tapped&&!lot?.active())announce('Imagem congelada · câmera desligada');
 return true;
}
function show(html){
 content.innerHTML=html;
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;
}
function carPanel(t){
 const model=t.model;
 const choices=t.choices||[];
 const top='<p class="kicker">Carro '+t.id+' · '+(t.manual?'Escolha manual':'Sugestão da IA')+'</p>';
 if(!model){
  show('<p class="kicker">Carro '+t.id+'</p><h2 id="panelTitle">'+(choices.length?'Compare os modelos':'Modelo não confirmado')+'</h2><p>Confira o emblema e as lanternas. Se necessário, faça outra foto da traseira. O carro pode estar fora da base.</p>'+
  choices.map(k=>'<button class="choice" data-k="'+k+'">'+photo(thumb(k))+'<span>'+esc(carName(k))+'<small>'+esc(info[k]?.hint||'Ver ficha')+'</small></span></button>').join('')+
  '<button class="support" id="manualModel">Escolher no catálogo</button>');
  content.querySelectorAll('[data-k]').forEach(el=>el.onclick=()=>selectCar(t,el.dataset.k));
 }else{
  show(top+'<h2 id="panelTitle">'+esc(carName(model))+'</h2><button class="change" id="manualModel">Corrigir modelo</button>'+
  '<section id="ficha"></section><p class="note">No cartão, a estimativa usa consumo urbano com gasolina ou diesel e tanque cheio. A faixa reúne apenas as versões com dados. Nos elétricos e plug-in, o cartão mostra o alcance elétrico do Inmetro.</p>');
  ficha(model,{selected:t.version,onSelect:v=>{const old=t.version;t.version=v;if(old!==v)lot?.refresh(t);if(rect)draw(list,rect,details)}});
 }
 if(!t.manual){
  const holder=document.createElement('div');
  const after=content.querySelector('h2');
  after.after(holder);
  while(holder.nextSibling&&holder.nextSibling.id!=='manualModel')holder.append(holder.nextSibling);
  if(model){holder.prepend(after);while(holder.nextSibling)holder.append(holder.nextSibling)}
  brandGuide(holder,t.hints||[],k=>selectCar(t,k),t.brand||'',brand=>{t.brand=brand;watching=null});
 }
 $('#manualModel').onclick=()=>manual(t);
 if(state!=='demo'&&still.width>1){
  const launch=document.createElement('button');launch.className='support';launch.id='byPlate';
  launch.textContent='Ler a placa deste carro';
  $('#manualModel').before(launch);
  launch.onclick=()=>{
   watching=null;
   const b=t.raw,sx=Math.max(0,(b.x-b.w/2)*still.width),sy=Math.max(0,(b.y-b.h/2)*still.height);
   const img=document.createElement('canvas');
   img.width=Math.max(1,Math.round(b.w*still.width));img.height=Math.max(1,Math.round(b.h*still.height));
   img.getContext('2d').drawImage(still,sx,sy,img.width,img.height,0,0,img.width,img.height);
   show('<button id="backVehicle" class="change">Voltar ao veículo</button><div id="plateMount"></div>');
   disposePlate=mountPlate($('#plateMount'),img,{id:t.id,apply:(k,version)=>{
    disposePlate?.();disposePlate=null;t.model=k;t.manual=true;t.version=version;
    t.choices=null;t.unknown=false;t.crop=null;lot?.refresh(t);render(list);carPanel(t);
   }});
   $('#plateMount h1').id='panelTitle';
   $('#backVehicle').onclick=()=>{disposePlate?.();disposePlate=null;carPanel(t)};
  };
 }
}
function selectCar(t,k){
 t.model=k;t.manual=true;t.version=null;t.unknown=false;t.choices=null;t.crop=null;
 lot?.refresh(t);render(list);carPanel(t);
}
function manual(t){
 show('<p class="kicker">Carro '+t.id+'</p><h2 id="panelTitle">Escolha o modelo</h2><input type="search" placeholder="Marca ou modelo" id="search" aria-label="Buscar carro"><div id="options"></div>');
 const update=()=>$('#options').innerHTML=filterCars($('#search').value,false);
 $('#search').oninput=update;update();
 $('#options').onclick=e=>{const el=e.target.closest('[data-car]');if(el)selectCar(t,el.dataset.car)};
}
function details(t){
 if(!list.includes(t))return;
 if(state==='live'&&!capture(true)){announce('Aguarde a imagem da câmera.');return}
 watching=t.model||t.choices?.length?null:t;
 carPanel(t);
}
$('#dismiss').onclick=()=>panel.close();
panel.onclick=e=>{if(e.target===panel)panel.close()};
panel.addEventListener('close',()=>{if(!panel.open){disposePlate?.();disposePlate=null;watching=null;content.replaceChildren()}});
lens.onclick=async()=>{
 if(!stream)return;
 const token=session,tr=stream.getVideoTracks()[0],z=tr.getCapabilities?.().zoom;
 let devices=[];
 try{devices=(await md.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId)}catch{}
 if(token!==session||!stream)return;
 show('<h2 id="panelTitle">Escolha a lente</h2><p>O navegador decide quais câmeras ficam disponíveis.</p><div id="devices"></div>');
 const button=(name,fn,on=false)=>{
  const b=document.createElement('button');b.className='lens';b.textContent=name+(on?' ✓':'');
  b.setAttribute('aria-pressed',String(on));b.onclick=fn;$('#devices').append(b);
 };
 devices.forEach((d,i)=>button(d.label||'Câmera '+(i+1),()=>{panel.close();if(d.deviceId!==activeDevice)openCamera(d.deviceId)},d.deviceId===activeDevice));
 if(devices.length<2){
  button('Solicitar câmera traseira',()=>openCamera(null,'environment'));
  button('Solicitar câmera frontal',()=>openCamera(null,'user'));
 }
 if(z&&z.max>z.min){
  const desc=document.createElement('p');desc.textContent='Zoom disponível nesta câmera';$('#devices').append(desc);
  for(const step of new Set([z.min,1,2,3]))if(step>=z.min&&step<=z.max)button(step.toLocaleString('pt-BR')+'×',async()=>{
   try{await tr.applyConstraints({advanced:[{zoom:step}]});if(token===session&&stream){panel.close();clearLabels();list=[];analyze()}}
   catch{panel.close();announce('Zoom indisponível nesta câmera.')}
  },tr.getSettings().zoom===step);
 }
};
function setPower(value){
 low=value;quality.setAttribute('aria-pressed',String(low));
 if(pipe)pipe.power=low;
 const tr=stream?.getVideoTracks()[0];
 if(tr)tr.applyConstraints({...tr.getConstraints?.(),...constraints()}).catch(()=>{});
}
setPower(low);
navigator.getBattery?.().then(b=>{
 const change=()=>{if(!powerPref&&!b.charging&&b.level<.2)setPower(true)};
 change();b.addEventListener('levelchange',change);
}).catch(()=>{});
quality.onclick=()=>{powerPref=true;setPower(!low);announce(low?'Economia ativa · menos análises por segundo':'Qualidade automática')};
function waitForImage(){
 const t=reset();setState('waiting');shown.textContent='Abrindo imagem…';return t;
}
file.onchange=async()=>{
 const f=file.files[0];file.value='';if(!f)return;
 const t=waitForImage();
 try{
  if(f.size>35*1024*1024||/svg|video/.test(f.type))throw Error();
  const img=new Image();img.src=previousFileUrl=URL.createObjectURL(f);
  await img.decode();
  if(t!==session)return;
  const s=Math.min(1,1920/Math.max(img.naturalWidth,img.naturalHeight));
  still.width=img.naturalWidth*s;still.height=img.naturalHeight*s;
  still.getContext('2d').drawImage(img,0,0,still.width,still.height);
  URL.revokeObjectURL(previousFileUrl);previousFileUrl=null;
  setState('photo');analyze();
 }catch{if(session===t)startPage('Foto indisponível','Escolha uma foto JPG, PNG ou WebP de até 35 MB.')}
};
$('#startGallery').onclick=$('#openPhoto').onclick=()=>{if(state==='live')capture();file.click()};
$('#enable').onclick=()=>{fullscreen();openCamera()};
freeze.onclick=()=>{if(state==='live')capture();else{fullscreen();openCamera()}};
$('#try').onclick=async()=>{
 const t=waitForImage();
 try{
  const images=await Promise.all(['polo','mobi','dolphin','renegade','hb20','onix'].map(async k=>{
   const img=new Image();img.src='assets/'+k+'.webp';await img.decode();return img;
  }));
  if(session!==t)return;
  const cols=3;
  $('#examples').replaceChildren(...images);
  still.width=cols*540;still.height=6/cols*475;
  const ctx=still.getContext('2d');ctx.fillStyle='#0e1722';ctx.fillRect(0,0,still.width,still.height);
  images.forEach((img,i)=>ctx.drawImage(img,(i%cols)*540+16,Math.floor(i/cols)*475+18,508,294));
  setState('demo');analyze();
 }catch{if(session===t)startPage('Exemplo indisponível','Confira sua conexão e tente novamente.')}
};
function leave(){reset();setState('start');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}
$('#leave').onclick=leave;
window.addEventListener('pagehide',leave);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&(stream||state==='waiting'||state==='live'))startPage('Câmera desligada','Ative a câmera para retomar a análise.');
});
window.addEventListener('resize',layout);
video.addEventListener('resize',()=>{if(state==='live'&&video.videoWidth)layout()});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#parking').open&&!panel.open&&state!=='start')startPage()});
lot=parking({
 photoKey:()=>photoKey??=localKey(),token:()=>session,list:()=>list,live:()=>state==='live',freeze:()=>capture(true),canvas:still,
 hasPhoto:()=>['frozen','photo','demo'].includes(state)&&!!pipe&&!pipe.disposed,
 pending:()=>!!(pipe?.processing||pipe?.busy||!pipe?.failed&&list.some(t=>t.crop&&!t.manual)),
 badge:n=>{lotCount=n;parkLabel()},clear:()=>startPage(),redraw:()=>render(list),
 source:what=>{
  if(what==='cam'){fullscreen();openCamera()}
  else if(what==='photos')file.click();
  else $('#try').click();
 }
});
priceMonth().then(m=>{$('#footnote').textContent=m+' · sugestões da IA';if(rect)layout();});
setState('start');

for(const key of ['enable','try','startGallery'])document.getElementById(key).disabled=false;
document.getElementById('try').textContent='Testar com seis carros';

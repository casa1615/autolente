import {ficha,priceSettings} from './fichas.js?v=7';
import {brandGuide,catalog,carName,filterCars,initRanking,reference,photo,info,refs,esc} from './explore.js?v=7';
let previous=null,confirmedBrand='',suggestions=[];
function attachGuide(root){
 brandGuide(root,suggestions,id=>result(id,'Modelo escolhido por você',previous?.[id]?.r),confirmedBrand,brand=>{confirmedBrand=brand});
}
function forget(){previous=null;confirmedBrand='';suggestions=[]}

const $=s=>document.querySelector(s);
const icon=name=>`<svg aria-hidden="true"><use href="assets/icons.svg#${name}"/></svg>`;
const panel=$('#panel'), content=$('#content'), photos=$('#photos');
const ids=['onix','renegade','hb20','dolphin','mobi','polo'];
let serial=0, objectURL, photoURL;
const choose=(id,label,action,style='secondary')=>`<button id="${id}" class="action ${style}">${icon(action)}${label}</button>`;
function show(html){
  content.innerHTML=html;
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
}
function clearPhoto(){
  serial++;
  if(objectURL)URL.revokeObjectURL(objectURL);
  objectURL=photoURL=null;
}
panel.addEventListener('close',()=>{if(!panel.open){forget();clearPhoto();content.replaceChildren()}});
$('.dismiss').onclick=()=>panel.close();
panel.onclick=e=>{if(e.target===panel)panel.close()};
$('#help').onclick=()=>{
 show(`<h2 id="panelTitle">Como funciona</h2>
 <h3>${icon('scan-line')}Câmera ao vivo</h3><p>Ative a câmera e enquadre os carros. Os números ligam os cartões aos veículos. Toque para pausar a imagem e conferir a versão. Veículos muito próximos ou encobertos podem confundir a identificação. Não use ao dirigir.</p>
 <h3>${icon('scan-line')}Consulta por placa</h3><p>Use uma foto aproximada, posicione os sete caracteres no recorte e revise a leitura. Confira a placa e o ano-modelo com o CRLV-e digital. A leitura é feita no seu aparelho, sem consulta paga. A versão precisa ser conferida.</p>
 <h3>${icon('scan-line')}Estacionamento</h3><p>Toque em Contar agora, confira as marcações e confirme. Para juntar outra imagem, marque cada carro como novo ou já contado. O app reconhece uma foto idêntica na mesma contagem. Ângulos diferentes exigem conferência. Para retirar um carro ou escolher a versão, toque na lista de veículos contados.</p>
 <p>O histórico é salvo apenas neste navegador, sem fotos. Abra Histórico para apagar uma contagem ou todas. O compartilhamento gera uma cópia com a imagem inteira desfocada e mostra a prévia antes de enviar.</p>
 <h3>${icon('camera')}Escolha uma foto</h3><p>Use a câmera ou a galeria. Enquadre um só carro, de preferência de frente e um pouco de lado, com boa luz. Evite mostrar pessoas e placas.</p>
 <h3>${icon('scan-line')}Confira a sugestão</h3><p>A IA compara sua foto com fotos de ${new Set(refs.map(r=>r.id)).size} modelos. Ela pode errar, principalmente se o carro não estiver no catálogo. Confira o emblema, os faróis e o nome na traseira.</p>
 <p>A classificação usa o conjunto de referências de cada modelo e compara a imagem original e espelhada. Se reconhecer o emblema, selecione a marca para filtrar as opções. A IA reduz a influência da cor e compara proporções e áreas da foto onde costumam aparecer grade, faróis, lanternas, vidros, para-brisa, rodas e portas. Essas áreas são aproximadas. A IA não confirma cada peça. Se houver dúvida, envie outra vista do mesmo carro.</p>
 <h3>${icon('book-open')}Veja os dados da versão</h3><p>Confira o ano-modelo no documento e a versão no manual ou na nota fiscal. A consulta oficial da FIPE cobre 24 combinações de ano e versão de 9 modelos. A faixa considera só as cotações disponíveis no mesmo mês. Confirme o combustível na ficha. Uma categoria como Híbrido na FIPE não diz se o carro é flex.</p><p>As tabelas do Inmetro identificam o ano da edição. Confira se o motor e a transmissão correspondem ao seu carro. A autonomia real varia com o percurso, o clima e a forma de dirigir. Os dados técnicos foram consultados em 22/12/2026, no horário de Brasília.</p>
 <p class="note">A análise roda no aparelho. A primeira análise pode baixar cerca de 65 MB. A capa é ilustrativa. As fotos de exemplo fazem parte da base.</p>
 <details><summary>Limites do reconhecimento</summary><p>No teste interno com as 771 fotos da versão anterior, excluímos da comparação cada foto testada e seu espelho. Houve 195 sugestões únicas, 180 corretas. Em 314 listas de duas ou três opções, 240 incluíram o modelo certo. Em 262 casos a IA preferiu pedir mais detalhes.</p><p>Sem referências do modelo real, a IA deixou de sugerir nomes em 454 de 771 casos. Em 317 casos ainda sugeriu modelos errados. Ajustamos os parâmetros usando este acervo, que inclui fotos semelhantes. O desempenho em fotos de rua pode ser diferente. Confira o emblema e o nome do modelo antes de escolher uma versão.</p></details>
 <button id="all" class="action secondary">Ver modelos disponíveis</button>`);
 $('#all').onclick=models;
};
function models(fipeOnly=false){
 const brand=confirmedBrand;
 forget();
 fipeOnly=fipeOnly===true;
 show(`<h2 id="panelTitle">Consultar modelo</h2><p>Busque por marca ou modelo para ver preços, motor e autonomia.</p><input type="search" id="search" placeholder="Buscar marca ou modelo" aria-label="Buscar marca ou modelo"><label class="only"><input type="checkbox" id="only" ${fipeOnly?'checked':''}>Mostrar só os 9 modelos com preço FIPE</label><div id="options"></div><div id="monthly"></div>`);
 const update=()=>$('#options').innerHTML=filterCars($('#search').value,$('#only').checked);
 if(brand&&brand!=='?')$('#search').value=brand;
 $('#search').oninput=update;$('#only').onchange=update;priceSettings();
 $('#options').onclick=e=>{const el=e.target.closest('[data-car]');if(el)result(el.dataset.car,'Consulta manual')};
 update();
}
function controls(){
 const x=photos.scrollLeft;
 $('#prev').disabled=x<2;
 $('#next').disabled=x+photos.clientWidth>photos.scrollWidth-3;
}
function scrollPhotos(dir){
 photos.scrollBy({left:dir*(photos.children[1].offsetLeft-photos.children[0].offsetLeft),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
$('#prev').onclick=()=>scrollPhotos(-1);
$('#next').onclick=()=>scrollPhotos(1);
photos.onscroll=controls;
window.addEventListener('resize',controls);
function picker(kind){
 const input=$(kind);
 input.value='';
 input.click();
}
$('#snap').onclick=()=>picker('#camera');
$('#upload').onclick=()=>picker('#gallery');
for(const input of document.querySelectorAll('input[type=file]')){
 input.onchange=()=>{const file=input.files?.[0];input.value='';if(file)analyze(file)};
}
function preview(busy=false){
 return photoURL?`<div class="preview ${busy?'busy':''}"><img alt="Foto em análise" src="${photoURL}">${busy?'<div class="beam"></div>':''}</div>`:'';
}
function retry(){
 $('#again').onclick=()=>picker('#camera');
 $('#other').onclick=()=>picker('#gallery');
 $('#manual').onclick=()=>models();
 $('#otherCar').onclick=()=>{forget();clearPhoto();panel.close()};
}
function feedback(title,reason,choices=[]){
 show(`${preview()}<h2 id="panelTitle">${title}</h2><div id="rawOptions"><p class="introHint">${reason}</p>
 ${choices.map(r=>`<button data-option="${r.id}" class="choice">${photo(r)}<span>${carName(r.id)}<small>${esc(info[r.id]?.hint||'Compare a silhueta e os faróis com a foto de referência.')}</small></span></button>`).join('')}
 </div><button id="manual" class="support">Consultar o catálogo</button>
 ${choose('again',previous?'Fotografar outro ângulo':'Tirar outra foto','camera','primary')}${choose('other','Escolher da galeria','image')}<button id="otherCar">Começar com outro carro</button>`);
 retry();
 if(photoURL)attachGuide($('#rawOptions'));
 content.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>result(b.dataset.option,'Modelo escolhido por você',choices.find(r=>r.id===b.dataset.option)));
}
function pixels(img){
 const w=img.naturalWidth,h=img.naturalHeight;
 if(Math.min(w,h)<110)return null;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=224;
 const ctx=canvas.getContext('2d');
 const cw=Math.min(w,h*1.3),ch=Math.min(h,w/1.3);
 ctx.imageSmoothingQuality='high';
 ctx.drawImage(img,(w-cw)/2,(h-ch)/2,cw,ch,0,0,224,224);
 const raw=ctx.getImageData(0,0,224,224).data;
 let sum=0,squares=0;
 for(let i=0;i<raw.length;i+=4){
  const l=(raw[i]+raw[i+1]+raw[i+2])/3;
  sum+=l;squares+=l*l;
 }
 const n=raw.length/4;
 return squares/n-(sum/n)**2>100?raw:null;
}
async function analyze(source){
 if(!panel.open)forget();
 suggestions=[];
 clearPhoto();
 const token=serial;
 if(source instanceof File){
   if(source.size>35*1024*1024 || /svg|video/.test(source.type)){
     feedback('Escolha outra imagem','Use uma foto em JPG, PNG ou WebP de até 35 MB.');return;
   }
   photoURL=objectURL=URL.createObjectURL(source);
 }else photoURL=source;
 const img=new Image();
 img.src=photoURL;
 show(preview(true)+'<h2 id="panelTitle">Analisando a foto…</h2><p id="status">A primeira análise pode baixar cerca de 60 MB. Sua foto fica neste aparelho.</p>');
 try{
   await img.decode();
 }catch{
   if(token===serial&&panel.open){clearPhoto();feedback('Não consegui abrir a foto','Tente outra imagem ou uma captura de tela em JPG ou PNG.')}
   return;
 }
 if(token!==serial||!panel.open)return;
 try{
  const data=pixels(img);
  if(!data){feedback('Faltam detalhes na foto','Use uma imagem maior e bem iluminada. Centralize o carro e deixe os faróis e o emblema visíveis.');return}
  const {compare}=await import('./ai/read.mjs?v=7');
  if(token!==serial||!panel.open)return;
  const prediction=await compare(data,refs,previous,()=>{if(token===serial&&panel.open)$('#status').textContent='Comparando com as fotos de referência…'});
  if(token!==serial||!panel.open)return;
  const two=Boolean(previous);
  previous=prediction.scores||null;
  suggestions=Object.values(previous||{}).filter(x=>x.score>=.10).sort((a,b)=>b.score-a.score).map(x=>[x.r.id,x.r.img]);
  if(confirmedBrand){feedback('Confira a marca e o modelo','Se a marca não corresponder, escolha outra ou faça uma nova foto.',prediction.choices||(prediction.match?[prediction.match]:[]));return}
  if(prediction.unclear){
    feedback('Sem correspondência segura','O carro pode estar fora da base. Tente uma foto com o veículo inteiro, bem iluminado, mostrando a frente e a lateral.');
  }else if(prediction.choices){
    const angle=prediction.choices[0].angle;
    const want=angle.includes('traseira')?'a frente e a lateral, com a grade e os faróis visíveis':'a traseira e a lateral, com o nome e as lanternas visíveis';
    feedback('Preciso de mais detalhes',(two?'Comparei as duas últimas fotos. ':'')+'Fotografe '+want+'. Compare as opções abaixo. Se nenhuma combinar, o carro pode estar fora da base.',prediction.choices);
  }else result(prediction.match.id,two?'Sugestão com duas fotos':'Sugestão da IA',prediction.match);
 }catch(error){
  console.error(error);
  if(token===serial&&panel.open)feedback('Análise indisponível','Verifique a conexão e tente outra vez em uma versão recente do Safari ou do Chrome. Você também pode consultar o catálogo.');
 }
}
function result(id,origin,match){

 show(`${preview()}<div class="badge">${icon('scan-line')}${origin}</div>
 <h2 class="resultTitle" id="panelTitle">${carName(id)}</h2>
 ${match?`<p class="note">A referência selecionada mostra ${esc(match.visual)}. A foto não confirma geração, ano nem versão. Se o emblema ou os detalhes forem diferentes, o carro pode estar fora da base.</p>`:''}
 <button class="change" id="change">Escolher outro modelo</button>
 <section id="ficha" aria-live="polite"></section>
 ${reference(id,match?.img)}
 ${match?choose('angle','Comparar outra foto do carro','image'):''}
 <button id="reset" class="action primary new">${icon('scan-line')}Nova análise</button>`);
 if(match&&origin.startsWith('Sugestão')){
  const raw=document.createElement('div');
  const first=content.querySelector('.badge');
  first.before(raw);
  while(raw.nextSibling)raw.append(raw.nextSibling);
  attachGuide(raw);
  const extra=document.createElement('button');
  extra.id='otherCar';extra.textContent='Comparar outra foto deste carro';
  extra.onclick=()=>picker('#gallery');extra.hidden=true;
  content.querySelector('.guided').before(extra);
  const sync=()=>{extra.hidden=!raw.hidden;extra.style.display=raw.hidden?'flex':'none'};
  $('#vehicleBrand').addEventListener('change',sync);sync();
 }
 const look=$('#look');
 if(look)look.onchange=()=>{
  const available=new Set();
  for(const item of content.querySelectorAll('[data-phase]')){
   item.hidden=Boolean(look.value&&item.dataset.phase!==look.value);
   if(!item.hidden)available.add(item.dataset.view);
  }
  const missing=['frente','lateral','traseira','diagonal'].filter(v=>!Array.from(available).some(a=>a.startsWith(v)));
  $('#angles').textContent=look.value?'Fotos deste visual · '+Array.from(available).join(', ')+'. '+(missing.length?'Vistas que faltam neste visual — '+missing.join(', ')+'.':'Este visual tem os quatro ângulos.'):'';
  $('.gallery').scrollLeft=0;
 };
 $('#change').onclick=models;
 $('#reset').onclick=()=>panel.close();
 if(match)$('#angle').onclick=()=>picker('#gallery');
 ficha(id);
}
try{
 initRanking(result);
 $('#prices').onclick=()=>models(true);
 for(const el of document.querySelectorAll('[data-quick]'))el.onclick=()=>result(el.dataset.quick,'Consulta manual');
 $('#models').onclick=models;
 for(const id of ids){
  const button=document.createElement('button');
  button.className='sample';button.setAttribute('aria-label','Analisar exemplo de '+carName(id));
  const src='assets/'+id+'.webp';
  button.innerHTML=`<img alt="" src="${src}"><span class="caption">${carName(id)}${icon('scan-line')}</span>`;
  button.onclick=()=>analyze(src);
  photos.append(button);
 }
 controls();
}catch{
 photos.textContent='Não foi possível carregar o catálogo.';
 $('#models').onclick=()=>location.reload();
 $('#models').textContent='Tentar novamente';
}

for(const id of ['snap','upload','prices','help','models'])document.getElementById(id).disabled=false;

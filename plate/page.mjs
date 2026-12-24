import {clean,valid} from './data.mjs';
import {sample,decode,viewport,read} from './scan.mjs';
import {catalog,esc} from '../explore.js?v=7';
import {plateBook} from '../fichas.js?v=7';
const icon=n=>`<svg aria-hidden="true"><use href="assets/icons.svg#${n}"/></svg>`;
const cash=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const refYM=m=>m?.split('-').reverse().join('/');
const when=m=>m?new Date(m.split('/').reverse().join('-')+'-01T12:00:00Z').toLocaleDateString('pt-BR',{year:'numeric',month:'long',timeZone:'UTC'}):'Mês indisponível';
const old=m=>m&&m.split('/').reverse().join('-')<new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}).slice(0,7);
const note=s=>`<p class="plateNote">${s}</p>`;
const official='<a class="checkFipe" href="https://veiculos.fipe.org.br/" target="_blank" rel="noopener noreferrer">Conferir no site da FIPE</a>';
const codeOK=x=>/^\d{6}-\d$/.test(x);
const pair=(a,b)=>`<div><dt>${a}</dt><dd>${esc(b||'A confirmar')}</dd></div>`;
const models=Object.entries(catalog).sort((a,b)=>a[1].name.localeCompare(b[1].name,'pt-BR'));
function optionsList(records){
 return records.map(([key,label])=>`<option value="${esc(key)}">${esc(label)}</option>`).join('');
}
function localVersions(book,key,year){
 const versions=catalog[key]?.versions||[];
 return versions.filter(v=>v.year===year&&codeOK(v.code)&&book.value(v)>0).map(v=>({price:Math.round(book.value(v)*100),code:v.code,name:v.version+' · '+v.fipeFuel}));
}
export function mount(root,initial=null,vehicle=null){
 root.classList.add('plateUI');
 root.innerHTML=`<div class="plateTitle"><small>IDENTIFICAÇÃO VEICULAR</small><h1>Consulta por placa</h1>
 <p>Leia a placa e use o CRLV-e para conferir o ano-modelo e os preços FIPE disponíveis.</p></div>
 <section class="readBox">
 <div id="sampleArt" aria-hidden="true"><div class="examplePlate"><div><span>MERCOSUL</span>BRASIL<span>BR</span></div><strong>ABC1D23</strong></div></div>
 <div id="cropArea" hidden><canvas width="960" height="470" aria-label="Arraste a foto até encaixar as letras e os números" id="plateCrop"></canvas>
 <div class="sliderWrap"><label for="plateScale">Zoom</label><input id="plateScale" type="range" min=".60" max="12" step=".05" value="1"></div>
 <p>Arraste a foto e ajuste o zoom. Deixe só os sete caracteres dentro dos cantos verdes.</p>
 <button class="plateButton bright" id="readLetters">${icon('scan-line')}Ler caracteres</button></div>
 <div class="platePair"><button class="plateButton bright" id="takePlate">${icon('camera')}Tirar foto</button>
 <button class="plateButton ghost" id="getPlate">${icon('image')}Galeria</button></div>
 <button class="plateText" id="plateDemo">Testar com placa fictícia</button>
 <input hidden type="file" id="plateCamera" accept="image/*" capture="environment"><input hidden type="file" id="plateGallery" accept="image/*">
 </section>
 <section class="plateForm">
 <div class="plateLine"><label for="plateText">Confira ou digite a placa</label><button class="plateText" id="erasePlate">Limpar</button></div>
 <input type="text" id="plateText" maxlength="8" autocapitalize="characters" inputmode="text" spellcheck="false" autocomplete="off" autocorrect="off" placeholder="ABC1234" aria-describedby="plateMsg">
 <p id="plateMsg" role="status"></p>
 <div id="goRow">
 <button class="plateButton blue" id="document">Conferir com CRLV-e em PDF</button></div>
 <input type="file" id="pdfPlate" accept="application/pdf" hidden>
 </section>
 <div id="plateResult" aria-live="polite"></div>
 <aside>${icon('shield-check')}<div>Leitura gratuita, sem login. A placa, a foto e o PDF ficam neste aparelho.</div></aside>
 <details class="plateAbout"><summary>Como funciona e fontes</summary>
 <p>A câmera lê placas antigas e Mercosul. A leitura local usa Tesseract.js e pode confundir letras e números. A primeira leitura baixa cerca de 7 MB.</p>
 <p>O leitor usa PDF.js para conferir os campos do CRLV-e digital. Se o PDF não for legível ou o ano não estiver na base, o preço poderá ficar indisponível. Não consultamos proprietários.</p>
 <a href="creditos.html">Fontes e licenças</a></details>`;
 const $=id=>root.querySelector('#'+id);
 const text=$('plateText'),msg=$('plateMsg'),out=$('plateResult'),crop=$('plateCrop');
 let release,op,timeout,fixture=false;
 const scroll=target=>{if(root.isConnected)target.scrollIntoView({block:'nearest'})};
 function invalidate(){
  out.replaceChildren();$('goRow').hidden=false;
 }
 function busy(on){
  
  for(const n of ['takePlate','getPlate','plateDemo','readLetters','document','plateText','plateScale'])if($(n))$(n).disabled=on;
  crop.style.pointerEvents=on?'none':'auto';
 }
 function cancel(){
  op?.abort();op=null;clearTimeout(timeout);busy(false);
 }
 function begin(message){
  cancel();op=new AbortController();msg.textContent=message;busy(true);
  const current=op;
  timeout=setTimeout(()=>{if(current===op){cancel();invalidate();msg.textContent='Tempo esgotado. Confira a conexão. Tente novamente.'}},35000);
  return current;
 }
 function done(job){
  if(op!==job||!root.isConnected)return false;
  clearTimeout(timeout);op=null;busy(false);return true;
 }
 function clear(){
  cancel();release?.();release=null;fixture=false;
  text.value='';msg.textContent='ABC1234 ou ABC1D23. Se preferir, abra apenas o PDF.';
  $('cropArea').hidden=true;$('sampleArt').hidden=false;invalidate();
 }
 function display(image){
  release?.();$('sampleArt').hidden=true;$('cropArea').hidden=false;
  release=viewport(crop,$('plateScale'),image);
 }
 function changed(){
  invalidate();
  msg.textContent=valid(clean(text.value))?'Confira os caracteres e abra o CRLV-e para verificar o ano.':'Use sete caracteres no formato ABC1234 ou ABC1D23.';
 }
 text.oninput=()=>{fixture=false;text.value=text.value.toUpperCase();changed()};
 $('erasePlate').onclick=clear;
 $('takePlate').onclick=()=>$('plateCamera').click();
 $('getPlate').onclick=()=>$('plateGallery').click();
 $('plateGallery').onchange=$('plateCamera').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  clear();const job=begin('Abrindo a foto…');
  try{const image=await decode(file);if(!done(job))return;
   display(image);msg.textContent='Ajuste a área e toque em Ler caracteres.';
  }catch{if(done(job))msg.textContent='Não foi possível abrir a foto. Tente JPG, PNG ou WebP de até 35 MB.'}
 };
 function result(record,mode,book){
  const demo=mode==='demo';
  invalidate();$('goRow').hidden=true;
  text.value=record.plate;
  msg.textContent=demo?'Teste local · placa e vínculo fictícios.':'Placa conferida no PDF, sem consulta externa.';
  out.innerHTML=`<section class="plateForm"><small class="plateSource">${demo?'DEMONSTRAÇÃO · SEM ENVIO':'CRLV-e · LEITURA LOCAL'}</small>
  <h2>${esc([record.brand,record.model].filter(Boolean).join(' ')||'Confira o modelo no documento')}</h2>
  <dl class="vehicleData">${pair('Ano-modelo',record.year)}${pair('Fabricação',record.made)}${pair('Combustível',record.fuel)}${pair('Placa',record.plate)}</dl>
  ${!record.year?note('O cadastro não confirmou o ano-modelo. Confira no CRLV-e. Não usamos o ano de fabricação como substituto.'):''}
  <div id="plateVersions"></div>
  <button class="plateButton alt" id="again">Nova leitura</button></section>`;
  const wrap=$('plateVersions');
  function prices(options,ref,source,preset=false){
   let box=$('plateQuote');
   if(!box){box=document.createElement('div');box.id='plateQuote';wrap.append(box)}
   if(!options.length){
    box.innerHTML=note('Nenhuma cotação confirmada para esse ano e modelo. Confira a versão na FIPE.')+official;
    return;
   }
   box.innerHTML=`<label for="plateChoice">Confirme a versão</label><select id="plateChoice"><option value="">Ainda não sei a versão</option>${optionsList(options.map((o,i)=>[i,o.name]))}</select>
    <div class="plateMoney"></div><div class="applyHere"></div>${note('Preço médio de referência. Não é uma avaliação individual de venda.')}${official}`;
   const select=$('plateChoice');
   const update=()=>{
    const v=options[select.value],amounts=options.map(o=>o.price),lo=Math.min(...amounts),hi=Math.max(...amounts);
    const label=v?cash(v.price):lo===hi?cash(lo):cash(lo)+' a '+cash(hi);
    const badge=v?'Versão escolhida':options.length>1?'Faixa das sugestões':'Sugestão a confirmar';
    box.querySelector('.plateMoney').innerHTML=`<span>${badge} · ${esc(source)}</span><strong>${label}</strong>
     <b>${when(ref)}${old(ref)?' · referência anterior':''}</b>
     ${v?`<p>${esc(v.name)}</p><span>${v.code?'Código FIPE '+esc(v.code):'Código FIPE não informado pelo serviço'}</span>`:note('Confirme a versão no documento ou na nota fiscal.')}`;
    const use=box.querySelector('.applyHere');use.replaceChildren();
    if(v&&v.code&&vehicle&&!demo&&refYM(book.month)===ref&&!book.imported){
     const hits=models.flatMap(([k,m])=>m.versions.filter(r=>r.year===record.year&&r.code===v.code&&Math.round(book.value(r)*100)===v.price).map(r=>({k,r})));
     if(hits.length===1){
      const {k,r}=hits[0],btn=document.createElement('button');
      btn.className='plateButton alt';btn.id='applyVehicle';
      btn.textContent='Usar '+catalog[k].name+' '+r.year+' na ficha nº '+vehicle.id;
      btn.onclick=()=>vehicle.apply(k,r);use.append(btn);
     }
    }
   };
   select.onchange=update;if(preset)select.value='0';update();
  }
   if(!demo){
    wrap.innerHTML=`<label for="docCar">Confira a marca e o modelo</label><select id="docCar"><option value="">Escolher no catálogo</option>${optionsList(models.map(([k,m])=>[k,m.name]))}</select>`;
    $('docCar').value=record.k;
    $('docCar').onchange=()=>prices(localVersions(book,$('docCar').value,record.year),refYM(book.month),book.imported?'Arquivo local':'FIPE');
    $('docCar').onchange();
   }else prices(localVersions(book,'onix',2024),refYM(book.month),book.imported?'Arquivo local':'FIPE',true);
  $('again').onclick=()=>{clear();scroll($('sampleArt'))};
  scroll(out);
 }
 async function runOCR(){
  invalidate();text.value='';
  const job=begin('Lendo os caracteres no aparelho…');
  try{
   const proposal=await read(crop,job.signal),book=fixture?await plateBook():null;
   if(!done(job))return;
   text.value=proposal;changed();
   if(fixture&&proposal==='ABC1D23'){
    result({plate:proposal,year:2024,made:2023,brand:'Chevrolet',model:'Onix',fuel:'Flex'},'demo',book);
   }else{
    if(!proposal)msg.textContent='Leitura inconclusiva. Aproxime a placa, retire a faixa superior do recorte ou digite os caracteres.';
    scroll(text);
   }
  }catch{if(done(job)){msg.textContent='Leitura indisponível. Confira a conexão ou digite a placa.'}}
 }
 $('readLetters').onclick=runOCR;
 $('plateDemo').onclick=()=>{clear();fixture=true;display(sample());runOCR()};
 $('document').onclick=()=>$('pdfPlate').click();
 $('pdfPlate').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  const entered=clean(text.value);
  invalidate();const job=begin('Conferindo o documento no aparelho…');
  try{
   const {fromPdf}=await import('./document.mjs');
   const doc=await fromPdf(file,catalog),book=await plateBook();
   if(!done(job))return;
   if(entered&&doc.plate!==entered){msg.textContent='A placa do documento é diferente. Revise a leitura antes de continuar.';return}
   result(doc,'pdf',book);
  }catch{if(done(job))msg.textContent='Não consegui conferir a placa e o ano-modelo. Use o CRLV-e digital em PDF com texto, sem senha, até 12 MB.'}
 };
 clear();if(initial)display(initial);
 return ()=>{clear();root.replaceChildren()};
}
const root=document.getElementById('plateApp');
if(root){
 const dispose=mount(root);
 window.addEventListener('pagehide',dispose);
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
}

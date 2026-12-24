import {catalog,carName,thumb,photo,esc,rank} from '../explore.js?v=7';
import {parkingData} from '../fichas.js?v=7';
import {summarize,quote,parsePrice,running,interval} from './math.mjs';
import {sanitized} from './privacy.mjs';
const el=id=>document.getElementById(id);
const dialog=el('parking'),body=el('lotBody');
const historyKey='autolente:estacionamento1';
const names=Object.keys(rank.names).filter(k=>k!=='song').sort((a,b)=>carName(a).localeCompare(carName(b),'pt-BR'));
const num=(n,d=0)=>n.toLocaleString('pt-BR',{maximumFractionDigits:d});
const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:n%100?2:0});
const show=(pair,fn=money)=>!pair?'Indisponível':pair[0]===pair[1]?fn(pair[0]):fn(pair[0])+' a '+fn(pair[1]);
const unique=a=>[...new Set(a)];
const txt=(n,s,p)=>n+' '+(n===1?s:p);
const note=s=>`<p class="fine">${s}</p>`;
const btn=(id,text,css='soft',disabled=false)=>`<button class="${css}" data-do="${id}" ${disabled?'disabled':''}>${text}</button>`;
const pick=(id,options,chosen,label)=>`<label>${label}<select id="${id}">${options.map(([v,s])=>`<option value="${esc(v)}" ${String(chosen)===String(v)?'selected':''}>${esc(s)}</option>`).join('')}</select></label>`;
const typeNames={ICE:'Combustão',EV:'Elétrico',PHEV:'Híbrido plug-in',MHEV:'Híbrido leve',HEV:'Híbrido convencional',HY:'Híbrido a confirmar',ND:'A confirmar'};
const fuelNames={A:'Etanol',G:'Gasolina',D:'Diesel',E:'Energia elétrica'};
const fmtDate=d=>new Date(d).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
const more='<svg><use href="assets/icons.svg#chevron-right"/></svg>';
const rowName=r=>r.k?carName(r.k):'Não identificado';
const image=r=>r.k?photo(thumb(r.k)):'<span class="blank">?</span>';
let seenShots=new Set(),sceneKey=null;
let data,cam,scene=[],items=[],serial=0,bound=new WeakMap(),lotId=null,history=[],saved=true;
let mode='home',armed=false,timer,exportURL,prices={},custom={},route=0,pair=[],selectedFuel={},draft,historyEntry;
function rows(r){
 const c=catalog[r.k]?.versions||[],p=data.vehicles[r.k]||[];
 if(r.pick)return [r.pick[0]==='v'?c[+r.pick.slice(1)]:p[+r.pick.slice(1)]].filter(Boolean);
 const list=c.length?c:p;
 return list.filter(v=>!r.year||String(c.length?v.year:v.pbe)===r.year);
}
function describe(r){
 const list=rows(r),kinds=unique(list.map(v=>v.kind));
 const v=r.pick?list[0]:null;
 const version=v?[r.pick[0]==='p'?'Inmetro '+v.pbe:v.year,v.version].filter(Boolean).join(' · '):r.k?(r.year?(catalog[r.k]?'':'Inmetro ')+r.year+' · ':'')+'Versão a confirmar':'Escolher modelo';
 return {id:r.id,name:rowName(r),version,kind:kinds.length===1&&typeNames[kinds[0]]?kinds[0]:'ND',...quote(list,data.prices)};
}
function save(){
 const when=Date.now();
 lotId??=when;
 history=history.filter(s=>s.id!==lotId);
 if(items.length)history.unshift({id:lotId,when,reference:data.reference,entries:items.map(describe)});
 try{
  if(history.length)localStorage.setItem(historyKey,JSON.stringify(history));else localStorage.removeItem(historyKey);
  saved=true;
 }catch{saved=false}
 cam.badge(items.length);
}
function load(){
 try{
  const h=JSON.parse(localStorage.getItem(historyKey)||'[]');
  history=h.filter(s=>Number.isSafeInteger(s.id)&&Number.isSafeInteger(s.when)&&typeof s.reference==='string'&&Array.isArray(s.entries)&&s.entries.every(r=>Number.isSafeInteger(r.id)&&typeof r.name==='string'&&typeof r.version==='string'&&Object.hasOwn(typeNames,r.kind)&&(!r.range||r.range.length===2&&r.range.every(n=>Number.isSafeInteger(n)&&n>=0))));
 }catch{history=[];saved=false}
}
function page(key,title,content,back='home',keep=false){
 const top=dialog.scrollTop;
 mode=key;
 if(exportURL){URL.revokeObjectURL(exportURL);exportURL=null}
 body.innerHTML=`<div class="lotBar">${btn(back,back==='close'?'×':'‹','return')}<h1 tabindex="-1">${title}</h1>${key==='home'?btn('history','Histórico','plain'):'<span></span>'}</div><div class="lotInner">${content}</div>`;
 body.querySelector('.return').setAttribute('aria-label',back==='close'?'Voltar à câmera':'Voltar');
 if(!dialog.open){dialog.showModal();body.querySelector('h1').focus({preventScroll:true})}
 dialog.scrollTop=keep?top:0;
}
const status=()=>note(saved?'As contagens ficam só neste navegador, sem fotos ou localização.':'Armazenamento indisponível. As mudanças podem se perder ao fechar a aba.');
const cover=`<svg viewBox="0 0 306 108" class="spaces" aria-hidden="true">
 <defs><g id="parkcar"><rect x="-21" y="-38" width="42" height="76" rx="12" fill="currentColor" stroke-width="0"/><path d="M-16-13Q0-20 16-13L12-3H-12ZM-13 19L-17 24Q0 29 17 24L13 19Z" fill="#0c2136" stroke="none"/><path d="M-16-5V15M16-5V15M-15-32h6M9-32h6" stroke="#0c2136"/></g></defs>
 <path stroke="#fff" opacity=".3" d="M15 100V8H291V100M84 100V8M153 100V8M222 100V8"/>
 <use href="#parkcar" transform="translate(50 54)" color="#4286fb"/><use href="#parkcar" transform="translate(188 54)" color="#ecf6ff"/><use href="#parkcar" transform="translate(256 54)" color="#93a9c1"/>
 <path stroke="#baff38" stroke-width="3" d="M159 26V12h14M216 26V12h-14M159 82v14h14M216 82v14h-14"/>
 </svg>`;
function home(){
 if(items.length){report();return}
 page('home','Estacionamento',`<section class="lotHero welcome">${cover}
 <h2>Conte os carros e some a FIPE</h2>
 <p>Enquadre uma fileira por vez. Confira os carros antes de incluir na conta.</p>
 ${btn('cam','Abrir câmera','lime') }
 <div class="pair">${btn('photos','Galeria','glass')}${btn('example','Testar 6 carros','glass')}</div></section>
 <div class="lotBlock"><h2>Começar sem foto</h2><p>Escolha dois veículos do catálogo para comparar o custo por km e as fichas.</p>${btn('add','+ Incluir veículo','soft')}</div>
 ${note('As imagens ficam no aparelho. Ao compartilhar, o app desfoca a foto inteira para proteger rostos e placas.')}
 ${status()}`,'close');
}
function extremes(s){
 if(s.priced<2)return note('São necessárias pelo menos duas cotações de veículos diferentes para comparar os extremos.');
 const render=(label,rows)=>`<div><small>${label}</small><b>${rows.length?rows.map(r=>'Nº '+r.id+' · '+esc(r.name)).join(' e '):'Faixas se sobrepõem'}</b>${rows.length?show(rows[0].range):'Sem vencedor único'}</div>`;
 return `<div class="edges">${render(s.low.length>1?'Menor preço · empate':'Mais barato',s.low)}${render(s.high.length>1?'Maior preço · empate':'Mais caro',s.high)}</div>`;
}
function report(snapshot){
 const entries=snapshot?snapshot.entries:items.map(describe);
 const s=summarize(entries),ref=snapshot?snapshot.reference:data.reference;
 const lines=entries.map((r,i)=>`<${snapshot?'div':'button'} class="lotRow" ${snapshot?'':'data-do="edit-'+r.id+'"'}><i>${r.id}</i>${snapshot?'':image(items[i])}<span><b>${esc(r.name)}</b><small>${esc(r.version)}</small><strong>${r.range?show(r.range):'Sem preço · fora da soma'}</strong></span>${snapshot?'':more}</${snapshot?'div':'button'}>`).join('');
 page(snapshot?'past':'home',snapshot?'Contagem salva':'Estacionamento',`
 <section class="lotHero">
 <div class="lotLead"><b>${txt(s.count,'veículo','veículos')}</b><span>${esc(ref)}</span></div>
 <small>${s.sum?'Soma dos preços disponíveis':'Total FIPE'}</small>
 <h2 class="bigPrice">${show(s.sum)}</h2>
 <p>${s.priced} na soma · ${s.missing} sem preço, fora da soma</p>
 ${snapshot?note(fmtDate(snapshot.when)):`<div class="pair">${btn('scan','+ Outra imagem','glass')}${btn('compare','Comparar dois','lime',s.count<2)}</div>`}
 </section>
 <section class="lotBlock"><h2>Entre os carros com preço</h2>${extremes(s)}
 ${note('Somamos os mínimos e os máximos separadamente. '+(s.partial?txt(s.partial,'carro tem versões sem preço.','carros têm versões sem preço.')+' ':'')+'Confirme o ano e a versão para refinar a conta.')}</section>
 <section class="lotBlock"><h2>Tipos de motor</h2><div class="kinds">${Object.entries(s.kinds).map(([key,n])=>`<div><span>${typeNames[key]}</span><meter min="0" max="${s.count}" value="${n}"></meter><b>${n}</b></div>`).join('')}</div></section>
 <section class="lotBlock"><h2>Veículos contados</h2>${snapshot?'':note('Toque para corrigir o modelo, escolher a versão ou retirar uma repetição.') }${lines}${snapshot?'':btn('add','+ Incluir manualmente')}</section>
 ${snapshot?btn('delete-'+snapshot.id,'Apagar esta contagem','danger'):`
 ${cam.hasPhoto()?btn('share','Compartilhar com foto desfocada'):''}
 <div class="pair">${btn('new','Nova contagem','plain')}${btn('history','Ver histórico','plain')}</div>${status()}`}`,snapshot?'history':'close');
}
function showHistory(){
 page('history','Histórico',`<section class="lotBlock"><h2>${history.length?'Contagens neste aparelho':'Histórico vazio'}</h2>
 ${history.map(s=>`<button class="lotRow" data-do="past-${s.id}"><span><b>${fmtDate(s.when)} · ${txt(s.entries.length,'carro','carros')}</b><small>${esc(s.reference)}</small><strong>${show(summarize(s.entries).sum)}</strong></span>${more}</button>`).join('')}
 ${status()}</section>${history.length?btn('clear','Apagar todo o histórico','danger'):''}`);
}

function asItem(t){
 const k=t.model||'';
 const i=catalog[k]?.versions.indexOf(t.version)??-1;
 return {k,year:'',pick:i>=0?'v'+i:''};
}
async function review(){
 const stamp=cam.token();
 const key=await cam.photoKey();
 if(stamp!==cam.token()||!cam.hasPhoto()||dialog.open||el('panel').open)return;
 sceneKey=key;
 // An identity belongs to one tracked object, never to a make or a model.
 const tracks=[...new Set(cam.list())];
 scene=tracks.filter(t=>!bound.has(t));
 if(!scene.length&&items.length){home();return}
 if(key&&seenShots.has(key)&&items.length){
  scene.forEach(t=>bound.set(t,0));scene=[];
  page('duplicate','Imagem repetida','<section class="lotBlock"><h2>Esta imagem já foi conferida</h2><p>A contagem continua com '+txt(items.length,'veículo','veículos')+'. Se faltou algum, você pode incluí-lo manualmente.</p>'+btn('home','Ver contagem','solid')+btn('add','Incluir veículo','plain')+'</section>');
  return;
 }
 if(!scene.length){page('empty','Estacionamento',`<section class="lotBlock"><h2>Nenhum veículo detectado</h2><p>Tente uma foto com mais luz ou inclua os veículos que você vê.</p>${btn('add','+ Incluir veículo')}${btn('scan','Tentar outra imagem','plain')}</section>`);return}
 const options=items.map(r=>[r.id,'Já contei · nº '+r.id+' '+rowName(r)]);
 const cards=scene.map((t,i)=>{
  const r=asItem(t),d=describe(r);
  return `<div class="checkRow"><div class="lotRow"><i>${t.id}</i><canvas width="148" height="108" class="crop" aria-label="Recorte local do veículo"></canvas><span><b>${esc(d.name)}</b><small>${d.range?show(d.range):'Sem preço · fora da soma'}</small></span></div>
  ${pick('accept'+i,[...(items.length?[['','Escolha uma opção']]:[]),['new','Contar como novo'],...options,['skip','Ignorar esta marcação']],items.length?'':'new','Carro '+t.id)}</div>`;
 }).join('');
 page('review','Conferir veículos',`<section class="lotBlock"><h2>${txt(scene.length,'marcação','marcações')} nesta imagem</h2><p>${items.length?'Verifique se algum carro já entrou na conta. Use o número dele na lista anterior.':'Confira os números da imagem. Ignore marcações repetidas ou incorretas. Você pode ajustar o modelo depois.'}</p>
 ${cards}</section><div class="confirmRow">${btn('accept','Confirmar contagem','solid',!!items.length)}${btn('close','Ver imagem','plain')}</div>`,items.length?'home':'close');
 // Preview only the current frame in memory. No file or network request.
 body.querySelectorAll('.crop').forEach((cv,i)=>{
  const {x,y,w,h}=scene[i].raw,img=cam.canvas;
  const sw=w*img.width,sh=h*img.height;
  const factor=Math.min(cv.width/sw,cv.height/sh),cw=sw*factor,ch=sh*factor;
  cv.getContext('2d').drawImage(img,(x-w/2)*img.width,(y-h/2)*img.height,sw,sh,(cv.width-cw)/2,(cv.height-ch)/2,cw,ch);
 });
}
function accept(){
 if(mode!=='review'||scene.some((_,i)=>!el('accept'+i)?.value))return;
 scene.forEach((t,i)=>{
  if(bound.has(t))return;
  const choice=el('accept'+i).value;
  if(choice==='new'){
   const id=++serial;items.push({id,...asItem(t)});bound.set(t,id);
  }else bound.set(t,choice==='skip'?0:+choice);
 });
 if(sceneKey&&scene.some(t=>bound.get(t)))seenShots.add(sceneKey);
 scene=[];save();home();
}
function edit(r,from){
 draft={...r,from};
 editor();
}
function editor(){
 const r=draft,full=catalog[r.k]?.versions||[],pbe=data.vehicles[r.k]||[];
 const list=full.length?full:pbe;
 const years=unique(list.map(v=>full.length?v.year:v.pbe).filter(Boolean)).sort((a,b)=>b-a);
 const choices=list.flatMap((v,i)=>{
  const yr=full.length?v.year:v.pbe;
  if(r.year&&String(yr)!==r.year)return [];
  return [[(full.length?'v':'p')+i,(!r.year&&yr?(full.length?'':'PBE ')+yr+' · ':'')+v.version+(v.code?' · FIPE':'')]];
 });
 const result=describe(r),single=r.pick?rows(r)[0]:null;
 page('edit',r.id?'Veículo nº '+r.id:'Incluir veículo',`<section class="lotBlock edit">
 ${pick('model',[['','Modelo não identificado'],...names.map(k=>[k,carName(k)])],r.k,'Marca e modelo')}
 ${years.length?pick('my',[['','Todos'],...years.map(y=>[y,y])],r.year,full.length?'Ano-modelo':'Edição do Inmetro'):''}
 ${choices.length?pick('trim',[['','Versão a confirmar'],...choices],r.pick,'Versão'):''}
 ${!full.length&&pbe.length?note('A edição do Inmetro não confirma o ano-modelo.'):''}
 <div class="sumSmall"><b>${typeNames[result.kind]}</b><strong>${result.range?show(result.range):'Sem preço · fora da soma'}</strong>${note(esc(data.reference)+(single?.code?' · '+esc(single.code):''))}</div>
 ${btn('apply',r.id?'Salvar alterações':'Incluir na contagem','solid')}
 ${r.id?btn('remove','Retirar da contagem','danger'):note('Inclua veículos distintos, mesmo se forem do mesmo modelo.')}</section>`,r.from);
}
function updateItem(){
 const {id,k,year,pick:version,from}=draft;
 const r={id:id||++serial,k,year,pick:version};
 if(!id)items.push(r);
 else{
  items=items.map(a=>a.id===id?r:a);
  for(const t of cam.list())if(bound.get(t)===id){
   t.manual=true;t.model=k||null;t.unknown=!k;t.choices=null;
   t.version=version.startsWith('v')?rows(r)[0]:null;
  }
  cam.redraw();
 }
 delete selectedFuel[r.id];delete custom[r.id];
 save();if(from==='compare')compare();else home();
}
function fuelOptions(list){
 const set=new Set();
 for(const v of list){
  if(v.fuel==='F'||v.fuel==='G')set.add('G');
  if(v.fuel==='F'||v.fuel==='EHR')set.add('A');
  if(v.fuel==='D')set.add('D');
  if(v.kind==='EV'||v.kind==='PHEV')set.add('E');
 }
 return [...set];
}
const field=(id,value,label)=>`<label>${label}<input type="text" inputmode="decimal" autocomplete="off" placeholder="Informe" id="${id}" value="${esc(value??'')}"></label>`;
function compare(){
 if(items.length<2){home();return}
 if(!items.some(r=>r.id===pair[0]))pair[0]=items[0].id;
 if(!items.some(r=>r.id===pair[1])||pair[0]===pair[1])pair[1]=items.find(r=>r.id!==pair[0]).id;
 const chosen=pair.map(id=>items.find(r=>r.id===id));
 const options=items.map(r=>[r.id,r.id+' · '+(r.k?rowName(r).split(' ').slice(1).join(' ')||rowName(r):'Sem modelo')]);
 const selectors=chosen.map((r,i)=>{
  const list=rows(r),fuels=fuelOptions(list),d=describe(r);
  if(!fuels.includes(selectedFuel[r.id]))selectedFuel[r.id]=fuels[0];
  return `<div class="side">${image(r)}${pick('side'+i,options,r.id,'Carro '+(i?'B':'A'))}<small><b>${esc(d.name)}</b><br>${esc(d.version)}</small>
  ${btn('edit-'+r.id,'Ajustar versão','plain')}
  ${fuels.length?pick('fuel'+i,fuels.map(x=>[x,x==='E'?'Elétrica':fuelNames[x]]),selectedFuel[r.id],'Energia ou combustível'):note('Sem consumo cadastrado')}
  </div>`;
 }).join('');
 const meters=chosen.map((r,i)=>selectedFuel[r.id]==='E'?field('kwh'+i,custom[r.id],'Nº '+r.id+' · consumo medido em kWh/100 km'):'').join('');
 const electricOnly=chosen.every(r=>selectedFuel[r.id]==='E');
 const inputs=unique(chosen.map(r=>selectedFuel[r.id]).filter(Boolean)).map(f=>field('tariff'+f,prices[f],fuelNames[f]+' · R$/'+(f==='E'?'kWh':'L'))).join('');
 page('compare','Comparar dois',`<div class="lotBlock"><div class="pair halves">${selectors}</div>
 ${electricOnly?'':pick('route',[[0,'Cidade'],[1,'Estrada']],route,'Trajeto com combustível')}
 <div class="pair halves tariffs">${inputs}</div>
 ${meters?'<details class="meterInput" '+(chosen.some(r=>custom[r.id]||selectedFuel[r.id]==='E'&&!rows(r).some(v=>v.energy))?'open':'')+'><summary>Informar consumo elétrico medido</summary>'+meters+'</details>':''}
 <div id="calc" aria-live="polite"></div>
 </div><section class="lotBlock"><h2>Como calculamos</h2>
 ${note('Combustível por km = preço por litro ÷ km/l. Energia por km = tarifa por kWh × kWh/100 km ÷ 100. Para converter MJ/km do Inmetro em kWh/km, dividimos por 3,6. Você pode informar o consumo medido na tomada para incluir perdas.')}
 ${note('Nos plug-in, compare um modo de cada vez. O alcance elétrico segue o Inmetro. A autonomia total da BYD segue o ciclo NEDC e já inclui a carga. Não somamos esses números.')}
 ${note('Os valores consideram as versões compatíveis com a fonte escolhida. A autonomia com ≈ estima km/l × litros do tanque. As faixas usam apenas as versões com dados. Valores por km incluem só o combustível ou a energia.')}
 ${note(esc(data.reference)+' · Consumo e autonomia conforme a ficha do veículo.')}</section>`,'home',mode==='compare');
 calculate();
}
function calculate(){
 const values=pair.map(id=>{
  const r=items.find(r=>r.id===id),d=describe(r),f=selectedFuel[id];
  const list=rows(r),use=list.filter(v=>fuelOptions([v]).includes(f));
  const price=parsePrice(prices[f]),manual=f==='E'&&String(custom[id]||'').trim()!=='';
  const override=manual?parsePrice(custom[id]):null;
  const invalid=manual&&!(override>0);
  const calc=running(use,f,route,invalid?null:price,override);
  const kw=f==='E',unit=kw?' kWh/100 km':' km/l';
  const compatible=use.length?use:list;
  const powers=unique(compatible.map(v=>v.power).filter(Boolean));
  const kinds=unique(compatible.map(v=>v.kind));
  const total=interval(use.map(v=>f==='A'?v.totalEth:v.total));
  const distance=calc.autonomy?(kw?'':'≈ ')+show(calc.autonomy,n=>num(n))+' km'+(kw?' elétricos':''):total?'':'Indisponível';
  const unitCost=calc.cost?show(calc.cost,n=>'R$ '+n.toLocaleString('pt-BR',{minimumFractionDigits:3,maximumFractionDigits:3})):(invalid?'Consumo inválido':price==null&&String(prices[f]||'').trim()?'Preço inválido':!calc.consumption?'Sem consumo':price==null?'Informe o preço':'Indisponível');
  return [unitCost,show(quote(compatible,data.prices).range),typeNames[kinds.length===1?kinds[0]:d.kind],powers.length===1&&compatible.every(v=>v.power)?powers[0]:powers.length?'Escolha a versão':'Indisponível',
    distance+(total?(distance?' · ':'')+'Até '+show(total,n=>num(n))+' km no total (NEDC)':''),
    invalid?'Consumo inválido':calc.consumption?show(calc.consumption,n=>num(n,2))+unit+(manual?' · informado':kw?' · Inmetro':''):'Indisponível'];
 });
 el('calc').innerHTML='<div class="pair legend">'+pair.map(id=>'<strong>Nº '+id+' · '+esc(rowName(items.find(r=>r.id===id)))+'</strong>').join('')+'</div>'+['Custo por km','Preço FIPE','Motor','Potência','Autonomia','Consumo'].map((title,j)=>`<div class="metric"><small>${title}</small><div class="pair"><b>${esc(values[0][j])}</b><b>${esc(values[1][j])}</b></div></div>`).join('');
}

function resetLot(){
 seenShots.clear();sceneKey=null;items=[];serial=0;lotId=null;pair=[];scene=[];custom={};prices={};selectedFuel={};bound=new WeakMap();
 cam.badge(0);
}
function ask(title,message,action,back){
 page('confirm',title,`<section class="lotBlock"><p>${message}</p>${btn(action,'Confirmar','danger')}${btn(back,'Cancelar')}</section>`,back);
}
async function share(){
 const summary=summarize(items.map(describe));
 page('share','Prévia protegida',`<section class="lotBlock"><p id="secure">Desfocando a imagem no aparelho…</p></section>`);
 try{
  const file=await sanitized(cam.canvas,txt(summary.count,'veículo','veículos')+' · '+summary.missing+' sem preço',show(summary.sum),data.reference);
  if(!dialog.open||mode!=='share')return;
  const payload={files:[file]};
  const canShare=!!navigator.share&&navigator.canShare?.(payload);
  exportURL=URL.createObjectURL(file);
  el('secure').parentElement.innerHTML=`<img class="privateImage" src="${exportURL}" alt="Prévia do resumo sobre fundo desfocado"><p>Para proteger rostos e placas, a foto inteira foi desfocada. Confira o resumo antes de compartilhar. Só esta cópia sai do aplicativo se você decidir enviá-la.</p>
  ${canShare?'<button id="sendSafe" class="solid">Compartilhar cópia</button>':note('Para compartilhar neste navegador, baixe a cópia protegida.')}
  <a class="soft" download="autolente-resumo.jpg" href="${exportURL}">Baixar cópia protegida</a><small id="shareError"></small>`;
  if(canShare)el('sendSafe').onclick=async()=>{
   try{await navigator.share(payload)}catch(e){if(e.name!=='AbortError'&&el('shareError'))el('shareError').textContent='Compartilhamento indisponível. Baixe a cópia protegida.'}
  };
 }catch{if(el('secure'))el('secure').textContent='Não foi possível proteger a foto. Compartilhamento bloqueado.'}
}
function scan(){
 page('scan','Outra imagem',`<section class="lotBlock"><h2>Continue a contagem</h2><p>Depois que a IA localizar os carros, indique quais já entraram na soma.</p>${btn('cam','Abrir câmera','solid')}${btn('photos','Escolher da galeria')}${btn('example','Testar 6 carros','plain')}</section>`);
}
function waitForScan(){
 const stamp=cam.token();
 clearTimeout(timer);
 function check(){
  if(stamp!==cam.token()||!cam.hasPhoto()||el('panel').open||dialog.open)return;
  if(!data||cam.pending()){timer=setTimeout(check,150);return}
  review();
 }
 timer=setTimeout(check,240);
}
function exit(){
 dialog.close();if(exportURL){URL.revokeObjectURL(exportURL);exportURL=null}
}
function action(cmd){
 const [what,n]=cmd.split('-');
 switch(what){
 case 'close':exit();break;
 case 'home':home();break;
 case 'cam':case 'photos':case 'example':
  exit();armed=true;cam.source(what);break;
 case 'scan':scan();break;
 case 'accept':accept();break;
 case 'compare':compare();break;
 case 'edit':edit(items.find(r=>r.id===+n),mode==='compare'?'compare':'home');break;
 case 'add':edit({k:'',year:'',pick:''},'home');break;
 case 'apply':updateItem();break;
 case 'remove':items=items.filter(r=>r.id!==draft.id);save();if(!items.length)resetLot();home();break;
 case 'history':showHistory();break;
 case 'past':historyEntry=history.find(s=>s.id===+n);report(historyEntry);break;
 case 'new':ask('Nova contagem','A contagem atual ficará no histórico deste navegador. Começar outra?','fresh','home');break;
 case 'fresh':resetLot();cam.clear();home();break;
 case 'delete':ask('Apagar contagem','Excluir esta contagem deste navegador? Se estiver aberta, a lista também será limpa.','erase-'+n,'past-'+n);break;
 case 'clear':ask('Apagar histórico','Todas as contagens, inclusive a atual, serão apagadas deste navegador. Esta ação não pode ser desfeita.','erase','history');break;
 case 'erase':
  history=n?history.filter(s=>s.id!==+n):[];
  if(!n||lotId===+n){resetLot();cam.clear()}
  try{if(history.length)localStorage.setItem(historyKey,JSON.stringify(history));else localStorage.removeItem(historyKey);saved=true}
  catch{saved=false;load();if(!saved){page('error','Histórico',note('Não foi possível confirmar a exclusão. Verifique as permissões de armazenamento do navegador.'));break}}
  showHistory();break;
 case 'share':share();break;
 }
}
body.onclick=e=>{
 const button=e.target.closest('button[data-do]');
 if(button&&!button.disabled)action(button.dataset.do);
};
body.onchange=e=>{
 const {id,value}=e.target;
 if(mode==='review'){
  body.querySelector('[data-do="accept"]').disabled=scene.some((_,i)=>!el('accept'+i).value);
 }else if(mode==='edit'){
  if(id==='model'){draft.k=value;draft.year='';draft.pick=''}
  if(id==='my'){draft.year=value;draft.pick=''}
  if(id==='trim')draft.pick=value;
  editor();
 }else if(mode==='compare'&&e.target.tagName==='SELECT'){
  const i=+id.slice(-1);
  if(id.startsWith('side')){
   if(pair[1-i]===+value)pair.reverse();else pair[i]=+value;
  }else if(id.startsWith('fuel'))selectedFuel[pair[i]]=value;
  else if(id==='route')route=+value;
  compare();
 }
};
body.oninput=e=>{
 const {id,value}=e.target;
 if(mode!=='compare'||e.target.tagName!=='INPUT')return;
 if(id.startsWith('tariff'))prices[id.slice(-1)]=value;
 if(id.startsWith('kwh'))custom[pair[+id.slice(-1)]]=value;
 calculate();
};
dialog.onclose=()=>{if(!dialog.open){if(exportURL)URL.revokeObjectURL(exportURL);exportURL=null;body.replaceChildren()}};
dialog.oncancel=e=>{e.preventDefault();action(body.querySelector('.return')?.dataset.do||'close')};
export function parking(adapter){
 cam=adapter;load();
 window.addEventListener('storage',e=>{
  if(e.key!==historyKey&&e.key!==null)return;
  load();
  if(lotId&&!history.some(s=>s.id===lotId)){resetLot();cam.clear()}
  if(dialog.open){if(mode==='history'||mode==='past')showHistory();else home()}
 });
 const ready=parkingData().then(d=>{data=d});
 el('lotOpen').onclick=async()=>{
  clearTimeout(timer);armed=false;
  if(cam.live()){if(!cam.freeze())return}
  await ready;
  if(cam.hasPhoto()){
   if(cam.pending()){waitForScan();return}
   review();
  }else home();
 };
 if(new URLSearchParams(location.search).get('modo')==='estacionamento')ready.then(home);
 return {
  frozen(){if(armed){armed=false;waitForScan()}},
  active:()=>armed,
  refresh(t){
   const id=bound.get(t),record=items.find(r=>r.id===id);
   if(record&&data){Object.assign(record,asItem(t));save()}
  }
 };
}

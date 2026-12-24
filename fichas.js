import {catalog,esc} from './explore.js?v=7';
const site='https://veiculos.fipe.org.br/';
const link=(href,t)=>'<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(t)+'</a>';
const official=link(site,'Consultar no site da FIPE');
const money=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const month=m=>new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T12:00Z'));
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const key=v=>v.code+'_'+v.year;
const all=Object.values(catalog).flatMap(m=>m.versions).filter(v=>v.code);
const ids=new Set(all.map(key));
const fuels={F:'Flex · gasolina e etanol',D:'Diesel',G:'Gasolina',E:'Eletricidade',EHR:'Etanol'};
const types={EV:'Elétrico',ICE:'Combustão',PHEV:'Híbrido plug-in',HEV:'Híbrido convencional',MHEV:'Híbrido leve',HY:'Híbrido · subtipo não confirmado',ND:'Propulsão não informada'};
const info={HEV:'A bateria se recarrega durante a condução.',MHEV:'O sistema elétrico auxilia o motor a combustão.',PHEV:'Pode ser recarregado na tomada.',EV:'Funciona só com a bateria.'};
const byId=id=>document.getElementById(id);
const unique=arr=>[...new Set(arr)];
const box=(title,id,items,placeholder)=>'<label for="'+id+'">'+title+'</label><div class="select"><select id="'+id+'">'+(placeholder?'<option value="">'+placeholder+'</option>':'')+items.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select><svg><use href="assets/icons.svg#chevron-down"/></svg></div>';
export function validate(d){
 if(!d||!/^20[0-9]{2}-(0[1-9]|1[012])$/.test(d.month)||!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(d.checked)||d.checked>today()||d.month!==d.checked.slice(0,7)||new Date(d.checked+'T12:00Z').toISOString().slice(0,10)!==d.checked||Object.keys(d.prices).length!==ids.size)throw Error();
 for(const k of ids){
  const a=d.prices[k];
  if(!Array.isArray(a)||a.length!==2||!Number.isFinite(a[0])||a[0]<=0||a[0]>100000000||typeof a[1]!=='string'||!/^[a-z0-9]{5,50}$/i.test(a[1]))throw Error();
 }
 if(new Set(Object.values(d.prices).map(a=>a[1])).size!==ids.size)throw Error();
 return d;
}
let server=null,local=null;
const slot='autolente:fipe3';
const current=()=>local&&(!server||local.month>=server.month)?local:server;
try{local=validate(JSON.parse(localStorage.getItem(slot)))}catch{}
async function reload(){
 try{
  const resp=await fetch('precos.json',{cache:'no-store'});
  if(resp.ok)server=validate(await resp.json());
 }catch{}
}
let fetchedOn=today(),ready=reload();
function updateIfNeeded(){
 if(fetchedOn!==today()){
  fetchedOn=today();ready=reload();
 }
}
let pbePromise;
const pbe=()=>pbePromise??=fetch('inmetro.json?v=7').then(r=>r.json()).catch(()=>{pbePromise=null;return null});
const refs=(v,d)=>v.link||d?.sources[v.pbe]+'#page='+v.page;
const n=x=>x.toLocaleString('pt-BR',{maximumFractionDigits:2});
function tech(v,d){
 let fuel=fuels[v.fuel];
 let hybrid=['HEV','HY','MHEV','PHEV'].includes(v.kind);
 let ev=v.kind==='EV';
 let only=v.electric?v.electric+' km':v.kind==='ICE'?'Não se aplica':v.kind==='MHEV'?'Sem alcance independente':'Não informada';
 let total=ev&&v.electric?v.electric+' km':v.total?'Até '+n(v.total)+' km':'Não informada';
 let explanation=v.total?'Com gasolina e carga completa'+(v.totalEth?' · até '+n(v.totalEth)+' km com etanol':'')+'. Ciclo NEDC da BYD. Não some a distância elétrica.':ev?'Uma carga completa no ciclo do Inmetro.':'';
 let calc='',eff='';
 if(!ev){
  for(const [label,pair] of [[v.fuel==='D'?'Diesel':'Gasolina',v.liquid],['Etanol',v.ethanol]]){
   if(!pair)continue;
   eff+='<tr><th scope="row">'+label+'</th><td>'+n(pair[0])+'</td><td>'+n(pair[1])+'</td></tr>';
   if(v.tank && v.kind!=='PHEV')calc+='<div class="kmLine"><strong>'+label+'</strong><span>≈ '+n(Math.round((pair[0]*10)*v.tank/10))+' km na cidade<br>≈ '+n(Math.round((pair[1]*10)*v.tank/10))+' km na estrada</span></div>';
  }
 }
 if(calc){total='Estimativa';explanation='Consumo em km/l × '+v.tank+' litros de tanque cheio. O alcance real varia com o uso.'}
 else if(!ev&&!v.total)explanation=v.kind==='PHEV'?'Não há alcance combinado confirmado. Não somamos os ciclos.':!v.tank?'Capacidade do tanque não confirmada para esta versão.':'Consumo não confirmado.';
 return '<article class="technical"><div class="motor"><b>'+types[v.kind]+'</b><span>'+fuel+(hybrid?' + eletricidade':'')+'</span><small>'+(v.fuel==='E'?'Flex não se aplica':v.fuel==='F'?'Aceita os dois combustíveis':'Não é flex')+(v.engine?' · '+esc(v.engine):'')+'</small></div>'+
 '<dl class="moreSpecs">'+
 [['Potência',v.power],...(!ev?[['Tanque',v.tank?v.tank+' L':null]]:[]),
 ...((ev||hybrid)?[['Bateria',v.battery],['Recarga',v.charge||(['HEV','MHEV'].includes(v.kind)?'Durante a condução, sem tomada':null)]]:[])].map(([field,val])=>'<div><dt>'+field+'</dt><dd>'+esc(val||(field==='Tanque'?'Não informado':'Não informada'))+'</dd></div>').join('')+'</dl>'+
 (ev&&v.energy?'<p class="note">Consumo energético do Inmetro · '+n(v.energy)+' MJ/km</p>':'')+
 (v.charge?'<p class="note">Potência, bateria e recarga da ficha da BYD para a versão. Confirme no manual do seu ano, pois os equipamentos podem mudar. CA significa corrente alternada e CC, corrente contínua.</p>':'')+
 (info[v.kind]?'<p class="note">'+info[v.kind]+'</p>':'')+
 '<div class="mileage"><div>Autonomia elétrica<strong>'+only+'</strong></div><div>Autonomia total<strong>'+total+'</strong></div></div>'+calc+
 '<p class="note">'+(v.electric&&!ev?'Alcance elétrico pelo Inmetro. ':'')+explanation+'</p>'+
 (eff?'<table><caption>Consumo em km/l'+(v.kind==='PHEV'?' · com combustível':'')+'</caption><thead><tr><th>Combustível</th><th>Cidade</th><th>Estrada</th></tr></thead><tbody>'+eff+'</tbody></table>':'')+
 (!ev&&!v.tank&&eff&&!['HY','PHEV','ND'].includes(v.kind)?'<details><summary>Calcular com os litros do manual</summary><p class="note">Use a capacidade que aparece no manual desta versão.</p><label>Tanque em litros <input class="liters" type="text" inputmode="decimal" maxlength="6" placeholder="Litros" data-city="'+(v.liquid?.[0]||'')+'" data-route="'+(v.liquid?.[1]||'')+'" data-eth="'+(v.ethanol?.join(',')||'')+'" data-name="'+(v.fuel==='D'?'Diesel':'Gasolina')+'"></label><output></output></details>':'')+
 (v.note?'<p class="note">'+esc(v.note)+'</p>':'')+
 '<div class="evidence">'+(v.pbe?link(refs(v,d),'Inmetro '+v.pbe+' · p. '+v.page):'')+(v.doc?link(v.doc,v.docName):'')+(v.powerSource?link(v.powerSource,'Montadora · potência'):'')+'</div>'+
 (v.ref?'<details><summary>Registro do Inmetro</summary><p class="note">'+esc(v.ref)+'</p></details>':'')+'</article>';
}
function quoteURL(v,d,auth){
 const brand={'GM - Chevrolet':'gm-chevrolet','VW - VolksWagen':'vw-volkswagen',Fiat:'fiat',BYD:'byd',Jeep:'jeep',Toyota:'toyota',Hyundai:'hyundai'}[v.fipeBrand];
 const flag={'Elétrico':'e','Híbrido':'h',Flex:'f'}[v.fipeFuel];
 return 'https://veiculos.fipe.org.br?carro/'+brand+'/'+d.month.split('-').reverse().join('-')+'/'+v.code+'/'+v.year+'/'+flag+'/'+auth;
}
function showPrices(choices,selected){
 const data=current();
 const priced=choices.filter(v=>v.code&&data?.prices[key(v)]);
 let html='';
 if(!priced.length){
  html='<b>Preço FIPE indisponível</b><small>'+(selected?.code?'Código '+selected.code:'Código e mês sem confirmação para esta seleção.')+'</small>';
 }else{
  const m=month(data.month),stale=data.month<today().slice(0,7);
  const label=data===local?'Arquivo importado · confira na FIPE':'Tabela FIPE';
  html='<span>'+label+' · '+m+'</span>';
  const values=priced.map(v=>data.prices[key(v)][0]);
  if(selected){
   const [price,auth]=data.prices[key(selected)];
   html+='<strong>'+money(price)+'</strong><b>Código FIPE '+selected.code+'</b><small>'+esc(selected.fipeBrand)+' · '+esc(selected.fipeName)+' · '+selected.year+' '+selected.fipeFuel+'</small>'+
    '<small>Consulta de '+data.checked.split('-').reverse().join('/')+' · Autenticação '+esc(auth)+'</small>'+link(quoteURL(selected,data,auth),'Abrir esta cotação na FIPE');
  }else{
   html+='<strong>'+money(Math.min(...values))+(values.length>1?' a '+money(Math.max(...values)):'')+'</strong>'+
    '<small>'+(values.length===1?'Uma cotação disponível.':'Faixa de '+values.length+' cotações disponíveis.')+' Escolha o ano e a versão para ver o código.'+(choices.length>priced.length?' Há versões sem cotação.':'')+'</small>'+
    '<details><summary>Ver valores e códigos</summary>'+priced.map((v,i)=>'<div class="quoteRow"><span>'+v.year+' · '+esc(v.version)+'<br>'+v.code+'</span><b>'+money(values[i])+'</b></div>').join('')+'</details>';
  }
  if(stale)html+='<small class="alert">Referência anterior. O preço deste mês ainda não foi confirmado.</small>';
 }
 return '<div class="valueCard">'+html+(selected?.code&&priced.length?'<details><summary>Como conferir pelo código</summary><small>Se o link não abrir a cotação, vá a Carros e Utilitários Pequenos, escolha Pesquisa por código Fipe, selecione o mês acima e digite o código e o ano-modelo.</small>'+official+'</details>':official)+'</div>';
}
function setEdition(root,list,d){
 const years=unique(list.map(v=>v.pbe));
 root.innerHTML='<p class="note">Selecione a edição em que o carro foi testado. O ano da tabela pode ser diferente do ano-modelo. Confira o motor e o câmbio na etiqueta do carro.</p>'+
 box('Edição do Inmetro','pbeYear',years.map(y=>[y,y]))+'<div id="pbeOptions"></div><div id="pbeDetails"></div>';
 const change=()=>{
  const subset=list.filter(v=>v.pbe===Number(byId('pbeYear').value));
  byId('pbeOptions').innerHTML=box('Versão na tabela','pbeCar',subset.map((v,i)=>[i,v.version+' · '+fuels[v.fuel]]),'Escolha a versão');
  byId('pbeDetails').innerHTML='';
  byId('pbeCar').onchange=e=>{
   const v=subset[e.target.value];
   byId('pbeDetails').innerHTML=v?'<b>'+esc(v.version)+'</b>'+tech(v,d):'';
  };
 };
 byId('pbeYear').onchange=change;change();
}
document.addEventListener('input',e=>{
 const el=e.target;
 if(!el.matches('.liters'))return;
 const {city,route,eth,name}=el.dataset,tank=Number(el.value.trim().replace(',','.'));
 const field=el.closest('details').querySelector('output');
 if(!el.value){field.textContent='';return}
 if(!/^[0-9]{1,3}([.,][0-9]{1,2})?$/.test(el.value.trim())||tank<=0||tank>300){field.textContent='Confira os litros no manual.';return}
 const result=(fuel,x,y)=>fuel+' · '+Math.round(x*tank+1e-8)+' km na cidade e '+Math.round(y*tank+1e-8)+' km na estrada.';
 field.textContent='Estimativa com '+n(tank)+' L informados por você. '+(city?result(name,city,route):'')+(eth?' '+result('Etanol',...eth.split(',')):'');
});
export async function ficha(k,{selected,onSelect}={}){
 const parent=byId('ficha'),list=catalog[k]?.versions||[];
 updateIfNeeded();
 const dPromise=pbe();
 await ready;
 if(!parent?.isConnected)return;
 const years=unique(list.map(v=>v.year)).sort((a,b)=>b-a);
 const hasMY=years.some(Boolean);
 parent.innerHTML=(list.length?'<p class="note">'+(hasMY?'Confirme o ano-modelo no documento e a versão na nota fiscal.':'A ficha da montadora não especifica o ano-modelo. Confira o nome completo da versão.')+'</p>'+
 '<div class="filters">'+(hasMY?box('Ano-modelo','modelYear',years.map(y=>[y,y]),'Todos os anos'):'')+'<div id="fuelBox"></div></div><div id="versionBox"></div>':'')+'<div id="valuation"></div><div id="vehicleTech"></div><div id="extraPbe"></div>';
 const draw=()=>{
  if(!parent.isConnected)return;
  const yr=byId('modelYear')?.value;
  const set=list.filter(v=>!yr||v.year===Number(yr));
  const f=unique(set.map(v=>v.fuel));
  if(list.length)byId('fuelBox').innerHTML=box('Combustível','fuel',f.map(x=>[x,fuels[x]]),f.length>1?'Todos':'');
  const change=()=>{
   const group=set.filter(v=>!byId('fuel')?.value||v.fuel===byId('fuel').value);
   if(list.length)byId('versionBox').innerHTML=box('Versão','version',group.map((v,i)=>[i,(v.year&&!yr?v.year+' · ':'')+v.version+(v.code?' · FIPE':'')]),'Não sei a versão');
   const render=()=>{
    const v=group[byId('version')?.value];
    onSelect?.(v);
    byId('valuation').innerHTML=showPrices(v?[v]:group,v);
    const labels=unique(group.map(r=>types[r.kind]+' · '+fuels[r.fuel]));
    byId('vehicleTech').innerHTML=v?tech(v):group.length?'<div class="preTech">'+labels.map(esc).join('<br>')+'<small>Selecione a versão para conferir a autonomia.</small></div>':'';
   };
   if(list.length)byId('version').onchange=render;
   render();
  };
  if(list.length)byId('fuel').onchange=change;
  change();
 };
 if(hasMY)byId('modelYear').onchange=draw;
 draw();
 if(selected&&list.includes(selected)){
  if(selected.year){byId('modelYear').value=selected.year;draw()}
  const group=list.filter(v=>v.year===selected.year);
  byId('version').value=String(group.indexOf(selected));
  byId('version').onchange();
 }
 const d=await dPromise;
 if(!parent.isConnected)return;
 const extra=byId('extraPbe'),p=d?.vehicles[k];
 if(!list.length)byId('valuation').innerHTML='<p class="note">Preço sem confirmação nesta base. Procure pela marca, modelo, versão e ano no site da FIPE.</p><div class="evidence">'+official+'</div><p class="note">A edição do Inmetro não confirma o ano-modelo. Potência, tanque e dados de bateria dependem da versão e podem faltar.</p>';
 if(p?.length){
  extra.innerHTML='<details '+(!list.length?'open':'')+'><summary>Consultar versões no Inmetro</summary><div id="variants"></div></details>';
  setEdition(byId('variants'),p,d);
 }else if(!list.length)extra.innerHTML='<p class="note">Motor, combustível e autonomia indisponíveis para esta linha.</p>';
}
export async function priceSettings(){
 updateIfNeeded();await ready;
 const mount=byId('monthly');
 if(!mount)return;
 const data=current();
 mount.innerHTML='<details><summary>Atualização da FIPE'+(data?' · '+month(data.month):'')+'</summary><p class="note">A consulta mensal cobre '+ids.size+' combinações. Preços antigos mantêm a data original. Se você recebeu um arquivo de atualização, pode carregá-lo só neste aparelho. Use apenas o arquivo conferido do AutoLente.</p><input type="file" id="readPrice" accept=".json,application/json" hidden><button id="importPrice" class="support">Importar preços do mês</button>'+(local?'<button id="revert" class="support">Remover arquivo importado</button>':'')+'<div role="status" id="importStatus"></div>'+official+'</details>';
 byId('importPrice').onclick=()=>byId('readPrice').click();
 if(local)byId('revert').onclick=()=>{local=null;try{localStorage.removeItem(slot)}catch{}priceSettings()};
 byId('readPrice').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
   if(f.size>50000)throw Error();
   const d=validate(JSON.parse(await f.text()));
   if(d.month<today().slice(0,7)||server&&d.month>server.month&&[...ids].some(k=>server.prices[k][1]===d.prices[k][1]))throw Error();
   localStorage.setItem(slot,JSON.stringify(d));local=d;await priceSettings();
   mount.querySelector('details').open=true;
   byId('importStatus').textContent='Arquivo importado neste aparelho. Confira os valores na FIPE.';
  }catch{mount.querySelector('#importStatus').textContent='Não foi possível importar. Confira o mês, as 24 cotações e a permissão de armazenamento.'}
 };
}

// Compute the labels from the same filtered records as the detail view.
const labelsCache=new Map();
let pbeBank;
export function cardSummary(k,v){
 const data=current();
 const slot=[k,v?.version,v?.year,data?.month,data?.checked].join('/');
 if(labelsCache.has(slot))return labelsCache.get(slot);
 const list=v?[v]:catalog[k]?.versions||pbeBank?.[k]||[];
 const distinct=unique(list.map(r=>r.kind));
 const fuels=unique(list.map(r=>r.fuel));
 const power=distinct.length===1?types[distinct[0]]:'Vários motores';
 const liters=unique(list.map(r=>(r.engine||r.version).match(/\b[1-5]\.\d/)?.[0]));
 const size=catalog[k]&&distinct.length===1&&distinct[0]==='ICE'&&!liters.includes(undefined)?liters.sort().join(' / '):null;
 const motor=distinct[0]==='ND'&&distinct.length===1?'Motor a confirmar':list.length?(size||power)+(fuels.length===1?({F:' flex',D:' diesel',G:' a gasolina'}[fuels[0]]||''):''):'Motor a confirmar';
 const spread=(numbers,show)=>numbers.length?(Math.min(...numbers)===Math.max(...numbers)?show(numbers[0]):show(Math.min(...numbers))+'–'+show(Math.max(...numbers))):'';
 const prices=list.map(r=>r.code&&data?.prices[key(r)]?.[0]).filter(Boolean);
 const price=prices.length?'FIPE R$ '+spread(prices,n)+(data.month<today().slice(0,7)?' *':''):'FIPE indisponível';
 let km='Autonomia a confirmar';
 const elec=list.map(r=>r.electric).filter(Boolean);
 if(elec.length===list.length&&elec.length)km=spread(elec,n)+' km elétricos';
 else if(list.length){
  const a=list.filter(r=>r.tank&&r.liquid&&!r.total);
  if(a.length)km='≈ '+spread(a.map(r=>Math.round(r.tank*r.liquid[0]+1e-8)),n)+' km · cidade';
 }
 const summary={motor,km,price};
 labelsCache.set(slot,summary);
 return summary;
}
export async function priceMonth(){
 updateIfNeeded();await ready;
 pbeBank=(await pbe())?.vehicles;labelsCache.clear();
 const d=current();
 return d?'FIPE · '+month(d.month)+(d.month<today().slice(0,7)?' (anterior)':''):'FIPE indisponível';
}

// Keep the same verified edition and version records in both views.
export async function parkingData(){
 const reference=await priceMonth();
 return {prices:current()?.prices||{},reference,vehicles:pbeBank||{},types};
}

export async function plateBook(){
 updateIfNeeded();await ready;
 const d=current();
 return {month:d?.month,imported:!!local&&d===local,value:v=>v?.code&&d?.prices[key(v)]?.[0]};
}

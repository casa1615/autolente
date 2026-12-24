const $=s=>document.querySelector(s);
const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error(url);return r.json()};
export const [catalog,rank,refs,info]=await Promise.all(['catalog.json','ranking.json?v=7','fotos.json?v=7','visuais.json?v=7'].map(get));
export const carName=id=>rank.names[id]+(id==='song'?' (família)':'');
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link=(url,text)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(text)}</a>`;
const fmt=n=>n.toLocaleString('pt-BR');
const years=Object.keys(rank.sources).reverse();
const group=id=>id==='song'?['song','songplus','songpro']:[id];
const shots=id=>refs.filter(r=>group(id).includes(r.id));
const amount=(id,year)=>group(id).reduce((s,k)=>s+(rank.stats[k]?.[year]?.[0]||0),0);
const sum=id=>years.reduce((s,y)=>s+amount(id,y),0);
const plain=s=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
export const photo=r=>r?`<img loading="lazy" src="fotos/${r.img}.webp" alt="${esc(carName(r.id)+' · '+r.angle)}">`:'';
export const thumb=id=>shots(id).find(r=>r.angle==='diagonal frente')||shots(id)[0];
const distinct=a=>[...new Set(a)];
export function initRanking(result){
 let wide=false;
 const select=$('#year');
 select.innerHTML+=years.map(y=>`<option value="${y}">${y==='2026'?'Jan. a nov. de 2026':y}</option>`).join('');
 function render(){
  const y=select.value;
  const total=y==='total';
  const items=total?rank.order.slice(0,60):rank.annual[y];
  const number=id=>total?sum(id):rank.stats[id][y][0];
  $('#rankNote').textContent=(total?'Soma dos volumes publicados, incluindo anos fora dos 60 primeiros. Há lacunas nos boletins.':'Automóveis e comerciais leves de janeiro a '+(y==='2026'?'novembro':'dezembro')+' de '+y+'.')+' Toque no modelo para ver fotos e gerações.';
  $('#rankingList').innerHTML=items.slice(0,wide?60:6).map((id,i)=>`<button class="rankItem" data-id="${id}"><b>${i+1}º</b>${photo(thumb(id))}<span>${carName(id)}</span><strong>${fmt(number(id))}<i style="width:${100*number(id)/number(items[0])}%"></i></strong><svg><use href="assets/icons.svg#chevron-right"/></svg></button>`).join('');
  $('#expand').textContent=wide?'Mostrar só os 6 primeiros':'Ver os 60 modelos';
 }
 $('#rankingList').onclick=e=>{const b=e.target.closest('[data-id]');if(b)result(b.dataset.id,'Ranking · Fenabrave')};
 $('#expand').onclick=()=>{wide=!wide;render();if(!wide)$('#ranking').scrollIntoView()};
 select.onchange=render;
 $('#reports').innerHTML=years.map(y=>link(rank.sources[y]+'#page=7','Boletim '+y)).join('');
 render();
}
export function filterCars(q,fipeOnly){
 return Object.keys(rank.names).filter(id=>id!=='song'&&(!fipeOnly||catalog[id]?.versions.some(v=>v.code))&&plain(carName(id)).includes(plain(q))).sort((a,b)=>carName(a).localeCompare(carName(b),'pt-BR')).map(id=>{
  const list=shots(id);
  return `<button class="tile" data-car="${id}">${photo(thumb(id))}<span>${carName(id)}<small>${list.length} ${list.length===1?"foto":"fotos"} · ${distinct(list.map(r=>r.visual)).length} ${distinct(list.map(r=>r.visual)).length===1?"visual":"visuais"}${catalog[id]?.versions.some(v=>v.code)?' · FIPE':''}</small></span></button>`;
 }).join('')||'<p>Nenhum resultado com estes filtros. Tente só a marca ou desmarque a opção de preço FIPE.</p>';
}
export function reference(id,best){
 const list=shots(id);
 if(best)list.sort((a,b)=>Number(b.img===best)-Number(a.img===best));
 const views=['frente','lateral','traseira','diagonal'];
 const missing=views.filter(v=>!list.some(r=>r.angle.startsWith(v)));
 const entry=info[id];
 const phases=distinct(list.map(r=>r.visual));
 const viewsHTML=phases.length>1?`<label for="look">Filtrar por visual</label><div class="select"><select id="look"><option value="">Todos os visuais</option>${phases.map(v=>`<option>${esc(v)}</option>`).join('')}</select><svg><use href="assets/icons.svg#chevron-down"/></svg></div>`:'';

 const yearsHTML=years.map(y=>{
  const n=amount(id,y);
  const pg=rank.stats[id]?.[y]?.[2]??7;
  const text=`<b>${y==='2026'?'2026¹':y}</b> ${n?fmt(n):'—'}`;
  return n?`<a target="_blank" rel="noopener noreferrer" href="${rank.sources[y]}#page=${pg}">${text}</a>`:`<span>${text}</span>`;
 }).join('');
 return `${entry?.hint?`<p class="pick">${esc(entry.hint)}</p>`:''}
 <h3>Fotos de referência</h3>
 <p class="note">${missing.length?'Vistas que faltam nesta linha — '+missing.join(', ')+'.':'Há fotos de frente, de lado, de trás e na diagonal.'} Algumas mostram versões de outros países.</p>
 ${viewsHTML}<div id="angles"></div><div class="gallery" tabindex="0" aria-label="Fotos de referência, deslize para ver mais">${list.map(r=>`<figure data-phase="${esc(r.visual)}" data-view="${r.angle}">${photo(r)}<figcaption><b>${id==='song'?carName(r.id)+' · ':''}${esc(r.visual)}</b>${esc(r.angle)} · ${link(r.source,'Original')}<br>${esc(r.author)} · ${link(r.url,r.license)}<br>Publicada em ${esc(r.date?.split('-').reverse().join('/')||'data não indicada')}</figcaption></figure>`).join('')}</div>
 ${entry?.phases?.length?`<details><summary>Gerações e mudanças de visual</summary><ol>${entry.phases.map(p=>`<li>${esc(p)}</li>`).join('')}</ol>O ano de linha pode ser posterior ao lançamento. Versões podem coexistir.<div class="sources">${entry.sources.map(s=>link(s.url,(s.date?s.date.split('-').reverse().join('/')+' · ':'')+s.title)).join('')}</div></details>`:''}
 <details><summary>Emplacamentos por ano</summary><div class="byYear">${yearsHTML}</div><p class="note">¹ Até novembro de 2026. O traço indica que não encontramos um número nos quadros consultados. Toque no valor para abrir a fonte. Os volumes se referem ao nome publicado pela Fenabrave, sem divisão por geração.</p></details>`;
}

const make=id=>carName(id).startsWith('CAOA Chery')?'CAOA Chery':carName(id).split(' ')[0];
const makes=distinct(refs.map(r=>make(r.id))).sort((a,b)=>a.localeCompare(b,'pt-BR'));
export function brandGuide(root,hints,select,initial='',remember=()=>{}){
 const wrap=document.createElement('section');
 wrap.className='guided';
 wrap.innerHTML=`<label for="vehicleBrand">Reconheceu o emblema?</label>
 <div class="select"><select id="vehicleBrand"><option value="">Todas as marcas</option>${makes.map(m=>`<option>${esc(m)}</option>`).join('')}<option value="?">Outra marca</option></select><svg aria-hidden="true"><use href="assets/icons.svg#chevron-down"/></svg></div>
 <div class="guideOptions" aria-live="polite"></div>`;
 root.before(wrap);
 const dropdown=wrap.querySelector('select'),box=wrap.querySelector('.guideOptions');
 function draw(){
  const brand=dropdown.value;
  root.hidden=!!brand;
  if(!brand){box.replaceChildren();return}
  if(brand==='?'){
   box.innerHTML='<p class="note">Essa marca está fora da base visual. Não consigo identificar o modelo. Confira o nome na traseira ou no documento.</p>';return;
  }
  const items=hints.filter(([k])=>make(k)===brand).slice(0,3);
  const all=distinct(refs.filter(r=>make(r.id)===brand).map(r=>r.id)).sort((a,b)=>carName(a).localeCompare(carName(b),'pt-BR'));
  box.innerHTML=`<p class="note">${items.length?'Com a marca que você indicou, confira estas possibilidades.':'Sem correspondência segura para esta marca. O carro pode estar fora da base.'} Fotografe a traseira com o nome do modelo legível.</p>`+
  items.map(([k,img])=>`<button class="choice" data-hint="${k}">${photo(refs.find(r=>r.img===img)||thumb(k))}<span>${esc(carName(k))}<small>${esc(info[k]?.hint||'Compare a dianteira e as lanternas.')}</small></span></button>`).join('')+
  `<details class="allBrand" ${items.length?'':'open'}><summary>Catálogo ${esc(brand)} · ${all.length}</summary>${all.map(k=>`<button class="tile" data-manual="${k}">${photo(thumb(k))}<span>${esc(carName(k))}</span></button>`).join('')}</details>`;
 }
 box.onclick=e=>{
  const btn=e.target.closest('[data-hint],[data-manual]');
  if(btn)select(btn.dataset.hint||btn.dataset.manual);
 };
 dropdown.value=initial;
 dropdown.onchange=()=>{remember(dropdown.value);draw()};
 draw();
}

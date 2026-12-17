'use strict';

const $ = selector => document.querySelector(selector);
const money = value => value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const number = value => value.toLocaleString('pt-BR');
const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const isPaint = color => typeof color==='string' && /^#[0-9a-f]{6}$/i.test(color);
const collection = 'assets/colecao/';

// O catálogo determina os modelos disponíveis no Studio e na coleção.
const cars = originais.map(([id,name,brand,price,type,power,time,color,model],index) =>
  ({id,name,brand,price,type,power,time,color,model,index,photo:collection+(id==='s63-capa'?'s63-estudio':id)+'.webp'}));

const brabus = cars.find(c => c.id==='s63-capa');
const byModel = new Map(cars.map(c=>[c.id,c]));
const lineup=[brabus,...cars.filter(c=>c.model && c!==brabus),...cars.filter(c=>!c.model)];
const modal = $('#modal');
const finishes = { gloss:'Brilhante',metal:'Metálico',matte:'Fosco' };
const rims = {
  stock:'Originais', dark:'Grafite',silver:'Prata',black:'Preto ônix',ice:'Branco gelo',
  steel:'Titânio',gold:'Bronze',sun:'Dourado',copper:'Cobre',red:'Vermelho',
  blue:'Azul cobalto',olive:'Verde oliva',custom:'Cor livre'
};
const wheelColors = {
  dark:'#353638',silver:'#b3b8bd',black:'#111215',ice:'#e6e6e1',steel:'#757782',
  gold:'#ae8050',sun:'#d5a542',copper:'#c46639',red:'#b91c31',blue:'#285da6',olive:'#667858'
};
const accessories = {splitter:'Spoiler dianteiro',skirts:'Saias laterais',wing:'Asa traseira',diffuser:'Difusor traseiro'};
function kitNames(car) {
  if(car.id==='mtb')return {splitter:'Para-lama dianteiro',skirts:'Bolsa de selim',wing:'Para-lama traseiro',diffuser:'Campainha'};
  return accessories;
}
let garage = false, scope='todos';
const av = () => window.market;
const ent = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let notification;

function getList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
function saveList(key,items) {
  try {
    localStorage.setItem(key,JSON.stringify(items));
    return true;
  } catch { return false; }
}
// Nas versões anteriores, favoritos de visitantes usavam as posições da lista.
const guestKey='av83-favorite-ids';
function guestFavorites(){
  const legacy={9:'s63-capa',10:'senna',11:'one1',12:'gls580',17:'mtb'};
  let stored=false;
  try {stored=localStorage.getItem(guestKey)!==null;} catch {}
  const ids=stored?getList(guestKey):getList('autoverse-v2-fav').filter(Number.isInteger).map(i=>legacy[i]).filter(Boolean);
  if(!stored&&ids.length)saveList(guestKey,ids);
  return ids.map(id=>byModel.get(id)).filter(car=>car?.model).map(car=>car.index);
}
const favorites = new Set(guestFavorites());
const selected = new Set(getList('av72-comparison').filter(id=>byModel.has(id)).slice(0,3));
const orders = getList('av72-orders').filter(order => order && byModel.has(order.id) &&
  isPaint(order.paint) && Number.isFinite(order.total) && Number.isFinite(order.down) &&
  Number.isFinite(order.payment) && Number.isInteger(order.months) &&
  (order.id!==brabus.id || (Object.hasOwn(finishes,order.finish) && Object.hasOwn(rims,order.wheels))));

function toast(message) {
  if (modal.open && $('#message')) {
    $('#message').textContent=message;
    return;
  }
  $('#toast').textContent=message;
  $('#toast').classList.add('show');
  clearTimeout(notification);
  notification=setTimeout(()=>$('#toast').classList.remove('show'),2700);
}
// A mesma cena WebGL volta ao Studio ao fechar a ficha.
function restoreStage() {
  const stage=$('#preview .stage');
  if(stage)$('.studio-grid').prepend(stage);
}
function show(contents) {
  restoreStage();
  $('#detail').innerHTML=contents+'<div id="message" role="status"></div>';
  if (!modal.open) modal.showModal();
  modal.scrollTop=0;
  $('#dialog-title').focus({preventScroll:true});
}
$('.close').onclick=()=>modal.close();
modal.addEventListener('close',()=>{if(!modal.open){restoreStage();$('#detail').replaceChildren()}});

function image(car,lazy=false) {
  return `<img class="photo" src="${car.photo}" alt="${ent(car.name)}" ${lazy?'loading="lazy"':''}>`;
}
function compareButton(car) {
  const active=selected.has(car.id);
  return `<button data-action="compare" data-i="${car.index}" aria-pressed="${active}"
    class="${active?'selected':''}">${active?'✓':'+'} Comparar</button>`;
}
function card(car) {
  if(car.ad)return av().card(car);
  const favorite=favorites.has(car.index);
  return `<article class="card">
    <button class="visual" data-action="detail" data-i="${car.index}" aria-label="Explorar ${car.name}">${image(car,true)}</button>
    <div class="card-body">
      <small class="eyebrow">${car.brand} / ${car.type}${car.model?' <span class="badge3d">3D</span>':''}</small>
      <h3>${car.name}</h3>
      <div class="specs">${car.id==='mtb'?'<span>Mountain bike</span><span>Propulsão a pedal</span>':`<span>${car.power} cv</span><span>0–100 km/h em ${number(car.time)} s</span>`}</div>
      <div class="price">${money(car.price)}</div>
      <div class="actions">
        <button class="primary" data-action="detail" data-i="${car.index}">Explorar</button>
        <button data-action="fav" data-i="${car.index}" aria-label="Favorito ${car.name}" aria-pressed="${favorite}"
          class="${favorite?'selected':''}">${favorite?'♥':'♡'}</button>
        ${compareButton(car)}
      </div>
      <a class="studio-shortcut" href="#studio" data-i="${car.index}">Personalizar no Studio${car.model?' 3D':''} →</a>
    </div>
  </article>`;
}
function matches(car) {
  const query=normalize($('#search').value);
  const terms=normalize([car.name,car.brand,car.type,car.power,car.price,car.time,car.ad?.city,car.ad?.year,car.ad?.version].join(' '));
  return (!$('#only3d').checked||car.model||car.ad?.state==='aprovado') && (!$('#brand').value || car.brand===$('#brand').value) &&
    (!$('#type').value || car.type===$('#type').value) &&
    (terms.includes(query) || normalize(car.brand+car.name.replace(/^Mercedes-Benz /,'')).includes(query));
}
function configText(order) {
  const chip=`<span class="chip" style="background:${order.paint}"></span>`;
  const config=lab.normalize(byModel.get(order.id),order);
  const wheel=config.wheels==='custom'?config.rimColor.toUpperCase():rims[config.wheels];
  return chip+[config.paint.toUpperCase(),finishes[config.finish],'Rodas '+wheel,
    ...config.kit.map(k=>kitNames(byModel.get(order.id))[k])].join(' · ');
}
function paymentText(order) {
  if (order.payment===0) return 'Pagamento à vista · '+money(order.total);
  const paymentCents = Math.round(order.payment*100);
  const lastCents = Math.round((order.total-order.down)*100) - paymentCents*(order.months-1);
  const schedule = lastCents===paymentCents || order.months===1
    ? order.months+' × '+money(order.payment)
    : (order.months-1)+' × '+money(order.payment)+' e uma última de '+money(lastCents/100);
  return 'Entrada de '+money(order.down)+' · '+schedule+' · Total de '+money(order.total);
}
function orderRow(order,index) {
  const car=byModel.get(order.id);
  return `<article class="order">${image(car)}
    <div><h3>${car.name}</h3><p>${configText(order)}</p>
      <p class="muted">${paymentText(order)}</p>
      <button data-order="${index}">Reabrir no Studio${car.model?' 3D':''}</button>
    </div></article>`;
}
function render() {
  const rows=lineup.filter(car=>(garage||scope==='todos'||(scope==='anuncios')===!!car.ad) && matches(car) && (!garage||favorites.has(car.index)));
  if ($('#sort').value==='price') rows.sort((a,b)=>a.price-b.price);
  if ($('#sort').value==='power') rows.sort((a,b)=>b.power-a.power);
  document.querySelectorAll('[data-list]').forEach(b=>b.setAttribute('aria-pressed',String(!garage&&b.dataset.list===scope)));
  $('#salesBanner').hidden=garage||scope!=='anuncios';
  $('#count').textContent=rows.length+(rows.length===1?' veículo':' veículos')+(garage?' nos favoritos':'');
  $('#favCount').textContent=favorites.size;
  $('#garage').classList.toggle('selected',garage);
  $('#garage').setAttribute('aria-pressed',String(garage));
  $('#compare').textContent='Comparar ('+selected.size+')';
  const history=garage?orders.map((o,i)=>matches(byModel.get(o.id))?orderRow(o,i):'').join(''):'';
  $('#orders').hidden=!history;
  $('#orders').innerHTML=history?'<h2>Compras simuladas</h2>'+history+'<h2>Favoritos</h2>':'';
  const empty=scope==='anuncios'&&!garage&&!lineup.some(c=>c.ad)?'Ainda não há anúncios publicados. Anuncie seu veículo para começar.':garage&&!favorites.size?'Adicione veículos aos favoritos usando o coração.':'Nenhum veículo encontrado com esses filtros.';
  $('#cards').innerHTML=rows.map(card).join('') || `<div class="empty"><p>${empty}</p><button data-action="clear">Ver coleção completa</button></div>`;
}
function resetFilters() {
  $('#search').value='';
  $('#brand').value='';
  $('#type').value='';
  $('#sort').value='default';
  $('#only3d').checked=false;
}
function openGarage(value) {
  garage=value;scope='todos';
  resetFilters();
  render();
  $('#catalog').scrollIntoView();
}
function toggleComparison(car) {
  if (selected.has(car.id)) selected.delete(car.id);
  else {
    if (selected.size===3) return toast('Escolha até três veículos. Remova um para trocar.');
    selected.add(car.id);
  }
  av()?.saveCompare();
  render();
  if (modal.open && $('#detail [data-action="compare"]')) {
    $('#detail [data-action="compare"]').outerHTML=compareButton(car);
    $('#openCompare').hidden=selected.size<2;
    toast(selected.has(car.id)?'Veículo adicionado à comparação.':'Veículo removido.');
  }
}
function compare() {
  if (selected.size<2) return toast('Selecione pelo menos dois veículos para comparar.');
  const list=[...selected].map(id=>byModel.get(id));
  const rows=[
    ['Preço',c=>money(c.price)],['Categoria',c=>ent(c.type)],['Potência',c=>c.power?c.power+' cv':'—'],
    ['Ano',c=>c.ad?.year||'—'],['Rodagem',c=>c.ad?number(c.ad.km)+' km':'—'],['Cidade',c=>ent(c.ad?.city||'—')],
    ['0–100 km/h',c=>c.time?number(c.time)+' s':'—']
  ];
  show(`<h2 id="dialog-title" tabindex="-1">Comparação de veículos</h2>
    <div class="table-wrap" tabindex="0"><table>
      <thead><tr><th scope="col">Modelo</th>
        ${list.map(c=>`<th scope="col">${image(c)}${ent(c.name)}</th>`).join('')}
      </tr></thead>
      <tbody>${rows.map(([name,format])=>`<tr><th scope="row">${name}</th>
        ${list.map(c=>`<td>${format(c)}</td>`).join('')}</tr>`).join('')}
        <tr><th scope="row">Ações</th>${list.map(c=>`<td>
          <button data-action="buy" data-i="${c.index}">Simular compra</button>
          ${c.ad?'<button data-action="detail" data-i="'+c.index+'">Ver anúncio</button>':'<button data-action="studio" data-i="'+c.index+'">Personalizar</button>'}
          <button data-action="remove" data-i="${c.index}">Remover</button></td>`).join('')}</tr>
      </tbody>
    </table></div>
    <p class="muted">Valores e dados demonstrativos.</p>`);
}
function paintOptions(car) {
  const shades=lab.palette(car);
  return `<div class="swatches" role="group" aria-label="Escolha a pintura">
    ${shades.map(([code,label])=>`<button type="button" style="background:${code}" data-color="${code}"
       aria-label="${label}" title="${label}"></button>`).join('')}
    <span class="muted">Prévia de cor em 2D</span></div>`;
}
function detail(car,goToFinance=false,order=null) {
  if(car.ad)return av().detail(car,goToFinance);
  const choice=order ? lab.normalize(car,order) : lab.get(car);
  const chosen=()=>({...choice,id:car.id});
  show(`<p class="eyebrow">${car.brand} / ${car.type}</p><h2 id="dialog-title" tabindex="-1">${car.name}</h2>
    <div class="visual  ${car.model?'live3d':''}" id="preview"></div>
    ${car.model?'<div class="angles"><button data-angle="configuration" aria-pressed="true">Configuração</button><button data-angle="front">Frente</button><button data-angle="side">Lateral</button><button data-angle="rear">Traseira</button></div><p id="angleInfo" class="muted"></p>':''}
    <div class="performance">
      ${car.id==='mtb'?`<div><small>TIPO</small><strong>MTB</strong></div>
      <div><small>PROPULSÃO</small><strong>Pedal</strong></div>`:`<div><small>POTÊNCIA</small><strong>${car.power} <i>cv</i></strong><meter min="0" max="1360" value="${car.power}"></meter></div>
      <div><small>0–100 KM/H</small><strong>${number(car.time)} <i>s</i></strong><meter min="0" max="6" value="${6-car.time}"></meter></div>`}
    </div>
    ${car.model?'':paintOptions(car)}
    <p id="configSummary" class="muted">${configText(chosen())}</p>
    <div class="ficha-actions">
      <button id="editModel">Personalizar no Studio${car.model?' 3D':''} →</button>
      ${compareButton(car)}<button id="openCompare" ${selected.size<2?'hidden':''}>Ver comparação</button>
    </div>
    <h2>${money(car.price)}</h2>
    <h3>Simular compra</h3>
    <form id="finance">
      <div class="finance">
        <label>Entrada (%)<input id="entry" type="number" min="0" max="100" step="0.01" value="30" required></label>
        <label>Prazo (meses)<input id="months" type="number" min="1" max="120" value="48" required></label>
        <label>Juros mensais (%)<input id="rate" type="number" min="0" max="10" step="0.01" value="1.5" required></label>
      </div>
      <p><button class="primary" type="submit">Calcular parcelas</button></p>
      <output id="result" aria-live="polite"></output>
    </form>
    <p class="muted">Simulação acadêmica pelo sistema Price, sem tarifas ou impostos. Dados ilustrativos e sem cobrança.</p>`);
  const preview=$('#preview');
  if(car.model){
    preview.append($('.stage'));
    if(lab.current!==car || order)lab.select(car,choice);
    else lab.refresh();
    $('#angleInfo').textContent='Arraste para girar o veículo. Use os controles do Studio para personalizar.';
    for (const button of document.querySelectorAll('[data-angle]')){
      button.onclick=()=>{
        const angle=button.dataset.angle==='configuration'?'home':button.dataset.angle;
        if(carViewer.status==='ready'||carViewer.status==='fallback'){
          $('[data-camera="'+angle+'"]').click();
          for (const b of document.querySelectorAll('[data-angle]')) b.setAttribute('aria-pressed',String(b===button));
        }else toast('O modelo está carregando.');
      };
    }
  } else photoView(preview,car,choice);
  $('#editModel').onclick=()=>goStudio(car,choice);
  $('#openCompare').onclick=compare;
  const result=$('#result');
  const form=$('#finance');
  const clearEstimate=()=>{
    result.replaceChildren();
    form.querySelector('button[type=submit]').disabled=false;
  };
  form.oninput=clearEstimate;
  if (!car.model) {
    function update() {
      photoView(preview,car,choice);
      $('#configSummary').innerHTML=configText(chosen());
      for (const button of document.querySelectorAll('[data-color]')) {
        button.setAttribute('aria-pressed',String(button.dataset.color===choice.paint));
      }
    }
    for (const button of document.querySelectorAll('[data-color]')) {
      button.onclick=()=>{
        choice.paint=button.dataset.color;
        update();
        clearEstimate();
      };
    }
    update();
  }
  form.onsubmit=event=>{
    event.preventDefault();
    if (!form.reportValidity()) return;
    const down=Math.round(car.price*$('#entry').valueAsNumber)/100;
    const months=$('#months').valueAsNumber;
    const rate=$('#rate').valueAsNumber/100;
    const principal=car.price-down;
    const installment=rate===0 ? principal/months : principal*rate/(1-(1+rate)**(-months));
    const total=Math.round((down+installment*months)*100)/100;
    const quote={...chosen(),down,months,payment:installment,total};
    result.innerHTML=`<div class="purchases"><p><b>${car.name}</b> · ${configText(quote)}</p>
      <p>${paymentText(quote)}</p>
      <button type="button" class="primary" id="confirm">Confirmar compra simulada</button></div>`;
    $('#confirm').onclick=()=>{
      orders.unshift(quote);
      const saved=av().saveOrder(quote);
      favorites.add(car.index);
      av().saveFav(car);
      render();
      result.innerHTML=`<div class="purchases"><strong>Compra simulada confirmada</strong>
        <p>${saved?'A configuração está na sua garagem.':'A configuração está disponível nesta sessão.'}</p>
        <button type="button" data-action="garage">Ver garagem</button></div>`;
      form.querySelector('button[type=submit]').disabled=true;

    };
    result.scrollIntoView({block:'nearest'});
  };
  if (goToFinance) form.scrollIntoView({block:'nearest'});
}
function goStudio(car,choice) {
  restoreStage();
  if (modal.open) modal.close();
  lab.select(car,choice);
  $('.studio-grid').scrollIntoView({block:'start'});
}
function restoreOrder(order) {
  goStudio(byModel.get(order.id),order);
}
document.addEventListener('click',event=>{
  const link=event.target.closest('.studio-shortcut,.hero-cta a[href="#studio"]');
  if (link) {
    event.preventDefault();
    return goStudio(cars[Number(link.dataset.i)]||brabus);
  }
  const button=event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-order')) return restoreOrder(orders[button.dataset.order]);
  const car=cars[Number(button.dataset.i)];
  switch (button.dataset.action) {
    case 'detail': detail(car);break;
    case 'buy': detail(car,true);break;
    case 'compare': toggleComparison(car);break;
    case 'remove':
      toggleComparison(car);
      if (selected.size>=2) compare();
      else modal.close();
      break;
    case 'fav':
      if (favorites.has(car.index)) favorites.delete(car.index);
      else favorites.add(car.index);
      av().saveFav(car);
      toast(favorites.has(car.index)?'Adicionado à garagem':'Removido dos favoritos');
      render();
      break;
    case 'clear': openGarage(false);break;
    case 'studio': goStudio(car);break;
    case 'garage': modal.close();openGarage(true);break;
  }
});
$('#garage').onclick=()=>openGarage(!garage);
$('#compare').onclick=compare;
$('#openBrabus').onclick=()=>detail(lab.current,true,lab.read());
$('#reset').onclick=()=>{garage=false;scope='todos';resetFilters();render();};
document.querySelectorAll('a[href="#catalog"]').forEach(link=>{
  link.addEventListener('click',()=>{if (garage||scope!=='todos') openGarage(false);});
});
for (const key of ['brand','type']) {
  for (const value of new Set(cars.map(car=>car[key]))) $('#'+key).add(new Option(value,value));
}
for (const id of ['search','brand','type','sort','only3d']) $('#'+id).addEventListener('input',render);
$('#totalModels').textContent=String(cars.length).padStart(2,'0');


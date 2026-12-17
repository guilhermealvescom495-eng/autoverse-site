'use strict';

const lab=(()=>{
  let current=brabus;
  const drafts=new Map();
  const paints=[
    ['#eeeeee','Branco pérola'],['#a8a8a8','Prata'],['#6b747e','Titânio'],['#20242b','Grafite'],['#17191c','Preto ônix'],
    ['#7d1823','Vinho'],['#cb2231','Vermelho corrida'],['#f16927','Laranja solar'],['#ffca35','Amarelo'],['#c7a15a','Champanhe'],
    ['#163d68','Azul oceano'],['#2652cb','Azul elétrico'],['#4779ac','Azul aço'],['#8ac6d7','Azul gelo'],['#00858c','Turquesa'],
    ['#134936','Verde inglês'],['#88ad43','Verde lima'],['#624193','Ametista'],['#b99cc8','Lilás'],['#bb5279','Rosa rubi']
  ];
  const palette=car=>[[car.color,'Original'],...paints.filter(([value])=>value!==car.color)].slice(0,20);
  const key=()=> 'av73-design-'+current.id;
  function normalize(car,data={}) {
    const wheels=typeof data.wheels==='string' && Object.hasOwn(rims,data.wheels) &&
      !(car.model && data.wheels==='stock')?data.wheels:(car.model?(car.id==='gls580'?'silver':'dark'):'stock');
    return {
      paint:isPaint(data.paint)?data.paint.toLowerCase():car.color,
      finish:typeof data.finish==='string' && Object.hasOwn(finishes,data.finish)?data.finish:'metal',
      lighting:['studio','night','day'].includes(data.lighting)?data.lighting:'studio',
      quality:['auto','low','high'].includes(data.quality)?data.quality:'auto',
      zoom:Number(data.zoom)>=65 && Number(data.zoom)<=145?Number(data.zoom):100,
      wheels,
      rimColor:wheelColors[wheels]||(wheels==='custom' && isPaint(data.rimColor)?data.rimColor:'#353638'),
      kit:Object.keys(accessories).filter(k=>Array.isArray(data.kit) && data.kit.includes(k) && (k!=='diffuser'||car.model))
    };
  }
  const fields=['paint','finish','lighting','quality','zoom','wheels','rimColor'];
  function read() {
    const values=Object.fromEntries(fields.map(k=>[k,$('#'+k).value]));
    values.kit=[...document.querySelectorAll('[data-kit]:checked')].map(el=>el.dataset.kit);
    return normalize(current,values);
  }
  function get(car) {
    return car===current ? read() : normalize(car,drafts.get(car.id));
  }
  const titles={'s63-capa':'Brabus',senna:'Senna',one1:'One:1',gls580:'GLS 580',mtb:'Mountain Bike'};
  const openFrame=()=>current.id==='mtb';
  let stillView='home';
  function still(view) {
    const car3d=current.model && carViewer.status!=='fallback';
    const opening=['left','right','hood','trunk','all','rearleft','rearright'].includes(view);
    stillView=car3d || view===stillView?'home':view;
    const showing=stillView!=='home';
    const image=$('#openPhoto');
    if (showing) {
      const prefix=current===brabus?'s63':current.model;
      image.src=!current.model?'assets/abertos/'+current.id+'.webp':
        opening?'assets/abertos/'+prefix+'-'+view+'.webp':collection+prefix+'-'+view+'.webp';
      const names={rearleft:'porta traseira esquerda',rearright:'porta traseira direita',left:'porta esquerda',right:'porta direita',hood:current.id==='one1'?'bagageiro dianteiro':'capô',trunk:['one1','senna'].includes(current.id)?'motor traseiro':'porta-malas',all:'compartimentos abertos',side:'lateral',front:'frente',rear:'traseira'};
      image.alt=current.name+' · '+names[view];
    }
    $('#inspection').hidden=!showing;
    $('#studioPhoto').hidden=showing||car3d;
    $('#stillTools').hidden=car3d||openFrame();
    const toggle=$('#photoToggle');
    toggle.setAttribute('aria-pressed',String(showing));
    toggle.textContent=showing?'Voltar à configuração':current.model?'Abrir tudo':'Ver compartimentos abertos';
    for (const b of document.querySelectorAll('[data-still]')) {
      b.hidden=openFrame()||!current.model || (b.dataset.still.startsWith('rear')&&current.id!=='gls580');
      b.setAttribute('aria-pressed',String(stillView===b.dataset.still));
    }
  }
  function refresh() {
    const state=read();
    carViewer.showModel(current,state);
    const isGL=!!current.model && carViewer.status!=='fallback';
    const photo=$('#studioPhoto');
    const box=$('.stage');
    const title=titles[current.id];
    box.dataset.light=state.lighting;
    box.classList.toggle('photographic',!isGL);
    $('.stage-label').textContent='AV / '+title.toUpperCase()+' · '+(isGL?'STUDIO 3D':'ESTÚDIO 2D');
    $('#studioHint').textContent=isGL&&openFrame()?'Arraste para girar o modelo. Use Girar rodas para animá-lo.':isGL?'Arraste para girar. Use os botões na cena para abrir as peças do carro.':
      'Prévia em imagem. Escolha a pintura, personalize os aros e combine as peças do bodykit.';
    $('#studioStatus').textContent=isGL?'':current.model?
      'Modo 2D com vistas fixas. Ative o WebGL para girar e animar as peças.':
      'Prévia em 2D. Os compartimentos abertos aparecem na cor original.';
    $('#studioTitle').textContent=(['gls580','mtb'].includes(current.id)?'Sua ':'Seu ')+title+'.';
    $('#paintName').textContent=palette(current).find(([hex])=>hex===state.paint)?.[1]||state.paint.toUpperCase();
    for (const b of document.querySelectorAll('[data-paint]')) b.setAttribute('aria-pressed',String(b.dataset.paint===state.paint));
    for (const b of document.querySelectorAll('[data-rim]')) b.setAttribute('aria-pressed',String(b.dataset.rim===state.wheels));
    $('#rimColor').value=state.rimColor;
    $('.camera-buttons').hidden=!current.model;
    for (const el of document.querySelectorAll('#rotate,#qualityLabel')) el.hidden=!isGL;
    const original=$('a[href="assets/brabus.glb"]');
    if(original)original.hidden=current!==brabus;
    $('[data-kit="diffuser"]').closest('label').hidden=!isGL&&!photoParts[current.id]?.rendered;
    still('home');

    if (!isGL) {
      photoView(photo,current,state);
      photo.style.setProperty('--zoom',state.zoom/100);
    }
  }
  function swatch(attr,key,hex,name) {
    return `<button type="button" data-${attr}="${key}" style="--paint:${hex}" aria-label="${name}" title="${name}"></button>`;
  }
  function apply(data) {
    const state=normalize(current,data);
    for (const id of fields) $('#'+id).value=state[id];
    for (const box of document.querySelectorAll('[data-kit]')) box.checked=state.kit.includes(box.dataset.kit);
    refresh();
  }
  function select(car,choice) {
    if ($('#colors').children.length) drafts.set(current.id,read());
    if (current!==car) carViewer.reset();
    current=car;
    const names=kitNames(car), bike=car.id==='mtb';
    for (const box of document.querySelectorAll('[data-kit]')) box.nextSibling.textContent=names[box.dataset.kit];
    $('[data-tool="aero"]').textContent=bike?'Acessórios':'Bodykit';
    $('#stockKit').textContent=bike?'Remover acessórios':'Remover bodykit';
    $('#aeroPanel p').textContent=bike?'Combine os acessórios da bicicleta.':'Combine as peças do kit aerodinâmico.';
    $('#model').value=car.id;
    $('#colors').innerHTML=palette(car).map(([code,title])=>swatch('paint',code,code,title)).join('');
    const list=Object.keys(rims).filter(k=>!car.model||k!=='stock');
    $('#rimColors').innerHTML=list.filter(k=>k!=='custom').map(k=>swatch('rim',k,wheelColors[k]||'linear-gradient(135deg,#333 50%,#ddd 50%)',rims[k])).join('');
    $('#wheels').replaceChildren(...list.map(k=>new Option(rims[k],k)));
    apply(choice||drafts.get(car.id));
  }
  function init() {
    $('#photoToggle').onclick=()=>still(stillView==='home'?'all':'home');
    for (const b of document.querySelectorAll('[data-still]')) b.onclick=()=>still(b.dataset.still);
    for (const car of lineup) $('#model').add(new Option(car.name+(car.model?' · 3D':''),car.id));
    $('#model').onchange=()=>select(byModel.get($('#model').value));
    $('#kits').innerHTML=Object.entries(accessories).map(([k,text])=>
      `<label><input type="checkbox" data-kit="${k}">${text}</label>`).join('');
    $('#kits').onchange=refresh;
    $('#stockKit').onclick=()=>{
      for (const box of document.querySelectorAll('[data-kit]')) box.checked=false;
      refresh();
    };
    for (const tab of document.querySelectorAll('[data-tool]')) tab.onclick=()=>{
      for (const other of document.querySelectorAll('[data-tool]')) {
        other.setAttribute('aria-pressed',String(other===tab));
        $('#'+other.getAttribute('aria-controls')).hidden=other!==tab;
      }
    };
    $('#colors').onclick=event=>{
      const b=event.target.closest('[data-paint]');
      if (b) { $('#paint').value=b.dataset.paint;refresh(); }
    };
    $('#rimColors').onclick=event=>{
      const b=event.target.closest('[data-rim]');
      if (b) { $('#wheels').value=b.dataset.rim;refresh(); }
    };
    for (const id of fields) $('#'+id).addEventListener('input',()=>{
      if (id==='rimColor') $('#wheels').value='custom';
      refresh();
    });
    $('#viewreset').onclick=()=>{
      $('#zoom').value='100';
      carViewer.home();
      refresh();
    };
    $('#resetStyle').onclick=()=>{carViewer.reset();apply({});};
    $('#saveConfig').onclick=()=>{
      try {
        if(window.market?.user) return window.market.saveDesign(current,read());
        localStorage.setItem(key(),JSON.stringify(read()));
        toast(titles[current.id]+' · Configuração salva');
      } catch { toast('Armazenamento indisponível'); }
    };
    $('#loadConfig').onclick=()=>{
      try {
        let saved=window.market?.user ? window.market.designs[current.id] : JSON.parse(localStorage.getItem(key()));
        if (!saved && current===brabus && !window.market?.user) {
          const old=getList('av5-config');
          if (old.length===5) {
            const [paint,wheels,zoom,finish,lighting]=old;
            saved={paint,wheels,zoom,finish,lighting};
          }
        }
        if (!saved || !isPaint(saved.paint)) return toast('Nenhuma configuração salva para este modelo');
        apply(saved);
        toast(titles[current.id]+' · Configuração restaurada');
      } catch { toast('Não foi possível restaurar a configuração'); }
    };
    select(brabus);
  }
  return {init,refresh,still,select,read,get,normalize,palette,clear(){select(brabus,{});drafts.clear();carViewer.reset();},get current(){return current;}};
})();
lab.init();
render();

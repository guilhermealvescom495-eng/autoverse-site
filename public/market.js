'use strict';
window.market=(()=>{
  const hub=$('#hub'), screen=$('#screen'), msg=$('#feedback'), count=originais.length;
  const apiRoot='/api/', offline=location.protocol==='file:';
  const flags={rascunho:'Rascunho',pausado:'Pausado',publicado:'Publicado',vendido:'Vendido'};
  const previews={fila:'Na fila',enviando:'Enviando',processando:'Gerando 3D',revisar:'Revisar 3D',aprovado:'3D aprovado',erro:'Falha no 3D'};
  const h=ent;
  const pic=id=>'/api/photo/'+id;
  const formData=f=>Object.fromEntries(new FormData(f));
  const btn=(name,label,id='',css='')=>'<button type="button" class="'+css+'" data-av="'+name+'" data-id="'+h(id)+'">'+label+'</button>';
  const submit=label=>'<button type="submit" class="primary">'+label+'</button>';
  const row=(...pieces)=>'<div class="av-row">'+pieces.join('')+'</div>';
  const note=label=>'<p class="av-note">'+label+'</p>';
  const input=(label,key,val='',attrs='')=>'<label>'+label+'<input name="'+key+'" value="'+h(val)+'" '+attrs+'></label>';
  const select=(label,key,options,val='')=>'<label>'+label+'<select name="'+key+'" ' + (key==='category'?'required':'') + '><option value="">'+(key==='category'?'Selecione':'Não informado')+'</option>'+options.map(x=>'<option '+(x===val?'selected':'')+'>'+h(x)+'</option>').join('')+'</select></label>';
  const check=(key,label)=>'<label class="av-check"><input type="checkbox" name="'+key+'" required>'+label+'</label>';
  let data={user:null,ads:[],services:{}},sync=Promise.resolve(), after='panel', screenId='',activeId='',poll,connected=false;
  const ad=id=>data.ads.find(a=>a.id===id);
  const own=a=>data.user?.id===a.owner;
  const price=a=>money(a.price_cents/100);
  const name=a=>[a.brand,a.model].join(' ');
  const cover=a=>a.photos.length?'<img src="'+pic(a.photos[0])+'" alt="'+h(name(a))+'">':'<span class="noimage">Sem foto</span>';
  function say(text,bad=false){
    if(!hub.open)return toast(text);
    msg.textContent=text;msg.hidden=!text;msg.classList.toggle('error',bad);
  }
  const fail=e=>say(e?.message||'Não foi possível concluir.',true);
  async function request(path,body){
    if(offline)throw Error('Acesse a versão online do AutoVerse para entrar.');
    let res;
    try{res=await fetch(apiRoot+path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json','X-AutoVerse':'8'},body:JSON.stringify(body)})}
    catch{throw Error('Servidor indisponível. Aguarde um minuto e atualize a página.')}
    const result=await res.json().catch(()=>null);
    if(!res.ok||!result)throw Error(result?.error||'Não foi possível ler os dados. Tente novamente em instantes.');
    return result;
  }
  function page(key,section,title,body,id=''){
    clearTimeout(poll);
    screenId=key;activeId=id;
    msg.hidden=true;
    $('#sectionName').textContent=section;
    screen.innerHTML='<h2 id="hub-title" tabindex="-1">'+h(title)+'</h2>'+body;
    if(!hub.open)hub.showModal();
    hub.scrollTop=0;
    $('#hub-title').focus({preventScroll:true});
  }
  hub.addEventListener('close',()=>{if(hub.open)return;clearTimeout(poll);screenId='';screen.replaceChildren();draft=[]});
  function update(dataNew){
    const changed=data.user?.id!==dataNew.user?.id;
    data=dataNew;connected=true;$('#offline').hidden=true;
    $('#dbLabel').textContent=data.mode==='supabase'?'Supabase conectado':'Banco local';
    $('#dbLabel').classList.toggle('cloud',data.mode==='supabase');
    if(changed){garage=false;lab.clear();resetFilters()}
    $('#account').textContent=data.user?data.user.name.split(' ')[0].slice(0,16)+(data.unread?' • '+data.unread:''):'Entrar';
    for(const a of cars.splice(count))byModel.delete(a.id);
    const base=lineup.filter(c=>!c.ad),ads=[];
    for(const a of data.ads.filter(a=>a.status==='publicado')){
      const c={id:a.id,ad:a,name:name(a),type:a.category,price:a.price_cents/100,brand:a.brand,power:a.power,time:a.sprint,
        photo:pic(a.photos[0]),index:cars.length};
      byModel.set(c.id,c);cars.push(c);ads.push(c);
    }
    lineup.splice(0,lineup.length,...ads,...base);
    $('#nAds').textContent=ads.length;
    for(const field of ['brand','type']){
      const el=$('#'+field),old=el.value;
      el.replaceChildren(new Option('Todas',''),...[...new Set(cars.map(c=>c[field]))].sort().map(v=>new Option(v,v)));
      el.value=old;if(el.selectedIndex<0)el.value='';
    }
    favorites.clear();selected.clear();
    if(data.user){
      for(const id of data.favs)if(byModel.has(id))favorites.add(byModel.get(id).index);
      orders.splice(0,orders.length,...data.orders.filter(o=>byModel.has(o.id)));
    }else{
      for(const i of guestFavorites())favorites.add(i);
      for(const id of getList('av8-fav'))if(byModel.get(id)?.ad)favorites.add(byModel.get(id).index);
      orders.splice(0,orders.length,...getList('av72-orders').filter(o=>o&&byModel.has(o.id)&&!byModel.get(o.id).ad&&isPaint(o.paint)&&Number.isFinite(o.total)&&Number.isFinite(o.down)&&Number.isFinite(o.payment)&&Number.isInteger(o.months)));
    }
    for(const id of (data.user?data.compare:getList('av72-comparison')).slice(0,3))if(byModel.has(id))selected.add(id);
    render();
  }
  async function refresh(){await sync;update(await request('state'))}
  function persist(body){
    sync=sync.then(()=>request('garage',body)).catch(e=>{fail(e);return null});return sync;
  }
  function saveFav(c){
    if(data.user)return persist({kind:'fav',id:c.id,active:favorites.has(c.index)});
    saveList(guestKey,[...favorites].filter(i=>i<count).map(i=>cars[i].id));
    saveList('av8-fav',[...favorites].filter(i=>i>=count).map(i=>cars[i].id));
  }
  function saveCompare(){
    if(data.user)return persist({kind:'compare',ids:[...selected]});
    saveList('av72-comparison',[...selected]);
  }
  function saveOrder(o){
    if(data.user){persist({kind:'order',id:o.id,choice:o});return true}
    return saveList('av72-orders',orders);
  }
  async function saveDesign(c,choice){
    if(await persist({kind:'design',id:c.id,choice})){data.designs[c.id]=choice;toast('Configuração salva na conta.')}
  }
  function filter(s){
    hub.close();garage=false;scope=s;resetFilters();render();$('#catalog').scrollIntoView();
  }
  function card(c){
    const a=c.ad, fav=favorites.has(c.index);
    return `<article class="card user-car"><button class="visual" data-action="detail" data-i="${c.index}" aria-label="Ver ${h(c.name)}">${image(c,true)}
      <span class="seller-label">${own(a)?'Seu anúncio':'Particular'}${a.state==='aprovado'?' · 3D':''}</span></button>
      <div class="card-body"><small class="eyebrow">${h(a.city)} / ${h(a.category)}</small><h3>${h(c.name)}</h3>
      <div class="specs"><span>${a.year} · ${number(a.km)} km</span><span>${h(a.gearbox)}</span></div>
      <div class="price">${price(a)}</div><div class="actions"><button class="primary" data-action="detail" data-i="${c.index}">Explorar</button>
      <button data-action="fav" data-i="${c.index}" aria-label="Favorito ${h(c.name)}" aria-pressed="${fav}" class="${fav?'selected':''}">${fav?'♥':'♡'}</button>
      ${compareButton(c)}</div></div></article>`;
  }
  function auth(target,reg=false){
    after=target;
    if(!connected)return page('offline','ACESSO','Conexão indisponível',note('Aguarde um minuto e atualize a página. Enquanto isso, você pode explorar a coleção e o Studio.'));
    page('auth',data.mode==='supabase'?'CONTA / SUPABASE':'CONTA LOCAL',reg?'Crie sua conta.':'Entre na sua garagem.',
      '<div class="loginLayout"><div class="loginPhoto"></div><form id="authForm">'+
      note(reg?'Anuncie seu carro e salve seus projetos no Studio.':'Acesse seus anúncios, mensagens e configurações.')+
      (reg?input('Nome público','name','','required minlength="2" maxlength="60" autocomplete="name"'):'')+
      input('E-mail','email','','required type="email" maxlength="180" autocomplete="username"')+
      input('Senha','password','','required type="password" minlength="8" maxlength="128" placeholder="Mínimo de 8 caracteres" autocomplete="'+(reg?'new':'current')+'-password"')+
      (reg?input('Repita a senha','repeat','','required type="password" autocomplete="new-password"'):'')+
      submit(reg?'Criar conta':'Entrar')+btn(reg?'login':'register',reg?'Já tenho conta':'Criar conta grátis','','linkBtn')+'</form></div>');
    bind('authForm',async b=>{
      if(reg&&b.password!==b.repeat)throw Error('As senhas não coincidem.');
      await sync;
      const reply=await request(reg?'register':'login',b);
      if(reply.pending){
        auth(after);
        $('#authForm input[name=email]').value=b.email;
        say('Confira sua caixa de entrada e o spam. Após confirmar o e-mail, volte aqui e faça login. Se já tem conta, entre com sua senha.');
        return;
      }
      update(reply);
      if(after==='create')edit();
      else if(after.startsWith('chat-')){const a=ad(after.slice(5));if(a&&!own(a))return thread(a.id,a.owner,a.seller);panel()}
      else panel();
    });
  }
  function bind(id,fn){
    const form=$('#'+id);
    form.onsubmit=async e=>{
      e.preventDefault();if(form.dataset.busy)return;
      const b=formData(form);form.dataset.busy='1';msg.hidden=true;
      const buttons=form.querySelectorAll('button[type=submit]');
      buttons.forEach(t=>t.disabled=true);
      try{await fn(b,e.submitter,form)}catch(err){fail(err)}
      finally{delete form.dataset.busy;buttons.forEach(t=>t.disabled=false)}
    };
  }
  function seller(u){
    return '<div class="seller"><i>'+h(u.name.charAt(0).toUpperCase())+'</i><div><b>'+h(u.name)+'</b>'+
      note([h(u.city),'Membro desde '+new Date(u.created).toLocaleDateString('pt-BR')].filter(Boolean).join(' · '))+'</div></div>'+ (u.bio?'<p class="bio">'+h(u.bio)+'</p>':'');
  }
  function adLine(a){
    return '<article class="adLine">'+cover(a)+'<div class="adCopy"><small class="status '+a.status+'">'+flags[a.status]+(a.state?' · '+previews[a.state]:'')+'</small><h3>'+h(name(a))+'</h3>'+
      note(a.year+' · '+number(a.km)+' km · '+price(a))+row(btn('view','Ver',a.id),btn('edit','Editar',a.id),btn('preview','Modelo 3D',a.id),
      a.status==='rascunho'?'':btn('status',a.status==='publicado'?'Pausar':'Republicar',a.id),
      ['publicado','pausado'].includes(a.status)?btn('sold','Marcar vendido',a.id):'',btn('remove','Excluir',a.id,'del'))+'</div></article>';
  }
  function panel(){
    if(!data.user)return auth('panel');
    const list=data.ads.filter(own);
    page('panel',data.mode==='supabase'?'SUPABASE / VENDEDOR':'LOCAL / VENDEDOR','Minha conta',seller(data.user)+row(btn('profile','Editar perfil'),btn('inbox','Mensagens'+(data.unread?' ('+data.unread+')':'')),btn('mygarage','Garagem'),btn('exit','Sair'))+
      '<div class="between"><h3>Meus anúncios ('+list.length+')</h3>'+btn('create','Anunciar carro →','','primary')+'</div>'+
      (list.map(adLine).join('')||'<div class="av-box">'+note('Nenhum anúncio ainda. Adicione as fotos e os dados do seu veículo para começar.')+'</div>')+
      '<div class="av-foot">'+btn('account','Atualizar ↻','','linkBtn')+btn('providers','Integrações','','linkBtn')+'</div>');
  }
  function profile(){
    const u=data.user;
    page('profile','CONTA','Seu perfil',btn('panel','← Voltar','','linkBtn')+
      '<form id="profileForm">'+note('E-mail privado · '+h(u.email))+'<div class="fields">'+input('Nome público','name',u.name,'required minlength="2" maxlength="60"')+input('Cidade / UF','city',u.city,'maxlength="70"')+
      '</div><label>Sobre você<textarea name="bio" maxlength="360" placeholder="Apresente-se para os compradores.">'+h(u.bio)+'</textarea></label>'+
      submit('Salvar perfil')+'</form><details><summary>Alterar senha</summary><form id="pw">'+input('Senha atual','current','','type="password" required autocomplete="current-password"')+
      input('Nova senha','password','','type="password" required minlength="8" maxlength="128" autocomplete="new-password"')+submit('Alterar senha')+'</form></details>'+
      '<details><summary>Excluir minha conta</summary><form id="erase">'+note(data.mode==='supabase'?'Isso exclui permanentemente a conta de autenticação deste projeto Supabase e os dados do AutoVerse, incluindo anúncios e mensagens.':'Isso remove permanentemente sua conta, os anúncios, as fotos, as mensagens e a garagem deste banco.')+
      input('Senha atual','current','','type="password" required autocomplete="current-password"')+input('Digite EXCLUIR','confirm','','required pattern="EXCLUIR"')+submit('Excluir definitivamente')+'</form></details>');
    bind('profileForm',async b=>{update(await request('profile',b));panel();say('Perfil atualizado.')});
    bind('pw',async(b,_,f)=>{await request('password',b);f.reset();say('Senha atualizada. As outras sessões foram encerradas.')});
    bind('erase',async b=>{await sync;await request('delete-account',b);location.replace('/')});
  }
  const serviceLabels={simples:'Simples API · Placa e foto da placa',carnet:'CarNET via RapidAPI · Foto do carro',carimages:'CarImages · Catálogo 3D',meshy:'Meshy · Geração com fotos'};
  function services(){
    page('providers','CONEXÕES','Integrações',btn('panel','← Minha conta','','linkBtn')+
     note('O cadastro manual, as fotos e a busca na coleção estão disponíveis. Integrações externas são opcionais.')+
     Object.entries(serviceLabels).map(([k,v])=>'<div class="between"><strong>'+v+'</strong><small class="status">'+(data.services[k]?'Configurada':'Desativada')+'</small></div>').join('')+
     note('O status indica a presença da configuração. O provedor valida o acesso a cada chamada. Nunca informe chaves na descrição de um anúncio.'));
  }
  async function inbox(){
    const list=await request('messages'),seen=new Set(),rows=[];
    for(const m of list){
      const who=m.sender===data.user.id?m.recipient:m.sender,key=m.vehicle+'/'+who;
      if(seen.has(key))continue;seen.add(key);
      const has=list.some(x=>x.vehicle===m.vehicle&&x.sender===who&&!x.seen);
      rows.push('<button type="button" class="threadLink" data-av="thread" data-id="'+m.vehicle+'" data-user="'+who+'" data-name="'+h(m.other)+'"><strong>'+(has?'● ':'')+h(m.other)+' · '+h(name(m))+'</strong><span>'+h(m.body.slice(0,85))+'</span></button>');
    }
    page('inbox','CONVERSAS','Mensagens',row(btn('panel','← Minha conta'),btn('inbox','Atualizar ↻'))+(rows.join('')||note('Nenhuma conversa. Abra um anúncio e escolha “Falar com o vendedor”.')));
  }
  async function thread(vehicle,who,person){
    const list=(await request('messages')).filter(m=>m.vehicle===vehicle&&(m.sender===who||m.recipient===who)).reverse();
    if(list.some(m=>m.sender===who&&!m.seen))await request('message/seen',{vehicle,to:who});
    const a=ad(vehicle);
    page('thread','MENSAGENS',person,row(btn('inbox','← Conversas'),a?btn('view','Ver anúncio',vehicle):'')+note(a?h(name(a)):list.length?h(name(list[0])):'')+
      '<div class="conversation">'+list.map(m=>'<div class="bubble '+(m.sender===who?'':'mine')+'">'+h(m.body)+'<small>'+new Date(m.created).toLocaleString('pt-BR')+'</small></div>').join('')+'</div>'+
      '<form id="send"><label>Sua mensagem<textarea maxlength="1200" name="text" required placeholder="Olá, o carro está disponível?"></textarea></label>'+submit('Enviar mensagem')+'</form>'+note('Evite enviar documentos, senhas ou comprovantes. Nenhum pagamento é realizado pelo AutoVerse.'),vehicle);
    const log=$('.conversation');log.scrollTop=log.scrollHeight;
    bind('send',async b=>{await request('message',{to:who,vehicle,text:b.text});await thread(vehicle,who,person)});
    const last=list.at(-1)?.id;
    const watch=async()=>{
      if(screenId!=='thread'||activeId!==vehicle||!hub.open)return;
      try{
        const fresh=(await request('messages')).find(m=>m.vehicle===vehicle&&(m.sender===who||m.recipient===who));
        if(screenId!=='thread'||activeId!==vehicle||!hub.open)return;
        if(fresh?.id!==last&&!$('#send textarea').value&&!$('#send').dataset.busy)return await thread(vehicle,who,person);
      }catch{}
      poll=setTimeout(watch,8000);
    };
    poll=setTimeout(watch,8000);
  }
  let draft=[],reading=false;
  const viewNames=['Frente · capa','Lado esquerdo','Traseira','Lado direito','Extra 1','Extra 2','Extra 3','Extra 4'];
  // Até oito JPEG com espaço para o restante dos dados do anúncio.
  function encodePhoto(source){
    let canvas=source;
    while(true){
      for(const q of [.86,.78,.70,.61]){
        const uri=canvas.toDataURL('image/jpeg',q);
        if(uri.length<=490000)return uri;
      }
      if(Math.min(canvas.width,canvas.height)<42)throw Error('Reduza o tamanho da foto.');
      const smaller=document.createElement('canvas');
      smaller.width=Math.round(canvas.width*.8);
      smaller.height=Math.round(canvas.height*.8);
      smaller.getContext('2d').drawImage(canvas,0,0,smaller.width,smaller.height);
      canvas=smaller;
    }
  }
  async function reduce(file){
    if(!file||!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>12582912)throw Error('Escolha JPEG, PNG ou WebP de até 12 MB.');
    const img=await createImageBitmap(file).catch(()=>null);
    if(!img)throw Error('Não consegui ler a foto.');
    const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(img.width,img.height));
    canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
    if(Math.min(canvas.width,canvas.height)<32)throw Error('Imagem pequena demais.');
    return encodePhoto(canvas);
  }
  function thumbs(){
    $('#uploads').innerHTML=draft.map((item,i)=>'<div class="shot"><img alt="'+viewNames[i]+'" src="'+(item.startsWith('data:')?item:pic(item))+'"><small>'+viewNames[i]+'</small>'+btn('mask','Ocultar dados',i,'hideData')+row(i>0?btn('move','←',i):'',btn('cut','Remover',i),i<draft.length-1?btn('next','→',i):'')+'</div>').join('');
    $('#photoN').textContent=draft.length+' / 8';
  }
  // A máscara é incorporada à cópia JPEG. A imagem de origem permanece no computador.
  async function maskPhoto(id){
    const index=Number(id),item=draft[index],current=draft;
    const img=new Image();
    img.src=item.startsWith('data:')?item:pic(item);
    try{await img.decode()}catch{throw Error('Não foi possível abrir a foto.')}
    if(!hub.open||screenId!=='edit'||current!==draft||draft[index]!==item)return;
    const editBox=document.createElement('dialog');
    editBox.className='redaction';editBox.setAttribute('aria-labelledby','mask-title');
    editBox.innerHTML='<h3 id="mask-title">Ocultar dados na imagem</h3>'+
      note('Arraste sobre uma placa, rosto ou endereço. Faça quantas marcações precisar. A cobertura fica gravada na cópia do anúncio.')+
      '<canvas aria-label="Arraste para cobrir parte da foto"></canvas>'+
      '<div class="av-row"><button type="button">Cancelar</button><button type="button" disabled>Desfazer</button><button class="primary" type="button" disabled>Aplicar à foto</button></div>';
    hub.append(editBox);
    const canvas=editBox.querySelector('canvas'),ctx=canvas.getContext('2d');
    const [cancel,undo,apply]=editBox.querySelectorAll('button');
    canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    const boxes=[];
    let anchor=null;
    function draw(active){
      ctx.drawImage(img,0,0);ctx.fillStyle='#141513';
      for(const rect of boxes)ctx.fillRect(...rect);
      if(active)ctx.fillRect(...active);
      undo.disabled=apply.disabled=!boxes.length;
    }
    function point(e){
      const r=canvas.getBoundingClientRect();
      return [Math.round((e.clientX-r.left)*canvas.width/r.width),Math.round((e.clientY-r.top)*canvas.height/r.height)];
    }
    function box(e){
      const [x,y]=point(e);
      return [anchor.x,anchor.y,x-anchor.x,y-anchor.y];
    }
    canvas.onpointerdown=e=>{
      if(anchor||e.button!==0)return;
      const [x,y]=point(e);canvas.setPointerCapture(e.pointerId);
      anchor={x,y,key:e.pointerId};
    };
    canvas.onpointermove=e=>{if(anchor?.key===e.pointerId)draw(box(e))};
    canvas.onpointercancel=e=>{if(anchor?.key===e.pointerId){anchor=null;draw()}};
    canvas.onpointerup=e=>{
      if(anchor?.key!==e.pointerId)return;
      const r=box(e);
      if(Math.abs(r[2])>2&&Math.abs(r[3])>2)boxes.push(r);
      anchor=null;draw();
    };
    cancel.onclick=()=>editBox.close();
    undo.onclick=()=>{boxes.pop();draw()};
    apply.onclick=()=>{
      draw();
      let masked;
      try{masked=encodePhoto(canvas)}catch(e){editBox.querySelector('p').textContent=e.message;return}
      draft[index]=masked;thumbs();$('#adForm').elements.confirm.checked=false;
      editBox.close();say('Área ocultada. Salve o anúncio para guardar a cópia.');
    };
    editBox.onclose=()=>editBox.remove();
    draw();editBox.showModal();
  }
  function edit(a){
    if(!data.user)return auth('create');
    const v=a||{city:data.user.city},s=data.services;
    draft=a?[...a.photos]:[];
    const opts=[['manual','Preencher manualmente',true],['placa','Digitar a placa',s.simples],['ocr','Ler foto da placa',s.simples],['foto','Reconhecer pela carroceria',s.carnet]];
    page('edit','VENDA SEU CARRO',a?'Editar anúncio':'Novo anúncio',
      btn('panel','← Meus anúncios','','linkBtn')+
      '<div class="av-box"><h3>01 &nbsp; Identificação</h3><label>Forma de cadastro<select id="mode">'+opts.map(([key,title,on])=>'<option value="'+key+'" '+(on?'':'disabled')+'>'+title+(on?'':' · sem chave')+'</option>').join('')+'</select></label><div id="autoFill"></div>'+
      note('A identificação automática é opcional. Use as integrações configuradas pelo administrador para sugerir dados e revise os campos abaixo.')+'</div>'+
      '<form id="adForm"><div class="fields">'+input('Marca','brand',v.brand,'required maxlength="45" placeholder="Mercedes-Benz" list="brands"')+
      '<datalist id="brands">'+[...new Set([...originais.map(v=>v[2]),'Mercedes-Benz','Honda','Hyundai','Fiat','Toyota','Renault','Volkswagen','BYD','Jeep'])].map(x=>'<option>'+x+'</option>').join('')+'</datalist>'+
      input('Modelo','model',v.model,'required maxlength="75" list="suggestions" placeholder="GLS 580"')+'<datalist id="suggestions"><option>GLS 580</option><option>S63 Brabus</option><option>Senna</option><option>One:1</option><option>Mountain Bike</option></datalist>'+
      input('Versão','version',v.version,'maxlength="65" placeholder="Ex. 4MATIC"')+
      input('Geração','generation',v.generation,'maxlength="60" placeholder="Opcional"')+
      input('Ano-modelo','year',v.year,'type="number" min="1886" max="'+(new Date().getFullYear()+1)+'" required')+
      select('Categoria','category',data.categories,v.category)+
      input('Cor','color',v.color,'maxlength="32" required')+input('Quilometragem (km)','km',v.km,'type="number" min="0" max="9999999" required')+
      select('Câmbio','gearbox',['Automático','Manual','CVT','Automatizado','Outro'],v.gearbox)+
      select('Combustível','fuel',['Flex','Gasolina','Etanol','Diesel','Elétrico','Híbrido','GNV','Outro'],v.fuel)+
      input('Potência (cv) · opcional','power',v.power,'type="number" min="1" max="9999"')+input('0 a 100 km/h (s) · opcional','sprint',v.sprint,'type="number" min=".1" max="100" step=".1"')+
      input('Cidade / UF','city',v.city,'required maxlength="70" placeholder="Curitiba / PR"')+
      input('Preço (R$)','price',a?v.price_cents/100:'','required type="number" min="1" step=".01" max="999999999" placeholder="85000"')+'</div>'+
      '<label>Descrição<textarea name="description" maxlength="1800" placeholder="Conservação, revisões, acessórios e detalhes importantes.">'+h(v.description)+'</textarea></label>'+
      '<div class="between"><h3>02 &nbsp; Fotos reais</h3><span id="photoN"></span></div>'+note('A primeira foto será a capa. Para gerar o 3D, ordene frente, lado esquerdo, traseira e lado direito. Use “Ocultar dados” nas miniaturas para cobrir placas, rostos e endereços antes de enviar.')+
      '<label class="uploadArea">＋ Adicionar fotos<input id="pick" type="file" accept="image/jpeg,image/png,image/webp" multiple><small>JPEG, PNG ou WebP · até 12 MB cada</small></label><div id="uploads"></div>'+
      '<h3>03 &nbsp; Revisão</h3>'+note('Depois de salvar, o sistema verifica o acervo. Você poderá escolher o 3D ou manter apenas as fotos.'+(a?.state?' Alterar a identificação ou as fotos remove a prévia atual.':''))+
      '<label class="av-check"><input name="confirm" type="checkbox">Confirmo a identificação e os dados do veículo, tenho autorização para anunciar e revisei as fotos.</label>'+
      row('<button type="submit" name="post" value="publish" class="primary">'+(a?.status==='publicado'?'Salvar alterações':'Publicar anúncio')+'</button>','<button type="submit" name="post" value="draft">Salvar rascunho</button>')+
      note('O rascunho exige os dados básicos do veículo e fica privado. Um anúncio salvo como rascunho sai da coleção pública.')+'</form>',a?.id);
    thumbs();
    $('#pick').onchange=async e=>{
      const el=e.target,files=[...el.files];el.value='';
      if(draft.length+files.length>8)return say('Limite de 8 fotos por anúncio.',true);
      const current=draft;reading=true;el.disabled=true;
      try{
        for(const file of files)current.push(await reduce(file));
        if(current===draft&&$('#adForm')){$('#adForm').elements.confirm.checked=false;say('Fotos preparadas. Confira a ordem.');}
      }catch(e){fail(e)}finally{el.disabled=false;reading=false;if(current===draft&&$('#uploads'))thumbs()}
    };
    $('#mode').onchange=e=>{
      const mode=e.target.value;
      $('#autoFill').innerHTML=mode==='manual'?'':'<form id="auto">'+(mode==='placa'?input('Placa privada','plate','','required maxlength="10" autocomplete="off" placeholder="ABC1D23"'):'<label>Foto para identificação<input id="detectFile" type="file" required accept="image/jpeg,image/png,image/webp"></label>')+
        check('allowed','Autorizo o envio a '+(mode==='foto'?'CarNET via RapidAPI':'Simples API')+' para identificação. A consulta pode consumir créditos. Esta imagem não vai para o anúncio.')+submit('Consultar veículo')+'</form>';
      if(mode!=='manual')bind('auto',async(b,_,form)=>{
        say('Consultando o veículo…');
        const photo=mode!=='placa'?await reduce($('#detectFile').files[0]):undefined;
        const res=await request('identify',{mode,permission:true,plate:b.plate,photo});
        if(!form.isConnected)return;
        const inputs=$('#adForm').elements;
        for(const key of ['brand','model','year','version','generation','color'])inputs[key].value=res[key]||'';
        inputs.confirm.checked=false;form.reset();
        say('Confira a sugestão, o ano e a versão antes de publicar.');
      });
    };
    bind('adForm',async(b,button,f)=>{
      if(reading)throw Error('Aguarde o processamento das fotos.');
      const status=button?.value==='draft'?'rascunho':'publicado';
      if(status==='publicado'&&(!draft.length||!b.confirm))throw Error('Adicione ao menos uma foto e marque a confirmação para publicar.');
      say('Salvando o anúncio…');
      const result=await request('ads'+(a?'/'+a.id:''),{...b,status,confirm:!!b.confirm,photos:draft});
      await refresh();
      if(!f.isConnected)return;
      preview(ad(result.id));say(status==='publicado'?'Anúncio publicado com as fotos.':'Rascunho salvo.');
    });
  }
  function preview(a){
    const wait=['fila','enviando','processando'].includes(a.state), ext=data.services.carimages, gen=data.services.meshy;
    let body=row(btn('panel','← Meus anúncios'),btn('edit','Editar fotos e dados',a.id))+
      '<div class="avLine">'+cover(a)+'<div><strong>'+h(name(a))+'</strong>'+note(a.year+' · '+flags[a.status])+'</div></div>';
    if(a.state){
      body+='<div class="av-box"><h3>'+previews[a.state]+'</h3>'+note(h(a.previewMessage||'O 3D aparece como referência junto às fotos.'))+
        (a.source==='local'?btn('studio','Abrir Studio →',a.localId):['revisar','aprovado'].includes(a.state)?modelArea(a):'')+
        (a.state==='revisar'?'<form id="approval">'+check('reviewed','Carreguei e revisei o modelo 3D. Confirmo a correspondência do veículo e o direito de exibição.')+submit('Aprovar 3D')+'</form>':'')+
        (!wait?btn('clear','Remover prévia',a.id,'del'):note(data.mode==='supabase'?'Mantenha sua conta conectada até concluir a geração.':'Pode fechar o painel. O servidor continua trabalhando em segundo plano.')+(data.mode==='supabase'&&Date.now()-a.updated>3600000?btn('clear','Desvincular tarefa antiga',a.id,'del'):''))+'</div>';
    }else{
      if(a.match){
        const c=byModel.get(a.match.id);
        body+='<div class="av-box"><div class="avLine">'+image(c)+'<div><strong>Modelo encontrado no Studio</strong>'+note(h(a.match.name))+'</div></div>'+
          note('Compare com seu veículo. O ano e a geração não foram verificados automaticamente. O uso comercial dos arquivos originais depende de licença.')+btn('studio','Conferir no Studio →',c.id)+
          '<form id="useLocal">'+check('match','Conferi o modelo e a geração e tenho direito de exibi-lo neste contexto.')+submit('Usar 3D da biblioteca')+'</form></div>';
      }else body+=note('Não encontramos um modelo 3D correspondente na biblioteca local.');
      body+='<div class="av-box"><h3>Buscar no catálogo 3D</h3>'+note(ext?'Envia marca, modelo e ano à CarImages. A busca utiliza requisições do seu plano.':'CarImages desativada. O administrador pode ativar o catálogo na hospedagem.')+
        (ext?btn('find3d','Buscar na CarImages',a.id)+'<div id="choices3d"></div>':'')+'</div>'+
        '<div class="av-box"><h3>Gerar a partir das fotos</h3>'+
        note(!gen?'Meshy desativada. É preciso uma chave, um plano habilitado e um limite mensal no servidor.':a.photos.length<4?'Adicione quatro fotos do carro para gerar a prévia.':'A Meshy receberá as quatro primeiras imagens do anúncio. A geração consome créditos do plano.')+
        (gen&&a.photos.length>=4?'<form id="mesh"><div class="angles4">'+a.photos.slice(0,4).map((p,i)=>'<div><img src="'+pic(p)+'" alt=""><small>'+viewNames[i]+'</small></div>').join('')+'</div>'+
        check('review','Revisei a ordem das vistas, tenho direitos sobre as imagens e removi placas, pessoas e dados identificáveis.')+
        check('cost','Autorizo o envio das quatro imagens e o consumo de créditos da Meshy.')+submit('Solicitar geração paga')+'</form>':'')+'</div>';
    }
    page('preview','VISUALIZAÇÃO','Modelo 3D',body+row(btn('panel','Concluir','','primary'),btn('view','Ver anúncio',a.id)),a.id);
    if($('#useLocal'))bind('useLocal',()=>mutate(a.id,'local',{confirm:true},true));
    if($('#approval')){
      $('#approval button').disabled=true;
      $('#approval input').disabled=true;
      bind('approval',()=>mutate(a.id,'approve',{confirm:true},true));
    }
    if($('#mesh'))bind('mesh',()=>mutate(a.id,'generate',{authorized:true,confirm:true},true));
    if(wait)poll=setTimeout(async()=>{
      try{await refresh();if(hub.open&&screenId==='preview'&&activeId===a.id&&ad(a.id))preview(ad(a.id))}catch(e){fail(e)}
    },10000);
  }
  function modelArea(a){
    return '<div class="glbZone">'+btn('model','Carregar 3D · giro e zoom',a.id)+'</div>'+note('3D ilustrativo. Use as fotos reais para avaliar o estado do veículo.');
  }
  async function model(a,button){
    const zone=button.parentElement;
    say('Carregando a prévia…');
    const url=a.source==='meshy'?'/api/glb/'+a.id:(await request('external/'+a.id)).url;
    if(!customElements.get('model-viewer'))await import('./vendor/model-viewer.min.js').catch(()=>{throw Error('Não foi possível carregar o visualizador. Verifique sua conexão.')});
    if(!zone.isConnected)return;
    const viewer=document.createElement('model-viewer');
    viewer.setAttribute('camera-controls','');viewer.setAttribute('shadow-intensity','1');
    viewer.setAttribute('alt',name(a));viewer.setAttribute('loading','eager');
    viewer.addEventListener('load',()=>{
      if(!zone.isConnected)return;
      if($('#approval')){$('#approval input').disabled=false;$('#approval button').disabled=false}
      say('Arraste para girar e use o gesto de pinça ou a roda do mouse para aproximar.');
    });
    viewer.addEventListener('error',()=>{say('Modelo indisponível. Tente novamente ou consulte as fotos.',true);zone.replaceChildren(button)});
    viewer.src=url;zone.replaceChildren(viewer);
  }
  function view(a,finance=false){
    const c=byModel.get(a.id), specs=[['Ano-modelo',a.year],['Rodagem',number(a.km)+' km'],['Versão',a.version],['Geração',a.generation],['Cor',a.color],['Carroceria',a.category],['Câmbio',a.gearbox],['Combustível',a.fuel],['Potência',a.power?a.power+' cv':''],['0 a 100 km/h',a.sprint?number(a.sprint)+' s':'']];
    page('view',flags[a.status].toUpperCase()+' / PARTICULAR',name(a),
      (a.photos.length?'<div class="mainPic"><img id="fullPic" src="'+pic(a.photos[0])+'" alt="'+h(name(a))+'"></div><div class="thumbBar">'+a.photos.map((id,i)=>'<button type="button" data-av="pic" data-id="'+id+'" aria-label="Foto '+(i+1)+'"><img src="'+pic(id)+'" alt=""></button>').join('')+'</div>':note('Ainda sem fotos.'))+
      '<div class="between"><strong class="bigPrice">'+price(a)+'</strong><span>'+h(a.city)+'</span></div>'+
      row(own(a)?btn('panel','Meus anúncios'):btn('contact','Falar com o vendedor',a.id,'primary'),
        own(a)?btn('preview','Gerenciar 3D',a.id):'',c?btn('star',favorites.has(c.index)?'♥ Salvo':'♡ Salvar',a.id):'',
        c?btn('compar',selected.has(a.id)?'✓ Comparar':'+ Comparar',a.id):'',selected.size>=2?btn('tabCompare','Ver comparação'):'')+
      '<div class="specGrid">'+specs.filter(x=>x[1]).map(([label,val])=>'<div><small>'+label+'</small><b>'+h(val)+'</b></div>').join('')+'</div>'+
      (a.description?'<p class="bio">'+h(a.description)+'</p>':'')+
      (a.state==='aprovado'?a.source==='local'?btn('studio','Ver modelo de referência no Studio →',a.localId)+note('Modelo ilustrativo. Preços e acessórios no Studio são demonstrativos.'):modelArea(a):'')+
      '<div class="av-box">'+seller({name:a.seller,city:a.sellerCity,bio:a.bio,created:a.memberSince})+btn('seller','Ver outros anúncios deste vendedor',a.id,'','')+'</div>'+
      '<details '+(finance?'open':'')+' id="avFinance"><summary>Simular compra</summary><form id="sim"><div class="fields">'+input('Entrada (%)','down',30,'type="number" min="0" max="100" step=".01" required')+
      input('Prazo em meses','months',48,'type="number" min="1" max="120" required')+input('Juros mensais (%)','rate',1.5,'type="number" min="0" max="10" step=".01" required')+'</div>'+submit('Calcular parcelas')+
      '<output id="payment"></output>'+note('Estimativa pelo sistema Price. A simulação não reserva o veículo nem gera uma cobrança.')+'</form></details>',a.id);
    bind('sim',b=>{
      const r=Number(b.rate)/100,n=Number(b.months),full=a.price_cents/100,down=Math.round(full*b.down)/100;
      const payment=(full-down)*(r?r/(1-(1+r)**(-n)):1/n);
      $('#payment').textContent=paymentText({payment,down,months:n,total:Math.round((down+n*payment)*100)/100});
    });
    $('#sim').oninput=()=>$('#payment').textContent='';
    if(finance)$('#avFinance').scrollIntoView({block:'nearest'});
  }
  async function mutate(id,action,body,toPreview=false){
    await request('ads/'+id+'/'+action,body);await refresh();
    if(toPreview)return preview(ad(id));
    panel();say(action==='delete'?'Anúncio excluído.':'Anúncio atualizado.');
  }
  const actions={
    market:async()=>{if(connected)await refresh();filter('anuncios')},
    refresh:async()=>{await refresh();toast('Coleção atualizada.')},
    account:async()=>{if(!offline)await refresh();panel()},
    create:async()=>{if(!offline)await refresh();edit()},
    panel,providers:services,profile,inbox,
    login:()=>auth(after),register:()=>auth(after,true),
    exit:async()=>{await sync;await request('logout',{});location.replace('/')},
    close:()=>hub.close(),mygarage:()=>{hub.close();openGarage(true)},
    view:id=>view(ad(id)),edit:id=>edit(ad(id)),preview:id=>preview(ad(id)),
    pic:id=>$('#fullPic').src=pic(id),
    studio:id=>{hub.close();goStudio(byModel.get(id))},
    mask:maskPhoto,
    move:id=>{const i=+id;[draft[i-1],draft[i]]=[draft[i],draft[i-1]];thumbs()},
    next:id=>{const i=+id;[draft[i+1],draft[i]]=[draft[i],draft[i+1]];thumbs()},
    cut:id=>{draft.splice(+id,1);thumbs()},
    status:id=>mutate(id,'status',{status:ad(id).status==='publicado'?'pausado':'publicado'}),
    sold:id=>mutate(id,'status',{status:'vendido'}),
    remove:id=>page('delete','CONFIRMAÇÃO','Excluir anúncio?',note('O anúncio de '+h(name(ad(id)))+', as fotos, a prévia e as conversas vinculadas serão apagados permanentemente.')+row(btn('panel','Cancelar'),btn('delete','Excluir definitivamente',id,'del'))),
    delete:id=>mutate(id,'delete',{confirm:true}),
    clear:id=>page('clear','VISUALIZAÇÃO','Remover prévia?',note('O 3D será desvinculado do anúncio. Um modelo gerado e guardado neste anúncio será apagado. As fotos continuam na galeria.')+row(btn('preview','Cancelar',id),btn('drop','Remover prévia',id,'del'))),
    drop:id=>mutate(id,'clear',{},true),
    find3d:async id=>{
      say('Buscando gerações compatíveis…');
      const choices=await request('ads/'+id+'/options',{});
      if(!$('#choices3d')||activeId!==id)return;
      say('Confira a carroceria e a geração.');
      $('#choices3d').innerHTML=choices.map(c=>btn('pick3d',h(c.name),c.ref)).join('');
    },
    pick3d:ref=>mutate(activeId,'external',{ref},true),
    model:(id,button)=>model(ad(id),button),
    contact:id=>data.user?thread(id,ad(id).owner,ad(id).seller):auth('chat-'+id),
    thread:(id,b)=>thread(id,Number(b.dataset.user),b.dataset.name),
    seller:id=>{
      const a=ad(id);
      page('seller','PERFIL PÚBLICO',a.seller,btn('view','← Voltar ao anúncio',id,'linkBtn')+
       seller({name:a.seller,city:a.sellerCity,bio:a.bio,created:a.memberSince})+
       data.ads.filter(b=>b.owner===a.owner&&b.status==='publicado').map(b=>'<div class="avLine">'+cover(b)+'<div><strong>'+h(name(b))+'</strong>'+note(price(b))+btn('view','Ver anúncio',b.id)+'</div></div>').join(''));
    },
    star:id=>{
      const c=byModel.get(id);
      if(favorites.has(c.index))favorites.delete(c.index);else favorites.add(c.index);
      saveFav(c);render();view(ad(id));
    },
    compar:id=>{
      if(selected.size===3&&!selected.has(id))return say('Remova um dos três modelos da comparação.',true);
      toggleComparison(byModel.get(id));view(ad(id));
    },
    tabCompare:()=>{hub.close();compare()}
  };
  document.addEventListener('click',async e=>{
    const button=e.target.closest('[data-av]');
    if(!button||button.disabled)return;
    if(['move','next','cut'].includes(button.dataset.av))$('#adForm').elements.confirm.checked=false;
    button.disabled=true;
    try{await actions[button.dataset.av](button.dataset.id,button)}
    catch(err){fail(err)}
    finally{button.disabled=false}
  });
  document.querySelectorAll('[data-list]').forEach(b=>b.onclick=()=>filter(b.dataset.list));
  $('#salesBanner').innerHTML='<div><h3>Venda seu carro.</h3>'+note('Anuncie com fotos reais e adicione uma prévia 3D quando disponível.')+'</div>'+btn('create','Criar anúncio →','','primary');
  // O link de confirmação do Supabase pode incluir tokens no fragmento da URL.
  // O aplicativo mantém as credenciais no servidor e solicita um novo login.
  const params=new URLSearchParams(location.hash.slice(1));
  const query=new URLSearchParams(location.search);
  const confirmation=!offline && params.has('access_token') && params.get('type')==='signup';
  const authError=!offline && (params.has('error') || query.has('error') || params.has('error_code') || query.has('error_code'));
  if(confirmation||authError||params.has('access_token')||params.has('refresh_token'))history.replaceState(null,'',location.pathname);
  const ready=offline?Promise.reject():refresh();
  ready.then(()=>{
    if(authError&&!data.user){
      auth('panel');
      say('O link de confirmação pode ter expirado ou já ter sido usado. Tente entrar. Se o e-mail ainda precisar de confirmação, use o link mais recente.',true);
    }else if(confirmation&&data.mode==='supabase'&&!data.user){
      auth('panel');
      say('E-mail confirmado. Entre com o seu e-mail e a senha escolhida.');
    }
  }).catch(err=>{
    $('#offline').hidden=false;
    if(!offline){
      $('#offline').textContent=(err?.message||'Servidor indisponível.')+' Atualize a página para reconectar.';
      $('#dbLabel').textContent='Sem conexão';
    }
  });
  return {card,detail:(c,finance)=>{if(modal.open)modal.close();view(c.ad,finance)},saveCompare,saveFav,saveDesign,saveOrder,
    get user(){return data.user},get designs(){return data.designs}};
})();

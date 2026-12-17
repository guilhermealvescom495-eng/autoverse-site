// Supabase Auth + PostgREST + Storage. Usa apenas a chave publicável e a sessão do usuário.
import {check,str,uid,digest,num,localModel,cats,vehicle,jpeg,currentState,availableId} from './helpers.mjs';
const bucket='autoverse81', ttl=7*86400, validId=/^[a-f0-9]{48}$/;
const errors={
 AV_SESSION:[401,'Entre novamente para continuar.'],AV_MISSING:[404,'Anúncio ou arquivo indisponível.'],
 AV_BUSY:[409,'O veículo mudou ou possui uma geração em andamento. Atualize o painel.'],
 AV_DENIED:[403,'Você não tem acesso a esta operação.'],AV_BAD:[400,'Confira os dados informados.'],
 AV_LIMIT:[429,'Limite atingido. Tente novamente mais tarde.'],AV_FILES:[409,'Confira os arquivos e tente de novo.'],
 invalid_credentials:[401,'E-mail ou senha incorretos.'],email_not_confirmed:[403,'Confirme o e-mail antes de entrar.'],
 user_already_exists:[409,'Este e-mail já possui uma conta.'],weak_password:[400,'Escolha uma senha mais forte.'],
 email_address_invalid:[400,'Confira o e-mail informado.'],over_email_send_rate_limit:[429,'Limite de envio de e-mails atingido. Aguarde antes de repetir.'],
 email_address_not_authorized:[403,'O serviço de e-mail está restrito a contas de teste. Fale com o responsável pelo site.'],
 signup_disabled:[403,'O cadastro por e-mail está desligado no projeto Supabase.'],
 same_password:[400,'Escolha uma senha diferente da atual.'],PGRST202:[503,'O banco ainda não está disponível. Avise o responsável pelo site.']
};
export function supabase({DB,env,send,service,limit,read,settings}){
 const origin=String(env.SUPABASE_URL||'').replace(/\/$/,''),key=env.SUPABASE_PUBLISHABLE_KEY;
 check(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origin)&&/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key),'Confira a URL e a chave publicável do projeto Supabase.');
 const cache=new Map(),pending=new Map(),choices=new Map();
 const cookie='__Host-av81_'+digest(origin).slice(0,8);
 const {run,one,all}=DB;
 DB.db.exec("CREATE TABLE IF NOT EXISTS jobs_cloud(ref TEXT PRIMARY KEY, ad TEXT, actor TEXT, remote TEXT, updated INTEGER)");
 const actor=id=>digest(origin+'/'+id);
 async function fetchCloud(path,s,{method='GET',json,raw,type,bytes=false}={}){
  const headers={apikey:key};
  if(s) headers.Authorization='Bearer '+s.access_token;
  if(json!==undefined||raw) headers['Content-Type']=type||'application/json';
  let result;
  try{
   result=await send(origin+path,{method,headers,body:raw||JSON.stringify(json),redirect:'error',signal:AbortSignal.timeout(raw||bytes?90000:30000)});
  }catch{check(false,'Não foi possível acessar o Supabase. Confira sua internet e o status do projeto.',503)}
  if(bytes&&result.ok)return Buffer.from(await result.arrayBuffer());
  const data=await result.json().catch(()=>null);
  if(!result.ok){
    const known=errors[data?.error_code]||errors[data?.message]||errors[data?.code];
    if(Array.isArray(known))check(false,known[1],known[0]);
    if(result.status===429)check(false,'Limite de requisições atingido. Aguarde e tente novamente.',429);
    if(result.status===401)check(false,'Sessão expirada ou chave inválida. Entre novamente.',401);
    if(path.startsWith('/storage/'))check(false,'O arquivo não está disponível ou excede o limite do armazenamento.',result.status===404?404:409);
    if(path.startsWith('/auth/'))check(false,'O Supabase não concluiu a autenticação. Confira o e-mail, a senha e a configuração do projeto.',400);
    check(false,'Falha ao consultar o banco na nuvem. Verifique a instalação do AutoVerse no Supabase.',502);
  }
  return data;
 }
 const post=(path,s,json)=>fetchCloud(path,s,{method:'POST',json});
 const rpc=(s,op,b={})=>post('/rest/v1/rpc/autoverse81',s,{op,b});
 const login=(email,password)=>post('/auth/v1/token?grant_type=password',null,{email,password});
 const logout=(s,scope='local')=>post('/auth/v1/logout?scope='+scope,s,{});
 const getFile=(s,path)=>fetchCloud('/storage/v1/object/authenticated/'+bucket+'/'+path,s,{bytes:true});
 const upload=(s,path,raw,type)=>fetchCloud('/storage/v1/object/'+bucket+'/'+path,s,{method:'POST',raw,type});
 async function removeFiles(s,paths){
  for(let i=0;i<paths.length;i+=50)await fetchCloud('/storage/v1/object/'+bucket,s,{method:'DELETE',json:{prefixes:paths.slice(i,i+50)}});
 }
 function remember(session,res){
  check(session?.refresh_token&&session.access_token&&session.user?.id,'Sessão do Supabase inválida.',502);
  const s={access_token:session.access_token,user:{id:session.user.id,email:session.user.email},until:Date.now()+Math.min(3540,session.expires_in-30)*1000};
  cache.set(digest(session.refresh_token),s);
  res.setHeader('Set-Cookie',cookie+'='+encodeURIComponent(session.refresh_token)+'; Path=/; Max-Age='+ttl+'; HttpOnly; Secure; SameSite=Strict');
  for(const [k,item] of cache)if(item.until<Date.now())cache.delete(k);
  return s;
 }
 const forget=res=>res.setHeader('Set-Cookie',cookie+'=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict');
 async function session(req,res,client){
  const item=req.headers.cookie?.split(/; */).find(x=>x.startsWith(cookie+'='));
  if(!item)return null;
  let refresh;
  try{refresh=decodeURIComponent(item.slice(cookie.length+1));}catch{forget(res);return null;}
  if(!refresh||refresh.length>4096){forget(res);return null}
  const hash=digest(refresh);
  const old=cache.get(hash);
  if(old?.until>Date.now())return old;
  if(!pending.has(hash)){
   limit('refresh:'+client,180,60000);
   const wait=post('/auth/v1/token?grant_type=refresh_token',null,{refresh_token:refresh});
   pending.set(hash,wait);
   setTimeout(()=>pending.delete(hash),12000).unref();
  }
  try{return remember(await pending.get(hash),res)}
  catch(e){if(e.status===400||e.status===401){forget(res);return null}throw e}
 }
 async function state(s){
  const data=currentState(await rpc(s,'state'));
  for(const a of data.ads)if(data.user?.id===a.owner)a.match=localModel(DB,a);
  data.orders=data.orders.filter(o=>/^#[0-9a-f]{6}$/i.test(o.paint)&&[o.total,o.payment,o.down,o.months].every(Number.isFinite));
  return {...data,mode:'supabase',categories:cats,services:service.config};
 }
 async function route({req,res,route,k,action,get,ok,client}){
  if(!get)limit('writes:'+client,240,60000);
  if(!get&&['register','login'].includes(route)){
    limit('auth:'+client,24,60000);
    const b=await read(req,3000),email=str(b.email,180,5,'o e-mail').toLowerCase(),password=b.password;
    check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),'Confira o e-mail.');
    check(typeof password==='string'&&password.length>=8&&password.length<=128,'Use de 8 a 128 caracteres na senha.');
    const result=route==='register'?await post('/auth/v1/signup',null,{email,password,data:{name:str(b.name,60,2,'seu nome')}}):await login(email,password);
    if(route==='register'&&!result?.access_token)return ok({pending:true});
    const s=remember(result,res);
    return ok(await state(s));
  }
  const s=await session(req,res,client);
  if(get&&route==='state'){
   try{return ok(await state(s))}catch(e){
    if(s&&e.status===401){forget(res);return ok(await state(null))}throw e
   }
  }
  if(get&&['photo','glb','external'].includes(route)){
    const info=await rpc(s,route,{id:k});
    if(route==='external')return ok({url:await service.sign(actor(info.owner),info.ref)});
    const raw=await getFile(s,info.path);
    res.setHeader('Content-Type',route==='photo'?'image/jpeg':'model/gltf-binary');
    res.setHeader('Content-Length',raw.length);
    return res.end(raw);
  }
  if(!get&&route==='logout'){
    if(s){await logout(s).catch(()=>{});for(const [id,item] of cache)if(item===s)cache.delete(id)}
    forget(res);return ok({});
  }
  check(s,'Faça login para continuar.',401);
  if(get&&route==='messages')return ok(await rpc(s,'messages'));
  check(!get,'Rota inválida.',404);
  const b=await read(req,route==='ads'?23000000:route==='identify'?3000000:24000);
  const user=s.user.id,base=user+'/',who=actor(user);
  if(route==='profile'){
    await rpc(s,'profile',{name:str(b.name,60,2),city:str(b.city,70),bio:str(b.bio,360)});
    return ok(await state(s));
  }
  if(route==='password'||route==='delete-account'){
    check(typeof b.current==='string'&&b.current.length<=128,'Informe a senha atual.');
    if(route==='delete-account')check(b.confirm==='EXCLUIR','Digite EXCLUIR para confirmar.');
    else check(typeof b.password==='string'&&b.password.length>=8&&b.password.length<=128,'Use de 8 a 128 caracteres.');
    const verified=await login(s.user.email,b.current);
    check(verified.user.id===user,'Sessão inválida.',401);
    if(route==='password'){
      await fetchCloud('/auth/v1/user',verified,{method:'PUT',json:{password:b.password}});
      await logout(verified,'others');
      remember(verified,res);return ok({});
    }
    const files=await rpc(verified,'files');
    await rpc(verified,'erase-data',{confirm:b.confirm});
    await removeFiles(verified,files);
    await rpc(verified,'erase-user',{confirm:b.confirm});
    run('DELETE FROM jobs_cloud WHERE actor=?',who);
    for(const [id,t] of cache)if(t.user.id===user)cache.delete(id);
    forget(res);return ok({});
  }
  if(route==='identify'){
    await rpc(s,'auth');
    return ok(await service.identify(who,b));
  }
  if(route==='garage'){
    const args={kind:b.kind};
    if(b.kind==='compare'){
      check(Array.isArray(b.ids)&&b.ids.length<=3&&new Set(b.ids).size===b.ids.length);
      args.ids=b.ids.map(k=>str(k,60,1));
    }else{
      args.id=str(b.id,60,1);
      if(b.kind==='fav')args.active=b.active===true;
      else{
        check(['design','order'].includes(b.kind));
        const n=b.choice;args.choice=JSON.parse(settings(n));
        if(b.kind==='order')for(const f of ['down','total','payment','months'])args.choice[f]=num(n[f],f==='months'?1:0,f==='months'?120:1e11,'a simulação',f==='months');
      }
    }
    check((args.ids||[args.id]).every(availableId),'Veículo indisponível.',404);
    return ok(await rpc(s,'garage',args));
  }
  if(route==='message'){
    const args={vehicle:str(b.vehicle,60,1),to:num(b.to,1,1e12,'o destinatário')};
    if(k!=='seen')args.text=str(b.text,1200,1,'a mensagem');
    return ok(await rpc(s,k==='seen'?'seen':'send',args));
  }
  check(route==='ads','Rota inválida.',404);
  const ad=k?await rpc(s,'own',{id:k}):null;
  const oldFiles=(ad?.photos||[]).map(p=>base+p+'.jpg');
  const oldModel=ad?.preview?.source==='meshy'?[base+ad.preview.ref+'.glb']:[];
  if(!action){
    const v=vehicle(b);
    check(Array.isArray(b.photos)&&b.photos.length<=8,'Use até 8 fotos.');
    check(b.status==='rascunho'||(b.status==='publicado'&&b.confirm===true&&b.photos.length),'Confirme os dados e inclua uma foto.');
    const id=k||'av-'+uid(),photos=[],added=[];
    let result;
    try{
      for(const item of b.photos){
        if(typeof item==='string'&&validId.test(item)&&ad?.photos.includes(item)){photos.push(item);continue}
        const file=uid(),path=base+file+'.jpg';
        await upload(s,path,jpeg(item),'image/jpeg');added.push(path);photos.push(file);
      }
      check(new Set(photos).size===photos.length,'Foto repetida.');
      result=await rpc(s,k?'edit':'create',{id,vehicle:v,photos,status:b.status,confirm:b.confirm===true});
    }catch(e){await removeFiles(s,added).catch(()=>{});throw e}
    const stale=oldFiles.filter(p=>!photos.includes(p.slice(base.length,-4)));
    if(oldModel.length&&(ad.photos.join()!==photos.join()||['brand','model','version','generation','year','category','color'].some(f=>ad[f]!==v[f])))stale.push(...oldModel);
    await removeFiles(s,stale).catch(()=>{});
    return ok(result);
  }
  check(k,'Anúncio indisponível.',404);
  if(['delete','status','approve','clear'].includes(action)){
    const result=await rpc(s,action,{id:k,status:b.status,confirm:b.confirm===true});
    if(['clear','delete'].includes(action)){
      run('DELETE FROM jobs_cloud WHERE ad=? AND actor=?',k,who);
      await removeFiles(s,action==='delete'?[...oldFiles,...oldModel]:oldModel).catch(()=>{});
    }
    return ok(result);
  }
  const args={id:k,version:ad.updated};
  if(action==='local'){
    const match=localModel(DB,ad);
    check(match&&b.confirm===true,'Confirme o modelo e o direito de uso.');
    return ok(await rpc(s,'local',{...args,ref:match.id,confirm:true}));
  }
  if(action==='options'){
    const list=await service.candidates(who,ad);
    choices.set(k,{list,version:ad.updated,until:Date.now()+600000});
    return ok(list);
  }
  if(action==='external'){
    const opt=choices.get(k);
    check(opt?.version===ad.updated&&opt.until>Date.now()&&opt.list.some(c=>c.ref===b.ref),'Busque novamente o modelo.');
    await service.sign(who,b.ref);
    choices.delete(k);
    return ok(await rpc(s,'external-link',{...args,ref:b.ref}));
  }
  if(action==='generate'){
    check(service.config.meshy&&b.authorized===true&&b.confirm===true&&ad.photos.length>=4,'Autorize o serviço e confirme as quatro fotos.');
    check(!ad.preview,'O veículo já tem uma prévia.',409);
    const ref=uid();
    await rpc(s,'generate',{...args,ref});
    try{
      const photos=[];
      for(const p of ad.photos.slice(0,4))photos.push({jpeg:await getFile(s,base+p+'.jpg')});
      service.meter(who,'meshy');
      const remote=await service.sendMesh(photos);
      run('INSERT INTO jobs_cloud VALUES(?,?,?,?,?)',ref,k,who,remote,Date.now());
      await rpc(s,'progress',{id:k,ref,status:'processando',message:'Preparando o modelo…'}).catch(()=>{});
      return ok({});
    }catch(e){
      await rpc(s,'progress',{id:k,ref,status:'erro',message:'Confira o painel da Meshy antes de tentar de novo.'}).catch(()=>{});
      throw e;
    }
  }
  check(false,'Ação inválida.');
 }
 let working=false;
 async function work(){
  if(working||!service.config.meshy)return;
  const sessions=new Map([...cache.values()].filter(x=>x.until>Date.now()).map(x=>[actor(x.user.id),x]));
  const job=all('SELECT * FROM jobs_cloud ORDER BY updated').find(j=>sessions.has(j.actor));
  if(!job)return;
  working=true;
  const s=sessions.get(job.actor),id=job.ad,ref=job.ref;
  try{
    run('UPDATE jobs_cloud SET updated=? WHERE ref=?',Date.now(),ref);
    const ad=await rpc(s,'own',{id});
    if(ad.preview?.ref!==ref||!['fila','processando'].includes(ad.preview.state)){
      run('DELETE FROM jobs_cloud WHERE ref=?',ref);return;
    }
    const {glb,progress}=await service.pollMesh(job.remote);
    if(!glb)return await rpc(s,'progress',{id,ref,status:'processando',message:progress});
    const path=s.user.id+'/'+ref+'.glb';
    const files=await rpc(s,'files');
    if(!files.includes(path))await upload(s,path,glb,'model/gltf-binary');
    await rpc(s,'progress',{id,ref,status:'revisar',message:'Confira o modelo antes de aprovar.'});
    run('DELETE FROM jobs_cloud WHERE ref=?',ref);
  }catch(e){
    if([403,404].includes(e.status))run('DELETE FROM jobs_cloud WHERE ref=?',ref);
    else if(![401,503].includes(e.status)){
      await rpc(s,'progress',{id,ref,status:'erro',message:'Falha no 3D. Confira a tarefa na Meshy.'});
      run('DELETE FROM jobs_cloud WHERE ref=?',ref);
    }
  }finally{working=false}
 }
 return {route,work};
}

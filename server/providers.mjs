import {check,jpeg,norm,str,uid} from './helpers.mjs';
const unavailable='Serviço externo indisponível. Confira a chave, a franquia e a conexão.';
const apiMesh='https://api.meshy.ai/openapi/v2/';
const carHost='carnet-car-make-model-and-generation-recognition.p.rapidapi.com';
const bearer=key=>({Authorization:'Bearer '+key,'Content-Type':'application/json'});
const short=(t,n)=>typeof t==='string'?t.trim().slice(0,n):'';
const photoStr=img=>'data:image/jpeg;base64,'+Buffer.from(img).toString('base64');
function remote(url,domain) {
 const u=new URL(url);
 check(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(u.hostname===domain||u.hostname.endsWith('.'+domain)), 'Origem do modelo inválida.',502);
 return u.href;
}
async function bytes(r,max){
 check(Number(r.headers.get('content-length')||0)<=max,'Arquivo externo muito grande.',502);
 let n=0;const pieces=[];
 for await(const b of r.body){n+=b.length;check(n<=max,'Arquivo externo muito grande.',502);pieces.push(b)}
 return Buffer.concat(pieces);
}
export function providers(DB,env=process.env,send=fetch,cloudMode=false){
 const {all,run,one}=DB;
 const config={simples:!!env.SIMPLES_API_KEY,carnet:!!env.CARNET_RAPIDAPI_KEY,
   carimages:!!(env.CARIMAGES_KEY&&env.CARIMAGES_SECRET&&env.CARIMAGES_ENABLED==='1'),
   meshy:!!env.MESHY_API_KEY&&env.MESHY_ENABLED==='1'};
 const maxJobs=Math.max(0,Math.floor(+env.MESHY_MONTHLY_LIMIT||0));
 config.meshy=config.meshy&&maxJobs>0;
 const cache=new Map();
 const log=cloudMode?'api_cloud_usage':'usage';
 if(cloudMode){
   DB.db.exec('CREATE TABLE IF NOT EXISTS api_cloud_usage(user_id TEXT,service TEXT,created INTEGER);CREATE INDEX IF NOT EXISTS limits_cloud ON api_cloud_usage(service,user_id,created);');
   run('DELETE FROM api_cloud_usage WHERE created<?',Date.now()-35*86400000);
 }
 function meter(user,service){
   const now=new Date(), month=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1);
   const {n}=one('SELECT COUNT(*) n FROM '+log+' WHERE user_id=? AND service=? AND created>?',user,service,Date.now()-86400000);
   check(n<(service==='meshy'?2:20),'Limite diário desta conta atingido.',429);
   const max=service==='meshy'?maxJobs:Math.max(0,Number(env.API_MONTHLY_LIMIT||200));
   check(one('SELECT COUNT(*) n FROM '+log+' WHERE service=? AND created>=?',service,month).n<max,'Limite mensal de chamadas atingido.',429);
   run('INSERT INTO '+log+'(user_id,service,created) VALUES(?,?,?)',user,service,Date.now());
 }
 async function json(url,opt={}) {
   try{
    const r=await send(url,{...opt,redirect:'error',signal:AbortSignal.timeout(65000)});
    if(r.status===404)return null;
    check(r.ok,unavailable,502);
    return JSON.parse((await bytes(r,5000000)).toString());
   }catch(e){if(e.status)throw e;check(false,unavailable,502)}
 }
 async function identify(user,b){
   check(b.permission===true,'Autorize a consulta antes de continuar.');
   const empty='Sem identificação segura. Complete os dados manualmente.';
   if(b.mode==='foto'){
     check(config.carnet,'CarNET não configurada.',503);
     const fd=new FormData();fd.append('image',new Blob([jpeg(b.photo)],{type:'image/jpeg'}),'car.jpg');
     meter(user,'carnet');
     const ans=await json('https://'+carHost+'/detect?features=mmg,color&box_select=largest',{method:'POST',headers:{'x-rapidapi-key':env.CARNET_RAPIDAPI_KEY,'x-rapidapi-host':carHost},body:fd});
     const r=ans?.detections?.[0]||ans?.data?.detections?.[0],d=r?.mmg?.[0];
     check(d?.make_name&&d?.model_name&&Number(d.probability)>=0.55,empty,422);
     const clr=short(r.color?.[0]?.name,32).toLowerCase();
     return {brand:short(d.make_name,45),model:short(d.model_name,75),generation:short(d.generation_name,60),
      color:({red:'Vermelho',white:'Branco',black:'Preto',blue:'Azul',yellow:'Amarelo',silver:'Prata',grey:'Cinza',gray:'Cinza',green:'Verde',orange:'Laranja',brown:'Marrom'})[clr]||clr};
   }
   check(config.simples,'Simples API não configurada.',503);
   const ocr=b.mode==='ocr';check(ocr||b.mode==='placa');
   const plate=str(b.plate,12).toUpperCase().replace(/[- ]/g,'');
   if(!ocr)check(/^[A-Z]{3}[0-9][0-9A-Z][0-9]{2}$/.test(plate),'Confira o formato da placa.');
   const body=ocr?{image:photoStr(jpeg(b.photo)),include_vehicle_info:true}:{plate};
   meter(user,'simples');
   const data=await json('https://api.simplesapi.com.br/v1/'+(ocr?'ocr':'vehicle')+'/plate',{method:'POST',headers:bearer(env.SIMPLES_API_KEY),body:JSON.stringify(body)});
   const v=ocr?(data?.plates?.length===1&&data.plates[0].confidence>=.9?data.plates[0].vehicle_info:null):data?.vehicle_info;
   check(v?.brand&&v.model,empty,422);
   return {brand:short(v.brand,45),model:short(v.model,75),year:Number(v.model_year)||'',color:short(v.color,32),version:short(v.version,65)};
 }
 async function ci(user,path){
   check(config.carimages,'Configure o catálogo CarImages.',503);
   meter(user,'carimages');
   return json('https://carimagesapi.com/api/v1/'+path+'?api_key='+encodeURIComponent(env.CARIMAGES_KEY),{headers:{'X-Api-Secret':env.CARIMAGES_SECRET}});
 }
 function slug(v){
   check(typeof v==='string'&&/^[A-Za-z0-9_-]{1,110}$/.test(v),'Identificador do catálogo inválido.');
   return v;
 }
 async function candidates(user,v){
   let make=norm(v.brand)==='mercedes'?'mercedes-benz':v.brand.toLowerCase().trim().replace(/\s+/g,'-');
   const models=await ci(user,'makes/'+slug(make)+'/models');
   const list=models?.data||[];
   const obj=list.find(x=>[norm(x.name),norm(x.slug)].includes(norm(v.model)));
   const missing='Sem correspondência exata no catálogo. Use as fotos ou solicite a geração.';
   check(obj,missing,422);
   const model=slug(obj.slug);
   const detail=await ci(user,'makes/'+make+'/models/'+model);
   const options=(detail?.generations||detail?.data?.generations||[]).filter(g=>g.year_start<=v.year&&(!g.year_end||g.year_end>=v.year));
   check(options.length,missing,422);
   return options.slice(0,12).map(g=>({ref:make+'/'+model+'/'+slug(g.slug),name:[g.name,g.body_type,g.year_start+'–'+(g.year_end||'atual')].filter(Boolean).join(' · ')}));
 }
 async function sign(user,ref){
   check(config.carimages,'Catálogo externo desativado.',503);
   const saved=cache.get(ref);if(saved&&saved.until>Date.now())return saved.url;
   const doc=await ci(user,'vehicles/'+ref.split('/').map(slug).join('/')+'/model');
   const info=doc?.data||doc;
   const url=info?.url||info?.model_url||info?.glb||info?.model?.url||info?.glb_url;
   check(url&&info.fallback===false,'O catálogo não forneceu um 3D específico para este veículo.',422);
   const safe=remote(url,'carimagesapi.com');
   check(!safe.includes(env.CARIMAGES_SECRET)&&!safe.includes(env.CARIMAGES_KEY),'O provedor não forneceu uma URL compartilhável.',502);
   cache.set(ref,{until:Date.now()+120000,url:safe});return safe;
 }
 async function sendMesh(photos){
      const headers=bearer(env.MESHY_API_KEY);
      const body=JSON.stringify({image_urls:photos.map(p=>photoStr(p.jpeg)),ai_model:'meshy-7.5',should_texture:true,texture_model:'meshy-7',target_formats:['glb']});
      const start=await json(apiMesh+'multi-image-to-3d',{headers,method:'POST',body});
      const key=start?.id||start?.result?.id||start?.result;
      check(typeof key==='string'&&/^[a-zA-Z0-9_-]+$/.test(key),'Verifique o envio no painel da Meshy.',502);
      return key;
 }
 async function pollMesh(key){
    const headers=bearer(env.MESHY_API_KEY);
    const res=await json(apiMesh+'tasks/'+encodeURIComponent(key),{headers});
    check(res?.status&&!['FAILED','CANCELED','CANCELLED','EXPIRED'].includes(res.status),'Geração interrompida. Confira o painel da Meshy.',502);

    if(res.status!=='SUCCEEDED'){
      return {progress:'Preparando o 3D'+(Number.isFinite(res.progress)?' · '+res.progress+'%':'…')};
    }
    const url=remote(res.output?.model_urls?.glb,'meshy.ai');
    const r=await send(url,{redirect:'error',signal:AbortSignal.timeout(90000)});
    check(r.ok,'Falha ao obter o GLB.',502);
    const glb=await bytes(r,(cloudMode?50:64)*1024*1024);
    check(glb.length>24&&glb.toString('ascii',0,4)==='glTF'&&glb.readUInt32LE(4)===2&&glb.readUInt32LE(8)===glb.length,'GLB inválido.',502);
    const meta=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
    check(meta.meshes?.length&&![...(meta.images||[]),...(meta.buffers||[])].some(a=>a.uri),'GLB com dependências externas.',502);
    return {glb};
 }
 let busy=false;
 const task=(key)=>one('SELECT token,state,remote_ref,vehicle,updated FROM previews WHERE token=?',key);
 function update(t,state,msg,ref=null,glb=null){
   run('UPDATE previews SET state=?,message=?,remote_ref=coalesce(?,remote_ref),glb=?,updated=? WHERE token=?',state,msg,ref,glb,Date.now(),t);
 }
 async function work(){
  if(busy||!config.meshy)return;
  const j=one("SELECT token,vehicle,state,remote_ref,updated FROM previews WHERE state IN ('fila','processando') ORDER BY updated LIMIT 1");
  if(!j)return;
  busy=true;
  try{

    if(j.state==='fila'){
      update(j.token,'enviando','Enviando as quatro vistas…');
      const photos=all('SELECT jpeg FROM photos WHERE vehicle=? ORDER BY position LIMIT 4',j.vehicle);
      check(photos.length===4,'São necessárias quatro vistas.');
      const key=await sendMesh(photos);
      update(j.token,'processando','A Meshy está preparando o modelo.',key);
      return;
    }
    const {glb,progress}=await pollMesh(j.remote_ref);
    if(!task(j.token))return;
    if(!glb){update(j.token,'processando',progress);return}
    update(j.token,'revisar','Confira o modelo antes de exibir no anúncio.',null,glb);
  }catch(e){update(j.token,'erro',e.status?e.message:'Falha ao receber o 3D. Confira a tarefa na Meshy.')}
  finally{busy=false}
 }
 function queue(v){
   meter(v.owner,'meshy');
   run("INSERT OR REPLACE INTO previews(vehicle,source,state,token,updated,message) VALUES(?,'meshy','fila',?,?,'Aguardando envio…')",v.id,uid(),Date.now());
 }
 return {identify,config,candidates,sign,queue,work,sendMesh,pollMesh,meter};
}

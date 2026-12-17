import originais from '../public/catalogo.js';
import {createServer} from 'node:http';
import {existsSync,createReadStream,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {banco} from './db.mjs';
import {isIP} from 'node:net';
import {check} from './helpers.mjs';
import {supabase} from './supabase.mjs';
import {providers} from './providers.mjs';

const here=fileURLToPath(import.meta.url),root=fileURLToPath(new URL('../public/',import.meta.url));
// Numa atualização por cópia, arquivos de modelos antigos podem sobrar no disco.
const assetGroups=new Set(['s63',...originais.map(row=>row[8])]);
const types={'.css':'text/css','.js':'text/javascript','.html':'text/html','.webp':'image/webp','.glb':'model/gltf-binary','.svg':'image/svg+xml'};
async function read(req,max){
  check(req.headers['content-type']?.split(';')[0]==='application/json','Requisição inválida.',415);
  check(Number(req.headers['content-length']||0)<=max,'Arquivo muito grande.',413);
  if(req.readableEnded && req.body!==undefined){
    let data=req.body;
    try{if(Buffer.isBuffer(data)||typeof data==='string')data=JSON.parse(data.toString())}catch{check(false,'Dados incompletos.')}
    check(data&&typeof data==='object'&&!Array.isArray(data));
    check(Buffer.byteLength(JSON.stringify(data))<=max,'Arquivo muito grande.',413);
    return data;
  }
  let n=0; const pieces=[];
  for await(const b of req){n+=b.length;check(n<=max,'Arquivo ou formulário muito grande.',413);pieces.push(b)}
  let data;
  try{data=JSON.parse(Buffer.concat(pieces).toString('utf8'))}catch{check(false,'Dados incompletos.')}
  check(data&&typeof data==='object'&&!Array.isArray(data));return data;
}
function settings(s){
 check(s&&/^#[0-9a-f]{6}$/i.test(s.paint)&&typeof s.paint==='string','Configuração inválida.');
 const allowed=['paint','rimColor','finish','wheels','lighting','quality','zoom'];
 const out=Object.fromEntries(allowed.filter(k=>['string','number'].includes(typeof s[k])&&String(s[k]).length<32).map(k=>[k,s[k]]));
 out.kit=['splitter','skirts','wing','diffuser'].filter(k=>Array.isArray(s.kit)&&s.kit.includes(k));
 return JSON.stringify(out);
}

// A origem vem do painel da hospedagem, nunca de um cabeçalho enviado pelo navegador.
function publicURL(env){
  const value=env.AV_PUBLIC_URL||env.RENDER_EXTERNAL_URL||
    (env.RENDER_EXTERNAL_HOSTNAME?'https://'+env.RENDER_EXTERNAL_HOSTNAME:'');
  let url;
  try{url=new URL(value)}catch{throw Error('Configure a URL pública HTTPS do serviço.')}
  check(url.protocol==='https:'&&url.pathname==='/'&&!url.username&&!url.password&&!url.search&&!url.hash,
    'Informe uma origem HTTPS sem caminho, credenciais ou parâmetros.');
  return url;
}
function clientAddress(req,render){
  // A borda do provedor fica entre o navegador e o processo Node.
  const remote=req.socket.remoteAddress||'unknown';
  if(!render)return remote;
  const last=String(req.headers['x-forwarded-for']||'').split(',').at(-1).trim();
  return isIP(last)?last:remote;
}
export function build({env=process.env,send=fetch,worker=true}={}){
 const site=publicURL(env);
 check(env.SUPABASE_URL&&env.SUPABASE_PUBLISHABLE_KEY,'Configure o projeto e a chave publicável do Supabase na hospedagem.');
 // O banco durável é o Supabase. Aqui só ficam o índice de modelos e o estado temporário dos serviços opcionais.
 const DB=banco(':memory:');
 const service=providers(DB,env,send,true);
 const hits=new Map();
 function limit(key,cap,ms){
   const now=Date.now();
   let record=hits.get(key);
   if(!record||record.until<=now){
     if(hits.size>=5000){
       for(const [k,v] of hits)if(v.until<=now)hits.delete(k);
       check(hits.size<5000,'Aguarde antes de tentar novamente.',429);
     }
     hits.set(key,record={until:now+ms,n:0});
   }
   check(++record.n<=cap,'Muitas tentativas. Aguarde um minuto.',429);
 }
 const cloud=supabase({DB,env,send,service,limit,read,settings});
 let timer,busy=0;
 const handle=async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob: https://*.carimagesapi.com; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data: https://*.carimagesapi.com https://carimagesapi.com https://cdn.jsdelivr.net https://www.gstatic.com; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
  function ok(data,status=200){
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));
  }
  try{

   const rawHost=(req.headers.host||'').toLowerCase();
   check(rawHost===site.host||(!site.port&&rawHost===site.host+':443'),'Domínio inválido.',403);
   check(req.url.startsWith('/')&&!req.url.startsWith('//'),'Caminho inválido.');
   const path=new URL(req.url,site.origin).pathname,method=req.method;
   const get=method==='GET';
   res.setHeader('Strict-Transport-Security','max-age=15552000');
   res.setHeader('X-Robots-Tag','noindex, nofollow');
   res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
   if((get||method==='HEAD')&&path==='/healthz')return ok({ok:true});
   if(!path.startsWith('/api/')){
     check(get||method==='HEAD','Método indisponível.',405);
     if(path.startsWith('/assets/')){
       const group=path.split('/').pop().split(/[.-]/,1)[0];
       check(assetGroups.has(group),'Arquivo não encontrado.',404);
     }
     const file=resolve(root,'.'+(path==='/'?'/index.html':path)),type=types[extname(file)];
     check(file.startsWith(root)&&typeof type==='string'&&existsSync(file)&&statSync(file).isFile(),'Arquivo não encontrado.',404);
     res.setHeader('Cache-Control',path.startsWith('/assets/')?'private, max-age=3600':'no-cache');
     res.setHeader('Content-Type',type);res.setHeader('Content-Length',statSync(file).size);
     if(method==='HEAD')return res.end();
     const stream=createReadStream(file);
     res.once('close',()=>stream.destroy());
     return stream.on('error',()=>res.destroy()).pipe(res);
   }
   const [_,api,route,k,action,extra]=path.split('/');
   check(extra===undefined,'Rota inválida.',404);

   check(get||method==='POST','Método indisponível.',405);
   if(!get){
    check(req.headers['x-autoverse']==='8'&&req.headers.origin===site.origin&&
      (!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin'),'Origem inválida.',403);
   }
   const client=clientAddress(req,env.RENDER==='true'||env.VERCEL==='1');
   const heavy=(!get&&route==='ads')||(get&&route==='glb');
   if(heavy){
     check(busy<2,'O servidor está processando arquivos. Aguarde e tente de novo.',503);
     busy++;
   }
   try{
     if(get)limit('read:'+client,900,60000);
     return await cloud.route({req,res,route,k,action,get,ok,client});
   }finally{if(heavy)busy--;}
  }catch(e){
    if(!e.status)console.error('Falha interna:',e.code||e.name);
    if(!res.headersSent)ok({error:e.status?e.message:'Não foi possível concluir esta operação.'},e.status||500);
    else res.destroy();
  }
 };
 const server=createServer(handle);
 server.once('listening',()=>{
   if(worker&&service.config.meshy){
     timer=setInterval(()=>cloud.work().catch(()=>{}),10000);
     timer.unref();
   }
 });
 server.requestTimeout=90000;
 server.on('close',()=>{clearInterval(timer);DB.db.close()});
 return {server,DB,service,handle};
}

if(process.argv[1]&&resolve(process.argv[1])===here){
 const port=Number(process.env.PORT||10000);
 check(Number.isInteger(port)&&port>0&&port<=65535,'Confira a porta configurada.');
 const {server}=build();
 server.listen(port,'0.0.0.0',()=>console.log('AutoVerse | HTTP na porta '+port+' | '+publicURL(process.env).origin));
 process.once('SIGTERM',()=>server.close());
}

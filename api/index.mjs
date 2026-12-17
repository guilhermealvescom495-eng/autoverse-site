import {build} from '../server/main.mjs';

// Apenas domínios atribuídos a este projeto, inclusive o URL do deploy em teste.
const hosts = new Set(['autoverse-site.vercel.app',process.env.VERCEL_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL,process.env.VERCEL_BRANCH_URL].filter(Boolean));
const handlers = new Map();
export default async function handler(req,res){
  const host=String(req.headers.host||'').toLowerCase();
  if(!hosts.has(host)){
    res.writeHead(403,{'Content-Type':'application/json'});
    return res.end(JSON.stringify({error:'Domínio inválido.'}));
  }
  const url=new URL(req.url,'https://'+host);
  let path=url.pathname;
  if(path==='/api/index'||path==='/api/index.mjs')path='/api/'+(url.searchParams.get('avroute')||'');
  if(path==='/api/healthz')path='/healthz';
  if(path!=='/healthz'&&!/^\/api\/[a-z0-9_-]+(?:\/[a-z0-9_-]+){0,2}$/i.test(path)){
    res.writeHead(404,{'Content-Type':'application/json'});
    return res.end(JSON.stringify({error:'Rota indisponível.'}));
  }
  req.url=path;
  if(!handlers.has(host)){
    const {handle}=build({env:{...process.env,AV_PUBLIC_URL:'https://'+host},worker:false});
    handlers.set(host,handle);
  }
  return handlers.get(host)(req,res);
}

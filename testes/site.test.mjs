import {runInNewContext} from 'node:vm';
import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {build} from '../server/main.mjs';
import catalogo from '../public/catalogo.js';
const host='autoverse-site.vercel.app';
const env={AV_PUBLIC_URL:'https://'+host,SUPABASE_URL:'https://local-test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const guest={user:null,ads:[],favs:[],orders:[],designs:{},compare:[],unread:0};
const send=async (url,opts)=>{
  assert.ok(url.endsWith('/rest/v1/rpc/autoverse81'));
  assert.equal(JSON.parse(opts.body).op,'state');
  return Response.json(guest);
};
const {server}=build({env,send,worker:false});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
after(()=>server.close());
const base='http://127.0.0.1:'+server.address().port;
async function call(path,method='GET',origin=env.AV_PUBLIC_URL){
  const http=await import('node:http');
  return new Promise((resolve,reject)=>{
    const req=http.request(base+path,{method,headers:{host,origin,'Content-Type':'application/json','X-AutoVerse':'8'}},res=>{
      let data='';res.on('data',c=>data+=c);res.on('end',()=>resolve({status:res.statusCode,data}));
    });
    req.on('error',reject);
    req.end(method==='GET'?undefined:'{}');
  });
}
test('Página inicial e saúde do serviço',async()=>{
  assert.match((await call('/')).data,/AutoVerse/i);
  assert.equal(JSON.parse((await call('/healthz')).data).ok,true);
});
test('Visitante sem sessão e anúncios protegidos',async()=>{
  const r=await call('/api/state');
  assert.equal(r.status,200);
  assert.equal(JSON.parse(r.data).user,null);
  assert.equal((await call('/api/ads','POST')).status,401);
  assert.equal((await call('/api/ads','POST','https://example.org')).status,403);
  assert.equal((await call('/server/main.mjs')).status,404);
});
test('Pacotes 3D íntegros e imagens no catálogo',()=>{
  assert.equal(catalogo.length,5);
  for(const [id,,,,,,,,key] of catalogo){
    let b;
    const script=read('public/assets/'+key+'-web.js','utf8');
    const context={autoVerseLoad:(name,data)=>{assert.equal(name,key);b=data;}};
    runInNewContext(script,{window:context,...context},{timeout:5000});
    const raw=gunzipSync(Buffer.from(b,'base64'));
    if(key==='brabus')assert.ok(JSON.parse(raw).parts.length);
    else {assert.equal(raw.subarray(0,4).toString(),'glTF');assert.equal(raw.readUInt32LE(8),raw.length)}
    assert.equal(read('public/assets/colecao/'+id+'.webp').subarray(8,12).toString(),'WEBP');
  }
});

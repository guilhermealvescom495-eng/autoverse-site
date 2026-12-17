import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import modelos from './public/catalogo.js';
if(Number(process.versions.node.split('.')[0])!==24)throw Error('Use a versão 24 do Node.js.');
const pieces=Array.from({length:10},(_,n)=>readFileSync('pacotes/s63.gz.'+String(n).padStart(2,'0')));
const glb=gunzipSync(Buffer.concat(pieces));
if(createHash('sha256').update(glb).digest('hex')!=='3926b61fa7248f91f1a3a0d9841fc4981bd4aab14f8c5c76e58c5a5a960fef8a'){
  throw Error('O arquivo do Brabus está incompleto. Confira a pasta pacotes.');
}
for(const [id,,,,,,,,model] of modelos){
  for(const item of [model+'-web.js','colecao/'+id+'.webp']){
    if(!existsSync('public/assets/'+item))throw Error('Reenvie public/assets/'+item);
  }
}
writeFileSync('public/assets/brabus.glb',glb);
console.log('AutoVerse | Modelo original conferido e cinco pacotes 3D disponíveis.');

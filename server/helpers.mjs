import originais from '../public/catalogo.js';
import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export const uid=()=>randomBytes(24).toString('hex');
export const digest=v=>createHash('sha256').update(v).digest('hex');
export const password=async(v,s)=> (await derive(v,s,64,{N:32768,r:8,p:3,maxmem:80*1024*1024})).toString('hex');
export const same=(a,b)=>timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
export function check(ok,message='Dados inválidos.',status=400){
  if(!ok)throw Object.assign(Error(message),{status});
}
export const norm=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function str(x,max,min=0,label='campo'){
  if(x==null)x='';
  check(typeof x==='string','Preencha '+label+'.');
  const v=x.trim();
  check(v.length>=min&&v.length<=max&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(v),'Confira '+label+' ('+min+' a '+max+' caracteres).');
  return v;
}
export function num(x,min,max,label,int=true){
  check((typeof x==='number'||typeof x==='string'&&x.trim()!=='')&& Number.isFinite(+x)&&(!int||Number.isSafeInteger(+x))&&+x>=min&&+x<=max,'Confira '+label+'.');
  return +x;
}
export const cats=['Hatch','Sedã','SUV','Picape','Coupé','Esportivo','Hipercarro','Perua','Conversível','Elétrico','Minivan','Outro'];
export function vehicle(b){
 const v={
  brand:str(b.brand,45,1,'a marca'),model:str(b.model,75,1,'o modelo'),version:str(b.version,65),
  generation:str(b.generation,60),year:num(b.year,1886,new Date().getFullYear()+1,'o ano'),
  km:num(b.km,0,9999999,'a quilometragem'),category:str(b.category,20,2,'a categoria'),
  color:str(b.color,32,1,'a cor'),city:str(b.city,70,2,'a cidade'),price_cents:Math.round(num(b.price,1,999999999,'o preço',false)*100),
  power:b.power?num(b.power,1,9999,'a potência'):null,sprint:b.sprint?num(b.sprint,0.1,100,'a aceleração',false):null,
  fuel:str(b.fuel,30),gearbox:str(b.gearbox,30),description:str(b.description,1800)
 };
 check(cats.includes(v.category),'Escolha a categoria.');
 return v;
}
// A coleção atual vale também ao abrir bancos de versões antigas.
// Mantemos intactos os registros de compradores e vendedores no banco.
const catalog=new Set(originais.map(([id])=>id));
export const inCollection=id=>catalog.has(id);
export const availableId=id=>inCollection(id)||/^av-[0-9a-f]{48}$/.test(id);
export function currentState(state){
 for(const ad of state.ads){
   if(ad.source==='local'&&!inCollection(ad.localId)){
     ad.source=ad.state=ad.localId=ad.previewMessage=null;
   }
 }
 if(state.favs)state.favs=state.favs.filter(availableId);
 if(state.compare)state.compare=state.compare.filter(availableId);
 if(state.orders)state.orders=state.orders.filter(o=>inCollection(o.id));
 if(state.designs)state.designs=Object.fromEntries(Object.entries(state.designs).filter(([id])=>inCollection(id)));
 return state;
}
export function localModel(DB,v){
 const brand=norm(v.brand).replace(/^mercedesbenz$/,'mercedes');
 const name=norm(v.model).replace(/^(mercedesbenz|mercedes|mclaren|koenigsegg)/,'');
 const entry=DB.all('SELECT l.*,v.brand,v.model FROM library l JOIN vehicles v ON v.id=l.vehicle')
  .find(r=>inCollection(r.vehicle) && norm(r.brand)===brand && JSON.parse(r.aliases).some(k=>k===name||k===name+norm(v.version)));
 return entry?{id:entry.vehicle,name:entry.model,rights:entry.rights}:null;
}
// Navegador envia um JPEG já redimensionado. Descartar EXIF, comentários e perfis.
export function jpeg(data) {
 const err='Selecione uma foto JPEG válida de até 2 MB depois da redução.';
 check(typeof data==='string'&&data.length<2800000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(data),err);
 const b=Buffer.from(data.slice(23),'base64');
 check(b.length>100&&b.length<=2097152&&b.readUInt16BE(0)===0xffd8&&b.readUInt16BE(b.length-2)===0xffd9,err);
 const chunks=[b.subarray(0,2)]; let ok=false;
 for(let i=2;i+4<b.length;){
  const tag=b[i+1],len=b.readUInt16BE(i+2),end=i+2+len;
  check(b[i]===255&&len>=2&&end<=b.length,err);
  if(tag===0xc0||tag===0xc2){
    check(len>=8,err);
    const w=b.readUInt16BE(i+7),h=b.readUInt16BE(i+5);
    check(w>=32&&h>=32&&w<=2048&&h<=2048,'Use uma imagem com dimensões de 32 a 2.048 px.');
    ok=true;
  }
  if(tag===0xda&&ok)return Buffer.concat([...chunks,b.subarray(i)]);
  if(tag!==0xfe&&(tag<0xe0||tag>0xef))chunks.push(b.subarray(i,end));
  i=end;
 }
 check(false,err);
}

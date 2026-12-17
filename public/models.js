// Leitura via script local para que o site abra direto da pasta, sem servidor.
const models3D = (() => {
  const waiting=new Map();
  window.autoVerseLoad=(key,payload)=>waiting.get(key)?.(payload);
  function include(key) {
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const finish=(ok,data)=>{
        waiting.delete(key);
        script.remove();
        ok?resolve(data):reject(Error('Pacote ausente ou inválido'));
      };
      waiting.set(key,data=>finish(true,data));
      script.src='assets/'+key+'-web.js';
      script.onerror=()=>finish(false);
      script.onload=()=>{if(waiting.has(key)) finish(false);};
      document.head.appendChild(script);
    });
  }
  function decodeGLB(buffer) {
    const view=new DataView(buffer),jsonSize=view.getUint32(12,true);
    const desc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonSize)));
    const bytes=i=>{
      const v=desc.bufferViews[desc.accessors[i].bufferView];
      return new Uint8Array(buffer,28+jsonSize+v.byteOffset,v.byteLength);
    };
    const materials=desc.materials.map(({name,alphaMode,pbrMetallicRoughness:m})=>({
      name,color:m.baseColorFactor,metal:m.metallicFactor,rough:m.roughnessFactor,
      texture:-1,maps:-1,emission:-1,blend:alphaMode==='BLEND'
    }));
    const parts=desc.nodes.map(({mesh,extras})=>{
      const p=desc.meshes[mesh].primitives[0];
      return [p.material,bytes(p.attributes.POSITION),bytes(p.indices),extras.center,extras.joint,extras.kit];
    });
    return {materials,parts,images:[],compact:true};
  }
  async function load(key) {
    const text=await include(key);
    let bytes;
    if (Uint8Array.fromBase64) bytes=Uint8Array.fromBase64(text);
    else {
      const raw=atob(text);
      bytes=new Uint8Array(raw.length);
      for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
    }
    const source=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buffer=await new Response(source).arrayBuffer();
    if (key==='brabus') return {asset:JSON.parse(new TextDecoder().decode(buffer))};
    return {asset:decodeGLB(buffer),buffer};
  }
  return {load};
})();

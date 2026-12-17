'use strict';

// O pacote web deriva do brabus.glb fornecido com a V7.1.
// A câmera usa o eixo Y vertical e a dianteira do modelo aponta para +Z.
(() => {
  const byId = id => document.getElementById(id);
  const canvas = byId('car3d');
  const loading = byId('studioLoading');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = canvas.closest('.stage');
  const cameraAngles = { front: 0, side: Math.PI / 2, rear: Math.PI, home: 0.87 };
  // Os eixos usam as coordenadas normalizadas do GLB, com a frente em +Z.
  const original = {
    left:  {pivot:[.948,.75,.873], angle:-1.095, axis:'y', yaw:2.06, pitch:.35},
    right: {pivot:[-.948,.75,.873],angle:1.095,  axis:'y', yaw:-2.06,pitch:.35},
    hood:  {pivot:[0,1.012,1.023],angle:-1.056, axis:'x', yaw:.42, pitch:.49},
    trunk: {pivot:[0,1.036,-2.01],angle:1.37,   axis:'x', yaw:2.82,pitch:.32}
  };
  const identity=[1,0,0,0,1,0,0,0,1];
  const partsButtons = document.querySelectorAll('[data-part]');
  const all = byId('openAll');
  const lamps = byId('lamps');
  let joints={}, hinges=[];
  let rolling=false, spin=0;
  const wheelMode=()=>Boolean(joints.frontAxle);
  function installJoints(key) {
    const suv=key==='gls580', senna=key==='senna', koenig=key==='one1';
    const pair=(x,y,z,angle,shape='y')=>Object.fromEntries([1,-1].map(k=>[
      k>0?'left':'right',{pivot:[x*k,y,z],angle:shape==='y'?-k*angle:angle,
        axis:shape,yaw:k*(shape==='y'?2.06:1.61),pitch:.3,k}
    ]));
    const tail=(pivot,angle,yaw,pitch)=>({pivot,angle,axis:'x',yaw,pitch});
    if (suv) {
      const rear=pair(.95,.91,-.108,.976);
      joints={...pair(.923,.91,1.077,1.08),rearleft:rear.left,rearright:rear.right,
        hood:tail([0,1.233,1.32],-1.022,.47,.54),trunk:tail([0,1.74,-2.235],1.57,2.87,.27)};
    } else if (senna) {
      joints={...pair(.927,.875,.967,1.055,'butterfly'),
        hood:tail([0,.838,1.145],-.97,.61,.47),trunk:tail([0,.881,-1.135],.73,2.55,.51)};
    } else if (koenig) {
      joints={...pair(1.069,.65,.795,1.417,'spiral'),
        hood:tail([0,.56,2.422],1.00,1.21,.39),trunk:tail([0,1.0,-2.22],-1.05,2.18,.42)};
    } else if (key==='mtb') {
      joints={frontAxle:tail([0,.968,1.587],1,0,0),rearAxle:tail([0,.968,-1.585],1,0,0)};
    } else joints=original;
    lamps.textContent=key==='mtb'?'Luzes':'Faróis';
    byId('parts').setAttribute('aria-label',wheelMode()?'Rodas e iluminação':'Abrir ou fechar as peças do veículo');
    hinges=Object.values(joints);
    for (const part of hinges) {part.target=0;pose(part,0);}
    for (const button of document.querySelectorAll('[data-part],[data-still]')) {
      const name=button.dataset.part||button.dataset.still;
      button.hidden=!joints[name];
      if (name.includes('left')||name.includes('right')) {
        const side=name.includes('left')?'esquerda':'direita';
        const set=suv?(name.startsWith('rear')?'traseira ':'dianteira '):'';
        button.title='Porta '+set+side;
        button.setAttribute('aria-label',button.title);
      }
      if(name==='trunk') button.textContent=koenig||senna?'Motor traseiro':'Porta-malas';
      if(name==='hood') button.textContent=koenig?'Bagageiro':'Capô';
      if(name==='left'||name==='right') button.textContent=(suv?'Dianteira ':'Porta ')+(name==='left'?'esq.':'dir.');
    }
    byId('parts').classList.toggle('suv',suv);
  }
  const fixed={rotation:identity,pivot:[0,0,0],shift:[0,0,0],value:0};
  function pose(part,value) {
    part.value=value;
    const t=value*value*(3-2*value);
    const angle=part.angle*t;
    const c=Math.cos(angle),s=Math.sin(angle);
    part.shift=fixed.shift;
    if (part.axis==='y') part.rotation=[c,0,-s,0,1,0,s,0,c];
    else if (part.axis==='x') part.rotation=[1,0,0,0,c,s,0,-s,c];
    else {
      // Portas com elevação e afastamento progressivo em relação à soleira.
      const k=part.k,senna=part.axis==='butterfly';
      const yaw=-k*(senna ? .74:.13)*t, C=Math.cos(yaw),S=Math.sin(yaw);
      part.rotation=[C,0,-S,S*s,c,C*s,S*c,-s,C*c];
      part.shift=[k*(senna ? .195:.6)*Math.sin(t*1.57),t*(senna ? .08:.17),t*(senna?0:.06)];
    }
  }
  installJoints('brabus');
  const floorY = 0.005;
  const clamp = (number, low, high) => Math.min(high, Math.max(low, number));

  const vertexSource = `
    attribute vec3 position, normal, color;
    attribute vec2 uv;
    uniform vec3 eye, right, up, forward;
    uniform vec2 lens;
    uniform mat3 joint;
    uniform vec3 pivot, shift;
    varying highp vec3 world, n, tint;
    varying highp vec2 tex;
    void main() {
      world = joint*(position*3.0-pivot)+pivot+shift;
      n = joint*normal;
      tex = uv;
      tint = color;
      vec3 offset = world - eye;
      float d = dot(offset, forward);
      gl_Position = vec4(dot(offset, right)*lens.x, dot(offset, up)*lens.y, d*1.005-.28, d);
    }`;
  const fragmentSource = `
    precision highp float;
    varying highp vec3 world, n, tint;
    varying highp vec2 tex;
    uniform vec3 eye, illumination;
    uniform vec4 albedo;
    uniform vec2 surface;
    uniform float kind, lamp;
    uniform sampler2D diffuseMap, surfaceMap, lightMap;
    float boxLight(vec3 ray, vec3 dir, float size, float softness) {
      float delta = length(ray - normalize(dir));
      return 1.0 - smoothstep(size-softness, size+softness, delta);
    }
    vec3 environment(vec3 r, float rough) {
      float blur = .025 + rough*rough*.53;
      float horizon = smoothstep(-.19-blur,.12+blur,r.y);
      vec3 c = mix(vec3(.075,.073,.07),vec3(.22,.24,.27),horizon);
      float roof = smoothstep(.28-blur,.58+blur,r.y);
      c += vec3(.56,.59,.65)*roof;
      float strip = smoothstep(.13-blur,.17+blur,r.y) - smoothstep(.33-blur,.37+blur,r.y);
      c += vec3(1.55,1.48,1.34)*strip*smoothstep(-.9,.25,r.z);
      c += vec3(1.8,1.85,2.)*boxLight(r,vec3(-.55,.7,-.4),.34,blur);
      c += vec3(2.5,2.34,2.05)*boxLight(r,vec3(.86,.4,.48),.3,blur);
      c += vec3(.85,.92,1.)*boxLight(r,vec3(-.4,.15,.8),.18,blur);
      return mix(c,vec3(.52),rough*.57);
    }
    float contact(vec2 p) {
      #ifdef BIKE
      vec2 patchPos=vec2(p.x/.145,(abs(p.y)-1.58)/.41);
      return .68*exp(-dot(patchPos,patchPos))+.33*exp(-p.x*p.x*5.-p.y*p.y*.24);
      #else
      vec2 axle = (abs(p)-vec2(.858,1.56))/vec2(.21,.31);
      float tire = exp(-dot(axle,axle)*1.45);
      vec2 d = max(abs(p)-vec2(.57,1.82),vec2(0.0))/vec2(.53,.68);
      return min(.92,.70*exp(-dot(d,d))+.47*tire);
      #endif
    }
    void main() {
      if (kind < -.5) {
        gl_FragColor = vec4(.018,.02,.017,contact(world.xz));
        return;
      }
      vec3 normal = normalize(n);
      vec3 v = normalize(eye-world);
      #ifdef GLS
        // A malha da GLS tem faces coincidentes com orientações opostas.
        normal = faceforward(normal,-v,normal);
      #endif
      float facing = clamp(abs(dot(normal,v)),0.,1.);
      vec3 r = reflect(-v, normal);
      #ifdef COMPACT
      vec4 source = vec4(1.);
      vec3 base = albedo.rgb;
      vec2 mr = surface;
      vec3 emit = vec3(1.);
      #else
      vec4 source = texture2D(diffuseMap,tex);
      vec3 base = pow(source.rgb,vec3(2.2))*albedo.rgb*tint;
      vec2 mr = texture2D(surfaceMap,tex).bg * surface;
      vec3 emit = texture2D(lightMap,tex).rgb;
      #endif
      float metal = mr.x;
      float rough = clamp(mr.y,.085,1.);
      float edge = pow(1.-facing,4.);
      vec3 light = normalize(vec3(.44,.85,.6));
      float key = max(0.,dot(light,normal));
      float fill = max(0.,dot(normal,normalize(vec3(-.72,.45,-.63))));
      float occlusion = .58+.42*smoothstep(.025,.69,world.y);
      float hemi = .36+.25*normal.y+key*.71+fill*.45;
      vec3 env = environment(r,rough);
      vec3 diffuse = base*hemi*(1.-.62*metal);
      vec3 f0 = mix(vec3(.039),base,metal);
      vec3 reflected = env*mix(f0,vec3(1.),edge*.78)*(1.-rough*.5);
      vec3 result = diffuse+reflected;
      if (kind == 1.) {
        float clearcoat = (1.-rough)*(1.-rough);
        result += clearcoat*environment(r,.16)*(.052+.36*edge);
        result += base*(.08+.22*key);
      }
      if (kind == 2.) {
        result = vec3(.005,.009,.014)+min(env,vec3(1.2))*(.035+.085*edge);
      }
      if (kind == 3.) result = base*hemi*.78+env*.008;
      if (kind == 4.) result *= .14;
      // No GLB a moldura do sensor do para-brisa compartilha o material das guarnições.
      if (kind == 6. && world.y>1.24 && abs(world.x)<.73 && world.z>.075 && world.z<.55) {
        result = vec3(.012,.015,.019) + min(env, vec3(1.2))*.021;
      }
      if (kind == 5.) result = base*hemi*.24+reflected*.28;
      result *= illumination*occlusion;
      if (lamp<0.) result += vec3(1.,.008,.002)*(-lamp);
      else if (lamp>3.) result += (vec3(.27,.33,.42)+emit)*lamp;
      else result += pow(emit,vec3(2.2))*lamp;
      result = max(vec3(0.),result);
      vec3 mapped = result*(2.51*result+.03)/(result*(2.43*result+.59)+.14);
      gl_FragColor = vec4(pow(clamp(mapped,0.,1.),vec3(.4545)),albedo.a*source.a);
    }`;

  function programFor(gl,compact) {
    const defines=(active==='mtb'?'#define BIKE 1\n':'')+(compact?'#define COMPACT 1\n':'')+(['gls580','mtb'].includes(active)?'#define GLS 1\n':'');
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, defines+fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    return program;
  }

  function readBytes(text) {
    if (text instanceof Uint8Array) return text;
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
    const raw = atob(text);
    const bytes = new Uint8Array(raw.length);
    for (let i=0; i<bytes.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }

  function linearColor(hex) {
    return hex.slice(1).match(/../g).map(c => Math.pow(parseInt(c,16)/255,2.2));
  }

  async function makeRenderer(gl, asset) {
    const compact=!!asset.compact;
    const program=programFor(gl,compact);
    const buffers=[],allocated=[];
    function dispose() {
      for (const loc of attributes) gl.disableVertexAttribArray(loc);
      buffers.forEach(b=>gl.deleteBuffer(b));
      allocated.forEach(t=>gl.deleteTexture(t));
      gl.useProgram(null);
      gl.deleteProgram(program);
    }
    const u = {};
    for (const key of ['joint','pivot','shift','eye','right','up','forward','lens','illumination','kind','surface','albedo','lamp','diffuseMap','surfaceMap','lightMap']) {
      u[key] = gl.getUniformLocation(program,key);
    }
    const attributes = (compact?['position','normal']:['position','normal','color','uv']).map(name => gl.getAttribLocation(program,name));
    for (const loc of attributes) gl.enableVertexAttribArray(loc);

    function createTexture(image) {
      const texture = gl.createTexture();
      allocated.push(texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (image) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
      const powerOfTwo = n => (n & (n-1)) === 0;
      if (image && powerOfTwo(image.width) && powerOfTwo(image.height)) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      } else {
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      }
      return texture;
    }
    const white = compact?null:createTexture(null);
    const textures = await Promise.all(asset.images.map(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return createTexture(image);
    }));
    function upload(target, bytes) {
      const buffer = gl.createBuffer();
      buffers.push(buffer);
      gl.bindBuffer(target,buffer);
      gl.bufferData(target,bytes,gl.STATIC_DRAW);
      return buffer;
    }
    function mesh(material, vertices, indices, center, joint, kit) {
      return {
        material, center, kit, joint:joints[joint]||fixed, count: indices.byteLength/2,
        vertices: upload(gl.ARRAY_BUFFER,vertices),
        indices: upload(gl.ELEMENT_ARRAY_BUFFER,indices)
      };
    }
    const parts = asset.parts.map(([id,vertices,indices,center,joint,kit]) =>
      mesh(asset.materials[id],readBytes(vertices),readBytes(indices),center,joint,kit));
    const opaque = parts.filter(part => !part.material.blend);
    const glass = parts.filter(part => part.material.blend);
    const floor = new Int16Array(40);
    [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([x,z],i) =>
      floor.set([x*30000,Math.round(floorY*32767/3),z*32767],i*10));
    const shadow = mesh(null,floor,new Uint16Array([0,1,2,0,2,3]));
    const finishes = { gloss:[.58,.16], metal:[.91,.27], matte:[.18,.86] };
    const lights = { studio:[.67,.67,.675], day:[1.22,1.24,1.26], night:[.245,.31,.51] };
    if (!compact) {
      gl.uniform1i(u.diffuseMap,0);
      gl.uniform1i(u.surfaceMap,1);
      gl.uniform1i(u.lightMap,2);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);

    function bindMaterial(m, settings) {
      let color = m.color;
      let surface = [m.metal,m.rough];
      let kind = 0;
      if (m.name === 'Car Paint'||m.name==='paint') {
        kind = 1;
        color = [...linearColor(settings.paint),1];
        surface = finishes[settings.finish];
      } else if (m.name === 'Material.012'||m.name==='wheel') {
        color = [...linearColor(settings.rimColor),1];
        surface = [.88,.21];
      } else if (m.name==='window' || m.name==='lens') {
        kind=2;
        color=[1,1,1,m.name==='window' ? .68:(settings.lamps ? .085:.19)];
      } else if (m.name==='leather'||m.name==='inset') {
        kind=4;
      } else if (m.name.includes('glass')) {
        kind = 2;
        color = [1,1,1,m.name.endsWith('_int') ? .88 : (settings.lamps ? .14 : .29)];
      } else if (m.name==='S63_Coloured' || m.name==='S63_Base') {
        kind = 6;
      } else if (m.name.startsWith('S63_Interior') || m.name === 'mirror') {
        kind = 4;
      } else if (m.name.startsWith('S63_Grille') || m.name === 'S63_Coloured.001') {
        kind = 5;
      } else if (m.name.startsWith('Tire_')||m.name==='tire') {
        kind = 3;
      } else if (m.name === 'Carbon Fiber 03' || m.name === 'Carbon Miror') {
        color = [.019,.021,.022,1];
      }
      gl.uniform1f(u.kind,kind);
      gl.uniform2fv(u.surface,surface);
      gl.uniform4fv(u.albedo,color);
      const headlight=m.name==='lamp'||/_(headlight|foglight|runninglight|taillight)/.test(m.name);
      const redLamp=['tail','s63amg21_runninglight','s63amg21_taillight'].includes(m.name);
      const lamp = redLamp ? (settings.lamps ? -3.4 : -.015)
        : headlight ? (settings.lamps ? 14.0 : .025)
        : m.emission < 0 ? 0 : (settings.lighting === 'night' ? 1.4 : .32);
      gl.uniform1f(u.lamp,lamp);
      if (compact) return;
      [m.texture,m.maps,m.emission].forEach((index,unit) => {
        gl.activeTexture(gl.TEXTURE0+unit);
        gl.bindTexture(gl.TEXTURE_2D,textures[index] || white);
      });
    }

    function draw(part) {
      gl.uniformMatrix3fv(u.joint,false,part.joint.rotation);
      gl.uniform3fv(u.pivot,part.joint.pivot);
      gl.uniform3fv(u.shift,part.joint.shift);
      gl.bindBuffer(gl.ARRAY_BUFFER,part.vertices);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.indices);
      if(compact) {
        gl.vertexAttribPointer(attributes[0],3,gl.SHORT,true,part.material?12:20,0);
        gl.vertexAttribPointer(attributes[1],3,gl.BYTE,true,part.material?12:20,8);
      } else {
        gl.vertexAttribPointer(attributes[0],3,gl.SHORT,true,20,0);
        gl.vertexAttribPointer(attributes[1],3,gl.BYTE,true,20,6);
        gl.vertexAttribPointer(attributes[2],3,gl.UNSIGNED_BYTE,true,20,9);
        gl.vertexAttribPointer(attributes[3],2,gl.FLOAT,false,20,12);
      }
      gl.drawElements(gl.TRIANGLES,part.count,gl.UNSIGNED_SHORT,0);
    }

    function render(camera, settings, moving) {
      const { yaw,pitch } = camera;
      const quality = settings.quality;
      const density=quality==='high'?2:quality==='low' ? .72:moving ? .88:1.55;
      const ratio = Math.min(density, window.devicePixelRatio || 1, 2100/Math.max(1,canvas.clientWidth));
      const w = Math.max(1,Math.round(canvas.clientWidth*ratio));
      const h = Math.max(1,Math.round(canvas.clientHeight*ratio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width=w;
        canvas.height=h;
      }
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const sp = Math.sin(pitch), cp = Math.cos(pitch);
      const distance = 9.8;
      const suv=active==='gls580';
      const doors=Math.max(joints.left?.value||0,joints.right?.value||0,joints.rearleft?.value||0,joints.rearright?.value||0);
      const raised = Math.max(joints.hood?.value||0,.64*(joints.trunk?.value||0));
      const sky=Math.max(raised,(active==='one1'||active==='senna')?doors:0);
      const mid=active==='mtb' ? 1.44 : (suv ? .932:.686);
      const eye = [distance*sin*cp,mid+.335*sky+distance*sp,distance*cos*cp];
      const forward = [-sin*cp,-sp,-cos*cp];
      const front = Math.pow(Math.abs(cos),8);
      const span = active==='mtb' ? Math.max(6.25-2.6*front,(3.65+sp*1.85)*w/h) : Math.max(6.52-(2.3-2.1*doors)*front+.19*doors,(3.05+3.9*sp+.58*sky+(suv ? .47:0))*w/h);
      const scale = 2*distance/span * settings.zoom/100;
      gl.viewport(0,0,w,h);
      gl.clearColor(0,0,0,0);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(u.eye,eye);
      gl.uniform3fv(u.right,[cos,0,-sin]);
      gl.uniform3fv(u.up,[-sp*sin,cp,-sp*cos]);
      gl.uniform3fv(u.forward,forward);
      gl.uniform2f(u.lens,scale,scale*w/h);
      gl.uniform3fv(u.illumination,lights[settings.lighting]);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.uniform1f(u.kind,-1);
      draw(shadow);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      let last;
      for (const part of opaque) {
        if (part.kit==='stockwing' ? settings.kit.includes('wing') : part.kit && !settings.kit.includes(part.kit)) continue;
        if (part.material !== last) bindMaterial(part.material,settings);
        last = part.material;
        draw(part);
      }
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      // Ordenar também os vidros já deslocados pelas portas e pela tampa traseira.
      function depth(part) {
        const {rotation:r,pivot:p}=part.joint, [x,y,z]=part.center.map((v,i)=>v-p[i]);
        return forward.reduce((d,v,i)=>d+v*(p[i]+part.joint.shift[i]+x*r[i]+y*r[i+3]+z*r[i+6]),0);
      }
      glass.sort((a,b) => depth(b)-depth(a));
      for (const part of glass) {
        bindMaterial(part.material,settings);
        draw(part);
      }
    }
    return Object.assign(render,{dispose});
  }

  let active=null, status='idle', headlights=false;
  const enabled=()=>active && status==='ready';
  let currentConfig;
  const config=()=>({...currentConfig,zoom:+byId('zoom').value,lamps:headlights});
  const camera = { yaw:cameraAngles.home, pitch:.20 };
  let ready, move, request=0, lastTime=0;
  let visible=false, rotating=false;
  let angularSpeed=0;
  const pointers = new Map();

  function schedule() {
    if (enabled() && visible && !document.hidden && !request) request=requestAnimationFrame(frame);
  }
  function frame(time) {
    request=0;
    if (!visible || document.hidden || !enabled()) return;
    if (move) {
      const t = clamp((time-move.start)/680,0,1);
      const ease = 1-(1-t)**3;
      camera.yaw = move.from + ease*move.delta;
      camera.pitch = move.pitch + ease*(move.toPitch-move.pitch);
      if (t===1) move=null;
    }
    const elapsed = clamp(time-lastTime,0,85);
    let moving=false;
    if (rolling && wheelMode()) {
      spin=(spin+Math.min(45,elapsed)*.003)%(2*Math.PI);
      const c=Math.cos(spin),s=Math.sin(spin);
      for(const axle of hinges) axle.rotation=[1,0,0,0,c,s,0,-s,c];
      moving=true;
    }
    for (const joint of hinges) {
      if (joint.value===joint.target) continue;
      const step = reduced ? 1 : elapsed/715;
      pose(joint,joint.value+clamp(joint.target-joint.value,-step,step));
      if (joint.value!==joint.target) moving=true;
    }
    if (rotating) camera.yaw += elapsed*.00032;
    if (!pointers.size && angularSpeed) {
      camera.yaw += angularSpeed*elapsed;
      angularSpeed *= Math.exp(-elapsed/105);
      if (Math.abs(angularSpeed)<.00004) angularSpeed=0;
    }
    lastTime=time;
    ready(camera,config(),Boolean(moving || move || rotating || angularSpeed || pointers.size));
    if(stage.dataset.drawn!==active){
      canvas.style.visibility='visible';
      stage.dataset.drawn=active;
      byId('parts').hidden=false;
      loading.hidden=true;
    }
    if (moving || rotating || move || angularSpeed) schedule();
  }
  function autoRotate(value) {
    rotating=value;
    angularSpeed=0;
    byId('rotate').setAttribute('aria-pressed',String(value));
    byId('rotate').textContent=value ? 'Parar rotação' : 'Rotação automática';
    schedule();
  }
  function aim(yaw,pitch) {
    autoRotate(false);
    const delta=yaw-camera.yaw;
    move={from:camera.yaw,delta:Math.atan2(Math.sin(delta),Math.cos(delta)),
      pitch:camera.pitch,toPitch:pitch,start:performance.now()-(reduced?700:0)};
    schedule();
  }
  function updateSwitches() {
    for (const b of partsButtons) b.setAttribute('aria-pressed',String(!!joints[b.dataset.part]?.target));
    all.textContent=wheelMode()?(rolling?'Parar rodas':'Girar rodas'):hinges.some(j=>j.target)?'Fechar tudo':'Abrir tudo';
    lamps.setAttribute('aria-pressed',String(headlights));
  }
  function toggle(joint) {
    if (!enabled()) return;
    if (joint) {
      joint.target=1-joint.target;
      if (joint.target) aim(joint.yaw,joint.pitch);
    } else {
      const value=hinges.some(j=>j.target)?0:1;
      for (const j of hinges) j.target=value;
      aim(cameraAngles.home,value ? .42 : .2);
    }
    updateSwitches();
    schedule();
  }
  for (const b of partsButtons) b.onclick=()=>toggle(joints[b.dataset.part]);
  all.onclick=()=>{
    if (!wheelMode()) return toggle();
    rolling=!rolling;
    updateSwitches();
    schedule();
  };
  lamps.onclick=()=>{headlights=!headlights;updateSwitches();schedule();};
  function reset() {
    rolling=false; spin=0;
    move=null;
    autoRotate(false);
    camera.yaw=cameraAngles.home;
    camera.pitch=.2;
    headlights=false;
    for (const j of hinges) { j.target=0; pose(j,0); }
    updateSwitches();
  }
  let serial=0,downloadURL,queue=Promise.resolve(),timer;
  const link=document.querySelector('.model-file');
  function release(){
    if(ready)ready.dispose();
    ready=null;
    delete stage.dataset.drawn;
    canvas.style.visibility='hidden';
    if(downloadURL) URL.revokeObjectURL(downloadURL);
    downloadURL=null;
    link.hidden=true;
    link.removeAttribute('href');
  }
  function showModel(car,state){
    currentConfig=state;
    const key=car.model||null;
    if(key!==active){
      serial++;
      clearTimeout(timer);
      release();
      active=key;
      status='idle';
      installJoints(active);
      reset();
      if(active){
        canvas.setAttribute('aria-label',car.name+' em 3D. Use as setas para girar.');
      }
    }
    if(active && visible && status==='idle') start();
    canvas.hidden=!enabled();
    const painted=enabled()&&stage.dataset.drawn===active;
    byId('parts').hidden=!painted;
    loading.hidden=!(active&&status!=='fallback'&&!painted);
    schedule();
  }
  function stills(){
    serial++;
    release();
    status='fallback';
    reset();
    lab.refresh();
  }
  function start(){
    if(!active||!visible||status==='loading') return;
    const version=++serial,key=active;
    status='loading';
    loading.hidden=false;
    // Uma única criação por vez impede que uma troca rápida sobrescreva o modelo atual.
    timer=setTimeout(()=>{
      queue=queue.then(async()=>{
        if(serial!==version) return;
        const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'default'});
        if(!gl) return stills();
        const {asset,buffer}=await models3D.load(key);
        if(serial!==version)return;
        const next=await makeRenderer(gl,asset);
        if(serial!==version){ next.dispose();return; }
        if(gl.isContextLost()){ next.dispose();return stills(); }
        ready=next;
        if(buffer) {
          downloadURL=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}));
          link.href=downloadURL;
          link.download=key+'.glb';
          link.textContent='Baixar GLB otimizado · '+(buffer.byteLength/1e6).toFixed(1).replace('.',',')+' MB ↓';
          link.hidden=false;
        }
        status='ready';
        lab.refresh();
      }).catch(error=>{
        if(serial===version){console.error(error);stills();}
      });
    },16);
  }
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();stills();});
  canvas.addEventListener('webglcontextrestored',()=>{status='idle';lab.refresh();});
  new IntersectionObserver(entries=>{
    // A ficha e o Studio podem alternar a visibilidade dentro do mesmo quadro.
    const entry=entries[entries.length-1];
    visible=entry.isIntersecting;
    if(visible && active && status==='idle')start();
    schedule();
  },{rootMargin:'120px'}).observe(stage);
  new ResizeObserver(schedule).observe(stage);
  document.addEventListener('visibilitychange',schedule);

  for (const button of document.querySelectorAll('[data-camera]')) {
    button.onclick=()=>{
      if (enabled()) aim(cameraAngles[button.dataset.camera],.18);
      else if (active && status==='fallback') lab.still(button.dataset.camera);
    };
  }
  byId('rotate').onclick=()=>{move=null;autoRotate(!rotating);};
  window.carViewer={showModel,reset,home:()=>aim(cameraAngles.home,.2),
    get status(){return status;}};
  function changeZoom(amount) {
    const control=byId('zoom');
    control.value=Number(control.value)+amount;
    schedule();
  }
  function orbit(x,y) {
    move=null;
    autoRotate(false);
    camera.yaw+=x;
    camera.pitch=clamp(camera.pitch+y,.045,1.18);
    schedule();
  }
  canvas.addEventListener('pointerdown',event => {
    if (event.button!==0 || pointers.size>=2) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,event);
    orbit(0,0);
  });
  canvas.addEventListener('pointermove',event => {
    const before=pointers.get(event.pointerId);
    if (!before) return;
    pointers.set(event.pointerId,event);
    if (pointers.size===1) {
      const drag = (before.clientX-event.clientX)*.009;
      orbit(drag,(event.clientY-before.clientY)*.006);
      if (!reduced) angularSpeed=clamp(drag/Math.max(10,event.timeStamp-before.timeStamp),-.004,.004);
    } else {
      const other=[...pointers.values()].find(p=>p.pointerId!==event.pointerId);
      const length=p=>Math.hypot(other.clientX-p.clientX,other.clientY-p.clientY);
      changeZoom((length(event)-length(before))*.3);
    }
  });
  canvas.addEventListener('lostpointercapture',event => {
    const last = pointers.get(event.pointerId);
    if (last && event.timeStamp-last.timeStamp>65) angularSpeed=0;
    pointers.delete(event.pointerId);
    schedule();
  });
  canvas.addEventListener('wheel',event => {
    if (document.activeElement!==canvas && !document.fullscreenElement) return;
    event.preventDefault();
    changeZoom(-Math.sign(event.deltaY)*5);
  },{passive:false});
  canvas.addEventListener('keydown',event => {
    const actions={
      ArrowLeft:()=>orbit(-.17,0), ArrowRight:()=>orbit(.17,0),
      ArrowUp:()=>orbit(0,.09), ArrowDown:()=>orbit(0,-.09),
      '+':()=>changeZoom(5), '-':()=>changeZoom(-5), Home:()=>byId('viewreset').click()
    };
    if (Object.hasOwn(actions,event.key)) {
      event.preventDefault();
      actions[event.key]();
    }
  });
})();

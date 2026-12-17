'use strict';

// Pontos na imagem original. Cada roda tem centro, semieixos e inclinação próprios.
// Para-choque e soleira acompanham a perspectiva de cada anúncio.
const photoParts={
  's63-capa':{
    rims:[[203.6,170.2,22.5,32.1,7],[359.4,153.6,13.7,26.8,5]],gain:.91,
    lip:'M16 188L86 193L100 199L160 198L174 188L176 202L100 205L79 199L11 194Z',
    sill:'M231 185L329 167L338 160L339 173L228 193Z',wing:[345,96,370,100,72,18]
  }
};
function photoKit(info,kit,prefix) {
  if (!kit.length) return '';
  const [x,y,r,b,w,h]=info.wing, top=y-h, end=r+12;
  const parts={
    splitter:`<path d="${info.lip}"/>`,
    skirts:`<path d="${info.sill}"/>`,
    wing:`<path d="M${x} ${y}l4 1 5 -${h}h-5ZM${r-5} ${b+2}l5 1 6 -${h+4}h-6Z"/>
      <path d="M${end-w} ${top-4}l${w} 1 -6 6 -${w-9} -2Z"/>
      <path d="M${end-13} ${top-3}l16 -1 -2 10 -10 1Z" fill="#151619"/>`
  };
  return `<svg class="aero" viewBox="0 0 400 ${info.height||267}" aria-hidden="true">
    <defs><linearGradient id="${prefix}-carbon" x2="0.04" y2="1">
      <stop stop-color="#757678"/><stop offset=".19" stop-color="#242529"/>
      <stop offset=".48" stop-color="#070809"/><stop offset=".69" stop-color="#343334"/>
      <stop offset="1" stop-color="#080808"/>
    </linearGradient></defs>
    <g fill="url(#${prefix}-carbon)" stroke="#131313" stroke-linejoin="round" stroke-width=".65">
      ${kit.map(k=>parts[k]||'').join('')}
    </g></svg>`;
}
function photoView(host,car,state) {
  const info=photoParts[car.id], prefix=host.id;
  const uri=car.photo;
  // Máscaras de materiais renderizadas na câmera da bicicleta.
  const layers='assets/camadas/'+car.id+'-';
  if(info.rendered){
    host.classList.add('wide-photo');
    if(host.firstElementChild?.dataset.model!==car.id){
      host.innerHTML=`<div class="photocar" data-model="${car.id}">
        <img src="${uri}" alt="${car.name}">
        <div class="layer repaint" aria-hidden="true"><img src="${uri}" alt=""></div>
        <div class="layer recolor" aria-hidden="true"><img src="${uri}" alt=""></div>
        <div class="kit-layer"></div>
      </div>`;
      for(const [cls,target] of [['.repaint','paint'],['.recolor','wheel']]){
        const style=host.querySelector(cls).style;
        style.maskImage='url("'+layers+target+'.webp")';
        style.maskSize='100% 100%';
      }
    }
  } else {
  const rimShape=info.rims.map(([x,y,rx,ry,d])=>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${d} ${x} ${y})"/>`).join('');
  const scaleY=1/(info.height||267);
  host.classList.toggle('wide-photo',!!info.height);
  if (host.firstElementChild?.dataset.model!==car.id) {
    host.innerHTML=`<div class="photocar" data-model="${car.id}">
      <img src="${uri}" alt="${car.name}">
      <svg class="mask-def" width="0" height="0" aria-hidden="true"><defs>
        <clipPath id="${prefix}-paint" clipPathUnits="objectBoundingBox">
          <path clip-rule="evenodd" transform="scale(.0025 ${scaleY})" d="${bodyMasks[car.id].join(' ')}"/>
        </clipPath>
        <clipPath id="${prefix}-wheels" clipPathUnits="objectBoundingBox">
          ${rimShape.replaceAll('transform="rotate','transform="scale(.0025 '+scaleY+') rotate')}
        </clipPath>
      </defs></svg>
      <div class="layer repaint" style="clip-path:url(#${prefix}-paint)" aria-hidden="true"><img src="${uri}" alt=""></div>
      <div class="layer recolor" style="clip-path:url(#${prefix}-wheels)" aria-hidden="true"><img src="${uri}" alt=""></div>
      <div class="kit-layer"></div>
    </div>`;
  }
  }
  const luminance=hex=>hex.slice(1).match(/../g).reduce((s,c,i)=>s+parseInt(c,16)*[.29,.58,.13][i]/255,0);
  const body=host.querySelector('.repaint'), rim=host.querySelector('.recolor');
  function tone(layer,color,value,contrast) {
    layer.style.setProperty('--tone',color);
    layer.style.setProperty('--value',value);
    layer.style.setProperty('--contrast',contrast);
  }
  body.hidden=state.paint===car.color && state.finish==='metal';
  const matte=state.finish==='matte', gloss=state.finish==='gloss';
  tone(body,state.paint,info.gain*(.41+1.19*luminance(state.paint))*(gloss?1.11:matte ? .91 : 1),gloss?1.14:matte ? .78 : 1);
  rim.hidden=state.wheels==='stock'||(!!car.model && state.wheels===(info.stock||(car.id==='gls580'?'silver':'dark')));
  const boost=1.45;
  tone(rim,state.rimColor,(.35+1.98*luminance(state.rimColor))*boost,1.045);
  const kit=host.querySelector('.kit-layer');
  if (kit.dataset.parts!==state.kit.join('-')) {
    kit.innerHTML=info.rendered?state.kit.map(part=>`<img src="${layers}${part}.webp" alt="">`).join(''):photoKit(info,state.kit,prefix);
    kit.dataset.parts=state.kit.join('-');
  }
}

Object.assign(photoParts,{
  mtb:{rendered:true,stock:'dark',gain:1.11},
  senna:{height:200,rims:[[210,138,16.1,25,7],[343,122,10.6,23,4]],gain:1.03,
    lip:'M32 151Q94 168 181 155L187 149L189 161Q124 175 25 158Z',
    sill:'M232 149L320 133L324 129L325 138L230 155Z',wing:[288,76,351,75,122,34]},
  one1:{height:200,rims:[[219,129,14.8,25.8,6],[345,113,10.8,23.4,5]],gain:.94,
    lip:'M35 146Q98 164 192 155L199 149L199 159Q126 176 28 153Z',
    sill:'M238 143L326 128L328 124L329 134L235 151Z',wing:[281,74,348,72,116,28]},
  gls580:{height:200,rims:[[204,145,17,28,6],[345,133,11.4,24,6]],gain:.88,
    lip:'M39 145Q96 153 170 151L174 145L174 155Q84 161 36 151Z',
    sill:'M228 149L317 135L322 130L323 141L228 157Z',wing:[290,24,330,27,79,8]}
});

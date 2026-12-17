'use strict';

const stage = document.querySelector('.stage');
const fullscreen = document.querySelector('#fullscreen');
fullscreen.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch {
    toast('Tela cheia indisponível neste navegador');
  }
};
document.addEventListener('fullscreenchange', () => {
  fullscreen.textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia ⛶';
});

if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.animate([
        {opacity:0,transform:'translateY(24px)'},
        {opacity:1,transform:'translateY(0)'}
      ], {duration:650,easing:'cubic-bezier(.2,.7,.2,1)'});
      observer.unobserve(entry.target);
    }
  }, {threshold:.12});
  document.querySelectorAll('.stats,.editorial,.catalog h2,.studio-grid').forEach(el => observer.observe(el));
}

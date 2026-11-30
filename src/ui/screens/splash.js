import { h } from '../dom.js';
import { BRAND, preloadBrand } from '../../core/assets.js';
import { unlockAudio, sfx } from '../../audio/audio.js';
import { go } from '../router.js';

export function splashScreen() {
  const bar = h('i');
  const tap = h('div.tap', 'Loading…');
  const el = h('section.splash', { role: 'button', 'aria-label': 'Tap to start' },
    h('div.logo-wrap', {}, h('img', { src: BRAND.logo, alt: 'Optimum logo' })),
    h('div.title-lockup', {},
      h('div.kicker', 'OPTIMUM'),
      h('h1', 'SIGNAL WARS'),
      h('div.tagline', 'Capture the Network. Accelerate the Signal. Dominate the Battlefield.')),
    h('div.loadbar', {}, bar),
    tap,
  );
  let ready = false;
  const start = () => {
    if (!ready) return;
    unlockAudio();
    sfx('select');
    go('menu');
  };
  el.addEventListener('pointerup', start);
  const onKey = (e) => { if (e.key === 'Enter' || e.key === ' ') start(); };
  window.addEventListener('keydown', onKey);

  return {
    el,
    mounted() {
      const fonts = document.fonts?.ready || Promise.resolve();
      Promise.all([preloadBrand((p) => (bar.style.width = `${Math.round(p * 90)}%`)), fonts]).then(() => {
        bar.style.width = '100%';
        ready = true;
        tap.textContent = 'Tap anywhere to start';
      });
    },
    destroy() { window.removeEventListener('keydown', onKey); },
  };
}

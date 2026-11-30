// Tiny DOM helpers + inline SVG icon set + shared UI components.
import { BRAND } from '../core/assets.js';
import { getRegion } from '../data/regions.js';
import { TEAM_PALETTE } from '../data/palette.js';
import { store } from '../core/store.js';
import { sfx } from '../audio/audio.js';

/** h('div.class#id', {attrs, on:{click}}, ...children) */
export function h(tag, attrs = {}, ...children) {
  const [, name, rest] = tag.match(/^([a-z0-9-]+)?(.*)$/i);
  const el = document.createElement(name || 'div');
  rest.replace(/([.#])([\w-]+)/g, (_, sym, v) => { if (sym === '.') el.classList.add(v); else el.id = v; });
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { children.unshift(attrs); attrs = {}; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') Object.entries(v).forEach(([ev, fn]) => el.addEventListener(ev, fn));
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'class') el.className += ' ' + v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const P = {
  pause: '<rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/>',
  play: '<path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/>',
  back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  gear: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm9 4.6v-2.2l-2.4-.6a7 7 0 0 0-.7-1.7l1.3-2.1-1.6-1.6-2.1 1.3a7 7 0 0 0-1.7-.7L13.2 3h-2.4l-.6 2.4a7 7 0 0 0-1.7.7L6.4 4.8 4.8 6.4l1.3 2.1a7 7 0 0 0-.7 1.7L3 10.9v2.2l2.4.6c.2.6.4 1.2.7 1.7l-1.3 2.1 1.6 1.6 2.1-1.3c.5.3 1.1.6 1.7.7l.6 2.5h2.4l.6-2.4a7 7 0 0 0 1.7-.7l2.1 1.3 1.6-1.6-1.3-2.1c.3-.5.6-1.1.7-1.7l2.4-.6z"/>',
  user: '<circle cx="12" cy="8" r="4.2"/><path d="M3.8 20.2c.8-4 4.2-6.2 8.2-6.2s7.4 2.2 8.2 6.2a1 1 0 0 1-1 1.2H4.8a1 1 0 0 1-1-1.2z"/>',
  shop: '<path d="M4 9h16l-1.2 10.2A2 2 0 0 1 16.8 21H7.2a2 2 0 0 1-2-1.8L4 9z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  map: '<path d="M3 6.5l5.5-2.5 7 2.5L21 4v13.5L15.5 20l-7-2.5L3 20z" opacity=".35"/><path d="M8.5 4v13.5M15.5 6.5V20" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 6.5l5.5-2.5 7 2.5L21 4v13.5L15.5 20l-7-2.5L3 20z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6"/>',
  star: '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/>',
  shield: '<path d="M12 2.5l8 3v6.2c0 4.8-3.4 8.6-8 9.8-4.6-1.2-8-5-8-9.8V5.5z"/><path d="M12 6.5v11" stroke="#fff" stroke-opacity=".5" stroke-width="1.6"/>',
  bolt: '<path d="M13.5 2L4.5 13.5h6L9.5 22l9-11.5h-6z"/>',
  sword: '<path d="M14.5 3H21v6.5L10.8 19.7l-1.9-1.9-2.1 2.1 1.1 1.1-1.5 1.5-4.9-4.9 1.5-1.5 1.1 1.1 2.1-2.1-1.9-1.9z"/>',
  boot: '<path d="M7 3h6v8.5l6.5 3a2.5 2.5 0 0 1 1.5 2.3V19H3v-3.2l4-1.6z"/><rect x="3" y="19.5" width="18" height="2" rx="1"/>',
  flag: '<path d="M5 21V3.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M6 4h11l-2.5 4 2.5 4H6z"/>',
  music: '<path d="M9 17.5V6l11-2.5v11.2" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="6.5" cy="17.5" r="3"/><circle cx="17.5" cy="15" r="3"/>',
  sound: '<path d="M4 9h4l5-4.5v15L8 15H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  share: '<circle cx="18" cy="5.5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="18.5" r="3"/><path d="M8.6 10.6l6.8-3.7M8.6 13.4l6.8 3.7" stroke="currentColor" stroke-width="2.2"/>',
  download: '<path d="M12 3.5v11M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 17.5v2a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  home: '<path d="M3.5 11L12 3.8l8.5 7.2V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0z"/><path d="M7 5H3.5v1.5A3.5 3.5 0 0 0 7 10M17 5h3.5v1.5A3.5 3.5 0 0 1 17 10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 13.5h3v4h-3z"/><rect x="7" y="17.5" width="10" height="3.5" rx="1"/>',
  target: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="1.8"/>',
  drag: '<circle cx="5.5" cy="17.5" r="3"/><path d="M8 15.5L18.5 5" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3 3"/><path d="M14 4.5h5.5V10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  tower: '<path d="M6 21V9l-1.5-3h15L18 9v12z"/><path d="M4.5 6V3h2.5v2h2.5V3h5v2h2.5V3h2.5v3" /><rect x="10" y="15" width="4" height="6" rx="2" fill="#fff" fill-opacity=".5"/>',
  ratio: '<rect x="3" y="14" width="4" height="7" rx="1"/><rect x="10" y="9" width="4" height="12" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/>',
  multi: '<circle cx="5" cy="6" r="2.6"/><circle cx="5" cy="18" r="2.6"/><circle cx="19" cy="12" r="3"/><path d="M7 7l9 4M7 17l9-4" stroke="currentColor" stroke-width="2.2"/>',
  lake: '<path d="M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M7 4l3 5H4zM15 3l4 6h-8z"/>',
  enemy: '<path d="M4 20l7-7M11 20l-7-7M20 4l-7 7M13 4l7 7" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
  clash: '<path d="M12 2l2 6 6-2-4 5 5 3-6 1 1 6-4-4-4 4 1-6-6-1 5-3-4-5 6 2z"/>',
  reinforce: '<path d="M12 3v12M6 9l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><rect x="4" y="17" width="16" height="4" rx="2"/>',
  upgrade: '<path d="M12 3l7 7h-4v5H9v-5H5z"/><rect x="5" y="17" width="14" height="4" rx="2"/>',
  energy: '<path d="M12 2l6 9-6 11-6-11z"/><path d="M12 2l-2 9 2 11" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.4"/>',
  burst: '<path d="M2 12h6M3 7h5M3 17h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M14 2l-5 11h4l-1 9 7-12h-4l2-8z"/>',
  fortress: '<path d="M3 21V8h3V5h3v3h2V5h2v3h2V5h3v3h3v13z"/><rect x="10" y="15" width="4" height="6" rx="2" fill="#fff" fill-opacity=".5"/>',
  core: '<path d="M12 2l8.5 5v10L12 22l-8.5-5V7z"/><circle cx="12" cy="12" r="3.6" fill="#fff" fill-opacity=".6"/>',
  gateway: '<path d="M7.5 6a6 6 0 0 0 0 12c2 0 3.3-1.3 4.5-3 1.2 1.7 2.5 3 4.5 3a6 6 0 0 0 0-12c-2 0-3.3 1.3-4.5 3C10.8 7.3 9.5 6 7.5 6z" fill="none" stroke="currentColor" stroke-width="2.6"/>',
  field: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/><path d="M8 12h8M13 9l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  'multi-enemy': '<circle cx="7" cy="8" r="3.5"/><circle cx="17" cy="8" r="3.5"/><path d="M1.5 20c.5-4 3-6 5.5-6s5 2 5.5 6zM11.5 20c.5-4 3-6 5.5-6s5 2 5.5 6z"/>',
  clock: '<circle cx="12" cy="13" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 8.5V13l3 2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M9 2.5h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  turbocard: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M9 8.5h6M9 12h6M9 15.5h4" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>',
  tank: '<rect x="2" y="13" width="20" height="6" rx="3"/><rect x="5" y="8" width="11" height="6" rx="2"/><path d="M14 10.5h8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="6" cy="16" r="1.3" fill="#fff" fill-opacity=".6"/><circle cx="12" cy="16" r="1.3" fill="#fff" fill-opacity=".6"/><circle cx="18" cy="16" r="1.3" fill="#fff" fill-opacity=".6"/>',
  tankHp: '<rect x="2" y="13" width="20" height="6" rx="3"/><path d="M12 2.5l6 2.2v3.6c0 2.8-2.6 4.6-6 5.4-3.4-.8-6-2.6-6-5.4V4.7z"/>',
  tankAtk: '<rect x="2" y="13" width="20" height="6" rx="3"/><rect x="5" y="8" width="9" height="6" rx="2"/><path d="M12 10.5h10" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="21" cy="5" r="2.5"/>',
  tankSpeed: '<rect x="6" y="13" width="16" height="6" rx="3"/><rect x="9" y="8" width="9" height="6" rx="2"/><path d="M1 9h5M2 13h3M1 17h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  tankRate: '<rect x="2" y="13" width="20" height="6" rx="3"/><rect x="5" y="8" width="9" height="6" rx="2"/><path d="M14 10.5h4M19 8.5l3-2M19 12.5l3 2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  gift: '<rect x="3" y="9" width="18" height="12" rx="2"/><rect x="2" y="6.5" width="20" height="4" rx="1.5"/><path d="M12 6.5V21" stroke="#fff" stroke-opacity=".6" stroke-width="2"/><path d="M12 6.5C10 2.5 6 3 7 5.5c.6 1.3 3 1 5 1zM12 6.5c2-4 6-3.5 5-1-.6 1.3-3 1-5 1z"/>',
  gear2: '<path d="M12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/>',
  hand: '<path d="M9 11V4.5a1.75 1.75 0 0 1 3.5 0V10l.2-1.6a1.7 1.7 0 0 1 3.3.2v1.6l.3-1a1.6 1.6 0 0 1 3.1.6V15c0 3.9-2.6 7-6.4 7-2.6 0-4.4-1.2-5.7-3.3L4.3 14a1.8 1.8 0 0 1 2.9-2l1.8 1.6z" fill="#fff" stroke="#1d2233" stroke-width="1.4" stroke-linejoin="round"/>',
};

export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.style.display = 'contents';
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="${cls}">${P[name] || P.star}</svg>`;
  return span.firstChild;
}

/** Opti Coin: silver rim, the official Optimum logo as its face. */
export function coin(size) {
  const c = h('span.coin', {}, h('img', { src: BRAND.logo, alt: '' }));
  if (size) c.style.setProperty('--s', `${size}px`);
  return c;
}

export function coinPill() {
  const amt = h('span.amt', String(store.get().coins));
  const el = h('div.coin-pill', { title: 'Opti Coins', 'aria-label': 'Opti Coins' }, coin(), amt);
  let last = store.get().coins;
  const off = store.on('change', (s) => {
    if (s.coins !== last) {
      last = s.coins; amt.textContent = String(s.coins);
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }
  });
  el._cleanup = off;
  el.setAmount = (n) => { amt.textContent = String(n); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };
  return el;
}

export function flagEl(code, cls = '', lazy = false) {
  const r = getRegion(code);
  return h(`img.flag${cls ? '.' + cls : ''}`, { src: r?.flag || '', alt: r ? `${r.name} flag` : '', loading: lazy ? 'lazy' : 'eager' });
}

export function playerChip(on) {
  const p = store.get().profile;
  if (!p) return h('span');
  const r = getRegion(p.region);
  const pal = TEAM_PALETTE[r?.colorId || 'blue'];
  return h('button.player-chip', { on: { click: () => { sfx('tap'); on?.(); } }, 'aria-label': 'Open profile' },
    flagEl(p.region), h('span', p.name), h('i.swatch', { style: { background: pal.main } }));
}

export function stars(n, total = 3) {
  return h('span.stars', {}, Array.from({ length: total }, (_, i) => {
    const s = icon('star');
    s.style.color = i < n ? '#ffcf3d' : 'rgba(0,0,0,0.25)';
    s.style.filter = i < n ? 'drop-shadow(0 2px 0 #a87700)' : 'none';
    return s;
  }));
}

export function button(label, { cls = '', icon: ic, on, disabled } = {}) {
  const b = h(`button.btn${cls ? '.' + cls.split(' ').join('.') : ''}`, { disabled: !!disabled }, ic ? icon(ic) : null, label);
  b.addEventListener('click', (e) => { if (b.disabled) return; sfx('tap'); on?.(e); });
  return b;
}

export function iconButton(name, label, on) {
  return h('button.icon-btn', { 'aria-label': label, title: label, on: { click: () => { sfx('tap'); on?.(); } } }, icon(name));
}

/** Illustrated sky + rolling hills backdrop used by menu screens. */
export function sky({ night = false } = {}) {
  const el = h('div.sky');
  if (night) el.style.background = 'linear-gradient(180deg, #10142a 0%, #1f2a55 45%, #3c58a8 80%, #6f8fd8 100%)';
  for (let i = 0; i < 28; i++) {
    el.append(h('i.star', { style: { left: `${Math.random() * 100}%`, top: `${Math.random() * 40}%`, animationDelay: `${Math.random() * 3}s` } }));
  }
  for (let i = 0; i < 4; i++) {
    const w = 80 + Math.random() * 90;
    el.append(h('i.cloud', { style: { width: `${w}px`, height: `${w * 0.32}px`, top: `${4 + i * 7 + Math.random() * 4}%`, animationDuration: `${60 + Math.random() * 60}s`, animationDelay: `${-Math.random() * 80}s`, opacity: 0.55 + Math.random() * 0.3 } }));
  }
  el.insertAdjacentHTML('beforeend', `
    <svg class="hills" viewBox="0 0 1200 400" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 210 C 180 120 330 160 470 200 S 760 110 930 150 S 1120 210 1200 170 V400 H0Z" fill="#5d9b62"/>
      <path d="M0 260 C 160 200 300 240 450 270 S 700 210 880 240 S 1100 300 1200 250 V400 H0Z" fill="#6fb46d"/>
      <path d="M0 320 C 200 270 380 300 560 320 S 900 280 1200 310 V400 H0Z" fill="#82c57a"/>
      <g fill="#3f8a4a">
        <circle cx="140" cy="232" r="16"/><circle cx="160" cy="238" r="12"/><circle cx="1010" cy="214" r="15"/><circle cx="1030" cy="222" r="11"/>
        <circle cx="620" cy="292" r="13"/><circle cx="640" cy="298" r="10"/>
      </g>
    </svg>`);
  return el;
}

export function toast(parent, text) {
  const t = h('div.toast', text);
  parent.append(t);
  setTimeout(() => t.remove(), 2300);
}

export function modal(parent, content, { onClose } = {}) {
  const close = () => { back.remove(); onClose?.(); };
  const box = h('div.modal.card', {}, h('button.x', { 'aria-label': 'Close', on: { click: () => { sfx('tap'); close(); } } }, icon('close')), content);
  const back = h('div.modal-back', { on: { click: (e) => { if (e.target === back) close(); } } }, box);
  parent.append(back);
  return { close, el: back };
}

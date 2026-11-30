import { h, sky, coinPill, iconButton, icon, flagEl, button, stars } from '../dom.js';
import { store } from '../../core/store.js';
import { getRegion } from '../../data/regions.js';
import { TEAM_PALETTE } from '../../data/palette.js';
import { LEVELS } from '../../data/levels.js';
import { BRAND } from '../../core/assets.js';
import { setMusic } from '../../audio/audio.js';
import { go } from '../router.js';

export function profileScreen() {
  const s = store.get();
  const p = s.profile;
  if (!p) return { el: h('section'), mounted() { go('setup'); } };
  const r = getRegion(p.region);
  const pal = TEAM_PALETTE[r?.colorId || 'blue'];
  const pill = coinPill();
  const done = Object.values(s.levels).filter((l) => l.completed).length;
  const starsTotal = Object.values(s.levels).reduce((a, l) => a + (l.stars || 0), 0);
  const tile = (v, label) => h('div.stat-tile', {}, h('b', String(v)), h('span', label));

  const thumb = h(`div.thumb${s.turbocard.unlocked ? '' : '.locked'}`, { style: { position: 'relative' } }, h('img', { src: BRAND.turbocard, alt: s.turbocard.unlocked ? 'Your TurboCard' : 'Locked TurboCard' }), s.turbocard.unlocked ? null : icon('lock'));

  const el = h('section', {},
    sky({ night: true }),
    h('header.topbar', {}, iconButton('back', 'Back', () => go('menu')), h('h1', 'Profile'), pill),
    h('div.page-body.scroll', {},
      h('div.page-inner', {},
        h('div.profile-head.card', {},
          h('div.avatar', {}, h('img.m', { src: BRAND.mascot, alt: '' }), flagEl(p.region)),
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('h2', p.name),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: 'var(--ink-soft)', margin: '4px 0 10px' } },
              r?.name, h('i', { style: { width: '14px', height: '14px', borderRadius: '50%', background: pal.main, display: 'inline-block' } }), pal.name),
            button('Edit name or region', { cls: 'small silver', icon: 'user', on: () => go('setup', { edit: true }) }))),
        h('div.card', {},
          h('div', { style: { padding: '16px 16px 0', display: 'flex', justifyContent: 'space-between', fontWeight: 800 } }, h('span', 'Campaign progress'), h('span', `${done}/${LEVELS.length}`)),
          h('div', { style: { padding: '10px 16px 0' } }, h('div.progress', {}, h('i', { style: { width: `${(done / LEVELS.length) * 100}%` } }))),
          h('div.stat-grid', {},
            tile(starsTotal, 'Stars earned'), tile(s.coins, 'Opti Coins'), tile(s.stats.coinsEarned, 'Coins earned'),
            tile(s.stats.wins, 'Victories'), tile(s.stats.captures, 'Towers captured'), tile(s.stats.sent, 'Soldiers sent'))),
        h('div.collect.card', {},
          thumb,
          h('div', { style: { flex: 1 } },
            h('b', { style: { fontFamily: 'var(--font-head)', fontWeight: 600, fontSize: '20px' } }, 'TurboCard collection'),
            h('p.muted', { style: { fontWeight: 700, margin: '6px 0 12px', fontSize: '14px' } },
              s.turbocard.unlocked ? `Unlocked ${new Date(s.turbocard.unlockedAt).toLocaleDateString()}. A digital collectible image — not an on-chain NFT.` : 'Complete all 20 levels to unlock your TurboCard.'),
            s.turbocard.unlocked
              ? button(s.turbocard.opened ? 'View TurboCard' : 'Open sachet', { cls: 'small gold', icon: 'turbocard', on: () => go('reward', { fromProfile: true }) })
              : h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800 } }, stars(0, 1), `Level 20 required`))),
        button('Campaign map', { cls: 'block', icon: 'map', on: () => go('campaign') }))));
  thumb.querySelector('svg')?.setAttribute('style', 'position:absolute;width:30px;height:30px;color:#fff');
  return { el, mounted() { setMusic('menu'); }, destroy() { pill._cleanup?.(); } };
}

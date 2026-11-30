import { h, sky, coinPill, iconButton, icon, coin, button, toast } from '../dom.js';
import { store } from '../../core/store.js';
import { UPGRADES, upgradeCost, MAX_UPGRADE } from '../../data/upgrades.js';
import { sfx, setMusic } from '../../audio/audio.js';
import { go } from '../router.js';

const COLORS = {
  strength: 'linear-gradient(160deg,#ff7a7f,#d6363c)', speed: 'linear-gradient(160deg,#7fd8ff,#2a8fe0)',
  production: 'linear-gradient(160deg,#7fe0a8,#1f9a58)', army: 'linear-gradient(160deg,#ffd27a,#e09a00)',
  burst: 'linear-gradient(160deg,#9db8ff,#3a5fe0)', shield: 'linear-gradient(160deg,#c9b3ff,#7a4ae0)',
  tankHp: 'linear-gradient(160deg,#a3b18a,#556b2f)', tankAtk: 'linear-gradient(160deg,#fdba74,#c2410c)',
  tankSpeed: 'linear-gradient(160deg,#94a3b8,#334155)', tankRate: 'linear-gradient(160deg,#fcd34d,#b45309)',
};

export function shopScreen({ back = 'campaign' } = {}) {
  const pill = coinPill();
  const grid = h('div.shop-grid');

  function render(flashId) {
    const s = store.get();
    grid.replaceChildren(...UPGRADES.map((u) => {
      const lvl = s.upgrades[u.id] || 0;
      const cost = upgradeCost(lvl);
      const maxed = lvl >= MAX_UPGRADE;
      const afford = cost != null && s.coins >= cost;
      const buy = button(maxed ? 'Maxed out' : '', {
        cls: maxed ? 'silver block' : afford ? 'gold block' : 'silver block',
        disabled: maxed,
        on: () => {
          if (!afford) { sfx('deny'); toast(el, `You need ${cost - store.get().coins} more Opti Coins`); return; }
          if (store.buyUpgrade(u.id)) { sfx('buy'); render(u.id); }
        },
      });
      if (!maxed) buy.append(coin(), String(cost));
      const card = h('div.upg.card', {},
        h('div.upg-head', {}, h('div.upg-icon', { style: { background: COLORS[u.id] } }, icon(u.icon)),
          h('div', {}, h('h3', u.name), h('span.muted', { style: { fontWeight: 800, fontSize: '13px' } }, `Level ${lvl} / ${MAX_UPGRADE}`))),
        h('p', u.desc),
        h('div.pips', {}, Array.from({ length: MAX_UPGRADE }, (_, i) => h(`i${i < lvl ? '.on' : ''}`))),
        h('div.effect', {}, h('span', lvl ? u.fmt(lvl) : 'Not upgraded'), maxed ? h('span', 'MAX') : h('span.next', `→ ${u.fmt(lvl + 1)}`)),
        buy);
      if (flashId === u.id) card.classList.add('bought');
      return card;
    }));
  }

  const el = h('section', {},
    sky({ night: true }),
    h('header.topbar', {}, iconButton('back', 'Back', () => go(back)), h('h1', 'Upgrade Shop'), pill),
    h('div.scroll', { style: { flex: 1 } },
      h('p.shop-intro', 'Spend Opti Coins earned in battle. Upgrades are permanent and apply to every level — choose wisely, prices rise with each level.'),
      grid));
  render();
  return { el, mounted() { setMusic('menu'); }, destroy() { pill._cleanup?.(); } };
}

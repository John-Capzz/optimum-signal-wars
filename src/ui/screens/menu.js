import { h, sky, coinPill, playerChip, button, icon } from '../dom.js';
import { BRAND } from '../../core/assets.js';
import { store } from '../../core/store.js';
import { setMusic } from '../../audio/audio.js';
import { go } from '../router.js';
import { LEVELS } from '../../data/levels.js';

export function menuScreen() {
  const s = store.get();
  const hasProfile = !!s.profile;
  const pill = coinPill();
  const done = Object.values(s.levels).filter((l) => l.completed).length;

  const play = () => go(hasProfile ? 'campaign' : 'setup', { first: !hasProfile });

  const tile = (label, ic, on, extra) => {
    const b = button('', { cls: 'silver', on });
    b.append(icon(ic), h('span', label));
    if (extra) b.append(extra);
    return b;
  };

  const el = h('section.menu', {},
    sky({ night: true }),
    h('header.topbar', {},
      hasProfile ? playerChip(() => go('profile')) : h('span'),
      h('span', { style: { flex: 1 } }),
      hasProfile ? pill : null),
    h('main.menu-main', {},
      h('div.menu-hero', {}, h('img', { src: BRAND.mascot, alt: 'The Optimum mascot' })),
      h('div.menu-col', {},
        h('div.title-lockup', {},
          h('div.kicker', h('img', { src: BRAND.logoAlpha, alt: '' }), 'OPTIMUM'),
          h('h1', 'SIGNAL WARS'),
          h('div.tagline', 'Capture the Network. Accelerate the Signal.')),
        h('div.menu-buttons', {},
          button(hasProfile ? (done ? `Continue · Level ${Math.min(done + 1, LEVELS.length)}` : 'Play') : 'Play', { cls: 'big green block', icon: 'play', on: play }),
          hasProfile ? h('div.row', {},
            tile('Upgrades', 'shop', () => go('shop')),
            tile('Profile', 'user', () => go('profile')),
            tile('Settings', 'gear', () => go('settings'))) : null),
        h('div.menu-foot', 'A community game for Optimum · v1.0'))),
  );
  return {
    el,
    mounted() { setMusic('menu'); },
    destroy() { pill._cleanup?.(); },
  };
}

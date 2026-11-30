// Campaign map: a winding road through the ten biomes, bottom (L1) to top (L10).
import { h, sky, coinPill, playerChip, iconButton, icon, stars, coin, flagEl, button, modal, toast } from '../dom.js';
import { store } from '../../core/store.js';
import { LEVELS, objectiveLabel } from '../../data/levels.js';
import { pickOpponents, getRegion } from '../../data/regions.js';
import { BIOMES, drawDecor } from '../../render/background.js';
import { BRAND } from '../../core/assets.js';
import { rng, formatTime } from '../../core/math.js';
import { setMusic, sfx } from '../../audio/audio.js';
import { go } from '../router.js';
import { challengeLevel } from '../../data/challenge.js';

const XS = [50, 28, 68, 34, 72, 30, 64, 36, 70, 30, 62, 34, 72, 28, 66, 36, 70, 30, 64, 50];
const STEP = 170, TOP_PAD = 190, BOTTOM_PAD = 150;

export function campaignScreen({ justCreated = false, focus } = {}) {
  const s = store.get();
  const total = LEVELS.length;
  const highest = store.highestUnlocked(total);
  const mapH = TOP_PAD + BOTTOM_PAD + STEP * (total - 1);
  const pill = coinPill();

  const canvas = h('canvas', { style: { position: 'absolute', inset: 0, width: '100%', height: '100%' } });
  const map = h('div.map', { style: { height: `${mapH}px` } }, canvas);
  const scroller = h('div.map-scroll', {}, map);
  const posY = (i) => mapH - BOTTOM_PAD - i * STEP;

  // nodes
  LEVELS.forEach((lv, i) => {
    const rec = s.levels[lv.id];
    const unlocked = store.isUnlocked(lv.id);
    const done = !!rec?.completed;
    const current = unlocked && !done && lv.id === highest;
    const cls = ['node', done ? 'done' : '', current ? 'current' : '', !unlocked ? 'locked' : '', lv.final ? 'final' : ''].filter(Boolean).join('.');
    const node = h(`button.${cls}`, {
      style: { left: `${XS[i]}%`, top: `${posY(i)}px` },
      'aria-label': `Level ${lv.id}: ${lv.name}${!unlocked ? ' (locked)' : done ? ' (completed)' : ''}`,
      on: { click: () => openLevel(lv) },
    }, unlocked ? String(lv.id) : icon('lock'));
    if (done) node.append(stars(rec.stars));
    if (current) node.append(h('span.pin', {}, h('img', { src: BRAND.mascotHead, alt: '' })));
    if (lv.final) {
      const tag = h('span.reward-tag', {}, icon('turbocard'), 'TurboCard');
      tag.querySelector('svg').setAttribute('style', 'width:16px;height:16px;color:#c9b3ff');
      tag.style[XS[i] > 50 ? 'right' : 'left'] = 'calc(100% + 10px)';
      node.append(tag);
    } else if (!done) {
      const tag = h('span.reward-tag', {}, coin(20), `+${lv.reward}`);
      tag.style[XS[i] > 50 ? 'right' : 'left'] = 'calc(100% + 10px)';
      node.append(tag);
    }
    map.append(node);
    map.append(h('div.node-label', { style: { left: `${XS[i]}%`, top: `${posY(i) + (lv.final ? 62 : 54)}px` } }, lv.name));
  });

  function paintMap() {
    const w = map.clientWidth || 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr; canvas.height = mapH * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    // biome bands blended bottom→top
    const g = ctx.createLinearGradient(0, mapH, 0, 0);
    LEVELS.forEach((lv, i) => g.addColorStop(Math.min(1, (BOTTOM_PAD + i * STEP) / mapH), BIOMES[lv.biome].ground[0]));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(4, 0, w - 8, mapH, 28); ctx.fill();
    const R = rng(42);
    // the road
    const pts = LEVELS.map((_, i) => [XS[i] / 100 * w, posY(i)]);
    const path = () => {
      ctx.beginPath(); ctx.moveTo(pts[0][0], mapH);
      ctx.lineTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        ctx.bezierCurveTo(x0, y0 - STEP * 0.55, x1, y1 + STEP * 0.55, x1, y1);
      }
    };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 34; path(); ctx.stroke();
    ctx.strokeStyle = '#f1e3bd'; ctx.lineWidth = 26; path(); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,130,80,0.45)'; ctx.lineWidth = 3; ctx.setLineDash([10, 14]); path(); ctx.stroke(); ctx.setLineDash([]);
    // decorations per biome band, kept away from the road
    const near = (x, y) => pts.some(([px, py]) => Math.hypot(px - x, py - y) < 80);
    for (let k = 0; k < 140; k++) {
      const y = 20 + R() * (mapH - 40), x = 14 + R() * (w - 28);
      if (near(x, y)) continue;
      const i = Math.max(0, Math.min(total - 1, Math.round((mapH - BOTTOM_PAD - y) / STEP)));
      const b = BIOMES[LEVELS[i].biome];
      // avoid the bezier road roughly: sample midpoints
      let blocked = false;
      for (let j = 1; j < pts.length && !blocked; j++) {
        const mx = (pts[j - 1][0] + pts[j][0]) / 2, my = (pts[j - 1][1] + pts[j][1]) / 2;
        if (Math.hypot(mx - x, my - y) < 60) blocked = true;
      }
      if (blocked) continue;
      drawDecor(ctx, b.decor[(R() * b.decor.length) | 0], x, y, 1.1 + R() * 0.4, R);
    }
  }

  function openLevel(lv) {
    if (!store.isUnlocked(lv.id)) { sfx('deny'); toast(el, `Complete level ${lv.id - 1} to unlock`); return; }
    sfx('select');
    const rec = store.levelRecord(lv.id);
    const prof = store.get().profile;
    const rivals = pickOpponents(prof.region, lv.id, lv.enemies.length);
    const replay = !!rec?.completed;
    const payout = replay ? Math.round(lv.reward * 0.25) : lv.reward;
    const content = h('div', {},
      h('div.level-head', {},
        h('div.level-num', String(lv.id)),
        h('div', {}, h('span.biome-tag', BIOMES[lv.biome].label), h('h2.panel-title', lv.name))),
      h('p', { style: { margin: '4px 0', fontWeight: 700, color: 'var(--ink-soft)', lineHeight: 1.45 } }, lv.brief),
      h('div.objective', {}, icon('target'), objectiveLabel(lv)),
      lv.teach?.length ? h('div.teach', {}, lv.teach.map((t) => h('div.teach-item', {}, h('div.ic', {}, icon(t.icon)), h('div', {}, h('b', t.title), h('span', t.text))))) : null,
      h('div.rivals', { style: { margin: '10px 0' } },
        rivals.length ? ['Rivals:', ...rivals.map((r) => h('span.rival', {}, flagEl(r.code), r.name))] : ['No rivals — just you and the neutral towers.']),
      lv.player.shields ? h('div.rivals', { style: { margin: '6px 0 12px' } }, icon('shield'), `${lv.player.shields} Propagation Shield${lv.player.shields > 1 ? 's' : ''}`) : null,
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'space-between', margin: '8px 0 16px', fontWeight: 800 } },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, coin(28), `+${payout} Opti Coins${replay ? ' (replay)' : ''}`),
        rec?.completed ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--ink-soft)' } }, stars(rec.stars), rec.bestTime ? formatTime(rec.bestTime) : '') : h('span.muted', `Par ${formatTime(lv.par)}`)),
      button(replay ? 'Play again' : 'Start battle', { cls: 'big green block', icon: 'play', on: () => go('battle', { levelId: lv.id }) }),
    );
    content.querySelectorAll('.rivals > svg').forEach((s) => s.setAttribute('style', 'width:20px;height:20px;color:#2a7fe0'));
    modal(el, content);
  }

  const done = Object.values(s.levels).filter((l) => l.completed).length;
  const starsTotal = Object.values(s.levels).reduce((a, l) => a + (l.stars || 0), 0);
  const prof = s.profile;
  const r = getRegion(prof?.region);

  const side = h('aside.campaign-side', {},
    h('div.side-card.card', {},
      h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center' } },
        prof ? flagEl(prof.region) : null,
        h('div', {}, h('b', { style: { fontFamily: 'var(--font-head)', fontSize: '20px', fontWeight: 600 } }, prof?.name || ''), h('div.muted', { style: { fontWeight: 700, fontSize: '13px' } }, r?.name || ''))),
      h('div', { style: { margin: '14px 0 6px', fontWeight: 800, display: 'flex', justifyContent: 'space-between' } }, h('span', 'Campaign'), h('span', `${done}/${total}`)),
      h('div.progress', {}, h('i', { style: { width: `${(done / total) * 100}%` } })),
      h('div', { style: { marginTop: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' } }, stars(1, 1), `${starsTotal}/${total * 3} stars`)),
    h('div.side-card.card', {},
      h('b', { style: { fontFamily: 'var(--font-head)', fontWeight: 600, fontSize: '18px' } }, 'TurboCard'),
      h('p.muted', { style: { fontWeight: 700, fontSize: '14px', margin: '6px 0 12px' } },
        s.turbocard.unlocked ? 'Unlocked! Open it any time.' : 'Win Level 20 to unlock a collectible TurboCard.'),
      s.turbocard.unlocked ? button('View TurboCard', { cls: 'small', icon: 'turbocard', on: () => go('reward', { fromProfile: s.turbocard.opened }) }) : h('img', { src: BRAND.sachet, alt: 'Sealed TurboCard sachet', style: { width: '110px', filter: 'grayscale(0.6) brightness(0.7)', borderRadius: '8px' } })),
    button('Upgrade shop', { cls: 'gold', icon: 'shop', on: () => go('shop') }),
  );

  // ---- Challenge Mode (post-campaign) ----
  function openChallenge() {
    if (!store.challengeUnlocked()) { sfx('deny'); toast(el, 'Win Level 20 to unlock Challenge Mode'); return; }
    sfx('select');
    const best = store.get().challenge.best || 0;
    const tier = best + 1;
    const lv = challengeLevel(tier);
    const content = h('div', {},
      h('div.level-head', {}, h('div.level-num', { style: { background: 'linear-gradient(160deg,#c9b3ff,#7a4ae0)', boxShadow: '0 4px 0 #5a2fbf' } }, String(tier)),
        h('div', {}, h('span.biome-tag', 'Challenge Mode'), h('h2.panel-title', `Challenge ${tier}`))),
      h('p', { style: { margin: '4px 0', fontWeight: 700, color: 'var(--ink-soft)', lineHeight: 1.45 } },
        `Endless post-campaign battles on generated maps. ${lv.enemies.length + 1} regions fight for every tier, and the rivals get sharper each time you win.`),
      h('div.objective', {}, icon('target'), 'Defeat every rival region'),
      h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '8px 0 16px', fontWeight: 800 } },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, coin(28), `+${lv.reward} Opti Coins`),
        h('span.muted', best ? `Best: tier ${best}` : 'No tiers cleared yet')),
      h('div', { style: { display: 'grid', gap: '10px' } },
        button(`Play Challenge ${tier}`, { cls: 'big green block', icon: 'play', on: () => go('battle', { challenge: tier }) }),
        best ? button(`Replay tier ${best}`, { cls: 'silver block', icon: 'refresh', on: () => go('battle', { challenge: best }) }) : null));
    modal(el, content);
  }
  const chUnlocked = store.challengeUnlocked();
  const challengeBtn = h('button.challenge-banner', { on: { click: openChallenge }, 'aria-label': 'Challenge Mode' },
    icon(chUnlocked ? 'trophy' : 'lock'),
    h('span', {}, h('b', 'Challenge Mode'), h('small', chUnlocked ? `Endless battles · best tier ${store.get().challenge.best || 0}` : 'Unlocks after Level 20')));
  if (!chUnlocked) challengeBtn.classList.add('locked');
  map.append(challengeBtn);
  side.insertBefore(h('div', {}, challengeBtn.cloneNode(true)), side.lastChild);
  side.querySelector('.challenge-banner')?.addEventListener('click', openChallenge);

  const el = h('section.campaign', {},
    sky({ night: true }),
    h('header.topbar', {}, iconButton('home', 'Main menu', () => go('menu')), h('h1', 'Campaign'),
      iconButton('shop', 'Upgrade shop', () => go('shop')), pill),
    h('div.campaign-wrap', {}, side, scroller),
  );

  let ro;
  return {
    el,
    mounted() {
      setMusic('menu');
      paintMap();
      ro = new ResizeObserver(() => paintMap());
      ro.observe(map);
      const target = focus || (store.challengeUnlocked() ? total + 1 : highest);
      scroller.scrollTop = target > total ? 0 : posY(target - 1) - scroller.clientHeight * 0.55;
      if (justCreated) {
        const p = store.get().profile;
        toast(el, `Welcome, ${p.name}! Tap level 1 to begin.`);
      }
      if (focus && focus <= total && store.isUnlocked(focus) && !store.levelRecord(focus)?.completed) {
        setTimeout(() => openLevel(LEVELS[focus - 1]), 450);
      }
    },
    destroy() { ro?.disconnect(); pill._cleanup?.(); },
  };
}

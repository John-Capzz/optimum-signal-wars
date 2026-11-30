// TurboCard reward: tear open the supplied sachet, reveal the supplied card.
// A digital collectible image only — no wallet, no mint, no transaction.
import { h, icon, button, iconButton, toast } from '../ui/dom.js';
import { BRAND } from '../core/assets.js';
import { store } from '../core/store.js';
import { sfx, setMusic } from '../audio/audio.js';
import { go } from '../ui/router.js';

const TEAR_Y = 0.21;          // tear line, fraction of sachet height (through the crimp)
const PACK_L = 0.27, PACK_R = 0.75; // horizontal extent of the pack inside the image
const COMPLETE_AT = 0.55;     // fraction of the pack width the swipe must cover

function zigzag(y, n = 18, amp = 1.6) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([(i / n) * 100, y * 100 + (i % 2 ? amp : -amp)]);
  return pts;
}

export function rewardScreen() {
  const s = store.get();
  const el = h('section.reward', {}, h('div.rays'));
  const stage = h('div.reward-stage');
  el.append(stage);

  if (!s.turbocard.unlocked) {
    stage.append(
      h('h2', 'TurboCard locked'),
      h('p.sub', 'Complete all 20 campaign levels to unlock your TurboCard.'),
      button('Back to campaign', { cls: 'block', icon: 'map', on: () => go('campaign') }));
    return { el };
  }

  let confettiStop = null;
  const top = h('div', { style: { position: 'absolute', top: 'calc(12px + var(--safe-t))', left: 'calc(12px + var(--safe-l))', zIndex: 5 } },
    iconButton('back', 'Back to campaign', () => go('campaign')));
  el.append(top);

  // ---------- sealed / tearing ----------
  function showSealed() {
    confettiStop?.();
    stage.replaceChildren();
    const line = zigzag(TEAR_Y);
    const topClip = `polygon(0% 0%, 100% 0%, ${line.slice().reverse().map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
    const botClip = `polygon(${line.map(([x, y]) => `${x}% ${y}%`).join(', ')}, 100% 100%, 0% 100%)`;
    const bg = `url("${BRAND.sachet}")`;
    const topPiece = h('div.sachet-piece', { style: { backgroundImage: bg, clipPath: topClip, zIndex: 3, transformOrigin: '80% 21%' } });
    const botPiece = h('div.sachet-piece', { style: { backgroundImage: bg, clipPath: botClip, zIndex: 2 } });
    const rising = h('img', { src: BRAND.turbocard, alt: '', style: {
      position: 'absolute', left: '33%', width: '34%', top: `${TEAR_Y * 100 + 4}%`, zIndex: 1, borderRadius: '4px',
      transition: 'transform 0.9s cubic-bezier(.2,.9,.25,1)', opacity: 0 } });
    const guide = h('div.tear-guide', { style: { top: `${TEAR_Y * 100}%`, left: `${PACK_L * 100 - 4}%`, right: `${(1 - PACK_R) * 100 - 4}%` } },
      h('div.hand', {}, icon('hand')));
    const area = h('div.sachet-area', { role: 'button', tabindex: '0', 'aria-label': 'TurboCard sachet. Swipe across the top to tear it open, or press Enter.' },
      h('div.sachet-glow'), rising, botPiece, topPiece, guide);
    const prog = h('i');
    const hint = h('p.sub', 'Swipe across the top of the sachet to tear it open.');
    stage.append(
      h('h2', 'You unlocked a TurboCard!'),
      h('p.sub', 'You conquered all twenty levels of the Optimum Signal Wars campaign. Your reward is sealed inside.'),
      area,
      h('div.tear-progress', {}, prog),
      hint,
      h('button', { style: { color: '#fff', opacity: 0.7, fontWeight: 700, textDecoration: 'underline', minHeight: '44px' }, on: { click: () => finish() } }, 'Trouble swiping? Tap here to open'));

    let tearing = null, done = false, lastTick = 0;
    const setProgress = (p) => {
      prog.style.width = `${Math.min(100, (p / COMPLETE_AT) * 100)}%`;
      topPiece.style.transform = `translateY(${-p * 10}px) rotate(${-p * 9}deg)`;
      guide.style.opacity = String(Math.max(0, 1 - p * 3));
    };
    area.addEventListener('pointerdown', (e) => {
      if (done) return;
      area.setPointerCapture?.(e.pointerId);
      const r = area.getBoundingClientRect();
      tearing = { id: e.pointerId, min: e.clientX, max: e.clientX, w: r.width * (PACK_R - PACK_L) };
    });
    area.addEventListener('pointermove', (e) => {
      if (!tearing || e.pointerId !== tearing.id || done) return;
      tearing.min = Math.min(tearing.min, e.clientX);
      tearing.max = Math.max(tearing.max, e.clientX);
      const p = (tearing.max - tearing.min) / tearing.w;
      setProgress(p);
      if (performance.now() - lastTick > 45 && p > 0.05) { sfx('tearTick', 0.04); lastTick = performance.now(); }
      if (p >= COMPLETE_AT) finish();
    });
    const release = () => {
      if (!tearing || done) return;
      tearing = null;
      // forgiving: snap back gently if not far enough
      topPiece.style.transition = 'transform .25s'; setProgress(0);
      setTimeout(() => (topPiece.style.transition = ''), 260);
      hint.textContent = 'Almost! Swipe further across the top edge.';
    };
    area.addEventListener('pointerup', release);
    area.addEventListener('pointercancel', release);
    area.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); finish(); } });

    function finish() {
      if (done) return;
      done = true;
      tearing = null;
      sfx('tear');
      prog.style.width = '100%';
      guide.remove();
      topPiece.style.transition = 'transform .7s cubic-bezier(.3,.6,.4,1), opacity .7s';
      topPiece.style.transform = 'translate(-70%, -90%) rotate(-40deg)';
      topPiece.style.opacity = '0';
      rising.style.opacity = '1';
      requestAnimationFrame(() => (rising.style.transform = 'translateY(-62%)'));
      setTimeout(() => { botPiece.style.transition = 'transform .5s, opacity .5s'; botPiece.style.transform = 'translateY(30%) scale(0.95)'; botPiece.style.opacity = '0'; }, 700);
      setTimeout(showRevealed, 1150);
    }
  }

  // ---------- revealed ----------
  function showRevealed() {
    store.markTurboOpened();
    stage.replaceChildren();
    sfx('reveal');
    el.append(h('div.flash'));
    setTimeout(() => el.querySelector('.flash')?.remove(), 800);
    const inner = h('div.card-inner', {},
      h('img.card', { src: BRAND.turbocard, alt: 'TurboCard — Slot 15116847. Latency 88ms, Speed Boost 6.4x, Bid Uplift 0.13%.' }),
      h('div.card-shine'));
    const holder = h('div.card-reveal.card-enter', {}, h('div.card-glow'), inner);
    // gentle 3D tilt on pointer move (artwork itself is untouched)
    holder.addEventListener('pointermove', (e) => {
      const r = holder.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      inner.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`;
    });
    holder.addEventListener('pointerleave', () => (inner.style.transform = ''));

    const save = () => {
      const a = h('a', { href: BRAND.turbocard, download: 'optimum-signal-wars-turbocard.jpg' });
      document.body.append(a); a.click(); a.remove();
      toast(el, 'TurboCard image saved');
    };
    const share = async () => {
      const text = `I completed the OPTIMUM: SIGNAL WARS campaign and unlocked a TurboCard! ⚡ Capture the Network. Accelerate the Signal.`;
      try {
        const blob = await (await fetch(BRAND.turbocard)).blob();
        const file = new File([blob], 'optimum-turbocard.jpg', { type: blob.type || 'image/jpeg' });
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'My Optimum TurboCard', text }); return; }
        if (navigator.share) { await navigator.share({ title: 'My Optimum TurboCard', text, url: location.origin + location.pathname }); return; }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
      try { await navigator.clipboard.writeText(`${text} ${location.origin}${location.pathname}`); toast(el, 'Share text copied — paste it anywhere!'); }
      catch { toast(el, 'Sharing is not available in this browser — use Save image'); }
    };

    stage.append(
      h('h2', 'Congratulations!'),
      h('p.sub', 'You completed the Optimum Signal Wars campaign.'),
      holder,
      h('div.reward-actions', {},
        button('Save image', { cls: 'silver', icon: 'download', on: save }),
        button('Share', { cls: '', icon: 'share', on: share }),
        button('View again', { cls: 'navy', icon: 'refresh', on: showSealed }),
        button('Campaign', { cls: 'green', icon: 'map', on: () => go('campaign') })),
      h('p.disclaimer', 'Your TurboCard is a digital collectible image saved in this game. It is not an on-chain NFT — nothing is minted and no wallet or transaction is involved.'));
    confettiStop = confetti(el);
  }

  return {
    el,
    mounted() {
      setMusic(null);
      if (s.turbocard.opened) showRevealed(); else showSealed();
    },
    destroy() { confettiStop?.(); },
  };
}

function confetti(parent) {
  const c = h('canvas.confetti');
  parent.append(c);
  const ctx = c.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = (c.width = parent.clientWidth * dpr), H = (c.height = parent.clientHeight * dpr);
  c.style.width = '100%'; c.style.height = '100%';
  const cols = ['#ffffff', '#c9b3ff', '#7fd1ff', '#ffd166', '#3a6ff0', '#e5484d', '#d9dde6'];
  const ps = Array.from({ length: 160 }, () => ({
    x: W / 2, y: H * 0.45, vx: (Math.random() - 0.5) * 22 * dpr, vy: (-Math.random() * 20 - 6) * dpr,
    r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, s: (4 + Math.random() * 6) * dpr, c: cols[(Math.random() * cols.length) | 0],
  }));
  let raf, alive = true, t = 0;
  const tick = () => {
    if (!alive) return;
    t++;
    ctx.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += 0.45 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
    }
    if (t < 240) raf = requestAnimationFrame(tick); else c.remove();
  };
  raf = requestAnimationFrame(tick);
  return () => { alive = false; cancelAnimationFrame(raf); c.remove(); };
}

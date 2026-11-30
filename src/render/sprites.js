// Procedural sprite caches. Towers and soldiers are drawn once per
// (type, level, colour, pixel-scale) into offscreen canvases, then blitted.
import { images } from '../core/assets.js';

const towerCache = new Map();
const soldierCache = new Map();
let cacheScale = 0;

/** Free every cached sprite canvas (called when a battle ends). */
export function disposeSprites() {
  for (const c of towerCache.values()) { c.width = 0; c.height = 0; }
  for (const c of soldierCache.values()) { c.width = 0; c.height = 0; }
  towerCache.clear(); soldierCache.clear(); cacheScale = 0;
}

export function resetSpriteCache(scale) {
  if (Math.abs(scale - cacheScale) < 1e-3) return;
  cacheScale = scale;
  towerCache.clear();
  soldierCache.clear();
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

const STONE = '#ece6da', STONE_D = '#b9ae9c', STONE_DD = '#8d826f';

function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }

/** Cylinder body with vertical shading. */
function cylinder(ctx, cx, top, bottom, rx, ry, col, colDark) {
  const g = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
  g.addColorStop(0, colDark); g.addColorStop(0.35, col); g.addColorStop(0.6, col); g.addColorStop(1, colDark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx - rx, top);
  ctx.lineTo(cx - rx, bottom);
  ctx.ellipse(cx, bottom, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(cx + rx, top);
  ctx.closePath();
  ctx.fill();
}

function stoneCourses(ctx, cx, top, bottom, rx) {
  ctx.strokeStyle = 'rgba(120,105,85,0.28)';
  ctx.lineWidth = 1.2;
  for (let y = top + 7; y < bottom; y += 8) {
    ctx.beginPath(); ctx.moveTo(cx - rx + 2, y); ctx.lineTo(cx + rx - 2, y); ctx.stroke();
  }
}

function crenellations(ctx, cx, y, rx, ry, col, n = 7) {
  ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI; // back half
    const x = cx + Math.cos(a) * rx * 0.92;
    const yy = y + Math.sin(a) * ry * 0.92;
    ctx.fillRect(x - 3.5, yy - 7, 7, 8);
  }
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1)) * Math.PI; // front half
    const x = cx + Math.cos(a) * rx * 0.92;
    const yy = y + Math.sin(a) * ry * 0.92;
    ctx.fillStyle = shade(col.startsWith('#') ? col : '#cccccc', -0.05);
    ctx.fillRect(x - 3.5, yy - 7, 7, 8);
  }
}

/**
 * Draw a tower in local units (0,0 = ground centre). `pal` is a palette entry.
 * Returns nothing; caller handles transform.
 */
function drawTowerShape(ctx, type, level, pal, neutral) {
  const main = pal.main, dark = pal.dark, light = pal.light;
  const grow = 1 + (level - 1) * 0.08;
  ctx.scale(grow, grow);

  // shadow + platform
  ctx.fillStyle = 'rgba(20,30,20,0.28)';
  ellipse(ctx, 6, 6, 46, 18); ctx.fill();
  ctx.fillStyle = STONE_DD; ellipse(ctx, 0, 4, 42, 16); ctx.fill();
  ctx.fillStyle = STONE_D; ellipse(ctx, 0, 0, 42, 16); ctx.fill();
  ctx.fillStyle = shade(neutral ? '#c9c2b4' : light, neutral ? 0 : 0.35); ellipse(ctx, 0, -1, 36, 13); ctx.fill();

  if (type === 'outpost') {
    cylinder(ctx, 0, -46, 0, 22, 9, STONE, STONE_D);
    stoneCourses(ctx, 0, -46, 0, 22);
    // coloured band
    cylinder(ctx, 0, -40, -32, 22.5, 9, main, dark);
    // door
    ctx.fillStyle = '#5a4634';
    ctx.beginPath(); ctx.moveTo(-6, 4); ctx.lineTo(-6, -8); ctx.arc(0, -8, 6, Math.PI, 0); ctx.lineTo(6, 4); ctx.fill();
    // roof cone
    ctx.fillStyle = STONE_D; ellipse(ctx, 0, -46, 25, 10); ctx.fill();
    const rg = ctx.createLinearGradient(-26, 0, 26, 0);
    rg.addColorStop(0, dark); rg.addColorStop(0.45, main); rg.addColorStop(1, dark);
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(-27, -46); ctx.quadraticCurveTo(0, -40, 27, -46); ctx.lineTo(0, -82); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.moveTo(-14, -46); ctx.lineTo(0, -82); ctx.lineTo(-6, -46); ctx.fill();
  } else if (type === 'relay') {
    cylinder(ctx, 0, -34, 0, 16, 7, STONE, STONE_D);
    stoneCourses(ctx, 0, -34, 0, 16);
    ctx.fillStyle = STONE_D; ellipse(ctx, 0, -34, 18, 7); ctx.fill();
    // lattice mast
    ctx.strokeStyle = '#4b5563'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-9, -34); ctx.lineTo(0, -86); ctx.lineTo(9, -34); ctx.stroke();
    ctx.lineWidth = 1.4;
    for (let y = -42; y > -80; y -= 9) {
      const w = 9 * (1 - (-34 - y) / 52);
      ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y - 9); ctx.stroke();
    }
    // dish ring in owner colour
    ctx.fillStyle = main; ellipse(ctx, 0, -62, 13, 5); ctx.fill();
    ctx.fillStyle = dark; ellipse(ctx, 0, -60, 13, 4); ctx.fill();
    ctx.fillStyle = main; ellipse(ctx, 0, -63, 11, 3.6); ctx.fill();
    ctx.fillStyle = light; ctx.beginPath(); ctx.arc(0, -88, 4.5, 0, Math.PI * 2); ctx.fill();
    // band
    cylinder(ctx, 0, -26, -18, 16.5, 7, main, dark);
  } else if (type === 'fortress') {
    // side turrets
    for (const sx of [-30, 30]) {
      cylinder(ctx, sx, -40, -2, 12, 5, STONE, STONE_D);
      ctx.fillStyle = STONE_D; ellipse(ctx, sx, -40, 13, 5.5); ctx.fill();
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(sx - 13, -40); ctx.lineTo(sx, -60); ctx.lineTo(sx + 13, -40); ctx.fill();
    }
    // keep
    const kg = ctx.createLinearGradient(-28, 0, 28, 0);
    kg.addColorStop(0, STONE_D); kg.addColorStop(0.4, STONE); kg.addColorStop(1, STONE_D);
    ctx.fillStyle = kg; ctx.fillRect(-26, -44, 52, 46);
    stoneCourses(ctx, 0, -44, 2, 26);
    ctx.fillStyle = STONE_D; ctx.fillRect(-28, -50, 56, 7);
    for (let i = -24; i <= 20; i += 11) { ctx.fillStyle = STONE; ctx.fillRect(i, -58, 7, 8); ctx.fillStyle = STONE_D; ctx.fillRect(i, -51, 7, 1.5); }
    // banners
    for (const bx of [-17, 11]) {
      ctx.fillStyle = main; ctx.fillRect(bx, -42, 7, 22);
      ctx.beginPath(); ctx.moveTo(bx, -20); ctx.lineTo(bx + 3.5, -15); ctx.lineTo(bx + 7, -20); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(bx, -42, 7, 3);
    }
    ctx.fillStyle = '#4a3a2b';
    ctx.beginPath(); ctx.moveTo(-6, 2); ctx.lineTo(-6, -10); ctx.arc(0, -10, 6, Math.PI, 0); ctx.lineTo(6, 2); ctx.fill();
  } else if (type === 'core') {
    // big hex keep
    const w = 34;
    const hg = ctx.createLinearGradient(-w, 0, w, 0);
    hg.addColorStop(0, STONE_D); hg.addColorStop(0.45, STONE); hg.addColorStop(1, STONE_D);
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.moveTo(-w, -50); ctx.lineTo(-w, 0); ctx.lineTo(-w / 2, 8); ctx.lineTo(w / 2, 8); ctx.lineTo(w, 0); ctx.lineTo(w, -50); ctx.closePath(); ctx.fill();
    stoneCourses(ctx, 0, -50, 6, w);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-w / 2, -50, 1.5, 58); ctx.fillRect(w / 2, -50, 1.5, 58);
    // dome
    ctx.fillStyle = STONE_D; ellipse(ctx, 0, -50, w + 2, 11); ctx.fill();
    const dg = ctx.createRadialGradient(-10, -78, 4, 0, -58, 40);
    dg.addColorStop(0, light); dg.addColorStop(0.5, main); dg.addColorStop(1, dark);
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.ellipse(0, -52, w - 2, 32, 0, Math.PI, 0); ctx.fill();
    // crest: the official logo on a navy medallion
    ctx.fillStyle = '#292c35'; ctx.beginPath(); ctx.arc(0, -24, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9dde6'; ctx.lineWidth = 2.5; ctx.stroke();
    if (images.logo) {
      ctx.save(); ctx.beginPath(); ctx.arc(0, -24, 12.5, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(images.logo, -12.5, -36.5, 25, 25); ctx.restore();
    }
  } else if (type === 'bastion') {
    // squat round bastion: heavy stone drum, dark firing band, team-coloured parapet
    cylinder(ctx, 0, -34, 0, 34, 13, STONE, STONE_D);
    stoneCourses(ctx, 0, -34, 0, 34);
    cylinder(ctx, 0, -26, -16, 34.5, 13, '#3b3f48', '#23262d');      // gun band
    for (const sx of [-22, -8, 8, 22]) { ctx.fillStyle = '#15171c'; ctx.fillRect(sx - 3, -24, 6, 6); } // loopholes
    ctx.fillStyle = STONE_D; ellipse(ctx, 0, -34, 36, 14); ctx.fill();
    ctx.fillStyle = neutral ? '#b9bec7' : main; ellipse(ctx, 0, -36, 33, 12.5); ctx.fill();
    ctx.fillStyle = neutral ? '#8f959e' : dark; ellipse(ctx, 0, -35, 26, 9.5); ctx.fill();
    crenellations(ctx, 0, -36, 34, 13, STONE, 9);
    // turret base (the barrel itself is drawn live by the renderer so it can aim)
    ctx.fillStyle = '#2b2f38'; ellipse(ctx, 0, -40, 13, 7); ctx.fill();
    ctx.fillStyle = '#4b5160'; ellipse(ctx, 0, -43, 11, 6); ctx.fill();
  } else if (type === 'gateway') {
    // plinth
    cylinder(ctx, 0, -10, 0, 34, 12, STONE, STONE_D);
    ctx.fillStyle = STONE; ellipse(ctx, 0, -10, 34, 12); ctx.fill();
    // portal glow (owner colour) in the two loops
    const pg = ctx.createRadialGradient(0, -48, 4, 0, -48, 40);
    pg.addColorStop(0, neutral ? 'rgba(220,225,232,0.9)' : light);
    pg.addColorStop(1, neutral ? 'rgba(150,160,170,0.2)' : main + '33');
    ctx.fillStyle = pg;
    ellipse(ctx, -15, -48, 15, 20); ctx.fill();
    ellipse(ctx, 15, -48, 15, 20); ctx.fill();
    // the official Optimum mark as the arch
    if (images.logoAlpha) {
      const iw = 78, ih = iw * (images.logoAlpha.height / images.logoAlpha.width);
      ctx.drawImage(images.logoAlpha, -iw / 2, -48 - ih / 2, iw, ih);
    } else {
      ctx.strokeStyle = '#cfd4dc'; ctx.lineWidth = 7;
      ellipse(ctx, -16, -48, 18, 22); ctx.stroke(); ellipse(ctx, 16, -48, 18, 22); ctx.stroke();
    }
    ctx.fillStyle = main; ellipse(ctx, 0, -9, 26, 8); ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
  }
}

/** Height above ground where the flag pole tip sits (local units, before grow). */
export const FLAG_ANCHOR = { outpost: -82, relay: -90, fortress: -60, core: -84, gateway: -82, bastion: -52 };

export function getTowerSprite(type, level, pal, neutral, scale) {
  const key = `${type}|${level}|${pal.main}|${neutral}`;
  let c = towerCache.get(key);
  if (c) return c;
  const W = 130, H = 130, ax = 65, ay = 100; // local box, anchor at ground centre
  const px = scale * Math.min(window.devicePixelRatio || 1, 2);
  c = makeCanvas(W * px, H * px);
  const ctx = c.getContext('2d');
  ctx.scale(px, px);
  ctx.translate(ax, ay);
  drawTowerShape(ctx, type, level, pal, neutral);
  c.meta = { W, H, ax, ay };
  towerCache.set(key, c);
  return c;
}

/**
 * Mascot soldier: the official mascot head (cut from the supplied art) on a
 * tiny black tactical body, owner colour on the backpack + armband.
 */
export function getSoldierSprite(pal, frame, scale) {
  const key = `${pal.main}|${frame}`;
  let c = soldierCache.get(key);
  if (c) return c;
  const W = 30, H = 34, ax = 15, ay = 30;
  const px = scale * Math.min(window.devicePixelRatio || 1, 2) * 1.0;
  c = makeCanvas(W * px, H * px);
  const ctx = c.getContext('2d');
  ctx.scale(px, px);
  ctx.translate(ax, ay);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ellipse(ctx, 0, 1.5, 7, 2.6); ctx.fill();
  // legs
  ctx.fillStyle = '#22252b';
  const l = frame ? 2 : -2;
  ctx.fillRect(-4 + l * 0.5, -5, 3, 5.5);
  ctx.fillRect(1 - l * 0.5, -5, 3, 5.5);
  // backpack (owner colour)
  ctx.fillStyle = pal.dark; ctx.beginPath(); ctx.roundRect(-7.5, -14, 4, 8, 1.5); ctx.fill();
  // torso (tactical black)
  ctx.fillStyle = '#2c3038';
  ctx.beginPath(); ctx.roundRect(-5.5, -14, 11, 10, 3); ctx.fill();
  ctx.fillStyle = '#3d424c'; ctx.fillRect(-3.5, -12, 7, 4); // plate carrier
  // armband (owner colour)
  ctx.fillStyle = pal.main; ctx.fillRect(3.5, -13, 3, 3.5);
  ctx.fillStyle = pal.main; ctx.fillRect(-3.5, -9, 7, 1.6);
  // head = official mascot head
  if (images.mascotHead) {
    ctx.drawImage(images.mascotHead, -11, -32, 22, 22);
  } else {
    ctx.fillStyle = '#eef0fb'; ctx.beginPath(); ctx.arc(0, -20, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b9bdf0'; ctx.fillRect(-7, -23, 14, 5);
  }
  c.meta = { W, H, ax, ay };
  soldierCache.set(key, c);
  return c;
}

export { shade };

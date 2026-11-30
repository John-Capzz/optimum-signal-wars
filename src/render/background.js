// Illustrated, procedurally decorated battlefield backgrounds — one per biome.
// Rendered once per level/resize into an offscreen canvas.
import { rng, dist } from '../core/math.js';

export const BIOMES = {
  meadow:   { ground: ['#8fcf6b', '#7fc35d'], patch: ['#9edb78', '#74b552'], road: '#d9c89a', roadEdge: '#bfae7e', decor: ['tree', 'tree', 'bush', 'flower', 'flower', 'rock'], water: '#5fb7e8', label: 'Meadow' },
  hills:    { ground: ['#9cc96a', '#86b858'], patch: ['#acd57a', '#76a64c'], road: '#d6c493', roadEdge: '#b6a274', decor: ['tree', 'bush', 'rock', 'rock', 'flower'], water: '#5aaee0', label: 'Hills' },
  autumn:   { ground: ['#c9b26a', '#b89e57'], patch: ['#d7c07a', '#a98c49'], road: '#e2cf9e', roadEdge: '#bca46e', decor: ['autumnTree', 'autumnTree', 'bush', 'rock', 'leaf'], water: '#6aa9cf', label: 'Autumn' },
  coast:    { ground: ['#a8d47c', '#94c66a'], patch: ['#b8de8d', '#86b85c'], road: '#eedfb0', roadEdge: '#d4c18c', decor: ['palm', 'bush', 'rock', 'flower'], water: '#4fb3df', sea: true, label: 'Coast' },
  desert:   { ground: ['#ecd09a', '#e0c084'], patch: ['#f3dcab', '#d4b071'], road: '#f6e6c0', roadEdge: '#d2b47c', decor: ['cactus', 'cactus', 'rock', 'dune', 'rock'], water: '#58b5d8', label: 'Desert' },
  twilight: { ground: ['#6f7fb8', '#6170a8'], patch: ['#7d8dc4', '#56659b'], road: '#a7b0d8', roadEdge: '#8790c0', decor: ['crystal', 'pine', 'bush', 'crystal', 'firefly'], water: '#3d5fa8', label: 'Twilight' },
  snow:     { ground: ['#eef3f8', '#e1e9f1'], patch: ['#f8fbfd', '#d3dde8'], road: '#cfd9e4', roadEdge: '#b7c4d2', decor: ['snowPine', 'snowPine', 'rock', 'snowPine', 'mound'], water: '#9fd3ee', label: 'Snowfield' },
  canyon:   { ground: ['#d99a6c', '#cc8a5c'], patch: ['#e4aa7c', '#b9774a'], road: '#ecc39c', roadEdge: '#c8976c', decor: ['mesa', 'rock', 'cactus', 'rock', 'bush'], water: '#5aa8c8', label: 'Canyon' },
  volcanic: { ground: ['#5a4b55', '#4b3e48'], patch: ['#66555f', '#3f333c'], road: '#7d6b70', roadEdge: '#6a5a5f', decor: ['ember', 'deadTree', 'rock', 'rock', 'ember'], water: '#3b5d78', label: 'Volcanic' },
};

function blob(ctx, x, y, r, seed, wobble = 0.22) {
  const R = rng(seed);
  const n = 14;
  ctx.beginPath();
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 - wobble / 2 + R() * wobble);
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (i === 0) ctx.moveTo(mx, my); else ctx.quadraticCurveTo(p[0], p[1], mx, my);
  }
  ctx.closePath();
}

export function drawDecor(ctx, kind, x, y, s, R) {
  const sh = () => { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(x + 4 * s, y + 2 * s, 12 * s, 4.5 * s, 0, 0, 7); ctx.fill(); };
  switch (kind) {
    case 'tree': case 'autumnTree': {
      sh();
      ctx.fillStyle = '#7a5434'; ctx.fillRect(x - 2.2 * s, y - 12 * s, 4.4 * s, 12 * s);
      const cols = kind === 'tree' ? ['#3f9a4a', '#56b45c', '#6fca6c'] : (R() < 0.5 ? ['#c4572a', '#de7438', '#f0a24c'] : ['#c9902b', '#e2ad3d', '#f2cb5e']);
      ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.arc(x, y - 18 * s, 12 * s, 0, 7); ctx.fill();
      ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.arc(x - 2 * s, y - 20 * s, 10 * s, 0, 7); ctx.fill();
      ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.arc(x - 4 * s, y - 23 * s, 5 * s, 0, 7); ctx.fill();
      break;
    }
    case 'pine': case 'snowPine': {
      sh();
      ctx.fillStyle = '#6b4a2e'; ctx.fillRect(x - 2 * s, y - 8 * s, 4 * s, 8 * s);
      const c1 = kind === 'pine' ? '#2f5c66' : '#2f6b4f', c2 = kind === 'pine' ? '#3d7480' : '#3f8462';
      for (let i = 0; i < 3; i++) {
        const yy = y - 8 * s - i * 8 * s, w = (13 - i * 3.5) * s;
        ctx.fillStyle = i % 2 ? c2 : c1;
        ctx.beginPath(); ctx.moveTo(x - w, yy); ctx.lineTo(x, yy - 14 * s); ctx.lineTo(x + w, yy); ctx.fill();
        if (kind === 'snowPine') { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - w * 0.5, yy - 7 * s); ctx.lineTo(x, yy - 14 * s); ctx.lineTo(x + w * 0.45, yy - 7 * s); ctx.fill(); }
      }
      break;
    }
    case 'palm': {
      sh();
      ctx.strokeStyle = '#8b6a43'; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4 * s, y - 14 * s, x + 2 * s, y - 26 * s); ctx.stroke();
      ctx.fillStyle = '#3fa34d';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.75;
        ctx.beginPath(); ctx.ellipse(x + 2 * s + Math.cos(a) * 9 * s, y - 26 * s + Math.sin(a) * 6 * s + 3 * s, 10 * s, 3.4 * s, a, 0, 7); ctx.fill();
      }
      break;
    }
    case 'bush': {
      sh();
      ctx.fillStyle = '#4c9e4a'; ctx.beginPath(); ctx.arc(x - 5 * s, y - 5 * s, 6 * s, 0, 7); ctx.arc(x + 4 * s, y - 6 * s, 7 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#66b85c'; ctx.beginPath(); ctx.arc(x + 2 * s, y - 8 * s, 4 * s, 0, 7); ctx.fill();
      break;
    }
    case 'flower': {
      const c = ['#ffffff', '#ffd84d', '#ff8fb1', '#b59cff'][(R() * 4) | 0];
      for (let i = 0; i < 4; i++) {
        const fx = x + (R() - 0.5) * 14 * s, fy = y + (R() - 0.5) * 8 * s;
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(fx, fy, 2.1 * s, 0, 7); ctx.fill();
        ctx.fillStyle = '#f5b800'; ctx.beginPath(); ctx.arc(fx, fy, 0.9 * s, 0, 7); ctx.fill();
      }
      break;
    }
    case 'leaf': {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = ['#d0622b', '#e8a23b', '#b3471f'][i % 3];
        ctx.beginPath(); ctx.ellipse(x + (R() - 0.5) * 18 * s, y + (R() - 0.5) * 10 * s, 2.6 * s, 1.4 * s, R() * 3, 0, 7); ctx.fill();
      }
      break;
    }
    case 'rock': {
      sh();
      ctx.fillStyle = '#8f949c'; ctx.beginPath(); ctx.ellipse(x, y - 4 * s, 9 * s, 6.5 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#b4b9c0'; ctx.beginPath(); ctx.ellipse(x - 2 * s, y - 6 * s, 5 * s, 3.5 * s, 0, 0, 7); ctx.fill();
      break;
    }
    case 'cactus': {
      sh();
      ctx.fillStyle = '#4f9a5a'; ctx.beginPath(); ctx.roundRect(x - 3.5 * s, y - 22 * s, 7 * s, 22 * s, 3.5 * s); ctx.fill();
      ctx.beginPath(); ctx.roundRect(x - 10 * s, y - 15 * s, 5 * s, 9 * s, 2.5 * s); ctx.fill();
      ctx.beginPath(); ctx.roundRect(x + 5 * s, y - 18 * s, 5 * s, 9 * s, 2.5 * s); ctx.fill();
      ctx.fillStyle = '#64b06d'; ctx.fillRect(x - 1 * s, y - 20 * s, 1.6 * s, 18 * s);
      break;
    }
    case 'dune': {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.ellipse(x, y, 26 * s, 6 * s, 0, Math.PI, 0); ctx.fill();
      break;
    }
    case 'mesa': {
      sh();
      ctx.fillStyle = '#b8653e'; ctx.beginPath(); ctx.moveTo(x - 16 * s, y); ctx.lineTo(x - 10 * s, y - 16 * s); ctx.lineTo(x + 11 * s, y - 16 * s); ctx.lineTo(x + 16 * s, y); ctx.fill();
      ctx.fillStyle = '#d88456'; ctx.fillRect(x - 10 * s, y - 16 * s, 21 * s, 3 * s);
      break;
    }
    case 'crystal': {
      ctx.fillStyle = 'rgba(160,190,255,0.25)'; ctx.beginPath(); ctx.arc(x, y - 6 * s, 10 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#9fb6ff'; ctx.beginPath(); ctx.moveTo(x, y - 18 * s); ctx.lineTo(x + 5 * s, y - 6 * s); ctx.lineTo(x, y); ctx.lineTo(x - 5 * s, y - 6 * s); ctx.fill();
      ctx.fillStyle = '#dbe5ff'; ctx.beginPath(); ctx.moveTo(x, y - 18 * s); ctx.lineTo(x + 2 * s, y - 6 * s); ctx.lineTo(x - 5 * s, y - 6 * s); ctx.fill();
      break;
    }
    case 'firefly': {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = 'rgba(255,240,170,0.7)';
        ctx.beginPath(); ctx.arc(x + (R() - 0.5) * 20 * s, y + (R() - 0.5) * 20 * s, 1.6 * s, 0, 7); ctx.fill();
      }
      break;
    }
    case 'mound': {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(x, y, 16 * s, 6 * s, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(150,175,200,0.35)'; ctx.beginPath(); ctx.ellipse(x + 3 * s, y, 12 * s, 2.5 * s, 0, 0, Math.PI); ctx.fill();
      break;
    }
    case 'deadTree': {
      sh();
      ctx.strokeStyle = '#2d2328'; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 20 * s); ctx.moveTo(x, y - 12 * s); ctx.lineTo(x - 7 * s, y - 19 * s); ctx.moveTo(x, y - 15 * s); ctx.lineTo(x + 6 * s, y - 23 * s); ctx.stroke();
      break;
    }
    case 'ember': {
      ctx.fillStyle = 'rgba(255,120,40,0.18)'; ctx.beginPath(); ctx.arc(x, y, 12 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 1.6 * s;
      ctx.beginPath(); ctx.moveTo(x - 10 * s, y); ctx.lineTo(x - 2 * s, y - 2 * s); ctx.lineTo(x + 3 * s, y + 3 * s); ctx.lineTo(x + 10 * s, y + 1 * s); ctx.stroke();
      break;
    }
    default: break;
  }
}

function drawObstacle(ctx, o, biome, idx) {
  const { x, y, r } = o;
  if (o.kind === 'lake') {
    ctx.fillStyle = 'rgba(0,0,0,0.08)'; blob(ctx, x + 6, y + 8, r * 1.12, idx + 11); ctx.fill();
    ctx.fillStyle = '#e6d7a6'; blob(ctx, x, y, r * 1.12, idx + 11); ctx.fill();
    ctx.fillStyle = biome.water; blob(ctx, x, y, r, idx + 11); ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; blob(ctx, x, y, r * 0.95, idx + 11); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const yy = y - r * 0.3 + i * r * 0.28, xx = x - r * 0.35 + (i % 2) * r * 0.25;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.quadraticCurveTo(xx + 10, yy - 5, xx + 20, yy); ctx.stroke();
    }
  } else if (o.kind === 'lava') {
    ctx.fillStyle = '#2a2026'; blob(ctx, x, y, r * 1.15, idx + 5); ctx.fill();
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffd166'); g.addColorStop(0.45, '#ff7b2e'); g.addColorStop(1, '#c2361a');
    ctx.fillStyle = g; blob(ctx, x, y, r * 0.92, idx + 5); ctx.fill();
  } else {
    // rocks / forest: cluster
    const R = rng(idx * 97 + 3);
    ctx.fillStyle = o.kind === 'forest' ? 'rgba(40,80,40,0.25)' : 'rgba(60,60,60,0.18)';
    blob(ctx, x + 4, y + 6, r * 1.05, idx + 3); ctx.fill();
    const items = [];
    for (let i = 0; i < 16; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r * 0.8;
      items.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
    }
    items.sort((p, q) => p[1] - q[1]);
    for (const [ix, iy] of items) {
      if (o.kind === 'forest') drawDecor(ctx, biome.decor.includes('snowPine') ? 'snowPine' : biome.decor.includes('autumnTree') ? 'autumnTree' : 'tree', ix, iy + 12, 1.25, R);
      else {
        ctx.fillStyle = '#7b7f87'; ctx.beginPath(); ctx.ellipse(ix, iy, 14, 11, R(), 0, 7); ctx.fill();
        ctx.fillStyle = '#a2a7af'; ctx.beginPath(); ctx.ellipse(ix - 3, iy - 4, 8, 6, R(), 0, 7); ctx.fill();
        ctx.fillStyle = '#c4c8ce'; ctx.beginPath(); ctx.ellipse(ix - 5, iy - 6, 3, 2, 0, 0, 7); ctx.fill();
      }
    }
  }
}

/** Render the whole static battlefield (ground, roads, obstacles, decor). */
export function renderBackground(game, biomeId, pxScale) {
  const biome = BIOMES[biomeId] || BIOMES.meadow;
  const W = game.width, H = game.height;
  const c = document.createElement('canvas');
  c.width = Math.ceil(W * pxScale); c.height = Math.ceil(H * pxScale);
  const ctx = c.getContext('2d');
  ctx.scale(pxScale, pxScale);
  const R = rng(game.level.id * 1013 + (game.landscape ? 7 : 0));

  // ground
  const g = ctx.createLinearGradient(0, 0, game.landscape ? W : 0, game.landscape ? 0 : H);
  g.addColorStop(0, biome.ground[1]); g.addColorStop(0.5, biome.ground[0]); g.addColorStop(1, biome.ground[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = biome.patch[i % 2];
    ctx.globalAlpha = 0.35 + R() * 0.3;
    blob(ctx, R() * W, R() * H, 40 + R() * 110, i * 13 + 1, 0.4); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // grass tufts / texture
  ctx.strokeStyle = biome.patch[1]; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.5;
  for (let i = 0; i < 260; i++) {
    const x = R() * W, y = R() * H;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 2, y - 6); ctx.moveTo(x + 3, y); ctx.lineTo(x + 4, y - 7); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (biome.sea) {
    // shoreline along the outer edges (left/right in portrait)
    for (const side of [0, 1]) {
      ctx.fillStyle = '#f0e2b6';
      ctx.beginPath();
      if (!game.landscape) { const x0 = side ? W : 0, d = side ? -1 : 1; ctx.moveTo(x0, 0); for (let y = 0; y <= H; y += 40) ctx.lineTo(x0 + d * (34 + Math.sin(y / 90) * 10), y); ctx.lineTo(x0, H); }
      else { const y0 = side ? H : 0, d = side ? -1 : 1; ctx.moveTo(0, y0); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, y0 + d * (34 + Math.sin(x / 90) * 10)); ctx.lineTo(W, y0); }
      ctx.fill();
      ctx.fillStyle = biome.water;
      ctx.beginPath();
      if (!game.landscape) { const x0 = side ? W : 0, d = side ? -1 : 1; ctx.moveTo(x0, 0); for (let y = 0; y <= H; y += 40) ctx.lineTo(x0 + d * (20 + Math.sin(y / 90) * 9), y); ctx.lineTo(x0, H); }
      else { const y0 = side ? H : 0, d = side ? -1 : 1; ctx.moveTo(0, y0); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, y0 + d * (20 + Math.sin(x / 90) * 9)); ctx.lineTo(W, y0); }
      ctx.fill();
    }
  }

  // roads between neighbouring towers
  ctx.lineCap = 'round';
  for (const [a, b] of game.links) {
    ctx.strokeStyle = biome.roadEdge; ctx.lineWidth = 30;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (const [a, b] of game.links) {
    ctx.strokeStyle = biome.road; ctx.lineWidth = 24;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // pebbles on roads
  for (const [a, b] of game.links) {
    const L = dist(a.x, a.y, b.x, b.y);
    for (let d = 20; d < L; d += 26) {
      const t = d / L, px = a.x + (b.x - a.x) * t + (R() - 0.5) * 14, py = a.y + (b.y - a.y) * t + (R() - 0.5) * 14;
      ctx.fillStyle = 'rgba(120,100,70,0.22)'; ctx.beginPath(); ctx.arc(px, py, 1.8 + R() * 1.5, 0, 7); ctx.fill();
    }
  }

  // obstacles
  game.obstacles.forEach((o, i) => drawObstacle(ctx, o, biome, i));

  // decoration (avoid towers, roads, obstacles)
  const nearRoad = (x, y) => game.links.some(([a, b]) => {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    let t = ((x - a.x) * dx + (y - a.y) * dy) / l2; t = Math.max(0, Math.min(1, t));
    return dist(x, y, a.x + dx * t, a.y + dy * t) < 30;
  });
  const decor = [];
  for (let i = 0; i < 170; i++) {
    const x = 20 + R() * (W - 40), y = 30 + R() * (H - 40);
    if (game.towers.some((t) => dist(x, y, t.x, t.y) < t.radius + 48)) continue;
    if (game.obstacles.some((o) => dist(x, y, o.x, o.y) < o.r + 22)) continue;
    if (game.energy.some((e) => dist(x, y, e.x, e.y) < 50)) continue;
    if (nearRoad(x, y)) continue;
    decor.push({ x, y, k: biome.decor[(R() * biome.decor.length) | 0], s: 0.9 + R() * 0.5 });
  }
  decor.sort((a, b) => a.y - b.y).forEach((d) => drawDecor(ctx, d.k, d.x, d.y, d.s, R));

  // soft vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,20,40,0.28)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  return c;
}

// Battlefield renderer (Canvas 2D). Reads game state, never mutates it.
import { getTowerSprite, getSoldierSprite, resetSpriteCache, disposeSprites, FLAG_ANCHOR } from './sprites.js';
import { renderBackground } from './background.js';
import { flagReady, images } from '../core/assets.js';
import { NEUTRAL } from '../data/palette.js';
import { NEUTRAL_ID, PLAYER_ID, GATEWAY_FIELD_RADIUS, WARP_TIME, TANK_RADIUS, POWERUP_INFO, BASTION } from '../game/constants.js';
import { clamp } from '../core/math.js';

const TAU = Math.PI * 2;

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('../game/engine.js').Game} game
   * @param {Record<number,{pal,flag,name}>} owners  display info per owner id
   */
  constructor(canvas, game, owners, biome) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = game;
    this.owners = owners;
    this.biome = biome;
    this.fx = [];
    this.particles = [];
    this.shake = 0;
    this.clashBudget = 0;
    this.time = 0;
    this.scale = 1; this.ox = 0; this.oy = 0;
    this.dpr = 1;
    this.bg = null;
  }

  pal(owner) { return owner === NEUTRAL_ID ? NEUTRAL : this.owners[owner]?.pal || NEUTRAL; }

  resize(cssW, cssH, inset = { top: 0, bottom: 0, left: 0, right: 0 }) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.cssW = cssW; this.cssH = cssH;
    const g = this.game;
    const availW = cssW - inset.left - inset.right, availH = cssH - inset.top - inset.bottom;
    // world has a margin so edge towers/badges are not clipped
    const pad = 10;
    this.scale = Math.min((availW - pad * 2) / g.width, (availH - pad * 2) / g.height);
    this.ox = inset.left + (availW - g.width * this.scale) / 2;
    this.oy = inset.top + (availH - g.height * this.scale) / 2;
    resetSpriteCache(this.scale);
    if (this.bg) { this.bg.width = 0; this.bg.height = 0; }
    this.bg = renderBackground(g, this.biome, this.scale * this.dpr);
  }

  /**
   * Release GPU/canvas memory right away. Browsers cap total canvas memory;
   * without this, many battles in one session could exhaust it and new
   * sprites would silently draw as nothing (seen in testing at DPR 2).
   */
  dispose() {
    if (this.bg) { this.bg.width = 0; this.bg.height = 0; this.bg = null; }
    this.canvas.width = 0; this.canvas.height = 0;
    disposeSprites();
    this.fx = []; this.particles = [];
  }

  screenToWorld(x, y) { return { x: (x - this.ox) / this.scale, y: (y - this.oy) / this.scale }; }
  worldToScreen(x, y) { return { x: x * this.scale + this.ox, y: y * this.scale + this.oy }; }

  /** Towers/soldiers are drawn larger on small screens so they stay readable and tappable. */
  get vis() { return clamp(0.5 / this.scale, 1, 1.4); }

  /** World-unit size that renders as `px` CSS pixels (for legible UI on small screens). */
  px(px) { return px / this.scale; }

  // ---------- effects from engine events ----------
  handleEvent(e) {
    const g = this.game;
    const t = e.tower != null ? g.towers[e.tower] : null;
    switch (e.type) {
      case 'capture': {
        const pal = this.pal(e.to);
        this.fx.push({ k: 'ring', x: t.x, y: t.y - 10, r0: 20, r1: 110, t: 0, dur: 0.7, col: pal.light, w: 6 });
        this.burstParticles(t.x, t.y - 30, 26, [pal.main, pal.light, '#ffffff'], 260, 'confetti');
        if (e.to === PLAYER_ID) this.floatText(t.x, t.y - 100, 'CAPTURED!', '#ffffff', pal.dark, 1.2);
        if (e.from === PLAYER_ID) { this.floatText(t.x, t.y - 100, 'LOST', '#ffffff', '#b42318', 1.1); this.shake = 0.35; }
        break;
      }
      case 'hit':
        this.burstParticles(t.x + (Math.random() - 0.5) * 30, t.y - 10, 3, ['#e8e2d2', '#c9bfa8'], 70, 'dust');
        t.hitT = 0.15;
        break;
      case 'reinforce':
        t.hitT = 0.1;
        break;
      case 'clash':
        if (this.clashBudget > 0) {
          this.clashBudget--;
          this.burstParticles(e.x, e.y, 4, ['#ffffff', '#f2e6c9', '#ffd166'], 90, 'spark');
        }
        break;
      case 'burst': {
        const pal = this.pal(e.owner);
        this.fx.push({ k: 'ring', x: e.x, y: e.y, r0: 10, r1: 220, t: 0, dur: 0.9, col: '#5cc8ff', w: 8 });
        this.fx.push({ k: 'ring', x: e.x, y: e.y, r0: 10, r1: 140, t: -0.15, dur: 0.8, col: '#ffffff', w: 4 });
        this.burstParticles(e.x, e.y, 30, ['#5cc8ff', '#a8e4ff', '#ffffff'], 300, 'spark');
        this.floatText(e.x, e.y - 50, e.owner === PLAYER_ID ? 'MUMP2P BURST!' : 'RIVAL BURST!', '#ffffff', e.owner === PLAYER_ID ? '#1769c9' : pal.dark, 1.5);
        break;
      }
      case 'shield_on':
        this.fx.push({ k: 'ring', x: t.x, y: t.y - 30, r0: 20, r1: 80, t: 0, dur: 0.5, col: '#8fd3ff', w: 5 });
        break;
      case 'shield_pop':
        this.burstParticles(t.x, t.y - 30, 18, ['#bfe6ff', '#ffffff'], 220, 'spark');
        break;
      case 'upgrade': {
        const pal = this.pal(e.owner);
        this.burstParticles(t.x, t.y - 40, 20, ['#ffd166', '#ffffff', pal.light], 200, 'spark');
        this.floatText(t.x, t.y - 110, `LEVEL ${e.level}`, '#3b2a00', '#ffd166', 1.2);
        break;
      }
      case 'death': {
        const pal = this.pal(e.owner);
        this.burstParticles(e.x, e.y - 8, 6, [pal.main, pal.light, '#ffffff'], 110, 'spark');
        this.fx.push({ k: 'poof', x: e.x, y: e.y - 6, t: 0, dur: 0.35, col: pal.light });
        break;
      }
      case 'strike':
        if (this.clashBudget > 0) { this.clashBudget--; this.burstParticles(e.x, e.y - 10, 2, ['#ffffff', '#ffd166'], 70, 'spark'); }
        break;
      case 'engage':
        this.fx.push({ k: 'swords', x: e.x, y: e.y - 34, t: 0, dur: 0.7 });
        break;
      case 'tower_shot': {
        const pal = this.pal(e.owner);
        this.fx.push({ k: 'tracer', ax: e.x, ay: e.y - 42 * this.vis, bx: e.tx, by: e.ty - 10, t: 0, dur: 0.14, col: e.owner === NEUTRAL_ID ? '#e5e7eb' : pal.light });
        this.fx.push({ k: 'boom', x: e.tx, y: e.ty - 8, t: 0.06, dur: 0.3, small: true });
        const t2 = g.towers[e.tower]; if (t2) t2.recoil = 0.15;
        break;
      }
      case 'overflow': {
        if (this.clashBudget > 0 && Math.random() < 0.5) this.floatText(t.x, t.y - 70 * this.vis, 'FULL', '#fff', '#6b7280', 0.6);
        break;
      }
      case 'link_broken': {
        if (e.reason !== 'cut') break;
        const a = g.towers[e.from]; const b = e.kind === 'tower' ? g.towers[e.to] : g.tankers.find((k) => k.id === e.to);
        if (a && b) this.fx.push({ k: 'fadeTrack', ax: a.x, ay: a.y, bx: b.x, by: b.y, col: this.pal(e.owner).main, t: 0, dur: 0.45 });
        break;
      }
      case 'shot': {
        const pal = this.pal(e.owner);
        const a = this.tankTurret(e.tank);
        this.fx.push({ k: 'tracer', ax: e.x, ay: e.y - 16, bx: e.tx, by: e.ty - 10, t: 0, dur: 0.16, col: pal.light });
        this.fx.push({ k: 'boom', x: e.tx, y: e.ty - 8, t: 0.08, dur: 0.4 });
        this.fx.push({ k: 'boom', x: e.x + Math.cos(a) * 30, y: e.y - 16 + Math.sin(a) * 30, t: 0, dur: 0.15, small: true });
        break;
      }
      case 'tank_capture': {
        const pal = this.pal(e.owner);
        this.fx.push({ k: 'ring', x: e.x, y: e.y, r0: 10, r1: 90, t: 0, dur: 0.6, col: pal.light, w: 6 });
        if (e.owner === PLAYER_ID) this.floatText(e.x, e.y - 60, 'TANKER CAPTURED!', '#fff', pal.dark, 1.3);
        break;
      }
      case 'tank_destroyed': {
        this.burstParticles(e.x, e.y - 10, 26, ['#ffb347', '#ff6b35', '#5b5f66', '#2b2f38'], 240, 'spark');
        this.fx.push({ k: 'ring', x: e.x, y: e.y, r0: 10, r1: 120, t: 0, dur: 0.6, col: '#ff9f43', w: 8 });
        this.shake = Math.max(this.shake, 0.25);
        break;
      }
      case 'powerup': {
        if (e.kind === 'burst') break; // burst has its own banner
        const info = POWERUP_INFO[e.kind];
        const pal = this.pal(e.owner);
        this.fx.push({ k: 'ring', x: e.x, y: e.y, r0: 10, r1: 160, t: 0, dur: 0.8, col: info.color, w: 7 });
        this.burstParticles(e.x, e.y, 18, [info.color, '#ffffff'], 240, 'spark');
        this.floatText(e.x, e.y - 50, e.owner === PLAYER_ID ? `${info.name.toUpperCase()}!` : `RIVAL ${info.name.toUpperCase()}`, '#fff', e.owner === PLAYER_ID ? '#14532d' : pal.dark, 1.4);
        break;
      }
      case 'reinforce_power': {
        const pal = this.pal(e.owner);
        this.burstParticles(t.x, t.y - 40, 16, ['#facc15', '#ffffff', pal.light], 200, 'confetti');
        this.floatText(t.x, t.y - 110, `TRAINING +${e.amount}`, '#3b2a00', '#facc15', 1.3);
        break;
      }
      case 'warp': {
        const a = g.towers[e.from], b = g.towers[e.to];
        const pal = this.pal(e.owner);
        this.fx.push({ k: 'portal', x: a.x, y: a.y - 48, t: 0, dur: 0.6, col: pal.light });
        this.fx.push({ k: 'portal', x: b.x, y: b.y - 48, t: -WARP_TIME + 0.1, dur: 0.7, col: pal.light });
        this.fx.push({ k: 'streak', ax: a.x, ay: a.y - 48, bx: b.x, by: b.y - 48, t: 0, dur: WARP_TIME, col: pal.light });
        break;
      }
      default: break;
    }
  }

  tankTurret(id) { return this.game.tankers.find((k) => k.id === id)?.turret || 0; }

  floatText(x, y, text, col, bg, dur = 1) {
    this.fx.push({ k: 'text', x, y, text, col, bg, t: 0, dur });
  }

  burstParticles(x, y, n, cols, speed, kind) {
    if (this.particles.length > 600) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = speed * (0.35 + Math.random() * 0.65);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'confetti' ? 120 : 0),
        life: kind === 'dust' ? 0.45 : 0.8 + Math.random() * 0.4, t: 0,
        col: cols[i % cols.length], kind, rot: Math.random() * TAU, size: kind === 'confetti' ? 7 : 4 + Math.random() * 3,
      });
    }
  }

  // ---------- frame ----------
  draw(dt, ui) {
    const { ctx, game: g } = this;
    this.time += dt;
    this.clashBudget = Math.min(8, this.clashBudget + dt * 30);
    const dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    let sx = 0, sy = 0;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      sx = (Math.random() - 0.5) * 10 * this.shake; sy = (Math.random() - 0.5) * 10 * this.shake;
    }
    const s = this.scale * dpr;
    ctx.setTransform(s, 0, 0, s, (this.ox + sx) * dpr, (this.oy + sy) * dpr);

    // board frame shadow + background
    ctx.save();
    ctx.shadowColor = 'rgba(10,20,40,0.35)'; ctx.shadowBlur = 30 / this.scale; ctx.shadowOffsetY = 8 / this.scale;
    ctx.fillStyle = '#000';
    roundRectPath(ctx, 0, 0, g.width, g.height, 26); ctx.fill();
    ctx.restore();
    ctx.save();
    roundRectPath(ctx, 0, 0, g.width, g.height, 26); ctx.clip();
    if (this.bg) ctx.drawImage(this.bg, 0, 0, g.width, g.height);

    this.drawGatewayFields();
    this.drawBastionRanges();
    this.drawLinkTracks();
    this.drawCut(ui);
    this.drawPickups();
    this.drawDrag(ui);
    this.drawSoldiers();
    this.drawTankers(ui);
    this.drawTowers(ui);
    this.drawParticles(dt);
    this.drawFx(dt);
    ctx.restore();
  }

  drawGatewayFields() {
    const { ctx, game: g } = this;
    const byOwner = {};
    for (const t of g.towers) {
      if (t.type !== 'gateway' || t.owner === NEUTRAL_ID) continue;
      const pal = this.pal(t.owner);
      (byOwner[t.owner] ||= []).push(t);
      ctx.fillStyle = hexA(pal.main, 0.08);
      ctx.beginPath(); ctx.arc(t.x, t.y, GATEWAY_FIELD_RADIUS, 0, TAU); ctx.fill();
      ctx.save();
      ctx.strokeStyle = hexA(pal.light, 0.55); ctx.lineWidth = 3;
      ctx.setLineDash([14, 16]); ctx.lineDashOffset = -this.time * 30;
      ctx.beginPath(); ctx.arc(t.x, t.y, GATEWAY_FIELD_RADIUS, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // Gateway Link: dotted arc between gateways of the same owner
    for (const [owner, list] of Object.entries(byOwner)) {
      if (list.length < 2) continue;
      const pal = this.pal(+owner);
      ctx.save();
      ctx.strokeStyle = hexA(pal.light, 0.7); ctx.lineWidth = 4; ctx.setLineDash([2, 14]); ctx.lineCap = 'round';
      ctx.lineDashOffset = -this.time * 40;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 120;
        ctx.beginPath(); ctx.moveTo(a.x, a.y - 48); ctx.quadraticCurveTo(mx, my, b.x, b.y - 48); ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawPickups() {
    const { ctx, game: g } = this;
    for (const e of g.pickups) {
      if (!e.active) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3; ctx.setLineDash([4, 6]);
        ctx.beginPath(); ctx.arc(e.x, e.y, 20, 0, TAU); ctx.stroke();
        ctx.restore();
        continue;
      }
      const info = POWERUP_INFO[e.type] || POWERUP_INFO.burst;
      const col = info.color;
      const pulse = 0.5 + 0.5 * Math.sin(e.spin * 3);
      const glow = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, 48);
      glow.addColorStop(0, hexA(col, 0.55)); glow.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(e.x, e.y, 46 + pulse * 6, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 16, 18, 6, 0, 0, TAU); ctx.stroke();
      const y = e.y - 6 + Math.sin(e.spin * 2.2) * 4;
      if (e.type === 'burst') {
        const w = 13 * Math.abs(Math.cos(e.spin * 1.6)) + 3;
        const sg = ctx.createLinearGradient(e.x - w, y - 22, e.x + w, y + 18);
        sg.addColorStop(0, '#d9f3ff'); sg.addColorStop(0.5, '#3fa9ff'); sg.addColorStop(1, '#1a5fd0');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.moveTo(e.x, y - 24); ctx.lineTo(e.x + w, y - 4); ctx.lineTo(e.x, y + 16); ctx.lineTo(e.x - w, y - 4); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6; ctx.stroke();
      } else {
        const og = ctx.createRadialGradient(e.x - 6, y - 8, 2, e.x, y, 20);
        og.addColorStop(0, '#ffffff'); og.addColorStop(0.35, col); og.addColorStop(1, shadeHex(col, -0.35));
        ctx.fillStyle = og; ctx.beginPath(); ctx.arc(e.x, y, 19, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        if (e.type === 'rapid') { // double chevron
          for (const o of [-6, 4]) { ctx.beginPath(); ctx.moveTo(e.x + o - 4, y - 8); ctx.lineTo(e.x + o + 4, y); ctx.lineTo(e.x + o - 4, y + 8); ctx.stroke(); }
        } else if (e.type === 'shield') {
          ctx.beginPath(); ctx.moveTo(e.x, y - 11); ctx.lineTo(e.x + 9, y - 7); ctx.lineTo(e.x + 8, y + 2); ctx.quadraticCurveTo(e.x + 5, y + 9, e.x, y + 11); ctx.quadraticCurveTo(e.x - 5, y + 9, e.x - 8, y + 2); ctx.lineTo(e.x - 9, y - 7); ctx.closePath(); ctx.fill();
        } else if (e.type === 'tankBoost') { // bolt
          ctx.beginPath(); ctx.moveTo(e.x + 3, y - 12); ctx.lineTo(e.x - 6, y + 2); ctx.lineTo(e.x, y + 2); ctx.lineTo(e.x - 3, y + 12); ctx.lineTo(e.x + 6, y - 2); ctx.lineTo(e.x, y - 2); ctx.closePath(); ctx.fill();
        } else if (e.type === 'reinforce') { // plus
          ctx.fillRect(e.x - 2.5, y - 10, 5, 20); ctx.fillRect(e.x - 10, y - 2.5, 20, 5);
        }
      }
      for (let i = 0; i < 3; i++) {
        const a = e.spin * 2 + (i * TAU) / 3;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * 27, y + Math.sin(a) * 9, 2.2, 0, TAU); ctx.fill();
      }
    }
  }

  /** Firing radius of every manned bastion: grey for neutral (shoots everyone), team colour otherwise. */
  drawBastionRanges() {
    const { ctx, game: g } = this;
    for (const t of g.towers) {
      if (t.type !== 'bastion') continue;
      const manned = t.owner === NEUTRAL_ID || t.troops >= 1;
      const col = t.owner === NEUTRAL_ID ? '#ef4444' : this.pal(t.owner).main;
      ctx.save();
      ctx.fillStyle = hexA(col, manned ? 0.07 : 0.03);
      ctx.beginPath(); ctx.arc(t.x, t.y, BASTION.range, 0, TAU); ctx.fill();
      ctx.strokeStyle = hexA(col, manned ? 0.55 : 0.2); ctx.lineWidth = 3;
      ctx.setLineDash([10, 10]); ctx.lineDashOffset = -this.time * 12;
      ctx.beginPath(); ctx.arc(t.x, t.y, BASTION.range, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Active links as coloured roads with moving chevrons in the direction of travel.
   * Opposing links (A→B and B→A) each draw from their source to the midpoint, so the
   * two team colours meet in the middle of the shared road.
   */
  drawLinkTracks() {
    const { ctx, game: g } = this;
    for (const d of g.activeLinks) {
      if (Number.isFinite(d.remaining)) continue; // short finite runs (AI pickup grabs) have no track
      const seg = g.linkSegment(d);
      if (!seg) continue;
      const pal = this.pal(d.owner);
      const { ax, ay, bx, by } = seg;
      const L = Math.hypot(bx - ax, by - ay) || 1;
      const ux = (bx - ax) / L, uy = (by - ay) / L;
      // start just outside the source tower
      const s0 = Math.min(L * 0.4, 34);
      const sx = ax + ux * s0, sy = ay + uy * s0;
      ctx.save();
      ctx.lineCap = seg.opposed ? 'butt' : 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 17;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = hexA(pal.main, 0.9); ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(bx, by); ctx.stroke();
      // moving chevrons = direction + "active"
      const step = 46, off = (this.time * 60) % step;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (let dd = off; dd < L - s0 - 6; dd += step) {
        const cx = sx + ux * dd, cy = sy + uy * dd;
        ctx.beginPath();
        ctx.moveTo(cx - ux * 5 - uy * 5, cy - uy * 5 + ux * 5);
        ctx.lineTo(cx + ux * 3, cy + uy * 3);
        ctx.lineTo(cx - ux * 5 + uy * 5, cy - uy * 5 - ux * 5);
        ctx.stroke();
      }
      if (seg.opposed) { // clash marker where the colours meet
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bx, by, 6, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  /** The player's swipe-to-cut trail. */
  drawCut(ui) {
    const pts = ui?.cut?.points;
    if (!pts || pts.length < 2) return;
    const { ctx } = this;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(239,68,68,0.9)'; ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  drawDrag(ui) {
    const drag = ui?.drag;
    if (!drag || (!drag.sources.length && drag.tank == null)) return;
    const { ctx, game: g } = this;
    const pal = this.pal(PLAYER_ID);
    let tgt = null;
    if (drag.targetTank != null) {
      const k = g.tankers.find((x) => x.id === drag.targetTank);
      if (k) tgt = { x: k.x, y: k.y, radius: TANK_RADIUS, owner: k.owner, isTank: true };
    } else if (drag.target != null) tgt = g.towers[drag.target];
    const origins = drag.tank != null
      ? g.tankers.filter((k) => k.id === drag.tank).map((k) => ({ x: k.x, y: k.y }))
      : drag.sources.map((sid) => g.towers[sid]);
    for (const s of origins) {
      const ex = tgt ? tgt.x : drag.x, ey = tgt ? tgt.y : drag.y;
      const valid = !tgt || g.canLinkPoints(s.x, s.y, tgt.x, tgt.y);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 16;
      ctx.beginPath(); ctx.moveTo(s.x, s.y - 10); ctx.lineTo(ex, ey - 10); ctx.stroke();
      ctx.strokeStyle = valid ? pal.main : '#e5484d'; ctx.lineWidth = 9;
      ctx.setLineDash([18, 14]); ctx.lineDashOffset = -this.time * 60;
      ctx.beginPath(); ctx.moveTo(s.x, s.y - 10); ctx.lineTo(ex, ey - 10); ctx.stroke();
      ctx.restore();
      // arrow head
      if (tgt) {
        const a = Math.atan2(ey - s.y, ex - s.x);
        const hx = ex - Math.cos(a) * (tgt.radius + 6), hy = ey - 10 - Math.sin(a) * (tgt.radius + 6);
        ctx.fillStyle = valid ? pal.dark : '#b42318';
        ctx.beginPath(); ctx.moveTo(hx + Math.cos(a) * 18, hy + Math.sin(a) * 18);
        ctx.lineTo(hx + Math.cos(a + 2.5) * 16, hy + Math.sin(a + 2.5) * 16);
        ctx.lineTo(hx + Math.cos(a - 2.5) * 16, hy + Math.sin(a - 2.5) * 16); ctx.fill();
      }
    }
    if (tgt) {
      const valid = origins.every((o) => g.canLinkPoints(o.x, o.y, tgt.x, tgt.y));
      ctx.save();
      ctx.strokeStyle = valid ? (tgt.owner === PLAYER_ID ? '#3ddc84' : '#ffffff') : '#e5484d';
      ctx.lineWidth = 5; ctx.setLineDash([10, 8]); ctx.lineDashOffset = this.time * 40;
      ctx.beginPath(); ctx.ellipse(tgt.x, tgt.y, (tgt.radius + 16) * this.vis, (tgt.radius + 16) * 0.45 * this.vis, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      // send preview
      if (drag.preview > 0 || drag.tank != null) {
        const fs = Math.max(22, this.px(14));
        const label = valid ? (drag.tank != null ? 'Drive' : 'Link') : 'No route';
        ctx.font = `800 ${fs}px Fredoka, Nunito, sans-serif`;
        const w = ctx.measureText(label).width + fs * 1.6;
        const bx = tgt.x - w / 2, by = Math.max(4, tgt.y - tgt.radius * 2.4 * this.vis - fs);
        ctx.fillStyle = valid ? pal.dark : '#b42318';
        roundRectPath(ctx, bx, by, w, fs * 1.5, fs * 0.75); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(valid ? `🔗 ${label}` : label, tgt.x, by + fs * 0.78);
      }
    }
  }

  drawSoldiers() {
    const { ctx, game: g } = this;
    // visual boost so mascots stay recognisable on phones
    const k = clamp(15 / (22 * this.scale), 1, 1.9);
    const list = g.soldiers;
    for (const s of list) {
      const o = g.owners[s.owner];
      if (o.burst > 0 && !s.foe) {
        const L = Math.hypot(s.dx, s.dy) || 1;
        const tx = -s.dx / L, ty = -s.dy / L;
        const grad = ctx.createLinearGradient(s.x, s.y - 8, s.x + tx * 34, s.y - 8 + ty * 34);
        grad.addColorStop(0, 'rgba(92,200,255,0.85)'); grad.addColorStop(1, 'rgba(92,200,255,0)');
        ctx.strokeStyle = grad; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(s.x, s.y - 8); ctx.lineTo(s.x + tx * 34, s.y - 8 + ty * 34); ctx.stroke();
      }
    }
    // y-sort so overlapping soldiers read correctly
    const order = list.length < 400 ? [...list].sort((a, b) => a.y - b.y) : list;
    for (const s of order) {
      const pal = this.pal(s.owner);
      const fighting = !!s.foe;
      const frame = fighting ? 0 : ((s.anim * 7) | 0) % 2;
      const spr = getSoldierSprite(pal, frame, this.scale * k);
      const m = spr.meta;
      let x = s.x, y = s.y;
      if (fighting) {
        // lunge toward the enemy on each strike + a small idle bob
        const f = s.foe, d = Math.hypot(f.x - s.x, f.y - s.y) || 1;
        const lunge = s.swing > 0 ? Math.sin((s.swing / 0.18) * Math.PI) * 6 : 0;
        x += ((f.x - s.x) / d) * lunge; y += ((f.y - s.y) / d) * lunge + Math.sin(s.anim * 18) * 0.8;
      }
      if (s.dir < 0) {
        ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1);
        ctx.drawImage(spr, -m.ax * k, -m.ay * k, m.W * k, m.H * k);
        ctx.restore();
      } else {
        ctx.drawImage(spr, x - m.ax * k, y - m.ay * k, m.W * k, m.H * k);
      }
      if (fighting && s.swing > 0.08) { // weapon flash
        ctx.fillStyle = 'rgba(255,240,200,0.9)';
        ctx.beginPath(); ctx.arc(x + s.dir * 9 * k, y - 14 * k, 3.2 * k, 0, TAU); ctx.fill();
      }
      if (s.hp < s.maxHp) { // health bar only when hurt
        const w = 18 * k, hpk = Math.max(0, s.hp / s.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x - w / 2, y - 36 * k, w, 3.5 * k);
        ctx.fillStyle = hpk > 0.5 ? '#4ade80' : hpk > 0.25 ? '#facc15' : '#ef4444';
        ctx.fillRect(x - w / 2, y - 36 * k, w * hpk, 3.5 * k);
      }
    }
  }

  drawTankers(ui) {
    const { ctx, game: g } = this;
    const v = this.vis;
    for (const t of g.tankers) {
      if (!t.alive) continue;
      const neutral = t.owner === NEUTRAL_ID;
      const pal = this.pal(t.owner);
      const selected = ui?.drag?.tank === t.id;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(v, v);
      if (selected) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(this.time * 8);
        ctx.beginPath(); ctx.ellipse(0, 4, 40, 20, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(4, 8, 34, 16, 0, 0, TAU); ctx.fill();
      // hull, rotated to the driving direction
      ctx.save();
      ctx.rotate(t.angle);
      ctx.fillStyle = '#2b2f38';
      ctx.beginPath(); ctx.roundRect(-28, -22, 56, 11, 5); ctx.fill();
      ctx.beginPath(); ctx.roundRect(-28, 11, 56, 11, 5); ctx.fill();
      ctx.fillStyle = '#4b5160';
      const tread = (this.time * (t.state === 'move' ? 30 : 0)) % 8;
      for (let i = -24; i < 26; i += 8) { ctx.fillRect(i + tread - 4, -21, 2, 9); ctx.fillRect(i + tread - 4, 12, 2, 9); }
      const hg = ctx.createLinearGradient(0, -14, 0, 14);
      hg.addColorStop(0, neutral ? '#c7ccd4' : pal.light); hg.addColorStop(0.5, neutral ? '#9aa3ad' : pal.main); hg.addColorStop(1, neutral ? '#6b7480' : pal.dark);
      ctx.fillStyle = hg; ctx.beginPath(); ctx.roundRect(-24, -14, 48, 28, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
      // turret + barrel aim at the current target
      ctx.save();
      ctx.rotate(neutral ? t.angle : t.turret);
      ctx.fillStyle = '#3a3f4b'; ctx.fillRect(4, -3.5, 30, 7);
      ctx.fillStyle = '#23262d'; ctx.fillRect(30, -4.5, 6, 9);
      ctx.restore();
      ctx.fillStyle = neutral ? '#8a929c' : pal.dark;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
      if (images.logo) { // official Optimum logo on the hatch
        ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.clip();
        ctx.drawImage(images.logo, -8, -8, 16, 16); ctx.restore();
      }
      if (t.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(1, t.flash * 2)})`; ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill(); }
      ctx.restore();
      // crew badge (neutral) or health bar + flag (owned)
      const fs = Math.max(20, this.px(12));
      if (neutral) {
        const label = `crew ${Math.max(0, Math.ceil(t.crew + 1))}`;
        ctx.font = `800 ${fs}px Fredoka, Nunito, sans-serif`;
        const w = ctx.measureText(label).width + fs;
        const by = t.y - 44 * v - fs;
        ctx.fillStyle = '#6b7480'; roundRectPath(ctx, t.x - w / 2, by, w, fs * 1.3, fs * 0.65); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, t.x, by + fs * 0.66);
      } else {
        const w = 56 * v, h = Math.max(6, this.px(5)), hpk = Math.max(0, t.hp / t.maxHp);
        const by = t.y - 40 * v;
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRectPath(ctx, t.x - w / 2 - 2, by - 2, w + 4, h + 4, 4); ctx.fill();
        ctx.fillStyle = hpk > 0.5 ? '#4ade80' : hpk > 0.25 ? '#facc15' : '#ef4444';
        roundRectPath(ctx, t.x - w / 2, by, Math.max(0.1, w * hpk), h, 3); ctx.fill();
        ctx.strokeStyle = t.owner === PLAYER_ID ? '#ffffff' : pal.main; ctx.lineWidth = 2;
        roundRectPath(ctx, t.x - w / 2 - 2, by - 2, w + 4, h + 4, 4); ctx.stroke();
        const img = this.owners[t.owner]?.flag;
        if (flagReady(img)) ctx.drawImage(img, t.x - w / 2 - 28, by - 6, 22, 16);
        if (g.owners[t.owner]?.tankBoost > 0) {
          ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(t.x + w / 2 + 12, by + h / 2, 9, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        }
      }
    }
  }

  drawTowers(ui) {
    const { ctx, game: g } = this;
    const order = [...g.towers].sort((a, b) => a.y - b.y);
    const sel = new Set(ui?.drag?.sources || []);
    const fs = Math.max(26, this.px(15));
    for (const t of order) {
      const pal = this.pal(t.owner);
      const neutral = t.owner === NEUTRAL_ID;
      // selection ring
      if (sel.has(t.id) || ui?.selected === t.id) {
        ctx.save();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(this.time * 8);
        ctx.beginPath(); ctx.ellipse(t.x, t.y, (t.radius + 12) * this.vis, (t.radius + 12) * 0.42 * this.vis, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      if (ui?.shieldArmed && t.owner === PLAYER_ID && !t.shield) {
        ctx.save();
        ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 5; ctx.setLineDash([8, 8]); ctx.lineDashOffset = -this.time * 30;
        ctx.beginPath(); ctx.arc(t.x, t.y - 30 * this.vis, (t.radius + 26) * this.vis, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      const vis = this.vis;
      if (t.attackedT > 0) { // under attack
        ctx.save();
        ctx.strokeStyle = `rgba(239,68,68,${Math.min(1, t.attackedT) * (0.55 + 0.45 * Math.sin(this.time * 14))})`;
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.ellipse(t.x, t.y, (t.radius + 8) * vis, (t.radius + 8) * 0.42 * vis, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      const spr = getTowerSprite(t.type, t.level, pal, neutral, this.scale * vis);
      const m = spr.meta;
      let bounce = 1;
      if (t.hitT > 0) { t.hitT -= 1 / 60; bounce = 1 - t.hitT * 0.4; }
      if (t.flash > 0) bounce = 1 + Math.sin(t.flash * Math.PI) * 0.12;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale((1 + (1 - bounce) * 0.5) * vis, bounce * vis); // squash & stretch
      ctx.drawImage(spr, -m.ax, -m.ay, m.W, m.H);
      ctx.restore();

      if (t.type === 'bastion') { // live cannon that tracks its target
        const rec = t.recoil > 0 ? (t.recoil -= 1 / 60, t.recoil * 30) : 0;
        const a = t.aim ?? -Math.PI / 2;
        ctx.save();
        ctx.translate(t.x, t.y - 43 * vis);
        ctx.rotate(a);
        ctx.fillStyle = '#23262d'; ctx.fillRect(4 * vis - rec, -4 * vis, 24 * vis, 8 * vis);
        ctx.fillStyle = '#4b5160'; ctx.fillRect(4 * vis - rec, -4 * vis, 24 * vis, 3 * vis);
        ctx.restore();
      }
      // flag on a pole
      const grow = 1 + (t.level - 1) * 0.08;
      const topY = t.y + FLAG_ANCHOR[t.type] * grow * vis;
      this.drawFlag(t, topY, pal, neutral);

      // shield bubble
      if (t.shield) {
        const frac = t.shield.absorb / t.shield.max;
        const r = (t.radius + 30) * vis;
        const cy = t.y - 34 * vis;
        const bg = ctx.createRadialGradient(t.x - r * 0.3, cy - r * 0.4, r * 0.1, t.x, cy, r);
        bg.addColorStop(0, `rgba(220,245,255,${0.15 + 0.25 * frac})`);
        bg.addColorStop(0.8, `rgba(110,190,255,${0.12 + 0.2 * frac})`);
        bg.addColorStop(1, `rgba(140,210,255,${0.5 * frac + 0.2})`);
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(t.x, cy, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.3 * Math.sin(this.time * 6)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(t.x, cy, r, -2.4, -0.8); ctx.stroke();
        // timer ring
        ctx.strokeStyle = 'rgba(30,120,220,0.8)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(t.x, cy, r + 4, -Math.PI / 2, -Math.PI / 2 + TAU * (t.shield.t / t.shield.dur)); ctx.stroke();
      }

      // troop badge
      const n = Math.floor(t.troops);
      const label = String(n);
      ctx.font = `700 ${fs}px Fredoka, Nunito, sans-serif`;
      const tw = ctx.measureText(label).width;
      const bw = Math.max(fs * 1.7, tw + fs * 0.9), bh = fs * 1.25;
      const bx = t.x - bw / 2, by = t.y + 10 * vis;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      roundRectPath(ctx, bx, by + 3, bw, bh, bh / 2); ctx.fill();
      ctx.fillStyle = neutral ? '#6b7480' : pal.dark;
      roundRectPath(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
      ctx.strokeStyle = t.owner === PLAYER_ID ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = t.owner === PLAYER_ID ? 3.5 : 2;
      ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, t.x, by + bh / 2 + fs * 0.05);
      // Reinforcement still training inside the tower
      if (t.surge > 0.5) {
        const sl = `+${Math.ceil(t.surge)}`;
        ctx.font = `800 ${fs * 0.62}px Fredoka, Nunito, sans-serif`;
        const sw = ctx.measureText(sl).width + fs * 0.5;
        const sx = bx + bw + fs * 0.1, sy = by + bh * 0.2;
        ctx.fillStyle = '#16a34a'; roundRectPath(ctx, sx, sy, sw, bh * 0.62, bh * 0.31); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(sl, sx + sw / 2, sy + bh * 0.32);
        ctx.font = `700 ${fs}px Fredoka, Nunito, sans-serif`;
      }
      // soldiers still queued to leave this tower
      const pending = g.pendingFrom(t.id); // finite queues only; continuous links show as tracks
      if (pending > 0) {
        const pl = `→${pending}`;
        ctx.font = `800 ${fs * 0.62}px Fredoka, Nunito, sans-serif`;
        const pw = ctx.measureText(pl).width + fs * 0.5;
        const px = bx - pw - fs * 0.1, py = by + bh * 0.2;
        ctx.fillStyle = 'rgba(14,18,32,0.82)'; roundRectPath(ctx, px, py, pw, bh * 0.62, bh * 0.31); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(pl, px + pw / 2, py + bh * 0.32);
        ctx.font = `700 ${fs}px Fredoka, Nunito, sans-serif`;
      }
      // level pips
      if (t.level > 1) {
        for (let i = 0; i < t.level; i++) {
          const px = t.x + (i - (t.level - 1) / 2) * fs * 0.5;
          ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#7a5600'; ctx.lineWidth = 1.5;
          star(ctx, px, by - fs * 0.12, fs * 0.24); ctx.fill(); ctx.stroke();
        }
      }
      // upgrade-ready hint for the player
      if (t.owner === PLAYER_ID && g.upgradeCost(t) != null && t.troops >= g.upgradeCost(t) + 8) {
        const ux = bx + bw + fs * 0.1, uy = by - fs * 0.1, ur = fs * 0.42;
        ctx.fillStyle = '#22a35f'; ctx.beginPath(); ctx.arc(ux, uy, ur, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(ux, uy - ur * 0.55); ctx.lineTo(ux + ur * 0.5, uy + ur * 0.1); ctx.lineTo(ux - ur * 0.5, uy + ur * 0.1); ctx.fill();
        ctx.fillRect(ux - ur * 0.18, uy, ur * 0.36, ur * 0.5);
      }
      // core / protect marker
      if (t.core || t.protect) {
        ctx.font = `800 ${fs * 0.62}px Fredoka, Nunito, sans-serif`;
        const lbl = t.protect ? 'PROTECT' : 'CORE';
        const w = ctx.measureText(lbl).width + fs * 0.6;
        const yy = by + bh + fs * 0.18;
        ctx.fillStyle = t.protect ? '#1769c9' : '#b42318';
        roundRectPath(ctx, t.x - w / 2, yy, w, fs * 0.9, fs * 0.45); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(lbl, t.x, yy + fs * 0.47);
      }
    }
  }

  drawFlag(t, topY, pal, neutral) {
    const { ctx } = this;
    const poleH = 26;
    ctx.strokeStyle = '#5b5f66'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(t.x, topY + 6); ctx.lineTo(t.x, topY - poleH); ctx.stroke();
    ctx.fillStyle = '#d9d9d9'; ctx.beginPath(); ctx.arc(t.x, topY - poleH, 3, 0, TAU); ctx.fill();
    const fw = 30, fh = 22, fx = t.x + 1.5, fy = topY - poleH + 1;
    if (neutral) {
      ctx.fillStyle = '#e8ebef';
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 24, fy + 7); ctx.lineTo(fx, fy + 14); ctx.fill();
      ctx.strokeStyle = '#9aa3ad'; ctx.lineWidth = 1.5; ctx.stroke();
      return;
    }
    const info = this.owners[t.owner];
    const img = info?.flag;
    const slices = 6;
    for (let i = 0; i < slices; i++) {
      const u = i / slices;
      const wave = Math.sin(this.time * 5 + u * 4 + t.id) * 2.2 * u;
      if (flagReady(img)) {
        ctx.drawImage(img, u * img.naturalWidth, 0, img.naturalWidth / slices, img.naturalHeight,
          fx + u * fw, fy + wave, fw / slices + 0.6, fh);
      } else {
        ctx.fillStyle = pal.main; ctx.fillRect(fx + u * fw, fy + wave, fw / slices + 0.6, fh);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(fx, fy, fw, fh);
  }

  drawParticles(dt) {
    const { ctx } = this;
    for (const p of this.particles) {
      p.t += dt;
      p.vy += (p.kind === 'confetti' ? 420 : 60) * dt;
      p.vx *= 0.98; p.vy *= 0.98;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 8;
      const a = 1 - p.t / p.life;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.col;
      if (p.kind === 'confetti') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' ? 1.6 : 1) * a, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter((p) => p.t < p.life);
  }

  drawFx(dt) {
    const { ctx } = this;
    for (const f of this.fx) {
      f.t += dt;
      if (f.t < 0) continue;
      const k = f.t / f.dur;
      if (k >= 1) continue;
      if (f.k === 'ring') {
        ctx.strokeStyle = f.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = f.w * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * easeOut(k), 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (f.k === 'text') {
        const fs = Math.max(26, this.px(15));
        const y = f.y - easeOut(Math.min(1, k * 2)) * 40;
        ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
        ctx.font = `800 ${fs}px Fredoka, Nunito, sans-serif`;
        const w = ctx.measureText(f.text).width + fs;
        const sc = k < 0.15 ? 0.6 + (k / 0.15) * 0.4 : 1;
        ctx.save(); ctx.translate(f.x, y); ctx.scale(sc, sc);
        ctx.fillStyle = f.bg; roundRectPath(ctx, -w / 2, -fs * 0.75, w, fs * 1.5, fs * 0.75); ctx.fill();
        ctx.fillStyle = f.col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(f.text, 0, 1);
        ctx.restore();
        ctx.globalAlpha = 1;
      } else if (f.k === 'fadeTrack') {
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.col; ctx.lineWidth = 11 * (1 - k * 0.5); ctx.lineCap = 'round';
        ctx.setLineDash([12, 10]);
        ctx.beginPath(); ctx.moveTo(f.ax, f.ay); ctx.lineTo(f.bx, f.by); ctx.stroke(); ctx.restore();
      } else if (f.k === 'tracer') {
        ctx.strokeStyle = f.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = 4; ctx.lineCap = 'round';
        const q = Math.min(1, k * 2);
        ctx.beginPath(); ctx.moveTo(f.ax, f.ay); ctx.lineTo(f.ax + (f.bx - f.ax) * q, f.ay + (f.by - f.ay) * q); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (f.k === 'boom') {
        const r = (f.small ? 9 : 22) * (0.4 + k);
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff7b2e'; ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.6, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (f.k === 'poof') {
        ctx.globalAlpha = (1 - k) * 0.8; ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(f.x, f.y, 6 + k * 14, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      } else if (f.k === 'swords') {
        const fs = Math.max(20, this.px(13));
        ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
        ctx.font = `${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('\u2694\ufe0f', f.x, f.y - k * 12);
        ctx.globalAlpha = 1;
      } else if (f.k === 'portal') {
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = f.col; ctx.lineWidth = 6;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath(); ctx.arc(f.x, f.y, 10 + k * 70 + i * 12, f.t * 6 + i, f.t * 6 + i + 3.5); ctx.stroke();
        }
        ctx.restore();
      } else if (f.k === 'streak') {
        const x = f.ax + (f.bx - f.ax) * k, y = f.ay + (f.by - f.ay) * k - Math.sin(k * Math.PI) * 140;
        ctx.fillStyle = f.col; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(x, y, 26, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    this.fx = this.fx.filter((f) => f.t < f.dur);
  }
}

function easeOut(t) { return 1 - (1 - t) * (1 - t); }

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function shadeHex(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * (1 + amt))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

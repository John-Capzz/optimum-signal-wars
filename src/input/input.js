// Pointer input for the battlefield (mouse, touch and pen via Pointer Events).
//
// v3: dragging from your tower(s) to a target creates CONTINUOUS LINKS.
// Pressing on open ground and swiping across one of your coloured tracks CUTS
// that link (the cut never selects towers or starts a link).
//
// Press on one of your towers and drag. Passing over more of your towers adds
// them as extra sources. Release on any tower to send. Releasing on one of the
// sources reinforces it from the others. A short tap on your tower opens its
// menu (upgrade), or casts the Propagation Shield when the shield is armed.
import { PLAYER_ID, TANK_RADIUS } from '../game/constants.js';

export class BattleInput {
  constructor(canvas, renderer, game, handlers) {
    this.canvas = canvas;
    this.r = renderer;
    this.g = game;
    this.h = handlers;
    this.drag = null;
    this.enabled = true;
    this.ratio = 0.5;

    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    this.onCancel = this.onCancel.bind(this);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  destroy() {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
  }

  local(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  }

  towerAt(sx, sy) {
    const w = this.r.screenToWorld(sx, sy);
    let best = null, bd = Infinity;
    const minR = this.r.px(30); // never smaller than ~30 css px for fingers
    for (const t of this.g.towers) {
      const vis = this.r.vis;
      const r = Math.max(t.radius * 1.3 * vis, minR);
      // tower body sits above its ground point; test against a tall ellipse
      const dx = w.x - t.x, dy = (w.y - (t.y - 28 * vis)) * 0.8;
      const d = Math.hypot(dx, dy);
      if (d < r && d < bd) { bd = d; best = t; }
    }
    return best;
  }

  tankAt(sx, sy) {
    const w = this.r.screenToWorld(sx, sy);
    const r = Math.max(TANK_RADIUS * 1.5 * this.r.vis, this.r.px(26));
    let best = null, bd = Infinity;
    for (const k of this.g.tankers) {
      if (!k.alive) continue;
      const d = Math.hypot(w.x - k.x, w.y - k.y);
      if (d < r && d < bd) { bd = d; best = k; }
    }
    return best;
  }

  onDown(e) {
    if (!this.enabled || this.g.over) return;
    e.preventDefault();
    const { sx, sy } = this.local(e);
    const k = this.tankAt(sx, sy);
    if (k && k.owner === PLAYER_ID) { // drive a tanker
      this.canvas.setPointerCapture?.(e.pointerId);
      const w = this.r.screenToWorld(sx, sy);
      this.drag = { sources: [], tank: k.id, x: w.x, y: w.y, sx, sy, moved: false, target: null, targetTank: null, preview: 0, pid: e.pointerId };
      this.h.onSelect?.(null);
      return;
    }
    const t = this.towerAt(sx, sy);
    if (t && t.owner === PLAYER_ID) {
      this.canvas.setPointerCapture?.(e.pointerId);
      const w = this.r.screenToWorld(sx, sy);
      this.drag = { sources: [t.id], startId: t.id, x: w.x, y: w.y, sx, sy, moved: false, target: null, targetTank: null, preview: 0, pid: e.pointerId };
      this.h.onSelect?.(t.id);
    } else {
      // swipe-to-cut gesture (starts anywhere that is not one of your towers/tankers)
      this.canvas.setPointerCapture?.(e.pointerId);
      const w = this.r.screenToWorld(sx, sy);
      this.cut = { pid: e.pointerId, points: [w], sx, sy, moved: false, cutIds: [], startTower: t ? t.id : null };
    }
  }

  /** Did the swipe segment p→q cross (or graze) one of the player's link tracks? */
  cutLinks(p, q) {
    const tol = this.r.px(10);
    for (const d of this.g.activeLinks) {
      if (d.owner !== PLAYER_ID || Number.isFinite(d.remaining)) continue; // only your continuous links
      const seg = this.g.linkSegment(d);
      if (!seg || this.cut.cutIds.includes(d.id)) continue;
      const a = { x: seg.ax, y: seg.ay }, b = { x: seg.bx, y: seg.by };
      if (segmentsCross(p, q, a, b) || segDist(q, a, b) < tol) {
        this.cut.cutIds.push(d.id);
        this.h.onCut?.(d.id);
      }
    }
  }

  onMove(e) {
    if (this.cut && e.pointerId === this.cut.pid) {
      const { sx, sy } = this.local(e);
      if (!this.cut.moved && Math.hypot(sx - this.cut.sx, sy - this.cut.sy) > 8) this.cut.moved = true;
      const w = this.r.screenToWorld(sx, sy);
      const prev = this.cut.points[this.cut.points.length - 1];
      this.cut.points.push(w);
      if (this.cut.points.length > 24) this.cut.points.shift();
      if (this.cut.moved) this.cutLinks(prev, w);
      return;
    }
    const d = this.drag;
    if (!d || e.pointerId !== d.pid) return;
    const { sx, sy } = this.local(e);
    const w = this.r.screenToWorld(sx, sy);
    d.x = w.x; d.y = w.y;
    if (!d.moved && Math.hypot(sx - d.sx, sy - d.sy) > 10) d.moved = true;
    const t = this.towerAt(sx, sy);
    if (d.tank != null) { d.target = t ? t.id : null; d.preview = 0; return; }
    const k = t ? null : this.tankAt(sx, sy);
    d.targetTank = k && k.owner !== PLAYER_ID ? k.id : null;
    d.target = t && !(t.id === d.startId && d.sources.length === 1) ? t.id : null;
    if (d.moved && t && t.owner === PLAYER_ID && !d.sources.includes(t.id)) {
      d.sources.push(t.id);
      this.h.onAddSource?.(t.id);
    }
    d.preview = this.previewCount();
  }

  previewCount() {
    const d = this.drag;
    if (!d || (d.target == null && d.targetTank == null)) return 0;
    return d.sources.filter((id) => id !== d.target)
      .reduce((s, id) => {
        const avail = this.g.availableAt(this.g.towers[id]);
        return s + (avail >= 1 ? Math.max(1, Math.floor(avail * this.ratio)) : 0);
      }, 0);
  }

  onUp(e) {
    if (this.cut && e.pointerId === this.cut.pid) {
      const c = this.cut;
      this.cut = null;
      if (!c.moved) this.h.onEmptyTap?.(c.startTower); // plain tap on open ground / enemy tower
      return;
    }
    const d = this.drag;
    if (!d || e.pointerId !== d.pid) return;
    this.drag = null;
    const { sx, sy } = this.local(e);
    const t = this.towerAt(sx, sy);
    if (d.tank != null) {
      if (t) this.h.onTankMove?.(d.tank, t.id);
      else if (!d.moved) this.h.onTankTap?.(d.tank);
      else this.h.onCancel?.();
      return;
    }
    if (!t) {
      const k = this.tankAt(sx, sy);
      if (k && k.owner !== PLAYER_ID && d.moved) { this.h.onSendTank?.(d.sources, k.id); return; }
    }
    if (!d.moved && t && t.id === d.startId) { this.h.onTap?.(t.id); return; }
    if (!t) { this.h.onCancel?.(); return; }
    const sources = d.sources.filter((id) => id !== t.id);
    if (!sources.length) { this.h.onCancel?.(); return; }
    this.h.onSend?.(sources, t.id);
  }

  onCancel() { this.drag = null; this.cut = null; this.h.onCancel?.(); }
}

function cross(ax, ay, bx, by) { return ax * by - ay * bx; }
/** Proper intersection of segments p1p2 and p3p4. */
function segmentsCross(p1, p2, p3, p4) {
  const d1x = p2.x - p1.x, d1y = p2.y - p1.y, d2x = p4.x - p3.x, d2y = p4.y - p3.y;
  const den = cross(d1x, d1y, d2x, d2y);
  if (Math.abs(den) < 1e-9) return false;
  const t = cross(p3.x - p1.x, p3.y - p1.y, d2x, d2y) / den;
  const u = cross(p3.x - p1.x, p3.y - p1.y, d1x, d1y) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
/** Distance from point p to segment ab. */
function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2; t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

// Pointer input for the battlefield (mouse, touch and pen via Pointer Events).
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
      this.h.onEmptyTap?.(t ? t.id : null);
    }
  }

  onMove(e) {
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

  onCancel() { this.drag = null; this.h.onCancel?.(); }
}

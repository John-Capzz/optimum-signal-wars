// Pure real-time simulation of one battle. No DOM, no rendering: the
// renderer, input, audio and AI all talk to it through public methods and the
// `events` queue. Deterministic for a given seed (see tests/sim.test.js).
//
// v2: every soldier is an individual unit (1 troop) that leaves its tower
// one by one, walks its own path, fights enemies it actually meets
// (HP / attack / cooldown melee) and resumes its order if it survives.
// Adds war tankers, five power-up pickups and the Reinforcement ability.
import {
  WORLD_W, WORLD_H, NEUTRAL_ID, PLAYER_ID, TOWER_TYPES, LEVEL_MULT, UPGRADE_TROOP_COST, MAX_TOWER_LEVEL,
  SOLDIER_SPEED, DEPLOY_INTERVAL, SOLDIER_HP, SOLDIER_DMG, SOLDIER_CD, ENGAGE_RADIUS, MAX_ATTACKERS, LANE_JITTER,
  TANK_HP, TANK_DMG, TANK_TOWER_DMG, TANK_CD, TANK_RANGE, TANK_SPEED, TANK_RADIUS, TANK_STANDOFF,
  PICKUP_RADIUS, PICKUP_RESPAWN, BURST_SPEED, RAPID_MULT, RAPID_DURATION, TANKBOOST_DURATION, TANKBOOST_SPEED,
  TANKBOOST_DMG, REINFORCE_AMOUNT, REINFORCE_RATE, ROUTE_GAP, RAPID_ROUTE_GAP,
  TOWER_CAPACITY, BASTION, MAX_LINKS_PER_TOWER, GATEWAY_FIELD_RADIUS, GATEWAY_FIELD_SPEED, GATEWAY_BURST_BONUS, WARP_TIME,
} from './constants.js';
import { segmentHitsCircle, dist, rng } from '../core/math.js';
import { BASE_MODS } from '../data/upgrades.js';
import { evaluateObjective } from './objectives.js';

const OWNER_CODE = { P: PLAYER_ID, N: NEUTRAL_ID, E1: 2, E2: 3, E3: 4 };

/**
 * @param {object} opts
 * @param {object} opts.level      level definition from data/levels.js
 * @param {boolean} opts.landscape rotate the portrait map a quarter turn
 * @param {object} opts.owners     { [ownerId]: { mods, shields, reinforces } }
 * @param {number} opts.seed       RNG seed (combat variance, pickups, arrival order)
 */
export class Game {
  constructor({ level, landscape = false, owners = {}, seed = 1 }) {
    this.level = level;
    this.landscape = landscape;
    this.width = landscape ? WORLD_H : WORLD_W;
    this.height = landscape ? WORLD_W : WORLD_H;
    this.rand = rng(seed >>> 0 || 1);
    this.time = 0;
    this.over = false;
    this.result = null;
    this.events = [];
    this.soldiers = [];
    this.dispatches = [];
    this.warps = [];
    this.nextId = 1;
    this.stats = { captures: 0, sent: 0, lostTowers: 0, kills: 0 };

    const ownerIds = new Set([PLAYER_ID]);
    level.towers.forEach((t) => { const o = OWNER_CODE[t.o]; if (o !== NEUTRAL_ID) ownerIds.add(o); });
    (level.tankers || []).forEach((k) => { const o = OWNER_CODE[k.o || 'N']; if (o !== NEUTRAL_ID) ownerIds.add(o); });
    this.owners = {};
    for (const id of ownerIds) {
      const cfg = owners[id] || {};
      this.owners[id] = {
        id,
        mods: { ...BASE_MODS, ...(cfg.mods || {}) },
        shields: cfg.shields ?? 0,
        reinforces: cfg.reinforces ?? 0,
        burst: 0, burstMax: 0, rapid: 0, tankBoost: 0,
        eliminated: false,
      };
    }

    const P = (x, y) => this.toWorld(x, y);
    this.towers = level.towers.map((t, i) => {
      const owner = OWNER_CODE[t.o];
      const type = TOWER_TYPES[t.t || 'outpost'];
      const { x, y } = P(t.x, t.y);
      let troops = t.n ?? 10;
      if (owner !== NEUTRAL_ID) troops += this.owners[owner].mods.startBonus || 0;
      return {
        id: i, x, y, owner, type: t.t || 'outpost', level: t.lv || 1, troops,
        radius: type.radius, core: !!t.core, protect: !!t.protect,
        shield: null, flash: 0, pulse: 0, attackedT: 0,
      };
    });
    this.obstacles = (level.obstacles || []).map((o) => {
      const p = P(o.x, o.y);
      return { ...o, x: p.x, y: p.y, r: o.r * WORLD_W };
    });
    this.tankers = (level.tankers || []).map((k) => {
      const p = P(k.x, k.y);
      const owner = OWNER_CODE[k.o || 'N'];
      const t = { id: this.nextId++, kind: 'tank', owner, x: p.x, y: p.y, hp: 0, maxHp: 0, crew: k.crew ?? 10,
        state: 'idle', tgt: null, gx: p.x, gy: p.y, cd: 1, angle: -Math.PI / 2, turret: -Math.PI / 2, alive: true, flash: 0, att: 0 };
      this.resetTankHp(t);
      return t;
    });
    // power-up pickup spots (v1 `energy` = burst-only spots, still supported)
    const pu = level.powerups || (level.energy?.length ? { spots: level.energy, pool: ['burst'] } : { spots: [], pool: [] });
    this.pickupPool = pu.pool || ['burst'];
    this.pickups = (pu.spots || []).map((e, i) => {
      const p = P(e.x, e.y);
      return { id: i, x: p.x, y: p.y, active: false, type: null, respawn: (pu.first ?? 3) + i * 1.5, spin: i };
    });
    this.links = this.computeLinks();
  }

  /** Back-compat alias used by v1 renderer code/tests. */
  get energy() { return this.pickups; }

  // ---------- geometry ----------
  toWorld(nx, ny) {
    if (!this.landscape) return { x: nx * WORLD_W, y: ny * WORLD_H };
    return { x: (1 - ny) * WORLD_H, y: nx * WORLD_W };
  }

  canLinkPoints(ax, ay, bx, by) {
    for (const o of this.obstacles) {
      if (segmentHitsCircle(ax, ay, bx, by, o.x, o.y, o.r * 0.82)) return false;
    }
    return true;
  }
  canLink(a, b) { return a !== b && this.canLinkPoints(a.x, a.y, b.x, b.y); }

  computeLinks() {
    const links = [];
    const seen = new Set();
    for (const a of this.towers) {
      const near = this.towers.filter((b) => b !== a)
        .map((b) => ({ b, d: dist(a.x, a.y, b.x, b.y) }))
        .sort((p, q) => p.d - q.d).slice(0, 2);
      for (const { b } of near) {
        const k = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
        if (!seen.has(k) && this.canLink(a, b)) { seen.add(k); links.push([a, b]); }
      }
    }
    return links;
  }

  // ---------- stats ----------
  prodOf(t) {
    if (t.owner === NEUTRAL_ID) return 0;
    return TOWER_TYPES[t.type].prod * LEVEL_MULT.prod[t.level - 1] * this.owners[t.owner].mods.production;
  }
  /** Stored-soldier capacity: 100 for every normal tower; bastions have their own. */
  capOf(t) { return t.type === 'bastion' ? BASTION.cap : TOWER_CAPACITY; }
  isBastion(t) { return t.type === 'bastion'; }
  defOf(t) { return t.owner === NEUTRAL_ID ? 1 : TOWER_TYPES[t.type].def * LEVEL_MULT.def[t.level - 1]; }
  upgradeCost(t) { return t.level >= MAX_TOWER_LEVEL ? null : UPGRADE_TROOP_COST[t.level - 1]; }
  towersOf(owner) { return this.towers.filter((t) => t.owner === owner); }
  tankersOf(owner) { return this.tankers.filter((k) => k.alive && k.owner === owner); }
  modsOf(owner) { return this.owners[owner]?.mods || BASE_MODS; }

  speedOf(owner, x, y) {
    const o = this.owners[owner];
    let s = SOLDIER_SPEED * o.mods.speed;
    if (o.burst > 0) s *= BURST_SPEED;
    for (const t of this.towers) {
      if (t.type === 'gateway' && t.owner === owner &&
          (x - t.x) ** 2 + (y - t.y) ** 2 < GATEWAY_FIELD_RADIUS ** 2) { s *= GATEWAY_FIELD_SPEED; break; }
    }
    return s;
  }
  deployIntervalOf(owner) {
    return DEPLOY_INTERVAL * (this.owners[owner].rapid > 0 ? RAPID_MULT : 1);
  }
  tankMaxHp(owner) { return TANK_HP * (owner === NEUTRAL_ID ? 1 : this.modsOf(owner).tankHp); }
  tankSpeedOf(owner) { const o = this.owners[owner]; return TANK_SPEED * o.mods.tankSpeed * (o.tankBoost > 0 ? TANKBOOST_SPEED : 1); }
  tankDmgOf(owner) { const o = this.owners[owner]; return o.mods.tankAtk * (o.tankBoost > 0 ? TANKBOOST_DMG : 1); }
  resetTankHp(k) { k.maxHp = this.tankMaxHp(k.owner); k.hp = k.maxHp; }

  /** Soldiers still waiting to leave a tower (already ordered). */
  pendingFrom(towerId) {
    let n = 0;
    for (const d of this.dispatches) if (d.src === towerId && Number.isFinite(d.remaining)) n += d.remaining;
    return n;
  }
  availableAt(t) { return Math.max(0, Math.floor(t.troops) - this.pendingFrom(t.id)); }

  /** Active continuous links (and any finite orders) — the troop flows on the field. */
  get activeLinks() { return this.dispatches; }
  linksFrom(towerId, owner) { return this.dispatches.filter((d) => d.src === towerId && (owner == null || d.owner === owner)); }
  hasLink(owner, src, tgt, kind = 'tower') { return this.dispatches.some((d) => d.owner === owner && d.src === src && d.tgt === tgt && d.kind === kind); }

  /**
   * Continuous link: `src` keeps sending soldiers one by one (halfway route rule) towards
   * `tgt` for as long as the link stays active and the source has troops.
   */
  createLink(owner, sourceId, targetId, kind = 'tower') {
    const src = this.towers[sourceId];
    if (this.over || !src || src.owner !== owner) return false;
    if (this.isBastion(src)) { this.events.push({ type: 'link_refused', owner, tower: src.id, reason: 'bastion' }); return false; }
    if (this.hasLink(owner, sourceId, targetId, kind)) return true;
    let warp = false;
    if (kind === 'tank') {
      const k = this.tankers.find((x) => x.id === targetId && x.alive);
      if (!k || k.owner === owner || !this.canLinkPoints(src.x, src.y, k.x, k.y)) return false;
    } else {
      const tgt = this.towers[targetId];
      if (!tgt || tgt === src || !this.canLink(src, tgt)) return false;
      warp = src.type === 'gateway' && tgt.type === 'gateway' && tgt.owner === owner;
    }
    if (this.linksFrom(sourceId, owner).filter((d) => !Number.isFinite(d.remaining)).length >= MAX_LINKS_PER_TOWER) {
      this.events.push({ type: 'link_refused', owner, tower: src.id, reason: 'max' });
      return false;
    }
    this.dispatches.push({ id: this.nextId++, owner, src: src.id, tgt: targetId, kind, remaining: Infinity, total: Infinity, timer: 0, warp, last: null, born: this.time });
    this.events.push({ type: 'link', owner, from: src.id, to: targetId, kind });
    return true;
  }

  /** Break one link (by id). Soldiers already on the road keep going. */
  breakLink(owner, linkId) {
    const d = this.dispatches.find((x) => x.id === linkId && x.owner === owner);
    if (!d) return false;
    this.dispatches = this.dispatches.filter((x) => x !== d);
    this.events.push({ type: 'link_broken', owner, from: d.src, to: d.tgt, kind: d.kind, reason: 'cut' });
    return true;
  }
  breakLinkBetween(owner, src, tgt, kind = 'tower') {
    const d = this.dispatches.find((x) => x.owner === owner && x.src === src && x.tgt === tgt && x.kind === kind);
    return d ? this.breakLink(owner, d.id) : false;
  }

  /** Soldiers per second a link can deliver (halfway rule: one per half-route walk). */
  linkRate(d) {
    const a = this.towers[d.src], p = this.targetPoint(d.kind, d.tgt);
    if (!a || !p) return 0;
    const gap = this.owners[d.owner].rapid > 0 ? RAPID_ROUTE_GAP : ROUTE_GAP;
    return Math.min(1 / DEPLOY_INTERVAL, this.speedOf(d.owner, a.x, a.y) / Math.max(1, gap * Math.hypot(p.x - a.x, p.y - a.y)));
  }

  /** Visible geometry of a link's track: full route, or half of it when the opposite link exists. */
  linkSegment(d) {
    const a = this.towers[d.src];
    const tp = this.targetPoint(d.kind, d.tgt);
    if (!a || !tp) return null;
    const opposed = d.kind === 'tower' && this.dispatches.some((o) => o.kind === 'tower' && o.src === d.tgt && o.tgt === d.src && o.owner !== d.owner);
    const k = opposed ? 0.5 : 1;
    return { ax: a.x, ay: a.y, bx: a.x + (tp.x - a.x) * k, by: a.y + (tp.y - a.y) * k, opposed, tx: tp.x, ty: tp.y };
  }

  // ---------- commands (player input and AI use the same API) ----------
  /** Order `ratio` of each source's available troops to a tower (or a tanker with kind 'tank'). */
  send(owner, sourceIds, targetId, ratio = 0.5, kind = 'tower') {
    if (this.over) return 0;
    let total = 0;
    for (const sid of sourceIds) {
      const src = this.towers[sid];
      if (!src || src.owner !== owner || (kind === 'tower' && sid === targetId)) continue;
      const avail = this.availableAt(src);
      const n = avail >= 1 ? Math.max(1, Math.floor(avail * ratio)) : 0;
      total += this.sendCount(owner, sid, targetId, n, kind);
    }
    return total;
  }

  /** Create a deployment order: `count` soldiers will leave `sourceId` one by one. */
  sendCount(owner, sourceId, targetId, count, kind = 'tower') {
    const src = this.towers[sourceId];
    if (this.over || !src || src.owner !== owner || this.isBastion(src)) return 0;
    count = Math.min(Math.floor(count), this.availableAt(src));
    if (count < 1) return 0;
    let warp = false;
    if (kind === 'tank') {
      const k = this.tankers.find((x) => x.id === targetId && x.alive);
      if (!k || k.owner === owner || !this.canLinkPoints(src.x, src.y, k.x, k.y)) return 0;
    } else {
      const tgt = this.towers[targetId];
      if (!tgt || tgt === src || !this.canLink(src, tgt)) return 0;
      warp = src.type === 'gateway' && tgt.type === 'gateway' && tgt.owner === owner;
    }
    // one stream per route: a second order on the same route joins the existing queue
    const same = this.dispatches.find((d) => d.owner === owner && d.src === src.id && d.tgt === targetId && d.kind === kind);
    if (same && !Number.isFinite(same.remaining)) return count; // already a continuous link
    if (same) { same.remaining += count; same.total += count; }
    else this.dispatches.push({ id: this.nextId++, owner, src: src.id, tgt: targetId, kind, remaining: count, total: count, timer: 0, warp, last: null });
    this.events.push({ type: 'order', owner, from: src.id, to: targetId, kind, count });
    return count;
  }

  /** Stop all of `owner`'s pending deployments from a tower. Returns soldiers not sent. */
  cancelOrders(owner, towerId) {
    let n = 0;
    let links = 0;
    this.dispatches = this.dispatches.filter((d) => {
      if (d.owner === owner && d.src === towerId) {
        if (Number.isFinite(d.remaining)) n += d.remaining; else links++;
        this.events.push({ type: 'link_broken', owner, from: d.src, to: d.tgt, kind: d.kind, reason: 'cut' });
        return false;
      }
      return true;
    });
    if (n) this.events.push({ type: 'order_cancel', owner, tower: towerId, count: n });
    return n + links;
  }

  upgradeTower(owner, towerId) {
    const t = this.towers[towerId];
    if (!t || t.owner !== owner || this.over) return false;
    const cost = this.upgradeCost(t);
    if (cost == null || this.availableAt(t) < cost) return false;
    t.troops -= cost;
    t.level += 1;
    t.flash = 1;
    this.events.push({ type: 'upgrade', owner, tower: t.id, level: t.level });
    return true;
  }

  castShield(owner, towerId) {
    const o = this.owners[owner], t = this.towers[towerId];
    if (!o || !t || t.owner !== owner || o.shields <= 0 || this.over || t.shield) return false;
    o.shields -= 1;
    t.shield = { absorb: o.mods.shieldAbsorb, max: o.mods.shieldAbsorb, t: o.mods.shieldDuration, dur: o.mods.shieldDuration };
    this.events.push({ type: 'shield_on', owner, tower: t.id });
    return true;
  }

  useReinforce(owner, towerId) {
    const o = this.owners[owner], t = this.towers[towerId];
    if (!o || !t || t.owner !== owner || o.reinforces <= 0 || this.over) return false;
    o.reinforces -= 1;
    // trained gradually inside the tower — a tower never gains soldiers instantly
    t.surge = (t.surge || 0) + REINFORCE_AMOUNT;
    t.flash = 1;
    this.events.push({ type: 'reinforce_power', owner, tower: t.id, amount: REINFORCE_AMOUNT });
    return true;
  }

  /** Drive an owned tanker towards a tower (attack it, or guard it if friendly). */
  moveTanker(owner, tankId, towerId) {
    const k = this.tankers.find((x) => x.id === tankId && x.alive);
    const t = this.towers[towerId];
    if (this.over || !k || !t || k.owner !== owner) return false;
    if (!this.canLinkPoints(k.x, k.y, t.x, t.y)) return false;
    const dx = k.x - t.x, dy = k.y - t.y;
    const L = Math.hypot(dx, dy) || 1;
    const off = t.radius + TANK_STANDOFF;
    k.gx = L > off ? t.x + (dx / L) * off : k.x;
    k.gy = L > off ? t.y + (dy / L) * off : k.y;
    k.tgt = t.id;
    k.state = 'move';
    this.events.push({ type: 'tank_order', owner, tank: k.id, to: t.id });
    return true;
  }

  // ---------- queries used by AI + HUD ----------
  incomingMap() {
    const map = new Map();
    const add = (tid, owner, v) => {
      if (!map.has(tid)) map.set(tid, {});
      const m = map.get(tid); m[owner] = (m[owner] || 0) + v;
    };
    for (const s of this.soldiers) if (s.alive && s.kind === 'tower') add(s.tgt, s.owner, 1);
    for (const d of this.dispatches) {
      if (d.kind !== 'tower') continue;
      // a continuous link counts what it can realistically deliver in the next ~20 s
      add(d.tgt, d.owner, Number.isFinite(d.remaining) ? d.remaining : Math.min(Math.floor(this.towers[d.src].troops), this.linkRate(d) * 20));
    }
    for (const w of this.warps) add(w.tgt, w.owner, 1);
    for (const k of this.tankers) if (k.alive && k.owner && k.tgt != null && k.state !== 'idle') add(k.tgt, k.owner, 8);
    return map;
  }

  strengthOf(owner) {
    let s = 0;
    for (const t of this.towers) if (t.owner === owner) s += t.troops;
    for (const x of this.soldiers) if (x.alive && x.owner === owner) s += 1;
    for (const w of this.warps) if (w.owner === owner) s += 1;
    for (const k of this.tankers) if (k.alive && k.owner === owner) s += 10 * (k.hp / k.maxHp);
    return s;
  }

  hasPresence(owner) {
    return this.towers.some((t) => t.owner === owner) || this.soldiers.some((s) => s.alive && s.owner === owner) ||
      this.warps.some((w) => w.owner === owner) || this.tankers.some((k) => k.alive && k.owner === owner);
  }

  // ---------- simulation ----------
  update(dt) {
    if (this.over) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;

    for (const o of Object.values(this.owners)) {
      for (const key of ['burst', 'rapid', 'tankBoost']) {
        if (o[key] > 0) {
          o[key] -= dt;
          if (o[key] <= 0) { o[key] = 0; this.events.push({ type: `${key}_end`, owner: o.id }); }
        }
      }
    }

    for (const t of this.towers) {
      const cap = this.capOf(t);
      if (t.owner !== NEUTRAL_ID && t.troops < cap) t.troops = Math.min(cap, t.troops + this.prodOf(t) * dt);
      if (t.surge > 0) { // Reinforcement: extra soldiers trained a few per second, never above capacity
        const add = Math.min(t.surge, REINFORCE_RATE * dt, Math.max(0, cap - t.troops));
        t.troops += add; t.surge -= REINFORCE_RATE * dt;
        if (t.surge < 0) t.surge = 0;
      }
      if (t.shield) {
        t.shield.t -= dt;
        if (t.shield.t <= 0) { t.shield = null; this.events.push({ type: 'shield_off', tower: t.id }); }
      }
      if (t.flash > 0) t.flash = Math.max(0, t.flash - dt * 1.6);
      if (t.attackedT > 0) t.attackedT -= dt;
      t.pulse += dt;
    }

    this.updateDispatches(dt);

    const arrivals = [];
    for (const w of this.warps) {
      w.t -= dt;
      if (w.t <= 0) arrivals.push({ owner: w.owner, kind: 'tower', tgt: w.tgt, s: null });
    }
    this.warps = this.warps.filter((w) => w.t > 0);

    this.moveSoldiers(dt, arrivals);
    this.updateTankers(dt);
    this.combat(dt);

    // Fair resolution: arrivals in the same frame are applied in random order,
    // so no team (or array position) is systematically favoured.
    for (let i = arrivals.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [arrivals[i], arrivals[j]] = [arrivals[j], arrivals[i]];
    }
    for (const a of arrivals) this.resolveArrival(a);

    this.collectPickups(dt);
    this.soldiers = this.soldiers.filter((s) => s.alive);
    this.tankers = this.tankers.filter((k) => k.alive);

    for (const o of Object.values(this.owners)) {
      if (o.id !== PLAYER_ID && !o.eliminated && !this.hasPresence(o.id)) {
        o.eliminated = true;
        this.dispatches = this.dispatches.filter((d) => d.owner !== o.id);
        this.events.push({ type: 'eliminated', owner: o.id });
      }
    }

    const res = evaluateObjective(this);
    if (res) {
      this.over = true;
      this.result = res;
      this.events.push({ type: 'game_over', result: res });
    }
  }

  updateDispatches(dt) {
    for (const d of this.dispatches) {
      const src = this.towers[d.src];
      if (src.owner !== d.owner) { // source tower lost: the link is gone
        this.events.push({ type: 'link_broken', owner: d.owner, from: d.src, to: d.tgt, kind: d.kind, reason: 'lost' });
        d.remaining = 0; d.dead = true;
        continue;
      }
      if (d.kind === 'tank') { // tanker destroyed or now ours: nothing left to crew/attack
        const k = this.tankers.find((x) => x.id === d.tgt && x.alive);
        if (!k || k.owner === d.owner) { d.remaining = 0; d.dead = true; this.events.push({ type: 'link_broken', owner: d.owner, from: d.src, to: d.tgt, kind: d.kind, reason: 'done' }); continue; }
      }
      d.timer -= dt;
      if (d.timer > 0 || d.remaining <= 0 || !this.routeClear(d)) continue;
      if (src.troops < 1) {
        if (Number.isFinite(d.remaining)) d.remaining = 0; // finite order: tower ran dry
        continue;                                            // continuous link: wait for production
      }
      src.troops -= 1;            // a troop leaves only when its soldier actually departs
      d.remaining -= 1;
      d.timer = DEPLOY_INTERVAL;
      if (d.owner === PLAYER_ID) this.stats.sent++;
      if (d.warp) {
        const w = { owner: d.owner, tgt: d.tgt, t: WARP_TIME };
        this.warps.push(w); d.last = w;
        this.events.push({ type: 'warp', owner: d.owner, from: d.src, to: d.tgt });
      } else {
        d.last = this.spawnSoldier(d.owner, src, d.tgt, d.kind);
        this.events.push({ type: 'deploy', owner: d.owner, tower: d.src });
      }
    }
    this.dispatches = this.dispatches.filter((d) => d.remaining > 0 && !d.dead);
  }

  /** May the next soldier on this route leave? Only once the previous one is far enough along. */
  routeClear(d) {
    const last = d.last;
    if (!last) return true;
    const gap = this.owners[d.owner].rapid > 0 ? RAPID_ROUTE_GAP : ROUTE_GAP;
    if (d.warp) return last.t <= 0 || 1 - last.t / WARP_TIME >= gap;
    if (!last.alive) return true;                      // previous soldier arrived or fell
    if (last.tgt !== d.tgt || last.kind !== d.kind) return true; // it was re-targeted
    return this.routeProgress(last) >= gap;
  }

  /** Fraction (0..1) of its route a soldier has covered, measured as remaining straight-line distance. */
  routeProgress(s) {
    return 1 - Math.hypot(s.ex - s.x, s.ey - s.y) / (s.total0 || 1);
  }

  targetPoint(kind, tgt) {
    if (kind === 'tank') { const k = this.tankers.find((x) => x.id === tgt); return k ? { x: k.x, y: k.y, r: TANK_RADIUS } : null; }
    const t = this.towers[tgt];
    return { x: t.x, y: t.y, r: t.radius * 0.55 };
  }

  spawnSoldier(owner, src, tgt, kind) {
    const p = this.targetPoint(kind, tgt);
    if (!p) return;
    const dx = p.x - src.x, dy = p.y - src.y;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L;
    const mods = this.modsOf(owner);
    const s = {
      id: this.nextId++, kind, owner, tgt, alive: true, hp: SOLDIER_HP * (mods.soldierHp || 1), maxHp: SOLDIER_HP * (mods.soldierHp || 1),
      x: src.x + ux * src.radius * 0.6, y: src.y + uy * src.radius * 0.6,
      ex: p.x - ux * p.r, ey: p.y - uy * p.r,
      lane: (this.rand() - 0.5) * LANE_JITTER, foe: null, cd: 0, att: 0, swing: 0,
      anim: this.rand(), dir: ux >= 0 ? 1 : -1, atk: mods.attack, fought: false,
    };
    this.repath(s);
    s.total0 = s.len;
    this.soldiers.push(s);
    return s;
  }

  /** (Re)start a soldier's straight walk from where it stands to its destination. */
  repath(s) {
    s.sx = s.x; s.sy = s.y;
    s.dx = s.ex - s.x; s.dy = s.ey - s.y;
    s.len = Math.hypot(s.dx, s.dy) || 0.001;
    s.px = -s.dy / s.len; s.py = s.dx / s.len;
    s.d = 0;
    s.dir = s.dx >= 0 ? 1 : -1;
    s.offPath = false;
  }

  /** Send a soldier to the nearest friendly tower instead (its target vanished / became friendly). */
  retarget(s) {
    let best = null, bd = Infinity;
    for (const t of this.towers) {
      if (t.owner !== s.owner) continue;
      const d = dist(s.x, s.y, t.x, t.y);
      if (d < bd && this.canLinkPoints(s.x, s.y, t.x, t.y)) { bd = d; best = t; }
    }
    if (!best) { s.alive = false; return; }
    s.kind = 'tower'; s.tgt = best.id;
    const dx = best.x - s.x, dy = best.y - s.y, L = Math.hypot(dx, dy) || 1;
    s.ex = best.x - (dx / L) * best.radius * 0.55; s.ey = best.y - (dy / L) * best.radius * 0.55;
    s.lane = 0;
    this.repath(s);
  }

  moveSoldiers(dt, arrivals) {
    for (const s of this.soldiers) {
      if (!s.alive) continue;
      s.anim += dt;
      if (s.swing > 0) s.swing -= dt;
      if (s.foe) {
        // close the gap with the enemy it is fighting; leaves its path
        const f = s.foe;
        const d = Math.hypot(f.x - s.x, f.y - s.y);
        const want = f.kind === 'tank' ? TANK_RADIUS + 6 : 11;
        if (d > want) {
          const step = Math.min(d - want, this.speedOf(s.owner, s.x, s.y) * 0.6 * dt);
          s.x += ((f.x - s.x) / d) * step; s.y += ((f.y - s.y) / d) * step;
          s.offPath = true;
        }
        s.dir = f.x >= s.x ? 1 : -1;
        continue;
      }
      s.age = (s.age || 0) + dt;
      if (s.age > 150) { this.retarget(s); s.age = 0; if (!s.alive) continue; } // safety net: never idle forever
      if (s.offPath) this.repath(s); // survived a fight: resume the original order
      if (s.kind === 'tank') {
        // the tanker may have been captured and driven off: chase it, or give up if it is friendly/gone
        const k = this.tankers.find((x) => x.id === s.tgt && x.alive);
        if (!k || k.owner === s.owner) { this.retarget(s); if (!s.alive) continue; }
        else if (k.owner !== NEUTRAL_ID && Math.hypot(k.x - (s.ex + 0), k.y - s.ey) > TANK_RADIUS + 4) {
          const dx = k.x - s.x, dy = k.y - s.y, L = Math.hypot(dx, dy) || 1;
          s.ex = k.x - (dx / L) * TANK_RADIUS; s.ey = k.y - (dy / L) * TANK_RADIUS;
          s.lane = 0; this.repath(s);
        }
      }
      s.d += this.speedOf(s.owner, s.x, s.y) * dt;
      if (s.d >= s.len) {
        s.x = s.ex; s.y = s.ey;
        if (s.kind === 'tank') {
          const k = this.tankers.find((x) => x.id === s.tgt && x.alive);
          if (k && k.owner !== NEUTRAL_ID && k.owner !== s.owner) { s.d = s.len; continue; } // in contact: combat picks it up
        }
        s.alive = false;
        arrivals.push({ owner: s.owner, kind: s.kind, tgt: s.tgt, s });
        continue;
      }
      const k = s.d / s.len;
      const fade = Math.min(1, s.d / 40, (s.len - s.d) / 40);
      s.x = s.sx + s.dx * k + s.px * s.lane * fade;
      s.y = s.sy + s.dy * k + s.py * s.lane * fade;
    }
  }

  resolveArrival(a) {
    if (a.kind === 'tank') {
      const k = this.tankers.find((x) => x.id === a.tgt && x.alive);
      if (k && k.owner === NEUTRAL_ID) {
        k.crew -= 1;
        k.flash = 0.3;
        if (k.crew < 0) {
          k.owner = a.owner; k.crew = 0; k.state = 'idle'; k.tgt = null;
          this.resetTankHp(k);
          this.events.push({ type: 'tank_capture', owner: a.owner, tank: k.id, x: k.x, y: k.y });
        }
        return;
      }
      // tanker gone or already ours: the soldier walks on to the nearest friendly tower
      if (a.s) { a.s.alive = true; this.retarget(a.s); }
      return;
    }
    const t = this.towers[a.tgt];
    if (!t) return;
    if (t.owner === a.owner) {
      if (t.troops + 1 > this.capOf(t) + 1e-9) {
        // Overflow rule: the tower is full, the arriving soldier is absorbed and does not count.
        t.troops = Math.min(t.troops, this.capOf(t));
        this.events.push({ type: 'overflow', tower: t.id, owner: a.owner });
        return;
      }
      t.troops = Math.min(this.capOf(t), t.troops + 1);
      this.events.push({ type: 'reinforce', tower: t.id, owner: a.owner });
      return;
    }
    this.damageTower(a.owner, t, this.modsOf(a.owner).attack);
  }

  /** Apply `eff` attack (in attacker troop-strength units) to a tower; handles shields + capture. */
  damageTower(owner, t, eff) {
    if (t.shield) {
      const absorbed = Math.min(t.shield.absorb, eff);
      t.shield.absorb -= absorbed;
      eff -= absorbed;
      this.events.push({ type: 'shield_hit', tower: t.id });
      if (t.shield.absorb <= 0.01) { t.shield = null; this.events.push({ type: 'shield_pop', tower: t.id }); }
      if (eff <= 0) return;
    }
    t.troops -= eff / this.defOf(t);
    t.attackedT = 1.2;
    this.events.push({ type: 'hit', tower: t.id, owner });
    if (t.troops < 0) {
      const from = t.owner;
      t.owner = owner;
      t.troops = Math.min(this.capOf(t), Math.max(1, -t.troops * this.defOf(t) / this.modsOf(owner).attack));
      t.shield = null;
      t.flash = 1;
      // orders from this tower by the old owner are void
      this.dispatches = this.dispatches.filter((d) => !(d.src === t.id && d.owner !== owner));
      if (owner === PLAYER_ID) this.stats.captures++;
      if (from === PLAYER_ID) this.stats.lostTowers++;
      this.events.push({ type: 'capture', tower: t.id, from, to: owner });
    }
  }

  updateTankers(dt) {
    for (const k of this.tankers) {
      if (!k.alive) continue;
      if (k.flash > 0) k.flash -= dt;
      if (k.owner === NEUTRAL_ID) continue;
      if (k.state === 'move') {
        const dx = k.gx - k.x, dy = k.gy - k.y, d = Math.hypot(dx, dy);
        const step = this.tankSpeedOf(k.owner) * dt;
        if (d > 0.5) k.angle = Math.atan2(dy, dx);
        if (d <= step) {
          k.x = k.gx; k.y = k.gy;
          const t = this.towers[k.tgt];
          k.state = t && t.owner !== k.owner ? 'siege' : 'guard';
        } else { k.x += (dx / d) * step; k.y += (dy / d) * step; }
      } else if (k.state === 'siege') {
        const t = this.towers[k.tgt];
        if (!t || t.owner === k.owner) k.state = 'guard';
      }
    }
  }

  combat(dt) {
    const alive = this.soldiers.filter((s) => s.alive);
    const tanks = this.tankers.filter((k) => k.alive && k.owner !== NEUTRAL_ID);
    // 1) validate existing engagements and recount attackers
    for (const s of alive) s.att = 0;
    for (const k of tanks) k.att = 0;
    for (const s of alive) {
      const f = s.foe;
      if (f && (!f.alive || f.owner === s.owner || f.owner === NEUTRAL_ID)) s.foe = null;
      else if (f) f.att++;
    }
    // 2) spatial hash
    const cell = 32, grid = new Map();
    for (const s of alive) {
      const key = ((s.x / cell) | 0) * 4096 + ((s.y / cell) | 0);
      let arr = grid.get(key); if (!arr) grid.set(key, (arr = [])); arr.push(s);
    }
    // 3) free soldiers lock onto the closest enemy they actually meet
    const r2 = ENGAGE_RADIUS * ENGAGE_RADIUS;
    for (const s of alive) {
      if (s.foe) continue;
      let best = null, bd = Infinity;
      const cx = (s.x / cell) | 0, cy = (s.y / cell) | 0;
      for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iy = cy - 1; iy <= cy + 1; iy++) {
        const arr = grid.get(ix * 4096 + iy);
        if (!arr) continue;
        for (const o of arr) {
          if (o.owner === s.owner || o.att >= MAX_ATTACKERS) continue;
          const d2 = (o.x - s.x) ** 2 + (o.y - s.y) ** 2;
          if (d2 < r2 && d2 < bd) { bd = d2; best = o; }
        }
      }
      if (!best) {
        for (const k of tanks) {
          if (k.owner === s.owner) continue;
          const d2 = (k.x - s.x) ** 2 + (k.y - s.y) ** 2;
          if (d2 < (TANK_RADIUS + 12) ** 2 && d2 < bd) { bd = d2; best = k; }
        }
      }
      if (!best) continue;
      s.foe = best; best.att++;
      s.cd = 0.15 + this.rand() * SOLDIER_CD * 0.6;
      if (!s.fought) { s.fought = true; }
      if (best.kind !== 'tank' && !best.foe) {
        best.foe = s; s.att++;
        best.cd = 0.15 + this.rand() * SOLDIER_CD * 0.6;
      }
      this.events.push({ type: 'engage', x: (s.x + best.x) / 2, y: (s.y + best.y) / 2, a: s.owner, b: best.owner });
    }
    // 4) strikes (damage applied now, deaths resolved after everyone has struck → simultaneous & fair)
    for (const s of alive) {
      if (!s.foe) continue;
      s.cd -= dt;
      if (s.cd > 0) continue;
      s.cd += SOLDIER_CD;
      s.swing = 0.18;
      s.foe.hp -= SOLDIER_DMG * this.modsOf(s.owner).attack * (0.85 + 0.3 * this.rand());
      this.events.push({ type: 'strike', x: s.foe.x, y: s.foe.y, owner: s.owner });
    }
    // 5) tankers shoot the nearest enemy unit in range; besieging tankers shell the tower when clear
    for (const k of tanks) {
      k.cd -= dt;
      let target = null, bd = TANK_RANGE * TANK_RANGE;
      for (const s of alive) {
        if (s.owner === k.owner || s.hp <= 0) continue;
        const d2 = (s.x - k.x) ** 2 + (s.y - k.y) ** 2;
        if (d2 < bd) { bd = d2; target = s; }
      }
      for (const o of tanks) {
        if (o.owner === k.owner || o.hp <= 0) continue;
        const d2 = (o.x - k.x) ** 2 + (o.y - k.y) ** 2;
        if (d2 < bd * 1.4) { bd = d2; target = o; }
      }
      let tower = null;
      if (!target && k.state === 'siege') tower = this.towers[k.tgt];
      const aim = target || tower;
      if (aim) k.turret = Math.atan2(aim.y - k.y, aim.x - k.x);
      if (k.cd > 0 || !aim) continue;
      k.cd = TANK_CD / this.modsOf(k.owner).tankRate;
      const mult = this.tankDmgOf(k.owner);
      if (target) target.hp -= TANK_DMG * mult;
      else this.damageTower(k.owner, tower, TANK_TOWER_DMG * mult);
      this.events.push({ type: 'shot', owner: k.owner, x: k.x, y: k.y, tx: aim.x, ty: aim.y, tank: k.id });
    }
    // 5b) bastions: shoot the nearest enemy soldier in range (neutral bastions shoot everyone)
    for (const t of this.towers) {
      if (!this.isBastion(t)) continue;
      t.cd = (t.cd ?? BASTION.cd) - dt;
      if (t.owner !== NEUTRAL_ID && t.troops < 1) continue; // an empty bastion is unmanned
      let target = null, bd = BASTION.range * BASTION.range;
      for (const s of alive) {
        if (s.owner === t.owner || s.hp <= 0) continue;
        const d2 = (s.x - t.x) ** 2 + (s.y - t.y) ** 2;
        if (d2 < bd) { bd = d2; target = s; }
      }
      if (target) t.aim = Math.atan2(target.y - t.y, target.x - t.x);
      if (!target || t.cd > 0) continue;
      t.cd = BASTION.cd;
      target.hp -= BASTION.dmg * (t.owner === NEUTRAL_ID ? 1 : LEVEL_MULT.def[t.level - 1]);
      this.events.push({ type: 'tower_shot', tower: t.id, owner: t.owner, x: t.x, y: t.y, tx: target.x, ty: target.y, victim: target.owner });
    }
    // 6) casualties
    for (const s of alive) {
      if (s.hp > 0) continue;
      s.alive = false;
      if (s.foe?.owner === PLAYER_ID) this.stats.kills++;
      this.events.push({ type: 'death', x: s.x, y: s.y, owner: s.owner });
    }
    for (const k of tanks) {
      if (k.hp > 0) continue;
      k.alive = false;
      this.events.push({ type: 'tank_destroyed', owner: k.owner, x: k.x, y: k.y, tank: k.id });
    }
    for (const s of alive) if (s.foe && !s.foe.alive) s.foe = null;
  }

  collectPickups(dt) {
    const r2 = PICKUP_RADIUS * PICKUP_RADIUS;
    for (const e of this.pickups) {
      e.spin += dt;
      if (!e.active) {
        e.respawn -= dt;
        if (e.respawn <= 0) {
          e.active = true;
          e.type = this.pickupPool[Math.floor(this.rand() * this.pickupPool.length)];
          this.events.push({ type: 'pickup_spawn', id: e.id, kind: e.type });
        }
        continue;
      }
      for (const s of this.soldiers) {
        if (!s.alive || (s.x - e.x) ** 2 + (s.y - e.y) ** 2 > r2) continue;
        e.active = false;
        e.respawn = PICKUP_RESPAWN;
        this.applyPowerup(s.owner, e.type, e.x, e.y);
        break;
      }
    }
  }

  applyPowerup(owner, type, x, y) {
    const o = this.owners[owner];
    let duration = 0;
    if (type === 'burst') {
      const ownsGateway = this.towers.some((t) => t.type === 'gateway' && t.owner === owner);
      o.burst = o.mods.burstDuration * (ownsGateway ? GATEWAY_BURST_BONUS : 1);
      o.burstMax = duration = o.burst;
    } else if (type === 'rapid') { o.rapid = duration = RAPID_DURATION; }
    else if (type === 'tankBoost') { o.tankBoost = duration = TANKBOOST_DURATION; }
    else if (type === 'shield') { o.shields += 1; }
    else if (type === 'reinforce') { o.reinforces += 1; }
    this.events.push({ type: 'powerup', kind: type, owner, x, y, duration });
    if (type === 'burst') this.events.push({ type: 'burst', owner, x, y, duration });
  }
}

export { NEUTRAL_ID, PLAYER_ID, OWNER_CODE };

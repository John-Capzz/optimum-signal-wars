// Computer opponents. They use exactly the same commands as the player
// (sendCount, moveTanker, upgradeTower, castShield, useReinforce) and see the
// same board — no bonus troops, no instant captures, no teleporting.
//
// Each think: (1) defend threatened towers, (2) drive tankers, (3) pick the
// best opportunity among ALL other teams and neutrals (no player bias),
// (4) maybe upgrade — or wait if nothing is worth it.
import { NEUTRAL_ID, TOWER_TYPES, SOLDIER_SPEED } from './constants.js';
import { dist, segmentHitsCircle } from '../core/math.js';

export const AI_PROFILES = {
  // think: seconds between decisions; margin: extra force required; reserve: share kept home;
  // blunder: chance of a sub-optimal pick; actions: max orders per think; patience: chance to
  // wait when the best option is weak; focus: preference for the currently strongest rival.
  passive: { think: 3.4, margin: 0.45, reserve: 0.35, blunder: 0.35, actions: 1, shield: false, upgrade: false, defend: 0.5, patience: 0.5, expand: 1.0, focus: 0, tank: 0.5 },
  easy:    { think: 2.6, margin: 0.35, reserve: 0.3,  blunder: 0.25, actions: 1, shield: false, upgrade: true,  defend: 0.7, patience: 0.4, expand: 1.0, focus: 0, tank: 0.7 },
  medium:  { think: 1.9, margin: 0.25, reserve: 0.25, blunder: 0.15, actions: 2, shield: true,  upgrade: true,  defend: 0.9, patience: 0.3, expand: 1.0, focus: 0.1, tank: 0.9 },
  hard:    { think: 1.4, margin: 0.2,  reserve: 0.2,  blunder: 0.08, actions: 2, shield: true,  upgrade: true,  defend: 1.0, patience: 0.2, expand: 1.05, focus: 0.2, tank: 1 },
  brutal:  { think: 1.0, margin: 0.15, reserve: 0.15, blunder: 0.04, actions: 3, shield: true,  upgrade: true,  defend: 1.0, patience: 0.1, expand: 1.1, focus: 0.3, tank: 1 },
  // Hold-the-Line attacker: relentless, aims at the protected Core.
  siege:   { think: 2.4, margin: 0.15, reserve: 0.15, blunder: 0.1,  actions: 2, shield: false, upgrade: false, defend: 0.6, patience: 0, expand: 0.7, focus: 0, tank: 1, coreHunter: true },
};

export class AIController {
  constructor(game, ownerId, profileName = 'easy', rand = Math.random) {
    this.g = game;
    this.id = ownerId;
    this.p = AI_PROFILES[profileName] || AI_PROFILES.easy;
    this.rand = rand;
    this.timer = 1.2 + this.p.think * (0.6 + rand() * 0.6); // grace period at start
  }

  update(dt) {
    if (this.g.over || this.g.owners[this.id]?.eliminated) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.p.think * (0.8 + this.rand() * 0.4);
    this.think();
  }

  think() {
    const g = this.g, me = this.id;
    const mine = g.towers.filter((t) => t.owner === me);
    const incoming = g.incomingMap();
    const spare = new Map();
    const threat = new Map();

    for (const t of mine) {
      const inc = incoming.get(t.id) || {};
      let hostile = 0;
      for (const [o, v] of Object.entries(inc)) if (+o !== me) hostile += v * (g.owners[o]?.mods.attack || 1);
      const friendly = inc[me] || 0;
      const shield = t.shield ? t.shield.absorb : 0;
      threat.set(t.id, (t.troops + friendly) * g.defOf(t) + shield - hostile);
      const reserve = t.protect || t.core ? Math.max(0.75, this.p.reserve) : this.p.reserve;
      const keep = Math.max(t.troops * reserve, hostile > 0 ? Math.min(t.troops, hostile / g.defOf(t) + 2) : 0);
      spare.set(t.id, Math.max(0, Math.floor(g.availableAt(t) - keep)));
    }

    let actions = this.p.actions;

    // 1) defend
    if (mine.length && this.rand() < this.p.defend) {
      const endangered = mine.filter((t) => threat.get(t.id) < 0).sort((a, b) => this.worth(b) - this.worth(a));
      for (const t of endangered) {
        if (actions <= 0) break;
        const deficit = -threat.get(t.id);
        const o = g.owners[me];
        if (o.reinforces > 0 && deficit > 4) { g.useReinforce(me, t.id); actions--; continue; }
        if (this.p.shield && o.shields > 0 && deficit > 6 && !t.shield) { g.castShield(me, t.id); actions--; continue; }
        const helpers = mine.filter((h) => h !== t && spare.get(h.id) > 3 && g.canLink(h, t))
          .sort((a, b) => dist(a.x, a.y, t.x, t.y) - dist(b.x, b.y, t.x, t.y));
        let need = deficit / g.defOf(t) + 3;
        for (const h of helpers) {
          if (need <= 0) break;
          const n = Math.min(spare.get(h.id), Math.ceil(need));
          if (g.sendCount(me, h.id, t.id, n)) { spare.set(h.id, spare.get(h.id) - n); need -= n; }
        }
        actions--;
      }
    }

    // 2) tankers: guard a threatened tower, otherwise roll on a weak reachable enemy tower
    this.driveTankers(mine, threat);

    // 3) attack / expand (towers and neutral tankers)
    let tries = 0;
    while (actions > 0 && tries++ < 3 && mine.length) {
      const plan = this.bestAttack(mine, spare, incoming);
      if (!plan) break;
      if (plan.score < 6 && this.rand() < this.p.patience) break; // wait for a better opening
      for (const [sid, n] of plan.sources) {
        if (g.sendCount(me, sid, plan.id, n, plan.kind)) spare.set(sid, spare.get(sid) - n);
      }
      actions--;
    }

    // 3b) go for power-ups: send a small squad along a route that passes through an active pickup
    if (actions > 0 && mine.length && this.rand() < 0.6) {
      if (this.grabPickup(mine, spare)) actions--;
    }

    // 4) upgrade a safe, full tower
    if (this.p.upgrade && actions > 0) {
      const cand = mine.filter((t) => g.upgradeCost(t) != null && threat.get(t.id) > 0 &&
        t.troops >= g.capOf(t) * 0.85 && g.availableAt(t) - g.upgradeCost(t) >= 8);
      if (cand.length && this.rand() < 0.6) g.upgradeTower(me, cand[0].id);
    }
  }

  worth(t) {
    let v = TOWER_TYPES[t.type].value;
    if (t.core) v += 1.2;
    if (t.protect) v += 1.5;
    if (t.type === 'gateway') v += 0.4;
    return v;
  }

  /** The strongest rival, so "focus" can gang up on the leader. */
  leader() {
    let best = null, bs = -1;
    for (const o of Object.values(this.g.owners)) {
      if (o.id === this.id || o.eliminated) continue;
      const s = this.g.strengthOf(o.id);
      if (s > bs) { bs = s; best = o.id; }
    }
    return best;
  }

  pathPickupBonus(ax, ay, bx, by) {
    let b = 0;
    for (const e of this.g.pickups) if (e.active && segmentHitsCircle(ax, ay, bx, by, e.x, e.y, 45)) b += 0.5;
    return b;
  }

  grabPickup(mine, spare) {
    const g = this.g, me = this.id;
    let best = null, bd = Infinity;
    for (const e of g.pickups) {
      if (!e.active) continue;
      // already someone of ours on the way?
      if (g.soldiers.some((s) => s.owner === me && segmentHitsCircle(s.x, s.y, s.ex, s.ey, e.x, e.y, 30))) continue;
      for (const a of mine) {
        if (spare.get(a.id) < 3) continue;
        for (const b of g.towers) {
          if (b === a || !g.canLink(a, b) || !segmentHitsCircle(a.x, a.y, b.x, b.y, e.x, e.y, 26)) continue;
          // prefer routes that end at our own tower (a safe reinforcement run)
          const d = dist(a.x, a.y, e.x, e.y) + (b.owner === me ? 0 : 250);
          if (d < bd) { bd = d; best = { a, b }; }
        }
      }
    }
    if (!best || bd > 900) return false;
    const n = best.b.owner === me ? 3 : Math.min(spare.get(best.a.id), 6);
    if (g.sendCount(me, best.a.id, best.b.id, n)) { spare.set(best.a.id, spare.get(best.a.id) - n); return true; }
    return false;
  }

  driveTankers(mine, threat) {
    const g = this.g, me = this.id;
    if (this.rand() > this.p.tank) return;
    for (const k of g.tankersOf(me)) {
      if (k.state === 'move' || k.state === 'siege') continue;
      const danger = mine.filter((t) => threat.get(t.id) < 0 && g.canLinkPoints(k.x, k.y, t.x, t.y))
        .sort((a, b) => dist(a.x, a.y, k.x, k.y) - dist(b.x, b.y, k.x, k.y))[0];
      if (danger && dist(danger.x, danger.y, k.x, k.y) > danger.radius + 90) { g.moveTanker(me, k.id, danger.id); continue; }
      const lead = this.leader();
      let best = null, bs = -Infinity;
      for (const t of g.towers) {
        if (t.owner === me || t.owner === NEUTRAL_ID) continue;
        if (!g.canLinkPoints(k.x, k.y, t.x, t.y)) continue;
        const d = dist(k.x, k.y, t.x, t.y);
        const s = this.worth(t) * 40 - t.troops * g.defOf(t) - d / 25 + (t.owner === lead ? 8 * this.p.focus : 0);
        if (s > bs) { bs = s; best = t; }
      }
      if (best) g.moveTanker(me, k.id, best.id);
    }
  }

  bestAttack(mine, spare, incoming) {
    const g = this.g, me = this.id;
    const atk = g.owners[me].mods.attack;
    const speed = SOLDIER_SPEED * g.owners[me].mods.speed;
    const lead = this.leader();
    const options = [];
    const consider = (target, kind, defenders, def, worth, isNeutral, ownerId) => {
      let closest = null, cd = Infinity;
      for (const s of mine) {
        if (spare.get(s.id) < 2 || !g.canLinkPoints(s.x, s.y, target.x, target.y)) continue;
        const d = dist(s.x, s.y, target.x, target.y);
        if (d < cd) { cd = d; closest = s; }
      }
      if (!closest) return;
      const mineIncoming = kind === 'tower' ? ((incoming.get(target.id) || {})[me] || 0) : 0;
      let cost = (defenders * def) / atk - mineIncoming;
      if (cost <= 0) return; // already being taken
      // Soldiers arrive one by one (route rule), so the target keeps producing while the
      // stream arrives: with arrival rate R from up to 3 routes and production p, the
      // stream must outpace p. Skip hopeless single-stream attacks.
      const prod = kind === 'tower' && target.owner !== NEUTRAL_ID ? g.prodOf(target) * def / atk : 0;
      if (prod > 0) {
        const routes = mine.filter((s) => spare.get(s.id) >= 2 && g.canLinkPoints(s.x, s.y, target.x, target.y))
          .map((s) => speed / (0.5 * dist(s.x, s.y, target.x, target.y))).sort((a, b) => b - a).slice(0, 3);
        const R = routes.reduce((a, b) => a + b, 0);
        if (R <= prod * 1.15) return;
        cost = cost / (1 - prod / R);
      }
      const need = Math.max(1, cost) * (1 + this.p.margin) + 2;
      let value = worth * (isNeutral ? this.p.expand : 1);
      if (!isNeutral && ownerId === lead) value *= 1 + this.p.focus;
      if (this.p.coreHunter && target.protect) value *= 2.5;
      value += this.pathPickupBonus(closest.x, closest.y, target.x, target.y);
      const score = (value * 100) / (need + cd / 30);
      options.push({ id: target.id, kind, target, need, score });
    };
    for (const t of g.towers) {
      if (t.owner === me) continue;
      let defenders = t.troops;
      if (t.owner !== NEUTRAL_ID) defenders = Math.min(g.capOf(t), defenders + g.prodOf(t) * (300 / speed));
      const shield = t.shield ? t.shield.absorb / g.defOf(t) : 0;
      consider(t, 'tower', defenders + shield, g.defOf(t), this.worth(t), t.owner === NEUTRAL_ID, t.owner);
    }
    for (const k of g.tankers) {
      if (!k.alive || k.owner === me) continue;
      if (k.owner === NEUTRAL_ID) { consider(k, 'tank', k.crew + 1, 1, 1.5, true, 0); continue; }
      // enemy tanker: a soldier deals ~5 dmg/s and the tanker kills ~1 soldier per shot,
      // so roughly hp/12 + 6 soldiers bring it down. Priority if it is shelling one of our towers.
      const besiegesUs = k.state === 'siege' && g.towers[k.tgt]?.owner === me;
      const lastAsset = !g.towers.some((t) => t.owner === k.owner);
      consider(k, 'tank', k.hp / 12 + 6, 1, 1.4 + (besiegesUs ? 1.5 : 0) + (lastAsset ? 2 : 0), false, k.owner);
    }
    if (!options.length) return null;
    options.sort((a, b) => b.score - a.score);
    let pickIdx = 0;
    if (options.length > 1 && this.rand() < this.p.blunder) pickIdx = 1;

    for (let i = pickIdx; i < Math.min(options.length, pickIdx + 4); i++) {
      const o = options[i];
      const srcs = mine.filter((s) => spare.get(s.id) >= 2 && g.canLinkPoints(s.x, s.y, o.target.x, o.target.y))
        .sort((a, b) => dist(a.x, a.y, o.target.x, o.target.y) - dist(b.x, b.y, o.target.x, o.target.y));
      let sum = 0;
      const sources = [];
      for (const s of srcs) {
        if (sum >= o.need) break;
        const n = Math.min(spare.get(s.id), Math.ceil(o.need - sum));
        sources.push([s.id, n]);
        sum += n;
      }
      if (sum >= o.need) return { id: o.id, kind: o.kind, sources, score: o.score };
    }
    return null;
  }
}

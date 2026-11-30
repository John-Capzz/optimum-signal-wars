// Computer opponents. They use exactly the same commands as the player
// (createLink / breakLink, moveTanker, upgradeTower, castShield, useReinforce)
// and see the same board — no bonus troops, no instant captures, no teleporting.
//
// v3: troops flow through continuous links. Each think the AI
//  (0) maintains its links (closes finished, stalled or risky ones),
//  (1) defends threatened towers, (2) drives tankers,
//  (3) opens links towards the best opportunity among ALL other teams and
//      neutrals (no player bias, bastion fire zones avoided),
//  (4) maybe grabs a power-up or upgrades — or simply waits.
import { NEUTRAL_ID, TOWER_TYPES, SOLDIER_SPEED, BASTION, MAX_LINKS_PER_TOWER, ROUTE_GAP } from './constants.js';
import { dist, segmentHitsCircle } from '../core/math.js';

export const AI_PROFILES = {
  // think: seconds between decisions; margin: extra force required; reserve: share kept home;
  // blunder: chance of a sub-optimal pick; actions: max new links per think; patience: chance to
  // wait when the best option is weak; focus: preference for the strongest rival.
  passive: { think: 3.6, margin: 0.5,  reserve: 0.4,  blunder: 0.35, actions: 1, shield: false, upgrade: false, defend: 0.5, patience: 0.6, expand: 1.0, focus: 0, tank: 0.5 },
  easy:    { think: 2.8, margin: 0.4,  reserve: 0.3,  blunder: 0.25, actions: 1, shield: false, upgrade: true,  defend: 0.7, patience: 0.45, expand: 1.0, focus: 0, tank: 0.7 },
  medium:  { think: 2.0, margin: 0.3,  reserve: 0.25, blunder: 0.15, actions: 2, shield: true,  upgrade: true,  defend: 0.9, patience: 0.3, expand: 1.0, focus: 0.1, tank: 0.9 },
  hard:    { think: 1.5, margin: 0.2,  reserve: 0.2,  blunder: 0.08, actions: 2, shield: true,  upgrade: true,  defend: 1.0, patience: 0.2, expand: 1.05, focus: 0.2, tank: 1 },
  brutal:  { think: 1.1, margin: 0.15, reserve: 0.15, blunder: 0.04, actions: 3, shield: true,  upgrade: true,  defend: 1.0, patience: 0.1, expand: 1.1, focus: 0.3, tank: 1 },
  siege:   { think: 2.4, margin: 0.15, reserve: 0.15, blunder: 0.1,  actions: 2, shield: false, upgrade: false, defend: 0.6, patience: 0, expand: 0.7, focus: 0, tank: 1, coreHunter: true },
};

export class AIController {
  constructor(game, ownerId, profileName = 'easy', rand = Math.random) {
    this.g = game;
    this.id = ownerId;
    this.p = AI_PROFILES[profileName] || AI_PROFILES.easy;
    this.rand = rand;
    this.timer = 1.2 + this.p.think * (0.6 + rand() * 0.6); // grace period at start
    this.watch = new Map(); // link id → { t, defenders } for stall detection
  }

  update(dt) {
    if (this.g.over || this.g.owners[this.id]?.eliminated) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.p.think * (0.8 + this.rand() * 0.4);
    this.think();
  }

  myLinks() { return this.g.dispatches.filter((d) => d.owner === this.id && !Number.isFinite(d.remaining)); }
  linkCount(towerId) { return this.myLinks().filter((d) => d.src === towerId).length; }

  think() {
    const g = this.g, me = this.id;
    const mine = g.towers.filter((t) => t.owner === me);
    const sources = mine.filter((t) => !g.isBastion(t));
    const incoming = g.incomingMap();
    const threat = new Map();
    for (const t of mine) {
      const inc = incoming.get(t.id) || {};
      let hostile = 0;
      for (const [o, v] of Object.entries(inc)) if (+o !== me) hostile += v * (g.owners[o]?.mods.attack || 1);
      const friendly = inc[me] || 0;
      threat.set(t.id, (t.troops + friendly * 0.5) * g.defOf(t) + (t.shield ? t.shield.absorb : 0) - hostile);
    }
    const reserveOf = (t) => t.troops * (t.protect || t.core ? Math.max(0.6, this.p.reserve) : this.p.reserve);

    // 0) maintain links
    for (const d of this.myLinks()) {
      const src = g.towers[d.src];
      if (d.kind !== 'tower') continue;
      const tgt = g.towers[d.tgt];
      if (tgt.owner === me) {
        // reinforcement / just-captured: stop once the target is safe and comfortably stocked
        const safe = (threat.get(tgt.id) ?? 0) > 0;
        const stocked = tgt.troops >= (g.isBastion(tgt) ? 35 : 30) || tgt.troops >= g.capOf(tgt) * 0.9;
        if ((safe && stocked) || (threat.get(src.id) ?? 0) < 0) { g.breakLink(me, d.id); this.watch.delete(d.id); }
        continue;
      }
      // attacking: give up when the source is in danger, drained below its home garrison
      // (unless the target is about to fall), or when the attack has stalled
      const defenders = tgt.troops * g.defOf(tgt);
      const onRoad = g.soldiers.filter((x) => x.alive && x.owner === me && x.tgt === tgt.id && x.kind === 'tower').length;
      const finishing = defenders + 1 <= onRoad * g.owners[me].mods.attack;
      const homeGuard = 6 + this.p.reserve * 30;
      if (!finishing && (((threat.get(src.id) ?? 0) < 0 && src.troops < reserveOf(src) + 2) || src.troops < homeGuard * 0.5)) {
        g.breakLink(me, d.id); this.watch.delete(d.id); continue;
      }
      const w = this.watch.get(d.id);
      if (!w) this.watch.set(d.id, { t: g.time, defenders });
      else if (g.time - w.t > 14) {
        if (defenders >= w.defenders - 1) { g.breakLink(me, d.id); this.watch.delete(d.id); } // not gaining: re-plan
        else this.watch.set(d.id, { t: g.time, defenders });
      }
    }

    let actions = this.p.actions;

    // 1) defend
    if (mine.length && this.rand() < this.p.defend) {
      const endangered = mine.filter((t) => threat.get(t.id) < 0).sort((a, b) => this.worth(b) - this.worth(a));
      for (const t of endangered) {
        if (actions <= 0) break;
        const deficit = -threat.get(t.id);
        const o = g.owners[me];
        if (o.reinforces > 0 && deficit > 4 && !t.surge) { g.useReinforce(me, t.id); actions--; continue; }
        if (this.p.shield && o.shields > 0 && deficit > 6 && !t.shield) { g.castShield(me, t.id); actions--; continue; }
        const helpers = sources.filter((h) => h !== t && h.troops - reserveOf(h) > 4 && g.canLink(h, t) &&
          !g.hasLink(me, h.id, t.id) && this.linkCount(h.id) < MAX_LINKS_PER_TOWER)
          .sort((a, b) => dist(a.x, a.y, t.x, t.y) - dist(b.x, b.y, t.x, t.y)).slice(0, 2);
        for (const h of helpers) g.createLink(me, h.id, t.id);
        if (helpers.length) actions--;
      }
    }

    // 1b) keep our bastions manned: an empty bastion stops firing
    if (actions > 0) {
      for (const b of mine.filter((t) => g.isBastion(t) && t.troops < 20)) {
        if (this.myLinks().some((d) => d.tgt === b.id)) continue;
        const h = sources.filter((x) => x.troops - reserveOf(x) > 10 && g.canLink(x, b) && this.linkCount(x.id) < MAX_LINKS_PER_TOWER)
          .sort((p, q) => dist(p.x, p.y, b.x, b.y) - dist(q.x, q.y, b.x, b.y))[0];
        if (h && g.createLink(me, h.id, b.id)) { actions--; break; }
      }
    }

    // 2) tankers
    this.driveTankers(mine, threat);

    // 3) attack / expand
    let tries = 0;
    while (actions > 0 && tries++ < 3 && sources.length) {
      const plan = this.bestAttack(sources, reserveOf, incoming);
      if (!plan) break;
      const dominant = g.strengthOf(me) > 1.8 * Math.max(...Object.values(g.owners).filter((o) => o.id !== me && !o.eliminated).map((o) => g.strengthOf(o.id)), 1);
      if (!dominant && plan.score < 6 && this.rand() < this.p.patience) break; // wait for a better opening
      let made = 0;
      for (const sid of plan.sources) if (g.createLink(me, sid, plan.id, plan.kind)) made++;
      if (!made) break;
      actions--;
    }

    // 3b) power-ups: a short finite run through an active pickup
    if (actions > 0 && sources.length && this.rand() < 0.5) {
      if (this.grabPickup(sources, reserveOf)) actions--;
    }

    // 4) upgrade a safe, well-stocked tower
    if (this.p.upgrade && actions > 0) {
      const cand = mine.filter((t) => g.upgradeCost(t) != null && threat.get(t.id) > 0 &&
        t.troops >= 40 && t.troops - g.upgradeCost(t) >= 20);
      if (cand.length && this.rand() < 0.5) g.upgradeTower(me, cand[0].id);
    }
  }

  worth(t) {
    let v = TOWER_TYPES[t.type].value;
    if (t.core) v += 1.2;
    if (t.protect) v += 1.5;
    if (t.type === 'gateway') v += 0.4;
    return v;
  }

  leader() {
    let best = null, bs = -1;
    for (const o of Object.values(this.g.owners)) {
      if (o.id === this.id || o.eliminated) continue;
      const s = this.g.strengthOf(o.id);
      if (s > bs) { bs = s; best = o.id; }
    }
    return best;
  }

  /** Does the route a→b pass through the firing zone of a bastion that would shoot us? */
  dangerOnRoute(ax, ay, bx, by, exceptId) {
    let n = 0;
    for (const t of this.g.towers) {
      if (!this.g.isBastion(t) || t.id === exceptId || t.owner === this.id) continue;
      if (t.owner !== NEUTRAL_ID && t.troops < 1) continue;
      if (segmentHitsCircle(ax, ay, bx, by, t.x, t.y, BASTION.range * 0.9)) n++;
    }
    return n;
  }

  pathPickupBonus(ax, ay, bx, by) {
    let b = 0;
    for (const e of this.g.pickups) if (e.active && segmentHitsCircle(ax, ay, bx, by, e.x, e.y, 45)) b += 0.5;
    return b;
  }

  grabPickup(sources, reserveOf) {
    const g = this.g, me = this.id;
    let best = null, bd = Infinity;
    for (const e of g.pickups) {
      if (!e.active) continue;
      if (g.soldiers.some((s) => s.owner === me && segmentHitsCircle(s.x, s.y, s.ex, s.ey, e.x, e.y, 30))) continue;
      for (const a of sources) {
        if (a.troops - reserveOf(a) < 3) continue;
        for (const b of g.towers) {
          if (b === a || !g.canLink(a, b) || !segmentHitsCircle(a.x, a.y, b.x, b.y, e.x, e.y, 26)) continue;
          if (this.dangerOnRoute(a.x, a.y, b.x, b.y, b.id)) continue;
          const d = dist(a.x, a.y, e.x, e.y) + (b.owner === me ? 0 : 250);
          if (d < bd) { bd = d; best = { a, b }; }
        }
      }
    }
    if (!best || bd > 900) return false;
    return g.sendCount(me, best.a.id, best.b.id, best.b.owner === me ? 2 : 3) > 0;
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

  bestAttack(sources, reserveOf, incoming) {
    const g = this.g, me = this.id;
    const atk = g.owners[me].mods.attack;
    const speed = SOLDIER_SPEED * g.owners[me].mods.speed;
    const lead = this.leader();
    const options = [];
    const homeGuard = 6 + this.p.reserve * 30;
    const usable = sources.filter((s) => s.troops - Math.max(reserveOf(s), homeGuard * 0.5) >= 4 && this.linkCount(s.id) < MAX_LINKS_PER_TOWER);
    const consider = (target, kind, defenders, def, worth, isNeutral, ownerId) => {
      const routes = usable.filter((s) => g.canLinkPoints(s.x, s.y, target.x, target.y) && !g.hasLink(me, s.id, target.id, kind))
        .sort((a, b) => dist(a.x, a.y, target.x, target.y) - dist(b.x, b.y, target.x, target.y));
      if (!routes.length) return;
      const cd = dist(routes[0].x, routes[0].y, target.x, target.y);
      // what is already flowing there: soldiers on the road + the rate of our existing links
      const existing = this.myLinks().filter((d) => d.tgt === target.id && d.kind === kind);
      const onRoad = g.soldiers.filter((s) => s.alive && s.owner === me && s.tgt === target.id && s.kind === kind).length;
      const rNow = existing.reduce((a, d) => a + g.linkRate(d), 0);
      const prod = kind === 'tower' && target.owner !== NEUTRAL_ID ? g.prodOf(target) * def / atk : 0;
      if (existing.length && rNow > prod * 1.5 + 0.15) return; // our current flow is already winning
      let cost = (defenders * def) / atk + 1 - onRoad; // +1: the garrison must drop BELOW zero to flip
      if (cost <= 0) return;
      // single-file arrival: the target keeps producing while the stream comes in
      const picked = routes.slice(0, 5); // up to 5 towers can pour into one target
      if (prod > 0) {
        const R = rNow + picked.reduce((a, s) => a + speed / (ROUTE_GAP * dist(s.x, s.y, target.x, target.y)), 0);
        if (R <= prod * 1.15) return;
        cost = cost / (1 - prod / R);
      }
      // safety margin grows with the target but is capped, so full (100) towers stay attackable
      const need = Math.max(1, cost) + Math.min(Math.max(1, cost) * this.p.margin, 20) + 2;
      // pick the fewest sources whose stock covers the need
      const chosen = [];
      let sum = 0;
      let rate = rNow;
      for (const s of picked) {
        // enough soldiers in stock AND a combined flow that outpaces the target's production
        if (sum >= need && rate > prod * 1.3) break;
        chosen.push(s.id);
        sum += s.troops - Math.max(reserveOf(s), homeGuard * 0.5);
        rate += speed / (ROUTE_GAP * dist(s.x, s.y, target.x, target.y));
      }
      if (rate <= prod * 1.3) return;
      if (sum < need) return;
      let value = worth * (isNeutral ? this.p.expand : 1);
      if (!isNeutral && ownerId === lead) value *= 1 + this.p.focus;
      if (this.p.coreHunter && target.protect) value *= 2.5;
      // bastion fire zones on the way make an attack costly (unless that bastion is the target)
      const danger = this.dangerOnRoute(routes[0].x, routes[0].y, target.x, target.y, target.id);
      if (danger) value *= 0.35 ** danger;
      value += this.pathPickupBonus(routes[0].x, routes[0].y, target.x, target.y);
      options.push({ id: target.id, kind, sources: chosen, score: (value * 100) / (need + cd / 30) });
    };
    for (const t of g.towers) {
      if (t.owner === me) continue;
      let defenders = t.troops;
      void incoming;
      if (t.owner !== NEUTRAL_ID) defenders = Math.min(g.capOf(t), defenders + g.prodOf(t) * (300 / speed));
      const shield = t.shield ? t.shield.absorb / g.defOf(t) : 0;
      // bastions shoot the stream on its way in: roughly one soldier lost per shot cycle
      const bastionTax = g.isBastion(t) && (t.owner === NEUTRAL_ID || t.troops >= 1) ? 4 : 0;
      consider(t, 'tower', defenders + shield + bastionTax, g.defOf(t), this.worth(t), t.owner === NEUTRAL_ID, t.owner);
    }
    for (const k of g.tankers) {
      if (!k.alive || k.owner === me) continue;
      if (k.owner === NEUTRAL_ID) { consider(k, 'tank', k.crew + 1, 1, 1.5, true, 0); continue; }
      const besiegesUs = k.state === 'siege' && g.towers[k.tgt]?.owner === me;
      const lastAsset = !g.towers.some((t) => t.owner === k.owner);
      consider(k, 'tank', k.hp / 12 + 6, 1, 1.4 + (besiegesUs ? 1.5 : 0) + (lastAsset ? 2 : 0), false, k.owner);
    }
    if (!options.length) return null;
    options.sort((a, b) => b.score - a.score);
    const pick = options.length > 1 && this.rand() < this.p.blunder ? options[1] : options[0];
    return pick;
  }
}

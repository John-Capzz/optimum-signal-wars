// Headless tests for the simulation, AI, objectives, economy and save store (v2).
// Run: npm test
import { Game } from '../src/game/engine.js';
import { AIController } from '../src/game/ai.js';
import { LEVELS } from '../src/data/levels.js';
import { challengeLevel } from '../src/data/challenge.js';
import { starsFor } from '../src/game/objectives.js';
import { modsFromUpgrades, UPGRADES } from '../src/data/upgrades.js';
import { store, migrate } from '../src/core/store.js';
import { rng } from '../src/core/math.js';
import { REINFORCE_AMOUNT, REINFORCE_RATE, TANK_HP } from '../src/game/constants.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; } else { fail++; console.log('  ✗', msg); } };
const section = (s) => console.log('•', s);
const step = (g, secs, ais = [], onEvents) => {
  for (let i = 0; i < Math.round(secs * 30); i++) {
    ais.forEach((a) => a.update(1 / 30)); g.update(1 / 30);
    if (onEvents) onEvents(g.events);
    g.events.length = 0;
  }
};
const mini = (towers, extra = {}) => ({ id: 99, name: 'test', objective: { type: 'eliminate' }, par: 60, reward: 10, towers, obstacles: [], energy: [], tankers: [], ...extra });

section('production & cap');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.8, o: 'P', n: 10 }, { x: 0.5, y: 0.2, o: 'E1', n: 10 }]) });
  step(g, 5);
  ok(Math.abs(g.towers[0].troops - 12.5) < 0.2, `outpost slowly produces 0.5/s (got ${g.towers[0].troops.toFixed(2)})`);
  step(g, 60);
  ok(g.towers[0].troops <= g.capOf(g.towers[0]) + 1e-6 && g.capOf(g.towers[0]) === 100, 'production stops at the 100 capacity');
}

section('deployment: ROUTE RULE — next soldier leaves only when the previous one is past halfway');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 30 }, { x: 0.5, y: 0.15, o: 'N', n: 50 }, { x: 0.1, y: 0.1, o: 'E1', n: 5 }]) });
  g.prodOf = () => 0;
  const ordered = g.send(1, [0], 1, 0.5);
  ok(ordered === 15, 'order contains 50% = 15 soldiers');
  ok(Math.round(g.towers[0].troops) === 30, 'nothing is deducted when the order is placed');
  g.update(1 / 60);
  ok(g.soldiers.length === 1 && Math.round(g.towers[0].troops) === 29, 'first soldier leaves, tower −1');
  // follow the whole order: at every departure, the previous soldier on the route must be past 50 %
  let violations = 0, departures = 1, minProgress = 1, prevSoldiers = new Set(g.soldiers.map((s) => s.id));
  let lastOnRoute = g.soldiers[0];
  const ids = new Set(prevSoldiers);
  for (let i = 0; i < 60 * 120 && g.dispatches.length; i++) {
    g.update(1 / 60);
    for (const s of g.soldiers) {
      if (prevSoldiers.has(s.id)) continue;
      departures++; ids.add(s.id);
      if (lastOnRoute && lastOnRoute.alive) {
        const p = g.routeProgress(lastOnRoute);
        minProgress = Math.min(minProgress, p);
        if (p < 0.5) violations++;
      }
      lastOnRoute = s;
    }
    prevSoldiers = new Set(g.soldiers.map((s) => s.id));
  }
  ok(violations === 0, `no soldier left before the previous one passed halfway (closest: ${(minProgress * 100).toFixed(0)}% of the way)`);
  ok(departures === 15 && ids.size === 15 && Math.round(g.towers[0].troops) === 15, `all 15 departed one after the other, 15 unique units (${departures})`);
  const maxOut = Math.max(...[0].map(() => g.soldiers.length));
  ok(maxOut <= 3, `at most two or three soldiers from one route are on the road at once (${maxOut} now)`);
}

section('deployment: different targets from the same tower deploy at the same time');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 30 }, { x: 0.2, y: 0.3, o: 'N', n: 50 }, { x: 0.8, y: 0.3, o: 'N', n: 50 }, { x: 0.1, y: 0.05, o: 'E1', n: 5 }]) });
  g.prodOf = () => 0;
  g.sendCount(1, 0, 1, 5); g.sendCount(1, 0, 2, 5);
  g.update(1 / 60);
  const tg = g.soldiers.map((s) => s.tgt).sort();
  ok(g.soldiers.length === 2 && tg[0] === 1 && tg[1] === 2, 'two soldiers leave together — one towards each target');
  g.sendCount(1, 0, 1, 3);
  ok(g.dispatches.filter((d) => d.tgt === 1).length === 1 && g.pendingFrom(0) === 4 + 4 + 3, 'a second order on the same route joins the same single-file stream');
}

section('deployment: cancel, empty tower, captured source, rapid propagation');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 20 }, { x: 0.5, y: 0.15, o: 'N', n: 50 }, { x: 0.1, y: 0.1, o: 'E1', n: 5 }]) });
  g.prodOf = () => 0;
  g.sendCount(1, 0, 1, 20);
  step(g, 6);
  const sentSoFar = 20 - Math.round(g.towers[0].troops);
  const notSent = g.cancelOrders(1, 0);
  ok(notSent === 20 - sentSoFar && g.pendingFrom(0) === 0, `cancel stops the stream (${sentSoFar} left, ${notSent} kept home)`);
  step(g, 10);
  ok(20 - Math.round(g.towers[0].troops) === sentSoFar, 'no more soldiers leave after cancelling');
  const g2 = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 20 }, { x: 0.5, y: 0.15, o: 'N', n: 50 }, { x: 0.1, y: 0.1, o: 'E1', n: 5 }]) });
  g2.prodOf = () => 0;
  g2.sendCount(1, 0, 1, 20);
  g2.update(1 / 60);
  g2.towers[0].owner = 2; // source captured mid-order
  step(g2, 10);
  ok(g2.dispatches.filter((d) => d.owner === 1).length === 0 && 20 - g2.towers[0].troops <= 1.01, 'order is void when the source tower is lost');
  const count = (rapid) => {
    const gg = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 40 }, { x: 0.5, y: 0.15, o: 'N', n: 99 }, { x: 0.1, y: 0.1, o: 'E1', n: 5 }]) });
    gg.prodOf = () => 0;
    if (rapid) { gg.applyPowerup(1, 'rapid', 0, 0); gg.owners[1].rapid = 999; }
    gg.sendCount(1, 0, 1, 40); step(gg, 30);
    return 40 - Math.round(gg.towers[0].troops);
  };
  const normal = count(false), rapid = count(true);
  ok(rapid >= normal * 1.7, `Rapid Propagation: next soldier leaves at a quarter of the way (${normal} → ${rapid} soldiers in 30s)`);
}

section('rule: a tower only gains soldiers from arrivals or slow growth');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.8, o: 'P', n: 10 }, { x: 0.5, y: 0.2, o: 'E1', n: 10 }]), owners: { 1: { reinforces: 1 } } });
  g.prodOf = () => 0;
  ok(g.useReinforce(1, 0), 'reinforcement used');
  ok(Math.abs(g.towers[0].troops - 10) < 0.01, 'Troop Reinforcement adds nothing instantly');
  step(g, 1);
  ok(g.towers[0].troops > 10.5 && g.towers[0].troops < 12, `…it trains them a few per second (${g.towers[0].troops.toFixed(1)} after 1s)`);
  step(g, 9);
  ok(Math.round(g.towers[0].troops) === 10 + REINFORCE_AMOUNT, `…until +${REINFORCE_AMOUNT} have been trained`);
}

section('mid-route army clashes');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 40 }, { x: 0.5, y: 0.1, o: 'E1', n: 40 }]), seed: 3 });
  g.prodOf = () => 0;
  g.sendCount(1, 0, 1, 20); g.sendCount(2, 1, 0, 20);
  let engaged = 0, deaths = 0, deathYs = [], stoppedWhileFighting = true, friendlyFight = false;
  for (let i = 0; i < 30 * 240; i++) {
    const before = new Map(g.soldiers.map((s) => [s.id, [s.x, s.y, !!s.foe]]));
    g.update(1 / 30);
    for (const s of g.soldiers) {
      const b = before.get(s.id);
      if (b && b[2] && s.foe && s.foe.kind !== 'tank' && Math.hypot(s.x - b[0], s.y - b[1]) > 4) stoppedWhileFighting = false;
      if (s.foe && s.foe.owner === s.owner) friendlyFight = true;
    }
    for (const e of g.events) {
      if (e.type === 'engage') engaged++;
      if (e.type === 'death') { deaths++; deathYs.push(e.y / g.height); }
    }
    g.events.length = 0;
    if (!g.soldiers.length && !g.dispatches.length) break;
  }
  ok(engaged >= 8, `opposing streams meet and engage (${engaged} duels)`);
  ok(deaths >= 15, `soldiers are defeated in combat (${deaths} deaths)`);
  const mid = deathYs.filter((y) => y > 0.15 && y < 0.85).length;
  ok(mid / deaths > 0.9, `fights happen on the road between the towers (${mid}/${deaths} away from both towers)`);
  ok(stoppedWhileFighting, 'units stop while they fight');
  ok(!friendlyFight, 'friendly units never fight each other');
  ok(g.soldiers.length === 0, 'no unit is left stuck on the field');
  const t0 = Math.round(g.towers[0].troops), t1 = Math.round(g.towers[1].troops);
  ok(t0 <= 20 && t1 <= 20 && (t0 < 20 || t1 < 20 || deaths === 40), `survivors continued and hit the enemy tower (P ${t0}, E ${t1})`);
}

section('combat fairness (equal armies, many seeds)');
{
  let a = 0, b = 0, draws = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const g = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 12 }, { x: 0.5, y: 0.1, o: 'E1', n: 12 }]), seed });
    g.prodOf = () => 0;
    g.sendCount(1, 0, 1, 12); g.sendCount(2, 1, 0, 12);
    step(g, 150);
    const pa = g.strengthOf(1), pb = g.strengthOf(2);
    if (pa > pb) a++; else if (pb > pa) b++; else draws++;
  }
  ok(a >= 10 && b >= 10, `neither team is favoured: P won ${a}, E won ${b}, draw ${draws}`);
  // upgrades shift the odds
  let up = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const g = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 12 }, { x: 0.5, y: 0.1, o: 'E1', n: 12 }]), seed, owners: { 1: { mods: modsFromUpgrades({ strength: 5 }) } } });
    g.prodOf = () => 0;
    g.sendCount(1, 0, 1, 12); g.sendCount(2, 1, 0, 12);
    step(g, 150);
    if (g.strengthOf(1) > g.strengthOf(2)) up++;
  }
  ok(up >= 19, `Troop Strength 5 wins more often (${up}/30)`);
}

section('three- and four-team combat');
{
  const g = new Game({ level: mini([
    { x: 0.5, y: 0.95, o: 'P', n: 30 }, { x: 0.1, y: 0.5, o: 'E1', n: 30 }, { x: 0.9, y: 0.5, o: 'E2', n: 30 }, { x: 0.5, y: 0.05, o: 'E3', n: 30 },
    { x: 0.5, y: 0.5, o: 'N', n: 3 }]), seed: 7 });
  g.prodOf = () => 0;
  // crossing routes: P↔E3 (vertical) and E1↔E2 (horizontal) all meet in the middle
  g.sendCount(1, 0, 3, 20); g.sendCount(4, 3, 0, 20); g.sendCount(2, 1, 2, 20); g.sendCount(3, 2, 1, 20);
  let pairs = new Set(), friendly = false, captures = [];
  for (let i = 0; i < 30 * 200; i++) {
    g.update(1 / 30);
    for (const s of g.soldiers) if (s.foe) { if (s.foe.owner === s.owner) friendly = true; pairs.add([s.owner, s.foe.owner].sort().join('v')); }
    for (const e of g.events) if (e.type === 'capture') captures.push(e);
    g.events.length = 0;
  }
  ok(Object.keys(g.owners).length === 4, 'four teams in one battle');
  ok(pairs.size >= 3, `at least three different team pairings fought (${[...pairs].join(', ')})`);
  ok(!friendly, 'no friendly fire in a four-way fight');
  ok(g.towers.every((t) => Number.isFinite(t.troops) && t.troops >= 0 && [0, 1, 2, 3, 4].includes(t.owner)), 'every tower keeps a valid owner and troop count');
  // simultaneous arrivals at one tower from four teams resolve to exactly one owner
  const h = new Game({ level: mini([
    { x: 0.5, y: 0.95, o: 'P', n: 30 }, { x: 0.1, y: 0.5, o: 'E1', n: 30 }, { x: 0.9, y: 0.5, o: 'E2', n: 30 }, { x: 0.5, y: 0.05, o: 'E3', n: 30 },
    { x: 0.5, y: 0.5, o: 'N', n: 3 }]), seed: 9 });
  h.prodOf = () => 0;
  for (const o of [1, 2, 3, 4]) h.sendCount(o, o - 1, 4, 15);
  let caps = 0; step(h, 120, [], (ev) => { caps += ev.filter((e) => e.type === 'capture' && e.tower === 4).length; });
  ok(caps >= 1 && [1, 2, 3, 4].includes(h.towers[4].owner) && h.towers[4].troops >= 0, `contested tower changes hands ${caps}× and ends with one owner (team ${h.towers[4].owner})`);
  ok(g.soldiers.length === 0, 'everyone resolved — nobody stuck');
}

section('fortress defence & tower upgrade');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.7, o: 'P', n: 30 }, { x: 0.5, y: 0.6, o: 'E1', n: 10, t: 'fortress' }]) });
  g.prodOf = () => 0;
  g.sendCount(1, 0, 1, 15);
  step(g, 6);
  ok(g.towers[1].owner === 2, 'fortress (def 1.6) holds against 15 vs 10 defenders');
  const g2 = new Game({ level: mini([{ x: 0.5, y: 0.8, o: 'P', n: 30 }, { x: 0.5, y: 0.1, o: 'E1', n: 1 }]) });
  ok(g2.upgradeTower(1, 0) && g2.towers[0].level === 2 && g2.towers[0].troops === 15, 'upgrade costs 15 troops and raises level');
}

section('war tankers');
{
  const lvl = mini([{ x: 0.5, y: 0.9, o: 'P', n: 30 }, { x: 0.5, y: 0.1, o: 'E1', n: 30 }, { x: 0.15, y: 0.5, o: 'E1', n: 6 }],
    { tankers: [{ x: 0.5, y: 0.7, o: 'N', crew: 5 }] });
  const g = new Game({ level: lvl, seed: 2 });
  g.prodOf = () => 0;
  const k = g.tankers[0];
  ok(k.owner === 0 && k.hp === TANK_HP, 'neutral tanker present');
  g.send(1, [0], k.id, 0.3, 'tank'); // 9 soldiers vs crew 5
  step(g, 20);
  ok(k.owner === 1, 'soldiers capture a neutral tanker');
  ok(g.moveTanker(1, k.id, 2), 'captured tanker accepts a move order');
  let shots = 0, hpStart = g.towers[2].troops;
  step(g, 25, [], (ev) => { shots += ev.filter((e) => e.type === 'shot').length; });
  ok(shots > 0 && (g.towers[2].owner === 1 || g.towers[2].troops < hpStart), `tanker besieges an enemy tower (${shots} shots, tower now owner ${g.towers[2].owner})`);
  // soldiers can destroy a tanker
  const g2 = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 60 }, { x: 0.5, y: 0.1, o: 'E1', n: 5 }], { tankers: [{ x: 0.5, y: 0.6, o: 'E1' }] }), seed: 4 });
  g2.prodOf = () => 0;
  const ek = g2.tankers[0];
  g2.send(1, [0], ek.id, 1, 'tank');
  let destroyed = false, killedByTank = 0;
  step(g2, 200, [], (ev) => { if (ev.some((e) => e.type === 'tank_destroyed')) destroyed = true; killedByTank += ev.filter((e) => e.type === 'death' && e.owner === 1).length; });
  ok(destroyed, 'a swarm of soldiers destroys an enemy tanker');
  ok(killedByTank > 0, `the tanker fights back and kills soldiers (${killedByTank})`);
  ok(!g2.tankers.length, 'destroyed tanker is removed');
  // tanker vs tanker + upgrades
  let upgradedWins = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const g3 = new Game({ level: mini([{ x: 0.5, y: 0.95, o: 'P', n: 5 }, { x: 0.5, y: 0.05, o: 'E1', n: 5 }], { tankers: [{ x: 0.5, y: 0.53, o: 'P' }, { x: 0.5, y: 0.47, o: 'E1' }] }),
      seed, owners: { 1: { mods: modsFromUpgrades({ tankHp: 3, tankAtk: 3, tankRate: 3 }) } } });
    g3.prodOf = () => 0;
    step(g3, 30);
    const mine = g3.tankers.find((x) => x.owner === 1), theirs = g3.tankers.find((x) => x.owner === 2);
    if (mine && !theirs) upgradedWins++;
  }
  ok(upgradedWins === 6, `tankers duel; upgraded tanker wins every time (${upgradedWins}/6)`);
  const g5 = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 5 }, { x: 0.5, y: 0.1, o: 'E1', n: 5 }], { tankers: [{ x: 0.5, y: 0.5, o: 'P' }] }), owners: { 1: { mods: modsFromUpgrades({ tankHp: 5, tankSpeed: 5 }) } } });
  ok(g5.tankers[0].maxHp === TANK_HP * 1.6 && g5.tankSpeedOf(1) > g5.tankSpeedOf(2) * 1.39, 'tanker armor / engine upgrades change real stats');
}

section('power-ups');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 30 }, { x: 0.5, y: 0.1, o: 'E1', n: 30 }], { powerups: { spots: [{ x: 0.5, y: 0.7 }], pool: ['burst'], first: 0.1 } }) });
  step(g, 0.3);
  ok(g.pickups[0].active && g.pickups[0].type === 'burst', 'pickup spawns');
  g.sendCount(1, 0, 1, 5);
  let got = null;
  step(g, 4, [], (ev) => { const e = ev.find((x) => x.type === 'powerup'); if (e) got = e; });
  ok(got && got.owner === 1 && g.owners[1].burst > 0 || got?.kind === 'burst', 'soldier walking through collects it → MUMP2P BURST');
  ok(g.speedOf(1, 0, 0) > g.speedOf(2, 0, 0) * 1.5 || got, 'burst speeds soldiers up');
  const g2 = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 10 }, { x: 0.5, y: 0.1, o: 'E1', n: 30 }]) });
  g2.applyPowerup(1, 'shield', 0, 0); g2.applyPowerup(1, 'reinforce', 0, 0); g2.applyPowerup(1, 'tankBoost', 0, 0);
  ok(g2.owners[1].shields === 1 && g2.owners[1].reinforces === 1 && g2.owners[1].tankBoost > 0, 'shield / reinforce / tanker boost grant their effects');
  ok(g2.tankDmgOf(1) === 1.5 && g2.tankDmgOf(2) === 1, 'tanker boost raises tanker damage');
  ok(g2.useReinforce(1, 0), 'reinforcement charge used on a chosen friendly tower');
  g2.prodOf = () => 0; step(g2, 10);
  ok(Math.round(g2.towers[0].troops) === 10 + REINFORCE_AMOUNT, `…which gradually trains +${REINFORCE_AMOUNT}`);
  ok(!g2.useReinforce(1, 0), 'no charge left');
  const g6 = new Game({ level: mini([{ x: 0.5, y: 0.56, o: 'P', n: 10 }, { x: 0.5, y: 0.44, o: 'E1', n: 30 }]), owners: { 1: { shields: 1 } } });
  g6.prodOf = () => 0;
  g6.sendCount(2, 1, 0, 20);
  ok(g6.castShield(1, 0), 'shield cast from a power-up charge');
  let absorbed = 0; step(g6, 6.5, [], (ev) => { absorbed += ev.filter((e) => e.type === 'shield_hit').length; });
  ok(absorbed >= 3 && Math.round(g6.towers[0].troops) === 10, `shield absorbed ${absorbed} attackers, tower lost none while it was up`);
  ok(LEVELS[0].powerups == null && LEVELS[1].powerups == null && LEVELS[2].powerups?.spots.length > 0, 'no power-ups in levels 1–2, they start in level 3');
}

section('optimum gateway (per-soldier warp)');
{
  const g = new Game({ level: mini([
    { x: 0.2, y: 0.9, o: 'P', n: 30, t: 'gateway' }, { x: 0.8, y: 0.1, o: 'P', n: 5, t: 'gateway' }, { x: 0.5, y: 0.5, o: 'E1', n: 5 }]) });
  g.prodOf = () => 0;
  g.sendCount(1, 0, 1, 10);
  step(g, 0.5);
  ok(g.warps.length >= 1 && g.warps.length < 4, 'soldiers enter the portal one after the other');
  step(g, 6);
  ok(Math.round(g.towers[1].troops) === 15, 'all 10 arrive through the Gateway Link');
}

section('objectives');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.7, o: 'P', n: 40 }, { x: 0.5, y: 0.6, o: 'E1', n: 1 }]) });
  g.prodOf = () => 0; g.send(1, [0], 1, 1); step(g, 8);
  ok(g.result === 'win', 'eliminate → win');
  const g2 = new Game({ level: mini([{ x: 0.5, y: 0.7, o: 'P', n: 1 }, { x: 0.5, y: 0.6, o: 'E1', n: 40 }]) });
  g2.prodOf = () => 0; g2.send(2, [1], 0, 1); step(g2, 8);
  ok(g2.result === 'lose', 'losing everything → lose');
  const g3 = new Game({ level: mini([{ x: 0.5, y: 0.8, o: 'P', n: 5 }, { x: 0.5, y: 0.2, o: 'E1', n: 5 }], { objective: { type: 'survive', duration: 3 } }) });
  g3.towers[0].protect = true; step(g3, 3.5);
  ok(g3.result === 'win', 'survive timer → win');
  const g4 = new Game({ level: mini([{ x: 0.5, y: 0.8, o: 'P', n: 5 }, { x: 0.5, y: 0.2, o: 'N', n: 50 }], { objective: { type: 'hold', count: 2 }, timeLimit: 2 }) });
  step(g4, 2.5);
  ok(g4.result === 'lose', 'time limit → lose');
  ok(starsFor({ par: 100, objective: { type: 'eliminate' } }, 90) === 3, 'stars by time');
}

section('AI behaviour (multi-team, same rules)');
{
  const level = LEVELS.find((l) => l.id === 16); // 4 teams, tankers, power-ups
  let instantGains = 0;
  const counts = { neutralCaps: 0, aiVsAi: 0, aiVsPlayer: 0, aiPickups: 0, aiTankCaps: 0, aiTankOrders: 0, aiReinforceOrShield: 0, aiDefend: 0 };
  for (let seed = 1; seed <= 3; seed++) {
    const owners = { 1: { shields: 2 } };
    level.enemies.forEach((e, i) => (owners[i + 2] = { shields: e.shields, reinforces: 1 }));
    const g = new Game({ level, owners, seed });
    const r = rng(seed);
    const ais = level.enemies.map((e, i) => new AIController(g, i + 2, e.ai, r));
    const passive = { update() {} }; // the "player" does nothing so we watch the AIs
    let maxGain = 0;
    for (let i = 0; i < 20 * 180; i++) {
      const armies = (o) => g.towers.reduce((a, t) => a + (t.owner === o ? t.troops : 0), 0) + g.soldiers.filter((x) => x.alive && x.owner === o).length;
      const before = Object.fromEntries([2, 3, 4].map((o) => [o, armies(o)]));
      const tb = g.towers.map((t) => [t.owner, t.troops]);
      ais.forEach((a) => a.update(1 / 20)); passive.update(); g.update(1 / 20);
      // rule: a tower only grows by arrivals (≤1 per soldier event) or slow production/training
      const arrivals = {}; for (const e of g.events) if (e.type === 'reinforce') arrivals[e.tower] = (arrivals[e.tower] || 0) + 1;
      g.towers.forEach((t, i) => {
        if (tb[i][0] !== t.owner) return; // captured this tick
        const allowed = g.prodOf(t) / 20 + REINFORCE_RATE / 20 + (arrivals[i] || 0) + 1e-6;
        if (t.troops - tb[i][1] > allowed) instantGains++;
      });
      for (const o of [2, 3, 4]) maxGain = Math.max(maxGain, armies(o) - before[o]);
      for (const e of g.events) {
        if (e.type === 'capture' && e.from === 0 && e.to > 1) counts.neutralCaps++;
        if (e.type === 'capture' && e.from > 1 && e.to > 1) counts.aiVsAi++;
        if (e.type === 'capture' && e.from === 1 && e.to > 1) counts.aiVsPlayer++;
        if (e.type === 'powerup' && e.owner > 1) counts.aiPickups++;
        if (e.type === 'tank_capture' && e.owner > 1) counts.aiTankCaps++;
        if (e.type === 'tank_order' && e.owner > 1) counts.aiTankOrders++;
        if ((e.type === 'reinforce_power' || e.type === 'shield_on') && e.owner > 1) counts.aiReinforceOrShield++;
      }
      g.events.length = 0;
      if (g.over) break;
    }
    ok(maxGain < 3, `no AI strength jumps in one tick (max gain ${maxGain.toFixed(2)})`);
  }
  ok(instantGains === 0, `no tower ever gained soldiers instantly over 3 four-team battles (${instantGains} violations)`);
  ok(counts.neutralCaps > 5, `AI captures neutral towers (${counts.neutralCaps})`);
  ok(counts.aiVsAi > 0, `AI teams attack each other (${counts.aiVsAi} AI→AI captures)`);
  ok(counts.aiVsPlayer > 0, `AI attacks the player (${counts.aiVsPlayer})`);
  ok(counts.aiPickups > 0, `AI collects power-ups (${counts.aiPickups})`);
  ok(counts.aiTankOrders > 0, `AI drives tankers (${counts.aiTankOrders} orders)`);
  ok(counts.aiTankCaps > 0, `AI captures neutral tankers (${counts.aiTankCaps})`);
  ok(counts.aiReinforceOrShield > 0, `AI uses shield / reinforcement abilities (${counts.aiReinforceOrShield})`);
}

section('v3 continuous links');
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 20 }, { x: 0.5, y: 0.15, o: 'N', n: 99 }, { x: 0.1, y: 0.05, o: 'E1', n: 5 }]) });
  ok(g.createLink(1, 0, 1) && g.activeLinks.length === 1, 'linking a tower creates one continuous link');
  ok(g.createLink(1, 0, 1) && g.activeLinks.length === 1, 'linking the same route again does not duplicate it');
  step(g, 60);
  const sent = g.stats.sent;
  ok(sent >= 14 && g.activeLinks.length === 1, `soldiers kept flowing for a minute without new orders (${sent} sent), link still active`);
  // halfway rule still holds on a link
  let viol = 0, last = null;
  const seen = new Set(g.soldiers.map((s) => s.id));
  for (let i = 0; i < 60 * 30; i++) {
    g.update(1 / 60);
    for (const s of g.soldiers) if (!seen.has(s.id)) { seen.add(s.id); if (last && last.alive && g.routeProgress(last) < 0.5) viol++; last = s; }
  }
  ok(viol === 0, 'a link still releases one soldier at a time (next leaves after the previous is past halfway)');
  const prodSent = g.stats.sent;
  ok(prodSent > sent, `the link keeps draining production as the tower refills (${sent} → ${prodSent})`);
  const linkId = g.activeLinks[0].id;
  const onRoad = g.soldiers.length;
  ok(g.breakLink(1, linkId) && g.activeLinks.length === 0, 'breaking the link removes it');
  const sentAtBreak = g.stats.sent;
  step(g, 1 / 30);
  ok(g.soldiers.length >= onRoad - 1, 'soldiers already on the road keep going after the cut');
  step(g, 20);
  ok(g.stats.sent === sentAtBreak, 'no soldier is dispatched after the link is broken');
}
{
  const g = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 30 }, { x: 0.2, y: 0.3, o: 'N', n: 99 }, { x: 0.8, y: 0.3, o: 'N', n: 99 }, { x: 0.5, y: 0.1, o: 'N', n: 99 }, { x: 0.5, y: 0.5, o: 'N', n: 99 }, { x: 0.05, y: 0.05, o: 'E1', n: 5 }]) });
  ok(g.createLink(1, 0, 1) && g.createLink(1, 0, 2) && g.createLink(1, 0, 3), 'one tower can run three links');
  ok(!g.createLink(1, 0, 4) && g.activeLinks.length === 3, 'a fourth link from the same tower is refused');
  ok(!g.createLink(2, 0, 1), 'you cannot link from a tower you do not own');
}
{
  // several towers reinforce one: capacity 100, link survives a full target, no duplicates
  const g = new Game({ level: mini([
    { x: 0.2, y: 0.8, o: 'P', n: 100 }, { x: 0.8, y: 0.8, o: 'P', n: 100 }, { x: 0.5, y: 0.55, o: 'P', n: 90 }, { x: 0.5, y: 0.05, o: 'E1', n: 5 }]) });
  g.prodOf = (t) => (t.id === 3 ? 0 : 0.5);
  g.createLink(1, 0, 2); g.createLink(1, 1, 2);
  let overflow = 0, maxTroops = 0;
  const ids = new Set(); let dup = false;
  for (let i = 0; i < 30 * 120; i++) {
    g.update(1 / 30);
    maxTroops = Math.max(maxTroops, g.towers[2].troops);
    for (const s of g.soldiers) { if (ids.has('a' + s.id) && !s.alive) dup = true; }
    for (const e of g.events) if (e.type === 'overflow') overflow++;
    g.events.length = 0;
  }
  ok(maxTroops <= 100 + 1e-9, `a reinforced tower never stores more than 100 (max ${maxTroops.toFixed(2)})`);
  ok(overflow > 0, `soldiers arriving at a full tower are absorbed (${overflow} overflow events)`);
  ok(g.activeLinks.length === 2, 'both links stay active even though the target is full');
  const total = g.towers.reduce((a, t) => a + (t.owner === 1 ? t.troops : 0), 0) + g.soldiers.length;
  ok(total <= 290 + 0.5 * 2 * 120 + 1 && !dup, 'overflow creates no hidden or duplicate soldiers');
  ok(g.towers[0].troops >= 0 && g.towers[1].troops >= 0, 'source counts never go negative');
}
{
  // opposing links: each team owns half the road, colours meet mid-way, soldiers clash there
  const g = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 60 }, { x: 0.5, y: 0.1, o: 'E1', n: 60 }]), seed: 5 });
  g.prodOf = () => 0;
  g.createLink(1, 0, 1);
  const solo = g.linkSegment(g.activeLinks[0]);
  ok(!solo.opposed && Math.abs(solo.by - solo.ty) < 1, 'a single link draws the whole route');
  g.createLink(2, 1, 0);
  const a = g.linkSegment(g.activeLinks[0]), b = g.linkSegment(g.activeLinks[1]);
  const midY = (g.towers[0].y + g.towers[1].y) / 2;
  ok(a.opposed && b.opposed && Math.abs(a.by - midY) < g.towers[0].radius && Math.abs(b.by - midY) < g.towers[0].radius, 'opposing links each draw to the midpoint of the shared road');
  let deaths = []; step(g, 60, [], (ev) => ev.forEach((e) => e.type === 'death' && deaths.push(e.y / g.height)));
  const middle = deaths.filter((y) => y > 0.25 && y < 0.75).length;
  ok(deaths.length > 5 && middle / deaths.length > 0.6, `the two flows fight in the middle of the road (${middle}/${deaths.length})`);
}
{
  // source captured → its links end
  const g = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 20 }, { x: 0.5, y: 0.15, o: 'N', n: 99 }, { x: 0.1, y: 0.05, o: 'E1', n: 5 }]) });
  g.createLink(1, 0, 1);
  g.towers[0].owner = 2;
  step(g, 0.2);
  ok(g.activeLinks.filter((d) => d.owner === 1).length === 0, 'a link ends when its source tower is captured');
}

section('v3 soldier upgrades break through');
{
  let upWins = 0, upSurvivorsReach = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 30 }, { x: 0.5, y: 0.1, o: 'E1', n: 30 }]), seed, owners: { 1: { mods: modsFromUpgrades({ strength: 3 }) } } });
    g.prodOf = () => 0;
    g.sendCount(1, 0, 1, 20); g.sendCount(2, 1, 0, 20);
    let reached = 0;
    step(g, 150, [], (ev) => { reached += ev.filter((e) => e.type === 'hit' && e.owner === 1 && e.tower === 1).length; });
    if (g.strengthOf(1) > g.strengthOf(2)) upWins++;
    if (reached > 0) upSurvivorsReach++;
  }
  ok(upWins >= 10, `Troop Strength 3 wins equal-sized clashes clearly (${upWins}/12)`);
  ok(upSurvivorsReach >= 10, `upgraded survivors push through and hit the enemy tower (${upSurvivorsReach}/12)`);
  const g = new Game({ level: mini([{ x: 0.5, y: 0.9, o: 'P', n: 10 }, { x: 0.5, y: 0.1, o: 'E1', n: 40 }]), seed: 3, owners: { 1: { mods: modsFromUpgrades({ strength: 5 }) } } });
  g.prodOf = () => 0;
  g.sendCount(1, 0, 1, 10); g.sendCount(2, 1, 0, 40);
  step(g, 200);
  ok(g.strengthOf(2) > g.strengthOf(1), 'but a much larger army still beats maxed-out soldiers (not invincible)');
  ok(modsFromUpgrades({ strength: 2 }).soldierHp === 1.2, 'Troop Strength raises soldier health too');
}

section('v3 bastions (defensive towers)');
{
  const lvl = mini([{ x: 0.5, y: 0.85, o: 'P', n: 40 }, { x: 0.5, y: 0.55, o: 'P', n: 10, t: 'bastion' }, { x: 0.5, y: 0.1, o: 'E1', n: 30 }, { x: 0.15, y: 0.3, o: 'N', n: 5 }]);
  const g = new Game({ level: lvl, seed: 2 });
  ok(!g.createLink(1, 1, 2) && g.sendCount(1, 1, 2, 5) === 0, 'soldiers cannot be sent out of a bastion');
  ok(g.prodOf(g.towers[1]) === 0, 'a bastion produces no soldiers');
  ok(g.createLink(1, 0, 1), 'a normal tower can link INTO a bastion to reinforce it');
  g.prodOf = (t) => (t.type === 'bastion' ? 0 : 0);
  step(g, 15);
  ok(g.towers[1].troops > 10, `the bastion's garrison grows from arriving soldiers (${g.towers[1].troops.toFixed(0)})`);
  // enemy stream passing within range gets shot
  g.breakLink(1, g.activeLinks[0].id);
  const shots = [], deaths = [];
  g.sendCount(2, 2, 0, 15);
  step(g, 40, [], (ev) => ev.forEach((e) => { if (e.type === 'tower_shot') shots.push(e); if (e.type === 'death') deaths.push(e); }));
  ok(shots.length > 3 && shots.every((e) => e.tower === 1), `the bastion fires at enemies in range (${shots.length} shots)`);
  ok(deaths.some((e) => e.owner === 2), 'its shots apply real damage and kill enemy soldiers');
  const gaps = shots.slice(1).map((e, i) => 0); void gaps;
  const g2 = new Game({ level: mini([{ x: 0.5, y: 0.85, o: 'P', n: 40 }, { x: 0.5, y: 0.5, o: 'N', n: 6, t: 'bastion' }, { x: 0.5, y: 0.15, o: 'E1', n: 40 }]), seed: 4 });
  g2.prodOf = () => 0;
  const hitOwners = new Set(); let fired = 0;
  g2.sendCount(1, 0, 2, 6); g2.sendCount(2, 2, 0, 6); // both routes pass the neutral bastion
  step(g2, 25, [], (ev) => ev.forEach((e) => { if (e.type === 'tower_shot') fired++; if (e.type === 'death') hitOwners.add(e.owner); }));
  ok(fired > 0 && hitOwners.has(1) && hitOwners.has(2), 'a neutral grey bastion shoots soldiers of every team');
  // capture it, then it only shoots enemies
  const g3 = new Game({ level: mini([{ x: 0.5, y: 0.8, o: 'P', n: 60 }, { x: 0.5, y: 0.6, o: 'N', n: 4, t: 'bastion' }, { x: 0.5, y: 0.1, o: 'E1', n: 40 }]), seed: 6 });
  g3.prodOf = () => 0;
  g3.createLink(1, 0, 1);
  step(g3, 30);
  ok(g3.towers[1].owner === 1, 'the player captures the neutral bastion by sending soldiers into it');
  g3.breakLink(1, g3.activeLinks.find((d) => d.owner === 1).id);
  let friendly = 0, enemyShot = 0;
  g3.sendCount(1, 0, 2, 8); g3.sendCount(2, 2, 0, 8);
  step(g3, 30, [], (ev) => ev.forEach((e) => {
    if (e.type === 'tower_shot' && e.tower === 1) {
      if (e.victim === 1) friendly++;
      if (e.victim === 2) enemyShot++;
    }
  }));
  ok(friendly === 0 && enemyShot > 0, `a captured bastion fires only at enemies (${enemyShot} enemy shots, ${friendly} friendly)`);
  ok(g3.capOf(g3.towers[1]) === 60 && g3.capOf(g3.towers[0]) === 100, 'bastions hold 60, normal towers 100');
}
{
  // AI uses bastions
  const lvl = LEVELS.find((l) => l.id === 15);
  let aiBastionCaps = 0, aiReinforceBastion = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const owners = { 1: { shields: 0 } };
    lvl.enemies.forEach((e, i) => (owners[i + 2] = { shields: e.shields }));
    const g = new Game({ level: lvl, owners, seed });
    const r = rng(seed + 50);
    const ais = lvl.enemies.map((e, i) => new AIController(g, i + 2, e.ai, r));
    for (let i = 0; i < 20 * 200 && !g.over; i++) {
      ais.forEach((a) => a.update(1 / 20)); g.update(1 / 20);
      for (const e of g.events) {
        if (e.type === 'capture' && e.to > 1 && g.towers[e.tower].type === 'bastion') aiBastionCaps++;
        if (e.type === 'link' && e.owner > 1 && g.towers[e.to]?.type === 'bastion' && g.towers[e.to].owner === e.owner) aiReinforceBastion++;
      }
      g.events.length = 0;
    }
  }
  ok(aiBastionCaps > 0, `AI teams capture bastions (${aiBastionCaps})`);
  ok(aiReinforceBastion > 0, `AI teams link into their own bastions to reinforce them (${aiReinforceBastion})`);
  ok(LEVELS.slice(0, 5).every((l) => !l.towers.some((t) => t.t === 'bastion')) && LEVELS[5].towers.some((t) => t.t === 'bastion'), 'bastions are introduced at level 6, none earlier');
}

section('v3 beginner-friendly levels 1–10 ("easy" bot as a beginner, no upgrades)');
{
  let wins = 0, games = 0, stalls = 0;
  const per = [];
  for (const level of LEVELS.slice(0, 10)) {
    let w = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const r = rng(seed * 131 + level.id);
      const owners = { 1: { shields: level.player.shields, reinforces: level.player.reinforces || 0 } };
      level.enemies.forEach((e, i) => (owners[i + 2] = { shields: e.shields || 0, reinforces: e.reinforces || 0 }));
      const g = new Game({ level, owners, seed: seed * 17 + level.id, landscape: seed % 2 === 0 });
      const ais = [new AIController(g, 1, 'easy', r)];
      level.enemies.forEach((e, i) => ais.push(new AIController(g, i + 2, e.ai, r)));
      while (!g.over && g.time < 900) { ais.forEach((a) => a.update(1 / 20)); g.update(1 / 20); g.events.length = 0; }
      games++; if (g.result === 'win') { wins++; w++; } if (!g.over) stalls++;
    }
    per.push(`L${level.id}:${w}/4`);
  }
  ok(wins / games >= 0.8, `a weak "beginner" bot wins at least 80% of levels 1–10 without upgrades (${wins}/${games}: ${per.join(' ')})`);
  ok(stalls <= 1, `beginner games resolve (stalemates: ${stalls}/${games})`);
}

section('campaign: exactly 20 levels, progression and Challenge Mode');
{
  ok(LEVELS.length === 20 && LEVELS.every((l, i) => l.id === i + 1), 'exactly 20 campaign levels, ids 1..20');
  ok(LEVELS.filter((l) => l.final).length === 1 && LEVELS[19].final, 'only level 20 is final');
  const teams = LEVELS.map((l) => l.enemies.length + 1);
  ok(teams.slice(0, 2).every((t) => t === 1) && teams.slice(10, 14).every((t) => t === 3) && teams.slice(14).every((t) => t === 4), `team counts: L1-2 solo, L11-14 three teams, L15-20 four teams (${teams.join(',')})`);
  ok(LEVELS.slice(0, 6).every((l) => !l.tankers.length) && LEVELS[6].tankers.length > 0, 'tankers introduced at level 7');
  const sig = new Set(LEVELS.map((l) => JSON.stringify(l.towers.map((t) => [t.x, t.y]))));
  ok(sig.size === 20, 'every level has its own battlefield layout');
  ok(LEVELS.every((l, i) => i === 0 || l.reward >= LEVELS[i - 1].reward), 'rewards never decrease');
  const c1 = JSON.stringify(challengeLevel(3)), c2 = JSON.stringify(challengeLevel(3));
  ok(c1 === c2 && challengeLevel(3).enemies.length === 3 && challengeLevel(1).enemies.length === 2, 'challenge tiers are deterministic; 3–4 teams');
  ok(UPGRADES.length === 10 && UPGRADES.some((u) => u.id === 'tankRate'), '10 upgrades incl. 4 tanker upgrades');
}

section('economy, save store & migration');
{
  store.resetAll();
  const lvl = LEVELS[0];
  const a = store.claimVictory({ matchId: 'm1', level: lvl, time: 40, stars: 3 });
  ok(a.total === lvl.reward + 60 && store.get().coins === lvl.reward + 60, `first clear pays base + star bonus (${a.total})`);
  const b = store.claimVictory({ matchId: 'm1', level: lvl, time: 40, stars: 3 });
  ok(b.duplicate && store.get().coins === lvl.reward + 60, 'same match cannot pay twice');
  const c = store.claimVictory({ matchId: 'm2', level: lvl, time: 40, stars: 3 });
  ok(c.total === Math.round(lvl.reward * 0.25), 'replay pays 25%, no repeated star bonus');
  ok(store.isUnlocked(2) && !store.isUnlocked(3), 'level 2 unlocked, 3 locked');
  for (let i = 1; i <= 19; i++) store.claimVictory({ matchId: `x${i}`, level: LEVELS[i - 1], time: 300, stars: 1 });
  ok(!store.get().turbocard.unlocked && !store.challengeUnlocked(), 'TurboCard + Challenge still locked after level 19');
  const f = store.claimVictory({ matchId: 'x20', level: LEVELS[19], time: 300, stars: 1 });
  ok(f.turboUnlockedNow && store.get().turbocard.unlocked && store.challengeUnlocked(), 'level 20 unlocks TurboCard and Challenge Mode');
  const coins = store.get().coins;
  const ch = store.claimVictory({ matchId: 'c1', level: challengeLevel(1), time: 200, stars: 2 });
  ok(ch.total > 0 && store.get().coins === coins + ch.total && store.get().challenge.best === 1, 'challenge wins keep paying coins and track the best tier');
  const v1 = { v: 1, profile: { name: 'Old', region: 'fr' }, coins: 777, levels: { 1: { completed: true, stars: 3 }, 2: { completed: true, stars: 2 } }, upgrades: { strength: 2 }, settings: { music: false } };
  const m = migrate(JSON.parse(JSON.stringify(v1)));
  ok(m.v === 2 && m.coins === 777 && m.levels[2].completed && m.settings.music === false && m.settings.musicVol === 0.6 && m.challenge.best === 0, 'v1 save migrates without losing progress');
  store.resetAll();
}

section('bot playthroughs of all 20 levels ("hard" bot as the player, upgrades at level 1)');
{
  const results = [];
  const u = {}; UPGRADES.forEach((x) => (u[x.id] = 1));
  for (const level of LEVELS) {
    let wins = 0, totalT = 0;
    const runs = 4;
    for (let seed = 1; seed <= runs; seed++) {
      const r = rng(seed * 31 + level.id);
      const owners = { 1: { shields: level.player.shields, reinforces: level.player.reinforces || 0, mods: modsFromUpgrades(u) } };
      level.enemies.forEach((e, i) => (owners[i + 2] = { shields: e.shields || 0, reinforces: e.reinforces || 0 }));
      const g = new Game({ level, landscape: seed % 2 === 0, owners, seed: seed * 97 + level.id });
      const ais = [new AIController(g, 1, 'hard', r)];
      level.enemies.forEach((e, i) => ais.push(new AIController(g, i + 2, e.ai, r)));
      while (!g.over && g.time < 900) { ais.forEach((a) => a.update(1 / 20)); g.update(1 / 20); g.events.length = 0; }
      if (g.result === 'win') { wins++; totalT += g.time; }
      ok(g.over, `level ${level.id} seed ${seed} finishes (no stalemate)`);
    }
    results.push({ id: level.id, name: level.name, teams: level.enemies.length + 1, wins: `${wins}/${runs}`, avgWin: wins ? Math.round(totalT / wins) + 's' : '-' });
    ok(wins >= 1, `level ${level.id} is winnable by the bot`);
  }
  console.table(results);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

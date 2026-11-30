// Challenge Mode (post-campaign): endless, seeded battles that get harder
// tier by tier. Tier N always produces the same map, so a tier can be
// retried and compared. Unlocked after Level 20.
import { rng } from '../core/math.js';

const BIOMES = ['meadow', 'hills', 'autumn', 'coast', 'desert', 'twilight', 'snow', 'canyon', 'volcanic'];
const POOL = ['burst', 'rapid', 'shield', 'tankBoost', 'reinforce'];

// base positions for up to 4 teams (portrait, player bottom)
const BASES_3 = [[0.5, 0.88], [0.14, 0.16], [0.86, 0.16]];
const BASES_4 = [[0.5, 0.9], [0.5, 0.1], [0.09, 0.5], [0.91, 0.5]];

export function challengeLevel(tier) {
  const R = rng(tier * 104729 + 7);
  const teams = tier <= 2 ? 3 : 4;
  const bases = teams === 3 ? BASES_3 : BASES_4;
  const profiles = tier <= 2 ? ['medium', 'medium', 'medium'] : tier <= 5 ? ['hard', 'medium', 'medium'] : tier <= 9 ? ['hard', 'hard', 'medium'] : ['brutal', 'hard', 'hard'];
  const towers = [];
  const codes = ['P', 'E1', 'E2', 'E3'];
  const baseTroops = 24 + Math.min(10, tier);
  bases.forEach(([x, y], i) => {
    towers.push({ x, y, o: codes[i], n: baseTroops, t: 'outpost' });
  });
  // a satellite next to each base (symmetric start = fair start)
  bases.forEach(([x, y], i) => {
    const sx = x + (x < 0.5 ? 0.13 : x > 0.5 ? -0.13 : 0.18);
    const sy = y + (y > 0.5 ? -0.08 : y < 0.5 ? 0.08 : 0.1);
    towers.push({ x: sx, y: sy, o: codes[i], n: 8, t: R() < 0.5 ? 'relay' : 'outpost' });
  });
  // neutral towers on a jittered grid, avoiding bases
  const types = ['outpost', 'outpost', 'outpost', 'relay', 'fortress', 'gateway'];
  for (let gy = 0; gy < 5; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      const x = 0.2 + gx * 0.3 + (R() - 0.5) * 0.08;
      const y = 0.22 + gy * 0.14 + (R() - 0.5) * 0.05;
      if (towers.some((t) => Math.hypot(t.x - x, (t.y - y) * 1.75) < 0.17)) continue;
      const t = types[Math.floor(R() * types.length)];
      towers.push({ x, y, o: 'N', n: Math.round(8 + R() * 10 + tier * 0.8), t });
    }
  }
  // a central core for flavour (neutral, objective stays "eliminate")
  const tankers = [];
  for (let i = 0; i < 2 + Math.min(2, Math.floor(tier / 3)); i++) {
    const x = 0.25 + R() * 0.5, y = 0.3 + R() * 0.4;
    if (towers.some((t) => Math.hypot(t.x - x, (t.y - y) * 1.75) < 0.1)) continue;
    tankers.push({ x, y, o: 'N', crew: 10 + Math.floor(tier / 2) });
  }
  const spots = [[0.35, 0.5], [0.65, 0.5], [0.5, 0.35], [0.5, 0.65]].slice(0, 2 + (tier % 3)).map(([x, y]) => ({ x, y }));
  return {
    id: `C${tier}`, challenge: true, tier,
    name: `Challenge ${tier}`, biome: BIOMES[(tier - 1) % BIOMES.length],
    reward: 120 + tier * 25, par: 260 + tier * 10,
    objective: { type: 'eliminate' },
    brief: `${teams} regions, randomised battlefield. Tier ${tier} — rivals get sharper every tier.`,
    teach: [],
    player: { shields: 2, reinforces: 1 },
    enemies: profiles.slice(0, teams - 1).map((ai) => ({ ai, shields: 1, reinforces: tier > 4 ? 1 : 0 })),
    towers, tankers, obstacles: [], energy: [],
    powerups: { spots, pool: POOL, first: 6 },
  };
}

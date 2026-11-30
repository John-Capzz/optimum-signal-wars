// The 20-level campaign. Pure data — add a level by adding an object.
//
// Coordinates are normalised to a PORTRAIT map: x 0..1 left→right,
// y 0..1 top→bottom, the player starts near the bottom. Landscape screens
// rotate the map a quarter turn (player on the left) — see Game.toWorld.
//
// tower:    { x, y, o: 'P'|'N'|'E1'|'E2'|'E3', t: type, n: troops, lv, core, protect }
// tanker:   { x, y, o: 'N'|'P'|'E1'.., crew (soldiers needed to capture a neutral one) }
// powerups: { spots: [{x,y}], pool: ['burst','rapid','shield','tankBoost','reinforce'], first }
// obstacle: { x, y, r (fraction of map width), kind: 'lake'|'rocks'|'forest'|'lava' }
// objective.type: capture_all | eliminate | core | survive | hold
// player / enemies[]: { shields, reinforces } (+ enemies[].ai profile)

const T = (x, y, o, n, t = 'outpost', extra = {}) => ({ x, y, o, n, t, ...extra });
const K = (x, y, o = 'N', crew = 10) => ({ x, y, o, crew });
const S = (...pts) => pts.map(([x, y]) => ({ x, y }));

export const LEVELS = [
  // ───────────── 1–2: basics ─────────────
  {
    id: 1, name: 'First Signal', biome: 'meadow', reward: 50, par: 60,
    objective: { type: 'capture_all' },
    brief: 'Every network starts with a single node. Send your soldiers to bring the grey towers online.',
    teach: [
      { icon: 'drag', title: 'Link towers', text: 'Press your tower and drag to another tower. A link forms and soldiers keep flowing along it, one after another, until you break it.' },
      { icon: 'tower', title: 'Outnumber to capture', text: 'Each soldier that arrives knocks out one defender. Beat the garrison and the tower is yours.' },
      { icon: 'close', title: 'Swipe to break', text: 'Swipe across a coloured track to cut that link. Soldiers already on the way keep going.' },
    ],
    tutorial: true,
    player: { shields: 0 }, enemies: [],
    towers: [T(0.5, 0.84, 'P', 20), T(0.24, 0.6, 'N', 5), T(0.76, 0.6, 'N', 5), T(0.5, 0.4, 'N', 10), T(0.5, 0.15, 'N', 16)],
  },
  {
    id: 2, name: 'Spreading Nodes', biome: 'meadow', reward: 60, par: 110,
    objective: { type: 'capture_all' },
    brief: 'A whole valley of idle towers. Expand fast — the more towers you own, the faster your army grows.',
    teach: [
      { icon: 'ratio', title: 'Several links', text: 'A tower can run up to 3 links at once, one file per target. Link several towers into one to pour soldiers in.' },
      { icon: 'tower', title: 'Capacity 100', text: 'A tower holds at most 100 soldiers. Extra soldiers arriving at a full tower are lost, so break links you no longer need.' },
      { icon: 'multi', title: 'Combine towers', text: 'Drag across several of your towers before releasing to send from all of them.' },
      { icon: 'lake', title: 'Terrain blocks routes', text: 'Lakes and rocks block a straight march. A red line means “no route”.' },
    ],
    player: { shields: 0 }, enemies: [],
    towers: [
      T(0.5, 0.88, 'P', 22), T(0.2, 0.72, 'N', 5), T(0.8, 0.72, 'N', 5), T(0.5, 0.64, 'N', 12, 'relay'),
      T(0.14, 0.44, 'N', 8), T(0.86, 0.44, 'N', 8), T(0.32, 0.25, 'N', 10), T(0.68, 0.25, 'N', 10),
      T(0.5, 0.1, 'N', 20, 'outpost', { lv: 2 }),
    ],
    obstacles: [{ x: 0.5, y: 0.43, r: 0.11, kind: 'lake' }],
  },
  // ───────────── 3–4: first enemies, power-ups ─────────────
  {
    id: 3, name: 'A Rival Region', biome: 'hills', reward: 70, par: 150,
    objective: { type: 'eliminate' },
    brief: 'Another region wants this signal. Grab the middle ground — and the power-ups that appear there.',
    teach: [
      { icon: 'enemy', title: 'Enemy towers grow too', text: 'Rival towers produce soldiers like yours. Strike before they get big.' },
      { icon: 'energy', title: 'Power-ups', text: 'Glowing pickups appear on the field. The first soldier to walk through one claims it for its team.' },
    ],
    player: { shields: 0 }, enemies: [{ ai: 'passive' }],
    towers: [
      T(0.5, 0.86, 'P', 22), T(0.5, 0.14, 'E1', 20),
      T(0.2, 0.7, 'N', 6), T(0.8, 0.7, 'N', 6), T(0.2, 0.3, 'N', 6), T(0.8, 0.3, 'N', 6),
      T(0.5, 0.5, 'N', 15, 'relay'), T(0.1, 0.5, 'N', 10), T(0.9, 0.5, 'N', 10),
    ],
    obstacles: [{ x: 0.3, y: 0.5, r: 0.045, kind: 'rocks' }, { x: 0.7, y: 0.5, r: 0.045, kind: 'rocks' }],
    powerups: { spots: S([0.5, 0.62], [0.5, 0.38]), pool: ['burst'], first: 8 },
  },
  {
    id: 4, name: 'Hold the Line', biome: 'autumn', reward: 80, par: 90,
    objective: { type: 'survive', duration: 90 },
    brief: 'A rival is storming your Core. Keep it alive for 90 seconds — reinforce, upgrade and shield.',
    teach: [
      { icon: 'reinforce', title: 'Reinforce', text: 'Drag from one of your towers to another of yours to strengthen it.' },
      { icon: 'shield', title: 'Propagation Shield', text: 'Tap the shield button, then your tower: a bubble absorbs incoming attackers.' },
      { icon: 'upgrade', title: 'Troop Reinforcement', text: 'The + button makes a tower you choose train 12 extra soldiers over a few seconds. Pickups can refill it.' },
    ],
    player: { shields: 2, reinforces: 1 }, enemies: [{ ai: 'siege' }],
    towers: [
      T(0.5, 0.84, 'P', 30, 'core', { protect: true }), T(0.22, 0.72, 'P', 12), T(0.78, 0.72, 'P', 12),
      T(0.3, 0.17, 'E1', 14), T(0.7, 0.17, 'E1', 14), T(0.5, 0.08, 'E1', 8, 'relay'),
      T(0.14, 0.44, 'N', 10), T(0.86, 0.44, 'N', 10), T(0.5, 0.45, 'N', 14),
    ],
    obstacles: [{ x: 0.32, y: 0.56, r: 0.05, kind: 'forest' }, { x: 0.68, y: 0.56, r: 0.05, kind: 'forest' }],
    powerups: { spots: S([0.5, 0.62]), pool: ['reinforce', 'shield', 'burst'], first: 12 },
  },
  // ───────────── 5–6: mid-route clashes ─────────────
  {
    id: 5, name: 'Crossroads', biome: 'coast', reward: 90, par: 170,
    objective: { type: 'eliminate' },
    brief: 'Every road crosses in the middle. Armies that meet on the way will fight it out — choose your moment.',
    teach: [
      { icon: 'clash', title: 'Mid-route battles', text: 'When your link and a rival link share a road, the two colours meet in the middle and the soldiers fight. Survivors carry on.' },
      { icon: 'sword', title: 'Troop Strength', text: 'Upgraded soldiers hit harder and take more hits: they beat weaker soldiers and keep marching. Buy it in the shop.' },
      { icon: 'burst', title: 'Rapid Propagation', text: 'For 10 seconds, the next soldier leaves when the one ahead is only a quarter of the way there.' },
    ],
    player: { shields: 1 }, enemies: [{ ai: 'passive', shields: 0 }],
    towers: [
      T(0.28, 0.87, 'P', 20), T(0.72, 0.87, 'P', 12, 'relay'),
      T(0.28, 0.13, 'E1', 20), T(0.72, 0.13, 'N', 12, 'relay'),
      T(0.12, 0.5, 'N', 10), T(0.5, 0.5, 'N', 18), T(0.88, 0.5, 'N', 10),
      T(0.5, 0.71, 'N', 7), T(0.5, 0.29, 'N', 7),
    ],
    powerups: { spots: S([0.31, 0.5], [0.69, 0.5]), pool: ['burst', 'rapid'], first: 6 },
  },
  {
    id: 6, name: 'Burst Protocol', biome: 'coast', reward: 100, par: 170,
    objective: { type: 'eliminate' },
    brief: 'Power-ups decide this one. Win the race to the shards and meet their armies with speed on your side.',
    teach: [
      { icon: 'fortress', title: 'Bastions', text: 'The grey Bastion in the middle shoots soldiers of every team that come near. Capture it and it fires only at your enemies.' },
      { icon: 'reinforce', title: 'Bastions never send', text: 'Soldiers cannot leave a Bastion, but you can link other towers into it to keep it manned.' },
      { icon: 'energy', title: 'mump2p Burst', text: 'Blue pickup: all your soldiers march much faster for a few seconds.' },
      { icon: 'reinforce', title: 'Fight on your terms', text: 'Two soldiers can gang up on one enemy. Send a steady stream rather than a trickle.' },
    ],
    player: { shields: 1 }, enemies: [{ ai: 'passive', shields: 0 }],
    towers: [
      T(0.5, 0.87, 'P', 22), T(0.2, 0.8, 'P', 8, 'relay'),
      T(0.5, 0.13, 'E1', 22), T(0.8, 0.2, 'E1', 8, 'relay'),
      T(0.2, 0.56, 'N', 10), T(0.8, 0.44, 'N', 10), T(0.5, 0.5, 'N', 8, 'bastion'),
      T(0.86, 0.74, 'N', 8), T(0.14, 0.26, 'N', 8),
    ],
    obstacles: [{ x: 0.5, y: 0.66, r: 0.05, kind: 'rocks' }, { x: 0.5, y: 0.34, r: 0.05, kind: 'rocks' }],
    powerups: { spots: S([0.33, 0.5], [0.67, 0.5]), pool: ['burst', 'rapid', 'reinforce'], first: 5 },
  },
  // ───────────── 7–8: war tankers, stronger defences ─────────────
  {
    id: 7, name: 'Iron Convoy', biome: 'desert', reward: 115, par: 200,
    objective: { type: 'eliminate' },
    brief: 'War tankers roll onto the field. You have one — capture the abandoned ones before the rival does.',
    teach: [
      { icon: 'tank', title: 'War tankers', text: 'Press your tanker and drag to a tower: it drives there, shells enemy soldiers in range and besieges enemy towers.' },
      { icon: 'tank', title: 'Capture tankers', text: 'Grey tankers are abandoned. Drag soldiers onto one — when the crew number is beaten it joins you.' },
      { icon: 'clash', title: 'Tankers can fall', text: 'Soldiers swarm a tanker and chip away at its armour. Protect yours.' },
    ],
    player: { shields: 1 }, enemies: [{ ai: 'passive', shields: 0 }],
    towers: [
      T(0.5, 0.88, 'P', 24), T(0.25, 0.8, 'P', 10),
      T(0.5, 0.12, 'E1', 24), T(0.75, 0.2, 'E1', 10),
      T(0.15, 0.45, 'N', 10), T(0.85, 0.55, 'N', 10), T(0.35, 0.62, 'N', 8), T(0.65, 0.38, 'N', 8),
      T(0.5, 0.3, 'N', 12, 'fortress'), T(0.5, 0.7, 'N', 12, 'fortress'),
    ],
    tankers: [K(0.68, 0.8, 'P'), K(0.32, 0.2, 'E1'), K(0.2, 0.62, 'N', 8), K(0.8, 0.38, 'N', 8)],
    powerups: { spots: S([0.5, 0.5]), pool: ['tankBoost', 'burst'], first: 10 },
  },
  {
    id: 8, name: 'Fortress Ridge', biome: 'desert', reward: 130, par: 210,
    objective: { type: 'core' },
    brief: 'The rival has dug in behind Fortresses and parked a tanker at the gate. Break through and take their Core.',
    teach: [
      { icon: 'fortress', title: 'Enemy Bastion', text: 'The rival guards its approach with a Bastion. Go around its firing ring, or swamp it from two towers at once.' },
      { icon: 'fortress', title: 'Fortresses', text: 'Thick walls: each defender is worth 1.6 attackers. Tanker shells and big streams crack them.' },
      { icon: 'core', title: 'Capture the Core', text: 'Take the enemy Core tower to win, even if other towers remain.' },
    ],
    player: { shields: 2 }, enemies: [{ ai: 'easy', shields: 0 }],
    towers: [
      T(0.5, 0.88, 'P', 24), T(0.24, 0.8, 'P', 10), T(0.76, 0.8, 'P', 10),
      T(0.5, 0.09, 'E1', 24, 'core', { core: true }), T(0.24, 0.21, 'E1', 20, 'fortress'), T(0.76, 0.21, 'E1', 20, 'fortress'),
      T(0.5, 0.3, 'E1', 10, 'bastion'), T(0.14, 0.54, 'N', 12), T(0.86, 0.54, 'N', 12), T(0.5, 0.62, 'N', 10, 'relay'),
      T(0.32, 0.4, 'N', 14, 'fortress'), T(0.68, 0.4, 'N', 14, 'fortress'),
    ],
    obstacles: [{ x: 0.5, y: 0.46, r: 0.06, kind: 'rocks' }],
    tankers: [K(0.62, 0.28, 'E1'), K(0.1, 0.7, 'N', 10)],
    powerups: { spots: S([0.3, 0.64], [0.7, 0.64]), pool: ['tankBoost', 'shield', 'rapid'], first: 8 },
  },
  // ───────────── 9–10: active, aggressive rivals ─────────────
  {
    id: 9, name: 'The Gateway', biome: 'twilight', reward: 145, par: 220,
    objective: { type: 'eliminate' },
    brief: 'Ancient Optimum Gateways link this valley — and this rival knows how to use them.',
    teach: [
      { icon: 'gateway', title: 'Gateway Link', text: 'Send from one of your Gateways to another: each soldier warps across through the portal.' },
      { icon: 'field', title: 'Signal Field', text: 'Your soldiers march 35% faster near your Gateways, and Bursts last longer.' },
    ],
    player: { shields: 2 }, enemies: [{ ai: 'easy', shields: 1 }],
    towers: [
      T(0.5, 0.87, 'P', 24), T(0.28, 0.9, 'P', 10, 'relay'),
      T(0.5, 0.13, 'E1', 28), T(0.72, 0.1, 'E1', 12, 'relay'),
      T(0.14, 0.7, 'N', 12, 'gateway'), T(0.86, 0.3, 'N', 18, 'gateway'), T(0.5, 0.5, 'N', 25, 'gateway'),
      T(0.86, 0.72, 'N', 10), T(0.14, 0.28, 'N', 10), T(0.5, 0.69, 'N', 8), T(0.5, 0.31, 'N', 8),
    ],
    obstacles: [{ x: 0.3, y: 0.5, r: 0.075, kind: 'lake' }, { x: 0.71, y: 0.5, r: 0.075, kind: 'lake' }],
    powerups: { spots: S([0.22, 0.58], [0.78, 0.42]), pool: ['burst', 'rapid'], first: 6 },
  },
  {
    id: 10, name: 'Relentless', biome: 'autumn', reward: 160, par: 230,
    objective: { type: 'eliminate' },
    brief: 'A fast, aggressive commander with tankers on both flanks. Defend smart, then hit back hard.',
    teach: [
      { icon: 'enemy', title: 'Aggressive rival', text: 'This AI thinks fast and strikes the moment you leave a tower thin. Keep reserves.' },
    ],
    player: { shields: 2, reinforces: 1 }, enemies: [{ ai: 'medium', shields: 1 }],
    towers: [
      T(0.5, 0.88, 'P', 26), T(0.2, 0.78, 'P', 12), T(0.8, 0.78, 'P', 12),
      T(0.5, 0.12, 'E1', 26), T(0.2, 0.22, 'E1', 12), T(0.8, 0.22, 'E1', 12),
      T(0.5, 0.5, 'N', 20, 'outpost', { lv: 2 }), T(0.25, 0.5, 'N', 8, 'bastion'), T(0.75, 0.5, 'N', 8, 'bastion'),
      T(0.5, 0.33, 'N', 10), T(0.5, 0.67, 'N', 10),
    ],
    obstacles: [{ x: 0.37, y: 0.41, r: 0.04, kind: 'forest' }, { x: 0.63, y: 0.59, r: 0.04, kind: 'forest' }],
    tankers: [K(0.1, 0.5, 'N', 12), K(0.9, 0.5, 'N', 12)],
    powerups: { spots: S([0.36, 0.6], [0.64, 0.4]), pool: ['burst', 'rapid', 'shield', 'tankBoost', 'reinforce'], first: 6 },
  },
  // ───────────── 11–12: three teams ─────────────
  {
    id: 11, name: 'Three-Way Mesh', biome: 'snow', reward: 175, par: 260,
    objective: { type: 'eliminate' },
    brief: 'Two rival regions — and they want each other’s towers too. Let them clash, then take what is left.',
    teach: [
      { icon: 'multi-enemy', title: 'Three teams', text: 'Rivals attack each other as well as you. Their armies fight wherever they meet.' },
    ],
    player: { shields: 2 }, enemies: [{ ai: 'hard', shields: 1 }, { ai: 'medium', shields: 1 }],
    towers: [
      T(0.5, 0.88, 'P', 26), T(0.15, 0.12, 'E1', 24), T(0.85, 0.12, 'E2', 24),
      T(0.5, 0.64, 'N', 14, 'relay'), T(0.2, 0.56, 'N', 9, 'bastion'), T(0.8, 0.56, 'N', 9, 'bastion'),
      T(0.5, 0.36, 'N', 20, 'gateway'), T(0.5, 0.1, 'N', 16, 'fortress'),
      T(0.12, 0.34, 'N', 8), T(0.88, 0.34, 'N', 8), T(0.28, 0.78, 'N', 8), T(0.72, 0.78, 'N', 8),
    ],
    obstacles: [{ x: 0.32, y: 0.24, r: 0.05, kind: 'forest' }, { x: 0.68, y: 0.24, r: 0.05, kind: 'forest' }],
    powerups: { spots: S([0.34, 0.46], [0.66, 0.46]), pool: ['burst', 'rapid', 'shield'], first: 6 },
  },
  {
    id: 12, name: 'Canyon Triangle', biome: 'canyon', reward: 190, par: 240,
    objective: { type: 'hold', count: 9 },
    brief: 'Three regions, one canyon. Hold 9 towers at the same time to control the signal.',
    teach: [
      { icon: 'tower', title: 'Territory race', text: 'You win the moment you own 9 towers. Rivals will steal from each other — and from you.' },
    ],
    player: { shields: 2, reinforces: 1 }, enemies: [{ ai: 'hard', shields: 1 }, { ai: 'medium', shields: 1 }],
    towers: [
      T(0.5, 0.9, 'P', 24), T(0.34, 0.82, 'P', 8), T(0.1, 0.45, 'E1', 24), T(0.18, 0.31, 'E1', 8),
      T(0.9, 0.45, 'E2', 24), T(0.82, 0.31, 'E2', 8),
      T(0.5, 0.7, 'N', 10), T(0.3, 0.6, 'N', 10), T(0.7, 0.6, 'N', 10), T(0.5, 0.48, 'N', 12, 'bastion'),
      T(0.3, 0.22, 'N', 12), T(0.7, 0.22, 'N', 12), T(0.5, 0.12, 'N', 22, 'fortress'), T(0.66, 0.82, 'N', 8),
    ],
    obstacles: [{ x: 0.32, y: 0.42, r: 0.045, kind: 'rocks' }, { x: 0.68, y: 0.42, r: 0.045, kind: 'rocks' }],
    powerups: { spots: S([0.5, 0.6], [0.5, 0.3]), pool: ['burst', 'reinforce', 'rapid'], first: 6 },
  },
  // ───────────── 13–14: three teams + tankers + structures ─────────────
  {
    id: 13, name: 'Armored Frontier', biome: 'desert', reward: 210, par: 280,
    objective: { type: 'eliminate' },
    brief: 'Every region brought armour. Abandoned tankers sit in no-man’s-land — whoever crews them rules the dunes.',
    teach: [
      { icon: 'tank', title: 'Tanker duels', text: 'Tankers fire on enemy tankers in range. Tanker Boost pickups make them faster and hit 50% harder.' },
    ],
    player: { shields: 2, reinforces: 1 }, enemies: [{ ai: 'hard', shields: 1 }, { ai: 'hard', shields: 1 }],
    towers: [
      T(0.5, 0.88, 'P', 26), T(0.3, 0.84, 'P', 10), T(0.13, 0.15, 'E1', 26), T(0.3, 0.1, 'E1', 10),
      T(0.87, 0.15, 'E2', 26), T(0.7, 0.1, 'E2', 10),
      T(0.5, 0.5, 'N', 14, 'bastion'), T(0.2, 0.45, 'N', 12), T(0.8, 0.45, 'N', 12),
      T(0.5, 0.25, 'N', 14, 'relay'), T(0.7, 0.7, 'N', 10), T(0.3, 0.66, 'N', 10),
    ],
    tankers: [K(0.62, 0.84, 'P'), K(0.2, 0.25, 'E1'), K(0.8, 0.25, 'E2'), K(0.35, 0.42, 'N', 12), K(0.65, 0.42, 'N', 12)],
    obstacles: [{ x: 0.5, y: 0.36, r: 0.045, kind: 'rocks' }],
    powerups: { spots: S([0.5, 0.66], [0.15, 0.62], [0.85, 0.62]), pool: ['tankBoost', 'burst', 'shield', 'reinforce'], first: 7 },
  },
  {
    id: 14, name: 'Signal Storm', biome: 'twilight', reward: 230, par: 300,
    objective: { type: 'core' },
    brief: 'A Grand Core stands at the heart of a Gateway network. Three regions want it. Take it and hold the storm.',
    teach: [
      { icon: 'core', title: 'Neutral Core', text: 'The Core in the centre belongs to nobody yet. Capture it to win — rivals will race you.' },
    ],
    player: { shields: 2, reinforces: 1 }, enemies: [{ ai: 'hard', shields: 1, reinforces: 1 }, { ai: 'hard', shields: 1 }],
    towers: [
      T(0.5, 0.9, 'P', 26), T(0.25, 0.84, 'P', 10, 'relay'), T(0.12, 0.14, 'E1', 26), T(0.3, 0.08, 'E1', 10, 'relay'),
      T(0.88, 0.14, 'E2', 26), T(0.7, 0.08, 'E2', 10, 'relay'),
      T(0.5, 0.45, 'N', 45, 'core', { core: true }),
      T(0.15, 0.62, 'N', 14, 'gateway'), T(0.85, 0.62, 'N', 14, 'gateway'), T(0.5, 0.15, 'N', 16, 'gateway'),
      T(0.3, 0.38, 'N', 10, 'bastion'), T(0.7, 0.38, 'N', 10, 'bastion'), T(0.5, 0.68, 'N', 12),
    ],
    tankers: [K(0.35, 0.58, 'N', 12), K(0.65, 0.58, 'N', 12)],
    obstacles: [{ x: 0.28, y: 0.52, r: 0.04, kind: 'lake' }, { x: 0.72, y: 0.52, r: 0.04, kind: 'lake' }],
    powerups: { spots: S([0.5, 0.58], [0.5, 0.3]), pool: ['burst', 'rapid', 'tankBoost', 'shield'], first: 6 },
  },
  // ───────────── 15–16: four teams ─────────────
  {
    id: 15, name: 'Four Corners', biome: 'meadow', reward: 250, par: 300,
    objective: { type: 'eliminate' },
    brief: 'Four regions, four corners, one valley. Everyone is everyone’s enemy.',
    teach: [
      { icon: 'multi-enemy', title: 'Four teams', text: 'Three rivals fight each other too. Watch the power bar at the top — weaken the leader, not just the closest.' },
    ],
    player: { shields: 2, reinforces: 1 }, enemies: [{ ai: 'medium', shields: 1 }, { ai: 'medium', shields: 1 }, { ai: 'medium', shields: 1 }],
    towers: [
      T(0.14, 0.88, 'P', 26), T(0.14, 0.12, 'E1', 26), T(0.86, 0.12, 'E2', 26), T(0.86, 0.88, 'E3', 26),
      T(0.5, 0.5, 'N', 16, 'bastion'), T(0.5, 0.25, 'N', 12), T(0.5, 0.75, 'N', 12), T(0.2, 0.5, 'N', 12), T(0.8, 0.5, 'N', 12),
      T(0.34, 0.66, 'N', 8), T(0.66, 0.66, 'N', 8), T(0.34, 0.34, 'N', 8), T(0.66, 0.34, 'N', 8),
    ],
    obstacles: [{ x: 0.5, y: 0.62, r: 0.035, kind: 'forest' }, { x: 0.5, y: 0.38, r: 0.035, kind: 'forest' }],
    powerups: { spots: S([0.35, 0.5], [0.65, 0.5]), pool: ['burst', 'rapid', 'reinforce', 'shield'], first: 6 },
  },
  {
    id: 16, name: 'Grand Mesh', biome: 'snow', reward: 270, par: 320,
    objective: { type: 'eliminate' },
    brief: 'Four regions with tankers on a frozen crossroads. Crew the central tankers and break the deadlock.',
    teach: [{ icon: 'tank', title: 'Armour in a crowd', text: 'In a four-way fight, tankers decide battles. Escort yours with soldiers.' }],
    player: { shields: 2, reinforces: 1 }, enemies: [{ ai: 'hard', shields: 1 }, { ai: 'medium', shields: 1 }, { ai: 'medium', shields: 1 }],
    towers: [
      T(0.5, 0.9, 'P', 26), T(0.5, 0.1, 'E1', 26), T(0.08, 0.5, 'E2', 26), T(0.92, 0.5, 'E3', 26),
      T(0.5, 0.5, 'N', 26, 'core'), T(0.28, 0.28, 'N', 12), T(0.72, 0.28, 'N', 12), T(0.28, 0.72, 'N', 12), T(0.72, 0.72, 'N', 12),
      T(0.5, 0.7, 'N', 10, 'bastion'), T(0.5, 0.3, 'N', 10, 'bastion'), T(0.3, 0.5, 'N', 10), T(0.7, 0.5, 'N', 10),
    ],
    tankers: [K(0.62, 0.86, 'P'), K(0.38, 0.14, 'E1'), K(0.12, 0.36, 'E2'), K(0.88, 0.64, 'E3'), K(0.4, 0.4, 'N', 12), K(0.6, 0.6, 'N', 12)],
    obstacles: [{ x: 0.4, y: 0.6, r: 0.03, kind: 'forest' }, { x: 0.6, y: 0.4, r: 0.03, kind: 'forest' }],
    powerups: { spots: S([0.18, 0.39], [0.82, 0.61], [0.39, 0.81], [0.61, 0.19]), pool: ['tankBoost', 'burst', 'rapid', 'shield', 'reinforce'], first: 6 },
  },
  // ───────────── 17–18: complex objectives ─────────────
  {
    id: 17, name: 'Thin Bandwidth', biome: 'canyon', reward: 290, par: 220, timeLimit: 270,
    objective: { type: 'hold', count: 11 },
    brief: 'You start small and the clock is running. Own 11 towers at once before time runs out — three rivals want the same.',
    teach: [{ icon: 'clock', title: 'Race the clock', text: 'Own 11 towers at the same moment within 4:30. Every soldier counts.' }],
    player: { shields: 1, reinforces: 2 }, enemies: [{ ai: 'hard', shields: 1 }, { ai: 'hard', shields: 1 }, { ai: 'medium', shields: 1 }],
    towers: [
      T(0.5, 0.9, 'P', 16), T(0.14, 0.14, 'E1', 24), T(0.86, 0.14, 'E2', 24), T(0.12, 0.86, 'E3', 22), T(0.5, 0.07, 'N', 14),
      T(0.3, 0.76, 'N', 6), T(0.7, 0.76, 'N', 6), T(0.12, 0.54, 'N', 12), T(0.88, 0.54, 'N', 12),
      T(0.5, 0.6, 'N', 16, 'relay'), T(0.5, 0.4, 'N', 14, 'bastion'), T(0.28, 0.34, 'N', 11), T(0.72, 0.34, 'N', 11),
      T(0.5, 0.22, 'N', 20, 'gateway'), T(0.85, 0.84, 'N', 8),
    ],
    obstacles: [{ x: 0.3, y: 0.52, r: 0.05, kind: 'rocks' }, { x: 0.7, y: 0.52, r: 0.05, kind: 'rocks' }],
    powerups: { spots: S([0.5, 0.74], [0.5, 0.5]), pool: ['rapid', 'reinforce', 'burst'], first: 4 },
  },
  {
    id: 18, name: 'Kingmaker', biome: 'coast', reward: 310, par: 330,
    objective: { type: 'core' },
    brief: 'A heavily garrisoned Core sits on the island in the middle. Three rivals will bleed for it — strike when it is weakest.',
    teach: [{ icon: 'core', title: 'Timing is everything', text: 'Rivals will wear the Core down for you. Capture it at the right moment.' }],
    player: { shields: 2, reinforces: 1 }, enemies: [{ ai: 'hard', shields: 1 }, { ai: 'hard', shields: 1 }, { ai: 'hard', shields: 1 }],
    towers: [
      T(0.5, 0.9, 'P', 28), T(0.28, 0.82, 'P', 10),
      T(0.1, 0.25, 'E1', 28), T(0.2, 0.13, 'E1', 10), T(0.9, 0.25, 'E2', 28), T(0.8, 0.13, 'E2', 10),
      T(0.5, 0.08, 'E3', 28), T(0.36, 0.05, 'E3', 10),
      T(0.5, 0.5, 'N', 130, 'core', { core: true, lv: 2 }),
      T(0.25, 0.5, 'N', 12, 'bastion'), T(0.75, 0.5, 'N', 12, 'bastion'), T(0.5, 0.7, 'N', 12), T(0.5, 0.28, 'N', 12),
      T(0.15, 0.7, 'N', 10, 'relay'), T(0.85, 0.7, 'N', 10, 'relay'),
    ],
    tankers: [K(0.7, 0.86, 'P'), K(0.2, 0.36, 'E1'), K(0.8, 0.36, 'E2'), K(0.36, 0.62, 'N', 14), K(0.64, 0.38, 'N', 14)],
    obstacles: [{ x: 0.37, y: 0.36, r: 0.035, kind: 'lake' }, { x: 0.63, y: 0.64, r: 0.035, kind: 'lake' }],
    powerups: { spots: S([0.35, 0.72], [0.65, 0.28], [0.1, 0.5], [0.9, 0.5]), pool: ['burst', 'rapid', 'tankBoost', 'shield', 'reinforce'], first: 6 },
  },
  // ───────────── 19–20: finale ─────────────
  {
    id: 19, name: 'The Gauntlet', biome: 'volcanic', reward: 330, par: 360,
    objective: { type: 'eliminate' },
    brief: 'Three veteran commanders, lava fields and no easy towers. Survive the opening, then dismantle them one by one.',
    teach: [{ icon: 'enemy', title: 'Veteran rivals', text: 'All three rivals play hard. Use every power-up, tanker and shield you can get.' }],
    player: { shields: 3, reinforces: 2 }, enemies: [{ ai: 'brutal', shields: 1, reinforces: 1 }, { ai: 'brutal', shields: 1 }, { ai: 'hard', shields: 1 }],
    towers: [
      T(0.5, 0.9, 'P', 28), T(0.3, 0.84, 'P', 10),
      T(0.12, 0.14, 'E1', 28), T(0.26, 0.22, 'E1', 10), T(0.88, 0.14, 'E2', 28), T(0.74, 0.22, 'E2', 10),
      T(0.5, 0.36, 'E3', 24, 'fortress'), T(0.5, 0.24, 'E3', 10, 'relay'),
      T(0.12, 0.5, 'N', 14), T(0.88, 0.5, 'N', 14), T(0.5, 0.62, 'N', 16, 'relay'), T(0.32, 0.68, 'N', 10), T(0.7, 0.68, 'N', 10),
      T(0.3, 0.38, 'N', 12, 'bastion'), T(0.7, 0.38, 'N', 12, 'bastion'), T(0.5, 0.07, 'N', 18, 'gateway'), T(0.14, 0.76, 'N', 10, 'gateway'),
    ],
    tankers: [K(0.62, 0.78, 'P'), K(0.2, 0.22, 'E1'), K(0.8, 0.22, 'E2'), K(0.42, 0.44, 'E3'), K(0.12, 0.66, 'N', 14), K(0.88, 0.66, 'N', 14)],
    obstacles: [{ x: 0.32, y: 0.48, r: 0.045, kind: 'lava' }, { x: 0.68, y: 0.48, r: 0.045, kind: 'lava' }],
    powerups: { spots: S([0.5, 0.76], [0.5, 0.5], [0.2, 0.42], [0.8, 0.42]), pool: ['burst', 'rapid', 'tankBoost', 'shield', 'reinforce'], first: 5 },
  },
  {
    id: 20, name: 'The Final Slot', biome: 'volcanic', reward: 400, par: 380, final: true,
    objective: { type: 'core' },
    brief: 'Three regions guard the Grand Core with fortresses and armour. Use everything you have learned. A TurboCard awaits the victor.',
    teach: [
      { icon: 'core', title: 'Capture the Grand Core', text: 'The Core sits behind two Fortresses at the top of the map.' },
      { icon: 'turbocard', title: 'TurboCard reward', text: 'Win to unlock a collectible TurboCard — and Challenge Mode.' },
    ],
    player: { shields: 3, reinforces: 2 }, enemies: [{ ai: 'hard', shields: 1, reinforces: 1 }, { ai: 'hard', shields: 1 }, { ai: 'medium', shields: 1 }],
    towers: [
      T(0.5, 0.9, 'P', 32), T(0.28, 0.86, 'P', 12), T(0.72, 0.86, 'P', 12),
      T(0.5, 0.08, 'E1', 34, 'core', { core: true, lv: 2 }), T(0.28, 0.14, 'E1', 22, 'fortress'), T(0.72, 0.14, 'E1', 22, 'fortress'),
      T(0.09, 0.42, 'E2', 22), T(0.2, 0.3, 'E2', 12, 'relay'), T(0.91, 0.42, 'E3', 22), T(0.8, 0.3, 'E3', 12, 'relay'),
      T(0.14, 0.68, 'N', 15, 'gateway'), T(0.86, 0.68, 'N', 15, 'gateway'), T(0.5, 0.44, 'N', 24, 'gateway'),
      T(0.5, 0.64, 'N', 14, 'relay'), T(0.32, 0.54, 'N', 12, 'bastion'), T(0.68, 0.54, 'N', 12, 'bastion'), T(0.5, 0.25, 'N', 20, 'fortress'),
    ],
    tankers: [K(0.6, 0.8, 'P'), K(0.4, 0.2, 'E1'), K(0.12, 0.3, 'E2'), K(0.88, 0.3, 'E3'), K(0.3, 0.7, 'N', 14), K(0.7, 0.7, 'N', 14)],
    obstacles: [{ x: 0.32, y: 0.37, r: 0.05, kind: 'lava' }, { x: 0.68, y: 0.37, r: 0.05, kind: 'lava' }],
    powerups: { spots: S([0.5, 0.76], [0.2, 0.52], [0.8, 0.52]), pool: ['burst', 'rapid', 'tankBoost', 'shield', 'reinforce'], first: 6 },
  },
];

// Rival edge (visible level configuration, not hidden AI cheating): on the
// multi-team levels where rivals start bunched together and wear each other
// down, their starting towers get extra troops and level-2 production
// (shown as stars on the tower). Tuned with the bot playthroughs in tests/.
// Beginner edge: in levels 1–10 the player's starting towers hold extra soldiers so a new
// player can learn links without being rushed. Tuned with the "easy" bot as the player.
const PLAYER_EDGE = { 3: 8, 4: 8, 5: 14, 6: 10, 7: 8, 8: 12, 9: 10, 10: 12 };
const RIVAL_EDGE = { 11: [4, 1], 12: [4, 1], 13: [8, 2], 17: [8, 2], 18: [12, 2], 19: [14, 2] }; // [extra troops, tower level]
for (const l of LEVELS) {
  l.obstacles ||= []; l.tankers ||= []; l.energy ||= [];
  const pe = PLAYER_EDGE[l.id];
  if (pe) for (const t of l.towers) if (t.o === 'P') t.n += pe;
  const edge = RIVAL_EDGE[l.id];
  if (edge) for (const t of l.towers) if (t.o.startsWith('E')) { t.n += edge[0]; t.lv = Math.max(t.lv || 1, edge[1]); }
}

export const CAMPAIGN_LENGTH = LEVELS.length; // 20
export const getLevel = (id) => LEVELS.find((l) => l.id === id);

export const OBJECTIVE_LABEL = {
  capture_all: 'Capture every tower',
  eliminate: 'Defeat every rival region',
  core: 'Capture the Core',
  survive: (o) => `Keep your Core alive for ${o.duration}s`,
  hold: (o) => `Own ${o.count} towers at once`,
};

export function objectiveLabel(level) {
  const l = OBJECTIVE_LABEL[level.objective.type];
  let s = typeof l === 'function' ? l(level.objective) : l;
  if (level.timeLimit) s += ` within ${Math.floor(level.timeLimit / 60)}:${String(level.timeLimit % 60).padStart(2, '0')}`;
  return s;
}

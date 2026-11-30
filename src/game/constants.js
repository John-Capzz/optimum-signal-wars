// Gameplay tuning. All distances are world units; the portrait world is
// WORLD_W x WORLD_H (landscape screens use the transposed size).

export const WORLD_W = 1000;
export const WORLD_H = 1750; // ~9:16 portrait; transposed 16:9 landscape

export const NEUTRAL_ID = 0;
export const PLAYER_ID = 1;

export const TOWER_TYPES = {
  outpost:  { name: 'Outpost',  prod: 0.5, cap: 40, def: 1.0, radius: 44, value: 1.0 },
  relay:    { name: 'Relay',    prod: 0.8, cap: 30, def: 0.9, radius: 40, value: 1.3 },
  fortress: { name: 'Fortress', prod: 0.35, cap: 60, def: 1.6, radius: 52, value: 1.4 },
  core:     { name: 'Core',     prod: 0.6, cap: 70, def: 1.3, radius: 58, value: 1.8 },
  bastion:  { name: 'Bastion',  prod: 0,    cap: 60, def: 1.4, radius: 48, value: 1.5 },
  gateway:  { name: 'Optimum Gateway', prod: 0.3, cap: 40, def: 1.0, radius: 50, value: 1.6 },
};

export const LEVEL_MULT = {
  prod: [1, 1.35, 1.7],
  cap: [1, 1.5, 2.0],
  def: [1, 1.15, 1.3],
};
export const UPGRADE_TROOP_COST = [15, 30]; // level 1->2, 2->3
export const MAX_TOWER_LEVEL = 3;
export const TOWER_CAPACITY = 100;          // stored-soldier limit of every normal tower
export const MAX_LINKS_PER_TOWER = 3;       // continuous links one tower can run at once
// Bastion (defensive tower): never sends soldiers, produces none, shoots enemies in range.
export const BASTION = { cap: 60, range: 175, dmg: 5, cd: 1.0 };

// ---- soldiers (every soldier is one individual unit = one troop) ----
export const SOLDIER_SPEED = 150;          // units / second
export const DEPLOY_INTERVAL = 0.17;       // minimum seconds between two soldiers leaving on the same route
// Route rule: on one route (tower A → target B) the next soldier may only leave once the
// previous soldier on that route has covered more than ROUTE_GAP of the way. Different
// targets from the same tower are separate routes and can deploy at the same time.
export const ROUTE_GAP = 0.5;
export const RAPID_ROUTE_GAP = 0.25;       // with Rapid Propagation: after a quarter of the way
export const SOLDIER_HP = 12;
export const SOLDIER_DMG = 3;              // per strike (±15 % variance)
export const SOLDIER_CD = 0.55;            // seconds between strikes
export const ENGAGE_RADIUS = 17;           // melee engagement range
export const MAX_ATTACKERS = 2;            // a soldier can be fought by at most 2 enemies at once
export const LANE_JITTER = 10;

// ---- war tankers ----
export const TANK_HP = 140;
export const TANK_DMG = 7;                 // vs soldiers / tankers, per shot (two shells per soldier)
export const TANK_TOWER_DMG = 3;           // troops removed per shot at a tower (before defence)
export const TANK_CD = 1.5;
export const TANK_RANGE = 125;
export const TANK_SPEED = 60;
export const TANK_RADIUS = 26;
export const TANK_STANDOFF = 62;           // distance kept from a target tower's edge

// ---- power-ups ----
export const PICKUP_RADIUS = 30;
export const PICKUP_RESPAWN = 18;
export const BURST_SPEED = 1.6;
export const RAPID_MULT = 0.45;            // deploy interval multiplier
export const RAPID_DURATION = 10;
export const TANKBOOST_DURATION = 12;
export const TANKBOOST_SPEED = 1.4;
export const TANKBOOST_DMG = 1.5;
export const REINFORCE_AMOUNT = 12;        // soldiers trained by a Reinforcement…
export const REINFORCE_RATE = 1.5;         // …gradually, at this many extra per second (never instant)

export const GATEWAY_FIELD_RADIUS = 270;
export const GATEWAY_FIELD_SPEED = 1.35;
export const GATEWAY_BURST_BONUS = 1.5;
export const WARP_TIME = 0.55;

export const POWERUP_INFO = {
  burst:     { name: 'mump2p Burst', color: '#3fa9ff', desc: 'Soldiers march much faster' },
  rapid:     { name: 'Rapid Propagation', color: '#22c55e', desc: 'Next soldier leaves when the last is a quarter of the way' },
  shield:    { name: 'Propagation Shield', color: '#8fd3ff', desc: '+1 shield charge' },
  tankBoost: { name: 'Tanker Boost', color: '#f59e0b', desc: 'Tankers faster & stronger' },
  reinforce: { name: 'Troop Reinforcement', color: '#eab308', desc: '+1 charge: a tower trains 12 extra soldiers over 8s' },
};

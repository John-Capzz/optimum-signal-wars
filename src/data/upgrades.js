// Upgrade shop definitions. Pure data + effect helpers (no DOM).

export const UPGRADE_COSTS = [60, 120, 200, 300, 420];
export const MAX_UPGRADE = UPGRADE_COSTS.length;

export const UPGRADES = [
  {
    id: 'strength', name: 'Troop Strength', icon: 'sword',
    desc: 'Tougher, harder-hitting soldiers: win field battles against weaker armies and push on.',
    perLevel: '+10% attack & +10% health', fmt: (l) => `+${l * 10}% atk & HP`,
  },
  {
    id: 'speed', name: 'Troop Speed', icon: 'boot',
    desc: 'Your soldiers march faster across the battlefield.',
    perLevel: '+6% march speed', fmt: (l) => `+${l * 6}% speed`,
  },
  {
    id: 'production', name: 'Tower Production', icon: 'gear',
    desc: 'Your towers train new soldiers faster.',
    perLevel: '+6% production', fmt: (l) => `+${l * 6}% production`,
  },
  {
    id: 'army', name: 'Starting Army', icon: 'flag',
    desc: 'Every tower you start a level with holds extra soldiers.',
    perLevel: '+3 troops per starting tower', fmt: (l) => `+${l * 3} starting troops`,
  },
  {
    id: 'burst', name: 'Burst Duration', icon: 'bolt',
    desc: 'MUMP2P BURST lasts longer after collecting mump2p Energy.',
    perLevel: '+1.5s burst', fmt: (l) => `${(6 + l * 1.5).toFixed(1)}s burst`,
  },
  {
    id: 'shield', name: 'Shield Strength', icon: 'shield',
    desc: 'Propagation Shield absorbs more attackers and lasts longer.',
    perLevel: '+5 absorb, +1s', fmt: (l) => `absorbs ${15 + l * 5} · ${7 + l}s`,
  },
  {
    id: 'tankHp', name: 'Tanker Armor', icon: 'tankHp',
    desc: 'Your war tankers have more health.',
    perLevel: '+12% tanker health', fmt: (l) => `${Math.round(140 * (1 + l * 0.12))} HP`,
  },
  {
    id: 'tankAtk', name: 'Tanker Cannon', icon: 'tankAtk',
    desc: 'Tanker shells deal more damage to soldiers, tankers and towers.',
    perLevel: '+10% tanker damage', fmt: (l) => `+${l * 10}% damage`,
  },
  {
    id: 'tankSpeed', name: 'Tanker Engine', icon: 'tankSpeed',
    desc: 'Your tankers drive faster across the battlefield.',
    perLevel: '+8% tanker speed', fmt: (l) => `+${l * 8}% speed`,
  },
  {
    id: 'tankRate', name: 'Tanker Loader', icon: 'tankRate',
    desc: 'Your tankers fire more often.',
    perLevel: '+8% fire rate', fmt: (l) => `+${l * 8}% fire rate`,
  },
];

export function upgradeCost(level) {
  return level >= MAX_UPGRADE ? null : UPGRADE_COSTS[level];
}

/** Convert saved upgrade levels into the gameplay modifiers the engine uses. */
export function modsFromUpgrades(u = {}) {
  const g = (k) => u[k] || 0;
  return {
    attack: 1 + 0.1 * g('strength'),
    soldierHp: 1 + 0.1 * g('strength'),
    speed: 1 + 0.06 * g('speed'),
    production: 1 + 0.06 * g('production'),
    startBonus: 3 * g('army'),
    burstDuration: 6 + 1.5 * g('burst'),
    shieldAbsorb: 15 + 5 * g('shield'),
    shieldDuration: 7 + g('shield'),
    tankHp: 1 + 0.12 * g('tankHp'),
    tankAtk: 1 + 0.1 * g('tankAtk'),
    tankSpeed: 1 + 0.08 * g('tankSpeed'),
    tankRate: 1 + 0.08 * g('tankRate'),
  };
}

export const BASE_MODS = modsFromUpgrades({});

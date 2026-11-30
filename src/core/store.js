// Persistent save game (localStorage), with a safe in-memory fallback.
import { createEmitter } from './events.js';
import { upgradeCost, MAX_UPGRADE } from '../data/upgrades.js';

const KEY = 'optimum-signal-wars.save.v1';

const SAVE_VERSION = 2;
const defaults = () => ({
  v: SAVE_VERSION,
  profile: null, // { name, region }
  levels: {}, // id -> { completed, stars, bestTime, plays }
  coins: 0,
  upgrades: { strength: 0, speed: 0, production: 0, army: 0, burst: 0, shield: 0, tankHp: 0, tankAtk: 0, tankSpeed: 0, tankRate: 0 },
  turbocard: { unlocked: false, opened: false, unlockedAt: null },
  claimed: [], // match ids that have already paid out
  settings: { music: true, sfx: true, musicVol: 0.6, sfxVol: 0.8, sendRatio: 0.5, tutorialSeen: false },
  challenge: { best: 0 }, // highest Challenge Mode tier won (post-campaign)
  stats: { wins: 0, losses: 0, captures: 0, sent: 0, coinsEarned: 0 },
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = migrate(JSON.parse(raw));
    const d = defaults();
    return {
      ...d, ...parsed,
      v: SAVE_VERSION,
      challenge: { ...d.challenge, ...(parsed.challenge || {}) },
      upgrades: { ...d.upgrades, ...(parsed.upgrades || {}) },
      turbocard: { ...d.turbocard, ...(parsed.turbocard || {}) },
      settings: { ...d.settings, ...(parsed.settings || {}) },
      stats: { ...d.stats, ...(parsed.stats || {}) },
      levels: parsed.levels || {},
      claimed: Array.isArray(parsed.claimed) ? parsed.claimed : [],
    };
  } catch {
    return defaults();
  }
}

/**
 * v1 → v2: the campaign grew from 10 to 20 levels. Level ids 1–10 keep their
 * records (early levels kept their names/roles), so progress carries over and
 * the player continues at the next level. Coins, upgrades, profile, settings
 * and an already-earned TurboCard are kept untouched.
 */
export function migrate(save) {
  if (!save || typeof save !== 'object') return save;
  if (!save.v || save.v < 2) {
    save.v = 2;
    save.settings = { musicVol: 0.6, sfxVol: 0.8, ...(save.settings || {}) };
    save.challenge = save.challenge || { best: 0 };
  }
  return save;
}

const bus = createEmitter();
let state = load();
// write a migrated save back straight away so storage is upgraded in place
try {
  const raw = localStorage.getItem(KEY);
  if (raw && JSON.parse(raw).v !== SAVE_VERSION) localStorage.setItem(KEY, JSON.stringify(state));
} catch { /* storage unavailable */ }

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode etc. */ }
  bus.emit('change', state);
}

export const store = {
  get: () => state,
  on: bus.on,

  setProfile(profile) { state.profile = { ...profile }; persist(); },
  setSetting(k, v) { state.settings[k] = v; persist(); },

  isUnlocked(levelId) { return levelId === 1 || !!state.levels[levelId - 1]?.completed; },
  levelRecord(levelId) { return state.levels[levelId] || null; },
  highestUnlocked(total) { let n = 1; while (n < total && this.isUnlocked(n + 1)) n++; return n; },

  /**
   * Record a won match exactly once. Returns the payout breakdown, or the
   * stored breakdown if this match id was already claimed (no double pay).
   */
  claimVictory({ matchId, level, time, stars }) {
    const prior = state.claimed.find((c) => c.id === matchId);
    if (prior) return { ...prior.payout, duplicate: true };
    const rec = state.levels[level.id] || { completed: false, stars: 0, bestTime: null, plays: 0 };
    const firstClear = !rec.completed;
    const base = firstClear ? level.reward : Math.round(level.reward * 0.25);
    const newStars = Math.max(0, stars - rec.stars);
    const starBonus = newStars * 20;
    const total = base + starBonus;
    state.levels[level.id] = {
      completed: true,
      stars: Math.max(rec.stars, stars),
      bestTime: rec.bestTime == null ? time : Math.min(rec.bestTime, time),
      plays: rec.plays + 1,
    };
    state.coins += total;
    state.stats.wins += 1;
    state.stats.coinsEarned += total;
    const payout = { base, starBonus, total, firstClear, newStars };
    state.claimed.push({ id: matchId, payout });
    if (state.claimed.length > 60) state.claimed.splice(0, state.claimed.length - 60);
    if (level.challenge) state.challenge.best = Math.max(state.challenge.best || 0, level.tier);
    let turboUnlockedNow = false;
    if (level.final && !state.turbocard.unlocked) {
      state.turbocard = { unlocked: true, opened: false, unlockedAt: new Date().toISOString() };
      turboUnlockedNow = true;
    }
    persist();
    return { ...payout, turboUnlockedNow, duplicate: false };
  },

  recordLoss(levelId) {
    const rec = state.levels[levelId] || { completed: false, stars: 0, bestTime: null, plays: 0 };
    rec.plays += 1;
    state.levels[levelId] = rec;
    state.stats.losses += 1;
    persist();
  },

  addStats(captures, sent) { state.stats.captures += captures; state.stats.sent += sent; persist(); },

  buyUpgrade(id) {
    const lvl = state.upgrades[id] ?? 0;
    const cost = upgradeCost(lvl);
    if (cost == null || lvl >= MAX_UPGRADE || state.coins < cost) return false;
    state.coins -= cost;
    state.upgrades[id] = lvl + 1;
    persist();
    return true;
  },

  challengeUnlocked() { return !!state.levels[20]?.completed || state.turbocard.unlocked; },

  markTurboOpened() { state.turbocard.opened = true; persist(); },

  resetAll() { state = defaults(); persist(); },
};

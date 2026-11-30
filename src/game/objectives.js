// Win / lose rules per objective type, plus HUD-friendly status text.
import { PLAYER_ID, NEUTRAL_ID } from './constants.js';
import { formatTime } from '../core/math.js';

const enemiesOf = (g) => Object.values(g.owners).filter((o) => o.id !== PLAYER_ID);
const allEnemiesGone = (g) => enemiesOf(g).length > 0 && enemiesOf(g).every((o) => o.eliminated);

/** Returns 'win' | 'lose' | null */
export function evaluateObjective(g) {
  const obj = g.level.objective;
  const playerTowers = g.towers.filter((t) => t.owner === PLAYER_ID).length;

  if (!g.hasPresence(PLAYER_ID)) return 'lose';

  switch (obj.type) {
    case 'capture_all':
      if (playerTowers === g.towers.length) return 'win';
      break;
    case 'eliminate':
      if (allEnemiesGone(g)) return 'win';
      break;
    case 'core': {
      const core = g.towers.find((t) => t.core);
      if (core && core.owner === PLAYER_ID) return 'win';
      if (allEnemiesGone(g)) return 'win';
      break;
    }
    case 'survive': {
      const home = g.towers.find((t) => t.protect);
      if (home && home.owner !== PLAYER_ID) return 'lose';
      if (g.time >= obj.duration || allEnemiesGone(g)) return 'win';
      break;
    }
    case 'hold':
      if (playerTowers >= obj.count) return 'win';
      break;
    default:
      break;
  }
  if (g.level.timeLimit && g.time >= g.level.timeLimit) return 'lose';
  return null;
}

/** Short live status for the HUD. */
export function objectiveStatus(g) {
  const obj = g.level.objective;
  const mine = g.towers.filter((t) => t.owner === PLAYER_ID).length;
  let text = '';
  let progress = 0;
  switch (obj.type) {
    case 'capture_all':
      text = `Towers ${mine}/${g.towers.length}`;
      progress = mine / g.towers.length;
      break;
    case 'eliminate': {
      const left = enemiesOf(g).filter((o) => !o.eliminated).length;
      const enemyTowers = g.towers.filter((t) => t.owner !== PLAYER_ID && t.owner !== NEUTRAL_ID).length;
      text = left === 1 ? `Enemy towers left: ${enemyTowers}` : `Rivals left: ${left} · towers ${enemyTowers}`;
      progress = 1 - enemyTowers / Math.max(1, g.towers.length);
      break;
    }
    case 'core':
      text = 'Capture the Core';
      progress = mine / g.towers.length;
      break;
    case 'survive':
      text = `Hold your Core · ${formatTime(obj.duration - g.time)}`;
      progress = Math.min(1, g.time / obj.duration);
      break;
    case 'hold':
      text = `Own ${obj.count} towers · ${mine}/${obj.count}`;
      progress = Math.min(1, mine / obj.count);
      break;
    default:
      break;
  }
  if (g.level.timeLimit) text += ` · ⏱ ${formatTime(g.level.timeLimit - g.time)}`;
  return { text, progress };
}

export function starsFor(level, time, stats = {}) {
  if (level.objective.type === 'survive') {
    // fixed-length level: rate how well you defended instead of speed
    const lost = stats.lostTowers || 0;
    return lost === 0 ? 3 : lost <= 2 ? 2 : 1;
  }
  if (time <= level.par) return 3;
  if (time <= level.par * 1.6) return 2;
  return 1;
}

// Region (country) dataset: ISO 3166-1 entries from the maintained
// `flag-icons` package, its SVG flags, and the generated colour mapping.
import countries from 'flag-icons/country.json';
import regionColors from './regionColors.json';
import { TEAM_PALETTE, colorsClash } from './palette.js';

// Vite turns every flag SVG into a hashed static URL (lazy-loaded by <img>).
const flagUrls = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', {
  query: '?url', import: 'default', eager: true,
});

function flagUrl(code) {
  return flagUrls[`/node_modules/flag-icons/flags/4x3/${code}.svg`] || null;
}

let displayNames = null;
try { displayNames = new Intl.DisplayNames(undefined, { type: 'region' }); } catch { /* old browser */ }

export const REGIONS = countries
  .filter((c) => c.iso)
  .map((c) => {
    let name = c.name;
    try {
      const local = displayNames?.of(c.code.toUpperCase());
      if (local && local.toUpperCase() !== c.code.toUpperCase()) name = local;
    } catch { /* keep dataset name */ }
    return {
      code: c.code,
      name,
      altName: c.name,
      continent: c.continent,
      flag: flagUrl(c.code),
      colorId: regionColors[c.code] || 'blue',
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

const byCode = new Map(REGIONS.map((r) => [r.code, r]));
export const getRegion = (code) => byCode.get(code) || null;
export const regionColor = (code) => TEAM_PALETTE[getRegion(code)?.colorId || 'blue'];

export function searchRegions(q) {
  const s = q.trim().toLowerCase();
  if (!s) return REGIONS;
  return REGIONS.filter((r) =>
    r.name.toLowerCase().includes(s) || r.altName.toLowerCase().includes(s) || r.code === s);
}

/**
 * Pick `n` opponent regions for a level: deterministic per level so a level
 * always shows the same rivals, distinct colour families from the player and
 * from each other.
 */
export function pickOpponents(playerCode, levelId, n) {
  const player = getRegion(playerCode);
  const used = [player?.colorId || 'blue'];
  const out = [];
  const pool = REGIONS.filter((r) => r.code !== playerCode && r.flag);
  let seed = levelId * 7919 + 17;
  let guard = 0;
  while (out.length < n && guard++ < 5000) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const r = pool[seed % pool.length];
    if (out.includes(r)) continue;
    if (used.some((u) => colorsClash(u, r.colorId))) continue;
    out.push(r);
    used.push(r.colorId);
  }
  // Fallback (e.g. an orange player blocks two families): only require a different exact colour.
  for (const r of pool) {
    if (out.length >= n) break;
    if (!out.includes(r) && !used.includes(r.colorId)) { out.push(r); used.push(r.colorId); }
  }
  return out;
}

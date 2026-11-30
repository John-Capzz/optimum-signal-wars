/**
 * Build-time tool: derive a consistent team colour for every ISO region.
 *
 * For each flag SVG shipped by the `flag-icons` package we rasterise it in
 * Chrome (via Playwright), bucket every saturated pixel into one of the game's
 * TEAM_PALETTE colours by hue/lightness, and pick the bucket covering the
 * largest area. The result is written to src/data/regionColors.json and is
 * committed, so the game itself never needs to do this work at runtime.
 *
 * Run:  node tools/build_region_colors.mjs
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const countries = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/flag-icons/country.json'), 'utf8'))
  .filter((c) => c.iso);

const flags = countries.map((c) => ({
  code: c.code,
  svg: fs.readFileSync(path.join(ROOT, 'node_modules/flag-icons', c.flag_4x3), 'utf8'),
}));

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<canvas id=c width=80 height=60></canvas>');

const result = await page.evaluate(async (flags) => {
  // hue centres (deg) + lightness gates for each palette id
  const classify = (h, s, l) => {
    if (s < 0.28 || l > 0.9 || l < 0.1) return null;
    if (h >= 345 || h < 12) return l < 0.36 ? 'crimson' : 'red';
    if (h < 36) return 'orange';
    if (h < 66) return 'gold';
    if (h < 100) return 'lime';
    if (h < 166) return 'green';
    if (h < 185) return 'teal';
    if (h < 205) return 'sky';
    if (h < 255) return l < 0.33 ? 'navy' : 'blue';
    if (h < 300) return 'purple';
    return 'pink';
  };
  const ctx = document.getElementById('c').getContext('2d', { willReadFrequently: true });
  const out = {};
  for (const f of flags) {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(f.svg);
    try { await img.decode(); } catch { out[f.code] = 'blue'; continue; }
    ctx.clearRect(0, 0, 80, 60);
    ctx.drawImage(img, 0, 0, 80, 60);
    const d = ctx.getImageData(0, 0, 80, 60).data;
    const counts = {};
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const l = (max + min) / 2;
      const s = max === min ? 0 : (l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min));
      let h = 0;
      if (max !== min) {
        if (max === r) h = ((g - b) / (max - min)) % 6;
        else if (max === g) h = (b - r) / (max - min) + 2;
        else h = (r - g) / (max - min) + 4;
        h = (h * 60 + 360) % 360;
      }
      const k = classify(h, s, l);
      if (k) counts[k] = (counts[k] || 0) + 1;
    }
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    out[f.code] = best ? best[0] : 'navy';
  }
  return out;
}, flags);

await browser.close();
const file = path.join(ROOT, 'src/data/regionColors.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(result, null, 0));
const tally = {};
Object.values(result).forEach((v) => (tally[v] = (tally[v] || 0) + 1));
console.log('wrote', Object.keys(result).length, 'region colours', tally);

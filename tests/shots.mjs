// Visual walkthrough: drives the real game in Chrome and saves screenshots of
// every screen at a given viewport. Usage:
//   node tests/shots.mjs [width] [height] [outDir]
import { chromium } from 'playwright';
import fs from 'node:fs';

const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844);
const OUT = process.argv[4] || `tests/screens/${W}x${H}`;
const URL = process.env.GAME_URL || 'http://localhost:4173/';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: W < 900, isMobile: W < 900 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = async (name) => { await page.waitForTimeout(450); await page.screenshot({ path: `${OUT}/${name}.png` }); };

await page.goto(URL);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('.splash .tap:has-text("Tap")');
await shot('01-splash');
await page.click('.splash');
await page.waitForSelector('.menu');
await shot('02-menu-first');
await page.click('.menu .btn.big');
await page.waitForSelector('#username');
await page.click('.btn.big'); // submit empty → validation
await shot('03-setup-validation');
await page.fill('#username', 'SignalRunner');
await page.fill('input[type=search]', 'braz');
await page.click('.region-item[data-code="br"]');
await shot('04-setup-filled');
await page.click('.btn.big');
await page.waitForSelector('.map');
await shot('05-campaign');
await page.click('.node.current');
await page.waitForSelector('.modal');
await shot('06-level-intro');
await page.click('.modal .btn.big');
await page.waitForSelector('.battle canvas');
await page.waitForTimeout(800);
await shot('07-battle-start');

// perform a real drag from the player tower to the closest neutral tower
const pts = await page.evaluate(() => {
  const { game, renderer } = window.__osw;
  const me = game.towers.find((t) => t.owner === 1);
  const n = game.towers.filter((t) => t.owner === 0).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
  const a = renderer.worldToScreen(me.x, me.y - 30), b = renderer.worldToScreen(n.x, n.y - 30);
  const r = document.querySelector('.battle canvas').getBoundingClientRect();
  return { a: { x: a.x + r.left, y: a.y + r.top }, b: { x: b.x + r.left, y: b.y + r.top } };
});
await page.mouse.move(pts.a.x, pts.a.y);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(pts.a.x + (pts.b.x - pts.a.x) * i / 12, pts.a.y + (pts.b.y - pts.a.y) * i / 12);
await shot('08-battle-drag');
await page.mouse.up();
await page.waitForTimeout(900);
await shot('09-battle-marching');
await page.waitForTimeout(2500);
await shot('10-battle-captured');

// jump to a later level visually (unlock via save) to show richer maps
await page.evaluate(() => {
  const k = 'optimum-signal-wars.save.v1';
  const s = JSON.parse(localStorage.getItem(k));
  for (let i = 1; i <= 9; i++) s.levels[i] = { completed: true, stars: 2, bestTime: 120, plays: 1 };
  s.coins = 900;
  localStorage.setItem(k, JSON.stringify(s));
});
await page.reload();
await page.click('.splash');
await page.waitForSelector('.menu');
await shot('11-menu-returning');
for (const lv of [5, 7, 10]) {
  await page.evaluate((lv) => { window.__go?.('battle', { levelId: lv }); }, lv);
  await page.waitForTimeout(1500);
  await shot(`12-battle-level-${lv}`);
}
// pause menu
await page.keyboard.press('p');
await shot('13-pause');
await page.keyboard.press('p');

// defeat on level 5: hand every player tower to the rival
await page.evaluate(() => window.__go('battle', { levelId: 5 }));
await page.waitForTimeout(800);
await page.evaluate(() => { const { game } = window.__osw; game.towers.forEach((t) => { if (t.owner === 1) t.owner = 2; }); });
await page.waitForTimeout(1600);
await shot('14-defeat');

// victory on level 10 (capture the Grand Core) → TurboCard flow
await page.evaluate(() => window.__go('battle', { levelId: 10 }));
await page.waitForTimeout(800);
await page.evaluate(() => { const { game } = window.__osw; game.towers.find((t) => t.core).owner = 1; });
await page.waitForTimeout(1500);
await shot('15-victory-final');
await page.waitForTimeout(2600);
await shot('16-victory-coins');
const coinsAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('optimum-signal-wars.save.v1')).coins);
console.log('coins after L10 win:', coinsAfter);
await page.click('.result .btn.gold');
await page.waitForSelector('.sachet-area');
await page.waitForTimeout(600);
await shot('17-sachet');
const box = await page.locator('.sachet-area').boundingBox();
const y = box.y + box.height * 0.21;
await page.mouse.move(box.x + box.width * 0.25, y);
await page.mouse.down();
for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width * (0.25 + i * 0.025), y);
await page.screenshot({ path: `${OUT}/18-tearing.png` });
for (let i = 9; i <= 20; i++) await page.mouse.move(box.x + box.width * (0.25 + i * 0.025), y);
await page.mouse.up();
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/19-card-rising.png` });
await page.waitForSelector('.card-reveal');
await page.waitForTimeout(1600);
await shot('20-card-revealed');

for (const s of ['shop', 'profile', 'settings', 'campaign']) {
  await page.evaluate((s) => window.__go(s), s);
  await page.waitForTimeout(700);
  await shot(`21-${s}`);
}
console.log('errors:', errors.length ? errors : 'none');
await browser.close();

// v3 visual check: continuous links (both teams), opposing tracks, bastions, swipe-cut trail.
//   node tests/shots-v3.mjs [width] [height]
import { chromium } from 'playwright';
import fs from 'node:fs';
const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844);
const OUT = `tests/screens/v3-${W}x${H}`;
const URL = process.env.GAME_URL || 'http://localhost:4174/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: W < 900, isMobile: W < 900 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(URL);
await page.evaluate(() => localStorage.setItem('optimum-signal-wars.save.v1', JSON.stringify({ v: 2, profile: { name: 'SignalRunner', region: 'br' }, coins: 500,
  levels: Object.fromEntries(Array.from({ length: 19 }, (_, i) => [i + 1, { completed: true, stars: 2, bestTime: 100, plays: 1 }])) })));
await page.reload();
await page.waitForSelector('.splash .tap:has-text("Tap")'); await page.click('.splash'); await page.waitForSelector('.menu');
async function battle(levelId, name, waits) {
  await page.evaluate((l) => window.__go('battle', { levelId: l }), levelId);
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const { game } = window.__osw;
    const mine = game.towers.filter((t) => t.owner === 1 && t.type !== 'bastion');
    const foe = game.towers.filter((t) => t.owner > 1).sort((a, b) => Math.hypot(a.x - mine[0].x, a.y - mine[0].y) - Math.hypot(b.x - mine[0].x, b.y - mine[0].y))[0];
    const neutral = game.towers.filter((t) => t.owner === 0).sort((a, b) => Math.hypot(a.x - mine[0].x, a.y - mine[0].y) - Math.hypot(b.x - mine[0].x, b.y - mine[0].y));
    game.createLink(1, mine[0].id, foe.id);                    // our link to a rival…
    if (foe) game.createLink(foe.owner, foe.id, mine[0].id);    // …and theirs back: shared road
    if (neutral[0]) game.createLink(1, (mine[1] || mine[0]).id, neutral[0].id);
  });
  for (let i = 0; i < waits.length; i++) { await page.waitForTimeout(waits[i]); await page.screenshot({ path: `${OUT}/${name}-${i + 1}.png` }); }
}
await battle(6, 'L06-bastion', [5000, 6000]);
await battle(15, 'L15-four-teams', [7000]);
// mid-swipe screenshot of the cut trail
await page.evaluate(() => window.__go('battle', { levelId: 2 }));
await page.waitForTimeout(600);
const pts = await page.evaluate(() => {
  const { game, renderer } = window.__osw; const me = game.towers.find((t) => t.owner === 1); const n = game.towers.find((t) => t.owner === 0 && t.type === 'relay');
  game.createLink(1, me.id, n.id);
  const seg = game.linkSegment(game.activeLinks[0]);
  const mx = (seg.ax + seg.bx) / 2, my = (seg.ay + seg.by) / 2;
  const r = document.querySelector('.battle canvas').getBoundingClientRect();
  const a = renderer.worldToScreen(mx - 150, my - 40), b = renderer.worldToScreen(mx + 150, my + 40);
  return { a: { x: a.x + r.left, y: a.y + r.top }, b: { x: b.x + r.left, y: b.y + r.top } };
});
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/L02-link.png` });
await page.mouse.move(pts.a.x, pts.a.y); await page.mouse.down();
for (let i = 1; i <= 6; i++) await page.mouse.move(pts.a.x + (pts.b.x - pts.a.x) * i / 10, pts.a.y + (pts.b.y - pts.a.y) * i / 10);
await page.screenshot({ path: `${OUT}/L02-swipe-mid.png` });
for (let i = 7; i <= 10; i++) await page.mouse.move(pts.a.x + (pts.b.x - pts.a.x) * i / 10, pts.a.y + (pts.b.y - pts.a.y) * i / 10);
await page.mouse.up();
await page.waitForTimeout(250);
await page.screenshot({ path: `${OUT}/L02-after-cut.png` });
console.log('links after cut:', await page.evaluate(() => window.__osw.game.activeLinks.length), 'errors:', errors.length ? errors : 'none');
await browser.close();

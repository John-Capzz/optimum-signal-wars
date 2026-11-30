// v2 visual check: real battles with AI on both sides, screenshots mid-fight.
//   node tests/shots-v2.mjs [width] [height]
import { chromium } from 'playwright';
import fs from 'node:fs';

const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844);
const OUT = `tests/screens/v2-${W}x${H}`;
const URL = process.env.GAME_URL || 'http://localhost:4173/';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: W < 900, isMobile: W < 900 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(URL);
await page.evaluate(() => {
  localStorage.setItem('optimum-signal-wars.save.v1', JSON.stringify({
    v: 2, profile: { name: 'SignalRunner', region: 'br' }, coins: 2500,
    levels: Object.fromEntries(Array.from({ length: 19 }, (_, i) => [i + 1, { completed: true, stars: 2, bestTime: 100, plays: 1 }])),
  }));
});
await page.reload();
await page.waitForSelector('.splash .tap:has-text("Tap")');
await page.click('.splash');
await page.waitForSelector('.menu');

// let the player side be driven by the same AI so the screenshots show a live battle
async function battle(params, name, times) {
  await page.evaluate((p) => window.__go('battle', p), params);
  await page.waitForTimeout(500);
  // drive the player with simple sends so armies meet
  for (let i = 0; i < times.length; i++) {
    await page.evaluate(() => {
      const { game } = window.__osw;
      const mine = game.towers.filter((t) => t.owner === 1);
      const foes = game.towers.filter((t) => t.owner > 1);
      for (const t of mine) {
        const target = foes.sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0]
          || game.towers.find((x) => x.owner === 0);
        if (target) game.send(1, [t.id], target.id, 0.6);
      }
      for (const k of game.tankers.filter((x) => x.owner === 1 && x.state !== 'move' && x.state !== 'siege')) {
        const tgt = foes[0]; if (tgt) game.moveTanker(1, k.id, tgt.id);
      }
    });
    await page.waitForTimeout(times[i]);
    await page.screenshot({ path: `${OUT}/${name}-${i + 1}.png` });
  }
}
await battle({ levelId: 5 }, 'L05-crossroads', [3500, 2500]);
await battle({ levelId: 7 }, 'L07-tankers', [4000, 4000]);
await battle({ levelId: 16 }, 'L16-four-teams', [5000, 5000]);
await battle({ levelId: 20 }, 'L20-final', [5000]);
// tower menu with Stop deploying
await page.evaluate(() => {
  const { game } = window.__osw; const t = game.towers.find((x) => x.owner === 1);
  game.sendCount(1, t.id, game.towers.find((x) => x.owner !== 1).id, 25);
});
// settings with volume sliders, shop with tanker upgrades, campaign with 20 + challenge
await page.evaluate(() => window.__go('settings')); await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/settings.png` });
await page.evaluate(() => window.__go('shop')); await page.waitForTimeout(600);
await page.evaluate(() => document.querySelector('.scroll').scrollTo(0, 99999)); await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/shop-tankers.png` });
await page.evaluate(() => window.__go('campaign')); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/campaign-top.png` });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();

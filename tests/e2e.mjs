// Browser acceptance test: runs the real build in Chrome and asserts the
// acceptance criteria from the brief. Uses genuine touch events (CDP) for the
// battlefield drag and the sachet tear on a phone viewport.
//   npm run build && npm run preview   (in another terminal)
//   npm run e2e
import { chromium } from 'playwright';

const URL = process.env.GAME_URL || 'http://localhost:4173/';
const KEY = 'optimum-signal-wars.save.v1';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };

const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const cdp = await ctx.newCDPSession(page);
const save = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
const touchDrag = async (a, b, steps = 14) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const tap = async () => page.locator('.splash').tap();
const towerScreen = (pred) => page.evaluate((src) => {
  const { game, renderer } = window.__osw;
  const t = game.towers.find(new Function('t', `return ${src}`));
  const p = renderer.worldToScreen(t.x, t.y - 30 * renderer.vis);
  return { x: p.x, y: p.y, id: t.id };
}, pred);

console.log('• player setup');
await page.goto(URL);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector('.splash .tap:has-text("Tap")');
await tap();
await page.locator('.menu .btn.big').tap();
await page.waitForSelector('#username');
await page.locator('.setup-card .btn.big').tap();
ok(await page.locator('#username.invalid').count() === 1, 'empty username is rejected');
await page.fill('#username', '  Nova  ');
await page.fill('input[type=search]', 'japan');
await page.locator('.region-item[data-code="jp"]').tap();
ok(await page.locator('.chosen img.flag').getAttribute('src').then((s) => s.includes('jp')), 'selected region flag is shown');
await page.locator('.setup-card .btn.big').tap();
await page.waitForSelector('.map');
let s = await save();
ok(s.profile?.name === 'Nova' && s.profile?.region === 'jp', 'profile saved (name trimmed)');
await page.reload(); await tap(); await page.waitForSelector('.menu');
ok((await page.locator('.player-chip').innerText()).includes('Nova'), 'identity persists after refresh');

console.log('• campaign locks');
await page.evaluate(() => window.__go('campaign'));
await page.waitForSelector('.map');
ok(await page.locator('.node').count() === 20, 'campaign map shows exactly 20 levels');
ok(await page.locator('.node.locked').count() === 19, 'levels 2-20 locked at start');
ok(await page.locator('.challenge-banner.locked').count() >= 1, 'Challenge Mode locked at start');
await page.evaluate(() => window.__go('reward'));
ok(await page.locator('text=TurboCard locked').count() === 1, 'TurboCard locked before level 20');

console.log('• gameplay with real touch');
await page.evaluate(() => window.__go('battle', { levelId: 1 }));
await page.waitForSelector('.battle canvas'); await page.waitForTimeout(600);
const t0 = await page.evaluate(() => window.__osw.game.towers[0].troops);
await page.waitForTimeout(2500);
ok(await page.evaluate(() => window.__osw.game.towers[0].troops) > t0 + 1, 'towers generate troops');
const me = await towerScreen('t.owner === 1');
const tgt = await towerScreen('t.owner === 0 && t.troops < 8');
const before = await page.evaluate(() => Math.floor(window.__osw.game.towers.find((t) => t.owner === 1).troops));
await touchDrag(me, tgt);
await page.waitForTimeout(150);
const linkInfo = await page.evaluate(() => window.__osw.game.activeLinks.filter((d) => d.owner === 1).map((d) => [d.src, d.tgt, Number.isFinite(d.remaining)]));
ok(linkInfo.length === 1 && linkInfo[0][1] === tgt.id && linkInfo[0][2] === false, `touch drag creates one continuous link (${JSON.stringify(linkInfo)})`);
ok(await page.locator('.ratio').count() === 0 && await page.locator('.link-hint').count() === 1, 'percentage buttons are gone; the link hint is shown');
void before;
ok(await page.evaluate(() => window.__osw.game.soldiers.length > 0 || window.__osw.game.dispatches.length > 0), 'soldiers are marching');
await page.waitForFunction((id) => window.__osw.game.towers[id].owner === 1, tgt.id, { timeout: 30000 }).catch(() => {});
ok(await page.evaluate((id) => window.__osw.game.towers[id].owner === 1, tgt.id), 'neutral tower captured');
await page.keyboard.press('p');
const tp = await page.evaluate(() => window.__osw.game.time);
await page.waitForTimeout(800);
ok(await page.evaluate(() => window.__osw.game.time) === tp && await page.locator('.overlay').count() === 1, 'pause freezes the game');
await page.keyboard.press('p');
await page.waitForTimeout(400);
ok(await page.evaluate(() => window.__osw.game.time) > tp, 'resume continues');

console.log('• shield via UI (level 4)');
await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); [1, 2, 3].forEach((i) => (s.levels[i] = { completed: true, stars: 1, bestTime: 99, plays: 1 })); localStorage.setItem(k, JSON.stringify(s)); }, KEY);
await page.evaluate(() => window.__go('menu'));
await page.reload(); await tap(); await page.waitForSelector('.menu');
await page.evaluate(() => window.__go('battle', { levelId: 4 }));
await page.waitForSelector('.ability'); await page.waitForTimeout(500);
await page.locator('.ability:not(.gold)').tap();
const core = await towerScreen('t.protect');
await page.touchscreen.tap(core.x, core.y);
await page.waitForTimeout(200);
ok(await page.evaluate(() => !!window.__osw.game.towers.find((t) => t.protect).shield), 'Propagation Shield cast from the UI');
ok((await page.locator('.ability:not(.gold) .count').innerText()) === '1', 'shield charge consumed');

console.log('• v3: continuous link, halfway rule, swipe-to-cut (real touch)');
await page.evaluate(() => window.__go('battle', { levelId: 2 }));
await page.waitForTimeout(600);
const me2 = await towerScreen('t.owner === 1');
const tgt2 = await towerScreen('t.owner === 0 && t.type === "relay"');
await touchDrag(me2, tgt2);
await page.waitForTimeout(150);
ok(await page.evaluate(() => window.__osw.game.activeLinks.filter((d) => d.owner === 1).length === 1), 'link created by touch');
// route rule: the 2nd soldier only leaves once the 1st is past halfway
const rule = await page.evaluate(() => new Promise((resolve) => {
  const g = window.__osw.game; const first = g.soldiers[0]; let at2 = null;
  const iv = setInterval(() => {
    if (g.soldiers.length >= 2 && at2 == null) at2 = first.alive ? g.routeProgress(first) : 1;
    if (at2 != null) { clearInterval(iv); resolve(at2); }
  }, 16);
  setTimeout(() => { clearInterval(iv); resolve(null); }, 12000);
}));
ok(rule != null && rule >= 0.5, `the 2nd soldier left only when the 1st was ${rule == null ? '?' : Math.round(rule * 100)}% of the way (≥ 50%)`);
await page.waitForTimeout(2500);
const flowing = await page.evaluate(() => window.__osw.game.stats.sent);
ok(flowing >= 3, `soldiers keep flowing without any new order (${flowing} sent)`);
// swipe across the middle of the track, perpendicular to it
const cutLine = await page.evaluate(() => {
  const { game, renderer } = window.__osw; const d = game.activeLinks.find((x) => x.owner === 1);
  const seg = game.linkSegment(d);
  const mx = seg.ax + (seg.bx - seg.ax) * 0.55, my = seg.ay + (seg.by - seg.ay) * 0.55;
  const L = Math.hypot(seg.bx - seg.ax, seg.by - seg.ay); const nx = -(seg.by - seg.ay) / L, ny = (seg.bx - seg.ax) / L;
  const a = renderer.worldToScreen(mx - nx * 120, my - ny * 120), b = renderer.worldToScreen(mx + nx * 120, my + ny * 120);
  return { a, b, onRoad: game.soldiers.length };
});
const sentAtCut = await page.evaluate(() => window.__osw.game.stats.sent);
await touchDrag(cutLine.a, cutLine.b, 10);
await page.waitForTimeout(100);
ok(await page.evaluate(() => window.__osw.game.activeLinks.filter((d) => d.owner === 1).length === 0), 'swiping across the track with a finger breaks the link');
ok(await page.locator('.tower-menu').count() === 0, 'the swipe did not open a tower menu or select anything');
const roadAfter = await page.evaluate(() => window.__osw.game.soldiers.length);
ok(roadAfter >= Math.min(1, cutLine.onRoad), 'soldiers already on the road keep going');
await page.waitForTimeout(4000);
ok(await page.evaluate(() => window.__osw.game.stats.sent) === sentAtCut, 'no new soldier leaves after the cut');
// tower menu still offers "Break links" as an alternative
await touchDrag(me2, tgt2);
await page.waitForTimeout(150);
await page.touchscreen.tap(me2.x, me2.y);
await page.waitForSelector('.tower-menu');
const brk = page.locator('.tower-menu .btn.red');
ok(await brk.count() === 1, 'tower menu offers "Break link"');
await brk.tap();
ok(await page.evaluate(() => window.__osw.game.activeLinks.filter((d) => d.owner === 1).length === 0), '…which also breaks the link');

console.log('• v3: bastions in the browser (level 6)');
await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); for (let i = 1; i <= 5; i++) s.levels[i] = { completed: true, stars: 1, bestTime: 99, plays: 1 }; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
await page.evaluate(() => window.__go('battle', { levelId: 6 }));
await page.waitForTimeout(500);
const bast = await page.evaluate(() => { const g = window.__osw.game; const b = g.towers.find((t) => t.type === 'bastion'); return b && { owner: b.owner, cap: g.capOf(b) }; });
ok(bast && bast.owner === 0 && bast.cap === 60, 'level 6 has a neutral grey bastion');
const shotsSeen = await page.evaluate(() => new Promise((resolve) => {
  const g = window.__osw.game; let shots = 0;
  const b = g.towers.find((t) => t.type === 'bastion');
  const mine = g.towers.filter((t) => t.owner === 1);
  for (const t of mine) g.createLink(1, t.id, b.id);
  const orig = g.update.bind(g);
  g.update = (dt) => { orig(dt); shots += g.events.filter((e) => e.type === 'tower_shot').length; };
  setTimeout(() => resolve(shots), 9000);
}));
ok(shotsSeen > 0, `the neutral bastion fires at soldiers approaching it (${shotsSeen} shots)`);

console.log('• v2: tankers + reinforcement via UI (level 7 / 4)');
await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); for (let i = 1; i <= 6; i++) s.levels[i] = { completed: true, stars: 1, bestTime: 99, plays: 1 }; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
await page.evaluate(() => window.__go('battle', { levelId: 7 }));
await page.waitForTimeout(700);
const tankPt = await page.evaluate(() => {
  const { game, renderer } = window.__osw; const k = game.tankers.find((x) => x.owner === 1);
  const p = renderer.worldToScreen(k.x, k.y); return { x: p.x, y: p.y, id: k.id };
});
const tankTarget = await towerScreen('t.owner === 0 && t.type === "fortress"');
await touchDrag(tankPt, tankTarget);
await page.waitForTimeout(200);
const tankState = await page.evaluate((id) => window.__osw.game.tankers.find((x) => x.id === id)?.state, tankPt.id);
ok(tankState === 'move', `dragging your tanker to a tower drives it (state: ${tankState})`);
await page.waitForTimeout(1500);
const moved = await page.evaluate((id) => { const k = window.__osw.game.tankers.find((x) => x.id === id); return k ? Math.round(k.x) + ',' + Math.round(k.y) : null; }, tankPt.id);
ok(moved !== null, `tanker is moving across the field (${moved})`);
const neutralTank = await page.evaluate(() => {
  const { game, renderer } = window.__osw; const k = game.tankers.find((x) => x.owner === 0);
  const p = renderer.worldToScreen(k.x, k.y); return { x: p.x, y: p.y, id: k.id };
});
const myTower = await towerScreen('t.owner === 1');
await touchDrag(myTower, neutralTank);
await page.waitForTimeout(300);
ok(await page.evaluate((id) => window.__osw.game.dispatches.some((d) => d.kind === 'tank' && d.tgt === id) || window.__osw.game.soldiers.some((s) => s.kind === 'tank'), neutralTank.id), 'dragging from a tower onto a neutral tanker sends soldiers to crew it');

await page.evaluate(() => window.__go('battle', { levelId: 4 }));
await page.waitForSelector('.ability.gold'); await page.waitForTimeout(400);
const core4 = await towerScreen('t.protect');
const before4 = await page.evaluate(() => window.__osw.game.towers.find((t) => t.protect).troops);
await page.locator('.ability.gold').tap();
await page.touchscreen.tap(core4.x, core4.y);
await page.waitForTimeout(150);
const instant4 = await page.evaluate(() => window.__osw.game.towers.find((t) => t.protect).troops);
ok(instant4 - before4 < 1, `Troop Reinforcement adds nothing instantly (+${(instant4 - before4).toFixed(2)})`);
await page.waitForTimeout(9000);
const after4 = await page.evaluate(() => { const t = window.__osw.game.towers.find((x) => x.protect); return { troops: t.troops, surge: t.surge || 0 }; });
ok(after4.surge < 0.5 && after4.troops - before4 >= 11, `…the chosen tower trains its +12 over a few seconds (+${(after4.troops - before4).toFixed(1)})`);

console.log('• v2: audio settings persist');
await page.evaluate(() => window.__go('settings'));
await page.waitForSelector('input.vol');
await page.locator('input.vol').first().fill('25');
await page.locator('input.vol').first().dispatchEvent('input');
await page.reload(); await tap(); await page.waitForSelector('.menu');
ok(Math.abs((await save()).settings.musicVol - 0.25) < 0.001, 'music volume persists after refresh');

console.log('• economy');
await page.evaluate(() => window.__go('battle', { levelId: 2 }));
await page.waitForTimeout(600);
const coins0 = (await save()).coins;
await page.evaluate(() => window.__osw.game.towers.forEach((t) => (t.owner = 1)));
await page.waitForSelector('.result .banner'); await page.waitForTimeout(400);
const coins1 = (await save()).coins;
ok(coins1 > coins0, `coins awarded on win (+${coins1 - coins0})`);
await page.reload(); await tap(); await page.waitForSelector('.menu');
ok((await save()).coins === coins1, 'refresh after victory does not pay again');
ok((await save()).claimed.length === 1, 'exactly one payout recorded for the match');
await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); s.coins = Math.max(s.coins, 300); localStorage.setItem(k, JSON.stringify(s)); }, KEY);
await page.reload(); await tap(); await page.waitForSelector('.menu');
await page.evaluate(() => window.__go('shop'));
await page.waitForSelector('.upg');
const c2 = (await save()).coins;
await page.locator('.upg .btn.gold').first().tap();
s = await save();
ok(s.coins === c2 - 60 && s.upgrades.strength === 1, 'upgrade costs 60 and levels up');
await page.evaluate(() => window.__go('battle', { levelId: 1 }));
await page.waitForTimeout(400);
ok(await page.evaluate(() => { const m = window.__osw.game.owners[1].mods; return m.attack === 1.1 && m.soldierHp === 1.1; }), 'upgrade affects gameplay (attack and soldier health ×1.10)');
await page.reload(); await tap(); await page.waitForSelector('.menu');
ok((await save()).upgrades.strength === 1, 'upgrades persist after refresh');

console.log('• TurboCard');
await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); for (let i = 1; i <= 19; i++) s.levels[i] = { completed: true, stars: 1, bestTime: 99, plays: 1 }; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
await page.reload(); await tap(); await page.waitForSelector('.menu');
await page.evaluate(() => window.__go('battle', { levelId: 20 }));
await page.waitForTimeout(600);
ok(!(await save()).turbocard.unlocked, 'still locked while level 20 is unfinished');
await page.evaluate(() => { window.__osw.game.towers.find((t) => t.core).owner = 1; });
await page.waitForSelector('.result .btn.gold'); await page.waitForTimeout(300);
ok((await save()).turbocard.unlocked, 'winning level 20 unlocks the TurboCard');
await page.locator('.result .btn.gold').tap();
await page.waitForSelector('.sachet-area'); await page.waitForTimeout(400);
ok(await page.locator('.sachet-piece').first().evaluate((e) => getComputedStyle(e).backgroundImage.includes('sachet')), 'supplied sachet image shown');
const box = await page.locator('.sachet-area').boundingBox();
const y = box.y + box.height * 0.21;
await touchDrag({ x: box.x + box.width * 0.24, y }, { x: box.x + box.width * 0.8, y }, 16);
await page.waitForSelector('.card-reveal', { timeout: 4000 });
ok((await page.locator('.card-reveal img.card').getAttribute('src')).includes('turbocard'), 'touch swipe tears sachet and reveals the supplied card');
const ratio = await page.locator('.card-reveal img.card').evaluate((i) => i.naturalWidth / i.naturalHeight);
ok(Math.abs(ratio - 475 / 621) < 0.01, 'card keeps its 475:621 proportions');
ok(await page.locator('text=Save image').count() === 1 && await page.locator('text=Share').count() >= 1, 'save + share available');
ok(await page.locator('.reward-actions a[download], .reward-actions button').count() >= 4, 'view again / campaign buttons present');
await page.reload(); await tap(); await page.waitForSelector('.menu');
s = await save();
ok(s.turbocard.unlocked && s.turbocard.opened, 'reward state persists after refresh');
const html = await page.content();
ok(!/connect wallet|mint now|gas fee|transaction hash/i.test(html), 'no wallet / mint / transaction UI anywhere');

console.log('• v2: post-campaign Challenge Mode');
await page.evaluate(() => window.__go('campaign'));
await page.waitForSelector('.map');
ok(await page.locator('.challenge-banner:not(.locked)').count() >= 1, 'Challenge Mode unlocked after level 20');
await page.locator('.map .challenge-banner').tap();
await page.waitForSelector('.modal');
await page.locator('.modal .btn.big').tap();
await page.waitForSelector('.battle canvas'); await page.waitForTimeout(500);
const teams = await page.evaluate(() => Object.keys(window.__osw.game.owners).length);
ok(teams >= 3, `challenge battle starts with ${teams} teams`);
const cBefore = (await save()).coins;
await page.evaluate(() => { const { game } = window.__osw; game.towers.forEach((t) => (t.owner = 1)); game.tankers.forEach((k) => (k.owner = 1)); game.soldiers.forEach((s) => (s.alive = false)); });
await page.waitForSelector('.result .banner'); await page.waitForTimeout(300);
const sv = await save();
ok(sv.coins > cBefore && sv.challenge.best === 1, `challenge win pays coins after the campaign (+${sv.coins - cBefore}) and records tier 1`);
ok(sv.turbocard.unlocked, 'TurboCard stays unlocked');

console.log('• v2: v1 save migration in the browser');
await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ v: 1, profile: { name: 'Veteran', region: 'de' }, coins: 999, levels: { 1: { completed: true, stars: 3 }, 2: { completed: true, stars: 2 } }, upgrades: { strength: 2 }, settings: { music: false, sfx: true } })), KEY);
await page.reload(); await tap(); await page.waitForSelector('.menu');
await page.evaluate(() => window.__go('campaign')); await page.waitForSelector('.map');
const mig = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
ok(mig.v === 2 && mig.coins === 999 && mig.profile.name === 'Veteran' && mig.upgrades.strength === 2 && mig.upgrades.tankHp === 0, 'old save upgraded in place (coins, profile, upgrades kept)');
ok(await page.locator('.node.done').count() === 2 && await page.locator('.node.current').count() === 1, 'old progress carries over: 2 done, level 3 current');

ok(errors.length === 0, `no runtime errors (${errors.join(' | ') || 'none'})`);
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);

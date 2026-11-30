// The battlefield screen: owns the game loop and wires engine ⇄ renderer ⇄
// input ⇄ AI ⇄ audio ⇄ HUD.
import { h, icon, iconButton, button, coin, coinPill, flagEl, toast } from '../dom.js';
import { Game } from '../../game/engine.js';
import { AIController } from '../../game/ai.js';
import { objectiveStatus, starsFor } from '../../game/objectives.js';
import { PLAYER_ID, NEUTRAL_ID, TOWER_TYPES, POWERUP_INFO, REINFORCE_AMOUNT, TANK_DMG, TANK_RANGE } from '../../game/constants.js';
import { Renderer } from '../../render/renderer.js';
import { BattleInput } from '../../input/input.js';
import { getLevel, LEVELS, objectiveLabel } from '../../data/levels.js';
import { challengeLevel } from '../../data/challenge.js';
import { getRegion, pickOpponents } from '../../data/regions.js';
import { TEAM_PALETTE } from '../../data/palette.js';
import { modsFromUpgrades } from '../../data/upgrades.js';
import { flagImage, BRAND } from '../../core/assets.js';
import { store } from '../../core/store.js';
import { formatTime } from '../../core/math.js';
import { sfx, setMusic, applySettings } from '../../audio/audio.js';
import { go } from '../router.js';
import { volumeSlider } from '../volume.js';


export function battleScreen({ levelId, challenge }) {
  const level = challenge ? challengeLevel(challenge) : getLevel(levelId);
  const replayParams = challenge ? { challenge } : { levelId: level.id };
  const save = store.get();
  const prof = save.profile;
  const playerRegion = getRegion(prof.region);
  const rivals = pickOpponents(prof.region, challenge ? 100 + challenge : level.id, level.enemies.length);
  const landscape = window.innerWidth > window.innerHeight * 1.05;

  // ----- game setup -----
  const owners = { [PLAYER_ID]: { mods: modsFromUpgrades(save.upgrades), shields: level.player.shields, reinforces: level.player.reinforces || 0 } };
  level.enemies.forEach((e, i) => (owners[i + 2] = { shields: e.shields || 0, reinforces: e.reinforces || 0 }));
  const game = new Game({ level, landscape, owners, seed: (Math.random() * 2 ** 31) | 0 });
  const display = {
    [PLAYER_ID]: { pal: TEAM_PALETTE[playerRegion.colorId], flag: flagImage(playerRegion.code), name: prof.name, code: playerRegion.code },
  };
  rivals.forEach((r, i) => (display[i + 2] = { pal: TEAM_PALETTE[r.colorId], flag: flagImage(r.code), name: r.name, code: r.code }));
  const ais = level.enemies.map((e, i) => new AIController(game, i + 2, e.ai));
  const pool = level.powerups?.pool || [];
  const hasShieldUI = level.player.shields > 0 || pool.includes('shield');
  const hasReinforceUI = (level.player.reinforces || 0) > 0 || pool.includes('reinforce');
  const matchId = `${level.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  // ----- DOM -----
  const canvas = h('canvas', { 'aria-label': 'Battlefield' });
  const objName = h('div.name', `Level ${level.id} · ${level.name}`);
  const objText = h('div.text', '');
  const objBar = h('i');
  const power = h('div.power', { title: 'Army strength' });
  const powerSegs = {};
  for (const id of Object.keys(game.owners)) {
    const seg = h('i', { style: { background: display[id].pal.main, flexGrow: 1 } });
    powerSegs[id] = seg; power.append(seg);
  }
  const pauseBtn = iconButton('pause', 'Pause (P)', () => pause());
  const hudTop = h('div.hud-top', {}, pauseBtn,
    h('div.hud-obj', {}, objName, objText, h('div.bar', {}, objBar), power),
    h('div.player-chip', { style: { boxShadow: 'none' } }, flagEl(playerRegion.code), h('span', prof.name)));

  // links replace the old 25/50/75/100 % buttons: a short reminder of the two gestures
  const linkHint = h('div.link-hint', {}, h('b', 'Drag'), ' tower → tower to link · ', h('b', 'Swipe'), ' a track to break it');
  const shieldCount = h('span.count', '0');
  const shieldBtn = h('button.ability', { 'aria-label': 'Propagation Shield (S)', title: 'Propagation Shield · key S', on: { click: () => armShield() } }, icon('shield'), shieldCount);
  const reinCount = h('span.count', '0');
  const reinBtn = h('button.ability.gold', { 'aria-label': `Troop Reinforcement +${REINFORCE_AMOUNT} (R)`, title: `Troop Reinforcement: +${REINFORCE_AMOUNT} soldiers, key R`, on: { click: () => armReinforce() } }, icon('reinforce'), reinCount);
  const hudBottom = h('div.hud-bottom', {}, linkHint, hasShieldUI ? shieldBtn : null, hasReinforceUI ? reinBtn : null);
  // active power-up chips (player first, rivals in their colour)
  const effects = h('div.effects');

  const el = h('section.battle', {}, canvas, hudTop, hudBottom, effects);

  // ----- renderer + input -----
  const renderer = new Renderer(canvas, game, display, level.biome);
  let shieldArmed = false;
  let reinArmed = false;
  let selected = null;
  let towerMenu = null;
  let paused = false;
  let ended = false;
  let raf = 0;
  let last = 0;
  let overlay = null;

  const input = new BattleInput(canvas, renderer, game, {
    onSelect: () => { closeTowerMenu(); sfx('select'); },
    onAddSource: () => sfx('tap'),
    onTap: (id) => {
      if (shieldArmed) { castShield(id); return; }
      if (reinArmed) { castReinforce(id); return; }
      openTowerMenu(id);
    },
    onEmptyTap: (id) => {
      closeTowerMenu();
      if (shieldArmed || reinArmed) { shieldArmed = false; reinArmed = false; updateShieldBtn(); }
      if (id != null && game.towers[id].owner !== PLAYER_ID) toast(el, 'Drag from one of YOUR towers to this one');
    },
    onSend: (sources, target) => {
      let made = 0, why = '';
      for (const sid of sources) {
        const src = game.towers[sid];
        if (game.isBastion(src)) { why = 'Soldiers can’t leave a Bastion — link other towers INTO it'; continue; }
        if (!game.canLink(src, game.towers[target])) { why = 'Blocked by terrain — no route'; continue; }
        if (game.hasLink(PLAYER_ID, sid, target)) { made++; continue; }
        if (game.createLink(PLAYER_ID, sid, target)) made++;
        else why = 'A tower can run at most 3 links — swipe one away first';
      }
      if (made) { sfx('send'); tut.onSend(); }
      else { sfx('deny'); toast(el, why || 'Can’t link there'); }
    },
    onSendTank: (sources, tankId) => {
      let made = 0;
      for (const sid of sources) if (!game.isBastion(game.towers[sid]) && game.createLink(PLAYER_ID, sid, tankId, 'tank')) made++;
      if (made) { sfx('send'); toast(el, 'Linked to the tanker — the link ends once it is yours'); } else { sfx('deny'); toast(el, 'No route to that tanker'); }
    },
    onCut: (linkId) => {
      if (game.breakLink(PLAYER_ID, linkId)) { sfx('tearTick'); sfx('tap', 0.05); tut.onCut(); }
    },
    onTankMove: (tankId, towerId) => {
      if (game.moveTanker(PLAYER_ID, tankId, towerId)) { sfx('tankMove'); }
      else { sfx('deny'); toast(el, 'The tanker has no route there'); }
    },
    onTankTap: (tankId) => {
      const k = game.tankers.find((x) => x.id === tankId);
      if (k) toast(el, `Tanker ${Math.ceil(k.hp)}/${Math.round(k.maxHp)} HP, ${Math.round(TANK_DMG * game.tankDmgOf(PLAYER_ID))} dmg, range ${TANK_RANGE}. Drag it to a tower to drive there.`);
    },
    onCancel: () => {},
  });

  function updateShieldBtn() {
    const n = game.owners[PLAYER_ID].shields;
    shieldCount.textContent = String(n);
    shieldBtn.disabled = n <= 0;
    shieldBtn.classList.toggle('armed', shieldArmed);
    const r = game.owners[PLAYER_ID].reinforces;
    reinCount.textContent = String(r);
    reinBtn.disabled = r <= 0;
    reinBtn.classList.toggle('armed', reinArmed);
  }
  function armReinforce() {
    if (game.owners[PLAYER_ID].reinforces <= 0) { sfx('deny'); toast(el, 'Collect a gold + pickup to get reinforcements'); return; }
    reinArmed = !reinArmed; shieldArmed = false;
    sfx(reinArmed ? 'select' : 'tap');
    updateShieldBtn();
    if (reinArmed) toast(el, `Tap one of your towers: it trains +${REINFORCE_AMOUNT} soldiers over a few seconds`);
    closeTowerMenu();
  }
  function castReinforce(id) {
    if (game.useReinforce(PLAYER_ID, id)) { sfx('reinforcePower'); reinArmed = false; updateShieldBtn(); }
    else sfx('deny');
  }
  function armShield() {
    if (game.owners[PLAYER_ID].shields <= 0) { sfx('deny'); return; }
    shieldArmed = !shieldArmed; reinArmed = false;
    sfx(shieldArmed ? 'select' : 'tap');
    updateShieldBtn();
    if (shieldArmed) toast(el, 'Tap one of your towers to shield it');
    closeTowerMenu();
  }
  function castShield(id) {
    if (game.castShield(PLAYER_ID, id)) { sfx('shield'); shieldArmed = false; updateShieldBtn(); }
    else { sfx('deny'); }
  }

  // ----- tower menu -----
  function openTowerMenu(id) {
    closeTowerMenu();
    const t = game.towers[id];
    if (t.owner !== PLAYER_ID) return;
    selected = id;
    const type = TOWER_TYPES[t.type];
    const cost = game.upgradeCost(t);
    const upBtn = cost == null
      ? button('Max level', { cls: 'small silver block', disabled: true })
      : button(`Upgrade · ${cost} troops`, { cls: 'small green block', icon: 'upgrade', disabled: game.availableAt(t) < cost, on: () => {
        if (game.upgradeTower(PLAYER_ID, id)) { sfx('upgrade'); closeTowerMenu(); } else sfx('deny');
      } });
    const extra = [];
    if (game.owners[PLAYER_ID].shields > 0 && !t.shield) {
      extra.push(button(`Shield (${game.owners[PLAYER_ID].shields})`, { cls: 'small block', icon: 'shield', on: () => { castShield(id); closeTowerMenu(); } }));
    }
    if (game.owners[PLAYER_ID].reinforces > 0) {
      extra.push(button(`Reinforce +${REINFORCE_AMOUNT}`, { cls: 'small gold block', icon: 'reinforce', on: () => { castReinforce(id); closeTowerMenu(); } }));
    }
    const outLinks = game.linksFrom(id, PLAYER_ID).length;
    if (outLinks > 0) {
      extra.push(button(`Break ${outLinks} link${outLinks > 1 ? 's' : ''}`, { cls: 'small red block', icon: 'close', on: () => { game.cancelOrders(PLAYER_ID, id); sfx('tap'); closeTowerMenu(); } }));
    }
    const p = renderer.worldToScreen(t.x, t.y - 95);
    towerMenu = h('div.tower-menu.card', { style: { left: `${Math.max(120, Math.min(renderer.cssW - 120, p.x))}px`, top: `${Math.max(250, p.y)}px` } },
      h('h4', `${type.name} · Lv ${t.level}`),
      h('div.stats', game.isBastion(t) ? `Defensive tower · holds ${game.capOf(t)}` : `Produces ${game.prodOf(t).toFixed(1)}/s · holds ${game.capOf(t)}`,
        h('br'), `Wall strength ×${game.defOf(t).toFixed(2)}`,
        game.isBastion(t) ? [h('br'), 'Shoots enemy soldiers in its ring. Soldiers can’t leave it — link other towers in to keep it manned.'] : null,
        t.type === 'gateway' ? [h('br'), 'Link to another of your Gateways to warp.'] : null),
      h('div', { style: { display: 'grid', gap: '10px' } }, upBtn, extra));
    el.append(towerMenu);
  }
  function closeTowerMenu() { towerMenu?.remove(); towerMenu = null; selected = null; }

  // ----- tutorial (level 1) -----
  const tut = makeTutorial();
  function makeTutorial() {
    if (!level.tutorial) return { onSend() {}, onCapture() {}, onCut() {}, update() {} };
    const layer = h('div.tut');
    const bubble = h('div.bubble', 'Press your tower and drag to a grey tower to link them.');
    const hand = h('div.hand', {}, icon('hand'));
    layer.append(bubble, hand);
    el.append(layer);
    let step = 0, t0 = 0, hideAt = 0;
    const src = game.towers.find((t) => t.owner === PLAYER_ID);
    const dst = game.towers.filter((t) => t.owner === NEUTRAL_ID).sort((a, b) => Math.hypot(a.x - src.x, a.y - src.y) - Math.hypot(b.x - src.x, b.y - src.y))[0];
    return {
      onSend() { if (step === 0) { step = 1; hand.remove(); bubble.textContent = 'Linked! Soldiers keep flowing along the track, one after another, until you break it.'; } },
      onCapture() { if (step <= 1) { step = 2; bubble.textContent = 'Captured! Link onwards to the next tower. Swipe across a track any time to break that link.'; hideAt = game.time + 9; } },
      onCut() { if (step >= 1 && step < 3) { bubble.textContent = 'Link broken — soldiers already on the road keep going.'; hideAt = game.time + 4; step = 2; } },
      update(dt) {
        t0 += dt;
        const a = renderer.worldToScreen(src.x, src.y - 30), b = renderer.worldToScreen(dst.x, dst.y - 30);
        if (step === 0) {
          const k = (t0 % 2.2) / 1.6;
          const e = Math.min(1, k);
          hand.style.left = `${a.x + (b.x - a.x) * e}px`;
          hand.style.top = `${a.y + (b.y - a.y) * e}px`;
          hand.style.opacity = k > 1 ? '0' : '1';
        }
        // sit just above the bottom HUD so the towers being taught stay visible
        bubble.style.top = 'auto';
        bubble.style.bottom = `${el.getBoundingClientRect().bottom - hudBottom.getBoundingClientRect().top + 10}px`;
        if (step === 2 && game.time > hideAt) { layer.remove(); step = 3; }
      },
    };
  }

  // ----- events → audio / fx / HUD -----
  function processEvents() {
    for (const e of game.events) {
      renderer.handleEvent(e);
      switch (e.type) {
        case 'capture':
          if (e.to === PLAYER_ID) { sfx('capture', 0.12); tut.onCapture(); }
          else if (e.from === PLAYER_ID) sfx('lost', 0.2);
          else sfx('enemyCapture', 0.2);
          break;
        case 'hit': sfx('hit', 0.06); break;
        case 'deploy': if (e.owner === PLAYER_ID) sfx('deploy', 0.07); break;
        case 'tower_shot': sfx('hit', 0.12); break;
        case 'link_broken': if (e.owner === PLAYER_ID && e.reason === 'lost') toast(el, 'A link ended: its tower was captured'); break;
        case 'engage': sfx('clash', 0.12); break;
        case 'strike': sfx('strike', 0.09); break;
        case 'death': sfx('death', 0.08); break;
        case 'shot': sfx('tankShot', 0.12); break;
        case 'tank_order': if (e.owner !== PLAYER_ID) sfx('tankMove', 0.5); break;
        case 'tank_capture': sfx('tankCapture'); if (e.owner === PLAYER_ID) toast(el, 'Tanker captured! Drag it to a tower to drive.'); break;
        case 'tank_destroyed': sfx('tankDestroyed'); break;
        case 'powerup':
          sfx(e.owner === PLAYER_ID ? 'powerup' : 'enemyCapture', 0.2);
          if (e.owner === PLAYER_ID && e.kind !== 'burst') toast(el, `${POWERUP_INFO[e.kind].name}: ${POWERUP_INFO[e.kind].desc}`);
          if (e.kind === 'rapid' && e.owner === PLAYER_ID) sfx('rapid');
          if (e.kind === 'tankBoost' && e.owner === PLAYER_ID) sfx('tankBoost');
          break;
        case 'reinforce_power': if (e.owner !== PLAYER_ID) sfx('reinforcePower', 0.3); break;
        case 'reinforce': sfx('reinforce', 0.12); break;
        case 'burst': sfx('burst'); break;
        case 'shield_on': if (e.owner !== PLAYER_ID) sfx('shield'); break;
        case 'shield_pop': sfx('shieldPop'); break;
        case 'warp': sfx('warp'); break;
        case 'upgrade': if (e.owner !== PLAYER_ID) sfx('upgrade', 0.3); break;
        case 'eliminated': toast(el, `${display[e.owner].name} has been knocked out!`); break;
        case 'game_over': endGame(e.result); break;
        default: break;
      }
    }
    game.events.length = 0;
  }

  let hudTimer = 0;
  function updateHud(dt) {
    hudTimer -= dt;
    if (hudTimer > 0) return;
    hudTimer = 0.2;
    const st = objectiveStatus(game);
    objText.textContent = st.text;
    objBar.style.width = `${Math.round(st.progress * 100)}%`;
    for (const id of Object.keys(game.owners)) powerSegs[id].style.flexGrow = String(Math.max(0.001, game.strengthOf(+id)));
    renderEffects();
    updateShieldBtn();
    if (towerMenu && selected != null && game.towers[selected].owner !== PLAYER_ID) closeTowerMenu();
  }

  // ----- active power-up chips -----
  const EFFECTS = [['burst', 'burstMax', 'MUMP2P BURST', 'bolt'], ['rapid', null, 'RAPID PROPAGATION', 'burst'], ['tankBoost', null, 'TANKER BOOST', 'tank']];
  const MAXES = { rapid: 10, tankBoost: 12 };
  let effectsKey = '';
  function renderEffects() {
    const chips = [];
    for (const o of Object.values(game.owners)) {
      for (const [key, maxKey, label, ic] of EFFECTS) {
        if (o[key] > 0) chips.push({ o, key, label, ic, frac: o[key] / ((maxKey ? o[maxKey] : MAXES[key]) || 1) });
      }
    }
    chips.sort((a, b) => (b.o.id === PLAYER_ID) - (a.o.id === PLAYER_ID));
    const shown = chips.slice(0, 4);
    const key = shown.map((c) => `${c.o.id}${c.key}`).join();
    if (key !== effectsKey) {
      effectsKey = key;
      effects.replaceChildren(...shown.map((c) => {
        const mine = c.o.id === PLAYER_ID;
        const chip = h(`div.effect-chip${mine ? '' : '.rival'}`, { 'data-k': `${c.o.id}${c.key}` }, icon(c.ic),
          h('span', mine ? c.label : `${display[c.o.id].name}: ${c.label.split(' ')[0]}`), h('div.t', {}, h('i')));
        if (!mine) chip.style.setProperty('--team', display[c.o.id].pal.dark);
        return chip;
      }));
    }
    for (const c of shown) {
      const bar = effects.querySelector(`[data-k="${c.o.id}${c.key}"] .t i`);
      if (bar) bar.style.width = `${Math.max(0, Math.min(1, c.frac)) * 100}%`;
    }
  }

  // ----- loop -----
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
    last = ts;
    if (!paused && !ended) {
      for (const a of ais) a.update(dt);
      game.update(dt);
      processEvents();
      updateHud(dt);
      tut.update(dt);
    }
    renderer.draw(paused ? 0 : dt, { drag: input.drag, cut: input.cut, selected, shieldArmed });
  }

  function layout() {
    const r = el.getBoundingClientRect();
    const topH = hudTop.getBoundingClientRect().bottom - r.top + 6;
    // tutorial level reserves a strip above the controls for its hint bubble
    const botH = r.bottom - hudBottom.getBoundingClientRect().top + 6 + (level.tutorial ? 92 : 0);
    renderer.resize(r.width, r.height, { top: topH, bottom: botH, left: 6, right: 6 });
  }

  // ----- pause / end -----
  function pause() {
    if (ended || paused) return;
    paused = true;
    input.enabled = false;
    closeTowerMenu();
    const s = store.get().settings;
    const toggle = (key, label, ic) => {
      const sw = h('button.switch', { 'aria-label': label, role: 'switch', 'aria-checked': String(!!s[key]) });
      sw.classList.toggle('on', !!s[key]);
      sw.addEventListener('click', () => {
        const v = !store.get().settings[key];
        store.setSetting(key, v); sw.classList.toggle('on', v); sw.setAttribute('aria-checked', String(v));
        applySettings(); sfx('tap');
      });
      return h('div.setting', {}, h('span', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, icon(ic), label), sw);
    };
    overlay = h('div.overlay', {},
      h('div.result.card', {},
        h('div.banner', { style: { background: 'linear-gradient(180deg,#6d95ff,#2f5ad8)', boxShadow: '0 6px 0 #1e44a8, 0 14px 26px rgba(0,0,0,0.3)' } }, 'Paused'),
        h('p.muted', { style: { fontWeight: 800, margin: '4px 0 6px' } }, `Level ${level.id} · ${level.name}`),
        h('p', { style: { fontWeight: 800, margin: '0 0 12px' } }, objectiveLabel(level)),
        h('div', { style: { textAlign: 'left', margin: '0 0 16px', borderRadius: '16px', background: 'var(--silver-50)' } },
          toggle('music', 'Music', 'music'), volumeSlider('musicVol', 'Music volume'), toggle('sfx', 'Sound effects', 'sound'), volumeSlider('sfxVol', 'Effects volume')),
        h('div.actions', {},
          button('Resume', { cls: 'green big block', icon: 'play', on: resume }),
          h('div.row', {},
            button('Restart', { cls: 'silver', icon: 'refresh', on: () => go('battle', replayParams) }),
            button('Map', { cls: 'silver', icon: 'map', on: () => go('campaign') })))));
    overlay.querySelectorAll('.setting svg').forEach((s) => s.setAttribute('style', 'width:22px;height:22px;color:var(--blue)'));
    el.append(overlay);
  }
  function resume() {
    overlay?.remove(); overlay = null;
    paused = false; input.enabled = true; last = 0;
  }

  function endGame(result) {
    if (ended) return;
    ended = true;
    input.enabled = false;
    closeTowerMenu();
    store.addStats(game.stats.captures, game.stats.sent);
    setTimeout(() => (result === 'win' ? showVictory() : showDefeat()), 900);
  }

  function showVictory() {
    const time = game.time;
    const st = starsFor(level, time, game.stats);
    // record + pay exactly once for this match id (safe against re-renders/refresh)
    const pay = store.claimVictory({ matchId, level, time, stars: st });
    sfx('victory');
    setMusic(null);
    const pill = coinPill();
    pill.setAmount(store.get().coins - pay.total);
    const starEls = [0, 1, 2].map(() => { const s = icon('star'); s.style.color = '#ffcf3d'; s.style.filter = 'drop-shadow(0 3px 0 #a87700)'; return s; });
    const next = challenge ? { name: `Challenge ${challenge + 1}`, challenge: challenge + 1 } : LEVELS.find((l) => l.id === level.id + 1);
    const amount = h('span.amt', '+0');
    const rewardBox = h('div.reward-box', {}, coin(), h('div', {}, amount,
      h('small', pay.firstClear ? `First clear +${pay.base}${pay.starBonus ? ` · new stars +${pay.starBonus}` : ''}` : `Replay +${pay.base}${pay.starBonus ? ` · new stars +${pay.starBonus}` : ''}`)));
    const turbo = level.final && store.get().turbocard.unlocked;
    const actions = turbo
      ? [button(store.get().turbocard.opened ? 'View your TurboCard' : 'Open your TurboCard!', { cls: 'gold big block', icon: 'gift', on: () => go('reward') }),
        h('div.row', {}, button('Replay', { cls: 'silver', icon: 'refresh', on: () => go('battle', replayParams) }), button('Map', { cls: 'silver', icon: 'map', on: () => go('campaign') }))]
      : [next ? button(`Next: ${next.name}`, { cls: 'green big block', icon: 'play', on: () => (next.challenge ? go('battle', { challenge: next.challenge }) : go('campaign', { focus: next.id })) }) : null,
        h('div.row', {}, button('Replay', { cls: 'silver', icon: 'refresh', on: () => go('battle', replayParams) }), button('Upgrades', { cls: 'gold', icon: 'shop', on: () => go('shop') })),
        button('Campaign map', { cls: 'silver block', icon: 'map', on: () => go('campaign') })];
    overlay = h('div.overlay', {},
      h('div', { style: { position: 'absolute', top: 'calc(12px + var(--safe-t))', right: 'calc(12px + var(--safe-r))' } }, pill),
      h('div.result.card', {},
        h('div.banner', level.final ? 'CAMPAIGN COMPLETE!' : 'VICTORY!'),
        h('img.mascot', { src: BRAND.mascot, alt: '' }),
        h('div.bigstars', {}, starEls),
        h('div.stat-row', {},
          h('div.stat', {}, h('b', formatTime(time)), 'Time'),
          h('div.stat', {}, h('b', String(game.stats.captures)), 'Captured'),
          h('div.stat', {}, h('b', String(game.stats.sent)), 'Soldiers sent')),
        rewardBox,
        level.final ? h('p', { style: { fontWeight: 800, margin: '0 0 14px', color: '#5a2fbf' } }, 'You unlocked a TurboCard collectible!') : null,
        h('div.actions', {}, actions)));
    el.append(overlay);
    starEls.forEach((s, i) => setTimeout(() => { if (i < st) { s.classList.add('on'); sfx('coin'); } }, 450 + i * 300));
    // count-up + flying coins into the counter
    setTimeout(() => {
      const from = rewardBox.querySelector('.coin').getBoundingClientRect();
      const to = pill.querySelector('.coin').getBoundingClientRect();
      const n = Math.min(12, Math.max(4, Math.round(pay.total / 30)));
      let shown = 0;
      for (let i = 0; i < n; i++) {
        setTimeout(() => {
          const c = coin(30); c.classList.add('flycoin');
          c.style.left = `${from.left + from.width / 2 - 15}px`; c.style.top = `${from.top + from.height / 2 - 15}px`;
          document.body.append(c);
          requestAnimationFrame(() => { c.style.transform = `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(0.8)`; c.style.opacity = '0'; });
          setTimeout(() => {
            c.remove(); sfx('coin', 0.05);
            shown = Math.round(((i + 1) / n) * pay.total);
            amount.textContent = `+${shown}`;
            pill.setAmount(store.get().coins - pay.total + shown);
          }, 760);
        }, i * 90);
      }
    }, 1400);
  }

  function showDefeat() {
    store.recordLoss(level.id);
    sfx('defeat');
    setMusic(null);
    const tips = [
      'Capture neutral towers early — more towers means more soldiers.',
      'Drag across several of your towers to strike with a combined army.',
      'Upgrade towers when they are safe: faster production pays off.',
      'Strike enemy towers right after they send their soldiers away.',
      'Links drain a tower to zero — swipe a track away to keep defenders home.',
      'Spend Opti Coins in the Upgrade Shop to strengthen your army.',
    ];
    if (level.player.shields) tips.push('A Propagation Shield can stop a big attack cold — time it as the enemy arrives.');
    if (pool.length) tips.push('Race to the glowing power-ups: the first soldier to touch one claims it for your team.');
    if (level.tankers.length) tips.push('Capture grey tankers early by dragging soldiers onto them. Tankers shred soldiers in the open.');
    if (level.enemies.length > 1) tips.push('Let rivals wear each other down, then strike the weakened one.');
    tips.push('Each route is single file, so attack from several towers at once to land more soldiers.');
    overlay = h('div.overlay', {},
      h('div.result.lose.card', {},
        h('div.banner', 'DEFEATED'),
        h('img.mascot', { src: BRAND.mascot, alt: '' }),
        h('p', { style: { fontWeight: 800, fontSize: '17px', margin: '6px 0 8px' } }, 'The signal went dark this time.'),
        h('p.muted', { style: { fontWeight: 700, margin: '0 0 18px', lineHeight: 1.45 } }, `Tip: ${tips[(Math.random() * tips.length) | 0]}`),
        h('div.actions', {},
          button('Try again', { cls: 'green big block', icon: 'refresh', on: () => go('battle', replayParams) }),
          h('div.row', {}, button('Upgrades', { cls: 'gold', icon: 'shop', on: () => go('shop') }), button('Map', { cls: 'silver', icon: 'map', on: () => go('campaign') })))));
    el.append(overlay);
  }

  // ----- keyboard & lifecycle -----
  const onKey = (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && !ended) { paused ? resume() : pause(); }
    else if ((e.key === 's' || e.key === 'S') && !paused && !ended && hasShieldUI) armShield();
    else if ((e.key === 'r' || e.key === 'R') && !paused && !ended && hasReinforceUI) armReinforce();
  };
  const onVis = () => { if (document.hidden) pause(); };
  const onResize = () => layout();

  return {
    el,
    mounted() {
      updateShieldBtn();
      layout();
      window.addEventListener('resize', onResize);
      window.addEventListener('keydown', onKey);
      document.addEventListener('visibilitychange', onVis);
      setMusic('battle');
      applySettings();
      raf = requestAnimationFrame(frame);
      window.__osw = { game, renderer, input, pause, resume }; // debug/testing hook
    },
    destroy() {
      cancelAnimationFrame(raf);
      input.destroy();
      setTimeout(() => renderer.dispose(), 300); // after the screen fade-out
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      delete window.__osw;
    },
  };
}

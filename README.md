# OPTIMUM: SIGNAL WARS

> **Capture the Network. Accelerate the Signal. Dominate the Battlefield.**

**Play it live: https://optimum-signal-wars.vercel.app**

A casual, real-time tower-conquest strategy game for the Optimum community.
Pick your region, send Optimum mascot soldiers, one by one, across twenty
illustrated battlefields against up to three rival regions, crew war tankers,
grab power-ups, earn Opti Coins and buy upgrades. Win the campaign to unlock a
TurboCard collectible and endless Challenge Mode.

**Version 2.0.** See [What changed in v2](#what-changed-in-v2) below.

It runs fully in the browser: no accounts, no backend, no wallet, no paid APIs.

---

## What's in the game

| Area | What you get |
|---|---|
| **Core loop (v3: continuous links)** | Press one of your towers and drag to another tower to **link** them. Soldiers keep flowing along the link in single file (the next one leaves once the one ahead is past halfway) until you **swipe across the coloured track** to break it, or the source tower is lost. A tower can run up to 3 links; drag across several of your towers to link them all to one target. Every normal tower holds at most **100** soldiers. A soldier arriving at a full friendly tower is absorbed ("FULL"), and the link stays active. Each arriving enemy soldier knocks out one defender. |
| **Bastions (defensive towers)** | Never produce or send soldiers. Link normal towers *into* them to keep them manned (they hold 60). They automatically shoot enemy soldiers inside their visible firing ring (175 range, 5 damage per second). **Neutral grey Bastions shoot every team** until captured, then fire only at their owner's enemies. They appear from Level 6. |
| **Mid-route battles** | Every soldier is an individual unit with health, attack and attack speed. Opposing soldiers that meet on the road **stop and fight** (lunge, strike flash, health bar). Losers are removed, and survivors resume their original order. Up to two attackers can gang up on one soldier. Works for any number of teams. Friendly units never fight. |
| **War tankers** | Rare armoured units with health, a cannon (range, damage, fire rate) and a turret that tracks targets. Crew a grey neutral tanker by sending soldiers onto it. Drag your tanker to a tower to drive there: it shells enemy soldiers and tankers in range and besieges enemy towers. Soldiers can swarm and destroy tankers. Introduced at Level 7. |
| **Power-ups (from L3)** | Five pickups, claimed by the first soldier of any team to walk through: **mump2p Burst** (faster marching), **Rapid Propagation** (for 10 s the next soldier leaves when the one ahead is a quarter of the way), **Propagation Shield** (+1 shield charge), **Tanker Boost** (tankers +40 % speed, +50 % damage for 12 s), **Troop Reinforcement** (+1 charge: a tower you pick *trains* 12 extra soldiers over ~8 s; nothing is ever added instantly). |
| **Towers** | Outpost, Relay (fast production), Fortress (strong walls), Core (objective), Optimum Gateway. Tap your tower to upgrade it (levels 1–3) by spending troops. |
| **Optimum mechanics** | **mump2p Energy** shards → **MUMP2P BURST** (+60 % march speed, signal trails, banner). **Optimum Gateway** → *Gateway Link* (warp between your gateways), *Signal Field* (+35 % speed nearby), longer Bursts. **Propagation Shield** → bubble that absorbs attackers. Introduced gradually: Shield L4, Energy L5, Fortress L6, Gateway L7. |
| **Campaign** | **Exactly 20 levels**, each with its own layout. L1–2 basics → L3–4 first rival + power-ups → L5–6 mid-route clashes → L7–8 tankers + fortresses → L9–10 aggressive rivals → L11–14 **three teams** → L15–20 **four teams** → L20 finale + TurboCard. Five objective types. Stars per level, and every level stays replayable. |
| **Challenge Mode** | Unlocks after Level 20: endless, seeded, generated battles (3–4 teams, tankers, power-ups) that get harder each tier. They keep paying Opti Coins and track your best tier. |
| **AI** | Same commands and rules as the player: no free troops, instant captures or teleporting. It expands, defends and reinforces, uses shields and reinforcements, captures and drives tankers, routes squads through power-ups, attacks the player **and other AI teams** (no player bias, extra pressure on the leader) and sometimes waits for a better opening. Difficulty comes from think speed, margins, reserves and mistake rate. |
| **Player identity** | Username + searchable selector of all 249 ISO regions with flags. Region colour is derived from the flag. Cosmetic only. Editable any time. |
| **Opti Coins + shop** | Coins (silver coin with the official logo) for each win: full reward on first clear, 25 % on replays, +20 per new star. Paid **exactly once per match**. **10 upgrades × 5 levels** (Troop Strength = +10 % attack *and* +10 % soldier health per level), including Tanker Armor, Cannon, Engine and Loader. |
| **TurboCard** | Unlocks only by winning **Level 20**. You swipe to tear open the supplied sachet, then the supplied card slides out and is revealed (glow, shine, tilt, confetti). Save, share, view again. **Not an NFT**: nothing is minted, and there's no wallet and no transaction. |
| **Audio** | An original energetic 8-bar loop (drums, bass, chord stabs, arpeggio, lead hook) synthesised live. It loops seamlessly and only changes arrangement on a bar line, so it never restarts between screens. Separate music and effects **toggles and volume sliders** (Settings and the pause menu), all saved. Sounds for deploying, clashes, strikes, deaths, tanker engines and shots, power-ups, coins, upgrades, victory and the reveal. |
| **Polish** | Screen transitions, screen transitions, squash-and-stretch towers, capture confetti, coins that fly into your balance, a guided tutorial on Level 1, keyboard shortcuts, reduced-motion support. |
| **Responsive** | Mobile-first portrait. On landscape and desktop screens the map is turned a quarter turn (you start on the left), so desktop gets a real wide battlefield and not a stretched phone screen. Towers and soldiers are scaled up on small phones. |

**Controls:** drag tower → tower = **link** · swipe across a track = **break** it · drag across several of your towers = link them all ·
drag tower → grey/enemy tanker = link soldiers to it · drag **your tanker** → tower = drive there ·
tap your tower = upgrade / shield / reinforce / break its links · tap your tanker = stats ·
`S` = arm shield · `R` = arm reinforcement · `P`/`Esc` = pause.

---

## Run it locally

Requirements: **Node 18+** (built with Node 26) and npm.

```bash
cd optimum-signal-wars
npm install
npm run dev          # http://localhost:5173 (also on your LAN, so you can open it on a phone)
```

Production build + local preview:

```bash
npm run build        # outputs to dist/
npm run preview      # http://localhost:4173
```

## Deploy

`dist/` is a fully static site that uses relative paths (`base: './'`), so it
works from any host or sub-folder:

- **Netlify / Vercel / Cloudflare Pages:** build command `npm run build`, output directory `dist`.
- **GitHub Pages:** push `dist/` to a `gh-pages` branch (for example with `npx gh-pages -d dist`), or use a Pages workflow that runs `npm ci && npm run build`.
- **Any web server / itch.io:** upload the contents of `dist/` (zip it for itch.io and tick *"This file will be played in the browser"*).

You don't need a server configuration. There is only one HTML route.

## Tests

```bash
npm test                         # headless: 228 checks (incl. v3 links, capacity, bastions, beginner benchmark): deployment, clashes, fairness, 3/4 teams, tankers, power-ups, AI, economy, migration + bot playthroughs of all 20 levels
npm run build && npm run preview # then, in a second terminal:
npm run e2e                      # Chrome via Playwright: 56 acceptance checks with real touch input (link + swipe-cut)
node tests/shots.mjs 390 844     # screenshot walkthrough of every screen → tests/screens/390x844/
node tests/shots-v2.mjs 390 844  # live 4-team battles, tankers, settings → tests/screens/v2-390x844/
node tests/shots-v3.mjs 390 844  # links on both sides, opposing tracks, bastions, swipe-cut trail
```

The Playwright tests use your installed Google Chrome (`channel: 'chrome'`).
See [docs/TESTING.md](docs/TESTING.md) for what is covered and the latest results.

## Regenerating derived assets

```bash
npm run assets                       # python tools/prepare_assets.py  (needs Pillow)
node tools/build_region_colors.mjs   # recompute region → team colour from the flags (needs Chrome)
```

---

## Project structure

```
optimum-signal-wars/
├─ index.html
├─ vite.config.js
├─ public/assets/brand/          supplied images (unchanged) + 2 derived sprites
│   ├─ optimum-logo.jpg  mascot.jpg  sachet.jpg  turbocard.jpg      ← originals
│   └─ optimum-logo-alpha.png  mascot-head.png                       ← derived by tools/prepare_assets.py
├─ src/
│   ├─ main.js                   boot, fonts, screen registry
│   ├─ core/                     store.js (save/persistence) · assets.js · math.js · events.js
│   ├─ data/                     levels.js (20 levels) · challenge.js (Challenge Mode generator) · upgrades.js · regions.js
│   │                            palette.js · regionColors.json (generated)
│   ├─ game/                     engine.js (pure simulation) · ai.js · objectives.js · constants.js
│   ├─ render/                   renderer.js (canvas) · sprites.js (towers, mascot soldiers) · background.js (biomes)
│   ├─ input/input.js            pointer/touch drag, multi-source, tap
│   ├─ audio/audio.js            synthesised SFX + generative music
│   ├─ ui/                       router.js · dom.js (components, icons) · screens/*.js
│   ├─ reward/turbocard.js       sachet tear + card reveal
│   └─ styles/main.css
├─ tests/                        sim.test.js · e2e.mjs · shots.mjs · shots-v2.mjs
├─ tools/                        prepare_assets.py · build_region_colors.mjs
└─ docs/                         GAME_DESIGN.md · BUILD_LOG.md · TESTING.md
```

**Architecture in one paragraph:** `game/engine.js` is a deterministic,
DOM-free simulation that the player's input and the AI both drive through
the same commands (`send`, `upgradeTower`, `castShield`). It emits an
`events` queue, and the battle screen fans those events out to the renderer
(effects), the audio (sounds) and the HUD. `render/` only reads state. Levels,
upgrades and regions are plain data. A new level is one new object in
`data/levels.js`.

## Adding a level

Append an object to `LEVELS` in [src/data/levels.js](src/data/levels.js). Use
portrait coordinates from 0 to 1 with the player near the bottom. The file
header documents every field. Then run `npm test`: the bot playthrough
reports whether the level can be won and how hard it is.

---

## Known limitations

- **No test on a real iPhone or Android device.** Mobile was tested with Chrome's mobile emulation (touch events, 360–430 px widths, DPR 2). Please give it a quick play on real iOS Safari before a wide launch.
- **Balance was tuned against the built-in AI, not humans.** With *no* upgrades the "hard" bot wins roughly 75–100 % of L1–8, 50–80 % of L9–14 and 10–45 % of L15–20. With every upgrade at level 2 it wins 83–100 % of all levels. Humans play differently from the bot, so expect to tweak numbers after playtesting (`data/levels.js`, `game/constants.js`, `game/ai.js`).
- **Rival edge on some multi-team levels.** On L11–13 and L17–19, rivals start bunched together and would otherwise knock each other out early, so their starting towers get extra troops (and level-2 production on some). This is visible level configuration, shown as stars on their towers, not hidden AI cheating. It's set in `RIVAL_EDGE` in `data/levels.js`.
- **Movement is straight-line.** Soldiers and tankers walk straight routes, and obstacles block a route rather than being path-found around.
- **Very large battles** (several hundred soldiers on screen) were simulated fine headlessly, but frame rate on low-end phones hasn't been measured on real devices.
- **Region colours come from each flag's dominant hue.** Many flags are mostly red, so many players will be red. Rivals are always given colours that clearly differ from yours.
- **Progress is per browser and device** (localStorage). Clearing site data resets it, and there is no cloud sync by design (no accounts).
- **Sharing the card *image*** needs the Web Share API with file support (most mobile browsers). Elsewhere it shares a link, or copies a share text to the clipboard. *Save image* always works.
- **Orientation is fixed when a battle starts.** Rotating the phone mid-battle refits the map but doesn't re-rotate it.
- **Music and sound start after the first tap**, which browser autoplay rules require.
- The soldiers' faces are the official mascot art. Their tiny bodies are a simplified drawn tactical silhouette in the owner's colour, because the full figure isn't readable at about 15 px.
- `window.__go` / `window.__osw` are small debug hooks that the automated tests use. They're harmless, and you can remove them in `src/main.js` and `src/ui/screens/battle.js`.

---

## What changed in v2

| Area | v1 | v2 |
|---|---|---|
| Deployment | All troops removed at once; rows of 3, bundled above 40 | **Single file per route**: next soldier leaves once the previous one is past halfway; separate targets deploy in parallel; troop removed as it departs; cancellable |
| Field combat | Instant mutual annihilation on contact | HP / attack / cooldown melee, visible lunges and deaths, survivors resume their order, fair simultaneous resolution |
| Tower arrivals | Processed in array order | Shuffled each frame so no team gets an ordering advantage; ownership changes only when defenders hit zero |
| Tankers | None | New unit type with capture, driving, siege, duels and 4 upgrades |
| Power-ups | Burst only | 5 types, from Level 3 |
| Campaign | 10 levels | 20 levels plus endless Challenge Mode |
| AI | Weighted towards the player | No player bias, AI vs AI, tankers, pickups, abilities, patience |
| Audio | Ambient drone, on/off | Composed loop, volume sliders |
| Save | v1 | v2, migrated automatically (coins, upgrades, profile, settings, progress and an earned TurboCard are kept) |

Full details: [docs/UPDATE_v2_PLAN.md](docs/UPDATE_v2_PLAN.md) · [docs/BUILD_LOG.md](docs/BUILD_LOG.md) · [docs/TESTING.md](docs/TESTING.md).

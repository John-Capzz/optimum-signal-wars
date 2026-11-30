# Build Log

A chronological record of everything done to build OPTIMUM: SIGNAL WARS.

## 2026-11-29

### Phase 0 — Environment & assets
- Environment: Windows 11, Node 26.1, npm 10.9, Python 3.12 + Pillow 12,
  Google Chrome (used by Playwright via `channel: 'chrome'`).
- Created `C:\Users\Capzz\optimum-signal-wars`.
- Copied the four supplied images into `public/assets/brand/` with clear names:
  `turbocard.jpg` (revealed card, 475×621), `mascot.jpg` (896×1195),
  `sachet.jpg` (259×256), `optimum-logo.jpg` (400×400, navy bg `#292C35`).
- Measured the mascot head in the reference (circle centre ≈ (446,201),
  r ≈ 150 px; halo ellipse above it) and wrote `tools/prepare_assets.py`,
  which produces:
  - `mascot-head.png` — head + visor + halo cut out with a soft circular mask
    (strap ends kept). Soldiers use this exact face.
  - `optimum-logo-alpha.png` — logo with the flat navy background keyed out.
  Originals are never modified.
- Installed `vite@6` (dev), `flag-icons@7.6` (ISO country dataset + SVG
  flags), `@fontsource/fredoka` + `@fontsource/nunito` (self-hosted fonts),
  `playwright@1.65` (dev, for testing).
- Wrote `tools/build_region_colors.mjs`: renders all 249 ISO flags in Chrome
  and buckets saturated pixels into the 12-colour team palette; the largest
  bucket becomes the region colour → `src/data/regionColors.json`.
  Spot check: br→green, ua→blue, in→orange, jp→red, se→navy, ng→green
  (green range widened from 155° to 166° after Nigeria came out teal).

### Phase 1 — Design
- Wrote `docs/GAME_DESIGN.md` (mechanics, 10-level table, AI, economy,
  TurboCard flow, stack decision and module plan).
- Stack decision: Vite + vanilla JS + Canvas 2D; DOM for menus; Web Audio
  synthesis for sound; localStorage persistence. No backend.

### Phase 2 — Playable foundation
- `src/core/`: `math.js` (seeded RNG, segment–circle test), `events.js`,
  `store.js` (versioned localStorage save with in-memory fallback,
  `claimVictory` keyed by match id so a win pays exactly once).
- `src/data/`: `palette.js` (12 team colours + neutral grey, colour-family
  clash rules), `regions.js` (flag-icons dataset, `Intl.DisplayNames` names,
  Vite-globbed SVG flag URLs, deterministic rival picking with distinct
  colours), `upgrades.js`.
- `src/game/engine.js`: pure simulation — production, caps, dispatch queues
  (rows of 3 soldiers, value bundling above 40), straight-line marching with
  lane offsets, spatial-hash field clashes, arrival combat with defence
  multipliers, capture, tower upgrades, elimination, objectives.
- `src/game/objectives.js`, `src/game/ai.js` (defend → attack/expand →
  upgrade, same commands as the player).
- First headless test run: 46/48. Found: Level 4 unwinnable (enemy out-produced
  the player 4.3/s vs 3.2/s from the start) → enemy towers lowered,
  Core garrison raised, siege AI slowed; AI taught to keep a 75 % reserve
  in towers it must protect. Clash test relaxed (one soldier can slip past
  between offset lanes — correct behaviour).
- Investigated suspected landscape bug when L6/L10 bot win rates dropped:
  ran identical seeds in both orientations → identical results, so it was
  seed variance, not a bug.

### Phase 3 — Optimum mechanics (in engine from the start, verified by tests)
- mump2p Energy shards + MUMP2P BURST (speed, trails, banner, respawn 18 s).
- Optimum Gateway: Gateway Link warp, Signal Field speed aura, Burst ×1.5.
- Propagation Shield: charges per level, absorb pool + timer, UI arm-and-tap.

### Phase 4 — Campaign
- `src/data/levels.js`: 10 data-driven levels, 9 biomes, 5 objective types.
- `src/ui/screens/campaign.js`: canvas-painted winding road through the biome
  bands (reuses battlefield decor painter), level nodes with stars/locks/
  rewards, mascot pin on the current level, level-intro modal with teach
  cards, rivals' flags and reward; desktop side panel.

### Phase 5 — Coins & upgrades
- Opti Coin component: silver conic rim + the official logo as the face.
- Victory: stars animate, coins fly into the counter, count-up.
- `src/ui/screens/shop.js`: 6 upgrades × 5 levels, 60/120/200/300/420.

### Phase 6 — TurboCard
- `src/reward/turbocard.js`: sachet split into two clip-path pieces along a
  zig-zag tear line; swipe distance across the pack (any direction, 55 %
  completes, touch/mouse/pen, keyboard + "tap here" fallback); top strip flies
  off, card rises out of the pack, flash, 3-D flip-in, shine sweep, glow,
  pointer tilt, confetti, synthesised tear/reveal sounds. Save (download of
  the original file), Share (Web Share with file → link → clipboard),
  View again, Campaign. Locked screen if visited before Level 10.

### Phase 7 — Polish & test
- Rendering: `render/sprites.js` (procedural tower art per type/level/colour
  cached per pixel scale; soldiers = official mascot head on a tiny tactical
  body in owner colour), `render/background.js` (biomes, roads, obstacles,
  seeded decoration), `render/renderer.js` (camera, flags on poles, badges,
  shields, energy, gateway fields, drag preview, particles, floating text).
- `audio/audio.js`: all SFX + generative music synthesised with Web Audio.
- Screenshot pass at 390×844 found and fixed: invisible modal titles,
  battlefield too small (world 1000×1600 → 1000×1750 to match 9:16 / 16:9,
  towers ×1.4 and soldiers ×1.9 on small screens), tutorial bubble covering
  towers, clipped CORE label, truncated HUD, victory overflow, hidden tear
  guide, wrapping button, toast truncation, soft-edged menu mascot.
- World height change shifted L4 back to 10 % bot win rate → rebalanced to
  65 %; L6/L7 firmed up so the curve rises. Final curve in docs/TESTING.md.
- Multi-viewport runs (360×640 → 1920×1080): 0 runtime errors.
- `tests/e2e.mjs`: 30/30 acceptance checks with real touch input.
- `npm test`: 48/48.
- Wrote README.md (run, deploy, structure, limitations) and docs/TESTING.md.

## 2026-11-30 — v2 gameplay update

Brief: 20-level campaign, one-by-one deployment, real mid-route clashes,
3/4-team battles, war tankers, five power-ups from L3, active AI, tanker
upgrades, energetic music + volume controls, TurboCard on L20, post-campaign
play, safe save migration. Plan: `docs/UPDATE_v2_PLAN.md`.

**Inspection finding:** the brief asked to "preserve the existing tanker
system", but v1 had **no tankers**. They were built new.

### Engine (`src/game/engine.js`, `constants.js`)
- Deployment orders (`dispatches`) emit one soldier per `DEPLOY_INTERVAL`
  (0.17 s). Troops are removed as each soldier departs. Orders are void if the
  source is lost; `cancelOrders`; `availableAt` = troops minus queued.
- Soldiers are individual units (HP 12, 3 dmg ±15 %, 0.55 s cooldown). Engagement
  via spatial hash within 17 units, at most 2 attackers per soldier; damage is
  applied simultaneously and deaths resolved afterwards; survivors re-path to
  their original destination; a 150 s safety net re-targets any idle unit.
- Same-frame tower arrivals are shuffled with the seeded RNG (no ordering bias).
- Tankers: neutral (crew count) / owned; `moveTanker`; siege; turret targeting
  of soldiers and tankers in range; destroyed at 0 HP. Soldiers chase a tanker
  that has driven off.
- Pickups: spot list + type pool + respawn; burst / rapid / shield /
  tankBoost / reinforce; `useReinforce` ability.
### AI (`src/game/ai.js`)
- Removed the player bias; added focus on the leading rival, patience (wait),
  tanker driving and guarding, enemy-tanker hunting, pickup routing
  (`grabPickup`) and reinforce/shield use.
### Content
- `src/data/levels.js`: 20 levels; `src/data/challenge.js`: seeded Challenge tiers.
- `src/data/upgrades.js`: + Tanker Armor / Cannon / Engine / Loader.
- `src/core/store.js`: save v2, `migrate()` (written back immediately),
  volumes, challenge best tier, `challengeUnlocked()`.
### Presentation
- Renderer: fighting soldiers (lunge, strike flash, HP bars, death poof,
  ⚔ on engagement), tankers (hull, treads, turret, logo hatch, HP bar, flag,
  crew badge), shell tracers and explosions, five pickup visuals,
  under-attack rings, "→N queued" counters.
- Input: drag your tanker to drive; drag a tower onto a tanker to send soldiers.
- Battle HUD: Reinforcement button (R), active-effect chips (yours and rivals'),
  Stop deploying, Challenge flow.
- Audio: composed 8-bar loop (drums, bass, stabs, arpeggio, hook), changes
  arrangement on bar lines (no restart); music and effects volume sliders;
  new SFX.
- Campaign map: 20 nodes plus a Challenge Mode banner.

### Bugs found by testing and fixed
1. **Soldiers stuck forever** next to a tanker that another team had captured
   and driven away (L13 15-minute stalemate) → soldiers chase or re-target.
2. **Stalemate when the last rival had only a tanker left** (L16): AI never
   attacked enemy tankers → added enemy-tanker targeting.
3. **Unfair starts** in L18/L19 (player 3 towers vs 1 each) → equal tower counts.
4. **Pickup spots unreachable** in L16 (placed off every route) → moved onto routes.
5. **AI never collected pickups on purpose** → `grabPickup` behaviour.
6. **Migrated save not written back** until the next change → write-back on load.
7. **Tower bodies vanished** at DPR 2 after several battles (canvas memory
   budget exhausted) → `Renderer.dispose()` frees canvases on battle exit.
8. Several of my own test bugs (wrong winner measure, tankers placed out of
   range, shield expiring before the attack arrived) were corrected; no
   test was loosened to hide a game defect.

### Balance
Bot playthroughs per level (see docs/TESTING.md). Adjustments: easier
L6–8 rivals; L11/L13 harder rivals; L12 hold 9; L17 hold 11 within 4:30;
L18 Core 130; L19 brutal rivals; `RIVAL_EDGE` on L11–13 and L17–19.

### Results
`npm test` 184/184 · `npm run e2e` 47/47 · v2 screenshots at 360/390/1440
widths with 0 runtime errors.

## 2026-11-30 — Deployment rule correction (user feedback)

Feedback: soldiers were still leaving as a crowd. Rules requested:
1. On a route (tower → target), the next soldier may leave only after the
   previous one has gone **more than halfway**. Different targets from the
   same tower are separate routes and may deploy at the same time.
2. A tower may gain soldiers **only** from soldiers arriving from another
   tower, or slowly (production).

Changes:
- `engine.js`: `routeClear()` gates each order on the previous soldier's
  progress (`routeProgress` = 1 − remaining straight distance / route length);
  `ROUTE_GAP = 0.5`. A second order on the same route merges into the same
  queue. Gateway warps follow the same gate.
- Rapid Propagation now lowers the gate to a quarter of the way (`RAPID_ROUTE_GAP`).
- Troop Reinforcement no longer adds +12 instantly: the tower *trains* 12
  extra soldiers at 1.5/s (`t.surge`, `REINFORCE_RATE`), shown as a green
  "+N" badge.
- Rebalance (the halfway rule reduces each route to ~0.5 soldiers/s, which
  first caused 15-minute stalemates on L5, L10, L13, L15 and L18): tower production halved
  (outpost 1.0 → 0.5/s), soldier speed 115 → 150, tanker shell 13 → 7 damage
  (two shells per soldier) and fire interval 1.15 → 1.5 s so single files can
  still destroy tankers. The AI now accounts for the target's production
  while a single-file attack arrives and skips attacks it can't win.
- Tests: new checks that no soldier departs before the previous one on its
  route is past 50 % (whole order tracked), two targets deploy in parallel,
  orders merge, Rapid halves the gap, Reinforcement adds nothing instantly,
  and across three 4-team AI battles **no tower ever gains soldiers faster
  than production + gradual training + arrivals**.
- Results: `npm test` 189/189 · `npm run e2e` 48/48 · no stalemates in any
  of 320 bot battles (20 levels × 8 seeds × 2 upgrade tiers).

## 2026-11-30 — v3: continuous links, bastions, beginner-friendly campaign

Plan: `docs/UPDATE_v3_PLAN.md`.

- **Links replace % deployment.** `createLink / breakLink / breakLinkBetween /
  linksFrom / linkSegment / linkRate` in `engine.js`. Continuous links use
  `remaining = Infinity`; finite orders remain internally (AI pickup runs, tests).
  The halfway route rule is unchanged. Max 3 links per tower. A link ends only
  when cut or when its source is captured (tanker links end once the tanker is yours).
- **Capacity 100** for every normal tower (bastion 60). Overflow rule: a soldier
  arriving at a full friendly tower is absorbed (`overflow` event, "FULL"); the
  link stays. Reinforcement training and capture leftovers also respect the cap.
- **Tracks** (`renderer.drawLinkTracks`): sender-coloured road, moving chevrons;
  opposing links draw to the midpoint with a meeting marker.
- **Swipe-to-cut** (`input.js`): a drag that starts off your towers/tankers is a
  cut gesture; exact segment intersection (+10 px tolerance) against your own
  visible tracks; slash trail; never selects towers.
- **Upgrades:** Troop Strength = +10 % attack and +10 % soldier HP per level.
- **Bastions:** new tower type; no production; cannot send; shoots the nearest
  enemy soldier in range 175 every 1.0 s for 5 damage (scaled by level); neutral
  ones shoot everyone; unmanned (0 troops) owned bastions stop firing. Sprite
  with live-aiming cannon, firing ring, tracers.
- **AI rewritten for links:** opens/closes links; keeps a home garrison; measures
  its inflow rate vs the target's production and combines up to 5 towers;
  margin capped so full towers stay attackable; presses when dominant; avoids
  bastion fire zones; mans its bastions.
- **Bugs found while balancing and fixed:** AI treated its own link as "already
  taking" the target (stalemates); off-by-one on towers at exactly 0 defenders
  (L2 stalemate); single-stream attacks into fast-producing towers (L5 stalemate);
  oversized margins vs full towers; links draining AI towers to zero.
- **Campaign:** L1–10 eased (gentler rivals, `PLAYER_EDGE` starting bonus, L5 rival
  starts with one tower), bastions from L6 (neutral) / L8 (enemy) / L10; bastions in
  most of L11–20. Still 20 levels; TurboCard on L20.
- **Results:** `npm test` 228/228 (includes a beginner benchmark: the weak "easy"
  bot wins ≥ 80 % of L1–10 without upgrades) · `npm run e2e` 56/56 with real-touch
  link + swipe-cut · v3 screenshots, 0 runtime errors.

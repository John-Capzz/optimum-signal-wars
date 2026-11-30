# OPTIMUM: SIGNAL WARS — Game Design Document

> *Capture the Network. Accelerate the Signal. Dominate the Battlefield.*

A casual, real-time tower-conquest strategy game for the Optimum community.
Tower-conquest is a well-known genre loop (towers grow troops → drag to send
them → outnumber to capture). Everything here — maps, art, UI, levels,
mechanics, audio — is original to this project.

---

## 1. Reference assets (inspected before design)

| File (public/assets/brand/) | What it is | How it is used |
|---|---|---|
| `optimum-logo.jpg` (400×400) | Official logo: silver 3‑D connected double loop on navy `#292C35` | Splash, menu, HUD badge, Opti Coin face, Core Tower crest, shop, victory, TurboCard screen. Used as‑is. |
| `optimum-logo-alpha.png` *(derived)* | Same logo, navy background keyed to transparent | Places where the logo sits on a non-navy surface (Gateway arch, coin, title). Pixels of the mark are untouched. |
| `mascot.jpg` (896×1195) | Official mascot: white round head, lavender visor with the black loop mark, small smile, halo, black tactical gear | Menu hero, profile, level intro, victory/defeat. |
| `mascot-head.png` *(derived)* | Head + halo cut from `mascot.jpg` with a circular mask, 160 px | The face of **every soldier** on the battlefield. Bodies are a tiny drawn tactical silhouette in black, with the owner's colour on the backpack/armband. The face is never redrawn. |
| `sachet.jpg` (259×256) | Unopened holographic TurboCard sachet | Shown before the reveal; torn open by swipe. |
| `turbocard.jpg` (475×621) | Revealed TurboCard “Slot 15116847” (Latency 88ms · Speed Boost 6.4× · Bid Uplift 0.13%) | Shown after the tear, at its native 475:621 aspect ratio, with glow/shine *around* it only. Saved/shared as the original file. |

`tools/prepare_assets.py` regenerates the two derived files.

## 2. Pillars

1. **Readable at a glance** — owner is shown by colour **and** flag **and**
   tower ring pattern; troop counts are large badges.
2. **One gesture to play** — drag from your tower(s) to a target. Everything
   else is optional depth.
3. **Charming, not a dashboard** — illustrated terrain, chunky towers, the
   mascot as troops; network flavour lives in accents (signal trails, the
   Gateway, energy shards), not in UI chrome.
4. **Fair AI** — enemies use exactly the same rules, production and soldiers.

## 3. Core loop

| Element | Rule |
|---|---|
| **Towers** | Have an owner (player / enemy region / neutral), a type, a level (1‑3) and troops. Owned towers produce troops up to a capacity. Neutral towers are grey, keep a fixed garrison and do not grow. |
| **Send** | Press on a friendly tower, drag (passing over more friendly towers adds them as sources), release on any tower. Each source sends its **send ratio** (25 / 50 / 75 / 100 %, default 50 %; keys 1‑4) of its troops. A line previews the route; blocked lines (through mountains/lakes) turn red and are refused. |
| **Soldiers** | Each soldier carries a value (normally 1; large armies are bundled so the field stays readable). They march in a column at their owner's speed. |
| **Field clashes** | Opposing soldiers that meet on the field fight: both lose the smaller value. |
| **Arrival** | Friendly → reinforce. Hostile → `defenders -= value × attack / defense`. If defenders drop below zero the tower flips and the leftover attackers garrison it. |
| **Tower upgrade** | Tap one of your towers → spend troops (10 / 20) to raise its level: faster production, higher capacity, sturdier defence. |
| **Win / lose** | Per-level objective (below). You lose when you have no towers and no soldiers, when the Core you protect falls, or when a time limit runs out. |

### Tower types

| Type | Look | Production | Cap | Defense | Notes |
|---|---|---|---|---|---|
| Outpost | Round stone tower, coloured roof, flag | 1.0/s | 30·lvl+20 | 1.0 | Workhorse |
| Relay | Slim antenna tower | 1.6/s | lower | 0.9 | Fast production, fragile |
| Fortress | Wide keep with battlements | 0.7/s | high | 1.6 | Introduced L6 (“stronger enemy towers”) |
| Core | Big keep with the Optimum crest | 1.2/s | high | 1.3 | Objective target in several levels |
| Optimum Gateway | Arch shaped like the Optimum loop | 0.6/s | mid | 1.0 | See §4 |

## 4. Optimum mechanics (introduced gradually)

* **mump2p Energy** (L5+) — glowing blue signal shards placed on the field.
  The first soldier of *any* side to touch one triggers **MUMP2P BURST** for
  its owner: +60 % march speed for 6 s (+1.5 s per upgrade level, +50 %
  while owning a Gateway), a blue signal trail behind every friendly soldier
  and a banner. Shards respawn after ~18 s. Enemies can grab them too, so it
  is a race.
* **Optimum Gateway** (L7+) — when owned:
  1. **Gateway Link**: troops sent from one of your Gateways to another of your
     Gateways warp instantly (short portal animation) — connects distant
     sides of the map.
  2. **Signal Field**: your soldiers inside its radius march 35 % faster.
  3. **Burst amplifier**: Bursts last 50 % longer.
* **Propagation Shield** (L4+) — an ability with limited charges per level.
  Tap the shield button, then a friendly tower: a bubble absorbs up to *N*
  attacking troops (15, +5 per upgrade) for 7 s (+1 s per upgrade). AI
  opponents in later levels get the same ability with the same charges.

## 5. Campaign (exactly 10 levels)

| # | Name | Teaches / twist | Objective | Enemy | Biome |
|---|---|---|---|---|---|
| 1 | First Signal | Tutorial: drag to capture | Capture every tower | — | Meadow |
| 2 | Spreading Nodes | Many neutrals, send ratio, terrain blocks lines | Capture every tower | — | Meadow |
| 3 | A Rival Region | First opponent (passive AI) | Defeat all enemies | 1 easy | Hills |
| 4 | Hold the Line | Reinforcing, tower upgrade, Propagation Shield | Keep your Core alive 100 s | 1 aggressive | Autumn |
| 5 | Burst Protocol | mump2p Energy & Burst | Defeat all enemies | 1 medium | Coast |
| 6 | Fortress Ridge | Fortresses (strong towers) | Capture the enemy Core | 1 medium+ | Desert |
| 7 | The Gateway | Optimum Gateways (link + field) | Defeat all enemies | 1 smart | Twilight |
| 8 | Three-Way Mesh | Two rival regions fighting each other too | Defeat all enemies | 2 | Snow |
| 9 | Thin Bandwidth | Weak start, scarce towers, clock | Own 9 towers within 4:00 | 2 | Canyon |
| 10 | The Final Slot | Everything, three rivals, enemy Core | Capture the Grand Core | 3 hard | Volcanic dusk |

Stars (1–3) per level from completion time vs. par. Completed levels are
replayable; level *n+1* unlocks when *n* is completed. Levels are pure data in
`src/data/levels.js` (normalised portrait coordinates) — adding one is adding
an object.

**Layout on every screen:** maps are authored in portrait (player at the
bottom). On landscape screens the same map is rotated a quarter turn (player
on the left) so desktop gets a proper wide battlefield instead of a stretched
phone layout.

## 6. Enemy AI (`src/game/ai.js`)

Every *think interval* each AI region:

1. **Defend** — if incoming hostile value at a tower exceeds its garrison, pull
   reinforcements from nearby towers or cast a Shield (if it has charges).
2. **Score targets** — for every non-owned tower: `value / (cost + distance)`,
   where cost = estimated garrison on arrival (incl. production during the
   march and incoming friendly/hostile soldiers), value = tower type worth,
   +bonus for Cores/Gateways/objectives, +bonus for weak player towers when
   aggressive.
3. **Commit** — combine the closest sources until the force beats the cost by
   a safety margin; otherwise wait and grow. Optionally upgrade a safe tower.

Difficulty is only parameters: think interval (3.2 s → 0.9 s), aggression,
safety margin, reserve kept at home, chance to make a sub-optimal pick,
shield use. No cheating: no bonus troops, no vision tricks.

## 7. Economy

**Opti Coins** (silver coin with the official logo as its face).

* First clear of level *n*: 60, 80, 100, 120, 150, 180, 220, 260, 300, 400.
* Replays: 25 % of base. Every new star earned: +20.
* Rewards are granted exactly once per finished match (a match id is recorded
  in the save before the victory screen is drawn — reopening/refreshing never
  pays twice).

**Upgrade shop** — 6 upgrades × 5 levels, costs 60 / 120 / 200 / 300 / 420
(1 100 per upgrade line). A full first run earns ~1 900, so players afford
about a third of the tree and must choose.

| Upgrade | Effect per level |
|---|---|
| Troop Strength | +5 % attack power |
| Troop Speed | +6 % march speed |
| Tower Production | +6 % troop production |
| Starting Army | +3 troops in each starting tower |
| Burst Duration | +1.5 s Mump2p Burst |
| Shield Strength | +5 absorbed troops & +1 s duration |

No real-money purchases.

## 8. TurboCard reward

Unlocked only by winning Level 10 (persisted). Sequence: final victory →
“You unlocked a TurboCard” → the supplied sachet floats on a pedestal → the
player swipes across the tear strip (touch or mouse, any direction,
forgiving: 55 % of the width completes it; tap‑and‑hold fallback) → the strip
rips off with a jagged edge and sound → the supplied card slides out, flips
to face, shine sweep + glow *around* it → “Congratulations! You completed the
Optimum Signal Wars campaign.” Buttons: View again (re-run reveal), Save image
(downloads the original file), Share (Web Share API with the image, falling
back to copying a share text), Back to campaign. The card is re-viewable from
the profile. It is a digital collectible image only — **no blockchain, wallet,
minting, contract, transaction or gas**, and the UI says so.

## 9. Player identity

Username (2–16 chars, trimmed, letters/numbers/space/_ -) + region chosen from
a searchable list of all 249 ISO 3166 regions (`flag-icons` dataset, SVG
flags). Region colour comes from `src/data/regionColors.json`, generated by
rasterising each flag and taking its dominant hue bucket — so the mapping is
data-driven and consistent. Opponents are random *other* regions whose
colours differ from the player's. Region is purely cosmetic.

## 10. Audio

All sound is synthesised at runtime with the Web Audio API
(`src/audio/audio.js`) — original, licence-free, zero download. Separate
toggles for music (a soft generative pentatonic loop) and effects.

## 11. Implementation plan

Stack: **Vite + vanilla ES modules + Canvas 2D**, DOM/CSS for menus.
No framework, no backend, static deploy. Rationale: the battlefield is a
custom real-time scene (canvas is ideal and light), menus are simple DOM,
and a framework would add weight without solving anything here.

```
src/
  main.js               boot, asset preload, screen router
  core/                 store (localStorage save), events, rng, math
  data/                 levels, upgrades, regions, regionColors.json, biomes
  game/                 engine (pure simulation), ai, objectives, constants
  render/               sprites (tower/soldier caches), background, renderer
  input/                pointer & keyboard → engine commands
  audio/                synthesised sfx + music
  ui/                   screens (one module each), components (coin, flag…)
  reward/               TurboCard sachet + reveal
  styles/               CSS
tests/                  headless simulation tests + Playwright e2e
```

Phases: (1) design ✔ → (2) engine, input, renderer, setup → (3) Energy,
Gateway, Shield → (4) 10 levels + campaign map + saves → (5) coins + shop →
(6) TurboCard → (7) polish, responsive pass, automated tests, bot playthroughs
of all 10 levels for balance.

---

## v2 addendum (current rules)

Where this addendum conflicts with the sections above, this addendum wins.

- **Deployment:** an order holds N soldiers (25–100 % of the available troops); they leave one every 0.17 s (0.077 s with Rapid Propagation).
- **Units:** soldier HP 12, damage 3 (±15 %) every 0.55 s, melee range 17, at most 2 attackers each. Tanker HP 140, 13 damage per shell every 1.15 s, range 125, speed 60, 3 troops of tower damage per shell.
- **Power-ups (L3+):** burst, rapid, shield charge, tankBoost (+40 % speed, +50 % damage, 12 s), reinforce charge (+12 soldiers).
- **Campaign:** 20 levels (see `src/data/levels.js` for names, objectives and team counts); TurboCard on L20; Challenge Mode afterwards (reward 120 + 25 × tier).
- **Rewards L1–20:** 50, 60, 70, 80, 90, 100, 115, 130, 145, 160, 175, 190, 210, 230, 250, 270, 290, 310, 330, 400.
- **Upgrades:** 10 lines × 5 levels at 60 / 120 / 200 / 300 / 420.

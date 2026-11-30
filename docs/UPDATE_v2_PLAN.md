# v2 Gameplay Update — Inspection & Plan

## Inspection of v1 (what existed)

| System | v1 behaviour | Verdict |
|---|---|---|
| Deployment | `sendCount` deducted all troops at once, emitted **rows of 3**, bundled value above 40 soldiers | Rewrite: one soldier per tick, deduct on departure |
| Field combat | Contact = instant mutual annihilation by value | Rewrite: HP / attack / cooldown melee, visible |
| Tankers | **Did not exist** (brief assumed they did) | New system |
| Power-ups | mump2p Energy → Burst; Shield as per-level charges | Extend to 5 pickup types |
| Multi-team | Engine supported owners 1–4; AI weighted the player higher | Remove player bias, add "wait" |
| Campaign | 10 levels, TurboCard on L10 | 20 levels, TurboCard on L20, Challenge Mode after |
| Economy | First clear / 25 % replay / +20 per star, once per match id | Keep; new reward table; 4 tanker upgrades |
| Audio | Generative ambient loop, on/off toggles | Composed energetic loop + volume sliders |
| Save | `v: 1` | Migrate to `v: 2` without losing coins/upgrades/profile |

Working and preserved: profile/region, flags & colours, renderer/art, towers,
upgrades/shields, Gateways, campaign UI, TurboCard flow, persistence,
tests infrastructure.

## Implementation order

1. Engine: deployment queue, unit combat, fair arrival resolution, tankers,
   pickups, abilities (`src/game/engine.js`, `constants.js`).
2. AI rewrite on the same command API (`src/game/ai.js`).
3. 20 campaign levels + seeded Challenge generator (`src/data/levels.js`, `challenge.js`).
4. Upgrades (+4 tanker), store migration v2, rewards (`upgrades.js`, `store.js`).
5. Renderer: individual soldiers fighting, tankers, projectiles, pickups,
   under-attack rings, pending-deploy counters (`render/*`).
6. Input/HUD: tanker drag orders, ability buttons, active-effect chips,
   stop-deploying (`input/input.js`, `ui/screens/battle.js`).
7. Audio: sequenced loop + volume sliders (`audio/audio.js`, settings).
8. Campaign map for 20 nodes + Challenge Mode entry.
9. Tests: headless mechanics + 20-level bot playthroughs, browser e2e, screenshots.

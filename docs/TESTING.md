# Testing (v2)

Three automated layers. All results below are from the final v2 build.

## 1. Headless simulation — `npm test` (tests/sim.test.js)

Runs the real engine, AI, objectives, upgrades, save store and migration in
Node. **Latest result: 189 passed, 0 failed.** (includes the route rule: no soldier leaves before the previous one on its route is past halfway; towers never gain soldiers instantly)

| Requirement from the brief | What the test checks |
|---|---|
| Soldiers leave one by one | Placing an order deducts nothing. After one tick exactly one soldier has left and the tower is down by one. Never more than one departure per tick. Exactly 15 unique units for a 15-soldier order. The stream takes over 2 s |
| Order control | Cancel stops the stream. An order is void if the source tower is lost. Rapid Propagation roughly doubles the departure rate |
| Mid-route clashes | Two opposing 20-soldier streams engage (duels counted), soldiers die, more than 80 % of deaths happen between 25 % and 75 % of the map (on the road, not at towers), units stop while fighting, no friendly fire, nobody is left stuck, and survivors carry on and hit the tower |
| Fairness | 40 seeded equal-army duels: neither side favoured (both win at least 10). Troop Strength 5 wins at least 19/30 |
| 3/4 teams | Four armies on crossing routes: at least 3 different team pairings fight, no friendly fire, all towers keep a valid owner and troops. Four teams arriving at one tower at once: it changes hands and ends with exactly one owner |
| Tankers | Soldiers capture a neutral tanker. It accepts a move order and besieges an enemy tower. A soldier swarm destroys an enemy tanker while it kills soldiers back, and the wreck is removed. Tanker duels: the upgraded tanker wins 6/6. Armor and Engine upgrades change real stats |
| Power-ups | Spawn; collected by walking through; Burst speed; Shield, Reinforce and Tanker Boost each have a real effect; Reinforcement adds +12; a shield absorbs an arriving attack; none in L1–2, they start at L3 |
| Gateway | Soldiers enter the portal one at a time and all arrive |
| AI | In a 4-team level with an idle player, the AIs capture neutrals, **attack each other**, attack the player, collect power-ups, drive tankers, capture neutral tankers and use shield/reinforce. **No AI ever gains more strength in one tick than production or a reinforcement allows** (no hidden troop generation) |
| Campaign | Exactly 20 levels (ids 1–20), only L20 is final, team counts per band (L11–14 three teams, L15–20 four teams), tankers from L7, every layout unique, rewards never decrease, Challenge tiers deterministic |
| Economy and save | First clear, replay and star bonus. A duplicate match id never pays twice. TurboCard and Challenge stay locked through L19 and unlock at L20. Challenge wins pay and track the best tier. A v1 save migrates without losing anything |
| Playable campaign | The "hard" bot plays each of the 20 levels 4 times (portrait and landscape) with upgrades at level 1. Every run must finish (no stalemate) and every level must be won at least once |

### Difficulty curve ("hard" bot as player, 12 seeds per cell)

| Levels | No upgrades | All upgrades at level 2 |
|---|---|---|
| 1–8 | 75–100 % | 100 % |
| 9–14 | 50–80 % | 100 % |
| 15–20 | 10–45 % (L18 ≈ 83 %) | 83–100 % |

## 2. Browser acceptance — `npm run e2e` (tests/e2e.mjs)

Runs the production build in Google Chrome at phone size (390×844, touch).
Battlefield drags and the sachet tear use **real touch events** through the
Chrome DevTools Protocol. **Latest result: 48 passed, 0 failed.**

- **Setup:** validation, flag shown, name trimmed, identity persists
- **Campaign:** exactly 20 nodes, L2–20 locked, Challenge locked, TurboCard locked before L20
- **Touch gameplay:** production, a drag orders 50 %, marching, capture, pause and resume
- **One by one:** right after release only 1 soldier is out and 23 are queued; the stream grows; "Stop deploying" in the tower menu cancels the queue
- **Tankers:** dragging your tanker to a tower drives it; dragging a tower onto a neutral tanker sends a crew
- **Abilities:** shield cast and its charge consumed; the Reinforcement button adds +12 to the chosen tower
- **Audio:** music volume persists after refresh
- **Economy:** payout once per match, upgrade cost and effect, persistence
- **TurboCard:** unlocks on L20; swipe tear; supplied card at 475:621; save, share, view again; persists; no wallet/mint UI
- **Challenge Mode:** unlocked after L20, 3+ teams, pays coins, records the tier, TurboCard stays unlocked
- **Migration:** a v1 save in the browser is upgraded in place; coins, profile, upgrades and progress are kept
- No runtime errors

## 3. Visual checks — `node tests/shots.mjs` and `node tests/shots-v2.mjs`

`shots-v2.mjs` drives live battles (L5 crossroads, L7 tankers, L16 four
teams, L20 finale), Settings, the tanker shop and the campaign top, at
360×640, 390×844 and 1440×900. Result: 0 runtime errors.

**Bug found visually and fixed:** at DPR 2 after several battles in one
session, some tower bodies stopped drawing. Cause: canvas memory from
previous battles (background ~14 MB each) wasn't released promptly, and the
browser's canvas budget ran out. Fix: `Renderer.dispose()` frees the
background, the main canvas and the sprite caches when a battle ends.
Re-checked with the same four-battle sequence: all towers draw.

## Not tested

- Real iOS/Android devices (Chrome mobile emulation only).
- Frame rate on low-end phones in very large battles.
- Audio quality on actual speakers (the sound code is exercised, but the output wasn't listened to).

# v3 Update — Continuous Links, Bastions, Beginner-friendly Campaign

## Inspection (v2.1 state)
- Deployment: finite orders (`dispatches`) sized by 25/50/75/100 % buttons, one soldier
  at a time per route, next one only after the previous is past halfway (kept).
- Capacity: per type/level (30–80). Production 0.5/s outpost.
- Combat: per-soldier HP/attack melee; Troop Strength = +5 % damage only.
- No defensive tower type. AI issues finite orders.

## Plan (implementation order)
1. Engine: links replace orders (continuous; optional finite `remaining` kept for
   tests). `createLink / breakLink / breakLinksFrom / linksFrom`. Invalidated only when
   the source is lost or a tanker target disappears / becomes friendly.
2. Capacity 100 for normal towers (bastion 60). Overflow rule: a soldier arriving at a full
   friendly tower is absorbed and discarded (event `overflow`); the link stays active.
3. Renderer: team-coloured link tracks with moving chevrons; opposing links meet at the
   midpoint; "FULL" indicator; slash trail for cuts.
4. Input: drag from your tower(s) → link; drag on empty ground → cut gesture
   (segment-intersection against your own visible tracks); remove % controls.
5. Combat: Troop Strength gives +10 % damage and +10 % soldier HP per level.
6. Bastion tower type: prod 0, never a link source, reinforceable, range/damage/cooldown,
   fires at enemies in range (neutral: everyone), capturable; visible range ring.
7. AI: link-based planning; bastion-aware (value, danger zones, capture).
8. Levels: L1–10 easier and teach links → enemy links → upgrades → bastions;
   L11–20 rebalanced with bastions. 20 levels, TurboCard on L20 unchanged.
9. Tests: headless rules + bot balance (beginner bot on L1–10), browser e2e with
   real touch link + swipe-cut.

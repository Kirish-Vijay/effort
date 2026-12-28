# Fitness and Last Light: build plan

**Goal:** build parts 2 and 3 of the design (fitness, height and weight, the camp game) on the branch, tested, with the game owner-only until Kirish switches it on.
**Spec:** [2026-12-28-last-light-design.md](2026-12-28-last-light-design.md)
**Architecture:** every game number and the battle live in `docs/camp.js` (pure, seeded, whole numbers), run by both the server and the phone. The server decides what counts. The Lab runs the same `Camp.act` on a pretend camp in the browser, so it can't touch anyone's wallet.
**Stack:** vanilla JS, Supabase Edge Functions (Deno), Postgres, Kotlin. No new runtime dependencies. `dev/` runs the real server on local Postgres (PGlite), never deployed.

## Constraints
- `docs/` is the public website: no specs, no secrets, no real names.
- Health data: consent before the first save, private to the player, deletable in one tap, never in a squad response. No BMI, no weight-loss framing, every estimate labelled.
- Nothing pays twice: every payment is a ledger row with a unique `(player_id, kind, ref)`.
- Whole-number maths in the battle, so every phone and the server agree.
- The old game keeps working untouched until the switch (`groups.camp_from`).
- Design: reference board first (house rule); Kirish sees it before the look goes live.

## Files
| File | Job |
|---|---|
| `docs/camp.js` → `window.Camp` | numbers, layout rules, `act`, `battle`, table scoring |
| `supabase/functions/effort/camp_api.ts` | camp routes and the 10pm job |
| `supabase/functions/effort/fitness.ts` | body and health routes, input cleaning |
| `supabase/migrations/20261229_fitness.sql`, `20261230_camps.sql` | tables, locked spending |
| `docs/fitness.js`, `docs/fitness.css` | Fitness tab |
| `docs/camp-ui.js`, `docs/camp.css` | camp, build mode, replay, raids, table |
| `android/.../Health.kt` | reads Health Connect beyond steps |
| `dev/` | local server and made-up squad |

## Tasks
Each: failing test, code, pass. Run `node --test "tests/*.test.mjs"`.

### 1. Body, lean, and health on the server
Tables `body_stats(player_id pk, height_cm, weight_kg, consent_at, lean_at)`, `health_days(player_id, day, m jsonb, hours jsonb, updated_at, pk(player_id, day))`, `players.health_ok timestamptz`. RLS on, no policies.
- `cleanHealth(raw) → {day: {m, hours}}`: known keys only: `dist` m, `kcal`, `active` min, `brisk` min, `vig` min, `rhr` bpm, `sleep` min, `vo2`, `spo2`, `floors`, `ex` [{t, min}] (max 6). Out-of-range values dropped, not clamped.
- `leanFor(cm, kg) → "speed brains power guard"`: tall ≥ 181, short ≤ 164; heavy ≥ 86, light ≤ 59. Absolute weight, so nothing BMI-like is worked out.
- Lean is written by the server into `character.lean`; `Game.stats` adds 1 per word. A phone can't set it, and editing answers keeps it. It changes at most every 28 days; deleting removes it at once.
- Routes: `POST /body {token, height_cm, weight_kg, consent}`, `POST /body_delete`, `POST /health {token, days}` (Android), `POST /health_consent {token, on}` (off deletes), `POST /fitness {token}` → own steps history, health, body.
- Tests: all ten classes reachable for all nine builds; no body or health key in any squad member's `/game` response; saving without consent is refused.

### 2. Fitness tab
`Fitness.summary(steps, health, body, today)` pure: this week against the 28-day middle value, weekday pattern, best days, streak with rest days, month and year totals, distance (height × 0.414 a step) and calories (0.53 × kg × km), activity points (brisk + 2 × vigorous) against 150. Charts follow the dataviz skill. Cards without data don't show.

### 3. Android health reads
`Health.kt`: permissions asked in groups (activity, heart, sleep); daily aggregates and hourly steps for the last 7 days (30 on first run), `POST /health`. Refusal hides, never blocks steps.

### 4. The battle
`Camp.battle({camp, seed, budget, zl, hero, mix, sides, raid, twist}) → {frames, kept, stars, hq, seconds}`; positions in 1/1000 tiles, health in whole points, `Math.imul` randomness. Tests: same input, same hash, in Node and the browser; raids run on to the end; 500 random camps never hang; under 50 ms.

### 5. Camp rules and money
`Camp.act(state, action) → {state, cost, note} | {error}`; actions `build`, `upgrade`, `move`, `sell` (75% back), `hq`, `swap layout`. SQL `camp_save(player, version, layout, hq, cost, ref, note)`: one lock, checks version and balance, writes the ledger and the camp together. Tests: no overspending, no double tap, stale version refused, nothing overlaps or leaves the grid.

### 6. Nights, raids, pay, table on the server
Tables `camps`, `camp_nights(player_id, day)`, `camp_raids(attacker, week, n)` with a unique `(attacker, week, target)`; `groups.camp_from date`. Job at 21:00 and 22:00 UTC runs when it's 10pm in London, plus catch-up on open. `campPay` replaces the tax from `camp_from`: tops up late days for 14 days. Table closes Monday noon.

### 7. Screens
Reference board, then camp, build mode, replay, raid, clan table, explain screen. 375 px first; keyboard and screen reader summary; reduced motion.

### 8. Lab, then the end check
Owner Lab entry. Full play-through on local Postgres for two phones; class perks within 3 points; `/code-review`; contrast, overflow, console errors, speed.

## Review focus
1. Clocks change at the end of March: the horde must run once that night, not twice or never.
2. Two phones on one account editing the same camp: the second is told to refresh and loses no Efforts.
3. A raid opened just before a friend changes their camp uses the copy the raider saw.
4. A player who joins on Friday: scored on days since joining, never last by default.
5. An iPhone day that syncs late, or is corrected down, after it was paid: tops up, never claws back.

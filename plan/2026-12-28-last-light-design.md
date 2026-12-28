# Effort: Last Light (design for approval)

28 December 2026. Working title. Nothing in part 2 or 3 is built yet.

## Why
The evening fight takes too long and the raid needs everyone at once. The squad has voted with its feet: Taxman fights fell from 22 a week in early November to 1 last week, and nobody has raided since 22 November. The new game has to be worth opening for two minutes on your own, and still give the squad something to argue about.

**Goals:** 1 to 3 minutes a day; never needs anyone else online; steps are what pay; one table that compares everyone fairly; layouts people enjoy tinkering with.
**Not goals:** live multiplayer, voice or troop micromanagement, buying strength with real money.
**It fails if:** the biggest walker always wins, missing a day hurts, or it nags.

## Decided by Kirish
Zombie camp with raids on copies of friends' camps. Improved iPhone Shortcut, no native iPhone app. Height and weight lean the class, the quiz settles it. The old game goes; progress carries over.

## 1. Sync (built and tested, not live)
- Every sync resends recent days, so a missed day fills itself in: 7 days on iPhone, 7 to 30 on Android.
- One failed database lookup no longer signs phones out and stops their sync.
- Android asks to be left running in the background, and reports its settings so a quiet phone can be explained.
- The new iPhone reading may correct a finished day downwards where the old Shortcut over-counted.

## 2. Fitness
A new **Fitness** tab, for you only. The squad sees steps, never health data.

| Shows | iPhone (Shortcut) | Android phone | Android + watch |
|---|---|---|---|
| Steps by day, week, month, year; this week against your usual; weekday pattern; best days; goal streaks with rest days | yes | yes | yes |
| Distance and calories (estimates from height and weight) | yes | yes | yes, measured where recorded |
| Time of day, active hours, brisk minutes, heart-point equivalent against 150 a week | no | yes, if the phone records fine enough | yes |
| Resting heart rate, sleep, workouts, VO2 max, oxygen | no | no | where the watch app shares it |

- Cards only appear when there's data. Every estimate is labelled as one. No BMI, no weight-loss framing, no injury claims.
- Android asks for each kind of data separately; saying no only hides that card.
- **Limit:** with the Shortcut only, iPhones get the first two rows. The rest would need the native app.

**Height and weight.** Optional, asked with a plain explanation and its own consent. Private to you, never shown to the squad, deleted in one tap. Used for distance, calories and class.
- Taller leans Speed and Brains; shorter leans Speed and Luck. Heavier leans Power and Guard; lighter leans Speed and Luck. In between, or skipped, leans nothing.
- Each lean is worth one point, less than a quiz question. Tested over 54,000 random players: every build can still be any of the ten classes, and none passes 30% likely. Everyone has the same 30 points.
- Existing players keep their class unless they choose to add their build. After that it changes at most once a season. Gear you own stays wearable.

## 3. The game

### A day
1. **Collect.** Steps become Efforts as they sync. No tax, no fight.
2. **Build.** Place or upgrade something, or move things around for free.
3. **10pm: the horde.** The same seed for the whole squad, matched to each camp's strength. The server works it out; nobody needs to be there.
4. **Watch.** A 20-second replay, that night or next morning. Repairs are free and automatic.

**Any time in the week:** up to three raids, one per friend, against a copy of their camp. Pick a side and three raiders, then watch. The owner loses nothing. **Sunday's** horde is bigger. In squads under four, spare raids are against made-up camps.

### Pay
| Steps | Rate | 3,000 | 8,000 | 15,700 | 20,000+ |
|---|---|---|---|---|---|
| First 5,000 | 1 Effort per 50 | | | | |
| 5,000 to 10,000 | 1 per 100 | | | | |
| 10,000 to 20,000 | 1 per 200 | | | | |
| **A day's pay** | | **60** | **130** | **178** | **200** |

Past 20,000 pays nothing more, so there's no reason to overdo it. A day that syncs late still pays in full, for up to 14 days. Allotments add a few Efforts a night if the camp holds.

### The camp
A 13 by 13 grid with the HQ in the middle. The HQ's level (1 to 8) decides how many of each you can have and how far they upgrade.

| Building | Job | From HQ |
|---|---|---|
| Wall | Slows them; they break the weakest way in | 1 |
| Watchtower | Shoots one at a time, long range | 1 |
| Spike trap | One big hit, resets each night | 1 |
| Allotment | A few Efforts a night | 1 |
| Fire pit | Burns everything close by | 2 |
| Decoy | Draws them away from the HQ | 2 |
| Floodlight | Slows everything in its beam | 3 |

HQ upgrades cost 300, 700, 1,200, 1,900, 2,800, 4,000 and 5,500. In simulation the squad's biggest walker reaches level 4 in about 8 weeks and level 6 in 26; the smallest reaches 3 and 4.
Zombies: walkers, runners and brutes. 26 at level 1, about 50 at level 6, tougher each level. A new weekly twist (fog, all from one side, brute night) stops one layout solving the game.

**Your walker** defends the HQ. Gear raises their damage by up to 20%. Each of the ten classes gets one camp perk; they must test within 3 points of each other on camp survival before release.
**Scrolling:** stay in your scroll budget and tonight's horde is 10% smaller. Over it, or not linked, changes nothing.

### The clan table (weekly, out of 100)
| Part | Points | How |
|---|---|---|
| Walking | 60 | Your best five days against **your own** usual (28-day middle value, held between 2,500 and 12,000), each capped at 120% |
| Nights | 25 | Average share of the camp left standing |
| Raids | 15 | Stars from three raids: half the camp, the HQ, everything |

Closes Monday at noon, so late phones count. Tap anyone to see their camp, replay and how each part compares with yours. Nobody pays the winner; last place gets a small salvage crate. Tables run in four-week seasons with a trophy.

### Does it balance?
Prototype battle, the squad's real step patterns, ten 26-week runs, everyone building sensibly:

| Player, average steps | 13,000 | 16,000 | 6,000 | 5,000 | 4,000 | 3,000 |
|---|---|---|---|---|---|---|
| Weeks won | 26% | 15% | 20% | 6% | 22% | 10% |

- **Layout matters:** at HQ 4 to 6, a planned camp keeps about 70 to 80% standing and a careless one about 35%.
- When the three biggest walkers build carelessly, the other three win about three weeks in four.
- These are computer players with my starting numbers. Real people will need a retune after two weeks.

### Carrying over
Characters, levels, gear, skins, chat, step history and the Journey story stay. Up to 1,000 Efforts carry over, and everyone gets 300 to start. The Taxman, tax, Sunday raids, Wednesday Hunt, paralysis and the payment to the top walker all go. The unreleased squad Den is replaced by camps.

## How it's built
- `docs/camp.js`: the battle and every number, pure and seeded, run by both the server and the phone, so the replay always matches the result. Whole-number maths only, so every phone agrees.
- Server decides everything that counts. New tables: `camps`, `camp_nights` (seed, snapshot, result), `camp_raids`, `body_stats`, `health_days`, `health_hours`. Edits are checked and paid in one locked step, like today's shop. A scheduled job runs the horde at 10pm UK time.
- Drawn on a canvas, isometric, reusing the existing 3D characters as sprites. Works without 3D on older phones, and has a reduced-motion and a text summary version.
- Tests: rules, the same battle on server and phone, no double pay, no overspending, no raiding twice, and full play-throughs on phone-sized screens.

## Order
1. Put the sync fix live.
2. Fitness tab, height and weight, class lean (one Android update covers all of it).
3. The game, built beside the old one and playable first in the owner-only Lab. The design reference board comes to you before the look is final.
4. Switch over on a Monday, with a one-screen explanation for the squad. The old code stays in git, so it can be put back.

## My calls, easy to change
The name; 10pm; three raids; the 60/25/15 split; the 1,000 carry-over cap; no payment between players; the scroll bonus.

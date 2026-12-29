# Effort

Out-walk your mates. A step-counting game for friend squads: steps are money, a Taxman turns up at 7pm every day, and on Sunday the squad raids a boss together. Works on iPhone and Android as an installable web app (no app store).

- **App** (`docs/`): Vercel, at https://effort-game.vercel.app (project `effort-game`; deploy with `npx vercel deploy --prod` from `docs/`). `index.html` + `app.js` is the game, `lab.html` + `lab.js` is the playtest build (bots, tuning knobs), `owner.html` is the owner's admin page, `start.html` is the setup guide for friends.
- **Rules** (`docs/game.js`, `docs/items.js`): every number in the game. The app, the lab and the server all run these same files.
- **Server** (`supabase/functions/effort`): one Supabase Edge Function plus Postgres. `index.ts` handles players, squads and step/scroll syncing; `game_api.ts` handles the game; `rules.ts` loads `game.js` and `items.js` from the live site.
- **3D** (`docs/arena3d.js`, `docs/models/`): three.js battles with CC0 models by Quaternius.

## The game

| | What happens |
| --- | --- |
| **Steps** | 100 steps = 1 Effort (up to 300 a day). 100 Efforts = 1 Endeavour, which is what gear costs. |
| **7pm, daily** | The Taxman takes 20% of the day's Efforts, more if you scrolled over budget, 5 points less if you beat the squad's average that day (5 more if you're 10% behind). Five minutes to tap him out: every hit cuts the tax, a knockout keeps it all, and you can steal up to 30% more. Miss it and he takes the full cut. |
| **Paying out** | What you bank in the fight is paid straight away. Steps after 7pm pay out after midnight on the same terms. A day you didn't fight settles after midnight at the full tax. |
| **Sunday 7pm** | A 15-minute squad raid, shared live. Your week's steps ÷ the squad average set your damage (×0.5 to ×1.6). Half the loot is split by steps, half by what you did. Beat the boss and next week brings the next one up the ladder. |
| **The weekly table** | The week's top walker gets +25% raid loot and 10% of the lowest walker's week. The lowest walker gets 25% less and gets hunted by the boss. The payment happens raid or no raid. |
| **Gear and levels** | XP comes from what you earn. Levels unlock rarer gear; gear raises your stats and the boss's level (and its reward). |

## How it fits together

- **The wallet is a ledger.** Every change is a row in `ledger` (a day's steps, a fight, a raid, the weekly payment, a purchase), unique per player and thing, so nothing is paid twice. Balance, XP and owned gear are all sums over it. Purchases go through the `spend` database function, which locks per player.
- **Settling** happens when someone opens the app (`/game`): any finished days and last week's table are paid out then.
- **Live raids**: the first squad member in becomes the host. Their phone runs the fight and streams it to the others over Supabase Realtime about 7 times a second; the others send their taps. If the host's phone goes quiet for 4 seconds, the next one takes over from the last snapshot. The host saves the fight to the server every 15 seconds. At the end the server works out everyone's pay itself from their real gear and steps. If nobody reports the end, the next `/game` call pays out from the last saved snapshot.
- **Notifications**: a ping at 6:45pm, 15 minutes before the Taxman (on Sunday it's about the raid). Players turn it on under Me → Reminders; on iPhone it only works once Effort is on the Home Screen. The `effort-push` function sends it: a database timer (`pg_cron` job `effort-evening-ping`) calls it at :45 past every hour, and it pings whoever's local time is 6:45pm, once a day each. Its signing keys were made on first use and live in `app_config`.
- **Signing in on another phone**: three ways, set up under Me → Signing in (Today nags until a player has one). **Fingerprint / Face ID** is a passkey for `effort-game.vercel.app`, synced to new phones by Google or Apple; the Android app uses it too, because `docs/.well-known/assetlinks.json` vouches for the app's signing key. **Email**: Supabase Auth sends an 8-digit code that proves the address, through Gmail SMTP set in the Supabase dashboard, with the Magic Link and Confirm signup templates showing `{{ .Token }}`. **Password**: squad code → tap your name → password; the `effort-auth` function keeps only a salted PBKDF2 hash, and five wrong tries pause sign-in for that account (15 minutes, then a day). A restore link can be pasted there too.
- **Testing a fight early**: on `owner.html`, pick a squad and open a 15-minute test window. It opens the Taxman and a raid for that squad straight away, and it counts for real.

## Last Light (camps) and Fitness

- `docs/camp.js` holds every rule and the battle itself. The server and the phone run the same file, so a night replays exactly as it was scored. `docs/camp-art.js` draws it, `docs/camp-ui.js` is the screens, `supabase/functions/effort/camp_api.ts` is the server. Design: `plan/2026-12-28-last-light-design.md`.
- A squad plays Last Light from `groups.camp_from` (a Monday). While it's empty they stay on the Taxman and the raids. People without a squad, and the welcome screen, go by `RULES.campsFrom` in `docs/game.js`.
- To switch a squad: `update groups set camp_from = '<a Monday>' where code = '<code>'`. The first squad and `RULES.campsFrom` are both set to 4 January 2027. New squads get theirs from `RULES.campsFrom`, or that week's Monday if it's passed. Don't give the column a default: a squad dated before it existed would be scored for those weeks.
- The horde runs from the scheduled job in `20261231_camp_night_job.sql`. If it's ever missed, the last three nights are run when someone opens the app.
- `docs/fitness.js` and `supabase/functions/effort/fitness.ts` are the Fitness tab. Health readings are only stored after the player agrees, only they can see them, and "Stop and delete them" on that tab removes them.
- Try it safely: the Lab's Camp tab is a practice camp kept on the phone. `cd dev && npm install && node server.mjs` runs the whole app with a made-up squad on http://localhost:5181/?me=tok1.
- Changing a number that affects a battle? Put `VER` in `docs/camp.js` up by one. Older nights and raids keep their score but can't be replayed.
- Tests: `node --test tests/*.test.mjs` (the real server code on a local database; run `npm install` in `dev/` once).
- Release order: migrations, `camp.js` / `game.js` into `app_files`, `effort`, `effort-push`, the site, then the Android app.

## Deploying

- **App and rules**: push to `main`. Open apps notice a new `app.js`, `game.js`, `camp.js`, `camp-ui.js` or `fitness.js` and reload when nothing's in progress. The server picks up a changed `game.js`/`items.js` within 10 minutes.
- **Server**: deploy `supabase/functions/effort` (all its `.ts` files) as the `effort` function with JWT verification off (the function does its own auth with player tokens).
- **Android app**: `android/` is Effort for Android: the game itself in a full-screen web view, plus what only an app can do (steps from Health Connect, short-video minutes from Usage access, a 6:45pm reminder, passkeys). It loads the game from the site, so game changes reach it as soon as the site is deployed. Changes to `android/` need a new build: run `./release-android.sh`, which builds and signs the next version on this laptop, puts it at `effort-game.vercel.app/effort-steps.apk` and bumps `docs/app-version.json`, so phones with the app show an Update banner. The signing key is `android/release.jks` + `android/keystore-password.txt` (not in git): keep a copy, since updates only install over builds signed with the same key.
- **Game rules on the server**: `effort` and `effort-push` read `docs/game.js`, `docs/items.js` and `docs/camp.js` from the `app_files` table, not the website, so hosting problems can't break the server. After changing any of them, upload it to `app_files` as well as deploying the site.
- **Step sync rules**: `supabase/functions/effort/sync.ts`, tested with `node --test "tests/*.test.mjs"`. Release order: run `supabase/migrations/20261228_sync_health.sql`, deploy the `effort` function, then the site, then the Android app.
- **Sign-in server**: deploy `supabase/functions/effort-auth` as `effort-auth`, JWT verification off.
- **Notifications server**: deploy `supabase/functions/effort-push` (its `index.ts` and its copy of `rules.ts`) as `effort-push`, also with JWT verification off.

## How data gets in

| What | iPhone | Android | Fallback |
| --- | --- | --- | --- |
| Steps | Shortcut, run when an everyday app opens → `/days?t=TOKEN&d=2026-12-27=5781_2026-12-26=8216` (the last 7 days every time; the older today-only `/log?t=TOKEN&steps=N` still works) | Effort for Android (`android/`, one tap) → `POST /days` (back to the last confirmed day, up to 30); HC Webhook → `/hc?t=TOKEN` also works | Me → Steps → Type them in |
| Scrolling | Shortcuts "App is Opened/Closed" automations → `/scroll?t=TOKEN&ev=open\|close` | Effort for Android (Usage access) → `/scroll`, or MacroDroid launch/close macros (same URLs), or Tasker → `/scroll?t=TOKEN&minutes=N` | Me → Scrolling → Type it in |

Each player's own links are in the app under **Me → Steps / Scrolling**.

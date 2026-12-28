# Last Light and Fitness: design reference board

Researched 28 December 2026, for approval before the look is final. Game rules: [the design](../../../plan/2026-12-28-last-light-design.md).

**In one line:** a small, flat-shaded allotment camp in lantern light, sitting in the app's existing navy night. Fitness uses the same lantern colour to show you against your own usual.

## 1. Outcome

**Last Light.** Someone opens it on a phone, one-handed, for one to three minutes. They must see at once whether the camp held, what they can afford and where it could go. It has to be worth tinkering with, and funny enough to screenshot into the chat. The players are a UK friend group in their 20s who already have Clash-style games on their phones, so a weak imitation will be spotted immediately.

**Fitness.** Private. It answers "am I walking more or less than I usually do?" in one sentence and one chart, then lets you dig. It must be honest about estimates and never tell anyone off.

**Price point:** free, between friends. Nothing here should look like it's selling something.

## 2. References

Twelve, all from official App Store or Steam listings. Everything under "seen" is visible in the saved image. Colours were sampled from the images, so they're approximate, and store pages include marketing frames. Motion can't be seen in a still; where I mention it, it's marked *(not verified)*.

### Base building and defence

**1. Thronefall** ([App Store](https://apps.apple.com/gb/app/id6744029320), [Steam](https://store.steampowered.com/app/2239150/Thronefall/)). The main reference.
Images: `thronefall-day-camp.jpg`, `thronefall-dusk-light-pool.jpg`, `thronefall-night-battle.jpg`
- **Colour:** the same buildings appear in day and night colours. Day ground is about half the picture in one flat teal (#206463), with one navy for every shadow (#041354) and one timber pair (cream top, red-brown side). At dusk the ground drops to #0e3541 and #0c2541, and only faces near the light turn amber (about #a9763c, 3% of the picture).
- **Small size:** two tones per object plus a dark outline. The watchtower reads from its four legs and pointed roof alone. The developers [say silhouettes carry most of the information](https://gamedeveloper.com/design/mastering-minimalism-and-layering-complexity-with-strategy-game-thronefall), and chose few colours and simple models so two people could make it.
- **Grid and spacing:** a lot of empty ground. Farm plots are flat striped squares, so they never hide anything.
- **Weak spot:** in the big night battle, health bars over everything become noise.
- **Copy:** store line is five or six words, day against night.

**2. Into the Breach** ([App Store](https://apps.apple.com/gb/app/id1616542180), [Steam](https://store.steampowered.com/app/590380/Into_the_Breach/)).
Image: `into-the-breach-board.jpg`
- **Grid:** an 8 by 8 board drawn as a thick slab on near-black (#16171b, a third of the picture). The board fills the screen height and the controls sit in the corners.
- **Tile shape:** measured from the screenshot, tiles are roughly 1.3 times as wide as tall, not the usual 2 to 1. That gives a bigger, more tappable tile.
- **Components:** the tile's own surface says what will happen. Red stripes mean danger, orange means reach. A small panel explains whichever tile you're on. "Undo move" sits beside the main button.
- **Colour:** grey ground, so orange and red are the only loud things.

**3. Clash of Clans** ([App Store](https://apps.apple.com/gb/app/id529479190)).
Images: `clash-of-clans-village-growth.jpg`, `clash-of-clans-tower-levels.jpg`, `clash-of-clans-clan-war.jpg`
- **Upgrades you can see:** the archer tower at levels 1, 6 and 13 changes material and outline (open timber, then stone and timber, then armoured stone), not only its number.
- **Walls:** they join into one line, so a layout reads as a shape.
- **Components:** collect bubbles float over buildings. On the war map each player *is* their town hall, with a name and up to three stars above; beaten bases are rubble.
- **Weak spot:** the level 58 village is too dense to read at phone size. Our level 8 camp can hold 94 pieces on 121 squares, so we have the same risk.
- **Type:** very heavy outlined capitals. The app already has its own version of this.

**4. They Are Billions** ([Steam](https://store.steampowered.com/app/644930/They_Are_Billions/)).
Images: `they-are-billions-camp-at-dusk.jpg`, `they-are-billions-horde-at-wall.jpg`
- **Horde:** the zombies read as one moving mass with paler big ones dotted through it. You see pressure on a wall, not individuals.
- **Light:** small amber lamps (#c69151 and brighter, about 2%) on near-black brown (#211307, #36230d). They mark what's yours.
- **Reject:** the brass machinery frame, the tiny stats, the blood.

**5. Kingdom Two Crowns** ([App Store](https://apps.apple.com/gb/app/id1477991646)).
Images: `kingdom-two-crowns-dusk.jpg`, `kingdom-two-crowns-night-fire.jpg`
- **Mood:** the clearest dusk and firelight here. Night is about 85% near-black (#0d0e13, #14141a) with fire only a percent or two (#b89d54), and it still feels warm because the fire lights the wall and grass beside it.
- **Copy and components:** none of the nine store shots has a line of text over the scene, and hardly any interface.
- **Reject:** pixel art. It would fight the app's smooth 3D walkers.

**6. Plants vs. Zombies** ([App Store](https://apps.apple.com/gb/app/id893677096)).
Image: `plants-vs-zombies-lawn.jpg`
- **Tone:** the best example of funny, bloodless zombies. Grey-green skin, office jackets and ties, set against a lawn, mowers and a hosepipe.
- **Shelf:** each card is a drawing and a price, nothing else. The shovel (remove) sits in its own slot.
- **Progress:** one bar, with a zombie head moving along it, shows how much of the attack is left.
- **Type:** chunky lettering on wooden boards for messages.

### Walking games

**7. Pikmin Bloom** ([App Store](https://apps.apple.com/gb/app/id1556357398)).
Images: `pikmin-bloom-steps-week.jpg`, `pikmin-bloom-team-goal.jpg`
- **Chart:** seven bars. The selected day is full green (#09c49a), the others a paler tint (#80decc), the goal is one line labelled on the right, and a crown marks the best day. One hue does everything.
- **Team bar:** one bar split into coloured pieces, with the friends' faces underneath.
- **Copy:** the shared goal is captioned "Let's take it easy!", which fits our no-nagging rule.

**8. Zombies, Run!** ([App Store](https://apps.apple.com/gb/app/id503519713)). British, and the closest thing to this idea.
Image: `zombies-run-base.jpg`
- **World:** an isometric township of allotments, greenhouses, red-tiled houses, fences and a playground. Ordinary places made slightly wrong.
- **Weak spot:** many mid-tones of similar strength (#a49888, #8c7863), so nothing stands out on a phone. We take the subject and avoid the shading.

### Fitness

**9. Google Fit** ([App Store](https://apps.apple.com/gb/app/id1433864494)).
Images: `google-fit-home.jpg`, `google-fit-day-chart.jpg`
- **Order:** big number, three small numbers (calories, distance, minutes), then cards. A card is a title, a time span, one number and one tiny chart.
- **Chart:** thin bars, two or three grid lines, labels on the right, arrows to step through days.
- **Week strip:** seven small rings with a tick over the days you made it. A missed day is just unfinished, not red.
- **Copy:** one plain sentence says what steps are useful for.

**10. Gentler Streak** ([App Store](https://apps.apple.com/gb/app/id1576857102)). Its listing shows App of the Year and Apple Design Award badges.
Images: `gentler-streak-steps-vs-typical.jpg`, `gentler-streak-usual-band.jpg`
- **Comparison:** "Above Typical Sunday" sits right under the number, and the chart draws today in amber against a grey typical Sunday. That is exactly our "against your usual".
- **Band:** your normal range is a filled shape and each day is a dot in or out of it. Rest is offered as a choice next to activity.

**11. Oura** ([App Store](https://apps.apple.com/gb/app/id1043837948)).
Images: `oura-heart-health.jpg`, `oura-vitals.jpg`
- **Labels:** the heart chart's axis says Above, Aligned, Below instead of numbers. You don't need to know what 58 means.
- **Dark surfaces:** charcoal (#19181d) with cards one step lighter (#272a2e) and a single blue for data. Off-white text, not pure white.
- **Reject:** soft glows, frosted buttons, serif headlines, and any claim about age or health.

**12. Garmin Connect** ([App Store](https://apps.apple.com/gb/app/id583446403)).
Image: `garmin-range-switch.jpg`
- **Component:** the same 1d / 7d / 4w / 1y switch at the top of several screens, so you learn it once.
- **Weak spot:** a score of 90 out of 100 with no context. We show the comparison first.

**Looked at and left out:** State of Survival (realistic guns, seven counters on screen, a typo in its own store art), Walkr (thin sci-fi text), Apple Fitness (goal rings imply failure when they don't close), Kingdom Rush (too dense for portrait), Townscaper (lovely lit windows at night, no game interface to learn from), Rebuild 3 (listing last updated in 2020), Google Health (its listing still shows older Fitbit screens).

## 3. Steal list

| Decision | Reference | Exactly what is taken | Why it suits these players |
|---|---|---|---|
| Flat two-tone buildings with a dark outline | Thronefall | One light and one dark face per material, one outline colour | Reads in a second on a phone, and the app already uses an ink outline |
| Same camp, three colour sets: day, dusk, night | Thronefall | Swap ground and face colours; geometry stays put | You see the evening coming without a countdown nagging you |
| Light only where there's a fire, the HQ or a floodlight | Kingdom Two Crowns, They Are Billions | A small warm area, dark everywhere else | Makes a fire pit satisfying to place; it is also where the camp is safest |
| Board as a slab with visible edges | Into the Breach | Thick soil edge, plain night behind | Fits the app's chunky panels without another frame |
| Tiles 4 wide by 3 tall | Into the Breach | Less squashed than the usual 2 to 1 | About 50% more height for the same width, which portrait phones have spare |
| The ground shows what's allowed | Into the Breach | Tinted squares plus stripes for "no" | No rule text to read |
| Undo next to the main button | Into the Breach | Same position, always visible | Tinkering is the fun part; mistakes should be free |
| Upgrades change the material | Clash of Clans | New outline at levels 1, 3, 5 and 7, pips in between | Friends can judge a camp before tapping it |
| Joined-up walls | Clash of Clans | Neighbouring pieces connect | A layout becomes a shape you can argue about |
| Your HQ is your badge in the table | Clash of Clans war map | Small HQ drawing by each name | Shows progress without another number |
| Zombies as a crowd, brutes standing out | They Are Billions | Small simple walkers, a few big pale ones | You watch the wall, which is where the story is |
| Sheds, water butts, hi-vis, people in work clothes | Plants vs. Zombies, Zombies, Run! | Ordinary British places and jobs; new drawings | It's the joke, and it keeps gore out |
| Shelf cards: drawing, name, price | Plants vs. Zombies | One glance per card | Choosing takes seconds |
| Attack progress bar | Plants vs. Zombies | One bar with marks where something broke | You can jump to the good bit |
| Messages painted on boards | Plants vs. Zombies | Short signs in one lettering style | Carries the dry humour |
| Three-part score bar | Pikmin Bloom team bar | Pieces for each part, faces beside it | 60/25/15 explained without explaining |
| Selected bar strong, others muted, crown on the best | Pikmin Bloom | One hue in two strengths | Quick to read and safe for colour-blind players |
| "Above your usual Sunday" under the number | Gentler Streak | Comparison in words, before the chart | Fair to small and big walkers alike |
| Rest days drawn as chosen, not missed | Gentler Streak, Google Fit | Own mark, no red | Missing a day mustn't hurt |
| One number and one small chart per card | Google Fit | The card pattern and its order | What was asked for: like the old Google Fit |
| Words on the axis for heart rate | Oura | Above, usual, below | No medical knowledge needed |
| One range switch everywhere | Garmin | Day, week, month, year in one place | Learn it once |

## 4. Fonts

### What the references use

| Reference | Typeface | How sure |
|---|---|---|
| Clash of Clans | You Blockhead, Comicraft (commercial) | The foundry [says so](https://comicraft.com/?p=1082). [Fonts In Use](https://www.fontsinuse.com/uses/28276/clash-of-clans) reportedly also names CC Back Beat in the game; that page refused me, so unconfirmed |
| Plants vs. Zombies logo | Burbank Big Condensed Bold and House of Terror, House Industries (commercial) | One [fan site](https://fontmeme.com/plants-vs-zombies-font/), read through search results only |
| Into the Breach | Files named JustinFont, plus Roboto | A [modder's file list](https://gist.github.com/KnightMiner/d7889a8728b7b6b3c0ede8161ea15293). Which text uses which isn't stated |
| Google Fit | Looks like Google Sans | By eye. It has been [open licensed](https://github.com/google/fonts/tree/main/ofl/googlesans) since late 2025 |
| Oura | Akkurat and Editorial New (commercial) | An unofficial page describing its website, not the app. Unconfirmed |
| The other seven | Not identified | I found no reliable source, so I haven't guessed |

No commercial font is needed. Google Sans is the one real reference face that's free to use, but it would make the tab look like Google's product, so I'd leave it.

### Two candidates

All are SIL Open Font Licence and can be self-hosted. I measured the digits in a browser. Rule for either pair: words on signs in the first font, every number in the second. (Lilita One, used for the app's big numbers now, doesn't have equal-width digits.)

**A. Hammersmith One + Signika (recommended)**
- *Hammersmith One*: signs, building names, card titles, result lines. Based on the Johnston lettering tradition of the London Underground, so a daft message reads like an official British notice. One weight, lighter than the app's headings, so the two don't compete. Its digits are not equal width: never use it for numbers.
- *Signika*, 400 to 700: everything else. Designed for signs and wayfinding, readable at 11 px in my test. Digits are equal width at both weights tested, so columns line up.
- Source and licence: [Hammersmith One](https://fonts.google.com/specimen/Hammersmith+One), [licence](https://github.com/google/fonts/blob/main/ofl/hammersmithone/OFL.txt). [Signika](https://fonts.google.com/specimen/Signika), [licence](https://github.com/google/fonts/blob/main/ofl/signika/OFL.txt).

**B. Grandstander + Encode Sans Semi Condensed**
- *Grandstander*, weight 800: rounder and more hand-painted, and heavy enough to sit near Lilita One. Funnier, but closer to a children's game.
- *Encode Sans Semi Condensed*, 400 to 700: equal-width digits within each weight; plainer and slightly wider.
- Source and licence: [Grandstander](https://fonts.google.com/specimen/Grandstander), [licence](https://github.com/google/fonts/blob/main/ofl/grandstander/OFL.txt). [Encode Sans Semi Condensed](https://fonts.google.com/specimen/Encode+Sans+Semi+Condensed), [licence](https://github.com/google/fonts/blob/main/ofl/encodesanssemicondensed/OFL.txt).

**Ruled out because earlier projects use them:** National Park (the Goals app's reference board), the Sofia Sans family (Amazura), Barlow Semi Condensed (RE&D command centre). I searched stylesheets, pages and READMEs in the `Organised 8` project folders and found none of the four fonts above.

Load the fonts only when these tabs open. No font files were saved.

**Sizes:** result line 26 px; card title 19; building sign 13 minimum; body 15/21; table numbers 15; totals 20; hero number 40; axis labels 11 minimum.

## 5. Recommended direction: "Lamp on in the shed"

### Fitting into the navy app
**If it exists on another tab, it keeps its look.** The header, wallet, bottom dock, panels, gold buttons, Lilita One and Rubik stay as they are. New colours and fonts live only inside the board, on wooden signs, on shelf cards and inside chart cards.

The night around the board is the app's own navy, so there's no visible join. The ground is a dark teal next to it. The warm colour is an orange lantern (#FF9E4A), kept clearly apart from the app's gold (#FFC83D), because gold already means Efforts and "do this".

### Palette

| Role | Hex | Use |
|---|---|---|
| Ink | #0A0F26 | Outlines and text on bright fills (the app's own) |
| Night | #0B1433 | Behind the board |
| Board card | #16233F | Shelf, chart cards, table rows |
| Dusk ground | #1E3A3C, checker #234447, rim #35595A | The main ground, about half the board |
| Day ground | #4A7A58 | Morning to late afternoon |
| Soil | #5B4330 top, #36271F side | Slab edge, allotment beds |
| Timber, lit | #CF9256 top, #A8703C and #6B4527 sides | Fences, towers and signs near a light |
| Timber, unlit | #8C6A4C top, #5E4638 and #4A3630 sides | The same away from light |
| Tin | #8DA2B3 and #40536A | Roofs, oil drums, later walls |
| Brick | #C46A4E and #8A4633 | HQ, top-level walls |
| Lantern | #FF9E4A, core #FFE1A0 | Fire, windows, and "you" in charts |
| Hi-vis | #DDE36A | Decoy, and your own raiders' sashes |
| Zombie | #A9C27A skin, #40536A clothes | Nothing else uses this green |
| Crops | #7FB56A | Allotment rows |
| Danger | #FF8A7D | Breach, can't place, can't afford; always with stripes or words |
| Success | #7FD99A | Can place, held; always with a tick or words |
| Text | #F4E9D2, quieter #C6BDA8 | On all dark surfaces |
| Usual | #8FA3C4 | Your usual range in charts |

Rough share of the camp screen: night and ground 70%, buildings 18%, lantern light 7%, zombies 3%, signals 2%.

### Contrast, calculated with the WCAG formula

Text needs 4.5 to 1; shapes that carry meaning need 3 to 1.

| Text pair | Ratio | | Text pair | Ratio |
|---|---|---|---|---|
| Text on night | 15.0 | | Danger on card | 6.8 |
| Text on card | 13.0 | | Danger on app panel #1D2A5E | 5.9 |
| Text on dusk ground | 10.1 | | Danger on dusk ground | 5.3 |
| Text on timber sign #6B4527 | 7.0 | | Danger on timber sign | **3.7, don't use** |
| Text on dark brick | 5.8 | | Success on card | 9.1 |
| Quiet text on card | 8.4 | | Usual on card | 6.1 |
| Quiet text on dusk ground | 6.5 | | Lantern on card | 7.6 |
| Ink on lantern | 9.2 | | Ink on danger | 8.3 |

| Shape on dusk ground | Ratio | |
|---|---|---|
| Zombie | 6.2 | clear |
| Lantern | 5.9 | clear |
| Lit timber top | 4.6 | clear |
| Tin roof | 4.6 | clear |
| Brick | 3.2 | just clear; the HQ also has a tin roof, window and flag |
| Unlit timber top | 2.5 | below 3. Brighten it, or keep the fence posts and joined line doing the work, for walls away from light |

The three score colours, walking #E07B28, nights #3E8ED6 and raids #2FA37C, passed the colour-blindness validator on the card colour. Blue and green are close for the rare tritan type, so each piece also has its number and a fixed position.

### Tile size and view

I drew a rough block version to test this: `own-tile-size-test.png` (left: whole camp; middle: build view; right: the usual 2 to 1 tile for comparison). It's my own sketch and a size test, not final art.

| View | Tile | Board | Used for |
|---|---|---|---|
| Whole camp | 27 x 20 px | 351 x 260 | Opening screen, replay, looking at a friend's camp |
| Build | 48 x 36 px | 624 x 468 | Placing, moving, upgrading |

- At 4 by 3 the whole camp is 260 px tall. At the usual 2 to 1 it would be 176 px and the screen would look empty.
- In build view the full height fits a 375 x 812 phone, so you mostly drag left and right. In a small phone's browser it needs both directions.
- The outer ring of squares can't be built on. Let it run off the edges in build view.
- **Two fixed zooms, no free pinch needed.** Pinching or double-tapping switches between them; so does a button.
- **Tapping:** in build view, centres of neighbouring squares are 30 px apart. That's over the [24 px accessibility minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) but under the 44 px people find comfortable. So a tap picks the nearest square, never commits, and can be nudged. In the whole-camp view, a tap only zooms in there; it doesn't select.
- Snap positions to whole pixels and draw at the phone's real pixel density, or thin outlines will blur.

### Buildings: one outline each

Every building is one square, so height and shape tell them apart. Heights are in tile heights (36 px in build view). Test each as a solid black shape at 27 px before colouring it.

| Building | Shape | Height | Levels 1, 3, 5, 7 |
|---|---|---|---|
| HQ | Potting shed: steep roof, lit window, flag. The only gabled roof and the only flag | 1.5 | Shed, shed with chimney, brick lock-up, brick with a glasshouse on top |
| Wall | Low joined fence with posts | 0.5 | Pallets, planks, corrugated tin, brick |
| Watchtower | Four legs, gap under, pointed roof | 1.9 | Timber, braced timber, tin-clad, brick base |
| Spike trap | Flat cluster of garden forks, points up | 0.4 | More points, then a tin frame |
| Allotment | Flat bed with three green rows | 0.1 | Sprouts, beans, canes, prize marrow |
| Fire pit | Oil drum with a flame. The only moving light | 1.0 | Drum, taller drum, twin drums, brick hearth |
| Decoy | Scarecrow in hi-vis holding a radio. The only T shape | 1.2 | Better radio each time |
| Floodlight | Thin pole, angled lamp, pale beam on the ground | 1.5 | One lamp, two, four, tin mast |

- Draw from back to front. When something is selected, fade tall things directly in front of it to 35%.
- At level 8 the camp may hold 94 pieces. That's why walls, traps and allotments stay low, and why only fires, the HQ and floodlights get light.
- **Light is a flat, hard-edged warm shape on the ground in two steps, plus lit face colours.** No blurred glow.
- Walkers keep their 3D look at about 1.2 tiles tall with the same ink outline. Zombies: simple, arms out, work clothes. Brutes twice as wide.

### Build mode controls

From top to bottom at 375 px:
1. **Compact bar, 48 px:** back, Efforts left, undo. The dock is hidden while building.
2. **Board.**
3. **Shelf, 132 px:** cards 84 px wide in a sideways row, so the fifth is cut off and shows there's more. Each has the drawing, name, price and "2 of 3". Too dear: price in danger with "12 short". Not unlocked: outline only with "HQ 3".

**Placing:** tap a card. Squares you can use brighten, blocked ones get stripes. A ghost appears on the free square nearest the middle, then you tap or drag it. While dragging, it sits 40 px above your finger. The shelf becomes **Cancel** and **Place, 70** (48 px tall). Nothing is paid until Place.
**Walls:** drag to paint a run; the button counts as you go ("Place 7 walls, 84").
**Existing building:** tap it for a card with level pips, what the next level does, then Upgrade, Move and Sell. For walls add "Whole run".
**Undo** covers moves. Selling gives back only 75%, so it asks once.
**Without touch:** arrow keys move a square cursor, Enter places, Escape cancels, and the camp is also available as a list.

### Night replay, 20 seconds

| Time | What happens |
|---|---|
| 0 to 2 s | Dusk drops to night. Fires and the HQ window light one by one. A sign says how many turned up and from which side |
| 2 to 17 s | Whole-camp view. The battle runs up to 90 seconds, so about six times speed. The view moves in once, to 36 px tiles, at the worst break, then back out |
| 17 to 20 s | Dawn colours wipe across. Result sign and the share still standing |

- **Bar at the bottom:** progress with small marks where something fell. Tap a mark to jump there. Skip is always visible, plus 1x and 2x.
- **Health bars only on damaged buildings,** gone after a second. This avoids Thronefall's clutter.
- **A hit** is a short pale flash on the building. A broken wall becomes flat planks. Zombies fall over and fade. No blood.
- **Reduced motion:** five stills (arrive, first break, worst moment, last stand, dawn) with one line each. The written summary is always there.
- **Sign wording:** under eight words, dry, never blaming. "Camp held. Mostly." "Nine got in. The shed's fine." "The radio took it well."

**Raids** use the same board, but you're the zombies. Your raiders wear hi-vis sashes so you know who to cheer for. Four big edge arrows pick the side and three cards pick the crew. Your friend's name is on a sign by the HQ, and "This is a copy. They lose nothing." shows before you start. Results are three stars with words: half the camp, the HQ, everything.

### Clan table

One row per person, 68 px tall, best first. In a 327 px row: place (22), face (36), then name with the bar below, then the total (44).

- **The bar is three fixed slots, sized 60, 25 and 15, about 205 px in all.** Each fills from its left. An empty stretch shows where points were left behind, which a normal packed bar hides.
- The three numbers sit under their slots at 12 px. The total is 20 px, bold.
- One key at the top names the slots: Walking 60, Nights 25, Raids 15.
- Each person's small HQ drawing sits by their name. Your row has the app's cyan outline. First place gets the app's crown. Last place gets a small crate and no red.
- Under the title: "Closes Monday noon", and whose phone hasn't synced yet.
- Tapping a row opens their camp, replay and the same three slots as you against them.
- Screen readers get a real table with those five columns.

### Fitness

**Order:** range switch (Day, Week, Month, Year), one sentence, the main chart, three small numbers, then cards. Cards without data don't appear.

**The sentence comes first:** "41,200 steps this week. About 3,900 more than usual by now." Compare with the same point in a usual week, or every Monday looks like a failure.

**Main chart (week)**
- Seven bars, 28 px wide, rounded at the top only, on the card colour, 160 px tall.
- Selected day in lantern #FF9E4A, others in #A8704A (3.8 to 1 on the card). Days to come are an empty baseline.
- **Your usual is a short line across each bar at that weekday's own level,** in the text colour with a thin ink edge so it shows over a bar. This is better than one goal line because your Sunday isn't your Tuesday.
- Two grid lines at most, labels on the right. The best day gets a small crown.
- Tap or slide along: the sentence and number change. No floating bubble under your thumb.

| Other view | Form |
|---|---|
| Day | 24 thin hourly bars where hours exist; otherwise the day's number against that weekday's usual |
| Month | One thin bar per day over a band of your usual range |
| Year | Twelve bars of **average steps a day**, so a part month is fair |
| Weekday pattern | Seven dots on a shared scale with a line for the usual spread |
| Best days | Three rows: date, steps, what day it was |
| Streak | Five weeks of dots: filled for walked, a small deckchair for rest, hollow for neither |
| Distance and calories | Number only, "about", with "estimated from your height and weight" |
| Activity points | One bar to 150 with last week's position marked; carries on past the end |
| Resting heart rate | Line in #FF8F87 over your usual band, axis in words: above, usual, below. The number is in the text |
| Sleep | Seven bars in #B9A5F0 with your usual as a line. Hours only, no score |

One hue per card, never two scales on one chart, and no red for a quiet week. A small padlock line at the top, "Only you can see this", stays put. Every chart has its numbers as a list behind "See the numbers".

### Motion
Short and with a reason: a placed building drops 8 px and settles (180 ms), joined walls click together, a range change slides the bars (220 ms), fires flicker between three drawings. Nothing pulses to ask for attention. All of it stops with reduced motion.

## 6. Banned defaults avoided

- None of the banned stock fonts, and neither of the app's current ones.
- No gradients or glows of our own: light is flat shapes with hard edges. The app's existing buttons keep theirs.
- No frosted panels, emoji icons or generic line icons: buildings are the icons.
- No cream page with serif headings. The warm off-white is only for text on dark.
- No numbered eyebrows, no hero with three cards.
- No goal rings, though most fitness apps use them. An unclosed ring says "failed", and our comparison is with yourself.
- Not the usual zombie look either: no blood splatter, stencil lettering, rust textures or biohazard signs.

## 7. What isn't verified

- **Motion and feel:** I worked from stills and listings, not by playing the games.
- **Fonts:** seven references unidentified; Oura, Google Fit and Plants vs. Zombies are weakly sourced (section 4).
- **Real art at 27 px:** my size test used simple blocks with about 40 pieces, not a full level 8 camp of 94, and not the real walkers. Test that first.
- **Performance** on older phones wasn't tested.
- **Contrast** is for flat colours. Text over moving scenes always needs a sign behind it.
- Oura's and Garmin's screens may differ by country and device.

## 8. Housekeeping

- Reference images are other people's artwork. `../.gitignore` keeps new ones out of git; never publish them or put them in `docs/`. My own test image is ignored too.
- **Four third-party screenshots were already committed** before that rule (`brawlstars-…`, `clashroyale-…`, `conqueror-…`, `duolingo-…`). Ignoring doesn't remove them from git. That's for Kirish to decide.
- Only techniques are taken from the references. No artwork, wording or logos are to be copied. Sign wording above is new.

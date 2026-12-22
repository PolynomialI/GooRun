# Goo Run — review workflow

A pass is every step below, in order, with what was found written into the log at the end. Fix what a pass finds, then run the pass again; a change is only done when a pass after it is clean.

## 1. Run the checks (numbers first)
| Step | Command | Must show |
| --- | --- | --- |
| Unit and replay tests | `node tools/test.mjs` | 0 failed |
| Every level proven (finish, 3 golds, ability spots) | `node tools/levels.mjs` | no BOT FAILED, golds 3/3 each |
| Generated stretches finishable (reseeds a stuck one) | `node tools/autoprove.mjs` | every level "ok" |
| Difficulty curve | `node tools/difficulty.mjs` | rises inside each world and from world to world (see criteria) |
| Level maps | `node tools/levelmap.mjs` | a PNG per level in `shots/maps/` |
| Levels in the page, both sizes | `WORLD=n node tools/shoot.mjs w1all` | every level finishes with 0 falls and 3 golds; console clean |
| Review shots | `node tools/shoot.mjs review` (5 points per level, both sizes) | `shots/review/` |
| Screens, flow, touch, portal | `shoot.mjs screens`, `flow`, `touch`, `PORTAL=… portal --dist` | console clean, all steps ok |
| Blobs | `shoot.mjs closet8`, `gait` | all 8 read clearly |
| Build | `node tools/build.mjs` | under 3 MB |

## 2. Look at every picture (contact sheets: `python3 tools/sheet.py out.jpg 5 0.2 shots/review/w1_*`)
For each level map:
- [ ] It has a character of its own: at least one stretch that looks like nothing else in the level (shape, worn field, ribbon, helix, set piece).
- [ ] No long stretch of plain, fully tiled tunnel (more than ~12 rows) outside the run-up and run-out.
- [ ] Gaps read as a pattern (worn lace, stepping stones), not as single random holes.
- [ ] Drops lead the eye along a line you can actually take; floating drops mark each jump.
- [ ] Golden drops sit off the easy line: a choice, not a free pickup.

For each review shot (both sizes):
- [ ] The blob is readable against what is behind it (colour and value contrast).
- [ ] The next decision (gap, wall, item) is visible early enough to react (at least ~1 s ahead).
- [ ] Nothing important is hidden behind the blob or a HUD element at 640×360.
- [ ] Sky, tiles and items look like the same world; no stray colours.
- [ ] No text on screen except numbers, the title, and blob names.

For screens, blobs and listing shots: same list, plus every button is at least 44 px at 640×360.

## 3. Criteria with numbers
- Level length 55–100 s at run speed (validator allows 45–120 s).
- Difficulty (`tools/difficulty.mjs`): open share of the tunnel and the "narrow" share rise across a world; World 1 level 1 is the easiest level in the game and World 5 level 8 the hardest.
- Every jump is inside the reach table (PLAN §3.2): plain jumps over at most 3 open rows; wider only with a pad or speed strip.
- 60 fps budget: JS under 2 ms per frame median (`tools/shoot.mjs perf`).

## Log
(newest first; each entry: date, what was looked at, what was wrong, what changed)

**Dec 22, pass 21**
- Speed pads only widened the view → at a boost the screen edges now also smear towards the middle (radial blur, 8 taps, strength with the boost, nothing in the middle third). Part of the glow pass, so off on "low".

**Dec 22, pass 20**
- Endless at 1740 m: World 3's pale ice tunnel glowed all over and lost its contrast → its glow starts at a brighter level (knee 0.72 → 0.85) and is weaker (0.45/0.55 → 0.35/0.4).
- Golden drops on far walls were small and easy to miss → lit from within (+0.32 warm), so the glow pass gives them a halo.

**Dec 22, pass 19**
- A level opened with a cut straight to the chase view → the camera starts 3.2 higher and 7 further back (outside the tunnel mouth at the start of a level) and settles behind the blob over 1.1 s while the run begins (new `shoot intro`). Respawns don't repeat it.

**Dec 22, pass 18**
- Close up, each tile's dome showed an X of creases from its corners to its middle (the top ring was nearly square, then a fan) → two more rings near the top that turn round, and 5 segments per corner instead of 3. About twice the triangles per near tile (far tiles keep the plain version).

**Dec 22, pass 17**
- The cloud sea below the bridges was a flat noise print → the slope of the cloud heights (two more noise samples a pixel) lights each billow from the sun's side, with the shaded sides 14% darker. Checked in all five worlds.
- Light shafts: when the sun is on screen, its glow is smeared towards it in 32 steps (strength per world, 0.12–0.4, fading near the screen edges). Subtle by design.
- World 5's glow hazed its open bridges pink (the bright horizon line and sun crossed the knee) → wide glow 0.8 → 0.42, knee 0.6 → 0.68; the tunnel edges still glow.

**Dec 22, pass 16 (owner: performance can wait)**
- Added post effects (`src/render/post.js`): the scene draws into a 4× antialiased offscreen buffer; bright parts are blurred at half and quarter size and screen-blended back (glow), with a 6% colour lift and a soft vignette. Per world (palette `bloom`, `bloomKnee`): Neon Storm strongest (0.65/0.8, knee 0.6), Sunset Candy and Citrus Noon lightest (knee 0.88–0.9), because at the default strength World 1's pastel sky washed out to white. Off on the "low" quality setting (new `shoot quality` check: low off, auto and high on). Cost: one extra full-size resolve and 8 small fullscreen passes a frame.

**Dec 22, pass 15**
- Islands above the bridge show their undersides, and in the bright World 4 sky they still hung as near-black cones (pixel 61/76/95) → more light bounced up from the clouds below and a lighter shadow tint; the same spot now reads 88/105/115. Night worlds barely change, since their clouds are dark.

**Dec 22, pass 14**
- The respawn was silent → a soft rising goo blip (240 → 720 Hz in 0.09 s, with a low thump), peak −15.3 dBFS, level with a hard landing (−15.0) and the fall whoosh (−16.7). Sound check renders 45 s per song now (70 s ran past 10 minutes on a busy machine).

**Dec 22, pass 13**
- Falls (new `shoot fall`: w1/1 run straight into its first hole): the blob vanished below, then appeared at the checkpoint with a hard cut → it pops in from 35% size, overshoots ~6% at 0.25 s and settles by 0.45 s, flinging a ring of 10 goo drops.

**Dec 22, pass 12**
- World 3 (Aurora Night) tiles read as grey slate → icier base colour (#a9b6d2 → #b4cdee) and cold blue depths under the surface with a faint cyan glow where the frost thins. Tunnel shot: mean saturation 72 → 89, brightness 151 → 168 (of 255).
- World 2 tile sides read muddy brown under the blue light → pinker coral seams (#d8604c → #ff6f8e); a small change.
- Closet at 640×360: the camera pulls back further on short screens (4.4 instead of 3.9); the name now only touches the tile's bottom edge by a few pixels.

**Dec 22, pass 11**
- Ability spots: in the penguin's duck spot, the gates it had already slid under stayed 30% visible between the camera and the blob and covered most of the screen → gates the blob is past fade to 6%.
- Perf showed one 21–27 s frame in World 3, World 5 and endless. Traced to the test's heap profiler (sampling every 128 bytes, counting objects freed by major GCs): with it off, the worst frame is 14–25 ms on this machine, median 0.2–0.3 ms. `shoot perf` now times every level first and samples allocations in a second round (every 512 bytes).

**Dec 22, pass 10**
- Settings: the browser's own sliders were 3 px lines, hard to hit on a phone → candy sliders, a 0.5 em pink track and a 1.35 em cream knob.
- Closet: since the blob is drawn 1.3× bigger, its tile ran into the name and colour buttons → camera 3.4 → 3.9 away and aimed lower; at 1100×720 the name now sits just under the tile (at 640×360 it still touches its lower edge).
- Home: the locked endless button was a grey lock with no sign of what opens it → a ring round it fills as World 1's 8 levels are cleared (3 of 8 in the test save).

**Dec 22, pass 9**
- Duck gate up close was a flat brown box on purple sticks, and its "duck" chevrons sat on the side faces nobody sees (the shader picked faces by world normal; the gate's local x runs along the tunnel) → rounded chocolate bar (new `softBox` mesh, 0.11 edge radius) with moulded squares, cream chevrons on the faces you run at, candy-stick legs.
- Endless results: the run ends in a fall, so the card sat over tile undersides in the void → the camera looks down the middle of the tunnel behind the card.
- Music loudness measured over 70 s: tracks ran from −29.4 to −24.0 dBFS (house and synthwave quietest) → per-track volumes set so the six world and menu tracks sit at −26.3 to −26.7; the hype track stays ~2 dB louder on purpose. Highest peak −8.8 dBFS. The sound check now also reports the part after 25 s.

**Dec 22, pass 8**
- Floating islands read as near-black shapes in Worlds 2, 3 and 5 → wrapped light, blue-violet shadow tint, sky colour round the edges, soft layers in the rock. Darkest 40% of an island's pixels: World 3 RGB 16/27/59 → 24/35/77, World 5 45/26/54 → 55/32/69.
- Finish: the blob jogged through the portal as if nothing happened → both arms thrown up and waving for 2.2 s (raised sideways so the chase camera sees them). New `shoot finish` scenario: three shots on the way in, three of the burst.
- Results: the star conditions under each star were ~14 px at 1100×720 and ~9 px at 640×360 → 31% bigger. Times over a minute now read 1:05.3, not 65.3.
- Map: the world tabs looked like a fifth row of levels → set in a tray and made 12% smaller.
- `shoot pieces` had been falling 43 times on its old autopilot (it predates the hole rule) → follows a bot-solved path for dev/pieces now, 0 falls; that path also joined the replay tests (159).

**Dec 22, pass 7**
- Drops and rings were flat blue with one highlight → the blob's candy-jelly material (wrapped light, blue-violet shadow, light through the edge, wet highlight and a second glint, milky pass, candy rim).
- Touch and pieces shots refreshed (they still showed the round blob).

**Dec 22, pass 6**
- Loading screen still showed the old round Goob (a CSS ball) → an SVG goo body: head, body, legs and arms melted together with a goo filter, fists and feet in the accent colour, arms swinging.
- Close-ups: Penguin's flippers read as dark holes in its sides → flat paddles tipped out from the shoulders. Puffer's spikes were dots once the body shrank → 70% longer. Snail's eyes and stalks were tiny → 50% bigger. Fox's two cream cheeks looked like cotton balls → a pointed cream muzzle with a dark nose, eyes moved down to the front of the face.
- Tutorial arrows were thin outlines, hard to see on World 1's cream tiles → bolder strokes and a wider glow; the upright cards are 17% bigger.

**Dec 22, pass 5 (owner: "keep improving everything")**
- Page replays of all 40 levels: 0 falls, 3/3 golds, console clean at both sizes (Worlds 2–5 had only been replayed in Node since the overhaul).
- Drops: a drop-hungry bot collects 87–96% of each level's drops (w1/5 53/61, w2/3 54/56, w4/3 42/49), so the new jump didn't strand them; the low counts on the review paths are just the shortest route.
- Crumble read darker than the tiles round it in Aurora Night (glassy ice tiles outshone it) → a little inner light on its uncracked parts; now paler in every world.
- From the chase camera the slimmer goo body was about half the width of the old ball → drawn 1.3×.
- World 2's ringed planet sat half off the top of the bridge view → lowered (elevation 0.16 → 0.07).
- Endless generated stretches still used breaks of 2–3 rows (the old jump) → 2–5 rows by tier, with sideways steps from tier 2; two 1500-row runs re-proven.
- Difficulty score (open % + narrow % + jumps/min ÷ 2): World 2 averaged 45.4, under World 1's 47.8 → World 2's worn run-ups now break (gaps 0.15, up to 3 rows) and lose more side tiles; w1/7's generated stretches and w4/3's eased. All 14 changed levels re-proven with 3/3 golds and their side routes.
- Gel-style life: arms on a spring; eyes squint after a bump and at the finish.

**Dec 21, pass 4 (goo bodies)**
- Closet shots of all 8 at 1100×720 (front and three-quarter), screens at both sizes, side and chase shots of a jump.
- First try had no neck: the chest and head overlapped too much → chest lowered, head blend k 0.16 → 0.1. Snail shell was hidden inside the foot → body frame enlarged. In the air the long arms spread into a T → arms reach forward, legs tuck. At 640×360 the slimmer body was hard to see → drawn 1.15× bigger (visual only).
- Cost: about 4k more triangles; JS frame time unchanged (median 0.1 ms).

**Dec 21, pass 3 (owner's overhaul list, PLAN §11.5)**
- Jump 1.35 u / 0.6 s with short hop → 2.3 u / 1.01 s, fixed. Windows (10.5 u/s): 3 rows 0.66 s, 4 rows 0.51, 5 rows 0.36, 6 rows 0.21. Breaks widened (+1 or +2 rows, max 5) and given sideways steps; autoprove found 39/40 levels fine at once; w4/4's beat lane could not be timed → crumble lane beside it.
- Square tunnels → hexagons (strict validator error); square↔hex morphs → hex↔round12. Movers crossed faces in hex → rule relaxed to shapes under 6 faces.
- Side shots of a jump (`shoot flip`): the roll turns once and lands upright, no stretch.
- Sky shots: W1 planet drew black (lit from behind by the sun direction) → lit from the upper side facing the viewer, colours made warmer; both planets sat at the top edge of the bridge view → lowered from 0.24–0.26 to 0.15–0.16 elevation. W2 planet blended into the teal sky → coral and cream.
- Screens: pause and settings fit their icons at both sizes; locked level buttons were coloured (inline colour overrode the grey) → colour only when unlocked; screens were caught mid-fade → shot harness waits for animations.
- Tile texture didn't show on plain tiles (the shader checked type 0, plain is type 1); the same mistake had kept the edge glow off → both fixed.
- Section tint looked muddy grey-mauve, then tan → luminance-matched accent shift at 22%.
- Full proof after the jump change: all 40 finished, but Goob reached all 7 ability spots. Traces showed why: steering through open walls re-framed the blob onto each empty face in turn, so with 1 s in the air it could ride round the tunnel to any face. Rule changed (PLAN §2.1): you only change onto a face with a tile where you touch it; through a hole you fall. Test added. Bot reach then measured: Goob 6 rows, Frog 7–8, Octopus 7, Bat 9+, Puffer 10–11. Spots rebuilt to those numbers (PLAN §4.1); all 7: owner all drops, Goob 0. w3/4's ice stones stepped onto a wall through a hole → kept on the floor face, gaps 3–5 rows. Golds search widened to 1024 when 256 finds fewer than 3 (w2/5, w5/4 needed it).
- Music levels (RMS): bounce −27.0, pop −27.5, lofi −25.0, dream −24.9, house −29.5, synthwave −28.7, hype −23.6 dBFS; the hype drop lands at ~15 s.

**Dec 21, pass 2 (after the generator rework)**
- Maps (`shots/maps/`): the hand-made parts still had long flat blocks; World 2 level 3 had 154 of 395 rows fully plain. Added `wear` (PLAN §6.1): a noise pattern of straight-jump holes in plain run-ups, never next to a set piece. 0–6.5% of a level's tiles worn (most in levels whose run-ups the generator rework had not already replaced: World 4 levels 2 and 6, World 5 levels 2, 6 and 8).
- Difficulty (`tools/difficulty.mjs`, score = open % + narrow % + jumps/min ÷ 2): World 2 scored 47 against World 1's 44 and World 5 64 against World 4's 66. Wore later worlds harder (fill 0.9 → 0.56, 3-row holes from mid World 3) and thinned World 2 and 5 generated stretches by 0.06. Now World 1 level 1 scores 30 (easiest), World 5 level 8 72 (hardest); world means 44 / 48 / 55 / 66 / 64, so World 5 still averages a little under World 4 (its hazards are beat tiles and pads the score doesn't count).
- Drops: 14 levels had 31–53 drops against World 1's 62–93; denser drops on their generated routes (layout unchanged, checked tile by tile): now 51–91.
- Shots: Lagoon floor read grey (mint under the violet fill) → pool-aqua tiles; Citrus lime tiles hid the green blob → lemon tiles with orange edges; in an outer lane the near wall filled about 45% of the screen → the camera's eye moves 35% of the way to the face's middle (still looks at the blob).
- Checked and left: crumble stays biscuit-brown in every world (it is a warning colour players learn); UI already shows icons and numbers only (the remaining words are the game's name and blob names).
- Endless: generated stretches now appear after 30% of chunks, harder with the tier, often in a hexagon or round tunnel.

**Dec 20, pass 1 (generator)**
- Built `!gen`, reworked all 40 levels (PLAN §6.1), bent world (PLAN §7.6), menu showcase level; removed hover tooltips.

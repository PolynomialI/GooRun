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

**Dec 21, pass 2 (after the generator rework)**
- Maps (`shots/maps/`): the hand-made parts still had long flat blocks; World 2 level 3 had 154 of 395 rows fully plain. Added `wear` (PLAN §6.1): a noise pattern of straight-jump holes in plain run-ups, never next to a set piece. 0–6.5% of a level's tiles worn (most in levels whose run-ups the generator rework had not already replaced: World 4 levels 2 and 6, World 5 levels 2, 6 and 8).
- Difficulty (`tools/difficulty.mjs`, score = open % + narrow % + jumps/min ÷ 2): World 2 scored 47 against World 1's 44 and World 5 64 against World 4's 66. Wore later worlds harder (fill 0.9 → 0.56, 3-row holes from mid World 3) and thinned World 2 and 5 generated stretches by 0.06. Now World 1 level 1 scores 30 (easiest), World 5 level 8 72 (hardest); world means 44 / 48 / 55 / 66 / 64, so World 5 still averages a little under World 4 (its hazards are beat tiles and pads the score doesn't count).
- Drops: 14 levels had 31–53 drops against World 1's 62–93; denser drops on their generated routes (layout unchanged, checked tile by tile): now 51–91.
- Shots: Lagoon floor read grey (mint under the violet fill) → pool-aqua tiles; Citrus lime tiles hid the green blob → lemon tiles with orange edges; in an outer lane the near wall filled about 45% of the screen → the camera's eye moves 35% of the way to the face's middle (still looks at the blob).
- Checked and left: crumble stays biscuit-brown in every world (it is a warning colour players learn); UI already shows icons and numbers only (the remaining words are the game's name and blob names).
- Endless: generated stretches now appear after 30% of chunks, harder with the tier, often in a hexagon or round tunnel.

**Dec 20, pass 1 (generator)**
- Built `!gen`, reworked all 40 levels (PLAN §6.1), bent world (PLAN §7.6), menu showcase level; removed hover tooltips.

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

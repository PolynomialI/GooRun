# Goo Run — STATUS

_Last updated: 2026-12-20, end of milestone 3._

## Done
- **PLAN.md** with assumptions, 16 flagged brief issues (§0), physics model, tuning table and log, characters, pieces, level format, art brief, screens, milestone checklists.
- **Milestone 1 — feel prototype** (checklist ticked in PLAN.md §10 with evidence):
  - Simulation (`src/sim/`): tunnel shapes as polygons of tile columns, level text format, fixed 120 Hz player physics (auto-run, steering, variable jump, coyote, buffer, contact-rule wall changes, edge save, falls and checkpoint respawn), hooks for all 8 blob abilities.
  - Renderer (`src/render/`): raw WebGL2; instanced pillow tiles fitted to 4 corners (so shape morphs work), streamed 16-row chunks, 2 tile LODs; vertex-shader blob deformation (squash, volume-kept stretch, lean, jiggle, splat); camera with eased roll and speed FOV; droplet/puff particles; placeholder gradient sky (proper sky is milestone 2).
  - Tools: `node tools/test.mjs` (18 checks), `node tools/feel.mjs` (tuning metrics), `node tools/bot.mjs <level>` (completion bot), `node tools/shoot.mjs <scenario>` (headless screenshots), `node tools/build.mjs` (single-file build), `python3 tools/sheet.py` (contact sheets).
  - Dev tuning panel: open `index.html?tune` (served over http) for live sliders and a Copy button.

- **Milestone 2 — art system (World 1)** (checklist ticked in PLAN.md §10; review log PLAN §7.1):
  - Layered sky shader (gradient, sun disc + glow, moving cloud banks, high clouds, cloud sea with sun glitter, far spires, faint stars), soft tone-map shoulder, fog = sky colour in the view direction.
  - Fogged 3D floating islands (frosted tops, drip edges, satellites) for parallax depth.
  - Gummy tile material (cream tops, strawberry rims/sides, alternate face tint), gummy jelly blob with inner glow, eyes, goo sprout.
  - Effects: contact shadow, goo trail, landing droplets + puff, checkpoint goo membrane that splats into gold sparkles, wind streaks at speed, glitter motes.

- **Milestone 3 — levels (World 1)** (checklist ticked in PLAN.md §10; logs PLAN §3.2, §7.2, §7.3):
  - Every level piece in the sim with tests: pads (floaty arc), speed strips, slow goo, ice, conveyors, crumble patches (collapse wave), beat tiles, moving tiles, low bars, low gates, drops, golden drops, rings, bends, shape changes, drums.
  - Every piece drawn with its own shape (tile shader per type, animated crumble/beat/pad states, moving tiles, instanced items), finish portal with confetti, ghost-arrow hints (one at a time, no text).
  - Level validator, live-reload dev server (`node tools/serve.mjs`, open `/?live&level=w1/1`), `node tools/levels.mjs` to prove levels.
  - World 1's 8 levels (`levels/w1/1..8.txt`), each finished by the bot with all 3 golden drops; 344 drops in the world.
  - Bot: look-ahead scoring, beam grouped by lane and grounded state, human-looking paths (few steering changes, prefers the floor).

## What was checked and how
| Check | How | Result |
| --- | --- | --- |
| Sim, pieces, validator, determinism, level paths | `node tools/test.mjs` | 54 passed, 0 failed |
| World 1 levels finishable, all golds reachable | `node tools/levels.mjs` + replay tests | 8/8 finished (48.9–75.6 s), 3/3 golds each, beam 64 (level 3: 256) |
| Same paths in the real page | `node tools/shoot.mjs w1all` | 8/8 finish, 0 falls, 3 golds each (`shots/w1all/log.txt`) |
| Feel playground finishable | replay test | finished in 83.1 s, no falls |
| Console errors | `node tools/shoot.mjs m1` at 1100×720 and 640×360 | none |
| Load to first frame (dev build, local) | harness timer | 99–271 ms |
| Draw cost (square tunnel, 100 rows ahead) | renderer stats | 11–20 draw calls with items, 680–940 instances, 144k–205k triangles |
| Sim speed | `/tmp`-style bench in Node | 2.6 µs per step (120 steps/s needs 0.3 ms/s) |
| Single-file build | `node tools/build.mjs` | 185.7 kB with the 8 World 1 levels |

## Not verified yet
- Real-device frame rate (my browser renders WebGL on the CPU; see PLAN F5). Needs a check on a real laptop and a Chromebook.
- How it *feels* to a human: tuned against measured targets; the owner's 2-minute playtest is the real gate (PLAN F6). Use `?tune` to adjust live.
- Touch input (milestone 6).

## Not done yet (planned in later milestones, not cut)
- Characters' looks, menus, progression, saves (milestone 4). Abilities are coded in the sim but not yet tested.
- Worlds 2–5, endless, sound, portal adapter, touch (milestones 5–6).

## Known issues
- The bot proves a level can be finished, not that it is fun or fair to a human at first sight; the owner's playtest of World 1 is still the real check.
- Validator warns about open stretches by a plain-jump estimate only; pads, strips and walls are checked by the bot.
- From the chase camera the eyes show only as small bumps on top (by design they face forward); the face shows in menus and close-ups.
- Frame times on the software renderer are not representative (see "Not verified yet").

## Next steps (exact)
1. Milestone 4: re-read the brief; unit test each blob ability (Frog, Fox, Puffer, Octopus, Penguin, Bat, Snail).
2. Build each blob's look (mesh features + palette) and close-up screenshots.
3. Give each ability a level spot where it shines; bot path with that blob.
4. Saves (robust to corruption), unlocks, then screens: home, world map, blob closet, results, settings, pause at both sizes.

## Tooling notes (for whoever continues)
- Headless browser: Playwright's own browser download is blocked here, so the harness uses Chromium from the npm package `@sparticuz/chromium`, unpacked to `/opt/headless/bin` (`cd /opt/headless && npm i @sparticuz/chromium`, then run its `executablePath()` once and copy `/tmp/chromium` and the `.so` files there). Set `CHROME_BIN` and `PW_LIB` to use another browser or Playwright install.
- The harness never draws on `advance()`; it draws only before a screenshot. Queued draws made software-rendered screenshots time out.

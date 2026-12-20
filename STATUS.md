# Goo Run — STATUS

_Last updated: 2026-12-20, end of milestone 2._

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

## What was checked and how
| Check | How | Result |
| --- | --- | --- |
| Sim unit tests | `node tools/test.mjs` | 18 passed, 0 failed |
| Feel playground finishable | `node tools/bot.mjs dev/feel` + replay test | finished in 83.1 s, no falls (needed beam 1024: it has expert bits) |
| Console errors | `node tools/shoot.mjs m1` at 1100×720 and 640×360 | none |
| Load to first frame (dev build, local) | harness timer | 99–271 ms |
| Draw cost (square tunnel, 100 rows ahead) | renderer stats | 6–9 draw calls, 675–1133 tile instances, 126k–181k triangles |
| Sim speed | `/tmp`-style bench in Node | 2.6 µs per step (120 steps/s needs 0.3 ms/s) |
| Single-file build | `node tools/build.mjs --dev-levels` | ~100 kB |

## Not verified yet
- Real-device frame rate (my browser renders WebGL on the CPU; see PLAN F5). Needs a check on a real laptop and a Chromebook.
- How it *feels* to a human: tuned against measured targets; the owner's 2-minute playtest is the real gate (PLAN F6). Use `?tune` to adjust live.
- Touch input (milestone 6).

## Not done yet (planned in later milestones, not cut)
- All level pieces beyond plain tiles/gaps, World 1 levels, live reload (milestone 3).
- Characters' looks, menus, progression, saves (milestone 4). Abilities are coded in the sim but not yet tested.
- Worlds 2–5, endless, sound, portal adapter, touch (milestones 5–6).

## Known issues
- Bot needs a wide beam (1024) for frame-precise moves; fine levels should solve at 64–256. The width needed is reported as a rough difficulty number.
- From the chase camera the eyes show only as small bumps on top (by design they face forward); the face shows in menus and close-ups.
- Frame times on the software renderer are not representative (see "Not verified yet").

## Next steps (exact)
1. Milestone 3: re-read the brief; list acceptance checks for levels.
2. Implement every level piece in the sim (pads, speed, slow, ice, conveyors, crumble, beat, movers, bars/gates, drops, golds, rings, drums, morphs) with unit tests, and their shape-language visuals.
3. Finish portal; ghost-arrow hints; live reload server for levels.
4. Write World 1's 8 levels; bot-prove each; measure each length (45–120 s).

## Tooling notes (for whoever continues)
- Headless browser: Playwright's own browser download is blocked here, so the harness uses Chromium from the npm package `@sparticuz/chromium`, unpacked to `/opt/headless/bin` (`cd /opt/headless && npm i @sparticuz/chromium`, then run its `executablePath()` once and copy `/tmp/chromium` and the `.so` files there). Set `CHROME_BIN` and `PW_LIB` to use another browser or Playwright install.
- The harness never draws on `advance()`; it draws only before a screenshot. Queued draws made software-rendered screenshots time out.

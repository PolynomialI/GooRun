# Goo Run — STATUS

_Last updated: 2026-12-20, end of milestone 1._

## Done
- **PLAN.md** with assumptions, 16 flagged brief issues (§0), physics model, tuning table and log, characters, pieces, level format, art brief, screens, milestone checklists.
- **Milestone 1 — feel prototype** (checklist ticked in PLAN.md §10 with evidence):
  - Simulation (`src/sim/`): tunnel shapes as polygons of tile columns, level text format, fixed 120 Hz player physics (auto-run, steering, variable jump, coyote, buffer, contact-rule wall changes, edge save, falls and checkpoint respawn), hooks for all 8 blob abilities.
  - Renderer (`src/render/`): raw WebGL2; instanced pillow tiles fitted to 4 corners (so shape morphs work), streamed 16-row chunks, 2 tile LODs; vertex-shader blob deformation (squash, volume-kept stretch, lean, jiggle, splat); camera with eased roll and speed FOV; droplet/puff particles; placeholder gradient sky (proper sky is milestone 2).
  - Tools: `node tools/test.mjs` (18 checks), `node tools/feel.mjs` (tuning metrics), `node tools/bot.mjs <level>` (completion bot), `node tools/shoot.mjs <scenario>` (headless screenshots), `node tools/build.mjs` (single-file build), `python3 tools/sheet.py` (contact sheets).
  - Dev tuning panel: open `index.html?tune` (served over http) for live sliders and a Copy button.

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
- Sky shader, gummy materials, effects polish, eyes visible from behind, goo trail (milestone 2).
- All level pieces beyond plain tiles/gaps, World 1 levels, live reload (milestone 3).
- Characters' looks, menus, progression, saves (milestone 4). Abilities are coded in the sim but not yet tested.
- Worlds 2–5, endless, sound, portal adapter, touch (milestones 5–6).

## Known issues
- Bot needs a wide beam (1024) for frame-precise moves; fine levels should solve at 64–256. The width needed is reported as a rough difficulty number.
- Eyes sit on the top-front of the blob and barely show from the camera behind (milestone 2 item).

## Next steps (exact)
1. Milestone 2: re-read the brief; write the M2 acceptance checks.
2. Sky shader for World 1 (gradient, sun + glow, cloud banks, cloud sea, distant floating islands as fogged 3D meshes, sparkles), then tile materials (strawberry accents, special-tile inner glow), blob material and eyes, goo trail, landing puff, checkpoint sparkles, speed trail.
3. Shoot 6 frames at 1100×720 and 3 at 640×360, judge against PLAN §7, fix 3+ weak points per pass, 2+ passes.

## Tooling notes (for whoever continues)
- Headless browser: Playwright's own browser download is blocked here, so the harness uses Chromium from the npm package `@sparticuz/chromium`, unpacked to `/opt/headless/bin` (`cd /opt/headless && npm i @sparticuz/chromium`, then run its `executablePath()` once and copy `/tmp/chromium` and the `.so` files there). Set `CHROME_BIN` and `PW_LIB` to use another browser or Playwright install.
- The harness never draws on `advance()`; it draws only before a screenshot. Queued draws made software-rendered screenshots time out.

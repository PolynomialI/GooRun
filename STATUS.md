# Goo Run — STATUS

_Last updated: 2026-12-22, polish pass 21 (see the REVIEW.md log for passes 5–21)._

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

- **Milestone 4 — characters and progression** (checklist ticked in PLAN.md §10; PLAN §4, §4.1, §8, §8.1):
  - All 8 blobs with their own meshes, colours and animated features (frog eye bumps and mouth, fox ears and cheeks, puffer spikes that swell, octopus arms, penguin beak and flippers, bat wings that flap, snail shell with a spiral); 3 extra colours each.
  - Each ability tested on its own, and given a side route in a World 1 level that only that blob can reach (proven both ways by the bot).
  - Progress and saves (`src/game/progress.js`): drops (best per level, no farming), 3 stars per level (finish, all golds, no falls), unlocks by drops or world finish, colour unlocks, level order, skip after 10 falls (no stars), two save copies with corruption recovery and an in-memory fallback.
  - Screens (`src/game/ui.js`): home with a self-running menu level behind it, world map, blob closet, HUD, pause, results, settings overlay. Icons and numbers only; mouse, touch and keyboard (arrows, Enter, Esc). Pauses when the tab loses focus.

- **After milestone 4, the owner asked to fix the weak points:** the blob closet has its own stage (one tile over the cloud sea); gates and bars turn smoothly see-through instead of a dot pattern; "auto" quality lowers the render scale when frames run slow and raises it again (PLAN §9).
- **Milestone 5 — worlds 2–5 and endless** (checklist ticked in PLAN.md §10; PLAN §7.4, §7.5):
  - Skies for Lagoon Dusk, Aurora Night, Citrus Noon and Neon Storm: moon (full or crescent), rising specks, aurora ribbons, neon bands, far lightning, glass tiles with glowing edges, per-world island shapes. Each level's sky time and cloud cover now change its look.
  - 32 more levels (40 in all), every one bot-proven with all 3 golden drops.
  - Endless mode: a new tunnel each run from 24 tested chunks, faster as you go (10 → 13.5 u/s), the sky moving through the worlds; best distance saved; opens after World 1.

- **Milestone 6 — finish** (checklist ticked in PLAN.md §10; notes PLAN §11):
  - Sound and music made in code (no files): effects for landing, pads, checkpoints, golden drops, falls, the finish and menu taps; a tune per world; starts after the first input, silent during ads and in a hidden tab.
  - Portal adapter (`src/game/portal.js`) for no portal, Poki and CrazyGames; ad break when going on from a results screen; rewarded "drops ×2" and rewarded skip, both picked by the player; three builds (`dist/index.html`, `dist/poki/`, `dist/crazygames/`).
  - Touch controls (`src/game/touch.js`), turn-sideways screen, loading screen.
  - Performance numbers, a 2000-case save fuzz test, in-page save checks, and the portal listing note (`LISTING.md`, `shots/listing/`).

- **Polish pass (Dec 20–21), at the owner's request** (PLAN §6.1, §7.6; review workflow and log in REVIEW.md):
  - Level generator (`!gen`): winding routes over noise-patterned tiles, with jumpable breaks; all 40 levels reworked with it, in hexagon, round, octagon and pentagon stretches as well as square; each level ends on a signature stretch in its world's shape.
  - `wear`: a noise pattern of straight-jump holes worn into the flat run-ups between set pieces.
  - The world bends gently in every level (visual only), more in later worlds.
  - Endless mode mixes in generated stretches, from tier 2 often in a hexagon or round tunnel.
  - Difficulty numbers per level (`tools/difficulty.mjs`): World 1 level 1 easiest (score 30), World 5 level 8 hardest (72).
  - Lagoon tiles now pool-aqua (were grey), Citrus tiles lemon with orange edges (the green blob vanished on lime), camera eases off the near wall in outer lanes, denser drops in the 14 thinnest levels, hover tooltips removed, effects garbage halved.

- **Overhaul (Dec 21), from the owner's list** (PLAN §11.5):
  - Jump is the same every time and much higher: 2.3 u, 1.01 s in the air (was 1.35 u, 0.6 s, with a short hop). Every level re-cut for it: wider breaks (up to 5 rows) that often step sideways, longer worn holes; Frog now hangs in the air 30% longer.
  - No square tunnels (the validator refuses them); World 1 level 1 and the menu level are octagons.
  - A hole in a wall is no longer a wall: steering out through it falls (with the 1 s jump the old rule let a blob ride round the tunnel to any face). The 7 blob-only side routes were rebuilt to the new reach numbers.
  - The blob rolls forward once through each jump instead of stretching; checkpoints no longer flash or chime, sections shade into each other by colour instead.
  - Seven music tracks (menu bounce, pop, lo-fi, dream, house, synthwave, and a hype track with a drop on each world's levels 4 and 8 and in endless); fewer and softer achievement sounds.
  - Goo bodies: every blob is a head melted onto a body with legs, arms and round fists, after the owner's gel references, instead of one ball.
  - Jelly blob material, per-world tile textures, a pale cracked crumble tile, sky showpieces per world, a rounder bigger font (Fredoka, OFL), goo-blob level buttons, smaller pause and settings boxes, sparkle quality icons, the erase button removed, fading screens, the closet icon centred, tutorial arrows lifted off the floor.

- Dec 22 polish passes 5–15: blob bodies, jelly drops, loading Goob, islands, finish cheer, map tray, results icons, chocolate duck gate, even music loudness, candy sliders, endless unlock ring, passed gates fade, World 3 ice tiles, respawn pop and sound; from pass 16, with performance put aside by the owner: glow, colour and vignette post effects (`src/render/post.js`, off on low), sun shafts, speed blur, lit cloud sea, round tile domes, opening camera swoop (details in REVIEW.md).

## What was checked and how
| Check | How | Result |
| --- | --- | --- |
| Sim, pieces, validator, determinism, abilities, saves (incl. 2000 random corruptions), stars, endless, portal adapter (fake SDKs), level and spot paths | `node tools/test.mjs` | Dec 21: 158 passed, 0 failed (fixed-height jump, abilities re-measured, the hole-in-the-wall rule) |
| Portal builds in the page | `PORTAL=stub|poki|crazygames node tools/shoot.mjs portal --dist` | plain build 0 outside requests; Poki and CrazyGames: loading done once, start/stop alternate, 3 ads each muted with input blocked, rewarded double drops and skip work |
| Touch | `node tools/shoot.mjs touch` | multi-touch at 640×360 and 1100×720 moves and lifts the blob; Penguin duck; upright phone shows the turn screen and pauses |
| Saves in the page | `node tools/shoot.mjs saves` | garbage saves → fresh save; bad values clamped; refused writes still play |
| JS time per frame | `node tools/shoot.mjs perf` | Dec 21 after the overhaul: median 0.1 ms, worst 3.7–12.5 ms, 14–18 draw calls, 1258–1367 instances (PLAN §11.4). One endless run showed a 34 s frame while the level proofs loaded all 4 cores; it did not repeat on a free machine |
| Sound levels | `node tools/shoot.mjs sound` | Dec 21: 7 tracks, RMS −23.6 (hype) to −29.5 dBFS (house); nothing before input; silent during ads |
| All 40 levels finishable, all golds reachable (after the Dec 21 rework) | `node tools/autoprove.mjs`, then `node tools/levels.mjs --force` + replay tests | Dec 21 (1 s jump, hole rule): 40/40 finished (56.5–94.6 s), 3/3 golds each, beam 64 or 256 |
| Same paths in the real page | `WORLD=n node tools/shoot.mjs w1all` (n = 1…5) | Dec 21 after the overhaul: World 1 8/8 finish with 0 falls and 3 golds at both sizes (Worlds 2–5 checked by the Node replays) |
| Endless | tests + `node tools/levels.mjs endless` + `node tools/shoot.mjs endless` (also `--dist`) | every chunk cleared alone at 10 and 13.5 u/s; two 1500-row runs proven; page run through 3 worlds, fall ends it, best saved |
| Ability spots: owner reaches, Goob can't | `node tools/levels.mjs` | Dec 21, rebuilt: 7/7, owner 100%, Goob 0 (also 0 with a 4× wider search on the two closest, Frog and Octopus) (PLAN §4.1) |
| Spot paths in the real page | `node tools/shoot.mjs spots` | Dec 21: 7/7 match the Node bot, 0 falls |
| Menus played like a player, save survives reload | `node tools/shoot.mjs flow` (also on the built file with `--dist`) | passes at 1100×720 and 640×360 |
| Screens at both sizes | `node tools/shoot.mjs screens`, 2 review passes | `shots/screens/`, PLAN §8.1 |
| Feel playground finishable | replay test | finished in 83.1 s, no falls |
| Console errors | `node tools/shoot.mjs m1` at 1100×720 and 640×360 | none |
| Load to first frame (dev build, local) | harness timer | 99–271 ms |
| Draw cost (square tunnel, 100 rows ahead) | renderer stats | 11–20 draw calls with items, 680–940 instances, 144k–205k triangles |
| Sim speed | `/tmp`-style bench in Node | 2.6 µs per step (120 steps/s needs 0.3 ms/s) |
| Auto quality reacts to slow frames | `node tools/shoot.mjs autoscale` (whole frames on a made-up clock) + Node test | 25 fps steps the render scale 1 → 0.85 → 0.72 → 0.6 → 0.5 (2 s per step); 125 fps brings it back to 1 (6 s per step); "high" stays fixed |
| Single-file build | `node tools/build.mjs` | Dec 21: 485 kB (font included), same + one SDK tag for Poki and CrazyGames |

## Not verified yet
- Real-device frame rate (my browser renders WebGL on the CPU; see PLAN F5). Needs a check on a real laptop and a Chromebook. JS time per frame is measured (PLAN §11.4); GPU time is not.
- How it *feels* to a human: tuned against measured targets; the owner's playtest is the real gate (PLAN F6). Use `?tune` to adjust live.
- How the sound *sounds*: I can only measure it. `sound-preview.wav` (60 s, in the project files) is a listening sample.
- The real Poki and CrazyGames SDKs: the adapter follows their docs and is tested with fakes; the owner should run each portal build in that portal's own test tool before submitting.
- Touch on a real phone (tested with real touch events in the test browser only).

## Not done yet
- Ability side routes exist in World 1 only (7, one per blob); later worlds have none.
- Worlds 2–5 were not replayed in the page after the overhaul (their Node replays pass, and World 1's page replays match Node).

## Known issues
- 16–21 kB of short-lived garbage per frame remains (V8 number boxing in float-heavy functions; no objects or arrays). Worst measured JS frame 7.6 ms, so collections fit in the frame, but it is not zero (PLAN §11.4).
- World 5 averages slightly under World 4 on the difficulty score (64 against 66), though its last level is the hardest in the game; its beat tiles and pads aren't counted by the score.
- The bot proves a level can be finished, not that it is fun or fair to a human at first sight.
- Validator warns about open stretches by a plain-jump estimate only; pads, strips and walls are checked by the bot.
- From the chase camera the eyes show only as small bumps on top (by design they face forward); the face shows in menus and close-ups.

## Next steps (exact)
1. Owner: play each world on a real laptop, a Chromebook and a phone held sideways; note any frame drops, unfair spots or sounds that grate.
2. Owner: open `dist/poki/index.html` and `dist/crazygames/index.html` in each portal's own test tool; upload and publishing are the owner's (this repo never does it).
3. If wanted next: ability routes in Worlds 2–5, and cutting the remaining per-frame number boxing (split `simStep` so it optimises).

## Tooling notes (for whoever continues)
- Headless browser: Playwright's own browser download is blocked here, so the harness uses Chromium from the npm package `@sparticuz/chromium`, unpacked to `/opt/headless/bin` (`cd /opt/headless && npm i @sparticuz/chromium`, then run its `executablePath()` once and copy `/tmp/chromium` and the `.so` files there). Set `CHROME_BIN` and `PW_LIB` to use another browser or Playwright install.
- The harness never draws on `advance()`; it draws only before a screenshot. Queued draws made software-rendered screenshots time out.

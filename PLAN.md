# Goo Run — PLAN

Goo Run is a 3D tunnel runner in the Blob Anthology. A living goo blob races through floating tunnels in a candy-coloured sky; every wall is a floor, and the world turns with you.

This plan is the contract for the build. Every milestone at the end has a "done" checklist; an item is only ticked when it has evidence next to it (a screenshot file, a test output or a measured number).

---

## 0. Flags: weak, unclear or conflicting points in the brief, and what I'm doing instead

Each point says what the brief says, the problem, and the option I took. Nothing here blocks milestone 1, so I'm going ahead with these options; the owner can overrule any of them.

| # | Brief says | Problem | What I'm doing |
| --- | --- | --- | --- |
| F1 | "Set your effort to the highest level." | The model cannot change its own effort setting. | Met through process instead: every rigor rule in the brief (re-read per milestone, screenshots at both sizes, 3+ tuning tries, 2+ polish passes, evidence per checklist item). |
| F2 | Snail: "can cling to a ceiling or wall for a moment without the world turning." | In this game walls are already floors: steering onto a wall turns the world and you run on it. Clinging to a wall gives nothing a normal blob doesn't already have. | **Snail clings to the ceiling.** In the air, press jump again: a goo string zips it straight up to the opposite face, it hangs upside down and keeps running along the ceiling tiles for up to 1.3 s **without the world turning**, then drops back to the floor (release jump to drop early). This crosses long floor gaps under a tiled ceiling, which nobody else can do. Needs an opposite face, so it works in 4, 6 and 8-sided tunnels and round tubes, not pentagons. |
| F3 | "Low bars" is listed under pickups and goals; "Penguin ducks under low bars by holding down." | It doesn't say what a bar does to other blobs. | A low bar is an obstacle: a rounded bar across one face at hip height. Others jump over it. Hitting it bumps you back (small knock-back and 0.35 s stun), it never kills. A **low gate** (bar with a solid panel above it) can only be passed by a ducking Penguin, which makes Penguin side routes. |
| F4 | "Poki and CrazyGames" + "No downloads from outside servers when the game runs (no CDNs)." | Both portals deliver their SDK as a script from their own CDN. | The game's own code makes zero outside requests. The portal adapter detects a portal SDK only if the page provides it. The build makes a plain build (stub adapter) plus Poki and CrazyGames variants whose only difference is one `<script>` tag for that portal's SDK, which those portals require. |
| F5 | "Hold 60 fps on a modest laptop" / "starts in a few seconds on a school Chromebook." | My test browser renders WebGL on the CPU (SwiftShader); it has no GPU. Its frame times are far slower than real hardware and say little about a Chromebook GPU. | I measure what I can honestly: JS time per frame (sim + draw-call building), draw calls, instance counts, triangles, build size, load-to-first-frame time, and SwiftShader frame time as an upper bound. Real-device fps is listed under "not verified" until the owner checks it. A dynamic-resolution scaler protects slow GPUs. |
| F6 | "Gate: it feels great to play for 2 minutes." | Feel can't be measured directly by me. | I tune against measurable targets (jump air time vs gap sizes, squash visible for ≥ 6 frames at 60 Hz, camera roll settling in 0.25 s with no overshoot > 3°, etc.), record 3+ tries per value with reasons, and ship a dev-only tuning panel so the owner can judge and adjust live. The owner's 2-minute playtest is the real gate. |
| F7 | Jumps and bounce pads near the ceiling. | If the blob rises past the tunnel's centre line, "which face is the floor" becomes ambiguous (it would flip gravity onto the ceiling and roll the camera 180°, which is sickening and confusing). | Every upward launch is capped so its peak stays below the centre (cap = apothem − 0.35). No invisible ceiling: launches simply never go higher. Tunnels are sized so the cap leaves room (smallest apothem 2.4). The only thing that crosses the centre is the Snail's ceiling cling (F2), which is a scripted move with the camera held. |
| F8 | "Tunnels that change shape partway through." | Faces of a square and a hexagon don't line up, and you can't map a blob running on a corner face from one shape to the other without it jumping. | Shapes are built from tile columns. A smooth morph (over 4–8 rows) is allowed between shapes with the same column count: square (4 faces × 3) ↔ hexagon (6 × 2) ↔ 12-round, and octagon (8 × 2) ↔ 16-round. Changes between other shapes happen across a gap row the player jumps over (a "goo ring" frames the seam). The level validator enforces this. |
| F9 | "Sections that rotate on their own." | A section that spins continuously while you stand on it rolls the camera non-stop (sickening), and a turned section doesn't line up with the static tunnel at its ends. | Rotating sections are **drums**: free-floating tunnel pieces that turn one face at a time (eased 0.5 s turn, then a pause), with a jump gap at both ends. You time your jump in; once inside you ride with it. The camera turns with the drum like a normal wall change. |
| F10 | "Forks where the route splits and joins again." | One tunnel can't branch into two tubes without a lot of extra geometry and camera rules. | Forks are built inside the tunnel: a long hole splits the tiles into two routes (e.g., floor-left via a wall vs. ceiling route), which join again. Character side routes use the same idea. |
| F11 | 8 levels × 5 worlds, each 45–120 s, all handmade. | That's ~40 × 400–700 tile rows. Writing every row by hand risks copy-paste levels; generating them breaks "handmade". | A compact text format with named, hand-written patterns and repeats (§6). Each level is composed by hand from its own patterns. A bot proves every level can be finished. World 1 is built and polished first; the remaining worlds follow the same process. |
| F12 | "Fog fades the tunnel into the horizon colour." | With a camera that rolls 180°, a single "horizon colour" is wrong when you look up/down. | Fog colour is the sky colour **in the view direction** (the same sky function is evaluated in the tile shader), so tiles always melt into whatever sky is behind them. |
| F13 | "Rewarded ad, e.g. 'skip this level' after several fails." | Skipping levels conflicts with "next world opens on finishing the last one". | A skipped level counts as passed for unlocking the next level/world, but gives no stars and no golden drops, and is shown as skipped on the map. |
| F14 | Touch: "duck appears only for Penguin." Keyboard: "Hold S or down arrow to duck (Penguin)." | Down does nothing for other blobs. | Down/duck is Penguin-only, as written. For other blobs the key does nothing (no fast-fall), to keep controls the same for everyone. |
| F15 | "A single HTML file, or a small folder." | — | A single `dist/index.html` (all JS, GLSL, CSS and the synthesized audio inside it). No image or audio files at all: sky, tiles, blobs, UI and sound are all procedural. |
| F16 | Fixed physics timestep. | 60 Hz steps cause visible stutter on 144/165 Hz screens unless rendering interpolates. | Fixed 120 Hz simulation + interpolated rendering. 120 Hz also makes jump timing (0.1 s coyote, 0.12 s buffer) fine-grained. |

---

## 1. Assumptions

- The game is for desktop browsers first (1100×720 checked first), then phones/tablets held sideways (640×360 and up).
- Target devices include school Chromebooks (e.g., Celeron N4500 with UHD graphics): WebGL2 is available; GPU fill-rate is the main limit, so the device pixel ratio is capped (1.5 desktop, 1.0 low-end) and resolution scales down if frames run long.
- No runtime libraries. Raw WebGL2 + Web Audio + DOM/CSS for menus. (Alternative considered: bundling three.js, ~650 kB. Rejected: every material here is a custom shader anyway — the sky, gummy tiles with per-type patterns, the vertex-deformed blob — so three.js would add size and per-frame object churn without saving work.)
- No build dependencies: `tools/build.mjs` (plain Node) concatenates `src/` files listed in order into one HTML file. Dev mode loads the same files as separate `<script>` tags with live reload of levels.
- The simulation (`src/sim/`) has no DOM or GL references, so Node runs it for tests and for the completion bot.
- Units: 1 unit ≈ a little more than one blob width (blob radius 0.42). Tiles are 1.6 × 1.6 units.
- Original work only: names, characters, art, levels, UI and sounds are all designed here. Genre conventions (auto-run, walls-as-floors) are not copied assets.

## 2. Core loop

1. The blob runs forward on its own along a polygon tunnel made of tiles.
2. Steer left/right; jump (variable height). Steering past the edge of a face rolls you onto the next face; that face becomes the floor and the camera eases round (0.25 s).
3. Gaps drop you into the sky → back to the last checkpoint (whoosh, quick re-spawn, < 1 s).
4. Collect goo drops (currency) and 3 golden drops; splat through 2–5 checkpoint flags; dive into the goo portal.
5. Results: up to 3 stars (finished / all 3 golden / no falls), drops banked → unlock blobs and colours → next level.

### 2.1 Physics model (the heart, decided before code)

- **Cross-section:** a convex polygon of `C` column vertices (a square is 4 faces × 3 lanes = 12 columns; corners between lanes on the same face are flat). A tile occupies one column for one row (row length 1.6 along z).
- **Player coordinates:** column `c`, distance `d` along that column from its start vertex, height `h` along that column's inward normal, and `z` along the tunnel. 3D position = vertex(c) + d·edgeDir(c) + h·normal(c).
- **Gravity** always points from the player to its current column's face (−normal).
- **Changing walls (contact rule):** you move onto the next face when you touch it. On the ground that's at the corner; in the air it's when your base reaches the neighbouring face's plane (your height above the old floor becomes your distance up the new floor, and your height above the new floor is 0). Lateral and vertical speeds carry over in the new frame, so steering keeps carrying you round, a falling blob lands on the wall it touches, and a rising one hops off it. Lanes of the same face join flat, so there you just pass the lane edge. **Dec 21:** you only change onto a face that has a tile (or a moving tile) where you touch it; a hole in a wall is not a wall, so you go out through it and fall. Before this, steering through open walls kept carrying a blob round the tunnel in the air, which the 1 s jump turned into a way to reach any face (the bot found it while re-proving the ability spots).
  - *Tried first, rejected:* switching at the corner bisectors (where you're equally far from both faces). Position stays continuous, but a straight-up jump in an edge lane crosses the bisector once you're higher than your distance to the wall, so jumping next to a wall flipped the world. The completion bot found this. Adding hysteresis still flipped when steering was released mid-jump. The contact rule never turns the world unless you touch a face (unit tests "jumping straight up in an edge lane never turns the world" and "steep corner jump ... never flips").
- **Ground:** supported when `h ≤ 0`, falling, and a solid tile is under the centre point (with a 0.08 edge grace). Leaving the tile surface with `h < −0.25` commits to a fall; `−0.25 < h < 0` over a tile pops back up (small edge save).
- **Fall reset** when `h < −3.5`, or 1.2 s after committing to a fall.
- **Upward launches** are capped so the peak stays below the tunnel centre (F7).

## 3. Movement tuning table

Values are the starting point; milestone 1 records every value tried, the result, and why the final one was kept (§3.1). Rates are per second; heights in units.

| Parameter | Start value | Why this start |
| --- | --- | --- |
| Simulation step | 1/120 s | F16 |
| Run speed (World 1) | 10.5 u/s (levels 9.5–11.5) | ~6.5 tiles per second: fast enough to need planning, slow enough to read pieces |
| Gravity rising | 24 u/s² → **15** (Dec 21) | kept after tuning, §3.1; Dec 21: the owner asked for a much higher jump with time to move in the air (§11.5) |
| Gravity falling | 38 u/s² → **22** (Dec 21) | fall faster than rise (1.47×): snappy landings, floaty top |
| Jump height | 1.35 u → **2.3 u** (Dec 21, capped under the tunnel centre) | Dec 21: air time 1.01 s, 10.6 u (6.6 rows) at 10.5 u/s |
| Jump take-off speed | √(2·24·1.35) = 8.05 u/s | derived |
| Jump air time (flat) | 0.600 s | crosses 6.3 u ≈ 3.9 tiles at 10.5 u/s |
| Short hop (release early) | removed Dec 21 | the owner asked for the same jump every time, however long the button is held |
| Coyote time | 0.10 s | brief |
| Jump buffer | 0.12 s | brief |
| Steer max speed | 6.5 u/s | crosses a 4.8 u face in 0.74 s |
| Steer acceleration (ground) | 60 u/s² | full speed in 0.11 s: responsive, not twitchy |
| Steer deceleration (ground) | 75 u/s² | stops in 0.09 s |
| Steer acceleration (air) | 38 u/s² | air steering yes, but committed |
| Steer acceleration on ice | 7 u/s² | slides |
| Speed strip | +45% speed, decays back over 1.2 s | |
| Slow goo | −40% speed while on it, recovers over 0.5 s | |
| Conveyor push | 4.0 u/s sideways while grounded | |
| Bounce pad | launch to 2.0 u (capped by tunnel), gravity ×0.55 until you land | big moment, still under the centre in the smallest tunnel; the floaty arc carries ~5 rows (§3.2) |
| Low-bar bump | back-speed 4 u/s, stun 0.35 s | costs ~1 s, never kills; a bar blocks until you jump or steer round |
| Crumble collapse | touched row holds 0.35 s, then the patch falls as a wave at 1.25× run speed | the patch ahead is gone ~11 rows after the first touch, so long patches must be left (§5) |
| Edge grace (support) | 0.08 u past a tile edge | |
| Edge save | pop up if −0.25 < h < 0 | |
| Camera distance / height | 4.6 behind / 2.0 above floor | §3.1: landing zone stays visible at the jump peak |
| Camera look-ahead | 2.5 u ahead, at floor height | |
| Camera roll | critically damped spring, ω = 19 (95% in 0.25 s) | brief: ~0.25 s, never sickening |
| Camera lateral follow | spring ω = 22 | §3.1 |
| Camera vertical follow | follows 55% of jump height, ω = 9 | less bob |
| FOV | 64° → 72° at +45% speed | |
| Landing squash | amount = clamp(impact/15, 0.12, 0.5) | |
| Squash spring | stiffness 300, damping ratio 0.30, impulse ×1.2 | §3.1 |
| Velocity stretch | removed Dec 21 (was 1 + 0.026 · speed) | the owner disliked the back-and-forth stretch; the blob now rolls forward once through each jump (§11.5) |
| Lean | 0.055 rad per u/s of steer speed, max 0.38 rad | |
| Jiggle springs | stiffness 170, damping ratio 0.22 | |

### 3.1 Tuning log (milestone 1)

Numbers come from `node tools/feel.mjs` (the real simulation in Node) and from frame-by-frame screenshots (`node tools/shoot.mjs m1|cam|cam2|stretch`). "Window" = how long the jump button can be pressed and still clear the gap at 10.5 u/s.

| What | Tries | Measured / seen | Kept, and why |
| --- | --- | --- | --- |
| Jump: gravity up / down / height | A 26/36/1.30 · B 30/30/1.30 · C 22/40/1.40 · D 28/44/1.25 · E 24/38/1.35 | air time A 0.583 s, B 0.583, C 0.617, D 0.533, E 0.600; 3-row gap window A 0.238 s, C 0.271, D 0.188, E 0.254; 4-row window A 0.085, C 0.119, D 0.035, E 0.102; rise time C 0.35 s (slow, floaty); B lands at only 8.7 u/s (soft, weightless) | **E**: 3-row gaps are comfortable (a quarter second to press), 4-row gaps are a real skill jump (0.1 s) but fair, and the 1.58× heavier fall makes landings snappy. Peak 1.32 u clears low bars (0.90) |
| Short hop | release cut ×0.45 | full 1.32 u vs tap 0.40 u (unit test) | kept: a tap is clearly smaller than a full jump |
| Landing squash: stiffness / damping / impulse | A 260/0.32/1.0 · B 400/0.25/1.0 · C 180/0.45/1.0 · D 300/0.30/1.2 | peak flattening A −0.31, B −0.33, C −0.26, D −0.38; time to peak 4–5 frames; visible (>0.08) for A 0.24 s, B 0.23, C 0.19, D 0.27; rebounds A 2, B 2 (jittery, overshoot 0.145), C 1 (dull), D 2 | **D**: the biggest readable splat, peak at frame 4, 2 wobbles, settled in 0.52 s. Frames: `shots/m1/m1_04_land_f00…f16` |
| Velocity stretch per u/s | 0.010 · 0.018 · 0.028 | take-off stretch 1.08 / 1.14 / 1.22 (`shots/stretch`): 0.010 reads as a ball, 0.028 clearly a goo drop | **0.026** + a small stretch kick on take-off: reads at 640×360 without looking rubbery |
| Camera rig: height / look-up / look-ahead / distance | 1.55/0.55/3.5/4.2 · 1.8/0.2/3.0/4.4 · 2.0/0.0/2.5/4.6 | at the jump peak the first two put the blob over the vanishing point, hiding the landing area (`shots/cam2`) | **2.0/0.0/2.5/4.6**: blob stays below the vanishing point; ~9 rows of floor visible ahead |
| Camera vertical follow | 0.3 · 0.55 · 0.8 | little difference at the peak (follow lags anyway) (`shots/cam`) | **0.55**: halfway; the world doesn't bob, the jump still reads |
| Camera lateral follow ω | 12 · 22 | steady lag while steering 2v/ω: 1.08 u vs 0.59 u; at 12 the blob slid towards the screen edge during wall changes | **22** |
| Camera roll ω (critically damped unless noted) | 12 · 19 · 28 · 19 with damping 0.8 | 95% settled 0.40 / 0.254 / 0.175 / 0.179 s; overshoot 0 / 0 / 0 / 0.9° | **19, damping 1.0**: matches the brief's ~0.25 s, no sway. In game: 76° left after 1 frame, 45.7° after 4, 19.4° after 8, 3.7° after 15 (`shots/m1/m1_06_wall_*`) |
| Wall-change rule | corner bisector · bisector + hysteresis · contact | bisector flipped the world on edge-lane jumps; hysteresis still flipped when steering was let go (max 2 turns per jump); contact: 1 turn max, only when touching (tests) | **contact rule** (§2.1) |
| Blob at corners | none · visual push off the neighbouring face | without it the blob sank half into the wall for 1–2 frames after a corner | **push** (visual only, the physics point is unchanged) |
| Steering max / accel | 6.5/60 · 5.5/45 · 7.5/80 | one-lane move from rest 0.30 / 0.35 / 0.26 s | **6.5/60**: a lane change takes ~2 rows of running; 5.5 felt late for zig-zags, 7.5 twitchy for a 1.6 u lane |

### 3.2 Reach table for level design (measured with the sim, Goob)

**Dec 21 jump (15/22/2.3, `node tools/feel.mjs` row F, 10.5 u/s):** peak 2.27 u, air 1.01 s, carries 10.6 u. Take-off windows: 3 open rows 0.66 s, 4 rows 0.51 s, 5 rows 0.36 s, 6 rows 0.21 s. Generated breaks are now up to 5 rows (`maxgap` ≤ 5) and may step 1–2 lanes sideways (`shift`), so the player steers in the air. The pad keeps its floaty arc (gravity ×0.55) and lasts longer than a jump. The table below is the old jump, kept for the record.

Take-off windows: how long the jump can be pressed and still clear the gap. Rows are 1.6 u.

| Move | 9 u/s | 10 u/s | Design rule |
| --- | --- | --- | --- |
| Plain jump over 2 open rows | 0.373 s window | 0.400 s | easy |
| Plain jump over 3 open rows | 0.200 s | 0.236 s | the standard gap; never 4 |
| Bounce pad (pad row + open rows) | 4 open rows | 5 open rows | pads carry over the wide gaps |
| 2 speed-strip rows then a jump, 4 open rows | 0.27 s | 0.33 s | strips make 4-row gaps fair |
| 2 speed-strip rows then a jump, 5 open rows | 0.06 s | 0.18 s | only at 10+ u/s |

A 4-row ring gap at 9 u/s was in the first draft of level 1 and could not be crossed (the bot found it; the validator's reach estimate was too generous and was fixed).

## 4. Characters (all share the same physics; abilities as numbers)

| Blob | Look | Ability | Numbers | Unlock |
| --- | --- | --- | --- | --- |
| Goob | Lime-green jelly, big round eyes | Balanced | baseline | start |
| Frog | Leaf-green with a pale belly, eyes on top bumps, wide mouth line | Much higher jumps, slightly slower | jump ×1.45 (1.89 u, capped by tunnel), run ×0.93 | 60 drops, or free on finishing World 1 |
| Fox | Orange with cream cheeks, two pointed ears, tail-tip blob | Faster, tighter steering, lower jumps | run ×1.12, steer speed ×1.2, steer accel ×1.5, jump ×0.80 | 150 drops, or World 2 |
| Puffer | Pale yellow, round spikes that pop out when puffed | Hold jump in the air (after the peak) to puff up and float down | fall speed capped at 2.0 u/s, up to 1.1 s per jump | 260 drops, or World 3 |
| Octopus | Violet with small arms around the bottom | Once per jump, catches a tile edge it would have just missed and pulls itself up | catch if within 0.9 u of a tile edge and −1.1 < h < 0.3 while falling; pull-up 0.22 s | 380 drops, or World 4 |
| Penguin | Navy back, white belly, little beak | Full grip on ice; hold down to belly-slide under low bars/gates | ice uses normal steering; slide height ×0.5, +5% speed while sliding | 500 drops, or World 5 |
| Bat | Plum with wing flaps | Weak second jump in the air | second jump = 0.6 × take-off speed (≈0.47 u extra) | 650 drops |
| Snail | Peach body with a swirled shell | Ceiling cling (F2) | goo string zip 0.22 s, cling up to 1.3 s, steer ×0.9 on the ceiling | 800 drops |

Every world-finish unlock is free in that order; drops can unlock any blob early. Cosmetic colours: 3 per blob, at the blob's own price +40, +80 and +120 drops. Drops count as the best haul per level, so replaying never farms them. World 1 holds 344 drops, so a first pass (bot paths collect 18–40 per level) opens the Frog around level 3, and finishing World 1 opens it free in any case: quick early unlocks, as the brief asks.

Stars (brief "Progression"): 3 per level, for finishing, for all 3 golden drops (gathered over any number of runs), and for a run with no falls. A skipped level has none. Home shows the star total; the map shows each level's 3 stars; results show which star is for what with a small sign under each (flag, the 3 golden drops, a fall arrow with this run's fall count).

### 4.1 Ability spots (milestone 4)

Items inside `!spot <blob>` … `!endspot` belong to that blob's side route. `tools/levels.mjs` proves each one twice: the bot as the owner must collect at least 60% of the spot, and the bot as Goob, told to value the spot 8×, must collect none. The proven owner path is saved as `levels/paths/<level>.<blob>.spot.json`, replayed by `tools/test.mjs` and in the page by `tools/shoot.mjs spots`.

| Blob | Level | The spot (Dec 21, for the 1 s jump; Goob's longest plain jump is 6 open rows) | Owner | Goob |
| --- | --- | --- | --- | --- |
| Frog | w1/2 Bounce House | a floor island 7 open rows out at 10 u/s; the main route runs on the ceiling. Frog's hang carries 8 | 4/4 | 0 |
| Octopus | w1/3 Side Streets | a floor island 7 rows out at 10 u/s, one row past Goob's jump: only the edge grab lands it | 4/4 | 0 |
| Fox | w1/4 Cookie Crumbs | a 22-row crumble floor with drops on rows 17–21: the collapse runs at 1.25× the level speed, so it catches Goob about 9 rows after it steps on, the Fox (1.12× speed) about 21 | 5/5 | 0 |
| Penguin | w1/5 Heartbeat | a floor island behind a row of chocolate gates; only a belly slide gets under them | 5/5 | 0 |
| Bat | w1/7 Spin Cycle | a floor island 8 rows out at 9.5 u/s; the second jump, taken low, carries the Bat | 4/4 | 0 |
| Puffer | w1/7 Spin Cycle | a floor island 10 rows out at 10 u/s; the slow fall carries the Puffer | 4/4 | 0 |
| Snail | w1/8 Sugar Rush | a strip of ceiling over a floor lane with drops along it; only a cling from the floor reaches it | 10/10 | 0 |

Measured reach before the rebuild (bot, floor island after N open rows, main route on the ceiling, hex): Goob 6 rows at 9.5 and 10 u/s; Frog 7 / 8; Octopus 7; Bat 9+; Puffer 10 / 11; Fox 6 (same as Goob: faster, lower jump).

Loopholes the Goob bot found while building these (each closed before saving): plain tiles left under a crumble cache, floor islands reached by crossing walls in the air, a gate passed through the air beside it, 4-row gaps reachable at 10 u/s, and drops at 2.7 u taken from the ceiling (found twice: in the test bed and again in level 2).

## 5. Level pieces

Each piece has its own **shape** (not just colour) so it reads at speed and for colourblind players.

| Piece | Code | Shape language | Behaviour |
| --- | --- | --- | --- |
| Plain tile | `#` | soft pillow, darker seam outline | solid |
| Gap | `.` | (nothing; sky shows through) | fall |
| Bounce pad | `^` | raised cyan dome with rings rippling outward and a coiled rim; squashes when used | launch (§3) |
| Speed strip | `>` | three glowing chevrons pointing forward, flowing | speed boost |
| Slow goo | `~` | dark, lumpy, bubbling surface, lower than other tiles | slows |
| Ice | `*` | glassy, faceted diamond pattern with glints | slippery steering |
| Conveyor | `[` `]` | moving rib stripes with side arrows (left / right) | pushes sideways |
| Crumbling | `%` | cracked biscuit plate; shakes as the collapse reaches it, then drops away | touching one starts its whole patch: the touched row holds 0.35 s, then the collapse runs along at 1.25× run speed; respawns on checkpoint reset |
| Beat tile | `A` `B` | ring (A) or diamond (B) inset that shrinks over the beat and flickers in the last 0.25 s; when off only a thin light frame and the regrowing inset remain | A and B alternate every beat (1.0 s) |
| Moving tile | `m` (track) | rails pattern on its track, tile slides along it | slides sideways along its track and carries you |
| Low bar | `b` | rounded striped bar across the face at hip height | bump unless jumped (or Penguin slide) |
| Low gate | `L` | chocolate slab with light down-chevrons over a low slot, between posts | only a sliding Penguin passes |
| Goo drop | `o` on tile, `:` floating | small glossy droplet, bobbing | +1 drop |
| Golden drop | `g` on tile, `G` floating | large golden droplet with sparkle ring | 3 per level |
| Jump ring | `r` | goo ring standing over the tile at jump height | +3 drops, shows a good jump arc |
| Checkpoint | `!check` line | goo flag on poles across the tunnel; splat-through membrane | respawn point |
| Finish portal | `!finish` line | glowing swirling goo disc filling the tunnel | ends the level |
| Rotating drum | `!drum` block | a floating tunnel piece with gear-tooth rims | turns one face per beat (F9) |
| Shape morph | `!morph` | the walls visibly bend from one shape to the next | F8 |
| Bridge | rows with only some faces | open sky all round | — |
| Fork | layout | two routes split by a long hole | — |

**How pieces are used:** every new piece first appears alone on a safe stretch (no gap under the mistake), then with one other piece, then in combinations. Every gap and pad is there for a decision (which wall? jump now or go round?) or a moment (a launch over a view). No random clutter: the validator flags pickups not on a reachable route.

## 6. Level data format

Plain text, one file per level in `levels/w<world>/<n>.txt`, bundled at build time. Dev mode reloads levels live (watch + fetch) without restarting the game.

```
title  Pink Hello                // short name, shown on the map only
speed  10                        // run speed (u/s)
sky    time=0.55 clouds=0.4      // per-level sky variation
shape  square                    // square | pent | hex | oct | round12 | round16
start  col=1                     // start column (0 = floor-left lane)

// A pattern is rows of tiles; faces are separated by spaces (square = 4 faces of 3 lanes).
// Row order = the order you run them (top of the block first). "x6" repeats the row.
pattern open
### ### ### ###  x6

pattern floorhole
### ### ### ###
### ### ... ###  x3
### ### ### ###

run open
run floorhole
!check col=1                     // checkpoint flag across the next row
!morph hex 6                     // bend into a hexagon over 6 rows (column counts must match)
!drum beat=1.6                   // following rows form a rotating drum until !enddrum
!speed 11                        // change run speed from here
!finish                          // portal
```
Comments start with `//` (`#` is the plain tile).

- Pattern rows list the faces starting with the floor face, going round to the right (floor, right wall, ceiling, left wall for a square), each face's lanes left-to-right as seen from inside standing on that face.
- `run name rotN` rotates a pattern by N faces; `run name mirror` mirrors it; `run name xN` repeats it.
- The parser reports line numbers for errors (unknown tile, wrong row width, bad directive, illegal bend). The validator (`validateLevel`, run by the tests, by `tools/levels.mjs` and live in the dev page) checks: a finish with 8 run-out rows; a solid start lane for 6 rows; a fully open row before and after every drum and turn time shorter than the beat (F9); `!shape` next to a fully open row (F8); moving-tile tracks on one face, at least 2 columns, outside drums and bends; checkpoints on plain/speed/slow tiles, outside drums, before the finish; open stretches longer than a plain jump reaches (warning); and for real levels 2–5 checkpoints, exactly 3 golden drops, a title and 45–120 s at run speed.
- Completion is proven by a bot (§9) that searches inputs with the real simulation and saves the winning input path to `levels/paths/`; a test replays every path.

### 6.1 Generated stretches (`!gen`, Dec 20 rework)
The owner asked for levels with character: more sided shapes, weird paths, and gaps from a generator that feel random but form a pattern, hard but fair. `!gen rows=N seed=S …` expands, at parse time and the same everywhere (game, bot, tests), into N rows in the current shape (`src/sim/gen.js`):
- **Route:** a solid band 1–3 lanes wide that wanders round the tunnel (walls and ceiling too), driven by smooth noise (`wiggle`) plus an optional steady drift (`spiral`, a helix). It drifts at most half a lane per row (what the blob can steer at run speed) and is joined to the row before, so there is never a diagonal-only step. It breaks now and then (`gaps`, `maxgap` ≤ 3 rows, the reach table's limit), with at least 5 solid rows before a break and 4 after; the drift pauses around breaks; a floating drop marks the middle of each break; drops line the route (`drops`).
- **Field:** everything off the route is kept or opened by a smooth noise pattern that wraps round the tunnel, domain-warped along it, two octaves, thresholded to keep exactly `fill` of the tiles. It reads as worn lace, not random holes. `skin` sets its tile (ice in World 3).
- **Joins:** the first and last `edge` rows are fully solid and the route starts and ends as wide as the tunnel (`funnel` rows), so a stretch joins whatever comes before and after it from any column.
- **Use in the 40 levels:** every long plain stretch (16+ rows) became a generated one of exactly the same length (so beat tiles and drums later keep their timing), most in another shape (hex, round12, oct, round16, pent) through a bend or a shape change; the shorter plain stretches (6–15 rows) became "worn" ones (a 5-lane safe band round the floor, walls and ceiling eaten away); and each level ends with a signature stretch in its world's shape, a little harder than the rest. Difficulty `h` rises from 0 (World 1 level 1) to 1 (World 5): `fill` 0.64 → 0.34, route width 3 → 1, `wiggle` 0.3 → 0.85, `gaps` 0.25 → 0.85, `maxgap` 2 → 3. World 2 has thin ribbons over the water and helix routes; World 3 ice fields; World 5 helixes.
- **Proof:** `node tools/autoprove.mjs` runs the bot on every level and, when it gets stuck in a generated stretch, changes that stretch's seed and tries again; `node tools/levels.mjs` then does the full proof. `node tools/difficulty.mjs` prints the difficulty numbers; `node tools/levelmap.mjs` draws every level unrolled (`shots/maps/`).
- **Wear** (`wear fill=… seed=… run=… scale=…` in a level's header): the plain run-ups between the hand-made set pieces get a noise pattern of holes too, so no level has long flat blocks. Only plain tiles in rows whose neighbours are plain are touched, never near the start, a checkpoint (3 before, 7 after), a hint, the finish, a bend, a drum, an ability spot or a generated stretch, and never a tile with an item. Each hole is a straight jump: at most `run` rows (2 early, 3 later), 3+ solid rows before it in that column and 2 after. `fill` falls 0.9 → 0.7 across the game. `node tools/test.mjs wear` checks these rules over 12 layouts.
- **Endless:** after a chunk there is a 30% chance of a generated stretch (28–55 rows), harder with the tier, and from tier 2 often in a hexagon or round tunnel.
- The one-off scripts that did the rework: `tools/regen.py`, `tools/regen2.mjs`, `tools/regen3.py`.

## 7. Art brief per world

All worlds share the gummy material set: wrapped diffuse light, a sky-coloured fill from below, a rim light, and an inner glow for the blob and special tiles. Tiles are rounded pillows with darker seams. Fog = sky colour in the view direction. Lighting direction and colour come from the sky's sun/moon.

| World | Sky layers | Light | Tiles | Silhouettes | Mood |
| --- | --- | --- | --- | --- | --- |
| 1. Sunset Candy | deep rose top → peach → warm gold horizon; big soft sun sitting on the horizon with a wide glow; lilac cloud banks drifting; cloud sea below catching the sun | low warm sun, pink fill | cream base, strawberry accents and seams | floating islands with soft round tops, a few far rock spires | sweet, calm, golden hour |
| 2. Lagoon Dusk | teal at the horizon into violet overhead; small glowing specks rising slowly; low moon | cool teal key, violet fill | pool-aqua base, coral accents (was mint: read grey under the violet fill) | island arches, tall thin spires | dreamy, quiet |
| 3. Aurora Night | deep blue to near-black; two slow aurora ribbons (green-cyan to pink); dense stars; crescent moon | cold moonlight, aurora tint | icy blue-white base, silver accents | snowy island peaks | still, magical |
| 4. Citrus Noon | bright gold low sky into clear blue; high sun with a small sharp glow; puffy white clouds | strong bright sun, warm bounce | lemon base, orange accents (was lime: the green blob vanished on it) | green-topped floating islands, close and big | bright, fast, cheerful |
| 5. Neon Storm | magenta and cyan banding, dark storm clouds with soft far lightning flashes | magenta/cyan two-tone | dark glass tiles with glowing edges | jagged spires lit by flashes | tense, electric, still soft |

Each level shifts time of day and cloud cover within its world, and ends on a view (the tunnel opens to a bridge facing the sun/moon before the portal).

**Thumbnail test:** each world gets at least one screenshot good enough for a portal thumbnail (blob in the foreground, the world's sky, a clear piece of the tunnel).

### 7.1 World 1 art review log (milestone 2)

| Pass | Weak points found (from the screenshots) | Fixes |
| --- | --- | --- |
| 1 | tiles muddy mauve; sky washed out, sun a white blob; blob a dark olive ball (low sun behind it); monotone walls | gummy materials, richer palette |
| 2 | tile tops pink not cream (pink fill light); horizon clips to white; clouds undefined; eyes don't show | soft tone-map shoulder; desaturated fill; crisper cloud banks; 3D floating islands |
| 3 | interior dim and beige (grazing sun); seams dark and busy; sun disc lost in its glow; faces indistinguishable after a roll | brighter gummy ambient; lighter seams; orange glow around a pale disc; alternate faces strawberry-tinted |
| 4 | blob a featureless sphere from behind, eye whites grey, no contact shadow; trail hidden under the tile domes; checkpoint invisible; islands plain cones | goo sprout, bigger/higher eyes; shadow; trail above the domes; goo membrane gate with rim + gold splat; lumpy frosted islands with satellites |
| 5 | speed trail invisible from the chase camera; goo trail too long ("laser line"); puff too faint; thumbnail missed the sun; spires invisible | wind streaks past the camera; 0.6 s faint trail; bigger puff; reframed thumbnail; taller spires in front of the cloud banks |

### 7.2 Level pieces review log (milestone 3)

| Pass | Weak points found (from `shots/pieces`, `shots/w1l1`, `shots/w1all`) | Fixes |
| --- | --- | --- |
| 1 | nothing but plain tiles was drawn; items, movers, crumble and beat state invisible | a look per tile type in the tile shader; moving tiles from a dynamic buffer; instanced drops, golds, rings, bars, gates; finish portal; hints |
| 2 | ice glints were big white squares; hints faint, overlapping and lost against cream tiles; gate chevrons pointed sideways; beat A and B looked the same; pads had no squash; no drum marking; gold drop plain | tiny twinkling stars and sky reflection on ice; outlined white icons, bigger, one hint at a time; chevrons point down; A ring / B diamond insets that shrink over the beat and flicker before switching; pad squash on use and a coiled rim; gear-tooth drum rims; sparkle ring round golden drops |
| 3 | off beat tiles showed heavy dark green walls and rings; drum teeth busy; blob drawn as a long diagonal capsule at max stretch | off tiles keep only a thin light frame (sides discarded); calmer teeth; stretch max 1.4 → 1.3 |

### 7.3 World 1 levels

Each new piece appears alone on a safe stretch first, then with one other piece, then mixed (§5). Lengths are the bot's finishing times; "beam" is the narrowest bot search that finished (64 = easy for the bot, 1024 = hard). Every level's golden-drop path collects 3/3 and is replayed by the tests.

| Level | Title | Teaches | Finish time | Beam | Golds | Drops |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Pink Hello | steering round holes, jumping open rings (1, 2, 3 rows), the right and left walls; ghost arrows only | 50.2 s | 64 | 3/3 | 47 |
| 2 | Bounce House | pads on solid ground, then over the sky; speed strips for wide gaps; pads on walls | 51.1 s | 64 | 3/3 | 46 |
| 3 | Side Streets | climbing round the tunnel, forks, one-lane bridges, a ceiling run | 56.6 s | 256 | 3/3 | 65 |
| 4 | Cookie Crumbs | crumble patches (leave before they give way), low bars | 48.9 s | 64 | 3/3 | 32 |
| 5 | Heartbeat | beat tiles: hop lanes with the beat, beating rings and walls | 54.2 s | 64 | 3/3 | 29 |
| 6 | Bendy Lane | square → hexagon → round → square bends, corkscrews, shape changes to octagon and pentagon across gaps | 49.5 s | 64 | 3/3 | 44 |
| 7 | Spin Cycle | moving tiles, drums (one, two-faced, one-faced with a gold, opposite pairs) | 52.5 s | 64 | 3/3 | 38 |
| 8 | Sugar Rush | everything, longer and faster (10.5 u/s), 3 checkpoints | 75.6 s | 64 | 3/3 | 43 |

World 1 holds 344 drops in all, so the Frog (60 drops) unlocks during World 1 for any player who collects a fair share.

### 7.6 The bent world (Dec 20)
Every vertex shader bends what it draws away from the camera by `k · dz²` (softened past ~200 units), sideways and up-down, so the tunnel ahead sweeps and climbs while the stretch around the blob stays straight; the two curves change direction slowly as you travel (`R.bend`, set each frame in `rendererDraw`). It is purely visual: the simulation, the bot and every proof are unchanged. Strength per world: menus 2.5, then 3, 4.5, 4, 5, 6.5 (×10⁻³); a level can set its own with `sky bend=`.

### 7.4 Worlds 2–5 (milestone 5)

Skies (`node tools/shoot.mjs skies`, `shots/skies/`): each world is the World 1 sky shader with its own palette and layers switched on, plus a per-level blend between an "early" and a "late" look from the level's `sky time=…`, and `clouds=…` for cover (these two level settings were parsed but not used before milestone 5; now every level, World 1 included, gets its own variation).

| World | Layers | Tiles | Islands |
| --- | --- | --- | --- |
| 2. Lagoon Dusk | violet into teal, full moon with soft grey seas, rising glowing specks | mint with coral rims | tall thin spires (1.6–2.6× taller) |
| 3. Aurora Night | near-black blue, two aurora ribbons with streaky curtains, dense stars, crescent moon | silver-slate (darker than ice, so ice reads) | snowy peaks |
| 4. Citrus Noon | blue sky to a gold horizon, small high sun, white clouds over a pale blue cloud sea | lemon with lime rims | big green-topped islands, 1.45× larger and closer |
| 5. Neon Storm | magenta horizon, drifting magenta/cyan bands, dark storm clouds lit by far lightning (a flash every 4–9 s), no sun disc | dark glass reflecting the sky, glowing cyan/magenta edges | jagged dark spires |

Review log: pass 1 (all five at the same three views): Lagoon tiles read grey, specks too faint, Citrus sky washed out to white by a white cloud sea, lightning never caught on camera. Pass 2: brighter mint and warmer moonlight; specks bigger with a halo; Citrus cloud sea and lower sky made blue; a shot timed into a flash. Pass 3 (from the level replays): Aurora plain tiles were the same white-blue as ice (the world's main piece), now darker silver; Citrus tiles were lime-green under a lime blob, now lemon.

Levels: each world brings in its own pieces first on safe ground, then mixes them with earlier ones, and gets faster (§5, §3). Finish times are the bot's; every golden-drop path is 3/3 and replayed in Node and in the page (`WORLD=n node tools/shoot.mjs w1all`).

| World | New pieces | Speeds | Finish times | Levels needing beam 256 |
| --- | --- | --- | --- | --- |
| 2 | conveyors, slow goo; hexagon currents | 9.5–10.5 | 49.3–60.7 s | 2 of 8 |
| 3 | ice; round ice tubes; pad chains | 10–11 | 46.3–53.8 s | 2 of 8 |
| 4 | speed at 11 u/s, octagon and 16-lane tube, shuttles, beats at speed | 11–11.5 | 47.0–54.7 s | 4 of 8 |
| 5 | drums everywhere, pentagon, crumble at speed, everything at 12 u/s | 11–12 | 50.1–59.6 s | 2 of 8 |

Lessons the bot taught while building them (each fixed in the level): a pad's arc is longer at 10.5–11 u/s, so golden drops placed for 9.5 u/s arcs were overshot (moved to the rising side of the arc); a chain of single-tile pads can't be landed reliably (chain pads are two rows long); a connected crumble patch longer than about 11 rows always falls before you leave it (bridges are split by a plain row); "xN" on a row with a golden drop repeats the drop.

### 7.5 Endless mode (milestone 5)

`src/game/endless.js` strings chunks from `levels/endless/chunks.txt` (24 chunks in 3 tiers) into one long tunnel for each run, from a seed. Every chunk starts and ends on 3 fully solid rows, so any lane leads into the next. Tier 2 joins after 120 rows and tier 3 after 420; the newest tier is picked 1.6× as often. The speed starts at 10 u/s and gains 0.0025 u/s per row to 13.5 u/s (after 1400 rows, about 2 minutes). The sky moves on to the next world every 500 rows, blending over 3 s. There are no checkpoints: the first fall ends the run. The best distance and the best run's drops are saved (drops count once, like a level's). Endless opens when World 1 is finished; the home screen shows it with a lock until then.

Proof: `tools/test.mjs` checks every chunk's solid ends and has the bot clear each chunk alone at 10 and at 13.5 u/s (48 runs); `tools/levels.mjs` proves two whole runs (seeds 1 and 2, 1500 rows, 204.8 s each) and the tests replay them; `node tools/shoot.mjs endless` plays seed 1 in the page through three worlds and ends a run with a fall.

## 8. Screens

Text kept short (user preference and brief rule 4): numbers, icons and blob names only. All screens are a DOM layer over the canvas (src/game/ui.js), sized from one unit `--s` = clamp(14 px, min(width/34, height/17), 30 px), so 640×360 and 1100×720 share one layout. Every screen works with the mouse, touch, and the keyboard (arrows move focus to the nearest button in that direction, Enter presses, Esc goes back).

1. Loading (squishing Goob, progress bar) — done in milestone 6 (§11.3).
2. Turn-your-phone-sideways (upright phones only) — done in milestone 6 (§11.3).
3. Home: title, a big Play button, closet and settings buttons, total drops and stars. Behind it a short menu level (levels/menu/1.txt) runs itself with the chosen blob, so the first screen already shows the game moving. Endless joins in milestone 5.
4. World map: 5 world buttons (locked ones show a lock), 8 level buttons in a 4×2 grid with 3 stars each. Changed from "nodes on a dripping path": a grid keeps 8 buttons at a tappable 2.5 units at 640×360, and the path would add scrolling for no play value.
5. Blob closet: one blob at a time, close up, with a slow camera swing; arrows step through all 8. Locked blobs show as dark silhouettes with the price (drops, and the world that frees it); open ones show their colours (locked colours greyed) and a pick button.
6. In-game HUD: drops, 3 golden-drop slots, pause button. Touch buttons on touch devices (§11.3).
7. Pause: Resume (big), Restart, Map, Settings; Skip appears after 10 falls on a level not yet cleared (F13). Changed from "music/sound toggles": the settings overlay opens from here instead, so sound lives in one place.
8. Results: the 3 stars (new ones pop in one by one) with what each is for under it, time, drops, "new best" and newly unlocked blobs; Map / Retry / Next. The rewarded-ad "double drops" offer (portal builds only) sits between the numbers and the buttons (§11.2).
9. Settings (an overlay over any screen): music and sound sliders and quality (low / auto / high = pixel-ratio cap 1 / 1.5 / 2). Erase progress was removed on Dec 21 (owner's request).
10. Endless results: distance, best — milestone 5.

### 8.1 Screens review log (milestone 4)

Pass 1 (first shots at both sizes), weak points found and fixed:
- Switching blobs in the closet drew an empty sky for one frame (the new scene was drawn before its camera was placed); now one frame is run before it is shown, and a newer press cancels an older one still loading.
- The title sat over the blob and the Play button covered it; the title is now one line at the top and Play sits near the bottom, leaving the runner in view.
- Icons inside buttons were 1 unit in a 4.6-unit button (Play looked like a dot); now 2.1 units in big buttons and 1.15 in round ones.
- Settings over pause showed the pause panel through it; screens under the settings overlay now hide.
- Map marks under each level were 0.55 units (hard to read at 640×360); now 0.72.

Pass 2 (close-ups), weak points found and fixed:
- Eyes and the frog's mouth had speckles of body colour: the shader compared an interpolated part number with `==`, which fails on some pixels. Part numbers, tile info and effect kinds are now `flat`.
- The closet camera put the blob behind its own name at 640×360; the camera now aims 0.32 units below the blob, so it sits in the upper middle.
- The title crowded the drop counters at 640×360; it is smaller on short screens (2.35 units).
- A real bug the flow test found: the menus kept the save object from boot, so after "erase progress" (which makes a new save) they showed the old one, and the Next button on results could stay disabled. The UI now reads the save live.
- Pass 3, from the spot replays: a blob sliding under a chocolate gate was hidden behind it for the whole slide. Bars and gates now turn see-through (screen-door, 72%) once the blob reaches them, and vanish as the camera passes through.
- Missed point found on re-reading the brief: it asks for 3 stars per level (finish, all golden drops, no falls), and I had shown golden drops only. Stars are now in the save, home, map and results, with a test.
- Pass 4 (after the owner asked to fix the weak points): the closet now has its own stage (`levels/menu/closet.txt`), one tile floating over the cloud sea with only sky behind; gates and bars no longer use a screen-door pattern: the parts the blob or camera has reached draw a second time after the sky, blended at 30% (no dots).

## 9. Verification tools

- `npm`-free test runner: `node tools/test.mjs` runs unit checks on the sim (crossing continuity, coyote/buffer timing, fixed-step determinism at 60/144/165 Hz render rates), the level parser/validator, saves (including corrupt data), unlocks, checkpoints and the portal adapter.
- `node tools/shoot.mjs` drives the built game in headless Chromium at 1100×720 and 640×360, with scripted inputs, saves screenshots to `shots/` and fails on console errors.
- `node tools/bot.mjs` finds an input path that finishes each level (beam search over steer/jump decisions using the real sim) and saves it; `tools/test.mjs` replays all paths.
- Frame-time: in-game probe records JS ms per frame and GPU-bound frame time; reported with the caveat in F5.
- Auto quality (`src/game/perf.js`): with quality on "auto", the median frame time of each 60-frame window sets the render scale (1, 0.85, 0.72, 0.6, 0.5 of the pixel-ratio cap): one slow window (over 19 ms) steps down, three fast windows (under 12.5 ms) step up, gaps over 250 ms restart the window. `node tools/shoot.mjs autoscale` checks it in the page.
- `node tools/levels.mjs [w1]` proves every real level: strict validation, the bot's finishing path (beam 64 → 256 → 1024), then a second search that values golden drops; both paths are replayed before saving.
- `node tools/serve.mjs` + `?live` in the address: saving a level file reloads it in the page (back to the checkpoint behind you); parse and validator problems show in a corner box with line numbers.
- `node tools/shoot.mjs flow`: plays through the menus like a player (Enter on Play, arrows on the map, Esc to pause and back, taps on buttons, blur pauses), finishes level 1, checks the save, reloads the page and checks it again, picks a blob, changes a setting, erases progress. Fails on the first wrong step.
- `node tools/shoot.mjs spots`: replays each ability spot path in the page with its blob and checks it collects what the Node bot did.
- Test hooks in the page: `__goo.autoPilot`-driven `autoUntil(expr)`, `loadPath`/`pathUntil(expr)` to replay a bot path exactly (input read every fixed step), `camFree` for world-space views.

## 10. Milestones and "done" checklists

Evidence goes in brackets after each item when ticked.

### M1 — Feel prototype
- [x] Square tunnel of plain tiles with gaps, streamed in chunks (16-row chunks, 100 rows ahead; 675–1133 instances, 6–9 draw calls, 126k–181k triangles with 2 tile LODs: `shots/m1/log.txt`)
- [x] Auto-run, steering, jumping with coyote 0.1 s and buffer 0.12 s (tests: coyote 0.09 s works / 0.11 s doesn't; buffer 0.11 s works / 0.13 s doesn't)
- [x] Variable jump height (test: full 1.32 u, tap 0.40 u)
- [x] Air steering (test "falling onto a wall": steering in the air carries the blob onto the wall)
- [x] Wall changes on the ground and in the air, position continuous (tests: biggest step at a ground crossing 0.0542 u = one step of steering; in the air 0.071 u, within one step of motion)
- [x] Camera follows; roll eased ~0.25 s, no overshoot > 3° (0.254 s, 0° overshoot)
- [x] FOV widens with speed (64° at run speed → 68.7° 0.5 s into a full boost at 13.3 u/s)
- [x] Blob mesh deformed in the vertex shader by springs: squash on landing, volume-kept stretch along velocity, lean into turns, jiggle (`src/render/shaders.js` BLOB_VS; frames `m1_01_takeoff`, `m1_04_land_*`, `m1_06_wall_*`)
- [x] Landing splat droplets (2–9 by impact, start at the splat rim: `m1_04_land_f00…f09`)
- [x] Fall → reset to checkpoint (test: respawn at the checkpoint row, column 1, grounded)
- [x] Fixed 120 Hz step, same result at 60/144/165 Hz render rates (test: identical state after 2400 steps)
- [x] Screenshot sequence: landing, jump at speed, wall change (`shots/m1/`, both sizes, console clean)
- [x] Tuning log: 3+ tries for jump, landing, squash/stretch, camera, wall change, with the kept value and reason (§3.1)

### M2 — Art system (World 1)
- [x] Sky shader: gradient, sun + glow, moving cloud banks, cloud sea, distant floating islands/spires, sparkles (`m2_02_bridge_sky`; clouds move: mean pixel change 1.4/255 in the sky band over 20 s of sky time, `shots/skymove`; islands are fogged 3D meshes with parallax; faint stars + glitter motes)
- [x] Fog = sky colour in view direction; lighting matches sun direction/colour (one shared GLSL sky block feeds the sky pass, fog and every material's key/fill light)
- [x] Pillow tile mesh with bevel and seam outline; gummy material (wrap diffuse, rim, inner glow) (cream tops, strawberry frosting rim and sides, alternate faces tinted so a roll reads; `m2_01_tunnel`)
- [x] Blob material (gummy, inner glow) and eyes riding the deformation (`shots/blob/*`: front, side, splat with squashed eyes)
- [x] Effects: splat droplets, landing puff, checkpoint sparkles, speed stretch trail, goo trail on tiles (`m2_04_landing`, `cp_02_splat`, `m2_06_boost_streak`/`boost_b` wind streaks, faint 0.6 s goo trail, contact shadow `m2_03_jump_shadow`)
- [x] 6 screenshots at 1100×720 + 3 at 640×360, each judged against §7 with weak points fixed (2+ passes) (8 + 3 in `shots/m2`; 5 passes, log in §7.1)
- [x] One thumbnail-worthy shot (`m2_08_thumbnail`: blob mid-jump over the bridge, sun, islands)

### M3 — Levels (World 1)
- [x] Level text format, parser with line-numbered errors, validator (6 validator tests; the dev page shows e.g. "line 5: row has 11 columns, square needs 12")
- [x] Live reload in dev mode (`tools/serve.mjs` + `?live`; end-to-end check: editing the file changed the running level from 50 to 70 rows without a restart, and a broken row showed its line number)
- [x] Every level piece implemented with its shape language (17 piece tests; `shots/pieces/`, review log §7.2)
- [x] Checkpoints and finish portal (`shots/w1l1/l1_10_bridge`, `l1_11_finish`; membranes since M2)
- [x] World 1's 8 levels, each 45–120 s (bot finish times 48.9–75.6 s, §7.3)
- [x] Bot finishes every level; replay test passes (finishing and golden-drop paths replayed in `tools/test.mjs`; the same paths finish in the browser with 0 falls and 3 golds each: `shots/w1all/log.txt`)
- [x] Level 1 teaches steering, jumping and wall changes with ghost arrows, no text (`shots/w1l1/l1_02…l1_09`)

### M4 — Characters and progression
- [x] All 8 blobs with looks and abilities (7 ability tests in `tools/test.mjs`, one per non-Goob blob; front, side and chase shots of all 8 in `shots/blobs/`)
- [x] Each ability has a level spot where it shines (7 spots in World 1, §4.1; owner 60–100% of each spot, Goob bot 0; paths replay in Node and in the page: `shots/spots/log.txt`)
- [x] Unlocks by world finish and drops; save/load (5 progress and save tests: corrupt JSON, wrong types, huge numbers, a half-written copy, storage that throws, no drop farming, stars; page check that progress survives a reload: `tools/scenarios/flow.mjs`)
- [x] Home, world map, blob closet, results, settings, pause screens at both sizes (`shots/screens/`, 2 review passes in §8.1; `node tools/shoot.mjs flow` drives them with keys and taps at both sizes)

### M5 — Worlds 2–5 and endless
- [x] Four more skies and tile palettes, with screenshot sets (`shots/skies/`: tunnel, bridge and thumbnail view per world, a lightning flash; level shots per world in `shots/w1all/w2_*…w5_*`; review log §7.4)
- [x] 32 more levels, all bot-proven (finish times 46.3–60.7 s, 3/3 golden drops each, replayed in Node and in the page with 0 falls: §7.4)
- [x] Endless mode from tested chunks, speeds up, best distance saved (§7.5: 24 chunks each cleared alone at both speeds, two 1500-row runs proven, 4 endless tests, page run through 3 worlds ending in a fall and the results screen)

### M6 — Finish
- [x] Sound effects and a music loop per world, toggles, audio starts after first input, muted during ads (§11.1: `src/game/audio.js`, levels measured with `node tools/shoot.mjs sound`: effects −10 to −25 dBFS peak, music −11.7 to −14.8; no audio context before input; master gain 0.007 and context suspended during an ad; 60 s sample in `sound-preview.wav`)
- [x] Portal adapter: stub + Poki + CrazyGames, tested with and without an SDK (§11.2: 6 Node tests with fake SDKs written from each portal's docs; `PORTAL=stub|poki|crazygames node tools/shoot.mjs portal --dist` runs each real build in the page with the SDK script answered by a fake: loading done once, start/stop alternate, 3 ads each muted with input and taps blocked, rewarded double drops 18 → 36, rewarded skip)
- [x] Touch controls, rotate-device screen (§11.3: `node tools/shoot.mjs touch`, real multi-touch events at 640×360 and 1100×720: rolling left pad, two fingers at once, Penguin-only duck, key press hides the buttons; upright 360×640 shows the turn screen and pauses; `shots/touch/`)
- [x] Performance numbers (F5), DPR cap, no per-frame garbage in hot loops (heap check) (§11.4: `node tools/shoot.mjs perf`; JS 0.1–0.3 ms per frame median, worst 1.6–7.6 ms, 14–18 draw calls; snapshots made garbage-free; the remaining 7–23 kB/frame is V8 number boxing, not objects, see §11.4; DPR capped at 1.5 on auto, 1 on low, 2 on high)
- [x] Saves survive corrupt data (test) (3 Node tests incl. 2000 random mutations of a real save; `node tools/shoot.mjs saves`: garbage in both copies → fresh save on reload, out-of-range values clamped, storage that refuses writes still plays and finishes a level)
- [x] Build under 3 MB; loads in a few seconds (`node tools/build.mjs`: 367 kB single file; built file reaches its first frame 86–168 ms after navigation on the local test server; plain build makes 0 outside requests)
- [x] Portal listing note (`LISTING.md`, thumbnail sources `shots/listing/`)
- [x] Every checklist above ticked with evidence

## 11. Milestone 6 notes

### 11.0 Chubby blobs (owner's request, Dec 20)
The owner asked for a chubby body with chubby arms and legs. Every blob's round body is now drawn 0.74–0.86 of its old size and 0.24 higher, standing on two thick legs with round feet (bottom still at the physics contact point, so nothing about play changes). Goob, Frog, Fox, Puffer and the Snail also get chubby arms with round hands; the Bat's wings and the Penguin's flippers are its arms; the Octopus keeps its eight arms as legs and the Snail keeps its gliding foot. Limbs are four extra shader parts that swing about hip and shoulder joints: on the ground the legs run in step with distance (one cycle per 2.2 units) and the arms swing against them; in the air the blob leaps with arms thrown up; falling into the void it flails; poses blend over about 0.1 s. Goob also got a small smile. Shots: `node tools/shoot.mjs closet8` (all 8 on the closet stage), `gait` (run and jump strip), `blobs`.

### 11.1 Sound
All sound is made in code with WebAudio (no files): a short synth voice per effect (land, pad boing, checkpoint, golden drop, fall, finish, menu tap) and a looping tune per world (menu plus Worlds 1–5) from a look-ahead scheduler, with a small reverb. Golden drops chime; plain drops are silent (the brief's sound list names landing, pads, checkpoints, falls and the finish). Volumes are the squared slider values. Muting has reasons (ad, hidden tab); while any holds, master gain goes to 0, and for ads and hidden tabs the audio context is suspended too. I cannot listen to the result; levels were measured offline and the spectrogram looked as expected.

### 11.2 Portal adapter
`src/game/portal.js` is the only place that touches a portal. It finds `PokiSDK` or `CrazyGames.SDK` only if the page loaded one; otherwise it is a stub with no ads. Calls follow the docs checked on Dec 20, 2026:
- Poki: `init()` (a failure, e.g. an ad blocker, still starts the game), `gameLoadingFinished()`, `gameplayStart/Stop()`, `commercialBreak(onStart)`, `rewardedBreak({size, onStart})` → reward only when it resolves `true`.
- CrazyGames v3: `init()`, `game.loadingStart/Stop()`, `game.gameplayStart/Stop()`, `ad.requestAd('midgame'|'rewarded', {adStarted, adFinished, adError})` → reward only on `adFinished`; sound muted only once `adStarted` fires.
- Every break stops gameplay first, blocks input (keys ignored, a cover takes taps), and always ends: on the SDK's answer, an error, or after 45 s with no answer. A second break while one runs is refused.
- Where ads go: a break may play when the player goes on from a results screen (next level, retry, endless again), never on a menu button. Rewarded ads are always the player's choice and carry a video icon: "drops ×2" on the results screen (shown only when doubling beats that level's best), and skip after 10 falls in the pause menu (free with no portal).
- Builds: `node tools/build.mjs` writes `dist/index.html` (plain), `dist/poki/index.html` and `dist/crazygames/index.html`; the portal files differ only by the SDK `<script>` tag.

### 11.3 Touch and screens
`src/game/touch.js`: a left pad with left and right halves (the thumb can roll between them), a jump button on the right, and a duck button only for Penguin. All are see-through, about 73 px (pad halves) and 100 px (jump) at 640×360, 117/159 px at 1100×720. They show after a touch (or at once on a touch-first device) and hide on a key press. An upright phone shows a turn-sideways picture (no text) and the round waits paused. The loading screen is a squishing Goob over a progress bar; it fades after the first frame is drawn.

### 11.4 Performance (F5)
`node tools/shoot.mjs perf`: 600 frames of logic + draw-call building on each world's busiest level and an endless run, on the bot path, drawing into a 96×64 canvas so the CPU-raster test browser does not hold the page up (draw calls and instance counts are the same at any size). Numbers without the heap profiler (it caused 13–46 s one-frame stalls of its own):

| Run | JS ms/frame median / 95% / worst | Draw calls | Instances | Triangles |
| --- | --- | --- | --- | --- |
| w1/8 | 0.2 / 0.3 / 2.4 | 16 | 1200 | 228k |
| w2/8 | 0.2 / 1.4 / 6.3 | 16 | 1438 | 238k |
| w3/8 | 0.2 / 0.3 / 1.6 | 17 | 1224 | 193k |
| w4/8 | 0.1 / 0.3 / 3.6 | 17 | 1769 | 298k |
| w5/8 | 0.1 / 0.4 / 7.6 | 16 | 1254 | 213k |
| endless | <0.1 / 0.2 / 2.8 | 14 | 1436 | 240k |

Garbage: the per-step render snapshot used to be a new object twice a frame; it is now two reused objects. Three-argument `Math.hypot` in hot code became `Math.sqrt`. With the V8 sampling heap profiler (counting objects freed by minor and major GCs), 6.6–22.8 kB per frame is still allocated; no array or object literals remain in the frame loop, and what is left shows up under float-heavy functions (`effectsBuild`, `simStep`), which is V8 boxing numbers when they cross calls or run in unoptimised code (`%GetOptimizationStatus` shows `simStep` still in baseline code). These die young; worst frames above include any collections. Heap in use stayed 2.5–3.9 MB. GPU time is not measured here (no GPU); real-device fps is still to be checked by the owner.

### 11.5 Owner's overhaul list (Dec 21)
What the owner asked for, and what was done:
- **Jump:** same height every time (no short hop), much higher and longer: gravity 15 up / 22 down, height 2.3 u, 1.01 s in the air (§3, §3.2). Frog's ability became "hang": gravity ÷1.3², take-off ÷1.3, so the same height lasts 30% longer and clears 7 rows. Pads 2.6 u with the old floaty gravity.
- **Levels re-cut for it:** every generated break got 1–2 more rows (max 5) and most step sideways (`shift=1|2`); `wear` holes run up to 5 rows. Square tunnels are gone (the validator refuses them in real levels; they became hexagons, square↔hex morphs became hex↔round12). World 1 level 1 and the menu level are octagons. Movers may cross faces in shapes of 6 faces or more. w4/4's single-lane beat path got a crumble lane beside it (the bot could not time the beats with 1 s jumps).
- **Blob animation:** no velocity stretch and no take-off kick; on each jump the blob rolls forward once over 80% of its air time (eased in and out), and lands upright; landing squash kept but smaller (spring damping 0.85).
- **Sections:** the checkpoint membrane, its burst and its sound are gone. Tiles shift hue across each section (accent hue rotated by section, luminance-matched, 22% mix), so each section reads as its own colour band without a gate.
- **Sound:** checkpoint sound removed; landing quieter; golden drop and finish chimes shorter. Seven tracks: bounce (menus), pop (W1), lo-fi (W2), dream (W3), house (W4), synthwave (W5) and **hype** (builds 16 bars, then drops at 128 bpm), played on each world's levels 4 and 8 and in endless.
- **Art:** per-world plain-tile textures (sprinkles, caustics, frost veins, citrus pores, circuit traces), a pale cracked crumble tile, a jelly blob material (wrap light, coloured shadow, back light, two speculars, rim, moving goo inside; hands and feet in an accent hue), sky showpieces (W1 candy planet, W2 ringed planet and moon, W3 shooting stars and milky band, W4 sun rays, W5 striped neon sun and grid).
- **UI:** Fredoka Bold (OFL, subset, inlined) at larger sizes; level buttons are goo blobs in 8 colours that wobble, with drips and glints; locked ones are grey; compact pause (one row) and settings (sliders, quality, done); quality icons are sparkles (low / auto / high = render detail); the erase-progress button is removed; screens fade and panels pop in; the closet ability icon is centred; tutorial arrows float above the floor.
- **Goo bodies (Dec 21, owner: "make the blob not just a big sphere", with the gel references):** each blob is now a head melted onto a pear-shaped body (ellipsoids joined by a smooth minimum and meshed by casting rays from inside: `gooTrunk` in `src/render/meshes.js`), with legs, two-part arms and big round fists in the accent colour. Faces, ears, beaks, wings, shells and tails from the old round bodies are moved onto the new head or body. Per blob: Frog squat and wide, Puffer a round belly with a small head, Penguin a tall egg, Bat a small body under a big head, Octopus a tall mantle, Snail a long foot with the head rising at the front. In the air the arms reach forward and the legs tuck through the roll. Drawn 1.3× bigger than the physics radius (Dec 22; 1.15× at first) so the slimmer body reads as well as the old ball from the chase camera. Arms hang on a spring (stiffness 170, damping 0.3) kicked by vertical acceleration, so landings and take-offs make them swing and settle. The eyes squint shut for 0.45 s after a bar bump and squint happily for 2.5 s at the finish.

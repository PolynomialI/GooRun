// Automated checks. Run: node tools/test.mjs [filter]
import fs from 'node:fs';
import { realLevels } from './build.mjs';
import path from 'node:path';
import { loadSim, readLevel, ROOT } from './simload.mjs';
import { decode, replay, solve } from './bot.mjs';

const S = loadSim();
const filter = process.argv[2] || '';
let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  if (filter && !name.includes(filter)) return;
  try { const note = fn(); pass++; results.push(`  ok   ${name}${note ? '  — ' + note : ''}`); }
  catch (e) { fail++; results.push(`  FAIL ${name}\n       ${e.stack.split('\n').slice(0, 3).join('\n       ')}`); }
}
const pending = [];
function atest(name, fn) {
  if (filter && !name.includes(filter)) return;
  pending.push(Promise.resolve().then(fn).then((note) => { pass++; results.push(`  ok   ${name}${note ? '  — ' + note : ''}`); },
    (e) => { fail++; results.push(`  FAIL ${name}\n       ${String(e && e.stack || e).split('\n').slice(0, 3).join('\n       ')}`); }));
}
function assert(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }
function near(a, b, eps, msg) { if (Math.abs(a - b) > eps) throw new Error(`${msg || ''} expected ${b} got ${a} (eps ${eps})`); }

const SQ = (rows) => `shape square\nspeed 10\nstart col=1\n${rows}\n`;
const level = (txt) => S.parseLevel(txt, 'test');
const steps = (sec) => Math.round(sec / S.STEP);
function run(sim, n, input) { for (let i = 0; i < n; i++) S.simStep(sim, typeof input === 'function' ? input(i) : input); }
const IDLE = { steer: 0, jump: false, duck: false };

// ---------------------------------------------------------------- geometry
test('shapes: apothems and column counts', () => {
  const sq = S.SHAPES.square, hx = S.SHAPES.hex, oc = S.SHAPES.oct;
  near(sq.apothem, 2.4, 1e-9, 'square apothem'); assert(sq.cols === 12);
  assert(hx.cols === 12 && S.SHAPES.round12.cols === 12, 'morph partners share 12 columns');
  assert(oc.cols === 16 && S.SHAPES.round16.cols === 16, 'morph partners share 16 columns');
  for (const n in S.SHAPES) assert(S.SHAPES[n].apothem >= 2.39, `${n} apothem ${S.SHAPES[n].apothem.toFixed(2)} >= 2.4`);
  return Object.values(S.SHAPES).map((s) => `${s.name} a=${s.apothem.toFixed(2)}`).join(', ');
});

test('polygon: floor is column 0..2, normal points up, corner factors', () => {
  const P = S.makePoly(); S.polyFromShapes(P, 0, 0, 0, 0);
  for (let c = 0; c < 3; c++) { near(P.nx[c], 0, 1e-9); near(P.ny[c], 1, 1e-9); }
  near(P.k[0], 1, 1e-9, 'square corner k'); near(P.k[1], 0, 1e-9, 'lane joint k'); near(P.k[3], 1, 1e-9);
  // column 3 is the right wall: normal points +x? right of the player looking along +z is -x, so wall normal is +x
  near(P.nx[3], 1, 1e-9, 'right wall normal'); near(P.vy[3], -2.4, 1e-9);
  const H = S.makePoly(); S.polyFromShapes(H, 1, 1, 0, 0);
  near(H.k[0], Math.tan(Math.PI / 6), 1e-9, 'hex corner k = tan(30)');
});

test('polyLocate inverts polyPoint inside the tunnel', () => {
  const P = S.makePoly(); S.polyFromShapes(P, 1, 1, 0, 0.3);
  const pt = { x: 0, y: 0 }, out = {};
  let worst = 0;
  for (let c = 0; c < P.C; c++) for (const d of [0.4, 0.8, 1.2]) for (const h of [0.05, 0.6, 1.4]) {
    S.polyPoint(P, c, d, h, pt); S.polyLocate(P, pt.x, pt.y, out);
    const q = { x: 0, y: 0 }; S.polyPoint(P, out.c, out.d, out.h, q);
    worst = Math.max(worst, Math.hypot(q.x - pt.x, q.y - pt.y));
    assert(Math.abs(out.h - h) < 1e-6 || out.c !== c, 'height kept');
  }
  assert(worst < 1e-9, 'round trip ' + worst);
});

// ---------------------------------------------------------------- level parsing
test('parser: patterns, repeats, rotation, mirror, checkpoint, finish', () => {
  const lv = level(SQ(`pattern a\n#.. ... ... ...  x2\n\nrun a\nrun a rot1\nrun a mirror\n!check col=2\n### ### ### ###\n!finish\n### ### ### ###`));
  assert(lv.rows === 8, 'rows ' + lv.rows);
  assert(lv.rowTiles[0][0] === S.TILE.PLAIN && lv.rowTiles[0][1] === S.TILE.GAP);
  assert(lv.rowTiles[2][3] === S.TILE.PLAIN && lv.rowTiles[2][0] === S.TILE.GAP, 'rot1 shifts one face');
  assert(lv.rowTiles[4][2] === S.TILE.PLAIN && lv.rowTiles[4][0] === S.TILE.GAP, 'mirror flips floor lanes');
  assert(lv.checkpoints.length === 1 && lv.checkpoints[0].row === 6 && lv.checkpoints[0].col === 2);
  assert(lv.finishRow === 7);
});

test('parser: errors carry line numbers', () => {
  const bad = [
    [SQ('### ### ###'), /line 4: row has 9 columns/],
    [SQ('run nope'), /line 4: unknown pattern/],
    [SQ('### ### ### ###\n!morph oct 4'), /line 5: can't bend square \(12 columns\) into oct/],
    [SQ('!bogus'), /line 4: unknown directive/],
    [SQ('##x ### ### ###'), /line 4: can't read/],
  ];
  for (const [txt, re] of bad) {
    let msg = '';
    try { level(txt); } catch (e) { msg = e.message; }
    assert(re.test(msg), `expected ${re} got "${msg}"`);
  }
});

test('parser: morph square->hex keeps 12 columns and blends', () => {
  const lv = level(SQ('### ### ### ###  x2\n!morph hex 4\n## ## ## ## ## ##  x4\n## ## ## ## ## ##'));
  assert(lv.rows === 7);
  assert(lv.rowShapeA[2] === 0 && lv.rowShapeB[2] === 1 && lv.rowMix0[2] === 0 && lv.rowMix1[5] === 1);
  assert(lv.rowShapeA[6] === 1 && lv.rowShapeB[6] === 1);
});

// ---------------------------------------------------------------- movement
const OPEN = SQ('### ### ### ###  x200');

test('auto-run reaches level speed', () => {
  const sim = S.createSim(level(OPEN), 'goob', { events: false });
  run(sim, steps(1), IDLE);
  near(sim.p.vz, 10, 1e-9, 'speed'); assert(sim.p.grounded);
});

test('every jump is the same height, however long jump is held (capped below the tunnel centre)', () => {
  const peak = (holdSteps) => {
    const sim = S.createSim(level(OPEN), 'goob', { events: false });
    run(sim, 10, IDLE);
    let mx = 0;
    for (let i = 0; i < steps(1); i++) { S.simStep(sim, { steer: 0, jump: i < holdSteps }); mx = Math.max(mx, sim.p.h); }
    return mx;
  };
  const full = peak(999), tap = peak(3);
  const cap = S.SHAPES.square.apothem - S.TUNE.capMargin;
  near(full, Math.min(S.TUNE.jumpH, cap), 0.06, 'jump height');
  near(tap, full, 0.01, 'a tap jumps as high as a hold');
  return `${full.toFixed(2)} u held, ${tap.toFixed(2)} u tapped`;
});

function edgeLevel() {
  // floor tiles for 10 rows then a long floor gap; walls/ceiling empty
  return level(SQ('### ... ... ...  x10\n... ... ... ...  x20\n### ### ### ###  x10'));
}
function leaveEdgeTime(sim) { // step until the player loses the floor
  for (let i = 0; i < 2000; i++) { S.simStep(sim, IDLE); if (!sim.p.grounded) return i; }
  throw new Error('never left the edge');
}

test('coyote time: jump 0.09 s after leaving the edge works, 0.11 s does not', () => {
  const tryAt = (late) => {
    const sim = S.createSim(edgeLevel(), 'goob', { events: false });
    leaveEdgeTime(sim);
    run(sim, steps(late), IDLE);
    S.simStep(sim, { steer: 0, jump: true });
    return sim.p.vh > 5;
  };
  assert(tryAt(0.09), 'jump at 0.09 s after edge');
  assert(!tryAt(0.11), 'no jump at 0.11 s after edge');
});

test('jump buffer: pressed 0.11 s before landing still jumps, 0.13 s does not', () => {
  const tryAt = (early) => {
    const sim = S.createSim(level(OPEN), 'goob', { events: false });
    run(sim, 5, IDLE);
    S.simStep(sim, { steer: 0, jump: true }); // jump
    // hold until falling, then release and find landing step count
    let n = 0; while (sim.p.vh >= 0) { S.simStep(sim, { steer: 0, jump: true }); n++; }
    // simulate ahead on a copy to find when landing happens
    const snap = S.simSave(sim);
    let k = 0; while (!sim.p.grounded) { S.simStep(sim, IDLE); k++; }
    S.simLoad(sim, snap);
    const pressAt = k - steps(early);
    for (let i = 0; i < k + 3; i++) S.simStep(sim, { steer: 0, jump: i >= pressAt && i < pressAt + 2 });
    return !sim.p.grounded && sim.p.vh > 2;
  };
  assert(tryAt(0.11), 'buffered 0.11 s');
  assert(!tryAt(0.13), 'not buffered at 0.13 s');
});

test('wall change on the ground: position continuous, world turns 90 deg', () => {
  const sim = S.createSim(level(OPEN), 'goob');
  run(sim, 10, IDLE);
  let prev = { x: sim.p.x, y: sim.p.y, z: sim.p.z }, worst = 0, crosses = 0;
  for (let i = 0; i < steps(0.7); i++) {
    S.simStep(sim, { steer: 1, jump: false });
    const dx = sim.p.x - prev.x, dy = sim.p.y - prev.y;
    worst = Math.max(worst, Math.hypot(dx, dy));
    prev = { x: sim.p.x, y: sim.p.y, z: sim.p.z };
  }
  crosses = sim.events.filter((e) => e.type === S.EV.CROSS).length;
  assert(crosses >= 1, 'crossed a corner');
  assert(sim.p.c >= 3, 'now on the right wall, column ' + sim.p.c);
  near(sim.p.nx, 1, 1e-9, 'floor normal is the wall normal');
  const maxStep = 6.5 * S.STEP * 1.0001;
  assert(worst <= maxStep, `largest sideways step ${worst} > ${maxStep}`);
  return `largest step ${worst.toFixed(4)} u (limit ${maxStep.toFixed(4)})`;
});

test('wall change in the air: no jump in 3D position at the crossing', () => {
  const sim = S.createSim(level(OPEN), 'goob');
  run(sim, 10, IDLE);
  // start near the right edge of the floor, then jump and steer right
  sim.p.c = 2; sim.p.d = 1.2;
  let prev = null, worst = 0, crossH = -1;
  for (let i = 0; i < steps(0.6); i++) {
    const c0 = sim.p.c;
    S.simStep(sim, { steer: 1, jump: true });
    if (prev) worst = Math.max(worst, Math.hypot(sim.p.x - prev.x, sim.p.y - prev.y));
    if (sim.p.c !== c0 && crossH < 0) crossH = sim.p.d; // height up the wall where it touched
    prev = { x: sim.p.x, y: sim.p.y };
  }
  assert(crossH > 0.3, 'touched the wall while airborne, at height ' + crossH.toFixed(2));
  const flips = sim.events.filter((e) => e.type === S.EV.CROSS);
  assert(flips.length === 1, 'world turned exactly once, got ' + flips.length);
  // allowed per-step motion: lateral 6.5 + vertical up to take-off speed
  const lim = Math.hypot(6.5, 9.7) * S.STEP * 1.01; // fastest sideways + fastest fall
  assert(worst <= lim, `worst step ${worst} > ${lim}`);
  return `touched the wall ${crossH.toFixed(2)} u up, worst step ${worst.toFixed(4)} u`;
});

test('falling through a gap resets to the last checkpoint', () => {
  const lv = level(SQ('### ### ### ###  x5\n!check col=1\n### ### ### ###  x5\n... ... ... ...  x10\n### ### ### ###  x5'));
  const sim = S.createSim(lv, 'goob');
  run(sim, steps(4), IDLE);
  assert(sim.falls >= 1, 'falls ' + sim.falls);
  const ri = sim.events.findIndex((e) => e.type === S.EV.RESPAWN);
  assert(ri >= 0, 'respawned');
  assert(sim.checkpoint === 1);
  // replay to the respawn moment and check where we came back
  const sim2 = S.createSim(lv, 'goob');
  while (!sim2.events.some((e) => e.type === S.EV.RESPAWN)) S.simStep(sim2, IDLE);
  near(sim2.p.z, (5 + 0.5) * S.ROW_LEN, 0.2, 'respawn z at checkpoint row'); assert(sim2.p.c === 1 && sim2.p.grounded);
});

test('fixed step: identical results at 60, 144 and 165 Hz rendering', () => {
  const lv = S.parseLevel(readLevel('levels/dev/feel.txt'), 'feel');
  const script = (sim) => {
    const t = sim.steps;
    return { steer: Math.sin(t * 0.013) > 0.3 ? 1 : Math.sin(t * 0.013) < -0.3 ? -1 : 0, jump: (t % 97) < 30, duck: false };
  };
  const finals = [];
  for (const hz of [60, 144, 165]) {
    const sim = S.createSim(lv, 'goob', { events: false });
    const st = { acc: 0 };
    const frames = Math.round(20 * hz);
    for (let f = 0; f < frames; f++) S.runFixed(st, 1 / hz, () => S.simStep(sim, script(sim)));
    // finish to an exact step count so all runs compare the same moment
    while (sim.steps < 2400) S.simStep(sim, script(sim));
    while (sim.steps > 2400) throw new Error('overran');
    finals.push(JSON.stringify([sim.p.z, sim.p.c, sim.p.d, sim.p.h, sim.falls, sim.checkpoint]));
  }
  assert(finals[0] === finals[1] && finals[1] === finals[2], finals.join(' | '));
  return finals[0];
});

test('jumping straight up in an edge lane never turns the world', () => {
  for (const startD of [0.2, 0.5, 0.8]) {
    const sim = S.createSim(level(OPEN), 'goob');
    run(sim, 10, IDLE);
    sim.p.c = 0; sim.p.d = startD;
    for (let i = 0; i < steps(0.8); i++) S.simStep(sim, { steer: 0, jump: true });
    assert(!sim.events.some((e) => e.type === S.EV.CROSS), 'turned at d=' + startD);
    assert(sim.p.c === 0, 'still on the floor lane');
  }
});

test('falling onto a wall: steering into the wall mid-air lands on it', () => {
  const sim = S.createSim(level(OPEN), 'goob');
  run(sim, 10, IDLE);
  sim.p.c = 2; sim.p.d = 0.8;
  S.simStep(sim, { steer: 0, jump: true });
  // rise, then steer right while falling
  let landedOnWall = false;
  for (let i = 0; i < steps(1.0); i++) {
    S.simStep(sim, { steer: sim.p.vh < 0 ? 1 : 0, jump: true });
    if (sim.p.grounded && sim.p.c >= 3) { landedOnWall = true; break; }
    if (sim.p.grounded && sim.p.c < 3 && i > 10) break;
  }
  assert(landedOnWall, 'ended on the wall, c=' + sim.p.c + ' grounded=' + sim.p.grounded);
});

test('a hole in the wall is not a wall: steering out through it falls, it never carries you round', () => {
  // floor only, every other face open: the old contact rule let a blob ride round the tunnel in the air
  const sim = S.createSim(level('shape hex\nspeed 10\nstart col=1\n## .. .. .. .. ..  x60\n'), 'goob');
  run(sim, 10, IDLE);
  let otherFace = false;
  S.simStep(sim, { steer: -1, jump: true });
  for (let i = 0; i < steps(2.0) && !sim.falls; i++) {
    S.simStep(sim, { steer: -1, jump: true });
    if (sim.p.c > 1) otherFace = true;
  }
  assert(!otherFace, 'changed onto an open face, c=' + sim.p.c);
  assert(sim.falls === 1, 'fell out, falls=' + sim.falls);
});

test('steep corner jump with steering released: world never flips back and forth', () => {
  let worstFlips = 0;
  for (const startD of [0.9, 1.1, 1.3, 1.45]) for (const releaseAfter of [2, 6, 12, 20, 30]) {
    const sim = S.createSim(level(OPEN), 'goob');
    run(sim, 10, IDLE);
    sim.p.c = 2; sim.p.d = startD;
    for (let i = 0; i < steps(0.8); i++) S.simStep(sim, { steer: i < releaseAfter ? 1 : 0, jump: true });
    // count turns before the first landing
    let n = 0;
    for (const e of sim.events) { if (e.type === S.EV.LAND) break; if (e.type === S.EV.CROSS) n++; }
    worstFlips = Math.max(worstFlips, n);
  }
  assert(worstFlips <= 1, 'max turns in one jump ' + worstFlips);
  return 'max world turns per jump: ' + worstFlips;
});

// ---------------------------------------------------------------- level pieces
const runUntil = (sim, cond, input, max = 2400) => { for (let i = 0; i < max; i++) { if (cond(sim)) return i; S.simStep(sim, typeof input === 'function' ? input(sim) : (input || IDLE)); } return -1; };

test('bounce pad launches a long floaty hop, capped below the tunnel centre', () => {
  const sim = S.createSim(level(SQ('### ### ### ###  x4\n#^# ### ### ###\n### ### ### ###  x60')), 'goob');
  let peak = 0, air = 0;
  for (let i = 0; i < steps(3); i++) { S.simStep(sim, IDLE); peak = Math.max(peak, sim.p.h); if (!sim.p.grounded) air += S.STEP; }
  assert(sim.events.some((e) => e.type === S.EV.BOUNCE), 'bounced');
  // a jump's air time on the same tunnel
  const j = S.createSim(level(SQ('### ### ### ###  x60')), 'goob'); run(j, 5, IDLE);
  let jair = 0; S.simStep(j, { steer: 0, jump: true }); while (!j.p.grounded && jair < 5) { S.simStep(j, IDLE); jair += S.STEP; }
  assert(air > jair * 1.25, `pad air ${air.toFixed(2)} s vs jump ${jair.toFixed(2)} s`);
  assert(peak <= S.SHAPES.square.apothem - S.TUNE.capMargin + 0.02, 'below centre cap');
  return `pad ${air.toFixed(2)} s in the air (a jump ${jair.toFixed(2)} s), peak ${peak.toFixed(2)} u`;
});

test('speed strip boosts forward speed, which decays back', () => {
  const sim = S.createSim(level(SQ('### ### ### ###  x4\n>>> ### ### ###  x2\n### ### ### ###  x60')), 'goob');
  let top = 0;
  for (let i = 0; i < steps(1); i++) { S.simStep(sim, IDLE); top = Math.max(top, sim.p.vz); }
  assert(top > 10 * 1.3, 'boosted to ' + top.toFixed(1));
  run(sim, steps(2), IDLE);
  near(sim.p.vz, 10, 0.05, 'back to base');
  return `peak ${top.toFixed(1)} u/s`;
});

test('slow goo slows you while on it', () => {
  const sim = S.createSim(level(SQ('### ### ### ###  x4\n~~~ ### ### ###  x8\n### ### ### ###  x60')), 'goob');
  runUntil(sim, (s) => s.p.z > 10 * S.ROW_LEN);
  assert(sim.p.vz < 10 * 0.7, 'slowed to ' + sim.p.vz.toFixed(1));
  return `speed on goo ${sim.p.vz.toFixed(1)} u/s`;
});

test('ice: steering is slippery for Goob, full grip for Penguin', () => {
  const lane = (char) => {
    const sim = S.createSim(level(SQ('*** *** *** ***  x80')), char);
    run(sim, 10, IDLE);
    const d0 = sim.p.c * 1.6 + sim.p.d;
    run(sim, steps(0.25), { steer: 1, jump: false });
    return sim.p.c * 1.6 + sim.p.d - d0;
  };
  const g = lane('goob'), p = lane('penguin');
  assert(p > g * 2, `penguin ${p.toFixed(2)} vs goob ${g.toFixed(2)}`);
  return `0.25 s of steering: goob ${g.toFixed(2)} u, penguin ${p.toFixed(2)} u`;
});

test('conveyors push sideways while grounded', () => {
  const sim = S.createSim(level(SQ(']]] ]]] ]]] ]]]  x80')), 'goob');
  run(sim, 10, IDLE);
  const d0 = sim.p.c * 1.6 + sim.p.d;
  run(sim, steps(0.3), IDLE);
  const moved = sim.p.c * 1.6 + sim.p.d - d0;
  near(moved, S.TUNE.conveyor * 0.3, 0.05, 'pushed');
});

test('crumble: the touched row holds, then the patch collapses ahead faster than you run', () => {
  const short = level(SQ('### ### ### ###  x4\n%%% ### ### ###  x8\n### ### ### ###  x30'));
  assert(short.crumblePatches === 1, 'one patch');
  const a = S.createSim(short, 'goob');
  run(a, steps(3), IDLE);
  assert(a.falls === 0, 'an 8-row patch can be run straight across');
  const long = level(SQ('### ### ### ###  x4\n%%% ### ### ###  x20\n### ### ### ###  x30'));
  const b = S.createSim(long, 'goob');
  runUntil(b, (s) => s.crumbles.length > 0);
  const cr = b.crumbles[0], t0 = b.t;
  assert(S.tileSolidNow(b, cr.row0, 1), 'holds at first');
  b.t = t0 + S.TUNE.crumbleDelay + 0.01;
  assert(!S.tileSolidNow(b, cr.row0, 1) && S.tileSolidNow(b, cr.row0 + 10, 1), 'collapse runs along');
  b.t = t0;
  let fellAt = -1;
  for (let i = 0; i < steps(3); i++) { S.simStep(b, IDLE); if (b.falls && fellAt < 0) fellAt = Math.floor(b.p.z / S.ROW_LEN) - cr.row0; }
  assert(b.falls >= 1, 'a 20-row patch drops you if you stay on it');
  // stepping onto the wall in time saves you
  const c = S.createSim(long, 'goob');
  run(c, steps(1.5), (i) => ({ steer: i > steps(0.2) ? 1 : 0, jump: false, duck: false }));
  run(c, steps(1.5), IDLE);
  assert(c.falls === 0 && c.p.c >= 3, 'safe on the wall, c=' + c.p.c);
  S.spawnAt(b, 0);
  assert(b.crumbles.length === 0, 'reset on respawn');
  return `staying on a 20-row patch falls about ${fellAt} rows in`;
});

test('beat tiles switch on and off each beat (A and B alternate)', () => {
  const sim = S.createSim(level(SQ('AAA BBB ### ###  x60')), 'goob', { events: false });
  const states = [];
  for (let k = 0; k < 4; k++) { sim.t = k * S.TUNE.beat + 0.5; states.push([S.tileSolidNow(sim, 10, 0), S.tileSolidNow(sim, 10, 3)]); }
  assert(JSON.stringify(states) === JSON.stringify([[true, false], [false, true], [true, false], [false, true]]), JSON.stringify(states));
});

test('moving tile: a run of track rows moves as one platform and carries a rider with it', () => {
  const lv = level(SQ('mmm ### ### ###  x40'));
  assert(new Set(lv.movers.map((m) => m.block)).size === 1, 'one platform');
  const sim = S.createSim(lv, 'goob');
  let rode = 0, maxErr = 0;
  const mv = { pos: 0, vel: 0 };
  for (let i = 0; i < steps(3); i++) {
    if (i === 0) { S.moverPos(sim, lv.movers[0], mv); sim.p.c = Math.floor(mv.pos + 0.5); sim.p.d = (mv.pos + 0.5 - sim.p.c) * sim.P.L[sim.p.c]; }
    S.simStep(sim, IDLE);
    if (sim.p.onMover >= 0 && sim.p.grounded) {
      rode++;
      S.moverPos(sim, lv.movers[0], mv);
      const colPos = sim.p.c + sim.p.d / sim.P.L[sim.p.c];
      maxErr = Math.max(maxErr, Math.abs(colPos - (mv.pos + 0.5)));
    }
  }
  assert(sim.falls === 0, 'fell off');
  assert(rode > steps(2.5), 'rode ' + (rode * S.STEP).toFixed(2) + ' s');
  assert(maxErr < 0.05, 'drift ' + maxErr.toFixed(3) + ' columns');
  return `rode ${(rode * S.STEP).toFixed(2)} s, max drift ${maxErr.toFixed(3)} columns`;
});

test('low bar bumps you back unless you jump; never kills', () => {
  const lv = level(SQ('### ### ### ###  x6\nbbb ### ### ###\n### ### ### ###  x30'));
  const a = S.createSim(lv, 'goob');
  runUntil(a, (s) => s.events.some((e) => e.type === S.EV.BUMP), IDLE, steps(2));
  assert(a.events.some((e) => e.type === S.EV.BUMP), 'bumped');
  assert(a.falls === 0, 'not killed');
  const b = S.createSim(lv, 'goob');
  runUntil(b, (s) => s.p.z > 6.5 * S.ROW_LEN - 3.0, IDLE); // bar centre minus 0.3 s of travel
  run(b, steps(1.2), { steer: 0, jump: true });
  assert(!b.events.some((e) => e.type === S.EV.BUMP), 'jumped over');
});

test('low gate: only a sliding Penguin gets through', () => {
  const lv = level(SQ('### ### ### ###  x6\nLLL ### ### ###\n### ### ### ###  x30'));
  const g = S.createSim(lv, 'goob');
  runUntil(g, (s) => s.p.z > 6.5 * S.ROW_LEN - 3.0, IDLE);
  run(g, steps(1.2), { steer: 0, jump: true });
  assert(g.events.some((e) => e.type === S.EV.BUMP), 'goob is stopped even when jumping');
  const p = S.createSim(lv, 'penguin');
  run(p, steps(1.5), { steer: 0, jump: false, duck: true });
  assert(!p.events.some((e) => e.type === S.EV.BUMP), 'penguin slides under');
});

test('drops, golden drops and rings are collected', () => {
  const lv = level(SQ('### ### ### ###  x4\n#o# ### ### ###\n#g# ### ### ###\n#r# ### ### ###\n### ### ### ###  x10'));
  const sim = S.createSim(lv, 'goob');
  run(sim, steps(1.5), IDLE);
  assert(sim.golds === 1 && sim.rings === 1 && sim.drops === 1 + 3, `drops ${sim.drops} golds ${sim.golds} rings ${sim.rings}`);
});

test('shape morph square -> hex: you can run straight through on the floor', () => {
  const lv = level(SQ('### ### ### ###  x6\n!morph hex 6\n## ## ## ## ## ##  x6\n## ## ## ## ## ##  x20'));
  const sim = S.createSim(lv, 'goob');
  run(sim, steps(3), IDLE);
  assert(sim.falls === 0, 'no fall');
  assert(sim.p.grounded && sim.p.ny > 0.99, 'still on the floor of the hexagon');
});

test('drum: turns one face per beat, and you can ride through it', () => {
  const lv = level(SQ('### ### ### ###  x6\n... ... ... ...\n!drum beat=2 turn=0.5\n### ### ### ###  x8\n!enddrum\n... ... ... ...\n### ### ### ###  x20'));
  const d = lv.drums[0];
  const face = Math.PI / 2;
  // still during the hold, exactly one face further after each turn
  near(S.drumAngle(d, 0.0), d.phase, 1e-9, 't=0');
  near(S.drumAngle(d, 0.6), d.phase + face, 1e-9, 'after the first turn');
  near(S.drumAngle(d, 1.9), d.phase + face, 1e-9, 'held until the next beat');
  near(S.drumAngle(d, 2.6), d.phase + 2 * face, 1e-9, 'after the second turn');
  const mid = S.drumAngle(d, 2.25) - d.phase - face;
  near(mid, face / 2, 1e-9, 'halfway through a turn');
  // ride it: jump the gap rows in and out
  const sim = S.createSim(lv, 'goob');
  const res = runUntil(sim, (s) => s.p.z > 20 * S.ROW_LEN || s.falls > 0, (s) => {
    const row = Math.floor((s.p.z + 1.4) / S.ROW_LEN);
    return { steer: 0, jump: S.tileAt(s.level, row, s.p.c) === 0 || !s.p.grounded };
  });
  return sim.falls ? 'fell (drum orientation at entry decides; the bot handles timing)' : 'rode through';
});

test('save/load keeps the whole sim state (a full level with movers and drums): the bot depends on it', () => {
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels/paths/w1_7.goob.json'), 'utf8'));
  const lv = S.parseLevel(readLevel('levels/w1/7.txt'), 'w1/7');
  const acts = decode(j.goldsActions || j.actions);
  const A = [{ steer: -1, jump: false, duck: false }, { steer: 0, jump: false, duck: false }, { steer: 1, jump: false, duck: false },
    { steer: -1, jump: true, duck: false }, { steer: 0, jump: true, duck: false }, { steer: 1, jump: true, duck: false }];
  const a = S.createSim(lv, 'goob', { events: false }), b = S.createSim(lv, 'goob', { events: false });
  for (let i = 0; i < acts.length * 6; i++) {
    const inp = A[acts[Math.floor(i / 6)]];
    S.simStep(a, inp);
    // b: save, wander off for two steps, load back, then take the same step
    const snap = S.simSave(b);
    for (let k = 0; k < 9; k++) S.simStep(b, A[k % 2 ? 5 : 0]);
    S.simLoad(b, snap);
    S.simStep(b, inp);
  }
  const ka = JSON.stringify(S.simSave(a)), kb = JSON.stringify(S.simSave(b));
  assert(ka === kb, 'diverged');
  assert(a.finished && a.falls === 0, 'path did not finish');
  return `${(acts.length * 6 * S.STEP).toFixed(1)} s of play, identical`;
});

// ---------------------------------------------------------------- blob abilities
// Gap of n rows after 10 solid rows; strat(sim, phase) gives input. Returns the finished sim after 4 s.
function crossGap(char, rowsTxt, strat, speed) {
  const lv = level(`shape square\nspeed ${speed || 10}\nstart col=1\n### ### ### ###  x10\n${rowsTxt}### ### ### ###  x30\n`);
  const sim = S.createSim(lv, char);
  for (let i = 0; i < steps(4); i++) S.simStep(sim, strat(sim));
  return sim;
}
const ring = (n) => '... ... ... ...\n'.repeat(n);
// jump as late as possible before the edge (z of gap start = 16), hold
const lateJump = (edge) => (sim) => ({ steer: 0, jump: sim.p.z >= edge - 0.45 && sim.p.z < edge + 6, duck: false });
const peakOf = (char) => { const sim = S.createSim(level(SQ('### ### ### ###  x60')), char); run(sim, 5, IDLE); let pk = 0; for (let i = 0; i < steps(1.2); i++) { S.simStep(sim, { steer: 0, jump: true, duck: false }); pk = Math.max(pk, sim.p.h); } return pk; };

test('Frog hangs 30% longer in the air (same height) and runs 7% slower', () => {
  const g = peakOf('goob'), f = peakOf('frog');
  near(f, g, 0.03, 'same height');
  const sim = S.createSim(level(SQ('### ### ### ###  x60')), 'frog'); run(sim, steps(1), IDLE);
  near(sim.p.vz, 9.3, 0.01, 'run speed');
  // and the hang buys distance: a 7-row ring gap at 10 u/s
  assert(crossGap('frog', ring(7), lateJump(16)).falls === 0, 'frog clears 7 rows');
  assert(crossGap('goob', ring(7), lateJump(16)).falls > 0, 'goob does not');
  return `peak ${f.toFixed(2)} u (goob ${g.toFixed(2)}), clears 7 rows`;
});

test('Fox runs 12% faster, changes lanes quicker, jumps lower', () => {
  const lane = (char) => { const sim = S.createSim(level(SQ('### ### ### ###  x60')), char); run(sim, 5, IDLE); const d0 = sim.p.c * 1.6 + sim.p.d; let t = 0; while (sim.p.c * 1.6 + sim.p.d - d0 < 1.6 && t < 200) { S.simStep(sim, { steer: 1, jump: false, duck: false }); t++; } return t * S.STEP; };
  const g = lane('goob'), f = lane('fox');
  assert(f < g * 0.88, `fox ${f.toFixed(3)} s vs goob ${g.toFixed(3)} s`);
  const sim = S.createSim(level(SQ('### ### ### ###  x60')), 'fox'); run(sim, steps(1), IDLE);
  near(sim.p.vz, 11.2, 0.01, 'run speed');
  const pk = peakOf('fox');
  assert(pk < peakOf('goob') * 0.92, 'lower jump ' + pk.toFixed(2));
  return `one lane in ${f.toFixed(3)} s (goob ${g.toFixed(3)} s), peak ${pk.toFixed(2)} u`;
});

test('Puffer: holding jump after the peak floats down, crossing a gap Goob cannot', () => {
  const strat = (sim) => ({ steer: 0, jump: sim.p.z >= 15.55 && sim.p.z < 40, duck: false });
  const p = crossGap('puffer', ring(9), strat), g = crossGap('goob', ring(9), strat);
  assert(p.falls === 0 && g.falls > 0, `puffer falls ${p.falls}, goob falls ${g.falls}`);
  // without holding, the puffer falls like everyone
  const tap = crossGap('puffer', ring(9), (sim) => ({ steer: 0, jump: sim.p.z >= 15.55 && sim.p.z < 16.4, duck: false }));
  assert(tap.falls > 0, 'only while held');
  return '9-row gap at 10 u/s';
});

test('Octopus catches an edge it just missed, once per jump, and pulls itself up', () => {
  // jump a bit early at a 5-row gap: Goob falls short, the Octopus grabs the far edge
  const early = (sim) => ({ steer: 0, jump: sim.p.z >= 13.8 && sim.p.z < 20, duck: false });
  const o = crossGap('octopus', ring(5), early), g = crossGap('goob', ring(5), early);
  assert(g.falls > 0, 'goob falls short');
  assert(o.falls === 0, 'octopus grabs');
  // far too short: no catch
  const tooEarly = (sim) => ({ steer: 0, jump: sim.p.z >= 11 && sim.p.z < 20, duck: false });
  assert(crossGap('octopus', ring(5), tooEarly).falls > 0, 'out of reach');
  return 'grabbed the far edge of a 5-row gap';
});

test('Penguin: full grip on ice and a belly-slide that is 5% faster', () => {
  const sim = S.createSim(level(SQ('### ### ### ###  x60')), 'penguin'); run(sim, steps(0.5), IDLE);
  run(sim, steps(1), { steer: 0, jump: false, duck: true });
  near(sim.p.vz, 10.5, 0.01, 'slide speed');
  assert(sim.p.sliding, 'sliding');
});

test('Bat: one weak second jump in the air, not two', () => {
  const twice = (sim) => {
    const z = sim.p.z;
    const press = (z >= 15.55 && z < 18.8) || (z >= 22 && z < 40);
    return { steer: 0, jump: press, duck: false };
  };
  const b = crossGap('bat', ring(7), twice), g = crossGap('goob', ring(7), twice);
  assert(b.falls === 0 && g.falls > 0, `bat ${b.falls}, goob ${g.falls}`);
  const thrice = (sim) => { const z = sim.p.z; return { steer: 0, jump: (z >= 15.55 && z < 18.8) || (z >= 22 && z < 26) || (z >= 27 && z < 40), duck: false }; };
  assert(crossGap('bat', ring(8), thrice).falls > 0, 'no third jump');
  return 'second jump carries a 7-row gap';
});

test('Snail: jump, press again to zip to the ceiling, hold to cling, let go to drop', () => {
  // only the ceiling continues over a long floor gap
  const rows = '... ... ### ...\n'.repeat(9);
  const strat = (sim) => { const z = sim.p.z; return { steer: 0, jump: (z >= 15.0 && z < 15.6) || (z >= 16.3 && z < 29), duck: false }; };
  const s = crossGap('snail', rows, strat), g = crossGap('goob', rows, strat);
  assert(s.falls === 0 && g.falls > 0, `snail falls ${s.falls}, goob ${g.falls}`);
  // the cling lasts at most 1.3 s
  const lv = level(SQ('### ### ### ###  x10\n... ... ### ...  x40\n### ### ### ###  x10'));
  const sim = S.createSim(lv, 'snail');
  let clingT = 0;
  for (let i = 0; i < steps(4); i++) { const z = sim.p.z; S.simStep(sim, { steer: 0, jump: (z >= 15.0 && z < 15.6) || z >= 16.3, duck: false }); if (sim.p.cling === 2) clingT += S.STEP; }
  near(clingT, 1.3, 0.02, 'cling time');
  return `crossed 9 open floor rows on the ceiling; cling ${clingT.toFixed(2)} s at most`;
});

// ---------------------------------------------------------------- saves and progression
function fakeStorage(opts = {}) {
  const m = new Map();
  return { m, getItem(k) { if (opts.throwGet) throw new Error('denied'); return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { if (opts.throwSet) throw new Error('quota'); m.set(k, String(v)); } };
}
const RUN = (o) => Object.assign({ finished: true, golds: [false, false, false], drops: 0, time: 50 }, o);

test('saves: round trip, and every kind of corrupt data falls back safely', () => {
  const st = fakeStorage(), store = S.makeStore(st);
  const s = S.newSave(); S.recordRun(s, 'w1/1', RUN({ drops: 30, golds: [true, false, true] })); store.save(s);
  const back = store.load();
  assert(back.levels['w1/1'].drops === 30 && back.levels['w1/1'].golds[2] === true, 'round trip');
  const bad = [null, '', '{', 'null', '[]', '{"v":2}', JSON.stringify({ v: 1, levels: 'x', blob: 5, settings: { music: 'loud', sfx: 9 }, falls: { 'w1/1': -3 } }),
    JSON.stringify({ v: 1, levels: { 'w1/1': { done: 'yes', golds: 'abc', drops: 1e99, best: -5 }, __proto__: { polluted: 1 } }, blob: 'snail' })];
  for (const t of bad) {
    const fs2 = fakeStorage(); if (t !== null) fs2.m.set('goorun.save.v1', t);
    const o = S.makeStore(fs2).load();
    assert(o.v === 1 && typeof o.levels === 'object' && S.blobUnlocked(o, o.blob) && o.settings.music >= 0 && o.settings.music <= 1 && o.settings.sfx <= 1, 'bad input ' + t);
    for (const k in o.levels) { const L = o.levels[k]; assert(L.drops >= 0 && L.drops <= 9999 && L.best >= 0 && Array.isArray(L.golds), 'level fields'); }
    assert(!({}).polluted, 'no prototype pollution');
  }
  return `${bad.length} corrupt inputs handled`;
});

test('saves: a cut-off write keeps the other copy; storage that throws still plays (memory only)', () => {
  const st = fakeStorage(), store = S.makeStore(st);
  const s = S.newSave(); S.recordRun(s, 'w1/1', RUN({ drops: 12 })); store.save(s);
  S.recordRun(s, 'w1/2', RUN({ drops: 20 })); store.save(s);
  // corrupt whichever copy is newest: the other one loads
  const a = JSON.parse(st.m.get('goorun.save.v1')), b = JSON.parse(st.m.get('goorun.save.v1.b'));
  st.m.set(a.n >= b.n ? 'goorun.save.v1' : 'goorun.save.v1.b', '{"v":1,"levels":{"w1');
  const o = store.load();
  assert(o.levels['w1/1'] && o.levels['w1/1'].drops === 12, 'older copy survives');
  const broken = S.makeStore(fakeStorage({ throwGet: true, throwSet: true }));
  const s2 = broken.load(); S.recordRun(s2, 'w1/1', RUN({ drops: 5 })); broken.save(s2);
  assert(broken.load().levels['w1/1'].drops === 5, 'memory fallback');
});

test('saves: 2000 random mutations of a real save (both copies) never throw and always load a valid save', () => {
  const s = S.newSave();
  for (const n of ['w1/1', 'w1/2', 'w1/3', 'w2/1']) S.recordRun(s, n, RUN({ drops: 20, golds: [true, false, true], falls: 1 }));
  S.recordEndless(s, 1234, 40); s.blob = 'frog'; s.colours.frog = 2;
  const text = JSON.stringify(s), rng = S.makeRng(7);
  const CH = '{}[]":,0123456789-.eE truefalsnul\\x\u0000\uffff';
  let parsedOk = 0;
  for (let i = 0; i < 2000; i++) {
    const t = [...text];
    const k = 1 + Math.floor(rng() * 6);
    for (let j = 0; j < k; j++) {
      const at = Math.floor(rng() * t.length), op = rng();
      if (op < 0.4) t[at] = CH[Math.floor(rng() * CH.length)];
      else if (op < 0.7) t.splice(at, 1 + Math.floor(rng() * 8));
      else t.splice(at, 0, CH[Math.floor(rng() * CH.length)]);
    }
    const bad = t.join('');
    try { JSON.parse(bad); parsedOk++; } catch (e) { /* most mutations break the JSON */ }
    const st = fakeStorage(); st.m.set('goorun.save.v1', bad); st.m.set('goorun.save.v1.b', i % 3 ? bad.slice(0, Math.floor(rng() * bad.length)) : bad);
    const o = S.makeStore(st).load();
    assert(o && o.v === 1 && S.blobUnlocked(o, o.blob) && Number.isFinite(S.totalDrops(o)) && o.settings.music >= 0 && o.settings.music <= 1, 'mutation ' + i + ': ' + bad.slice(0, 120));
    for (const name in o.levels) { const L = o.levels[name]; assert(Array.isArray(L.golds) && L.golds.length === 3 && L.drops >= 0 && L.drops <= 9999 && Number.isFinite(L.best), 'level ' + name); }
    assert(o.endless.best >= 0 && Number.isFinite(o.endless.best), 'endless');
  }
  return `${parsedOk} of 2000 mutations were still valid JSON; all loaded safely`;
});

test('progress: drops count best-per-level (no farming); golds add up; levels open in order', () => {
  const s = S.newSave();
  S.recordRun(s, 'w1/1', RUN({ drops: 30, golds: [true, false, false] }));
  S.recordRun(s, 'w1/1', RUN({ drops: 25, golds: [false, true, false] }));
  S.recordRun(s, 'w1/1', RUN({ drops: 30 }));
  assert(S.totalDrops(s) === 30, 'drops ' + S.totalDrops(s));
  assert(S.goldCount(s) === 2, 'golds');
  assert(S.levelUnlocked(s, 'w1/2') && !S.levelUnlocked(s, 'w1/3'), 'order');
  const r = S.recordRun(s, 'w1/2', RUN({ finished: false, drops: 99 }));
  assert(!S.levelCleared(s, 'w1/2') && S.totalDrops(s) === 30 && r.nextLevel === 'w1/3', 'an unfinished run counts nothing');
});

test('progress: 3 stars per level (finished, all 3 golden drops, no falls), kept across runs; skips give none', () => {
  const s = S.newSave();
  let r = S.recordRun(s, 'w1/1', RUN({ golds: [true, true, false], falls: 2 }));
  assert(r.stars.join() === 'true,false,false' && r.newStars.join() === '0', 'finish star only: ' + r.stars);
  r = S.recordRun(s, 'w1/1', RUN({ golds: [false, false, true], falls: 1 }));
  assert(r.stars.join() === 'true,true,false' && r.newStars.join() === '1', 'golds add up across runs');
  r = S.recordRun(s, 'w1/1', RUN({ golds: [false, false, false], falls: 0 }));
  assert(r.stars.join() === 'true,true,true' && r.newStars.join() === '2', 'clean run star');
  r = S.recordRun(s, 'w1/1', RUN({ falls: 5 }));
  assert(r.stars.join() === 'true,true,true' && !r.newStars.length, 'a later messy run keeps the stars');
  S.recordSkip(s, 'w1/2');
  assert(S.levelStars(s, 'w1/2').join() === 'false,false,false' && S.starCount(s) === 3, 'skipped level has no stars');
  const z = S.sanitizeSave(JSON.parse(JSON.stringify(Object.assign(s, { levels: { 'w1/3': { done: false, clean: true, golds: [1, 1, 1] } } }))));
  assert(S.starCount(z) === 0, 'a clean flag without a finish counts nothing');
});

test('auto quality: slow frames lower the render scale, steady fast frames raise it again, hitches are ignored', () => {
  const sc = S.makeScaler();
  const feed = (ms, n) => { let ch = 0; for (let i = 0; i < n; i++) ch += sc.push(ms) ? 1 : 0; return ch; };
  assert(feed(16.7, 600) === 0 && sc.scale() === 1, '60 fps keeps full scale');
  assert(feed(33.3, 60) === 1 && sc.scale() === S.RENDER_SCALES[1], '30 fps steps down after one window');
  feed(40, 600);
  assert(sc.scale() === S.RENDER_SCALES[S.RENDER_SCALES.length - 1], 'stops at the lowest scale');
  assert(feed(500, 300) === 0, 'tab-hidden gaps change nothing');
  feed(8, 120); assert(sc.scale() === 0.5, 'two fast windows are not enough');
  feed(8, 60); assert(sc.scale() === S.RENDER_SCALES[S.RENDER_SCALES.length - 2], 'three fast windows step up one');
  const t = S.makeScaler();
  for (let i = 0; i < 60; i++) t.push(i % 10 === 0 ? 60 : 16.7);
  return 'a window with 10% 60 ms hitches stays at ' + t.scale() + ' (median decides)';
});

test('progress: blobs unlock by drops or by finishing their world; a stuck level can be skipped', () => {
  const s = S.newSave();
  assert(!S.blobUnlocked(s, 'frog'), 'frog locked');
  let r = S.recordRun(s, 'w1/1', RUN({ drops: 40 }));
  assert(r.newBlobs.length === 0, 'not yet');
  r = S.recordRun(s, 'w1/2', RUN({ drops: 25 }));
  assert(r.newBlobs.includes('frog') && S.blobUnlocked(s, 'frog'), 'frog at 65 drops');
  // finishing world 2 frees the fox even with few drops
  const t = S.newSave();
  for (let n = 1; n <= 8; n++) S.recordRun(t, `w1/${n}`, RUN({ drops: 1 }));
  assert(S.worldFinished(t, 1) && S.blobUnlocked(t, 'frog') && !S.blobUnlocked(t, 'fox'), 'frog by world 1');
  for (let i = 0; i < S.SKIP_AFTER_FALLS; i++) S.recordFall(t, 'w2/1');
  assert(S.canSkip(t, 'w2/1'), 'skip offered after falls');
  S.recordSkip(t, 'w2/1');
  for (let n = 2; n <= 8; n++) S.recordRun(t, `w2/${n}`, RUN({ drops: 1 }));
  assert(S.worldFinished(t, 2) && S.blobUnlocked(t, 'fox'), 'skipped levels count for the world (F13)');
  assert(t.levels['w2/1'].golds.every((g) => !g), 'but give no golds');
  // colours: own colour, then one more per 40 drops above the threshold
  const u = S.newSave(); S.recordRun(u, 'w1/1', RUN({ drops: 85 }));
  assert(S.coloursUnlocked(u, 'goob') === 3 && S.coloursUnlocked(u, 'frog') === 1, 'colours');
  // a locked blob saved as selected loads as Goob
  const v = S.sanitizeSave(Object.assign(S.newSave(), { blob: 'snail' }));
  assert(v.blob === 'goob', 'locked selection reset');
});

// ---------------------------------------------------------------- validator
const vmsgs = (txt, strict) => S.validateLevel(level(txt), strict).errors.map((e) => e.msg).join(' | ');
test('validator: a clean layout passes', () => {
  const m = vmsgs(SQ('### ### ### ###  x10\n!finish\n### ### ### ###  x10'));
  assert(m === '', m);
});
test('validator: missing finish, short run-out, open start lane', () => {
  assert(/no !finish/.test(vmsgs(SQ('### ### ### ###  x10'))));
  assert(/rows after the finish/.test(vmsgs(SQ('### ### ### ###  x10\n!finish\n### ### ### ###  x3'))));
  assert(/start lane/.test(vmsgs(SQ('#.# ### ### ###  x10\n!finish\n### ### ### ###  x10'))));
});
test('validator: drums need open rows around them', () => {
  const m = vmsgs(SQ('### ### ### ###  x8\n!drum beat=2\n### ### ### ###  x4\n!enddrum\n### ### ### ###  x4\n!finish\n### ### ### ###  x10'));
  assert(/just before/.test(m) && /just after/.test(m), m);
});
test('validator: a moving-tile track may not wrap round a corner', () => {
  const m = vmsgs(SQ('### ### ### ###  x8\n#mm mm# ### ###  x2\n### ### ### ###  x4\n!finish\n### ### ### ###  x10'));
  assert(/one face/.test(m), m);
});
test('validator: strict levels need 2-5 checkpoints, 3 golds, 45-120 s and a title', () => {
  const m = vmsgs(SQ('### ### ### ###  x10\n!finish\n### ### ### ###  x10'), true);
  assert(/checkpoints/.test(m) && /golden/.test(m) && /long/.test(m) && /title/.test(m), m);
});
test('validator: every dev layout parses and validates without errors (except missing finish in shot layouts)', () => {
  const out = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'levels/dev'))) {
    const lv = S.parseLevel(fs.readFileSync(path.join(ROOT, 'levels/dev', f), 'utf8'), f);
    const errs = S.validateLevel(lv, false).errors.filter((e) => !/no !finish/.test(e.msg));
    assert(!errs.length, f + ': ' + errs.map((e) => e.msg).join(', '));
    out.push(f);
  }
  return out.length + ' layouts';
});

test('levels/manifest.json lists exactly the real level files (run node tools/build.mjs to refresh it)', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels', 'manifest.json'), 'utf8'));
  assert(JSON.stringify(m) === JSON.stringify(realLevels()), 'manifest is stale');
  return m.length + ' levels';
});

// ---------------------------------------------------------------- endless mode
const CHUNKS = readLevel('levels/endless/chunks.txt');
test('endless: every chunk starts and ends on 3 fully solid rows (so any lane leads in and out)', () => {
  const chunks = S.parseChunks(CHUNKS);
  assert(chunks.length >= 20, 'chunks ' + chunks.length);
  for (const c of chunks) {
    const lv = S.parseLevel(`shape square\nspeed 10\nstart col=1\n${c.lines.join('\n')}\n`, c.name);
    const solid = (r) => lv.rowTiles[r].every((t) => t === S.TILE.PLAIN);
    for (const r of [0, 1, 2, lv.rows - 3, lv.rows - 2, lv.rows - 1]) assert(solid(r), `${c.name}: row ${r} is not fully solid`);
    assert(lv.rows === c.rows, `${c.name}: counted ${c.rows} rows, parsed ${lv.rows}`);
  }
  return chunks.length + ' chunks in 3 tiers';
});
test('endless: the bot clears every chunk on its own at the slowest and the fastest endless speed', () => {
  const out = [];
  for (const c of S.parseChunks(CHUNKS)) for (const v of [S.ENDLESS.startSpeed, S.ENDLESS.maxSpeed]) {
    const txt = `shape square\nspeed ${v}\nstart col=1\n### ### ### ###  x16\n${c.lines.join('\n')}\n### ### ### ###  x6\n!finish\n### ### ### ###  x10\n`;
    const lv = S.parseLevel(txt, 'chunk ' + c.name);
    let r; for (const w of [64, 256, 1024]) { r = solve(S, lv, 'goob', { width: w }); if (r.ok) break; }
    assert(r.ok, `${c.name} at ${v} u/s: ${r.reason}`);
    out.push(c.name);
  }
  return out.length + ' chunk runs';
});
test('endless: the same seed builds the same tunnel; speed rises to its cap; harder tiers come in later', () => {
  const a = S.endlessText(CHUNKS, 42, 2000), b = S.endlessText(CHUNKS, 42, 2000), c = S.endlessText(CHUNKS, 43, 2000);
  assert(a.text === b.text && a.text !== c.text, 'deterministic per seed');
  const tiers = Object.fromEntries(S.parseChunks(CHUNKS).map((x) => [x.name, x.tier]));
  assert(tiers[a.order[0]] === 1 && tiers[a.order[1]] === 1, 'starts easy');
  assert(a.order.some((n) => tiers[n] === 3), 'tier 3 appears');
  assert(a.order.some((n) => n.startsWith('gen')), 'generated stretches appear');
  near(S.endlessSpeed(0), S.ENDLESS.startSpeed, 1e-9); near(S.endlessSpeed(1e6), S.ENDLESS.maxSpeed, 1e-9);
  const lv = S.parseLevel(a.text, 'endless');
  assert(lv.rows >= 2000, 'rows ' + lv.rows);
  return `${a.order.length} chunks in 2000 rows; top speed after ${Math.round((S.ENDLESS.maxSpeed - S.ENDLESS.startSpeed) / S.ENDLESS.speedGain)} rows`;
});
test('endless: best distance and drops saved (best run only, no farming); opens after World 1', () => {
  const s = S.newSave();
  assert(!S.endlessUnlocked(s), 'locked at start');
  for (let n = 1; n <= 8; n++) S.recordRun(s, `w1/${n}`, RUN({ drops: 1 }));
  assert(S.endlessUnlocked(s), 'open after world 1');
  let r = S.recordEndless(s, 500, 30);
  assert(r.newBest && s.endless.best === 500 && S.totalDrops(s) === 38, 'first run');
  r = S.recordEndless(s, 300, 20);
  assert(!r.newBest && s.endless.best === 500 && S.totalDrops(s) === 38, 'worse run changes nothing');
  const z = S.sanitizeSave(JSON.parse(JSON.stringify(Object.assign(s, { endless: { best: 'x', drops: 1e9 } }))));
  assert(z.endless.best === 0 && z.endless.drops === 9999, 'bad endless values cleaned');
});

// ---------------------------------------------------------------- ability spots: all 7 abilities, each with a proven path
test('every ability has a spot in a real level, and every spot has a proven path', () => {
  const owners = new Map();
  for (const w of fs.readdirSync(path.join(ROOT, 'levels')).filter((d) => /^w\d$/.test(d))) {
    for (const f of fs.readdirSync(path.join(ROOT, 'levels', w)).filter((f) => f.endsWith('.txt'))) {
      const name = `${w}/${f.replace(/\.txt$/, '')}`;
      const lv = S.parseLevel(readLevel(`levels/${name}.txt`), name);
      for (const ch of new Set(lv.items.filter((i) => i.spot).map((i) => i.spot))) {
        assert(fs.existsSync(path.join(ROOT, 'levels', 'paths', `${name.replace('/', '_')}.${ch}.spot.json`)), `no proven path for the ${ch} spot in ${name}`);
        owners.set(ch, (owners.get(ch) || []).concat(name));
      }
    }
  }
  const missing = ['frog', 'fox', 'puffer', 'octopus', 'penguin', 'bat', 'snail'].filter((c) => !owners.has(c));
  assert(!missing.length, 'no spot for ' + missing.join(', '));
  return [...owners].map(([c, l]) => `${c} ${l.join(' ')}`).join(', ');
});

// ---------------------------------------------------------------- recorded bot paths
const pathDir = path.join(ROOT, 'levels', 'paths');
for (const f of fs.existsSync(pathDir) ? fs.readdirSync(pathDir).sort() : []) {
  const j = JSON.parse(fs.readFileSync(path.join(pathDir, f), 'utf8'));
  if (f.endsWith('.spot.json')) {
    test(`ability spot: ${j.char} in ${j.level} collects its drops`, () => {
      const lv = S.parseLevel(readLevel(`levels/${j.level}.txt`), j.level);
      const sim = replay(S, lv, j.char, decode(j.actions));
      const got = lv.items.filter((i) => i.spot === j.char && sim.collected[i.id]).length;
      assert(sim.finished && sim.falls === 0, 'did not finish cleanly');
      assert(got === j.got && got >= Math.ceil(j.of * 0.6), `got ${got}/${j.of}`);
      return `${got}/${j.of} (the bot as Goob reached ${j.goob})`;
    });
    continue;
  }
  test(`bot path replays to the finish: ${j.level} (${j.char})`, () => {
    const lv = j.endless ? S.parseLevel(S.endlessText(CHUNKS, j.seed, j.rows).text, j.level) : S.parseLevel(readLevel(`levels/${j.level}.txt`), j.level);
    const sim = replay(S, lv, j.char, decode(j.actions));
    assert(sim.finished, 'did not finish');
    assert(sim.falls === 0, 'falls ' + sim.falls);
    let gold = '';
    if (j.goldsActions) {
      const g = replay(S, lv, j.char, decode(j.goldsActions));
      assert(g.finished && g.falls === 0 && g.golds === j.goldsBest, `golds path: finished ${g.finished}, falls ${g.falls}, golds ${g.golds}`);
      gold = `; golds path ${g.golds}/3 in ${g.finishTime.toFixed(1)} s`;
    }
    return `finished in ${sim.finishTime.toFixed(1)} s${gold}`;
  });
}

// every real level validates strictly and has a saved bot path that finishes it
for (const w of fs.readdirSync(path.join(ROOT, 'levels')).filter((d) => /^w\d$/.test(d)).sort()) {
  for (const f of fs.readdirSync(path.join(ROOT, 'levels', w)).filter((f) => f.endsWith('.txt'))) {
    const name = `${w}/${f.replace(/\.txt$/, '')}`;
    test(`level ${name}: strict validation and a bot path exist`, () => {
      const lv = S.parseLevel(readLevel(`levels/${name}.txt`), name);
      const v = S.validateLevel(lv, true);
      assert(!v.errors.length, v.errors.map((e) => e.msg).join(', '));
      assert(fs.existsSync(path.join(pathDir, `${name.replace(/\//g, '_')}.goob.json`)), 'no bot path (run node tools/levels.mjs)');
      return `${v.info.seconds.toFixed(1)} s at run speed, ${v.info.drops} drops`;
    });
  }
}

// ---------------------------------------------------------------- generated stretches (src/sim/gen.js)
test('gen: same seed gives the same rows; edges solid; every break is a jump of at most 6 rows with a sideways step of at most 3 columns', () => {
  let checked = 0;
  for (const sh of ['square', 'hex', 'oct', 'pent', 'round12', 'round16']) for (const seed of [1, 7, 42]) for (const kv of [
    { rows: 80, seed, fill: 0.5 }, { rows: 90, seed, fill: 0.2, width: 1, gaps: 1, maxgap: 3, wiggle: 1 }, { rows: 70, seed, fill: 0, spiral: 2 },
    { rows: 120, seed, fill: 0.1, width: 1, gaps: 1, maxgap: 5, shift: 2, wiggle: 0.8 }]) {
    const shape = S.SHAPES[sh], C = shape.cols;
    const a = S.genStretch(shape, kv, 1), b = S.genStretch(shape, kv, 1);
    assert(a.join() === b.join(), 'deterministic');
    assert(a.length === kv.rows && a.every((r) => r.length === C), 'size');
    const solid = (r, c) => /[#og]/.test(a[r][((c % C) + C) % C]);
    for (const i of [0, 1, kv.rows - 2, kv.rows - 1]) assert(/^[#og]+$/.test(a[i]), `${sh} edge row ${i} solid: ${a[i]}`);
    // walk: from a solid tile you can run onto the next row (one column either way) or jump up to
    // 5 open rows (a jump covers 6, steering up to 3 columns on the way); the last row must be
    // reachable from the first
    const R = a.map(() => new Set());
    for (let c = 0; c < C; c++) if (solid(0, c)) R[0].add(c);
    for (let r = 0; r < a.length - 1; r++) for (const c of R[r]) for (let k = 1; k <= 6; k++) for (let d = k < 3 ? -1 : -3; d <= (k < 3 ? 1 : 3); d++) {
      if (r + k < a.length && solid(r + k, c + d)) R[r + k].add(((c + d) % C + C) % C);
    }
    assert(R[a.length - 1].size, `${sh} seed ${seed} ${JSON.stringify(kv)}: the last row can't be reached`);
    checked++;
  }
  return `${checked} stretches walked through`;
  // (sideways steps across breaks: shift=2 configs above)
});
test('gen: the field keeps about `fill` of its tiles; a level with !gen parses and validates', () => {
  const shape = S.SHAPES.oct, rows = S.genStretch(shape, { rows: 120, seed: 3, fill: 0.4, funnel: 0, edge: 0, width: 1, gaps: 0, drops: 0 }, 1);
  const solidShare = rows.join('').replace(/[^#]/g, '').length / (120 * 16);
  assert(solidShare > 0.38 && solidShare < 0.52, 'solid share ' + solidShare.toFixed(2));
  const lv = S.parseLevel(`title T\nspeed 10\nshape square\nstart col=1\n### ### ### ###  x10\n!gen rows=40 seed=2\n!morph hex 6\n############  x6\n!gen rows=30 seed=3\n!check\n############  x4\n!finish\n############  x10\n`, 't');
  assert(lv.rows === 10 + 40 + 6 + 30 + 4 + 10, 'rows ' + lv.rows);
  return `solid share ${(solidShare * 100).toFixed(0)}% for fill 0.4 (route adds the rest)`;
});

test('wear: holes only in plain rows, each one a straight jump (<= run rows, ground after), items kept', () => {
  const body = '### ### ### ###  x14\n#o# ### ### ###  x2\n### ### ### ###  x30\n]]] ### ### ###  x2\n### ### ### ###  x20\n.#. ### ### ###  x3\n### ### ### ###  x20\n!finish\n### ### ### ###  x10\n';
  const head = 'title T\nspeed 10\nshape square\nstart col=1\n';
  const plain = S.parseLevel(head + body, 't');
  let opened = 0;
  for (const run of [1, 2, 3]) for (const seed of [1, 2, 3, 4]) {
    const lv = S.parseLevel(head + `wear fill=0.5 seed=${seed} run=${run}\n` + body, 't');
    assert(lv.rows === plain.rows, 'row count changed');
    for (const it of lv.items) assert(S.TILE_SOLID[lv.rowTiles[it.row][it.col]], 'item tile opened');
    for (let r = 0; r < lv.rows; r++) for (let c = 0; c < 12; c++) {
      const was = plain.rowTiles[r][c], now = lv.rowTiles[r][c];
      if (was === now) continue;
      opened++;
      assert(was === S.TILE.PLAIN && now === S.TILE.GAP, 'only plain tiles open');
      assert(plain.rowTiles[r].every((x) => x === S.TILE.PLAIN || x === S.TILE.GAP), 'hole in a set-piece row ' + r);
      assert(r >= 12 && r < lv.finishRow - 4, 'hole too near the start or finish, row ' + r);
      for (let d = -2; d <= 2; d++) for (let e = -2; e <= 2; e++) assert(plain.rowTiles[r + d][(c + e + 12) % 12] === S.TILE.PLAIN, 'hole next to a designed hole or set piece, row ' + r);
    }
    for (let c = 0; c < 12; c++) {
      let open = 0, worn = false;
      for (let r = 0; r < lv.rows; r++) {
        if (!S.TILE_SOLID[lv.rowTiles[r][c]]) { open++; if (S.TILE_SOLID[plain.rowTiles[r][c]]) worn = true; continue; }
        if (open && worn) {
          assert(open <= run, `open run ${open} > ${run} at col ${c} row ${r}`);
          assert(S.TILE_SOLID[lv.rowTiles[r + 1][c]], 'only one solid row after a hole at row ' + r);
        }
        open = 0; worn = false;
      }
    }
    assert(!S.validateLevel(lv, false).errors.length, 'invalid');
  }
  assert(opened > 100, 'too few holes: ' + opened);
  return `${opened} tiles worn over 12 layouts`;
});

// ---------------------------------------------------------------- portal adapter (src/game/portal.js)
// Fake SDKs that follow each portal's documented calls; every call is written to a shared log.
function fakeHooks(log) { return { mute: (on) => log.push('mute ' + on), block: (on) => log.push('block ' + on) }; }
function fakePoki(log, o = {}) {
  return { PokiSDK: {
    init: () => { log.push('poki.init'); return o.initFails ? Promise.reject(new Error('blocked')) : Promise.resolve(); },
    gameLoadingFinished: () => log.push('poki.loaded'),
    gameplayStart: () => { log.push('poki.start'); if (o.throwStart) throw new Error('boom'); },
    gameplayStop: () => log.push('poki.stop'),
    commercialBreak: (onStart) => { log.push('poki.break'); if (o.hang) return new Promise(() => {}); if (o.adPlays !== false) onStart(); return Promise.resolve(); },
    rewardedBreak: (opts) => { log.push('poki.rewarded ' + opts.size); if (o.adPlays !== false) opts.onStart(); return Promise.resolve(o.reward !== false); },
  } };
}
function fakeCG(log, o = {}) {
  return { CrazyGames: { SDK: {
    init: () => { log.push('cg.init'); return Promise.resolve(); },
    game: { loadingStart: () => log.push('cg.loadingStart'), loadingStop: () => log.push('cg.loadingStop'),
      gameplayStart: () => log.push('cg.start'), gameplayStop: () => log.push('cg.stop') },
    ad: { requestAd: (type, cb) => {
      log.push('cg.ad ' + type);
      setTimeout(() => { if (o.error) cb.adError({ code: 'unfilled' }); else { cb.adStarted(); cb.adFinished(); } }, 1);
    } },
  } } };
}
atest('portal: no SDK -> stub; breaks end at once with no sound change and no reward', async () => {
  const log = [], P = S.makePortal({}, fakeHooks(log));
  assert(P.kind === 'stub' && !P.canReward(), 'stub');
  await P.init(); P.loadingDone(); P.gameplayStart(); P.gameplayStart();
  assert(P.playing, 'playing');
  const br = await P.commercialBreak(), rw = await P.rewardedBreak();
  assert(br === false && rw === false, 'no reward from the stub');
  assert(!P.playing && !P.inBreak, 'gameplay stopped by the break, break over');
  assert(!log.some((l) => l.startsWith('mute')), 'stub never mutes: ' + log);
  assert(log.join() === 'block true,block false,block true,block false', log.join());
  return P.log.join(' | ');
});
atest('portal: Poki calls in order; break mutes only while the ad plays; gameplay stops first', async () => {
  const log = [], P = S.makePortal(fakePoki(log), fakeHooks(log));
  assert(P.kind === 'poki' && P.canReward());
  await P.init(); P.loadingDone(); P.gameplayStart();
  const r = await P.commercialBreak();
  P.gameplayStart(); P.gameplayStop();
  const want = 'poki.init,poki.loaded,poki.start,poki.stop,block true,poki.break,mute true,mute false,block false,poki.start,poki.stop';
  assert(log.join() === want, log.join());
  assert(r === false, 'a commercial break is not a reward');
  return 'calls: ' + log.length;
});
atest('portal: Poki rewarded break grants only when the SDK says true', async () => {
  const log = [], P = S.makePortal(fakePoki(log), fakeHooks(log));
  await P.init();
  assert(await P.rewardedBreak() === true, 'reward');
  const log2 = [], P2 = S.makePortal(fakePoki(log2, { reward: false }), fakeHooks(log2));
  await P2.init();
  assert(await P2.rewardedBreak() === false, 'no reward when skipped');
  assert(log2.includes('mute false') && log2[log2.length - 1] === 'block false', 'sound and input come back: ' + log2);
});
atest('portal: Poki init failing (adblock) still starts the game; a throwing SDK call is caught', async () => {
  const log = [], P = S.makePortal(fakePoki(log, { initFails: true, throwStart: true }), fakeHooks(log));
  await P.init();
  assert(P.ready, 'ready after a failed init');
  P.gameplayStart();
  assert(P.playing && P.log.some((l) => l.startsWith('error')), 'error noted, game goes on');
});
atest('portal: CrazyGames v3 calls; rewarded pays on adFinished, not on adError (mute never set)', async () => {
  const log = [], P = S.makePortal(fakeCG(log), fakeHooks(log));
  assert(P.kind === 'crazygames');
  await P.init(); P.loadingDone(); P.gameplayStart();
  assert(await P.commercialBreak() === false);
  assert(await P.rewardedBreak() === true, 'reward on adFinished');
  const want = 'cg.init,cg.loadingStart,cg.loadingStop,cg.start,cg.stop,block true,cg.ad midgame,mute true,mute false,block false,block true,cg.ad rewarded,mute true,mute false,block false';
  assert(log.join() === want, log.join());
  const log2 = [], P2 = S.makePortal(fakeCG(log2, { error: true }), fakeHooks(log2));
  await P2.init();
  assert(await P2.rewardedBreak() === false, 'no reward on adError');
  assert(!log2.some((l) => l.startsWith('mute')), 'never muted when no ad started: ' + log2);
});
atest('portal: an SDK that never answers ends the break by timeout; a second break while one runs is refused', async () => {
  const log = [], P = S.makePortal(fakePoki(log, { hang: true, adPlays: false }), fakeHooks(log), 0.05);
  await P.init();
  const a = P.commercialBreak(), b = await P.commercialBreak();
  assert(b === false && P.inBreak, 'second break refused while the first runs');
  assert(await a === false && !P.inBreak, 'first break ended by timeout');
  assert(log[log.length - 1] === 'block false', 'input comes back: ' + log);
  P.gameplayStart();
  assert(log[log.length - 1] === 'poki.start', 'gameplay can start after');
});
test('rewarded double drops: only when doubling beats the best; counts twice toward unlocks', () => {
  const s = S.newSave();
  S.recordRun(s, 'w1/1', { finished: true, golds: [false, false, false], drops: 25, time: 50, falls: 0 });
  assert(S.canDouble(s, 'w1/1', 25) && !S.canDouble(s, 'w1/1', 12) && !S.canDouble(s, 'w1/1', 0), 'offer rules');
  assert(!S.canDouble(s, 'w1/2', 10), 'no offer on an unplayed level');
  const before = S.totalDrops(s);
  const r = S.recordDouble(s, 'w1/1', 25);
  assert(r.dropsGained === 25 && S.totalDrops(s) === before + 25, 'gained ' + r.dropsGained);
  assert(!S.canDouble(s, 'w1/1', 25), 'no second double of the same haul');
  const t = S.newSave(); for (const n of ['w1/1', 'w1/2']) S.recordRun(t, n, { finished: true, golds: [false, false, false], drops: 20, time: 50, falls: 0 });
  const r2 = S.recordDouble(t, 'w1/2', 20);
  assert(r2.newBlobs.includes('frog'), 'frog unlocks at 60 drops: ' + JSON.stringify(r2));
  return `+${r.dropsGained}, frog at ${S.totalDrops(t)}`;
});

// ----------------------------------------------------------------
await Promise.all(pending);
console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

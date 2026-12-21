// Feel metrics for tuning candidates (milestone 1 tuning log). Run: node tools/feel.mjs
import { loadSim } from './simload.mjs';
const S = loadSim();
const OPEN = 'shape oct\nspeed 10.5\nstart col=1\n## ## ## ## ## ## ## ##  x400\n';
const lvOpen = S.parseLevel(OPEN, 'open');
const STEP = S.STEP;
const IDLE = { steer: 0, jump: false, duck: false };
const base = Object.assign({}, S.TUNE);
function withTune(t, fn) { Object.assign(S.TUNE, base, t); try { return fn(); } finally { Object.assign(S.TUNE, base); } }

function jumpMetrics() {
  const sim = S.createSim(lvOpen, 'goob', { events: false });
  for (let i = 0; i < 20; i++) S.simStep(sim, IDLE);
  const z0 = sim.p.z;
  let peak = 0, tPeak = 0, t = 0, hang = 0;
  S.simStep(sim, { steer: 0, jump: true }); t += STEP;
  while (!sim.p.grounded && t < 3) {
    S.simStep(sim, { steer: 0, jump: true }); t += STEP;
    if (sim.p.h > peak) { peak = sim.p.h; tPeak = t; }
  }
  const air = t, dist = sim.p.z - z0;
  // hang: time spent above 85% of peak
  const sim2 = S.createSim(lvOpen, 'goob', { events: false });
  for (let i = 0; i < 20; i++) S.simStep(sim2, IDLE);
  S.simStep(sim2, { steer: 0, jump: true });
  while (!sim2.p.grounded) { S.simStep(sim2, { steer: 0, jump: true }); if (sim2.p.h > 0.85 * peak) hang += STEP; }
  const fallSpeed = Math.sqrt(2 * S.TUNE.gravDown * peak);
  // take-off window for gaps of 3 to 6 rows (see PLAN 3.1 note): [edge+G-D, edge+zGrace+coyote*v]
  const v = 10.5, late = S.TUNE.zGrace + S.TUNE.coyote * v;
  const win = (G) => Math.max(0, (late - (G - dist))) / v;
  return { peak, tPeak, air, dist, hang, fallSpeed, win3: win(4.8), win4: win(6.4), win5: win(8.0), win6: win(9.6) };
}

function squashMetrics() {
  const sim = S.createSim(lvOpen, 'goob', { events: false });
  for (let i = 0; i < 20; i++) S.simStep(sim, IDLE);
  S.simStep(sim, { steer: 0, jump: true });
  while (!sim.p.grounded) S.simStep(sim, { steer: 0, jump: true });
  // now landed: record squash
  const xs = [];
  for (let i = 0; i < 120; i++) { xs.push(sim.anim.squash.x); S.simStep(sim, IDLE); }
  let peak = 0, tPeak = 0;
  xs.forEach((x, i) => { if (x < peak) { peak = x; tPeak = i * STEP; } });
  let visible = 0; for (const x of xs) if (Math.abs(x) > 0.08) visible += STEP;
  let settle = 0; for (let i = xs.length - 1; i >= 0; i--) if (Math.abs(xs[i]) > 0.02) { settle = (i + 1) * STEP; break; }
  let over = 0; for (const x of xs) over = Math.max(over, x);
  // rebounds: sign changes with |x| > 0.03
  let reb = 0, sign = -1; for (const x of xs) { if (x * sign < -0.03) { reb++; sign = -sign; } }
  return { peak, tPeak, visible, settle, over, reb };
}

function rollMetrics(K, Z) {
  // critically damped roll from 90 deg error, 240 Hz like the camera
  let x = Math.PI / 2, v = 0, t = 0, t95 = -1, over = 0;
  const h = 1 / 240;
  while (t < 2) {
    const err = -x; const c = 2 * Math.sqrt(K) * Z;
    v += (K * err - c * v) * h; x += v * h; t += h;
    if (t95 < 0 && Math.abs(x) < Math.PI / 2 * 0.05) t95 = t;
    over = Math.max(over, -x);
  }
  return { t95, overDeg: over * 180 / Math.PI };
}

function steerMetrics() {
  // time to move one lane (1.6 u) from rest, and to reach the corner from lane centre
  const sim = S.createSim(lvOpen, 'goob', { events: false });
  for (let i = 0; i < 20; i++) S.simStep(sim, IDLE);
  const d0 = sim.p.d, c0 = sim.p.c; let t = 0;
  while ((sim.p.c - c0) * 1.6 + (sim.p.d - d0) < 1.6 && t < 3) { S.simStep(sim, { steer: 1, jump: false }); t += STEP; }
  const lane = t;
  return { lane };
}

const fmt = (o) => Object.entries(o).map(([k, v]) => `${k}=${typeof v === 'number' ? v.toFixed(3) : v}`).join(' ');

console.log('## Jump (gravUp / gravDown / jumpH)');
for (const [name, t] of [
  ['A 26/36/1.30', { gravUp: 26, gravDown: 36, jumpH: 1.30 }],
  ['B 30/30/1.30', { gravUp: 30, gravDown: 30, jumpH: 1.30 }],
  ['C 22/40/1.40', { gravUp: 22, gravDown: 40, jumpH: 1.40 }],
  ['D 28/44/1.25', { gravUp: 28, gravDown: 44, jumpH: 1.25 }],
  ['E 24/38/1.35', { gravUp: 24, gravDown: 38, jumpH: 1.35 }],
  ['F 15/22/2.30', { gravUp: 15, gravDown: 22, jumpH: 2.3 }],
]) console.log(name.padEnd(14), withTune(t, () => fmt(jumpMetrics())));

console.log('\n## Landing squash (squashK / squashZ / impulse)');
for (const [name, t] of [
  ['A 260/0.32/1.0', { squashK: 260, squashZ: 0.32, squashImpulse: 1.0 }],
  ['B 400/0.25/1.0', { squashK: 400, squashZ: 0.25, squashImpulse: 1.0 }],
  ['C 180/0.45/1.0', { squashK: 180, squashZ: 0.45, squashImpulse: 1.0 }],
  ['D 300/0.30/1.2', { squashK: 300, squashZ: 0.30, squashImpulse: 1.2 }],
]) console.log(name.padEnd(16), withTune(t, () => fmt(squashMetrics())));

console.log('\n## Camera roll (omega)');
for (const w of [12, 19, 28]) console.log(`omega ${w}`.padEnd(10), fmt(rollMetrics(w * w, 1.0)));
console.log(`omega 19 z0.8`.padEnd(10), fmt(rollMetrics(361, 0.8)));

console.log('\n## Steering (steerMax / steerAccel)');
for (const [name, t] of [
  ['A 6.5/60', { steerMax: 6.5, steerAccel: 60 }],
  ['B 5.5/45', { steerMax: 5.5, steerAccel: 45 }],
  ['C 7.5/80', { steerMax: 7.5, steerAccel: 80 }],
]) console.log(name.padEnd(10), withTune(t, () => fmt(steerMetrics())));

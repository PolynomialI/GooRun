'use strict';
// Boot and the frame loop.

const GAME = {
  R: null, play: null, input: null, manual: false, last: 0, dprCap: 1.5,
  frameMs: new Float32Array(120), frameIdx: 0, jsMs: 0,
};

function levelText(name) {
  if (typeof LEVEL_TEXT !== 'undefined' && LEVEL_TEXT[name]) return Promise.resolve(LEVEL_TEXT[name]);
  return fetch(`levels/${name}.txt?${Date.now()}`).then((r) => { if (!r.ok) throw new Error('no level ' + name); return r.text(); });
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, GAME.dprCap);
  rendererResize(GAME.R, w, h, dpr);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (GAME.manual) return;
  const dt = GAME.last ? Math.min((now - GAME.last) / 1000, 0.1) : 1 / 60;
  GAME.last = now;
  const t0 = performance.now();
  if (GAME.play) {
    playFrame(GAME.play, dt, GAME.input.read());
    playRender(GAME.play);
  }
  GAME.jsMs = performance.now() - t0;
  GAME.frameMs[GAME.frameIdx++ % GAME.frameMs.length] = dt * 1000;
}

async function startLevel(name, charName) {
  const text = await levelText(name);
  const level = parseLevel(text, name);
  GAME.play = makePlay(GAME.R, level, charName || 'goob');
  return GAME.play;
}

async function boot() {
  const canvas = document.getElementById('c');
  GAME.R = makeRenderer(canvas);
  if (!GAME.R) { document.body.classList.add('nogl'); return; }
  GAME.input = makeInput(window);
  GAME.input.onPause = () => { if (GAME.play) GAME.play.paused = !GAME.play.paused; };
  window.addEventListener('resize', resize);
  resize();
  const q = new URLSearchParams(location.search);
  await startLevel(q.get('level') || 'dev/feel', q.get('char') || 'goob');
  if (q.has("manual")) GAME.manual = true;
  devPanelInit();
  devLiveInit();
  requestAnimationFrame(frame);
  window.__goo.ready = true;
}

// Test hooks (used by tools/shoot.mjs). Harmless in the shipped game.
window.__goo = {
  ready: false,
  manual(on) { GAME.manual = on !== false; },
  // Advance game time by `sec` in 1/60 s frames with the given input (object or function of sim steps).
  // Does not draw: call render() before a screenshot (queued draws slow the software renderer down).
  advance(sec, input) {
    const n = Math.max(1, Math.round(sec * 60));
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      const inp = input === 'auto' ? autoPilot(GAME.play.sim) : input === 'path' ? pathPilot : typeof input === 'function' ? input(GAME.play.sim) : (input || { steer: 0, jump: false, duck: false });
      playFrame(GAME.play, 1 / 60, inp);
    }
    const t1 = performance.now();
    return { simMs: t1 - t0 };
  },
  // replay a recorded bot path (levels/paths/*.json "actions"): advance(sec, 'path') / pathUntil(expr)
  loadPath(str) { PATH_ACTS.length = 0; for (const m of str.matchAll(/([a-g])(\d*)/g)) { const n = m[2] ? +m[2] : 1; for (let k = 0; k < n; k++) PATH_ACTS.push('abcdefg'.indexOf(m[1])); } },
  pathUntil(expr, maxSec) {
    const f = new Function('s', 'return ' + expr);
    for (let i = 0; i < (maxSec || 30) * 60; i++) { if (f(this.state())) return true; playFrame(GAME.play, 1 / 60, pathPilot); }
    return false;
  },
  // run until the state matches (expression over s = state()), using the simple autopilot
  autoUntil(expr, maxSec) {
    const f = new Function('s', 'return ' + expr);
    for (let i = 0; i < (maxSec || 30) * 60; i++) { if (f(this.state())) return true; playFrame(GAME.play, 1 / 60, autoPilot(GAME.play.sim)); }
    return false;
  },
  render() { const t = performance.now(); playRender(GAME.play); GAME.R.gl.finish(); return performance.now() - t; },
  // camera override for close-up checks: offsets relative to the blob (right, up, forward) in its frame
  camOverride(o) { GAME.play.camOverride = o || null; },
  // free camera in world space: [ex, ey, ez, tx, ty, tz, fov] (z relative to the player)
  camFree(o) { GAME.play.camFree = o || null; },
  addSkyTime(dt) { GAME.R.time += dt; },
  finish() { const t = performance.now(); GAME.R.gl.finish(); return performance.now() - t; },
  state() {
    const s = GAME.play.sim, p = s.p;
    return { t: s.t, z: p.z, c: p.c, d: p.d, h: p.h, vh: p.vh, vl: p.vl, vz: p.vz, grounded: p.grounded, falls: s.falls,
      checkpoint: s.checkpoint, finished: s.finished, roll: GAME.play.cam.roll.x, sq: s.anim.squash.x };
  },
  stats() { return Object.assign({}, GAME.R.stats, { jsMs: GAME.jsMs }); },
  debug() { const P = GAME.play; return { blob: P.blobView, cam: { eye: Array.from(P.cam.eye), target: Array.from(P.cam.target), up: Array.from(P.cam.up), fov: P.cam.fov }, fx: GAME.R.fx.parts.filter((p) => p.life > 0).length }; },
  tune(k, v) { if (k in TUNE) TUNE[k] = v; else if (k in CAM) CAM[k] = v; return [TUNE[k], CAM[k]]; },
  start: startLevel,
  set(obj) { Object.assign(GAME.play.sim.p, obj); },
};

window.addEventListener('load', () => { boot().catch((e) => { console.error(e); document.body.classList.add('err'); }); });

// Test autopilot for screenshots: hop gaps and low bars in the current lane, nothing clever.
function autoPilot(sim) {
  const p = sim.p, lv = sim.level;
  let jump = false;
  if (p.grounded || p.coyote > 0) {
    for (let k = 0.2; k <= 1.4; k += 0.2) {
      const row = Math.floor((p.z + p.vz * k * 0.5) / ROW_LEN);
      if (!tileSolidNow(sim, row, p.c) && !(lv.movers.length && moverUnder(sim, p.c, p.d, row * ROW_LEN + 0.1) >= 0)) { jump = k < 0.6; break; }
      const list = sim.itemsByRow[row];
      if (list && k < 0.5 && list.some((it) => it.kind === ITEM.BAR && it.col === p.c && !sim.collected[it.id])) { jump = true; break; }
    }
  } else jump = p.vh > 0;
  return { steer: 0, jump, duck: false };
}

const PATH_ACTS = [];
const PATH_INPUTS = [
  { steer: -1, jump: false, duck: false }, { steer: 0, jump: false, duck: false }, { steer: 1, jump: false, duck: false },
  { steer: -1, jump: true, duck: false }, { steer: 0, jump: true, duck: false }, { steer: 1, jump: true, duck: false },
  { steer: 0, jump: false, duck: true },
];
function pathPilot(sim) { const a = PATH_ACTS[Math.floor(sim.steps / 6)]; return PATH_INPUTS[a == null ? 1 : a]; }

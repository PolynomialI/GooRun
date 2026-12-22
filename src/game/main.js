'use strict';
// Boot and the frame loop.

const GAME = {
  R: null, play: null, input: null, manual: false, last: 0, dprCap: 1.5,
  frameMs: new Float32Array(120), frameIdx: 0, jsMs: 0,
  mode: 'boot', save: null, store: null, ui: null, level: null, resultsAt: 0, closetT: 0,
};
const MENU_LEVEL = 'menu/1', CLOSET_LEVEL = 'menu/closet';

const LEVEL_CACHE = {};
function levelText(name) {
  if (typeof LEVEL_TEXT !== 'undefined' && LEVEL_TEXT[name]) return Promise.resolve(LEVEL_TEXT[name]);
  // dev: fetch fresh for real levels (live editing), keep the menu level once loaded
  if (LEVEL_CACHE[name]) return Promise.resolve(LEVEL_CACHE[name]);
  return fetch(`levels/${name}.txt?${Date.now()}`).then((r) => { if (!r.ok) throw new Error('no level ' + name); return r.text(); })
    .then((t) => { if (name.startsWith('menu/')) LEVEL_CACHE[name] = t; return t; });
}
// Which real levels exist in this build (dev: the worlds whose files are in the repo)
const DEV_LEVELS = new Set();
function hasLevel(name) {
  if (typeof LEVEL_TEXT !== 'undefined') return !!LEVEL_TEXT[name];
  return DEV_LEVELS.has(name);
}
// Dev (unbuilt) mode: the real levels are listed in levels/manifest.json (written by the tools).
async function probeDevWorlds() {
  if (typeof LEVEL_TEXT !== 'undefined') return;
  try { for (const n of await (await fetch('levels/manifest.json?' + Date.now())).json()) DEV_LEVELS.add(n); } catch (e) { /* no manifest: no map levels */ }
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const q = GAME.save ? GAME.save.settings.quality : 'auto';
  GAME.dprCap = q === 'low' ? 1 : q === 'high' ? 2 : 1.5;
  if (GAME.R && GAME.R.post) GAME.R.post.on = q !== 'low'; // bloom and colour (post.js) off on low
  // "auto" also lowers the render scale on a slow GPU (perf.js); "low" and "high" are fixed
  const scale = q === 'auto' && GAME.scaler ? GAME.scaler.scale() : 1;
  const dpr = Math.min(window.devicePixelRatio || 1, GAME.dprCap) * scale;
  rendererResize(GAME.R, w, h, dpr);
  // UI scale: one unit for every screen, from the short side (640x360 phones up to big desktops)
  const s = Math.max(14, Math.min(30, Math.min(w / 34, h / 17)));
  document.documentElement.style.setProperty('--s', s + 'px');
  // an upright phone shows the turn-sideways screen (index.html #turn); the round waits paused
  if (window.matchMedia && matchMedia('(orientation: portrait) and (pointer: coarse)').matches && GAME.mode === 'play' && GAME.pause) GAME.pause(true);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!GAME.manual) frameAt(now);
}
// One frame at time `now` (ms): auto-quality, logic, draw. Split from frame() so tests can drive it.
function frameAt(now) {
  const raw = GAME.last ? now - GAME.last : 0;
  const dt = GAME.last ? Math.min(raw / 1000, 0.1) : 1 / 60;
  GAME.last = now;
  if (GAME.scaler && GAME.save && GAME.save.settings.quality === 'auto' && GAME.scaler.push(raw)) resize();
  const t0 = performance.now();
  tick(dt);
  if (GAME.play) playRender(GAME.play);
  GAME.jsMs = performance.now() - t0;
  GAME.frameMs[GAME.frameIdx++ % GAME.frameMs.length] = dt * 1000;
}

// One frame of game logic for the current mode (also used by the test hooks).
function tick(dt, inputOverride) {
  const P = GAME.play;
  if (!P) return;
  if (GAME.mode === 'play') {
    playFrame(P, dt, inputOverride || GAME.input.read());
    const E = GAME.endless;
    if (E) {
      endlessSky(E, P, dt);
      GAME.ui.hud(P.sim, E.ended ? E.dist : Math.floor(P.sim.p.z));
      if (E.ended && GAME.resultsAt && performance.now() >= GAME.resultsAt) showEndlessResults();
    } else {
      GAME.ui.hud(P.sim);
      if (P.sim.finished && GAME.resultsAt && performance.now() >= GAME.resultsAt) showResults();
    }
  } else if (GAME.mode === 'closet') {
    GAME.closetT += dt;
    closetCam(P);
    playFrame(P, dt, null);
  } else {
    // home and map: the menu level runs itself behind the buttons, and starts over at its end
    playFrame(P, dt, inputOverride || autoPilot(P.sim));
    if (P.sim.finished && !GAME.menuReset) { GAME.menuReset = true; makeLevelPlay(MENU_LEVEL, GAME.save.blob).then((Q) => { if (GAME.play === P) GAME.play = Q; GAME.menuReset = false; }); }
  }
}

// The closet camera swings slowly in front of the blob, aimed a little below it so the blob
// sits in the upper middle of the screen, clear of the name and colour buttons.
function closetCam(P) {
  const a = Math.sin(GAME.closetT * 0.6) * 0.6;
  // short screens (phones held sideways): the buttons take more of the height, so pull back further
  const d = window.innerHeight < 460 ? 4.4 : 3.9, lo = window.innerHeight < 460 ? -0.82 : -0.62;
  P.camOverride = [Math.sin(a) * d, 0.7, Math.cos(a) * d, 38, lo]; // (Dec 22: further and aimed lower, so the 1.3x blob and its tile clear the name)
}

function blobLook(blob, colour) {
  const base = BLOB_LOOKS[blob] || BLOB_LOOKS.goob;
  if (!colour) return base;
  const c = BLOB_COLOURS[blob][colour - 1];
  const body = hex(c[0]);
  return Object.assign({}, base, { body, belly: hex(c[1]), glow: body.map((x) => x * 0.8) });
}

async function makeLevelPlay(name, blob) {
  const text = await levelText(name);
  const level = parseLevel(text, name);
  const P = makePlay(GAME.R, level, blob);
  P.look = blobLook(blob, GAME.save ? GAME.save.colours[blob] || 0 : 0);
  return P;
}

async function startLevel(name, charName) {
  const blob = charName || (GAME.save ? GAME.save.blob : 'goob');
  const P = await makeLevelPlay(name, blob);
  GAME.play = P; GAME.level = P.level; GAME.mode = 'play'; GAME.resultsAt = 0; GAME.endless = null;
  P.sim.runOut = true;
  P.onEvent = (e) => {
    if (e.type === EV.FALL && GAME.save) recordFall(GAME.save, name);
    if (e.type === EV.FINISH) GAME.resultsAt = performance.now() + 1200;
  };
  if (GAME.ui) { GAME.ui.show('hud'); GAME.ui._d = GAME.ui._g = -1; }
  if (GAME.touch) { GAME.touch.setBlob(blob); GAME.touch.reset(); }
  P.onSound = gameSound;
  if (GAME.audio) GAME.audio.music(trackFor(P.level));
  if (GAME.portal) GAME.portal.gameplayStart();
  return P;
}

// ---- endless mode: a fresh tunnel each run (src/game/endless.js); one fall ends the run
async function startEndless(seed) {
  const blob = GAME.save ? GAME.save.blob : 'goob';
  const chunks = await levelText('endless/chunks');
  const gen = endlessText(chunks, seed != null ? seed : (Date.now() % 1000000007));
  const level = parseLevel(gen.text, 'endless');
  const P = makePlay(GAME.R, level, blob);
  P.look = blobLook(blob, GAME.save ? GAME.save.colours[blob] || 0 : 0);
  GAME.play = P; GAME.level = level; GAME.mode = 'play'; GAME.resultsAt = 0;
  P.sim.runOut = true;
  const E = GAME.endless = { world: 1, from: null, to: null, t: 1, ended: false, dist: 0 };
  P.onEvent = (e) => {
    if ((e.type === EV.FALL || e.type === EV.FINISH) && !E.ended) {
      E.ended = true; E.dist = Math.floor(P.sim.p.z); E.drops = P.sim.drops;
      GAME.resultsAt = performance.now() + (e.type === EV.FALL ? 900 : 1200);
    }
  };
  if (GAME.ui) { GAME.ui.show('hud'); GAME.ui._d = GAME.ui._g = -1; }
  if (GAME.touch) { GAME.touch.setBlob(blob); GAME.touch.reset(); }
  P.onSound = gameSound;
  if (GAME.audio) GAME.audio.music(6); // endless: the hype track
  if (GAME.portal) GAME.portal.gameplayStart();
  return P;
}
// The few sounds of a round (brief: soft landing, pad, checkpoint, fall, finish; plus golden drops).
function gameSound(e) {
  const A = GAME.audio;
  if (!A || GAME.mode !== 'play') return;
  switch (e.type) {
    case EV.LAND: if (e.a > 2.5) A.play('land', e.a / 20); break;
    case EV.BOUNCE: A.play('boing'); break;
    case EV.FALL: A.play('fall'); break;
    case EV.RESPAWN: A.play('pop'); break;
    case EV.FINISH: A.play('finish'); break;
    case EV.PICK: if (e.b === ITEM.GOLD) A.play('gold'); break;
  }
}
// The sky moves on to the next world every ENDLESS.worldEvery rows, blending over 3 s.
function endlessSky(E, P, dt) {
  const R = P.R, w = endlessWorld(Math.floor(P.sim.p.z / ROW_LEN));
  if (w !== E.world) { E.world = w; E.from = R.world; E.to = worldLook(w, { time: 0.5 }); E.t = 0; }
  if (E.t < 1 && E.to) { E.t = Math.min(1, E.t + dt / 3); R.world = lerpWorld(E.from, E.to, E.t * E.t * (3 - 2 * E.t)); }
}
function showEndlessResults() {
  const P = GAME.play, E = GAME.endless;
  GAME.resultsAt = 0;
  const rec = recordEndless(GAME.save, E.dist, E.drops | 0);
  persist();
  GAME.mode = 'results';
  P.paused = true; P.idle = true;
  // the run ended in a fall, so the chase camera is down in the void looking at tile undersides;
  // behind the card, look down the middle of the tunnel instead (Dec 22)
  P.camFree = [0, 0.35, -5, 0, 0, 14, 60];
  if (GAME.portal) GAME.portal.gameplayStop();
  GAME.ui.endlessResults(E.dist, rec);
}

function goldsOf(sim) {
  const golds = sim.level.items.filter((it) => it.kind === ITEM.GOLD);
  return [0, 1, 2].map((i) => !!(golds[i] && sim.collected[golds[i].id]));
}

function showResults() {
  const P = GAME.play, sim = P.sim;
  GAME.resultsAt = 0;
  const rec = recordRun(GAME.save, P.level.name, { finished: true, golds: goldsOf(sim), drops: sim.drops, time: sim.finishTime, falls: sim.falls });
  persist();
  GAME.mode = 'results';
  P.paused = true; P.idle = true;
  if (GAME.portal) GAME.portal.gameplayStop();
  GAME.lastRun = { level: P.level.name, drops: sim.drops, doubled: false };
  GAME.ui.results(sim, rec, P.level);
}

function persist() { if (GAME.store && GAME.save) GAME.store.save(GAME.save); }

async function goMenu(mode) {
  GAME.endless = null;
  if (GAME.portal) GAME.portal.gameplayStop();
  if (!GAME.play || GAME.play.level.name !== MENU_LEVEL || GAME.play.charName !== GAME.save.blob) {
    GAME.play = await makeLevelPlay(MENU_LEVEL, GAME.save.blob);
  }
  GAME.play.paused = false; GAME.play.idle = false; GAME.play.camOverride = null;
  GAME.mode = mode;
  if (GAME.audio) GAME.audio.music(0);
  GAME.ui.show(mode);
}

// An ad break may play before the next round when the player goes on from a results screen
// (the portal decides whether one really plays; the stub never shows one).
async function afterBreak(fn) {
  if (GAME.portal && GAME.mode === 'results') { GAME.mode = 'break'; await GAME.portal.commercialBreak(); }
  return fn();
}

const GAMEAPI = {
  goHome: () => goMenu('home'),
  goMap: () => { GAME.ui.mapWorld = GAME.level && /^w(\d)/.test(GAME.level.name) ? +GAME.level.name[1] : GAME.ui.mapWorld; return goMenu('map'); },
  async goCloset() {
    GAME.ui.closetIx = Math.max(0, CHAR_ORDER.indexOf(GAME.save.blob));
    await GAMEAPI.closetShow(GAME.save.blob);
    GAME.mode = 'closet'; GAME.ui.show('closet');
  },
  async closetShow(blob) {
    const token = GAME.closetToken = (GAME.closetToken || 0) + 1;
    const P = await makeLevelPlay(CLOSET_LEVEL, blob);
    if (token !== GAME.closetToken) return; // a later press won
    P.paused = true; P.idle = true;
    if (!blobUnlocked(GAME.save, blob)) P.look = Object.assign({}, P.look, { body: [0.18, 0.12, 0.22], belly: [0.3, 0.22, 0.34], featA: [0.16, 0.1, 0.2], featB: [0.2, 0.14, 0.24], glow: [0.1, 0.06, 0.14] });
    // one frame now, so the camera and blob are placed before the first draw
    closetCam(P);
    playFrame(P, 1 / 60, null);
    GAME.play = P;
  },
  startLevel: (name) => startLevel(name),
  restart: () => afterBreak(() => (GAME.endless || GAME.level.name === 'endless' ? startEndless() : startLevel(GAME.level.name))),
  startEndless: () => startEndless(),
  endlessOpen: () => endlessUnlocked(GAME.save),
  nextLevel: () => { const i = LEVEL_ORDER.indexOf(GAME.level.name); if (i >= 0 && i + 1 < LEVEL_ORDER.length) return afterBreak(() => startLevel(LEVEL_ORDER[i + 1])); },
  pause(on) {
    if (GAME.mode !== 'play' && GAME.mode !== 'pause') return;
    GAME.play.paused = on; GAME.mode = on ? 'pause' : 'play';
    GAME.input.clear(); if (GAME.touch) GAME.touch.reset();
    GAME.ui.show(on ? 'pause' : 'hud');
    if (on) persist();
    if (GAME.portal) { if (on) GAME.portal.gameplayStop(); else GAME.portal.gameplayStart(); }
  },
  // Skip after many falls (F13). On a portal it is a rewarded ad the player picks; with no portal it is free.
  async skipLevel() {
    if (GAME.portal && GAME.portal.canReward()) { if (!(await GAME.portal.rewardedBreak())) return false; }
    recordSkip(GAME.save, GAME.level.name); persist();
    const i = LEVEL_ORDER.indexOf(GAME.level.name);
    if (i >= 0 && i + 1 < LEVEL_ORDER.length) await startLevel(LEVEL_ORDER[i + 1]);
    return true;
  },
  canReward: () => !!(GAME.portal && GAME.portal.canReward()),
  // Rewarded double drops on the results screen; resolves to what changed, or null with no reward.
  async doubleDrops() {
    const run = GAME.lastRun;
    if (!run || run.doubled || !GAMEAPI.canReward() || !canDouble(GAME.save, run.level, run.drops)) return null;
    if (!(await GAME.portal.rewardedBreak())) return null;
    run.doubled = true;
    const r = recordDouble(GAME.save, run.level, run.drops);
    persist();
    return Object.assign({ drops: run.drops * 2 }, r);
  },
  mapPreview() {},
  applySettings() { if (GAME.scaler) GAME.scaler.reset(); resize(); if (GAME.audio) GAME.audio.setVolumes(GAME.save.settings); },
  persist,
  eraseProgress() { const keep = GAME.save.settings; GAME.save = newSave(); GAME.save.settings = keep; persist(); GAMEAPI.goHome(); },
  hasLevel,
  goldsOf,
  audioTap: () => GAME.audio && GAME.audio.play('tap'),
};

function loadBar(f) { const b = document.querySelector('#load .bar i'); if (b) b.style.width = Math.round(f * 100) + '%'; }

async function boot() {
  const canvas = document.getElementById('c');
  // the portal's SDK starts first (a failed or missing SDK never stops the game)
  GAME.portal = makePortal(window, {
    mute: (on) => GAME.audio && GAME.audio.mute('ad', on),
    block: (on) => { if (GAME.input) { GAME.input.enabled = !on; GAME.input.clear(); } if (GAME.touch) GAME.touch.reset(); if (GAME.ui) GAME.ui.root.classList.toggle('ad', on); },
  });
  await GAME.portal.init();
  loadBar(0.3);
  GAME.R = makeRenderer(canvas);
  if (!GAME.R) { document.body.classList.add('nogl'); return; }
  loadBar(0.55);
  await probeDevWorlds();
  GAME.store = makeStore();
  GAME.save = GAME.store.load();
  GAME.input = makeInput(window);
  GAME.scaler = makeScaler();
  GAME.audio = makeAudio();
  GAME.audio.setVolumes(GAME.save ? GAME.save.settings : { music: 0.6, sfx: 0.8 });
  // sound may only start after the player's first tap or key press
  const unlock = () => GAME.audio.unlock();
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  window.addEventListener('resize', resize);
  resize();
  Object.assign(GAME, GAMEAPI);
  // live getters (Object.assign would copy today's values, and erasing progress makes a new save object)
  Object.defineProperty(GAMEAPI, 'save', { get: () => GAME.save });
  Object.defineProperty(GAMEAPI, 'level', { get: () => GAME.level });
  GAME.ui = makeUI(GAMEAPI);
  GAME.touch = makeTouch(GAME.input, GAME.ui);
  GAME.input.onPause = () => {
    if (GAME.ui.screens.settings.classList.contains('on')) GAME.ui.hideSettings();
    else if (GAME.mode === 'play') GAMEAPI.pause(true);
    else if (GAME.mode === 'pause') GAMEAPI.pause(false);
    else if (GAME.mode === 'map' || GAME.mode === 'closet') GAMEAPI.goHome();
  };
  // pause when the tab or window loses focus
  const autoPause = () => { if (GAME.mode === 'play') GAMEAPI.pause(true); };
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); GAME.audio.mute('hidden', document.hidden); });
  menuKeys();
  const q = new URLSearchParams(location.search);
  if (q.has('level')) {
    // dev and test entry: straight into a level, optionally as another blob
    if (q.get('char')) GAME.save.blob = q.get('char');
    await startLevel(q.get('level'), q.get('char') || 'goob');
    if (q.has('nohud')) GAME.ui.show(null);
  } else if (q.get('screen') === 'map') await GAMEAPI.goMap();
  else if (q.get('screen') === 'closet') await GAMEAPI.goCloset();
  else await GAMEAPI.goHome();
  if (q.has('manual')) GAME.manual = true;
  devPanelInit();
  devLiveInit();
  loadBar(1);
  // the first frame is drawn before the loading screen fades, so nothing flashes
  requestAnimationFrame((t) => {
    frame(t);
    const L = document.getElementById('load');
    if (L) { L.classList.add('gone'); setTimeout(() => L.remove(), 400); }
    GAME.portal.loadingDone();
  });
  window.__goo.ready = true;
}

// Arrow keys and Enter move round the buttons of menus (not while playing).
function menuKeys() {
  window.addEventListener('keydown', (e) => {
    if (GAME.mode === 'play' || (GAME.input && !GAME.input.enabled)) return;
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
    const d = dirs[e.code];
    if (!d) return;
    e.preventDefault();
    const layer = GAME.ui.screens.settings.classList.contains('on') ? GAME.ui.screens.settings : GAME.ui.screens[GAME.ui.cur];
    if (!layer) return;
    const btns = [...layer.querySelectorAll('button:not([disabled]), input')].filter((b) => b.offsetParent !== null);
    if (!btns.length) return;
    const cur = document.activeElement && btns.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { btns[0].focus(); return; }
    if (cur.tagName === 'INPUT' && d[0]) return; // sliders take left/right
    const r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    let best = null, bestS = 1e9;
    for (const b of btns) {
      if (b === cur) continue;
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
      const along = x * d[0] + y * d[1], across = Math.abs(x * d[1] - y * d[0]);
      if (along <= 4) continue;
      const sc = along + across * 2;
      if (sc < bestS) { bestS = sc; best = b; }
    }
    if (best) best.focus();
  });
}

// Test hooks (used by tools/shoot.mjs). Harmless in the shipped game.
window.__goo = {
  ready: false,
  manual(on) { GAME.manual = on !== false; },
  // run whole frames (auto quality, logic, draw) on a made-up clock: n frames, ms apart
  // Performance check: n frames of logic + draw-call building with the loaded bot path as input.
  // Returns per-frame JS ms (sorted) and the largest draw-call, instance and triangle counts seen.
  // tiny: draw into a 96x64 canvas, so the CPU-raster test browser does not hold the page up
  // waiting for pixels (the draw calls, instances and uniforms are the same at any size).
  bench(n, tiny) {
    if (tiny) rendererResize(GAME.R, 96, 64, 1);
    const ms = new Float64Array(n); let dc = 0, inst = 0, tris = 0, worst = 0, worstAt = -1, worstZ = 0;
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      tick(1 / 60, pathPilot);
      playRender(GAME.play);
      ms[i] = performance.now() - t0;
      if (ms[i] > worst) { worst = ms[i]; worstAt = i; worstZ = GAME.play.sim.p.z; }
      const s = GAME.R.stats; dc = Math.max(dc, s.drawCalls); inst = Math.max(inst, s.instances); tris = Math.max(tris, s.tris);
    }
    ms.sort();
    if (tiny) resize();
    return { med: ms[n >> 1], p95: ms[Math.floor(n * 0.95)], max: ms[n - 1], worstAt, worstZ, drawCalls: dc, instances: inst, tris: Math.round(tris) };
  },
  frames(n, ms) { let t = GAME.last || 1000; for (let i = 0; i < n; i++) { t += ms; frameAt(t); } },
  // Advance game time by `sec` in 1/60 s frames with the given input (object or function of sim steps).
  // Does not draw: call render() before a screenshot (queued draws slow the software renderer down).
  advance(sec, input) {
    const n = Math.max(1, Math.round(sec * 60));
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      const inp = input === 'auto' ? autoPilot(GAME.play.sim) : input === 'path' ? pathPilot : typeof input === 'function' ? input(GAME.play.sim) : (input || { steer: 0, jump: false, duck: false });
      tick(1 / 60, inp);
    }
    const t1 = performance.now();
    return { simMs: t1 - t0 };
  },
  // replay a recorded bot path (levels/paths/*.json "actions"): advance(sec, 'path') / pathUntil(expr)
  loadPath(str) { PATH_ACTS.length = 0; for (const m of str.matchAll(/([a-g])(\d*)/g)) { const n = m[2] ? +m[2] : 1; for (let k = 0; k < n; k++) PATH_ACTS.push('abcdefg'.indexOf(m[1])); } },
  pathUntil(expr, maxSec) {
    const f = new Function('s', 'return ' + expr);
    for (let i = 0; i < (maxSec || 30) * 60; i++) { if (f(this.state())) { GAME.ui.hud(GAME.play.sim); return true; } playFrame(GAME.play, 1 / 60, pathPilot); }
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
  portal() { const P = GAME.portal; return { kind: P.kind, playing: P.playing, inBreak: P.inBreak, log: P.log.slice() }; },
  mode() { return GAME.mode; },
  ui(fn) { return fn(GAME); },
  go(screen) { return screen === 'map' ? GAMEAPI.goMap() : screen === 'closet' ? GAMEAPI.goCloset() : GAMEAPI.goHome(); },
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

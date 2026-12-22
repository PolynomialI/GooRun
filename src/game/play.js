'use strict';
// A running level: owns the sim, interpolation, camera, blob visuals and effects.

const BLOB_LOOKS = {
  goob:    { body: hex('#86e34a'), belly: hex('#d4f78a'), featA: hex('#5cc23a'), featB: hex('#ffffff'), glow: hex('#5fd13a') },
  frog:    { body: hex('#45c46b'), belly: hex('#eaf8c6'), featA: hex('#3fb862'), featB: hex('#2c5a33'), glow: hex('#36ad57') },
  fox:     { body: hex('#ff8c3e'), belly: hex('#fff1dc'), featA: hex('#fff1dc'), featB: hex('#3a2622'), glow: hex('#ff7a2a') },
  puffer:  { body: hex('#ffe07a'), belly: hex('#fff8d8'), featA: hex('#f3ad45'), featB: hex('#e2775e'), glow: hex('#ffcf45') },
  octopus: { body: hex('#9d70f2'), belly: hex('#dccbff'), featA: hex('#8a5ce2'), featB: hex('#ffffff'), glow: hex('#8b5cf0') },
  penguin: { body: hex('#2f3c72'), belly: hex('#ffffff'), featA: hex('#26315e'), featB: hex('#ff9a1f'), glow: hex('#4b5ba6') },
  bat:     { body: hex('#7c3c70'), belly: hex('#cd8fbd'), featA: hex('#47203f'), featB: hex('#ffffff'), glow: hex('#8f4a82') },
  snail:   { body: hex('#ffc49c'), belly: hex('#ffe5d2'), featA: hex('#cf6a5c'), featB: hex('#f6c0a8'), glow: hex('#ffa47c') },
};

// A snapshot of what the renderer needs from one sim step. Written into a reused object (two per
// play, swapped each step), so stepping makes no garbage.
const SNAP_NUM = ['x', 'y', 'z', 'ox', 'oy', 'nx', 'ny', 'cx', 'cy', 'h', 'vl', 'vh', 'vz', 'sq', 'sqv', 'lean', 'jigX', 'jigZ', 'landT', 'cling'];
function snapInto(sim, o) {
  const p = sim.p, a = sim.anim;
  o.x = p.x; o.y = p.y; o.z = p.z; o.ox = p.ox; o.oy = p.oy; o.nx = p.nx; o.ny = p.ny; o.cx = p.cx; o.cy = p.cy; o.h = p.h;
  o.vl = p.vl; o.vh = p.vh; o.vz = p.vz; o.grounded = p.grounded; o.falling = p.falling || sim.respawnTimer > 0;
  o.sq = a.squash.x; o.sqv = a.squash.v; o.lean = a.lean.x; o.jigX = a.jigX.x; o.jigZ = a.jigZ.x; o.landT = a.landT; o.cling = +p.cling || 0;
  return o;
}
function newSnap() { const o = { grounded: false, falling: false }; for (const k of SNAP_NUM) o[k] = 0.5; return o; }
function snapOf(sim) { return snapInto(sim, newSnap()); }

function lerpSnap(a, b, t, out) {
  for (let i = 0; i < SNAP_NUM.length; i++) { const k = SNAP_NUM[i], va = a[k]; out[k] = va + (b[k] - va) * t; }
  out.grounded = b.grounded; out.falling = b.falling;
  // normals: renormalise
  let l = Math.hypot(out.nx, out.ny) || 1; out.nx /= l; out.ny /= l;
  l = Math.hypot(out.cx, out.cy) || 1; out.cx /= l; out.cy /= l;
  return out;
}

function makePlay(R, level, charName) {
  const sim = createSim(level, charName);
  const P = {
    R, level, sim, charName, loop: { acc: 0 }, cam: makeCamera(),
    prev: snapOf(sim), cur: snapOf(sim), view: null, snap: true,
    blobUp: { x: Math.atan2(sim.p.ny, sim.p.nx), v: 0 },
    blinkT: 2.0, paused: false, look: BLOB_LOOKS[charName] || BLOB_LOOKS.goob,
    onEvent: null, cpTimes: [], speedRatio: 0, moteT: 0, flapT: 0, puffV: 0, curlV: 0, runPh: 0, airV: 0, flailT: 0, flipT: 0, flipDur: 0, flipOn: false, flipA: 0,
  };
  P.view = snapInto(sim, newSnap());
  rendererSetBlob(R, charName);
  rendererSetLevel(R, level);
  return P;
}

function playStep(P, input) {
  const old = P.prev; P.prev = P.cur;
  simStep(P.sim, input);
  P.cur = snapInto(P.sim, old);
  const evs = P.sim.events;
  for (let i = 0; i < evs.length; i++) {
    if (evs[i].type === EV.RESPAWN) P.snap = true;
    playEvent(P, evs[i]);
    if (P.onEvent) P.onEvent(evs[i]);
    if (P.onSound) P.onSound(evs[i]);
  }
  evs.length = 0;
}

// Advance by a frame: fixed steps for the sim, then visuals with the real frame dt.
function playFrame(P, dt, input) {
  let alpha = 1;
  // input may be a function of the sim, read every fixed step (used to replay recorded bot paths exactly)
  if (!P.paused) alpha = runFixed(P.loop, dt, () => playStep(P, typeof input === 'function' ? input(P.sim) : input));
  // idle: the sim is held but the blob still breathes and blinks (closet, results)
  playVisuals(P, P.paused && !P.idle ? 0 : dt, alpha);
}

const _blob = { body: null };
function playVisuals(P, dt, alpha) {
  const R = P.R, sim = P.sim;
  const v = lerpSnap(P.prev, P.cur, P.snap ? 1 : alpha, P.view);
  R.time += dt;
  // camera
  const base = sim.level.rowSpeed[clamp(Math.floor(v.z / ROW_LEN), 0, sim.level.rows - 1)] * sim.char.run;
  P.speedRatio = (v.vz - base) / (base * TUNE.speedBoost);
  R.speedFx = clamp(P.speedRatio, 0, 1) * (P.paused ? 0 : 1);
  cameraUpdate(P.cam, {
    x: v.x, y: v.y, z: v.z, nx: v.nx, ny: v.ny, cx: v.cx, cy: v.cy, h: v.h, vz: v.vz,
    speedRatio: P.speedRatio, falling: v.falling, snap: P.snap,
  }, dt);
  // opening swoop (Dec 22): the camera starts high and further back and settles behind the blob
  // over the first second of a run, so a level opens on a view down the tunnel instead of a cut
  P.introT = (P.introT || 0) + dt;
  if (P.introT < 1.1) {
    const k = 1 - smoothstep01(P.introT, 0, 1.1), c = P.cam;
    c.eye[0] += c.up[0] * 3.2 * k; c.eye[1] += c.up[1] * 3.2 * k; c.eye[2] -= 7 * k;
  }
  if (P.snap) R.effects.trailLast = null;
  effectsUpdate(R.effects, P, R.time);
  // wind streaks flowing past at high speed (the speed "stretch trail" read from a chase camera)
  if (P.speedRatio > 0.15 && dt > 0) {
    const n = Math.floor(P.speedRatio * 3 + hash01(Math.floor(R.time * 600)) * 1.5);
    for (let i = 0; i < n; i++) {
      const k = hash01(Math.floor(R.time * 997) + i * 13), k2 = hash01(Math.floor(R.time * 991) + i * 29);
      const ang = k * Math.PI * 2, rad = 0.9 + k2 * 1.4;
      const ex = P.cam.eye[0], ey = P.cam.eye[1];
      fxSpawn(R, 3, ex + Math.cos(ang) * rad, ey + Math.sin(ang) * rad, P.cam.eye[2] + 4 + k2 * 10, 0, 0, -v.vz * 0.9, 0, 0, 0,
        0.25, 0.045, 1, 0.97, 0.92, 0.8 * Math.min(1, P.speedRatio));
    }
  }
  // glitter motes drifting in the air around the tunnel, catching the light
  P.moteT -= dt;
  while (P.moteT < 0) {
    P.moteT += 0.07;
    const k = hash01(Math.floor(R.time * 1000) + 17), k2 = hash01(Math.floor(R.time * 1000) + 91);
    const ang = k * Math.PI * 2, rad = 1.0 + k2 * 2.2;
    fxSpawn(R, 2, Math.cos(ang) * rad, Math.sin(ang) * rad, v.z + 12 + k * 40, (k2 - 0.5) * 0.3, 0.15, -0.4, 0, 0, 0,
      2.5, 0.05 + k2 * 0.05, 1, 0.93, 0.8, 0.7);
  }
  if (P.snap) { P.blobUp.x = Math.atan2(v.ny, v.nx); P.blobUp.v = 0; P.cam.roll.x = Math.atan2(v.cy, v.cx); P.cam.roll.v = 0; }
  P.snap = false;
  fxUpdate(R, dt);
  // blob frame: up eased quickly towards the floor normal (wraps round corners smoothly)
  const target = v.cling ? Math.atan2(-v.ny, -v.nx) : Math.atan2(v.ny, v.nx);
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  for (let i = 0; i < sub; i++) {
    const err = wrapAngle(target - P.blobUp.x);
    P.blobUp.v += (900 * err - 2 * 30 * P.blobUp.v) * (dt / sub);
    P.blobUp.x += P.blobUp.v * (dt / sub);
  }
  const ux = Math.cos(P.blobUp.x), uy = Math.sin(P.blobUp.x);
  const b = _blob;
  // the roll: angle about the blob's right axis, 0 on the ground. No stretching back and forth any
  // more (owner, Dec 21): the body keeps its shape in the air and rolls once instead.
  if (P.flipOn && !v.grounded && !v.falling && !v.cling) {
    P.flipT += dt;
    const k = clamp(P.flipT / Math.max(0.3, P.flipDur * 0.8), 0, 1);
    P.flipA = Math.PI * 2 * (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  } else {
    P.flipOn = P.flipOn && !v.grounded && !v.falling;
    // a roll cut short (a landing on something high, or a fall) turns the rest of the way quickly
    const rest = P.flipA > Math.PI ? Math.PI * 2 : 0;
    P.flipA += (rest - P.flipA) * Math.min(1, dt * 18);
    if (Math.abs(P.flipA - rest) < 1e-3) P.flipA = 0;
  }
  const fc = Math.cos(P.flipA), fs = Math.sin(P.flipA);
  // up' = up cos + fwd sin, fwd' = fwd cos - up sin (fwd is +z)
  b.ux = ux * fc; b.uy = uy * fc; b.uz = fs;
  b.fx = -ux * fs; b.fy = -uy * fs; b.fz = fc;
  b.rx = -uy; b.ry = ux; b.rz = 0; // right = fwd x up (unchanged by the roll)
  // squash on landing only (critically damped: one soft squash, no wobble)
  b.sy = clamp(1 + v.sq, 0.6, 1.25);
  // running: a little hop in each stride instead of a stretch
  const walkK = v.grounded ? clamp(Math.abs(v.vz) / 6, 0, 1) : 0;
  const bob = Math.abs(Math.sin(P.runPh)) * 0.07 * walkK;
  // place the mesh so its centre sits on the visual body centre whatever the orientation
  const cr = TUNE.radius * b.sy, sgn = v.cling ? -1 : 1;
  const cx = v.x + v.nx * (cr + bob) * sgn + v.ox, cy = v.y + v.ny * (cr + bob) * sgn + v.oy;
  b.ox = cx - b.ux * cr; b.oy = cy - b.uy * cr; b.oz = v.z - b.uz * cr;
  b.lean = v.lean; b.jigX = v.jigX * 0.5; b.jigZ = v.jigZ * 0.5;
  b.st = 1; b.sdx = 0; b.sdy = 0; b.sdz = 1;
  b.splat = clamp(-v.sq * 1.6, 0, 1);
  b.wob = 0.012 + Math.min(0.03, Math.abs(v.sqv) * 0.0035);
  P.blinkT -= dt;
  b.blink = P.blinkT < 0.12 && P.blinkT > 0 ? Math.sin((P.blinkT / 0.12) * Math.PI) : 0;
  // a squint that says something: screwed shut for a moment after bumping a bar, a happy squint at
  // the finish (after the gel references: the face reacts)
  P.squintT = Math.max(0, (P.squintT || 0) - dt);
  const happy = P.finishT != null && R.time - P.finishT < 2.5 ? 0.6 : 0;
  b.blink = Math.max(b.blink, P.squintT > 0 ? 0.9 : 0, happy);
  if (P.blinkT <= 0) P.blinkT = 2.5 + hash01(Math.floor(R.time * 10)) * 3;
  b.lookX = clamp(v.vl / TUNE.steerMax, -1, 1); b.lookY = clamp(v.vh * 0.08, -1, 1);
  const L = P.look;
  b.body = L.body; b.belly = L.belly; b.featA = L.featA; b.featB = L.featB; b.glow = L.glow;
  // character animation: wings flap (faster in the air), the puffer swells while floating, arms curl when grabbing
  const simP = P.sim.p;
  P.flapT += dt * (v.grounded ? 5 : 16);
  b.flap = Math.sin(P.flapT) * (v.grounded ? 0.18 : 0.55) + (v.grounded ? 0.1 : 0.15);
  P.puffV += ((simP.puffing ? 1 : 0) - P.puffV) * Math.min(1, dt * 12);
  b.puff = P.puffV;
  P.curlV += ((simP.grabT > 0 ? 1 : 0) - P.curlV) * Math.min(1, dt * 14);
  b.curl = P.curlV;
  limbPose(P, b, v, dt);
  // back at the checkpoint after a fall: it pops in, overshoots a little and settles (Dec 22: it
  // used to just appear, a hard cut)
  const sp = P.spawnT != null ? R.time - P.spawnT : 9;
  b.pop = sp < 0.45 ? 0.35 + 0.65 * (1 + 2.3 * Math.pow(sp / 0.45 - 1, 3) + 1.3 * Math.pow(sp / 0.45 - 1, 2)) : 1;
  P.blobView = b;
}

// Arms and legs (shader parts 10–13). On the ground the legs run in step with the distance covered
// and the arms swing against them; in the air it tucks and reaches forward as it rolls; falling into
// the void it flails. Ground and air poses blend over ~0.1 s, so take-offs and landings never snap.
const LIMB = { stride: 2.2, leg: 0.8, arm: 0.7 };
function limbPose(P, b, v, dt) {
  const air = v.falling ? 1 : v.grounded ? 0 : 1;
  P.airV += (air - P.airV) * Math.min(1, dt * 11);
  const g = 1 - P.airV;
  // ground: run cycle (slow sway when standing still, as in menus)
  const spd = Math.abs(v.vz);
  if (v.grounded) P.runPh += dt * (spd / LIMB.stride) * Math.PI * 2;
  const s = Math.sin(P.runPh), walk = clamp(spd / 6, 0, 1);
  const idle = Math.sin(P.R.time * 2.2) * 0.12 * (1 - walk);
  let legL = LIMB.leg * walk * s, legR = -LIMB.leg * walk * s;
  let armL = -LIMB.arm * walk * s + idle, armR = LIMB.arm * walk * s - idle;
  let armOut = 0.22 + 0.06 * walk, legOut = 0.04 + b.splat * 0.35;
  // air: legs tucked, arms reaching forward through the roll
  const up = clamp(v.vh / 8, -1, 1);
  P.flailT += dt;
  const fl = v.falling ? 1 : 0, wig = Math.sin(P.flailT * 16);
  // (Dec 21: with long arms and the forward roll, the arms reach forward and stay close instead of
  // spreading wide; legs tuck up under the body)
  const aLegL = 0.55 + 0.3 * Math.max(0, up), aLegR = 0.35 + 0.2 * Math.max(0, up) + fl * wig * 0.5;
  const aArmL = 0.95 + fl * wig * 0.5, aArmR = 0.95 - fl * wig * 0.5;
  const aOut = 0.38 + 0.15 * Math.max(0, up) + fl * 0.8;
  legL = legL * g + aLegL * P.airV; legR = legR * g + aLegR * P.airV;
  armL = armL * g + aArmL * P.airV; armR = armR * g + aArmR * P.airV;
  armOut = armOut * g + aOut * P.airV; legOut = legOut * g + 0.12 * P.airV;
  // arms hang on a spring (after the gel references): a landing or take-off jolts them and they
  // swing and settle in two or three wobbles instead of snapping to the pose
  const sp = P.armSp || (P.armSp = { x: 0, v: 0, vh: v.vh });
  const acc = clamp((v.vh - sp.vh) / Math.max(dt, 1e-3), -600, 600);
  sp.vh = v.vh;
  sp.v += (-170 * sp.x - 2 * 0.3 * Math.sqrt(170) * sp.v - acc * 0.0045) * dt;
  sp.x = clamp(sp.x + sp.v * dt, -0.7, 0.7);
  armOut += sp.x * 0.9; armL += sp.x * 0.45; armR += sp.x * 0.45; legOut += Math.max(0, -sp.x) * 0.25;
  // through the finish: both arms thrown up and waving (Dec 22: it used to jog on as if nothing happened)
  const since = P.finishT != null ? P.R.time - P.finishT : -1;
  if (since >= 0) {
    const ch = smooth01(since / 0.25) * (1 - smooth01((since - 2.2) / 0.5)), w = Math.sin(since * 11);
    // (raised sideways, in the frontal plane, so they show from the chase camera behind it)
    armL += (0.35 - armL) * ch; armR += (0.35 - armR) * ch;
    armOut += (2.45 + w * 0.22 - armOut) * ch;
  }
  b.legL = legL; b.legR = legR; b.armL = armL; b.armR = armR; b.armOut = armOut; b.legOut = legOut;
}

function playRender(P) {
  const R = P.R, v = P.view;
  if (P.camOverride && P.blobView) {
    // look at the blob from an offset in its own frame (used for close-up checks and menus)
    const b = P.blobView, o = P.camOverride, c = P.cam;
    const cx = b.ox + b.ux * 0.42, cy = b.oy + b.uy * 0.42, cz = b.oz;
    c.eye[0] = cx + b.rx * o[0] + b.ux * o[1]; c.eye[1] = cy + b.ry * o[0] + b.uy * o[1]; c.eye[2] = cz + o[2];
    const lo = o[4] || 0; // aim above (+) or below (-) the blob's middle
    c.target[0] = cx + b.ux * lo; c.target[1] = cy + b.uy * lo; c.target[2] = cz; c.up[0] = b.ux; c.up[1] = b.uy; c.up[2] = 0; c.fov = o[3] || 40;
  }
  if (P.camFree) {
    const o = P.camFree, c = P.cam, z = P.view.z;
    c.eye[0] = o[0]; c.eye[1] = o[1]; c.eye[2] = z + o[2]; c.target[0] = o[3]; c.target[1] = o[4]; c.target[2] = z + o[5];
    c.up[0] = 0; c.up[1] = 1; c.up[2] = 0; c.fov = o[6] || 50;
  }
  rendererDraw(R, { cam: P.cam, blob: P.sim.respawnTimer > 0 && P.sim.p.h < -2.5 ? null : P.blobView, row: Math.floor(v.z / ROW_LEN), simTime: P.sim.t, play: P });
}

const _evp = { x: 0, y: 0, z: 0 };
// ---- effects from sim events -----------------------------------------------------------------
function playEvent(P, e) {
  const R = P.R, p = P.sim.p, L = P.look;
  const nx = p.nx, ny = p.ny;
  // tangent axes on the floor: lateral (rx, ry, 0) and forward (0,0,1)
  const rx = -ny, ry = nx;
  const rng = (i) => hash01(P.sim.steps * 31 + i * 7);
  switch (e.type) {
    case EV.LAND: {
      const imp = e.a;
      if (imp < 2) break;
      const n = Math.round(clamp(imp * 0.55, 2, 9));
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + rng(i) * 0.8;
        const out = 1.8 + rng(i + 50) * 2.2 + imp * 0.12, upv = 2.2 + rng(i + 90) * 2.5;
        const lat = Math.cos(ang) * out, fwd = Math.sin(ang) * out;
        // start at the rim of the splat so the drops are visible from the first frame
        const rr = TUNE.radius * 1.15, ol = Math.cos(ang) * rr, of = Math.sin(ang) * rr;
        fxSpawn(R, 0, p.x + nx * 0.1 + rx * ol, p.y + ny * 0.1 + ry * ol, p.z + of,
          rx * lat + nx * upv, ry * lat + ny * upv, fwd + p.vz * 0.6,
          -nx * 22, -ny * 22, 0, 0.42 + rng(i + 9) * 0.2, 0.06 + rng(i + 3) * 0.06,
          L.belly[0], L.belly[1], L.belly[2], 0.95);
      }
      for (let i = 0; i < 3; i++) {
        const lat = (i - 1) * 0.35;
        fxSpawn(R, 1, p.x + rx * lat + nx * 0.12, p.y + ry * lat + ny * 0.12, p.z - 0.15,
          rx * lat * 3.5 + nx * 0.8, ry * lat * 3.5 + ny * 0.8, p.vz * 0.75, 0, 0, 0, 0.5, 0.42 + imp * 0.02,
          1, 0.94, 0.95, 0.55);
      }
      break;
    }
    case EV.BOUNCE: {
      P.lastBounce = { row: Math.floor(p.z / ROW_LEN), col: p.c, t: P.sim.t };
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const out = 3 + rng(i) * 2;
        fxSpawn(R, 0, p.x, p.y, p.z, rx * Math.cos(ang) * out + nx * 3, ry * Math.cos(ang) * out + ny * 3, Math.sin(ang) * out + p.vz * 0.5,
          -nx * 22, -ny * 22, 0, 0.5, 0.07, L.belly[0], L.belly[1], L.belly[2], 0.95);
      }
      break;
    }
    case EV.CHECK: P.cpTimes[e.a - 1] = R.time; break;
    case EV.RESPAWN: {
      P.spawnT = R.time;
      // a ring of goo drops flung out as it pops back in
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 + rng(i) * 0.5, out = 2.2 + rng(i + 20) * 1.5, upv = 2.5 + rng(i + 40) * 2;
        fxSpawn(R, 0, p.x + nx * 0.3, p.y + ny * 0.3, p.z, rx * Math.cos(ang) * out + nx * upv, ry * Math.cos(ang) * out + ny * upv, Math.sin(ang) * out + p.vz * 0.5,
          -nx * 20, -ny * 20, 0, 0.45 + rng(i + 9) * 0.2, 0.07 + rng(i + 3) * 0.05, L.belly[0], L.belly[1], L.belly[2], 0.95);
      }
      break;
    }
    case EV.PICK: {
      const it = P.sim.level.items[e.a];
      itemWorld(P.sim, it, _evp);
      const gold = e.b === ITEM.GOLD, ring = e.b === ITEM.RING;
      const cr = gold ? [1, 0.82, 0.3] : [0.55, 0.65, 1];
      const n = gold ? 22 : ring ? 16 : 8;
      for (let i = 0; i < n; i++) {
        const ang = rng(i) * Math.PI * 2, el = rng(i + 30) - 0.5, sp = (gold ? 3.5 : 2.2) * (0.6 + rng(i + 60));
        fxSpawn(R, 2, _evp.x, _evp.y, _evp.z, Math.cos(ang) * sp, Math.sin(ang) * sp, p.vz * 0.8 + el * sp, 0, 0, 0,
          0.35 + rng(i + 9) * 0.25, gold ? 0.13 : 0.09, cr[0], cr[1], cr[2], 0.95);
      }
      break;
    }
    case EV.BUMP: {
      P.squintT = 0.45;
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2;
        fxSpawn(R, 2, p.x + nx * 0.8, p.y + ny * 0.8, p.z + 0.4, rx * Math.cos(ang) * 2 + nx * Math.sin(ang) * 2, ry * Math.cos(ang) * 2 + ny * Math.sin(ang) * 2, p.vz,
          0, 0, 0, 0.45, 0.1, 1, 0.95, 0.6, 0.95);
      }
      break;
    }
    case EV.CRUMBLE: {
      const P2 = P.sim.P;
      for (let i = 0; i < 6; i++) {
        const lat = (rng(i) - 0.5) * 1.2;
        fxSpawn(R, 1, p.x + rx * lat, p.y + ry * lat, (e.a + 0.5) * ROW_LEN + (rng(i + 4) - 0.5), rx * lat + nx * 0.5, ry * lat + ny * 0.5, 0,
          -nx * 2, -ny * 2, 0, 0.6, 0.3, 0.6 + R.world.tileBase[0] * 0.4, 0.6 + R.world.tileBase[1] * 0.4, 0.6 + R.world.tileBase[2] * 0.4, 0.6);
      }
      void P2;
      break;
    }
    case EV.FINISH: {
      P.finishT = R.time;
      const z = P.sim.level.finishRow * ROW_LEN;
      for (let i = 0; i < 70; i++) {
        const ang = rng(i) * Math.PI * 2, rad = rng(i + 40) * 2.2, sp = 2 + rng(i + 80) * 4;
        const hue = rng(i + 3);
        const cr = 0.55 + 0.45 * Math.cos(6.283 * hue), cg = 0.55 + 0.45 * Math.cos(6.283 * (hue + 0.33)), cb = 0.55 + 0.45 * Math.cos(6.283 * (hue + 0.67));
        fxSpawn(R, 2, Math.cos(ang) * rad, Math.sin(ang) * rad, z, Math.cos(ang) * sp, Math.sin(ang) * sp, p.vz * 0.6 + (rng(i + 7) - 0.3) * 5,
          0, 0, 0, 0.9 + rng(i + 5) * 0.6, 0.11 + rng(i + 2) * 0.08, cr, cg, cb, 1);
      }
      break;
    }
    case EV.JUMP: {
      // a forward roll through the air, timed to end just before the landing (vh up, then down)
      const vh = e.a || 8, gu = TUNE.gravUp, gd = TUNE.gravDown, hang = P.sim.char.hang || 1;
      P.flipDur = (vh / gu + vh / Math.sqrt(gu * gd)) * hang * hang;
      P.flipT = 0; P.flipOn = true;
      for (let i = 0; i < 3; i++) {
        fxSpawn(R, 0, p.x, p.y, p.z - 0.2, rx * (rng(i) - 0.5) * 2 + nx * 1.2, ry * (rng(i) - 0.5) * 2 + ny * 1.2, p.vz * 0.4,
          -nx * 20, -ny * 20, 0, 0.3, 0.05, L.belly[0], L.belly[1], L.belly[2], 0.9);
      }
      break;
    }
  }
}

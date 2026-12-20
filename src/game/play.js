'use strict';
// A running level: owns the sim, interpolation, camera, blob visuals and effects.

const BLOB_LOOKS = {
  goob: { body: hex('#8be04e'), belly: hex('#c8f27e'), featA: hex('#6cc23a'), featB: hex('#ffffff'), glow: hex('#3f8f1c') },
};

function snapOf(sim) {
  const p = sim.p, a = sim.anim;
  return {
    x: p.x, y: p.y, z: p.z, ox: p.ox, oy: p.oy, nx: p.nx, ny: p.ny, cx: p.cx, cy: p.cy, h: p.h,
    vl: p.vl, vh: p.vh, vz: p.vz, grounded: p.grounded, falling: p.falling || sim.respawnTimer > 0,
    sq: a.squash.x, sqv: a.squash.v, lean: a.lean.x, jigX: a.jigX.x, jigZ: a.jigZ.x, landT: a.landT, cling: p.cling,
  };
}

function lerpSnap(a, b, t, out) {
  for (const k in b) {
    const va = a[k], vb = b[k];
    out[k] = typeof vb === 'number' ? va + (vb - va) * t : vb;
  }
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
    onEvent: null,
  };
  P.view = Object.assign({}, P.cur);
  rendererSetBlob(R, charName);
  rendererSetLevel(R, level);
  return P;
}

function playStep(P, input) {
  P.prev = P.cur;
  simStep(P.sim, input);
  P.cur = snapOf(P.sim);
  const evs = P.sim.events;
  for (let i = 0; i < evs.length; i++) {
    if (evs[i].type === EV.RESPAWN) P.snap = true;
    playEvent(P, evs[i]);
    if (P.onEvent) P.onEvent(evs[i]);
  }
  evs.length = 0;
}

// Advance by a frame: fixed steps for the sim, then visuals with the real frame dt.
function playFrame(P, dt, input) {
  let alpha = 1;
  if (!P.paused) alpha = runFixed(P.loop, dt, () => playStep(P, input));
  playVisuals(P, P.paused ? 0 : dt, alpha);
}

const _blob = { body: null };
function playVisuals(P, dt, alpha) {
  const R = P.R, sim = P.sim;
  const v = lerpSnap(P.prev, P.cur, P.snap ? 1 : alpha, P.view);
  R.time += dt;
  // camera
  const base = sim.level.rowSpeed[clamp(Math.floor(v.z / ROW_LEN), 0, sim.level.rows - 1)] * sim.char.run;
  cameraUpdate(P.cam, {
    x: v.x, y: v.y, z: v.z, nx: v.nx, ny: v.ny, cx: v.cx, cy: v.cy, h: v.h, vz: v.vz,
    speedRatio: (v.vz - base) / (base * TUNE.speedBoost), falling: v.falling, snap: P.snap,
  }, dt);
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
  b.ux = ux; b.uy = uy; b.uz = 0;
  b.fx = 0; b.fy = 0; b.fz = 1;
  b.rx = -uy; b.ry = ux; b.rz = 0; // right = fwd x up
  // squash and stretch
  b.sy = clamp(1 + v.sq, 0.45, 1.6);
  // place the mesh so its centre sits on the visual body centre whatever the (eased) orientation
  const cr = TUNE.radius * b.sy, sgn = v.cling ? -1 : 1;
  const cx = v.x + v.nx * cr * sgn + v.ox, cy = v.y + v.ny * cr * sgn + v.oy;
  b.ox = cx - ux * cr; b.oy = cy - uy * cr; b.oz = v.z;
  b.lean = v.lean; b.jigX = v.jigX; b.jigZ = v.jigZ;
  // stretch along velocity (local frame), volume kept in the shader
  const lx = v.vl * 0.55, ly = v.grounded ? 0 : v.vh, lz = v.vz * 0.35;
  const sp = Math.hypot(lx, ly, lz);
  const st = clamp(1 + TUNE.stretchPer * sp, 1, TUNE.stretchMax);
  b.st = st; b.sdx = sp > 1e-3 ? lx / sp : 0; b.sdy = sp > 1e-3 ? ly / sp : 0; b.sdz = sp > 1e-3 ? lz / sp : 1;
  b.splat = clamp(-v.sq * 1.6, 0, 1);
  b.wob = 0.012 + Math.min(0.03, Math.abs(v.sqv) * 0.0035);
  P.blinkT -= dt;
  b.blink = P.blinkT < 0.12 && P.blinkT > 0 ? Math.sin((P.blinkT / 0.12) * Math.PI) : 0;
  if (P.blinkT <= 0) P.blinkT = 2.5 + hash01(Math.floor(R.time * 10)) * 3;
  b.lookX = clamp(v.vl / TUNE.steerMax, -1, 1); b.lookY = clamp(v.vh * 0.08, -1, 1);
  const L = P.look;
  b.body = L.body; b.belly = L.belly; b.featA = L.featA; b.featB = L.featB; b.glow = L.glow;
  P.blobView = b;
}

function playRender(P) {
  const R = P.R, v = P.view;
  rendererDraw(R, { cam: P.cam, blob: P.sim.respawnTimer > 0 && P.sim.p.h < -2.5 ? null : P.blobView, row: Math.floor(v.z / ROW_LEN), simTime: P.sim.t });
}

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
        fxSpawn(R, 1, p.x + rx * lat + nx * 0.1, p.y + ry * lat + ny * 0.1, p.z - 0.1,
          rx * lat * 3 + nx * 0.6, ry * lat * 3 + ny * 0.6, p.vz * 0.7, 0, 0, 0, 0.45, 0.32 + imp * 0.015,
          1, 0.95, 0.92, 0.35);
      }
      break;
    }
    case EV.BOUNCE: {
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const out = 3 + rng(i) * 2;
        fxSpawn(R, 0, p.x, p.y, p.z, rx * Math.cos(ang) * out + nx * 3, ry * Math.cos(ang) * out + ny * 3, Math.sin(ang) * out + p.vz * 0.5,
          -nx * 22, -ny * 22, 0, 0.5, 0.07, L.belly[0], L.belly[1], L.belly[2], 0.95);
      }
      break;
    }
    case EV.JUMP: {
      for (let i = 0; i < 3; i++) {
        fxSpawn(R, 0, p.x, p.y, p.z - 0.2, rx * (rng(i) - 0.5) * 2 + nx * 1.2, ry * (rng(i) - 0.5) * 2 + ny * 1.2, p.vz * 0.4,
          -nx * 20, -ny * 20, 0, 0.3, 0.05, L.belly[0], L.belly[1], L.belly[2], 0.9);
      }
      break;
    }
  }
}

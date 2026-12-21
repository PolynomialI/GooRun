'use strict';
// The game simulation. Fixed step, deterministic, no DOM/GL. Runs in the browser and in Node.

const STEP = 1 / 120;

// Movement tuning. Mutable at runtime by the dev tuning panel; see PLAN.md section 3 for the log.
const TUNE = {
  // one jump height every time (no short hop: the owner asked for a fixed, much higher jump with
  // time to steer in the air, Dec 21). Peaks are still capped below the tunnel's centre.
  gravUp: 15, gravDown: 22,
  jumpH: 2.3,
  coyote: 0.10, buffer: 0.12,
  steerMax: 6.5, steerAccel: 60, steerDecel: 75, airAccel: 38, iceAccel: 7,
  fwdAccel: 30, fwdDecel: 40,
  speedBoost: 0.45, speedDecay: 1.2, slowMul: 0.6, slowRecover: 0.5,
  conveyor: 4.0, moverSpeed: 1.25,
  padH: 2.6, padGrav: 0.55, capMargin: 0.35,
  bumpBack: 4, bumpStun: 0.35,
  edgeGrace: 0.08, zGrace: 0.12, edgeSave: 0.25,
  fallDepth: 3.5, fallTime: 1.2, respawnDelay: 0.75,
  crumbleDelay: 0.35, crumbleWave: 1.25, beat: 1.0, beatWarn: 0.25,
  bodyH: 0.84, slideH: 0.40, radius: 0.42,
  // visual springs (deterministic, but they never affect gameplay)
  squashK: 300, squashZ: 0.85, squashImpulse: 1.2, squashMin: 0.12, squashMax: 0.5, squashDiv: 15,
  stretchPer: 0, stretchMax: 1, jumpKick: 0,
  jigK: 170, jigZ: 0.7, leanK: 120, leanZ: 0.55, leanPer: 0.055, leanMax: 0.38,
};

// Blob characters (PLAN.md section 4).
const CHARS = {
  goob:    { run: 1.00, steer: 1.0, steerAccel: 1.0, jump: 1.00 },
  frog:    { run: 0.93, steer: 1.0, steerAccel: 1.0, jump: 1.00, hang: 1.3 }, // same height, 30% longer in the air
  fox:     { run: 1.12, steer: 1.2, steerAccel: 1.5, jump: 0.80 },
  puffer:  { run: 1.00, steer: 1.0, steerAccel: 1.0, jump: 1.00, puff: { fall: 2.0, time: 1.1 } },
  octopus: { run: 1.00, steer: 1.0, steerAccel: 1.0, jump: 1.00, grab: { reach: 0.9, low: -1.1, high: 0.3, time: 0.22 } },
  penguin: { run: 1.00, steer: 1.0, steerAccel: 1.0, jump: 1.00, iceGrip: true, slide: { speed: 1.05 } },
  bat:     { run: 1.00, steer: 1.0, steerAccel: 1.0, jump: 1.00, airJump: 0.6 },
  snail:   { run: 0.97, steer: 1.0, steerAccel: 1.0, jump: 1.00, cling: { zip: 0.22, time: 1.3, steer: 0.9 } },
};
const CHAR_ORDER = ['goob', 'frog', 'fox', 'puffer', 'octopus', 'penguin', 'bat', 'snail'];

const EV = {
  LAND: 1, JUMP: 2, CROSS: 3, FALL: 4, RESPAWN: 5, CHECK: 6, PICK: 7, BUMP: 8, BOUNCE: 9, FINISH: 10,
  CRUMBLE: 11, AIRJUMP: 12, PUFF: 13, GRAB: 14, CLING: 15, UNCLING: 16, EDGESAVE: 17,
};

function createSim(level, charName, opts) {
  opts = opts || {};
  const sim = {
    level, char: CHARS[charName] || CHARS.goob, charName: CHARS[charName] ? charName : 'goob',
    t: 0, steps: 0,
    P: makePoly(), P2: makePoly(), tmp: { x: 0, y: 0, c: 0, d: 0, h: 0 },
    p: null, anim: null,
    // progress
    checkpoint: 0, falls: 0, drops: 0, golds: 0, rings: 0, finished: false, finishTime: 0,
    collected: new Uint8Array(level.items.length),
    crumbles: [], // triggered crumble patches: {patch, row0, t0, v}
    respawnTimer: 0,
    events: [], recordEvents: opts.events !== false,
    itemsByRow: null,
  };
  // index items by row
  const ibr = new Array(level.rows);
  for (let i = 0; i < level.rows; i++) ibr[i] = null;
  for (const it of level.items) { (ibr[it.row] || (ibr[it.row] = [])).push(it); }
  sim.itemsByRow = ibr;
  sim.p = newPlayerState();
  sim.anim = { squash: { x: 0, v: 0 }, jigX: { x: 0, v: 0 }, jigZ: { x: 0, v: 0 }, lean: { x: 0, v: 0 }, landT: 9, airT: 0 };
  spawnAt(sim, 0);
  return sim;
}

function newPlayerState() {
  return {
    c: 0, d: 0, h: 0, z: 0, vl: 0, vh: 0, vz: 0,
    grounded: true, coyote: 0, buffer: 0, jumpRising: false, jumpHeld: false,
    airJumps: 0, puffTime: 0, puffing: false, grabUsed: false, grabT: 0, grabFrom: 0,
    sliding: false, cling: 0, clingT: 0, clingZip: 0, clingBase: 0,
    stun: 0, boost: 0, slowF: 1, falling: false, fallT: 0,
    frame: 0, surface: 0, onMover: -1, padFloat: false,
    // world-space snapshot (cross-section + z), and floor normal
    x: 0, y: 0, nx: 0, ny: 1, cx: 0, cy: 0, ox: 0, oy: 0, // cx/cy: camera up (held while clinging); ox/oy visual corner offset
  };
}

function spawnAt(sim, cpIndex) {
  const lv = sim.level, p = sim.p;
  let row, col;
  if (cpIndex <= 0 || !lv.checkpoints.length) { row = 0; col = lv.startCol; }
  else { const cp = lv.checkpoints[cpIndex - 1]; row = cp.row; col = cp.col; }
  const z = (row + 0.5) * ROW_LEN;
  polyAt(sim.P, lv, z, sim.t);
  const held = p.jumpHeld;
  Object.assign(p, newPlayerState());
  p.jumpHeld = held;
  p.z = z; p.c = col; p.d = sim.P.L[col] / 2; p.h = 0;
  p.vz = lv.rowSpeed[row] * sim.char.run;
  p.frame = rowFrame(lv, row);
  p.grounded = true;
  sim.crumbles.length = 0;
  updateWorldPos(sim);
}

function emit(sim, type, a, b) {
  if (sim.recordEvents) sim.events.push({ type, a: a || 0, b: b || 0, t: sim.t });
}

function updateWorldPos(sim) {
  const p = sim.p, P = sim.P;
  polyPoint(P, p.c, p.d, p.h, sim.tmp);
  p.x = sim.tmp.x; p.y = sim.tmp.y;
  p.nx = P.nx[p.c]; p.ny = P.ny[p.c];
  if (!p.cling) { p.cx = p.nx; p.cy = p.ny; }
  // visual only: push (ox, oy) that keeps the body centre at least one radius from the neighbouring
  // faces, so the blob rolls round corners instead of sinking into a wall (no allocation: hot path)
  const r = TUNE.radius, C = P.C;
  const bx0 = p.x + p.nx * r, by0 = p.y + p.ny * r;
  let bx = bx0, by = by0;
  if (!p.cling && p.h > -r) {
    for (let side = 0; side < 2; side++) {
      const nc = side === 0 ? (p.c + 1) % C : (p.c + C - 1) % C;
      const vi = side === 0 ? nc : p.c;
      if (P.k[vi] === 0) continue;
      const dist = (bx - P.vx[nc]) * P.nx[nc] + (by - P.vy[nc]) * P.ny[nc];
      if (dist < r && dist > -r) { bx += P.nx[nc] * (r - dist); by += P.ny[nc] * (r - dist); }
    }
  }
  p.ox = bx - bx0; p.oy = by - by0;
}

// --- dynamic tile state -------------------------------------------------------------

function beatOn(sim, type) {
  const n = Math.floor(sim.t / TUNE.beat);
  return type === TILE.BEAT_A ? (n & 1) === 0 : (n & 1) === 1;
}

// Crumble: touching a tile starts its whole patch falling. The touched row holds crumbleDelay, then the
// collapse runs along the patch at crumbleWave x run speed, faster than you: about 11 rows after the
// first touch the patch ahead is gone, so long patches must be left (onto a wall, or by a jump).
function crumbleState(sim, row, col) {
  const id = sim.level.crumblePatch[row * 16 + col];
  if (id < 0) return null;
  for (let i = 0; i < sim.crumbles.length; i++) if (sim.crumbles[i].patch === id) return sim.crumbles[i];
  return null;
}
function crumbleDropTime(cr, row) {
  return cr.t0 + TUNE.crumbleDelay + Math.abs(row - cr.row0) * ROW_LEN / cr.v;
}

function tileSolidNow(sim, row, col) {
  const type = tileAt(sim.level, row, col);
  if (!TILE_SOLID[type]) return false;
  if (type === TILE.CRUMBLE) {
    const cr = crumbleState(sim, row, col);
    if (cr && sim.t >= crumbleDropTime(cr, row)) return false;
  } else if (type === TILE.BEAT_A || type === TILE.BEAT_B) {
    return beatOn(sim, type);
  }
  return true;
}

// Moving tile position along its track, in columns from c0 (0 .. len-1), and velocity in columns/s.
function moverPos(sim, m, out) {
  const span = m.len - 1;
  if (span <= 0) { out.pos = 0; out.vel = 0; return out; }
  const period = 2 * span / TUNE.moverSpeed;
  let ph = (sim.t / period + (m.block * 0.137)) % 1;
  // eased ping-pong so it pauses a moment at each end
  const tri = ph < 0.5 ? ph * 2 : 2 - ph * 2;
  const e = easeInOut(tri);
  out.pos = e * span;
  // exact derivative of the cubic ease, so a rider moves with the tile
  const de = tri < 0.5 ? 12 * tri * tri : 12 * (1 - tri) * (1 - tri);
  out.vel = (ph < 0.5 ? 1 : -1) * de * 2 * span / period;
  return out;
}

const _mv = { pos: 0, vel: 0 };
// Is there something to stand on at column c, distance d, distance z? Returns tile type + 1 (0 = nothing).
function supportAt(sim, c, d, z) {
  const P = sim.P, lv = sim.level;
  if (d < -TUNE.edgeGrace || d > P.L[c] + TUNE.edgeGrace) return 0; // out past a corner, through a hole in the wall
  const rows0 = Math.floor(z / ROW_LEN), rows1 = Math.floor((z - TUNE.zGrace) / ROW_LEN);
  for (let pass = 0; pass < 2; pass++) {
    const row = pass === 0 ? rows0 : rows1;
    if (pass === 1 && row === rows0) break;
    if (tileSolidNow(sim, row, c)) return tileAt(lv, row, c) + 1;
    const C = P.C, g = TUNE.edgeGrace;
    if (d < g && P.k[c] === 0 && tileSolidNow(sim, row, (c + C - 1) % C)) return tileAt(lv, row, c - 1) + 1;
    if (d > P.L[c] - g && P.k[(c + 1) % C] === 0 && tileSolidNow(sim, row, (c + 1) % C)) return tileAt(lv, row, c + 1) + 1;
  }
  return 0;
}

// Moving tile under the player, or -1. Sets sim._moverVel (u/s along the column direction).
function moverUnder(sim, c, d, z) {
  const lv = sim.level;
  if (!lv.movers.length) return -1;
  if (d < -TUNE.edgeGrace || d > sim.P.L[c] + TUNE.edgeGrace) return -1;
  const row = Math.floor(z / ROW_LEN);
  const colPos = c + d / sim.P.L[c];
  for (let i = 0; i < lv.movers.length; i++) {
    const m = lv.movers[i];
    if (m.row !== row) continue;
    moverPos(sim, m, _mv);
    const a = m.c0 + _mv.pos, g = TUNE.edgeGrace / sim.P.L[c];
    if (colPos >= a - g && colPos <= a + 1 + g) { sim._moverVel = _mv.vel * sim.P.L[c]; return i; }
  }
  return -1;
}

// Highest a launch may take you (keeps every peak below the tunnel's centre, PLAN F7).
function launchSpeed(sim, wantH) {
  const p = sim.p;
  const cap = sim.P.apothem - TUNE.capMargin;
  const hTop = Math.min(p.h + wantH, cap);
  const rise = Math.max(0, hTop - p.h);
  return Math.sqrt(2 * TUNE.gravUp * rise);
}

// --- the step ------------------------------------------------------------------------

const _loc = { c: 0, d: 0, h: 0 };
const _pt = { x: 0, y: 0 };

// input: { steer: -1..1, jump: bool (held), duck: bool }
function simStep(sim, input) {
  const dt = STEP, lv = sim.level, p = sim.p, ch = sim.char, P = sim.P;
  sim.t += dt; sim.steps++;
  if (sim.finished) {
    // the game (not the bot) lets the blob glide on through the portal for the results screen
    if (sim.runOut && !p.falling && sim.respawnTimer <= 0) { p.z = Math.min(p.z + p.vz * dt, (lv.rows - 1) * ROW_LEN); polyAt(P, lv, p.z, sim.t); updateWorldPos(sim); animStep(sim, dt, 0, 0); }
    return;
  }

  // respawn countdown after a fall
  if (sim.respawnTimer > 0) {
    sim.respawnTimer -= dt;
    // keep falling visually
    p.vh -= TUNE.gravDown * dt; p.h += p.vh * dt; p.z += p.vz * 0.6 * dt;
    polyAt(P, lv, p.z, sim.t); updateWorldPos(sim);
    if (sim.respawnTimer <= 0) { spawnAt(sim, sim.checkpoint); emit(sim, EV.RESPAWN); }
    animStep(sim, dt, 0, 0);
    return;
  }

  const jumpPressed = input.jump && !p.jumpHeld;
  p.jumpHeld = !!input.jump;
  if (jumpPressed) p.buffer = TUNE.buffer;
  else p.buffer = Math.max(0, p.buffer - dt);
  p.coyote = Math.max(0, p.coyote - dt);

  const row0 = clamp(Math.floor(p.z / ROW_LEN), 0, lv.rows - 1);
  const prevVl = p.vl, prevVz = p.vz;

  // --- forward speed
  if (p.boost > 0) p.boost = Math.max(0, p.boost - dt / TUNE.speedDecay);
  if (p.slowF < 1 && !(p.grounded && p.surface === TILE.SLOW)) p.slowF = Math.min(1, p.slowF + dt * (1 - TUNE.slowMul) / TUNE.slowRecover);
  let target = lv.rowSpeed[row0] * ch.run * (1 + TUNE.speedBoost * p.boost) * p.slowF;
  if (p.sliding) target *= ch.slide.speed;
  if (p.stun > 0) {
    p.stun -= dt;
    p.vz = Math.min(p.vz + TUNE.fwdAccel * 0.8 * dt, 0.5 * target);
  } else if (p.vz < target) p.vz = Math.min(target, p.vz + TUNE.fwdAccel * dt);
  else p.vz = Math.max(target, p.vz - TUNE.fwdDecel * dt);

  // --- steering
  const onIce = p.grounded && p.surface === TILE.ICE && !ch.iceGrip;
  let steerMax = TUNE.steerMax * ch.steer;
  if (p.cling) steerMax *= ch.cling.steer;
  const want = clamp(input.steer || 0, -1, 1) * steerMax;
  let acc;
  if (!p.grounded && !p.cling) acc = TUNE.airAccel * ch.steerAccel;
  else if (onIce) acc = TUNE.iceAccel;
  else acc = (Math.abs(want) > Math.abs(p.vl) && want * p.vl >= 0 ? TUNE.steerAccel : TUNE.steerDecel) * ch.steerAccel;
  if (p.grabT > 0) acc = 0;
  if (p.vl < want) p.vl = Math.min(want, p.vl + acc * dt);
  else if (p.vl > want) p.vl = Math.max(want, p.vl - acc * dt);

  // --- penguin slide
  p.sliding = !!(ch.slide && input.duck && p.grounded);

  // --- jumping
  const v0 = Math.sqrt(2 * TUNE.gravUp * TUNE.jumpH * ch.jump);
  if (p.buffer > 0 && p.stun <= 0 && p.grabT <= 0) {
    if (p.grounded || p.coyote > 0 || p.cling === 2) {
      const wasCling = p.cling === 2;
      if (wasCling) endCling(sim);
      else {
        p.vh = Math.min(v0, launchSpeed(sim, TUNE.jumpH * ch.jump)) / (ch.hang || 1);
        p.grounded = false; p.coyote = 0; p.buffer = 0; p.jumpRising = true;
        p.airJumps = ch.airJump ? 1 : 0; p.grabUsed = false;
        p.puffTime = ch.puff ? ch.puff.time : 0;
        sim.anim.squash.v += TUNE.jumpKick; // a little stretch kick on take-off: it wobbles in the air
        emit(sim, EV.JUMP, p.vh);
      }
    } else if (ch.airJump && p.airJumps > 0 && !p.falling) {
      p.airJumps--; p.buffer = 0; p.jumpRising = true;
      p.vh = Math.max(p.vh, launchSpeed(sim, v0 * ch.airJump * v0 * ch.airJump / (2 * TUNE.gravUp)) / (ch.hang || 1));
      emit(sim, EV.AIRJUMP);
    } else if (ch.cling && !p.cling && !p.falling && P.C && SHAPE_LIST[lv.rowShapeA[row0]].opposite && lv.rowDrum[row0] < 0) {
      if (tryStartCling(sim)) p.buffer = 0;
    }
  }
  if (p.vh <= 0) p.jumpRising = false;

  // --- vertical motion
  const prevH = p.h;
  if (p.cling) clingStep(sim, input, dt);
  else if (p.grabT > 0) {
    p.grabT -= dt;
    const k = 1 - Math.max(0, p.grabT) / ch.grab.time;
    p.h = p.grabFrom * (1 - easeInOut(k));
    p.vh = 0;
    if (p.grabT <= 0) { p.h = 0; landOn(sim, 0); }
  } else if (!p.grounded) {
    let g = p.vh > 0 ? TUNE.gravUp : TUNE.gravDown;
    if (p.padFloat) g *= TUNE.padGrav;
    if (ch.hang) g /= ch.hang * ch.hang;
    p.vh -= g * dt;
    p.puffing = false;
    if (ch.puff && input.jump && p.vh < 0 && p.puffTime > 0 && !p.falling) {
      if (p.vh < -ch.puff.fall) p.vh = -ch.puff.fall;
      p.puffTime -= dt; p.puffing = true;
    }
    p.h += p.vh * dt;
  }

  // --- move along and around
  const oldZ = p.z;
  p.z += p.vz * dt;
  let lateral = p.vl;
  if (p.grounded && !p.cling) {
    if (p.surface === TILE.CONV_L) lateral -= TUNE.conveyor;
    else if (p.surface === TILE.CONV_R) lateral += TUNE.conveyor;
    if (p.onMover >= 0) lateral += sim._moverVel || 0;
  }
  if (p.grabT <= 0) p.d += lateral * dt;

  // frame change (shape seam or drum end): convert through world space
  const newRow = Math.floor(p.z / ROW_LEN);
  const newFrame = rowFrame(lv, newRow);
  if (newFrame !== p.frame) {
    polyAt(sim.P2, lv, oldZ, sim.t - dt);
    polyPoint(sim.P2, p.c, p.d, p.h, _pt);
    polyAt(P, lv, p.z, sim.t);
    polyLocate(P, _pt.x, _pt.y, _loc);
    p.c = _loc.c; p.d = _loc.d; p.h = _loc.h;
    p.frame = newFrame;
    if (p.grounded) { p.grounded = false; p.coyote = TUNE.coyote; }
  } else {
    polyAt(P, lv, p.z, sim.t);
  }

  // wall changes (contact rule, PLAN 2.1): you move onto the next face when you touch it.
  // Lanes of the same face join flat, so there you simply pass the lane edge.
  if (!p.cling && p.h < P.apothem * 0.97) {
    const C = P.C;
    let guard = 0;
    while (guard++ < 4) {
      const c = p.c, c1 = (c + 1) % C, cp = (c + C - 1) % C;
      const x = P.vx[c] + p.d * P.ex[c] + p.h * P.nx[c], y = P.vy[c] + p.d * P.ey[c] + p.h * P.ny[c];
      if (P.k[c1] === 0) {
        if (p.d > P.L[c]) { p.d -= P.L[c]; p.c = c1; continue; }
      } else if (p.d > P.L[c] * 0.5 && (x - P.vx[c1]) * P.nx[c1] + (y - P.vy[c1]) * P.ny[c1] < 0) {
        if (holeAt(sim, P, p, c1)) break; // a hole in the wall: nothing to touch, you go out through it
        if (p.h < 0) { if (p.d > P.L[c]) p.d = P.L[c]; break; } // below the surface: no wall to touch
        reframe(P, p, c1); if (p.h < 0) p.h = 0;
        emit(sim, EV.CROSS, 1);
        continue;
      }
      if (P.k[c] === 0) {
        if (p.d < 0) { p.c = cp; p.d += P.L[cp]; continue; }
      } else if (p.d < P.L[c] * 0.5) {
        // distance to the previous face's line
        const vx0 = P.vx[cp], vy0 = P.vy[cp];
        if ((x - vx0) * P.nx[cp] + (y - vy0) * P.ny[cp] < 0) {
          if (holeAt(sim, P, p, cp)) break;
          if (p.h < 0) { if (p.d < 0) p.d = 0; break; }
          reframe(P, p, cp); if (p.h < 0) p.h = 0;
          emit(sim, EV.CROSS, -1);
          continue;
        }
      }
      break;
    }
  }

  // --- ground
  if (!p.cling && p.grabT <= 0) {
    if (p.grounded) {
      const s = supportAt(sim, p.c, p.d, p.z);
      const mv = moverUnder(sim, p.c, p.d, p.z);
      if (!s && mv < 0) {
        p.grounded = false; p.coyote = TUNE.coyote; p.vh = 0; p.surface = 0; p.onMover = -1;
        p.airJumps = ch.airJump ? 1 : 0; p.grabUsed = false; p.puffTime = ch.puff ? ch.puff.time : 0;
      } else {
        p.surface = s ? s - 1 : TILE.PLAIN; p.onMover = mv;
        p.h = 0; p.vh = 0;
        groundEffects(sim);
      }
    } else if (p.vh <= 0 && p.h <= 0 && !p.falling) {
      const s = supportAt(sim, p.c, p.d, p.z);
      const mv = s ? -1 : moverUnder(sim, p.c, p.d, p.z);
      if ((s || mv >= 0) && (prevH >= 0 || p.h > -TUNE.edgeSave)) {
        if (prevH < 0) emit(sim, EV.EDGESAVE);
        p.onMover = mv;
        landOn(sim, s ? s - 1 : TILE.PLAIN);
      } else if (p.h < -TUNE.edgeSave) {
        if (ch.grab && !p.grabUsed && tryGrab(sim)) { /* pulled up */ }
        else if (p.h < -TUNE.edgeSave) p.falling = true;
      }
    }
  }

  // --- falling out
  if (p.falling) {
    p.fallT += dt;
    if (p.h < -TUNE.fallDepth || p.fallT > TUNE.fallTime) {
      sim.falls++; sim.respawnTimer = TUNE.respawnDelay;
      emit(sim, EV.FALL);
    }
  }

  updateWorldPos(sim);
  checkItems(sim);
  checkProgress(sim);
  animStep(sim, dt, (p.vl - prevVl) / dt, (p.vz - prevVz) / dt);
}

// Re-express the player's point in column nc of the same polygon (keeps the exact 3D position).
// True when the neighbouring face nc has no tile (and no moving tile) where the player would touch it.
// Walls with holes are not walls: you only change faces onto something solid (PLAN 2.1).
function holeAt(sim, P, p, nc) {
  const x = P.vx[p.c] + p.d * P.ex[p.c] + p.h * P.nx[p.c];
  const y = P.vy[p.c] + p.d * P.ey[p.c] + p.h * P.ny[p.c];
  const rx = x - P.vx[nc], ry = y - P.vy[nc], C = P.C;
  let c = nc, d = rx * P.ex[nc] + ry * P.ey[nc];
  for (let k = 0; k < 4; k++) {
    if (d > P.L[c] && P.k[(c + 1) % C] === 0) { d -= P.L[c]; c = (c + 1) % C; }
    else if (d < 0 && P.k[c] === 0) { c = (c + C - 1) % C; d += P.L[c]; }
    else break;
  }
  return !supportAt(sim, c, d, p.z) && moverUnder(sim, c, d, p.z) < 0;
}

function reframe(P, p, nc) {
  const x = P.vx[p.c] + p.d * P.ex[p.c] + p.h * P.nx[p.c];
  const y = P.vy[p.c] + p.d * P.ey[p.c] + p.h * P.ny[p.c];
  const rx = x - P.vx[nc], ry = y - P.vy[nc];
  p.c = nc;
  p.d = rx * P.ex[nc] + ry * P.ey[nc];
  p.h = rx * P.nx[nc] + ry * P.ny[nc];
}

function landOn(sim, surface) {
  const p = sim.p;
  const impact = -Math.min(p.vh, 0);
  p.grounded = true; p.h = 0; p.vh = 0; p.surface = surface; p.falling = false; p.fallT = 0; p.padFloat = false;
  p.jumpRising = false; p.puffing = false;
  emit(sim, EV.LAND, impact);
  // landing squash
  const a = sim.anim;
  const amt = clamp(impact / TUNE.squashDiv, TUNE.squashMin, TUNE.squashMax);
  if (impact > 1.5) { a.squash.v -= amt * Math.sqrt(TUNE.squashK) * TUNE.squashImpulse; a.landT = 0; }
  groundEffects(sim);
}

function groundEffects(sim) {
  const p = sim.p, lv = sim.level;
  const row = Math.floor(p.z / ROW_LEN);
  switch (p.surface) {
    case TILE.PAD: {
      // a floaty arc: lower gravity until you land, so a pad carries you about 5 rows
      p.vh = launchSpeed(sim, TUNE.padH) * Math.sqrt(TUNE.padGrav) / (sim.char.hang || 1); p.padFloat = true;
      p.grounded = false; p.jumpRising = false; p.coyote = 0;
      p.airJumps = sim.char.airJump ? 1 : 0; p.grabUsed = false; p.puffTime = sim.char.puff ? sim.char.puff.time : 0;
      emit(sim, EV.BOUNCE, p.vh);
      const a = sim.anim; a.squash.v -= 0.55 * Math.sqrt(TUNE.squashK); a.landT = 0;
      break;
    }
    case TILE.SPEED: p.boost = 1; break;
    case TILE.SLOW: p.slowF = Math.max(TUNE.slowMul, p.slowF - (1 - TUNE.slowMul) * STEP / 0.15); break;
    case TILE.CRUMBLE: {
      // find which crumble tile we're on (the centre column, or a neighbour within grace)
      for (const col of [p.c, p.c - 1, p.c + 1]) {
        const C = sim.P.C, cc = ((col % C) + C) % C;
        if (tileAt(lv, row, cc) === TILE.CRUMBLE && !crumbleState(sim, row, cc)) {
          sim.crumbles.push({ patch: lv.crumblePatch[row * 16 + cc], row0: row, t0: sim.t, v: lv.rowSpeed[row] * TUNE.crumbleWave });
          emit(sim, EV.CRUMBLE, row, cc);
          break;
        }
      }
      break;
    }
  }
}

function tryGrab(sim) {
  const p = sim.p, g = sim.char.grab, P = sim.P;
  if (p.h < g.low || p.h > g.high) return false;
  // look for a tile edge within reach: ahead in z, or sideways on this face
  const L = P.L[p.c];
  const probes = [[0, g.reach], [g.reach, 0], [-g.reach, 0], [g.reach * 0.7, g.reach * 0.7], [-g.reach * 0.7, g.reach * 0.7]];
  for (const [dl, dz] of probes) {
    let d = p.d + dl, c = p.c;
    if (d < 0 || d > L) {
      const C = P.C, nc = d < 0 ? (c + C - 1) % C : (c + 1) % C;
      const shared = d < 0 ? c : nc;
      if (P.k[shared] !== 0) continue; // only along the same face
      d = d < 0 ? d + P.L[nc] : d - L; c = nc;
    }
    if (supportAt(sim, c, d, p.z + dz)) {
      p.grabUsed = true; p.grabT = sim.char.grab.time; p.grabFrom = p.h;
      p.c = c; p.d = d; p.z += dz * 0.6; p.vh = 0; p.falling = false;
      emit(sim, EV.GRAB);
      return true;
    }
  }
  return false;
}

// Snail ceiling cling (PLAN F2). cling: 1 = zipping up, 2 = hanging.
function tryStartCling(sim) {
  const p = sim.p, P = sim.P, lv = sim.level;
  const s = SHAPE_LIST[lv.rowShapeA[Math.floor(p.z / ROW_LEN)]];
  const oc = oppositeCol(s, p.c);
  // mirrored distance along the opposite column
  const od = P.L[oc] - p.d;
  const zAhead = p.z + p.vz * sim.char.cling.zip;
  const row = Math.floor(zAhead / ROW_LEN);
  if (!tileSolidNow(sim, row, oc)) return false;
  p.cling = 1; p.clingT = 0; p.clingZip = 0; p.clingBase = p.h; p.vh = 0; p.jumpRising = false;
  p._clingTop = 2 * P.apothem; p._oc = oc; p._od = od;
  emit(sim, EV.CLING);
  return true;
}

function clingStep(sim, input, dt) {
  const p = sim.p, P = sim.P, ch = sim.char.cling;
  if (p.cling === 1) {
    p.clingZip += dt / ch.zip;
    const k = easeInOut(Math.min(1, p.clingZip));
    p.h = p.clingBase + (p._clingTop - p.clingBase) * k;
    if (p.clingZip >= 1) { p.cling = 2; p.clingT = 0; }
  } else {
    p.clingT += dt;
    // keep the lateral position mapped onto the opposite column; the ceiling must stay under it
    // move across lanes of the same face; stop at corners (no world turn while clinging)
    const C = P.C;
    if (p.d > P.L[p.c]) {
      const c1 = (p.c + 1) % C;
      if (P.k[c1] === 0) { p.d -= P.L[p.c]; p.c = c1; } else { p.d = P.L[p.c] - 0.01; p.vl = 0; }
    } else if (p.d < 0) {
      const cp = (p.c + C - 1) % C;
      if (P.k[p.c] === 0) { p.c = cp; p.d += P.L[cp]; } else { p.d = 0.01; p.vl = 0; }
    }
    const oc = oppositeCol(SHAPE_LIST[sim.level.rowShapeA[Math.floor(p.z / ROW_LEN)]], p.c);
    const supported = tileSolidNow(sim, Math.floor(p.z / ROW_LEN), oc);
    p._oc = oc; p._od = P.L[oc] - p.d;
    p.h = 2 * P.apothem;
    if (!input.jump || p.clingT >= ch.time || !supported) { endCling(sim); return; }
  }
}

// Column straight across from column c (same lateral position, upside down). Even-sided shapes only.
function oppositeCol(s, c) {
  const f = Math.floor(c / s.lanes), j = c % s.lanes;
  return ((f + s.faces / 2) * s.lanes + (s.lanes - 1 - j)) % s.cols;
}

function endCling(sim) {
  const p = sim.p;
  p.cling = 0; p.vh = 0; p.grounded = false; p.coyote = 0;
  p.h = Math.min(p.h, 2 * sim.P.apothem - TUNE.bodyH);
  emit(sim, EV.UNCLING);
}

// --- items and obstacles -------------------------------------------------------------

const _ip = { x: 0, y: 0, z: 0 };
// Items sit on their tile centre at their height. Positions in static rows are cached on the item.
function itemWorld(sim, it, out) {
  const lv = sim.level;
  const z = (it.row + 0.5) * ROW_LEN;
  if (it.wx !== undefined && lv.rowDrum[it.row] < 0) { out.x = it.wx; out.y = it.wy; out.z = z; return out; }
  const P = sim.P2;
  polyAt(P, lv, z, sim.t);
  polyPoint(P, it.col, P.L[it.col] / 2, it.h, out);
  out.z = z;
  if (lv.rowDrum[it.row] < 0) { it.wx = out.x; it.wy = out.y; }
  return out;
}

function checkItems(sim) {
  const p = sim.p, lv = sim.level, P = sim.P;
  const row = Math.floor(p.z / ROW_LEN);
  const r = TUNE.radius;
  const bodyH = p.sliding ? TUNE.slideH : TUNE.bodyH;
  // blob centre
  const cx = p.x + p.nx * (r * (bodyH / TUNE.bodyH)), cy = p.y + p.ny * (r * (bodyH / TUNE.bodyH)), cz = p.z;
  for (let rr = row - 1; rr <= row + 1; rr++) {
    if (rr < 0 || rr >= lv.rows) continue;
    const list = sim.itemsByRow[rr];
    if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (sim.collected[it.id]) continue;
      if (it.kind === ITEM.BAR || it.kind === ITEM.GATE) {
        if (p.stun > 0 || p.cling) continue;
        // only bars on the face we're standing on (same column frame orientation)
        // a bar is a thin stick you can jump; a gate is a block filling its whole row (no slipping round it)
        const zc = (it.row + 0.5) * ROW_LEN;
        const half = it.kind === ITEM.GATE ? ROW_LEN / 2 : 0.22;
        if (Math.abs(p.z - zc) > half + r * 0.5) continue;
        const sameFace = it.col === p.c || (P.k[Math.max(it.col, p.c) % P.C] === 0 && Math.abs(it.col - p.c) === 1 &&
          (it.col > p.c ? p.d > P.L[p.c] - r * 0.6 : p.d < r * 0.6));
        if (!sameFace) continue;
        const top = it.kind === ITEM.GATE ? 99 : 0.90;
        if (p.h < top && p.h + bodyH > 0.48) {
          p.stun = TUNE.bumpStun; p.vz = -TUNE.bumpBack; p.z = zc - half - r * 0.5 - 0.01;
          emit(sim, EV.BUMP, it.id);
          sim.anim.jigZ.v += 6;
        }
        continue;
      }
      itemWorld(sim, it, _ip);
      const dx = _ip.x - cx, dy = _ip.y - cy, dz = _ip.z - cz;
      const rad = it.kind === ITEM.RING ? 0.85 : it.kind === ITEM.GOLD ? 0.85 : 0.72;
      if (dx * dx + dy * dy + dz * dz < rad * rad) {
        sim.collected[it.id] = 1;
        if (it.kind === ITEM.DROP) sim.drops++;
        else if (it.kind === ITEM.GOLD) sim.golds++;
        else if (it.kind === ITEM.RING) { sim.rings++; sim.drops += 3; }
        emit(sim, EV.PICK, it.id, it.kind);
      }
    }
  }
}

function checkProgress(sim) {
  const p = sim.p, lv = sim.level;
  const row = Math.floor(p.z / ROW_LEN);
  while (sim.checkpoint < lv.checkpoints.length && row >= lv.checkpoints[sim.checkpoint].row && !p.falling) {
    sim.checkpoint++;
    emit(sim, EV.CHECK, sim.checkpoint);
  }
  if (lv.finishRow >= 0 && row >= lv.finishRow && !p.falling) {
    sim.finished = true; sim.finishTime = sim.t;
    emit(sim, EV.FINISH);
  } else if (lv.finishRow < 0 && row >= lv.rows) {
    sim.finished = true; sim.finishTime = sim.t;
    emit(sim, EV.FINISH);
  }
}

// --- visual springs --------------------------------------------------------------------

function animStep(sim, dt, accL, accZ) {
  const a = sim.anim, p = sim.p;
  springStep(a.squash, p.sliding ? -0.35 : 0, TUNE.squashK, TUNE.squashZ, dt);
  springStep(a.jigX, clamp(-accL * 0.0035, -0.25, 0.25), TUNE.jigK, TUNE.jigZ, dt);
  springStep(a.jigZ, clamp(-accZ * 0.004, -0.25, 0.25), TUNE.jigK, TUNE.jigZ, dt);
  springStep(a.lean, clamp(p.vl * TUNE.leanPer, -TUNE.leanMax, TUNE.leanMax), TUNE.leanK, TUNE.leanZ, dt);
  a.landT += dt;
  a.airT = p.grounded ? 0 : a.airT + dt;
}

// --- bot/test helpers ------------------------------------------------------------------

let PKEYS = null;
function simSave(sim) {
  const p = sim.p;
  if (!PKEYS) PKEYS = Object.keys(newPlayerState()).concat(['_oc', '_od', '_clingTop']);
  const pv = new Array(PKEYS.length);
  for (let i = 0; i < PKEYS.length; i++) pv[i] = p[PKEYS[i]];
  return {
    t: sim.t, steps: sim.steps, pv, checkpoint: sim.checkpoint, falls: sim.falls,
    drops: sim.drops, golds: sim.golds, rings: sim.rings, finished: sim.finished, finishTime: sim.finishTime,
    collected: sim.collected.length ? sim.collected.slice() : null,
    crumbles: sim.crumbles.length ? sim.crumbles.map((c) => ({ patch: c.patch, row0: c.row0, t0: c.t0, v: c.v })) : null,
    respawnTimer: sim.respawnTimer, moverVel: sim._moverVel || 0,
  };
}

function simLoad(sim, s) {
  const p = sim.p;
  for (let i = 0; i < PKEYS.length; i++) p[PKEYS[i]] = s.pv[i];
  sim.t = s.t; sim.steps = s.steps; sim.checkpoint = s.checkpoint; sim.falls = s.falls;
  sim.drops = s.drops; sim.golds = s.golds; sim.rings = s.rings; sim.finished = s.finished; sim.finishTime = s.finishTime;
  if (s.collected) sim.collected.set(s.collected);
  sim.crumbles = s.crumbles ? s.crumbles.map((c) => ({ patch: c.patch, row0: c.row0, t0: c.t0, v: c.v })) : [];
  sim.respawnTimer = s.respawnTimer; sim._moverVel = s.moverVel;
  polyAt(sim.P, sim.level, sim.p.z, sim.t);
}

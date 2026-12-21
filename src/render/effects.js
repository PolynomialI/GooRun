'use strict';
// Soft effects drawn after the opaque scene: contact shadow, goo trail on the tiles, speed streak,
// checkpoint goo membranes. All geometry is rebuilt into one preallocated buffer per frame.

const RIB_VS = GLSL_COMMON + `
layout(location=0) in vec3 a_pos;
layout(location=1) in vec4 a_uva;      // u across (-1..1), v along (0..1), alpha, kind
layout(location=2) in vec3 a_col;
uniform mat4 u_viewProj;
out vec4 v_uva;
out vec3 v_col;
out vec3 v_pos;
void main() {
  v_uva = a_uva; v_col = a_col; v_pos = a_pos;
  gl_Position = u_viewProj * vec4(bendWorld(a_pos), 1.0);
}
`;

const RIB_FS = GLSL_COMMON + GLSL_SKY + `
in vec4 v_uva;
in vec3 v_col;
in vec3 v_pos;
out vec4 o_col;
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float chev(vec2 p) { return min(seg(p, vec2(-0.42, -0.18), vec2(0.0, 0.24)), seg(p, vec2(0.0, 0.24), vec2(0.42, -0.18))); }
// Ghost-arrow hints, one shape per kind (no text): p in -1..1, +y = up on an upright card / forward on the floor
float hintShape(int k, vec2 p) {
  if (k == 1) return chev(vec2(-p.y, -p.x) * 1.1);                       // steer left (floor)
  if (k == 2) return chev(vec2(p.y, p.x) * 1.1);                         // steer right (floor)
  if (k == 3) return min(chev(p * 1.1 - vec2(0.0, 0.1)), seg(p, vec2(0.0, -0.75), vec2(0.0, 0.2)));   // jump: up arrow
  if (k == 6) return min(min(chev(p * 1.1 + vec2(0.0, 0.05)), chev(p * 1.1 - vec2(0.0, 0.45))), seg(p, vec2(0.0, -0.8), vec2(0.0, 0.0))); // hold: double arrow
  // onto a wall: an arrow curving up and sideways
  float sx = k == 4 ? -1.0 : 1.0;
  vec2 q = vec2(p.x * sx, p.y);
  float arc = abs(length(q - vec2(0.7, -0.75)) - 0.85);
  arc = max(arc, -(q.y + 0.75)); arc = max(arc, q.x - 0.7);
  vec2 tip = vec2(-0.15, -0.75 + 0.0);
  float head = chev(vec2(q.y + 0.6, -(q.x - 0.0)) * 1.2 - vec2(0.0, 0.0));
  return min(arc, head);
}
void main() {
  float u = v_uva.x, kind = v_uva.w;
  float a = v_uva.z;
  vec3 col = v_col;
  if (kind < 0.5) {            // contact shadow: soft dark disc
    float r2 = u * u + (v_uva.y * 2.0 - 1.0) * (v_uva.y * 2.0 - 1.0);
    a *= rstep(1.0, 0.1, r2);
  } else if (kind < 1.5) {     // goo trail: glossy band, soft edges
    a *= rstep(1.0, 0.55, abs(u));
    col = col * (0.9 + 0.25 * (1.0 - abs(u))) + vec3(1.0) * pow(1.0 - abs(u), 6.0) * 0.25;
  } else if (kind < 2.5) {     // speed streak
    a *= (1.0 - u * u);
  } else if (kind < 3.5) {     // membrane: jelly skin with a glossy, thicker rim
    float rim = smoothstep(0.7, 0.98, u);
    float ring = smoothstep(0.55, 0.7, u) * (1.0 - rim) * 0.5;
    a *= 0.26 + 0.6 * rim + ring;
    col = mix(col, vec3(1.0), 0.1 + 0.35 * rim * rim);
  } else if (kind < 4.5) {     // finish portal: swirling rainbow jelly with a checkered rim
    float ang = v_uva.y;       // 0..1 around the tunnel
    float t = u_skyParams.x;
    float sw = fract(ang * 3.0 + u * 1.6 - t * 0.35);
    vec3 rb = 0.55 + 0.45 * cos(6.2832 * (sw + vec3(0.0, 0.33, 0.67)));
    float rim = smoothstep(0.8, 0.86, u);
    float check = step(0.5, fract(ang * 24.0)) == step(0.5, fract(u * 6.0)) ? 1.0 : 0.0;
    col = mix(mix(rb, vec3(1.0), 0.35), mix(vec3(0.25, 0.15, 0.35), vec3(1.0), check), rim);
    float spark = pow(max(0.0, sin(t * 3.0 + ang * 60.0 + u * 20.0)), 30.0);
    col += spark * 0.6;
    a *= mix(0.42 + 0.25 * sin(u * 12.0 - t * 4.0), 0.95, rim);
  } else {                     // ghost-arrow hint
    vec2 p = vec2(u, v_uva.y * 2.0 - 1.0);
    float d = hintShape(int(kind - 9.5), p);
    // white icon with a dark outline and a soft glow, so it reads on any tile or sky
    float core = rstep(0.1, 0.075, d), line = rstep(0.17, 0.14, d), halo = rstep(0.45, 0.1, d) * 0.3;
    a *= max(line, halo);
    col = mix(mix(col, vec3(0.28, 0.1, 0.3), line), vec3(1.0), core);
  }
  if (a < 0.004) discard;
  o_col = vec4(applyFog(col, v_pos), a);
}
`;

const FX_MAX_VERTS = 6000;
const TRAIL_MAX = 64;

function makeEffects(R) {
  const gl = R.gl;
  const E = {
    prog: glProgram(gl, RIB_VS, RIB_FS, 'ribbon'),
    data: new Float32Array(FX_MAX_VERTS * 10), n: 0,
    trail: [], trailHead: 0, trailLast: null, trailT: 0,
    streak: [], memb: [],
  };
  for (let i = 0; i < TRAIL_MAX; i++) E.trail.push({ x: 0, y: 0, z: 0, nx: 0, ny: 1, t: -99, brk: true });
  for (let i = 0; i < 14; i++) E.streak.push({ x: 0, y: 0, z: 0, t: -99 });
  E.vao = gl.createVertexArray();
  gl.bindVertexArray(E.vao);
  E.vbo = glBuffer(gl, E.data, gl.DYNAMIC_DRAW);
  glAttribs(gl, E.vbo, [[0, 3], [1, 4], [2, 3]]);
  gl.bindVertexArray(null);
  return E;
}

// Vertices go in through scratch arrays (FXV: x y z u v a kind r g b; FXQ: four corners, u/v
// ranges, two alphas, kind, colour) rather than as arguments: a call with many float arguments
// that V8 doesn't inline boxes each one, which was 7–18 kB of garbage a frame (PLAN §11.4).
const FXV = new Float64Array(10), FXQ = new Float64Array(22);
function fxPut(E) {
  if (E.n >= FX_MAX_VERTS) return;
  const o = E.n * 10, D = E.data;
  for (let i = 0; i < 10; i++) D[o + i] = FXV[i];
  E.n++;
}
// quad as two triangles: corners a b c d (FXQ 0..11), u range 12..13, v range 14..15, alphas 16..17
// (a/b side, c/d side), kind 18, colour 19..21
const FXQ_ORDER = [0, 0, 0, 1, 1, 0, 2, 0, 1, 1, 1, 0, 3, 1, 1, 2, 0, 1]; // corner, u side, v side
function fxQuadQ(E) {
  for (let k = 0; k < 6; k++) {
    if (E.n >= FX_MAX_VERTS) return;
    const c = FXQ_ORDER[k * 3], o = E.n * 10, D = E.data;
    D[o] = FXQ[c * 3]; D[o + 1] = FXQ[c * 3 + 1]; D[o + 2] = FXQ[c * 3 + 2];
    D[o + 3] = FXQ[12 + FXQ_ORDER[k * 3 + 1]]; D[o + 4] = FXQ[14 + FXQ_ORDER[k * 3 + 2]];
    D[o + 5] = FXQ[16 + FXQ_ORDER[k * 3 + 2]]; D[o + 6] = FXQ[18];
    D[o + 7] = FXQ[19]; D[o + 8] = FXQ[20]; D[o + 9] = FXQ[21];
    E.n++;
  }
}

// Record the trail and streak from the interpolated player view.
function effectsUpdate(E, P, t) {
  const v = P.view;
  const gx = v.x - v.nx * Math.max(0, v.h), gy = v.y - v.ny * Math.max(0, v.h);
  if (v.grounded && !v.falling) {
    const last = E.trailLast;
    const moved = last ? Math.sqrt((gx - last.x) * (gx - last.x) + (gy - last.y) * (gy - last.y) + (v.z - last.z) * (v.z - last.z)) : 99;
    if (moved > 0.3) {
      const p = E.trail[E.trailHead];
      p.x = gx; p.y = gy; p.z = v.z; p.nx = v.nx; p.ny = v.ny; p.t = t;
      p.brk = !last || moved > 1.2 || (last.nx * v.nx + last.ny * v.ny) < 0.5;
      E.trailHead = (E.trailHead + 1) % TRAIL_MAX;
      E.trailLast = p;
    }
  } else E.trailLast = null;
  // streak: blob centre history every frame
  E.streak.unshift(E.streak.pop());
  const s = E.streak[0];
  s.x = v.x + v.nx * TUNE.radius; s.y = v.y + v.ny * TUNE.radius; s.z = v.z; s.t = t;
}

function effectsBuild(R, E, P, cam) {
  E.n = 0;
  const v = P.view, L = P.look, t = R.time;
  // --- contact shadow under the blob on its floor
  if (!v.falling && v.h < 3) {
    const gx = v.x - v.nx * Math.max(0, v.h) + v.nx * 0.065, gy = v.y - v.ny * Math.max(0, v.h) + v.ny * 0.065;
    const s = TUNE.radius * (1.05 + v.h * 0.25), a = 0.32 * Math.max(0, 1 - v.h / 2.6);
    const rx = -v.ny * s, ry = v.nx * s; // lateral axis on the floor
    const z0 = v.z - s, z1 = v.z + s;
    FXQ[0] = gx - rx; FXQ[1] = gy - ry; FXQ[2] = z0; FXQ[3] = gx + rx; FXQ[4] = gy + ry; FXQ[5] = z0; FXQ[6] = gx - rx; FXQ[7] = gy - ry; FXQ[8] = z1; FXQ[9] = gx + rx; FXQ[10] = gy + ry; FXQ[11] = z1; FXQ[12] = -1; FXQ[13] = 1; FXQ[14] = 0; FXQ[15] = 1; FXQ[16] = a; FXQ[17] = a; FXQ[18] = 0; FXQ[19] = 0.35; FXQ[20] = 0.18; FXQ[21] = 0.3; fxQuadQ(E);
  }
  // --- goo trail: ribbon through recorded ground points, newest first
  const life = 0.6;
  let prev = null;
  for (let k = 0; k < TRAIL_MAX; k++) {
    const p = E.trail[(E.trailHead - 1 - k + TRAIL_MAX * 2) % TRAIL_MAX];
    const age = t - p.t;
    if (age > life) break;
    if (prev && !prev.brk) {
      const k0 = 1 - (t - prev.t) / life, k1 = 1 - age / life;
      const w0 = 0.15 * (0.6 + 0.4 * k0), w1 = 0.15 * (0.6 + 0.4 * k1);
      const a0 = 0.2 * k0 * k0, a1 = 0.2 * k1 * k1;
      const lx0 = -prev.ny, ly0 = prev.nx, lx1 = -p.ny, ly1 = p.nx;
      const o0 = 0.062, o1 = 0.062; // tile tops dome up to +0.05 above the physics plane
      FXQ[0] = prev.x - lx0 * w0 + prev.nx * o0; FXQ[1] = prev.y - ly0 * w0 + prev.ny * o0; FXQ[2] = prev.z; FXQ[3] = prev.x + lx0 * w0 + prev.nx * o0; FXQ[4] = prev.y + ly0 * w0 + prev.ny * o0; FXQ[5] = prev.z; FXQ[6] = p.x - lx1 * w1 + p.nx * o1; FXQ[7] = p.y - ly1 * w1 + p.ny * o1; FXQ[8] = p.z; FXQ[9] = p.x + lx1 * w1 + p.nx * o1; FXQ[10] = p.y + ly1 * w1 + p.ny * o1; FXQ[11] = p.z; FXQ[12] = -1; FXQ[13] = 1; FXQ[14] = 0; FXQ[15] = 1; FXQ[16] = a0; FXQ[17] = a1; FXQ[18] = 1; FXQ[19] = L.body[0] * 0.85; FXQ[20] = L.body[1] * 0.9; FXQ[21] = L.body[2] * 0.85; fxQuadQ(E);
    }
    prev = p;
  }
  // --- speed streak behind the blob when boosted or falling fast
  const intensity = clamp((P.speedRatio || 0) * 1.6, 0, 1);
  if (intensity > 0.05) {
    // camera-facing strip through the centre history
    const ex = cam.eye[0], ey = cam.eye[1], ez = cam.eye[2];
    for (let i = 0; i < E.streak.length - 1; i++) {
      const a = E.streak[i], b = E.streak[i + 1];
      if (t - b.t > 0.3) break;
      let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const vx = a.x - ex, vy = a.y - ey, vz = a.z - ez;
      let wx = dy * vz - dz * vy, wy = dz * vx - dx * vz, wz = dx * vy - dy * vx;
      const wl = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1;
      const k0 = 1 - i / E.streak.length, k1 = 1 - (i + 1) / E.streak.length;
      const s0 = TUNE.radius * 0.8 * k0, s1 = TUNE.radius * 0.8 * k1;
      wx /= wl; wy /= wl; wz /= wl;
      FXQ[0] = a.x - wx * s0; FXQ[1] = a.y - wy * s0; FXQ[2] = a.z - wz * s0; FXQ[3] = a.x + wx * s0; FXQ[4] = a.y + wy * s0; FXQ[5] = a.z + wz * s0; FXQ[6] = b.x - wx * s1; FXQ[7] = b.y - wy * s1; FXQ[8] = b.z - wz * s1; FXQ[9] = b.x + wx * s1; FXQ[10] = b.y + wy * s1; FXQ[11] = b.z + wz * s1; FXQ[12] = -1; FXQ[13] = 1; FXQ[14] = 0; FXQ[15] = 1; FXQ[16] = 0.35 * intensity * k0; FXQ[17] = 0.35 * intensity * k1; FXQ[18] = 2; FXQ[19] = L.belly[0]; FXQ[20] = L.belly[1]; FXQ[21] = L.belly[2]; fxQuadQ(E);
    }
  }
  // --- checkpoint membranes
  const lv = P.sim.level;
  const row = Math.floor(v.z / ROW_LEN);
  for (let ci = 0; ci < lv.checkpoints.length; ci++) {
    const cp = lv.checkpoints[ci];
    if (cp.row < row - 3 || cp.row > row + 60) continue;
    const passed = P.sim.checkpoint > ci;
    const since = passed ? t - (P.cpTimes[ci] != null ? P.cpTimes[ci] : -99) : 99;
    if (passed && since > 0.55) continue; // it splatted and is gone
    const z = cp.row * ROW_LEN;
    polyAt(_PA, lv, z + 0.01, P.sim.t);
    const C = _PA.C;
    const col = passed ? R.world.memDone : R.world.memCol;
    const fade = passed ? Math.max(0, 1 - since / 0.55) : 1;
    const burst = passed ? 1 + since * 1.1 : 1; // splats outward when you pass
    const segs = 3;
    for (let c = 0; c < C; c++) {
      const c1 = (c + 1) % C;
      for (let k = 0; k < segs; k++) {
        const f0 = k / segs, f1 = (k + 1) / segs;
        const ax = _PA.vx[c] + (_PA.vx[c1] - _PA.vx[c]) * f0, ay = _PA.vy[c] + (_PA.vy[c1] - _PA.vy[c]) * f0;
        const bx = _PA.vx[c] + (_PA.vx[c1] - _PA.vx[c]) * f1, by = _PA.vy[c] + (_PA.vy[c1] - _PA.vy[c]) * f1;
        // inner skin (u 0 at the centre to 0.72) and a thicker goo rim (u 0.72 to 1), wobbling along z
        const wa = Math.sin(t * 3 + c * 1.3 + k) * 0.08, wb = Math.sin(t * 3 + c * 1.3 + k + 1) * 0.08;
        const ri = 0.72, bs = burst, zc = z + Math.sin(t * 2.1) * 0.2;
        FXV[4] = 0; FXV[5] = 0.9 * fade * fade; FXV[6] = 3; FXV[7] = col[0]; FXV[8] = col[1]; FXV[9] = col[2];
        FXV[0] = 0; FXV[1] = 0; FXV[2] = zc; FXV[3] = 0; fxPut(E);
        FXV[0] = ax * ri * bs; FXV[1] = ay * ri * bs; FXV[2] = z + wa * 2; FXV[3] = ri; fxPut(E);
        FXV[0] = bx * ri * bs; FXV[1] = by * ri * bs; FXV[2] = z + wb * 2; FXV[3] = ri; fxPut(E);
        FXV[0] = ax * ri * bs; FXV[1] = ay * ri * bs; FXV[2] = z + wa * 2; FXV[3] = ri; fxPut(E);
        FXV[0] = ax * bs; FXV[1] = ay * bs; FXV[2] = z + wa; FXV[3] = 1; fxPut(E);
        FXV[0] = bx * ri * bs; FXV[1] = by * ri * bs; FXV[2] = z + wb * 2; FXV[3] = ri; fxPut(E);
        FXV[0] = bx * ri * bs; FXV[1] = by * ri * bs; FXV[2] = z + wb * 2; FXV[3] = ri; fxPut(E);
        FXV[0] = ax * bs; FXV[1] = ay * bs; FXV[2] = z + wa; FXV[3] = 1; fxPut(E);
        FXV[0] = bx * bs; FXV[1] = by * bs; FXV[2] = z + wb; FXV[3] = 1; fxPut(E);
      }
    }
  }
  buildFinish(R, E, P);
  buildHints(R, E, P);
}

// Finish portal: a swirling membrane across the whole tunnel at the finish row.
function buildFinish(R, E, P) {
  const lv = P.sim.level, v = P.view, t = R.time;
  if (lv.finishRow < 0) return;
  const row = Math.floor(v.z / ROW_LEN);
  if (lv.finishRow < row - 3 || lv.finishRow > row + 90) return;
  const since = P.sim.finished ? t - (P.finishT || t) : -1;
  if (since > 0.8) return;
  const z = lv.finishRow * ROW_LEN;
  polyAt(_PA, lv, z + 0.01, P.sim.t);
  const C = _PA.C, segs = 4;
  const fade = since < 0 ? 1 : Math.max(0, 1 - since / 0.8), burst = since < 0 ? 1 : 1 + since * 1.5;
  for (let c = 0; c < C; c++) {
    const c1 = (c + 1) % C;
    for (let k = 0; k < segs; k++) {
      const f0 = k / segs, f1 = (k + 1) / segs;
      const ax = (_PA.vx[c] + (_PA.vx[c1] - _PA.vx[c]) * f0) * burst, ay = (_PA.vy[c] + (_PA.vy[c1] - _PA.vy[c]) * f0) * burst;
      const bx = (_PA.vx[c] + (_PA.vx[c1] - _PA.vx[c]) * f1) * burst, by = (_PA.vy[c] + (_PA.vy[c1] - _PA.vy[c]) * f1) * burst;
      const va = (c + f0) / C, vb = (c + f1) / C;
      const wa = Math.sin(t * 2.4 + (c + f0) * 1.7) * 0.15, wb = Math.sin(t * 2.4 + (c + f1) * 1.7) * 0.15;
      const ri = 0.82;
      // inner disc (fan) and the rim band
      FXV[0] = 0; FXV[1] = 0; FXV[2] = z; FXV[3] = 0; FXV[4] = va; FXV[5] = fade; FXV[6] = 4; FXV[7] = 1; FXV[8] = 1; FXV[9] = 1; fxPut(E); FXV[0] = ax * ri; FXV[1] = ay * ri; FXV[2] = z + wa; FXV[3] = ri; FXV[4] = va; FXV[5] = fade; FXV[6] = 4; FXV[7] = 1; FXV[8] = 1; FXV[9] = 1; fxPut(E); FXV[0] = bx * ri; FXV[1] = by * ri; FXV[2] = z + wb; FXV[3] = ri; FXV[4] = vb; FXV[5] = fade; FXV[6] = 4; FXV[7] = 1; FXV[8] = 1; FXV[9] = 1; fxPut(E);
      FXQ[0] = ax * ri; FXQ[1] = ay * ri; FXQ[2] = z + wa; FXQ[3] = bx * ri; FXQ[4] = by * ri; FXQ[5] = z + wb; FXQ[6] = ax; FXQ[7] = ay; FXQ[8] = z; FXQ[9] = bx; FXQ[10] = by; FXQ[11] = z; FXQ[12] = ri; FXQ[13] = ri; FXQ[14] = va; FXQ[15] = vb; FXQ[16] = fade; FXQ[17] = fade; FXQ[18] = 4; FXQ[19] = 1; FXQ[20] = 1; FXQ[21] = 1; fxQuadQ(E);
    }
  }
}

// Ghost-arrow hints: shown on the floor or as an upright card a few rows ahead, fading in and out.
function buildHints(R, E, P) {
  const lv = P.sim.level, v = P.view, sim = P.sim, t = R.time;
  const row = Math.floor(v.z / ROW_LEN);
  let shown = 0;
  for (let r = row + 1; r < Math.min(lv.rows, row + 22); r++) {
    const k = lv.rowHint[r];
    if (!k) continue;
    const z = (r + 0.5) * ROW_LEN;
    const dist = z - v.z;
    const a = 0.95 * smoothstep01(dist, 30, 20) * smoothstep01(dist, 1.0, 4.0) * (0.75 + 0.25 * Math.sin(t * 7));
    if (a < 0.01) continue;
    shown++;
    if (shown > 1) break; // only the next hint, never a pile of them
    polyAt(_PA, lv, z, sim.t);
    // on the player's current face, centred in their lane
    const c = Math.min(sim.p.c, _PA.C - 1);
    polyPoint(_PA, c, _PA.L[c] / 2, 0.07, _hp);
    const nx = _PA.nx[c], ny = _PA.ny[c], rx = -ny, ry = nx;
    const col = R.world.memDone;
    if (k === HINTS.left || k === HINTS.right) {
      const s = 1.05;
      FXQ[0] = _hp.x - rx * s; FXQ[1] = _hp.y - ry * s; FXQ[2] = z - s; FXQ[3] = _hp.x + rx * s; FXQ[4] = _hp.y + ry * s; FXQ[5] = z - s; FXQ[6] = _hp.x - rx * s; FXQ[7] = _hp.y - ry * s; FXQ[8] = z + s; FXQ[9] = _hp.x + rx * s; FXQ[10] = _hp.y + ry * s; FXQ[11] = z + s; FXQ[12] = -1; FXQ[13] = 1; FXQ[14] = 0; FXQ[15] = 1; FXQ[16] = a; FXQ[17] = a; FXQ[18] = 10 + k; FXQ[19] = col[0]; FXQ[20] = col[1]; FXQ[21] = col[2]; fxQuadQ(E);
    } else {
      const s = 0.9, lift = 0.4 + 0.08 * Math.sin(t * 3);
      const bx = _hp.x + nx * lift, by = _hp.y + ny * lift;
      FXQ[0] = bx - rx * s; FXQ[1] = by - ry * s; FXQ[2] = z; FXQ[3] = bx + rx * s; FXQ[4] = by + ry * s; FXQ[5] = z; FXQ[6] = bx - rx * s + nx * 2 * s; FXQ[7] = by - ry * s + ny * 2 * s; FXQ[8] = z; FXQ[9] = bx + rx * s + nx * 2 * s; FXQ[10] = by + ry * s + ny * 2 * s; FXQ[11] = z; FXQ[12] = -1; FXQ[13] = 1; FXQ[14] = 0; FXQ[15] = 1; FXQ[16] = a; FXQ[17] = a; FXQ[18] = 10 + k; FXQ[19] = col[0]; FXQ[20] = col[1]; FXQ[21] = col[2]; fxQuadQ(E);
    }
  }
}
const _hp = { x: 0, y: 0, z: 0 };
function smoothstep01(x, e0, e1) { const k = clamp((x - e0) / (e1 - e0), 0, 1); return k * k * (3 - 2 * k); }

function effectsDraw(R, E) {
  if (!E.n) return;
  const gl = R.gl, p = E.prog;
  gl.bindBuffer(gl.ARRAY_BUFFER, E.vbo);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, E.data, 0, E.n * 10);
  gl.useProgram(p.prog);
  gl.uniformMatrix4fv(p.u.u_viewProj, false, R.viewProj); if (p.u.u_bend) gl.uniform4fv(p.u.u_bend, R.bend);
  setSkyUniforms(R, p);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.CULL_FACE);
  gl.bindVertexArray(E.vao);
  gl.drawArrays(gl.TRIANGLES, 0, E.n);
  gl.disable(gl.BLEND);
  R.stats.drawCalls++;
}

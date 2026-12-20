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
  gl_Position = u_viewProj * vec4(a_pos, 1.0);
}
`;

const RIB_FS = GLSL_COMMON + GLSL_SKY + `
in vec4 v_uva;
in vec3 v_col;
in vec3 v_pos;
out vec4 o_col;
void main() {
  float u = v_uva.x, kind = v_uva.w;
  float a = v_uva.z;
  vec3 col = v_col;
  if (kind < 0.5) {            // contact shadow: soft dark disc
    float r2 = u * u + (v_uva.y * 2.0 - 1.0) * (v_uva.y * 2.0 - 1.0);
    a *= smoothstep(1.0, 0.1, r2);
  } else if (kind < 1.5) {     // goo trail: glossy band, soft edges
    a *= smoothstep(1.0, 0.55, abs(u));
    col = col * (0.9 + 0.25 * (1.0 - abs(u))) + vec3(1.0) * pow(1.0 - abs(u), 6.0) * 0.25;
  } else if (kind < 2.5) {     // speed streak
    a *= (1.0 - u * u);
  } else {                     // membrane: jelly skin with a glossy, thicker rim
    float rim = smoothstep(0.7, 0.98, u);
    float ring = smoothstep(0.55, 0.7, u) * (1.0 - rim) * 0.5;
    a *= 0.26 + 0.6 * rim + ring;
    col = mix(col, vec3(1.0), 0.1 + 0.35 * rim * rim);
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

function fxV(E, x, y, z, u, v, a, kind, r, g, b) {
  if (E.n >= FX_MAX_VERTS) return;
  const o = E.n * 10, D = E.data;
  D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = u; D[o + 4] = v; D[o + 5] = a; D[o + 6] = kind;
  D[o + 7] = r; D[o + 8] = g; D[o + 9] = b;
  E.n++;
}
// quad as two triangles: p0..p3 with (u,v) corners
function fxQuad(E, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, ua, ub, va, vb, aA, aB, kind, r, g, b) {
  fxV(E, ax, ay, az, ua, va, aA, kind, r, g, b); fxV(E, bx, by, bz, ub, va, aA, kind, r, g, b); fxV(E, cx, cy, cz, ua, vb, aB, kind, r, g, b);
  fxV(E, bx, by, bz, ub, va, aA, kind, r, g, b); fxV(E, dx, dy, dz, ub, vb, aB, kind, r, g, b); fxV(E, cx, cy, cz, ua, vb, aB, kind, r, g, b);
}

// Record the trail and streak from the interpolated player view.
function effectsUpdate(E, P, t) {
  const v = P.view;
  const gx = v.x - v.nx * Math.max(0, v.h), gy = v.y - v.ny * Math.max(0, v.h);
  if (v.grounded && !v.falling) {
    const last = E.trailLast;
    const moved = last ? Math.hypot(gx - last.x, gy - last.y, v.z - last.z) : 99;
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
    fxQuad(E, gx - rx, gy - ry, z0, gx + rx, gy + ry, z0, gx - rx, gy - ry, z1, gx + rx, gy + ry, z1, -1, 1, 0, 1, a, a, 0, 0.35, 0.18, 0.3);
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
      fxQuad(E,
        prev.x - lx0 * w0 + prev.nx * o0, prev.y - ly0 * w0 + prev.ny * o0, prev.z,
        prev.x + lx0 * w0 + prev.nx * o0, prev.y + ly0 * w0 + prev.ny * o0, prev.z,
        p.x - lx1 * w1 + p.nx * o1, p.y - ly1 * w1 + p.ny * o1, p.z,
        p.x + lx1 * w1 + p.nx * o1, p.y + ly1 * w1 + p.ny * o1, p.z,
        -1, 1, 0, 1, a0, a1, 1, L.body[0] * 0.85, L.body[1] * 0.9, L.body[2] * 0.85);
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
      const wl = Math.hypot(wx, wy, wz) || 1;
      const k0 = 1 - i / E.streak.length, k1 = 1 - (i + 1) / E.streak.length;
      const s0 = TUNE.radius * 0.8 * k0, s1 = TUNE.radius * 0.8 * k1;
      wx /= wl; wy /= wl; wz /= wl;
      fxQuad(E, a.x - wx * s0, a.y - wy * s0, a.z - wz * s0, a.x + wx * s0, a.y + wy * s0, a.z + wz * s0,
        b.x - wx * s1, b.y - wy * s1, b.z - wz * s1, b.x + wx * s1, b.y + wy * s1, b.z + wz * s1,
        -1, 1, 0, 1, 0.35 * intensity * k0, 0.35 * intensity * k1, 2, L.belly[0], L.belly[1], L.belly[2]);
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
        const fa = 0.9 * fade * fade;
        const r0 = col[0], g0 = col[1], b0 = col[2];
        fxV(E, 0, 0, zc, 0, 0, fa, 3, r0, g0, b0);
        fxV(E, ax * ri * bs, ay * ri * bs, z + wa * 2, ri, 0, fa, 3, r0, g0, b0);
        fxV(E, bx * ri * bs, by * ri * bs, z + wb * 2, ri, 0, fa, 3, r0, g0, b0);
        fxV(E, ax * ri * bs, ay * ri * bs, z + wa * 2, ri, 0, fa, 3, r0, g0, b0);
        fxV(E, ax * bs, ay * bs, z + wa, 1, 0, fa, 3, r0, g0, b0);
        fxV(E, bx * ri * bs, by * ri * bs, z + wb * 2, ri, 0, fa, 3, r0, g0, b0);
        fxV(E, bx * ri * bs, by * ri * bs, z + wb * 2, ri, 0, fa, 3, r0, g0, b0);
        fxV(E, ax * bs, ay * bs, z + wa, 1, 0, fa, 3, r0, g0, b0);
        fxV(E, bx * bs, by * bs, z + wb, 1, 0, fa, 3, r0, g0, b0);
      }
    }
  }
}

function effectsDraw(R, E) {
  if (!E.n) return;
  const gl = R.gl, p = E.prog;
  gl.bindBuffer(gl.ARRAY_BUFFER, E.vbo);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, E.data, 0, E.n * 10);
  gl.useProgram(p.prog);
  gl.uniformMatrix4fv(p.u.u_viewProj, false, R.viewProj);
  setSkyUniforms(R, p);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.CULL_FACE);
  gl.bindVertexArray(E.vao);
  gl.drawArrays(gl.TRIANGLES, 0, E.n);
  gl.disable(gl.BLEND);
  R.stats.drawCalls++;
}

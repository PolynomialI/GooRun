'use strict';
// Distant floating islands: real 3D meshes far from the tunnel, so they slide past with parallax
// and fade into the sky as soft silhouettes. Placement is deterministic along z.

const ISLAND_SLOT = 46;       // one placement slot every this many units of z
const ISLAND_AHEAD = 520, ISLAND_BEHIND = 80;
const MAX_ISLANDS = 40;

const ISLAND_VS = GLSL_COMMON + `
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_nrm;
layout(location=2) in float a_top;     // 1 on the soft top, 0 on the rock
layout(location=3) in vec4 a_inst;     // xyz position, scale
layout(location=4) in vec4 a_inst2;    // rotation, tint, squash, unused
uniform mat4 u_viewProj;
out vec3 v_pos;
out vec3 v_nrm;
out float v_top;
out float v_tint;
out float v_y;
void main() {
  float c = cos(a_inst2.x), s = sin(a_inst2.x);
  vec3 p = a_pos * vec3(1.0, a_inst2.z, 1.0);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  vec3 n = vec3(c * a_nrm.x + s * a_nrm.z, a_nrm.y / a_inst2.z, -s * a_nrm.x + c * a_nrm.z);
  vec3 wp = a_inst.xyz + p * a_inst.w;
  v_pos = wp; v_nrm = normalize(n); v_top = a_top; v_tint = a_inst2.y; v_y = a_pos.y;
  gl_Position = u_viewProj * vec4(bendWorld(wp), 1.0);
}
`;

const ISLAND_FS = GLSL_COMMON + GLSL_SKY + `
in vec3 v_pos;
in vec3 v_nrm;
in float v_top;
in float v_tint;
in float v_y;
out vec4 o_col;
uniform vec3 u_islandTop, u_islandRock, u_islandRock2;
void main() {
  vec3 n = normalize(v_nrm);
  vec3 l = u_sunDir;
  vec3 rock = mix(u_islandRock, u_islandRock2, clamp(-v_y * 0.45 + v_tint * 0.3, 0.0, 1.0));
  // soft layers in the rock, like a cake cut open (Dec 22: the undersides read as flat dark shapes)
  rock *= 0.9 + 0.1 * sin(v_y * 9.0 + v_tint * 3.0 + sin(atan(n.z, n.x) * 3.0) * 0.6);
  vec3 base = mix(rock, u_islandTop, smoothstep(0.35, 0.75, v_top));
  float wrap = clamp((dot(n, l) + 0.4) / 1.4, 0.0, 1.0);
  wrap = wrap * wrap * (3.0 - 2.0 * wrap);
  vec3 fill = mix(u_below, u_upper, n.y * 0.5 + 0.5);
  vec3 col = base * (u_sunCol * wrap * 0.75 + fill * 0.95) * mix(vec3(0.74, 0.72, 0.96), vec3(1.0), wrap); // (the clouds below bounce light up onto the undersides)
  vec3 v = normalize(u_eye - v_pos);
  float rimF = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += u_sunCol * rimF * 0.25 * wrap;
  col += skyGradient(reflect(-v, n)) * rimF * 0.35;                     // the sky glowing round the edges
  // long-distance haze: islands melt into the sky behind them
  vec3 dv = v_pos - u_eye;
  float dist = length(dv);
  float f = smoothstep(60.0, 560.0, dist);
  f = pow(f, 0.7) * 0.92;
  o_col = vec4(tonemap(mix(col, fogColor(dv / dist), f)), 1.0);
}
`;

function buildIslandMesh() {
  // A floating candy rock: a soft frosted top with a drip edge over a lumpy, layered cone.
  const SEG = 28, data = [], index = [];
  const rng = makeRng(77);
  const lump = (a, y) => {
    // smooth angular noise from a few sines (seeded), stronger lower down
    let n = 0;
    for (let k = 1; k <= 4; k++) n += Math.sin(a * (k * 2 + 1) + k * 1.7 + y * k * 0.9) * (0.35 / k);
    return n;
  };
  const prof = [[0.46, 0.0, 1], [0.44, 0.3, 1], [0.38, 0.6, 1], [0.27, 0.86, 1], [0.13, 1.0, 1], [0.02, 1.02, 0.9],
    [-0.06, 0.97, 0.55], [-0.16, 0.92, 0], [-0.42, 0.8, 0], [-0.75, 0.66, 0], [-1.1, 0.5, 0], [-1.45, 0.34, 0], [-1.8, 0.2, 0], [-2.1, 0.08, 0], [-2.3, 0.0, 0]];
  void rng;
  for (let r = 0; r < prof.length; r++) {
    const [y, rs, top] = prof[r];
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      let rr = rs, yy = y;
      if (r >= 7) { rr *= 1 + lump(a, y) * (0.5 + (r - 7) * 0.05); yy += Math.sin(a * 5 + r) * 0.05; }
      else if (r >= 5) { yy -= (0.5 + 0.5 * Math.sin(a * 7)) * 0.09 * (r - 4); rr *= 1 + lump(a, 0) * 0.12; } // frosting drips
      else rr *= 1 + lump(a, 0) * 0.08;
      data.push(Math.cos(a) * rr, yy, Math.sin(a) * rr, 0, 0, 0, top);
    }
  }
  for (let r = 0; r < prof.length - 1; r++) for (let i = 0; i < SEG; i++) {
    const a = r * SEG + i, b = r * SEG + (i + 1) % SEG, c = a + SEG, d = b + SEG;
    index.push(a, c, b, b, c, d);
  }
  // smooth normals
  const n = data.length / 7, acc = new Float64Array(n * 3);
  for (let t = 0; t < index.length; t += 3) {
    const i0 = index[t], i1 = index[t + 1], i2 = index[t + 2];
    const ax = data[i1 * 7] - data[i0 * 7], ay = data[i1 * 7 + 1] - data[i0 * 7 + 1], az = data[i1 * 7 + 2] - data[i0 * 7 + 2];
    const bx = data[i2 * 7] - data[i0 * 7], by = data[i2 * 7 + 1] - data[i0 * 7 + 1], bz = data[i2 * 7 + 2] - data[i0 * 7 + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    for (const i of [i0, i1, i2]) { acc[i * 3] += cx; acc[i * 3 + 1] += cy; acc[i * 3 + 2] += cz; }
  }
  for (let i = 0; i < n; i++) {
    let x = acc[i * 3], y = acc[i * 3 + 1], z = acc[i * 3 + 2];
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    // make normals point away from the island's axis/centre
    const px = data[i * 7], py = data[i * 7 + 1] + 0.3, pz = data[i * 7 + 2];
    if (x * px + y * py + z * pz < 0) { x = -x; y = -y; z = -z; }
    data[i * 7 + 3] = x / l; data[i * 7 + 4] = y / l; data[i * 7 + 5] = z / l;
  }
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}

function makeIslands(R) {
  const gl = R.gl;
  const I = { prog: glProgram(gl, ISLAND_VS, ISLAND_FS, 'island'), inst: new Float32Array(MAX_ISLANDS * 8), n: 0 };
  const m = buildIslandMesh();
  I.count = m.index.length;
  I.vao = gl.createVertexArray();
  gl.bindVertexArray(I.vao);
  glAttribs(gl, glBuffer(gl, m.data), [[0, 3], [1, 3], [2, 1]]);
  I.ibo = glBuffer(gl, m.index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
  I.vbo = glBuffer(gl, I.inst, gl.DYNAMIC_DRAW);
  glAttribs(gl, I.vbo, [[3, 4], [4, 4]], 1);
  gl.bindVertexArray(null);
  return I;
}

// Fill the instance list for islands near z.
function islandsUpdate(I, z, seed, style) {
  const st = style || [0.8, 1.3, 1, 1];
  let n = 0;
  const k0 = Math.floor((z - ISLAND_BEHIND) / ISLAND_SLOT), k1 = Math.floor((z + ISLAND_AHEAD) / ISLAND_SLOT);
  for (let k = k0; k <= k1 && n < MAX_ISLANDS; k++) {
    const h = (i) => hash01(k * 9176 + i * 131 + seed * 7);
    const count = h(0) < 0.25 ? 0 : h(1) < 0.6 ? 1 : 2;
    for (let j = 0; j < count && n < MAX_ISLANDS; j++) {
      // around the tunnel, kept out of the straight-ahead view so the sun stays clear
      const ang = h(2 + j) * Math.PI * 2;
      const dist = (70 + h(4 + j) * 190) * st[3];
      const scale = (7 + h(6 + j) * 20 * (dist / 160)) * st[2];
      const o = n * 8;
      I.inst[o] = Math.cos(ang) * dist; I.inst[o + 1] = Math.sin(ang) * dist * 0.75 - 10; I.inst[o + 2] = k * ISLAND_SLOT + h(8 + j) * ISLAND_SLOT;
      I.inst[o + 3] = scale;
      I.inst[o + 4] = h(10 + j) * 6.283; I.inst[o + 5] = h(12 + j); I.inst[o + 6] = st[0] + h(14 + j) * (st[1] - st[0]); I.inst[o + 7] = 0;
      n++;
      // a small satellite rock beside some islands
      if (h(16 + j) < 0.55 && n < MAX_ISLANDS) {
        const q = n * 8;
        I.inst[q] = I.inst[o] + (h(18 + j) - 0.5) * scale * 3; I.inst[q + 1] = I.inst[o + 1] - scale * (0.4 + h(20 + j) * 0.8);
        I.inst[q + 2] = I.inst[o + 2] + (h(22 + j) - 0.5) * scale * 3; I.inst[q + 3] = scale * (0.18 + h(24 + j) * 0.15);
        I.inst[q + 4] = h(26 + j) * 6.283; I.inst[q + 5] = h(28 + j); I.inst[q + 6] = 0.7; I.inst[q + 7] = 0;
        n++;
      }
    }
  }
  I.n = n;
}

function islandsDraw(R, I) {
  if (!I.n) return;
  const gl = R.gl, p = I.prog;
  gl.bindBuffer(gl.ARRAY_BUFFER, I.vbo);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, I.inst, 0, I.n * 8);
  gl.useProgram(p.prog);
  gl.uniformMatrix4fv(p.u.u_viewProj, false, R.viewProj); if (p.u.u_bend) gl.uniform4fv(p.u.u_bend, R.bend);
  setSkyUniforms(R, p);
  gl.uniform3fv(p.u.u_islandTop, R.world.islandTop);
  gl.uniform3fv(p.u.u_islandRock, R.world.islandRock);
  gl.uniform3fv(p.u.u_islandRock2, R.world.islandRock2);
  gl.disable(gl.CULL_FACE);
  gl.bindVertexArray(I.vao);
  gl.drawElementsInstanced(gl.TRIANGLES, I.count, gl.UNSIGNED_SHORT, 0, I.n);
  R.stats.drawCalls++; R.stats.tris += I.n * I.count / 3;
}

'use strict';
// Pickups and obstacles: drops, golden drops, rings, low bars, low gates.
// One instanced mesh per kind; instance data is refilled each frame for the rows in view (no allocation).

const ITEM_VS = GLSL_COMMON + `
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_nrm;
layout(location=2) in float a_part;
layout(location=3) in vec3 a_ip;     // world position (on the floor point + height)
layout(location=4) in vec4 a_iu;     // floor normal xy, scale x (lane width), scale y
layout(location=5) in vec4 a_ix;     // phase, spin speed, bob amount, pop (0..1 while collected)
uniform mat4 u_viewProj;
uniform float u_time;
out vec3 v_pos;
out vec3 v_nrm;
out vec3 v_local;
flat out float v_part;
void main() {
  vec3 p = a_pos, n = a_nrm;
  float ang = a_ix.x + u_time * a_ix.y;
  float c = cos(ang), s = sin(ang);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  n = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
  v_local = a_pos;
  p.x *= a_iu.z; p.y *= a_iu.w;
  n = normalize(vec3(n.x / a_iu.z, n.y / a_iu.w, n.z));
  p.y += a_ix.z * sin(u_time * 3.0 + a_ix.x * 5.0);
  vec3 up = vec3(a_iu.x, a_iu.y, 0.0), right = vec3(-a_iu.y, a_iu.x, 0.0), fwd = vec3(0.0, 0.0, 1.0);
  vec3 wp = a_ip + right * p.x + up * p.y + fwd * p.z;
  v_pos = wp;
  v_nrm = right * n.x + up * n.y + fwd * n.z;
  v_part = a_part;
  gl_Position = u_viewProj * vec4(bendWorld(wp), 1.0);
}
`;

const ITEM_FS = GLSL_COMMON + GLSL_SKY + `
in vec3 v_pos;
in vec3 v_nrm;
in vec3 v_local;
flat in float v_part;
out vec4 o_col;
uniform int u_kind;
uniform float u_time;
uniform float u_blobZ;
uniform int u_pass;
void main() {
  // bars and gates turn see-through once the blob reaches them (so a blob sliding under one stays
  // in view) and as the camera passes through them. Solid parts draw in the opaque pass; the
  // faded parts draw again after the sky, blended over what is behind them (u_pass 1).
  float keep = 1.0;
  if (u_kind >= 4) {
    float camD = length(u_eye - v_pos);
    float reached = 1.0 - smoothstep(u_blobZ + 0.2, u_blobZ + 1.2, v_pos.z);
    // once the blob is past them they only stand between the camera and the blob: nearly gone
    // (Dec 22: a row of passed gates at 30% covered the screen in the duck spots)
    float passed = 1.0 - smoothstep(u_blobZ - 1.4, u_blobZ - 0.3, v_pos.z);
    keep = min(smoothstep(0.7, 2.0, camD), 1.0 - 0.7 * reached - 0.24 * passed);
    if (u_pass == 0 && keep < 0.995) discard;
    if (u_pass == 1 && (keep >= 0.995 || keep < 0.02)) discard;
  }
  vec3 n = normalize(v_nrm);
  vec3 v = normalize(u_eye - v_pos);
  vec3 l = u_sunDir;
  float dif = clamp((dot(n, l) + 0.5) / 1.5, 0.0, 1.0);
  vec3 fill = mix(mix(u_below, u_cloudCol, 0.5), mix(u_upper, u_zenith, 0.3), n.y * 0.5 + 0.5);
  fill = mix(fill, vec3(dot(fill, vec3(0.3, 0.55, 0.15))), 0.5);
  vec3 h = normalize(l + v);
  float spec = pow(max(dot(n, h), 0.0), 48.0);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 col;
  if (u_kind == 1 || u_kind == 3) {            // drop, ring: blue jelly, the same candy material as the blob
    vec3 base = vec3(0.34, 0.52, 1.0);
    float wrap = clamp((dot(n, l) + 0.32) / 1.32, 0.0, 1.0);
    wrap = wrap * wrap * (3.0 - 2.0 * wrap);
    float ndv = max(dot(n, v), 0.0), nh = max(dot(n, h), 0.0);
    vec3 shadowTint = mix(vec3(0.55, 0.5, 0.95), vec3(1.0), wrap);
    col = base * (fill * 0.55 + u_sunCol * wrap * 0.9) * shadowTint;
    col += base * vec3(0.55, 0.95, 1.0) * pow(1.0 - ndv, 1.6) * 0.45;          // light through the thin edge
    col += base * u_sunCol * pow(clamp(dot(v, -l), 0.0, 1.0), 3.0) * 0.3;     // backlit
    col += u_sunCol * (pow(nh, 140.0) * 1.6 + pow(nh, 16.0) * 0.12);           // wet highlight
    col += vec3(1.0) * pow(max(dot(n, normalize(normalize(vec3(-0.5, 0.75, -0.3)) + v)), 0.0), 80.0) * 0.5;
    col = mix(col, base * 0.85 + col * 0.35, 0.3);                              // milky
    col += mix(base, vec3(1.0), 0.5) * pow(1.0 - ndv, 2.4) * 0.6;              // candy rim
  } else if (u_kind == 2) {                     // golden drop: polished, reflects the sky
    vec3 gold = vec3(1.0, 0.76, 0.22);
    vec3 r = reflect(-v, n);
    vec3 env = skyGradient(r);
    col = gold * (u_sunCol * dif * 0.5 + 0.25) + gold * env * 0.6;
    col += u_sunCol * pow(max(dot(n, h), 0.0), 90.0) * 1.6;
    col += vec3(1.0, 0.95, 0.7) * fres * 0.5;
    col += vec3(1.0, 0.78, 0.32) * 0.32;          // lit from within, so the glow pass makes it shine from afar
    float glint = pow(max(0.0, sin(u_time * 4.0 + v_local.y * 9.0)), 30.0);
    col += vec3(1.0) * glint * 0.5;
    if (v_part > 0.5) {                         // sparkle ring: beads of light running round
      float a = atan(v_local.z, v_local.x);
      float bead = pow(max(0.0, sin(a * 9.0 - u_time * 5.0)), 6.0);
      col = mix(vec3(1.0, 0.85, 0.45), vec3(1.0, 1.0, 0.92), bead) * (0.9 + bead * 0.6);
    }
  } else if (u_kind == 4) {                     // low bar: candy stick across the lane, between posts
    vec3 base;
    if (v_part < 0.5) {
      float stripe = step(0.5, fract(v_local.x * 4.0 + atan(v_local.y - 0.69, v_local.z) * 0.32));
      base = mix(vec3(0.96, 0.2, 0.3), vec3(1.0, 0.97, 0.95), stripe);
    } else base = vec3(0.55, 0.3, 0.5);
    col = base * (u_sunCol * dif * 0.62 + fill * 0.4 + 0.28) + vec3(1.0) * spec * 0.5 + vec3(1.0, 0.85, 0.9) * fres * 0.25;
  } else {                                      // low gate: chocolate bar with a slot underneath
    vec3 base;
    if (v_part < 0.5) {
      // moulded squares on every face (grooves between them, a lit bevel on their upper edges)
      // which face of the bar: local x runs along the tunnel, z across it
      vec3 q = abs(v_local - vec3(0.0, 1.02, 0.0)) / vec3(0.47, 0.48, 0.74);
      bool runFace = q.x > max(q.y, q.z), topFace = q.y > q.z && !runFace;
      vec2 uv = runFace ? v_local.zy : topFace ? v_local.xz : v_local.xy;
      vec2 g = fract(uv * 2.7 + vec2(0.5, 0.25));
      float edge = min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y));
      float groove = 1.0 - smoothstep(0.03, 0.1, edge);
      float bevel = smoothstep(0.1, 0.03, 1.0 - g.y) * (1.0 - groove);   // the upper rim of each square catches the light
      base = vec3(0.45, 0.25, 0.16) * (1.0 - groove * 0.4) + vec3(0.2, 0.12, 0.08) * bevel;
      // cream "duck" chevrons pointing down on the faces you run at
      float ch = fract((v_local.y - 0.95) * 3.0 - abs(v_local.z) * 1.6);
      float mark = smoothstep(0.0, 0.06, ch) * (1.0 - smoothstep(0.3, 0.36, ch)) * step(abs(v_local.z), 0.34) * step(0.72, v_local.y) * step(v_local.y, 1.32) * (runFace ? 1.0 : 0.0);
      base = mix(base, vec3(1.0, 0.9, 0.78), mark * 0.92);
    } else {
      // candy-stick legs
      base = mix(vec3(0.96, 0.3, 0.55), vec3(1.0, 0.96, 0.94), step(0.5, fract(v_local.y * 7.0)));
    }
    col = base * (u_sunCol * dif * 0.62 + fill * 0.4 + 0.28) + vec3(1.0) * spec * 0.45 + vec3(1.0, 0.8, 0.7) * fres * 0.2;
  }
  o_col = vec4(applyFog(col, v_pos), u_pass == 1 ? keep : 1.0);
}
`;

const ITEM_MAX = 256, ITEM_FLOATS = 11;
const ITEM_DRAW = [ITEM.DROP, ITEM.GOLD, ITEM.RING, ITEM.BAR, ITEM.GATE];

function buildItemMesh(kind) {
  const mb = makeMeshBuilder();
  switch (kind) {
    case ITEM.DROP: mb.drop([0, -0.05, 0], 0.17, 0, 2); break;
    case ITEM.GOLD: mb.drop([0, -0.08, 0], 0.27, 0, 3); mb.torus([0, -0.02, 0], 0.46, 0.022, 1, 40, 6, true); break;
    case ITEM.RING: mb.torus([0, 0, 0], 0.48, 0.085, 0, 36, 10); break;
    case ITEM.BAR:
      // hit slab is 0.48..0.90 above the floor; the stick fills it, posts reach the floor
      mb.cylinder([-0.44, 0.69, 0], [0.44, 0.69, 0], 0.16, 0, 18);
      mb.cylinder([-0.44, 0.0, 0], [-0.44, 0.69, 0], 0.07, 1, 10);
      mb.cylinder([0.44, 0.0, 0], [0.44, 0.69, 0], 0.07, 1, 10);
      break;
    case ITEM.GATE:
      // a chocolate block filling the row above a low slot: only a sliding blob fits under
      mb.softBox([0, 1.02, 0], [0.47, 0.48, 0.74], 0.11, 0);
      for (const sx of [-0.42, 0.42]) for (const sz of [-0.62, 0.62]) mb.pill([sx, 0.0, sz], [sx, 0.62, sz], 0.075, 0.075, 1, 2);
      break;
  }
  return mb.build();
}

function makeItems(R) {
  const gl = R.gl;
  const I = { prog: glProgram(gl, ITEM_VS, ITEM_FS, 'items'), kinds: {} };
  for (const k of ITEM_DRAW) {
    const m = buildItemMesh(k);
    const K = { n: 0, data: new Float32Array(ITEM_MAX * ITEM_FLOATS), count: m.index.length };
    K.vao = gl.createVertexArray();
    gl.bindVertexArray(K.vao);
    glAttribs(gl, glBuffer(gl, m.data), [[0, 3], [1, 3], [2, 1]]);
    K.vbo = glBuffer(gl, K.data, gl.DYNAMIC_DRAW);
    glAttribs(gl, K.vbo, [[3, 3], [4, 4], [5, 4]], 1);
    glBuffer(gl, m.index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
    K.itype = m.index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    gl.bindVertexArray(null);
    I.kinds[k] = K;
  }
  return I;
}

const _PI = makePoly(), _ipt = { x: 0, y: 0, z: 0 };
function itemsDraw(R, I, sim, row) {
  const lv = sim.level, gl = R.gl;
  for (const k of ITEM_DRAW) I.kinds[k].n = 0;
  const r0 = Math.max(0, row - 4), r1 = Math.min(lv.rows, row + VIEW_AHEAD);
  for (let r = r0; r < r1; r++) {
    const list = sim.itemsByRow[r];
    if (!list || !list.length) continue;
    const z = (r + 0.5) * ROW_LEN;
    polyAt(_PI, lv, z, sim.t);
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (sim.collected[it.id]) continue;
      const K = I.kinds[it.kind];
      if (!K || K.n >= ITEM_MAX) continue;
      const L = _PI.L[it.col];
      polyPoint(_PI, it.col, L / 2, it.h, _ipt);
      const o = K.n * ITEM_FLOATS, D = K.data;
      const nx = _PI.nx[it.col], ny = _PI.ny[it.col];
      const ph = hash01(it.id * 13 + 5) * 6.283;
      D[o] = _ipt.x; D[o + 1] = _ipt.y; D[o + 2] = z;
      D[o + 3] = nx; D[o + 4] = ny;
      const pickup = it.kind === ITEM.DROP || it.kind === ITEM.GOLD || it.kind === ITEM.RING;
      D[o + 5] = pickup ? 1 : L; D[o + 6] = 1;
      D[o + 7] = ph;
      D[o + 8] = it.kind === ITEM.DROP ? 2.2 : it.kind === ITEM.GOLD ? 1.6 : 0;
      D[o + 9] = pickup ? (it.kind === ITEM.RING ? 0.05 : 0.07) : 0;
      D[o + 10] = 0;
      K.n++;
    }
  }
  const p = I.prog;
  gl.useProgram(p.prog);
  gl.uniformMatrix4fv(p.u.u_viewProj, false, R.viewProj); if (p.u.u_bend) gl.uniform4fv(p.u.u_bend, R.bend);
  setSkyUniforms(R, p);
  gl.uniform1f(p.u.u_time, R.time);
  gl.uniform1f(p.u.u_blobZ, sim.p.z);
  gl.uniform1i(p.u.u_pass, 0);
  gl.disable(gl.CULL_FACE);
  for (const k of ITEM_DRAW) {
    const K = I.kinds[k];
    if (!K.n) continue;
    gl.bindBuffer(gl.ARRAY_BUFFER, K.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, K.data, 0, K.n * ITEM_FLOATS);
    gl.uniform1i(p.u.u_kind, k);
    gl.bindVertexArray(K.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, K.count, K.itype, 0, K.n);
    R.stats.drawCalls++; R.stats.instances += K.n; R.stats.tris += K.n * K.count / 3;
  }
}

// Second pass for bars and gates: the parts faded near the blob or the camera, blended (no depth
// write) over the blob and the sky. Uses the instance data the opaque pass just uploaded.
function itemsDrawFaded(R, I, sim) {
  const gl = R.gl, p = I.prog;
  const kinds = [ITEM.BAR, ITEM.GATE].filter((k) => I.kinds[k].n);
  if (!kinds.length) return;
  gl.useProgram(p.prog);
  gl.uniformMatrix4fv(p.u.u_viewProj, false, R.viewProj); if (p.u.u_bend) gl.uniform4fv(p.u.u_bend, R.bend);
  setSkyUniforms(R, p);
  gl.uniform1f(p.u.u_time, R.time);
  gl.uniform1f(p.u.u_blobZ, sim.p.z);
  gl.uniform1i(p.u.u_pass, 1);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  for (const k of kinds) {
    const K = I.kinds[k];
    gl.uniform1i(p.u.u_kind, k);
    gl.bindVertexArray(K.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, K.count, K.itype, 0, K.n);
    R.stats.drawCalls++;
  }
  gl.disable(gl.BLEND);
  gl.disable(gl.CULL_FACE);
}

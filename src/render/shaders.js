'use strict';
// GLSL sources. The sky function is shared by the sky pass and by fog in every other shader,
// so the tunnel always fades into exactly the sky behind it (PLAN F12).

const GLSL_COMMON = `#version 300 es
precision highp float;
precision highp int;
`;

// World look uniforms shared by all shaders (set from the world palette each frame).
const GLSL_SKY = `
uniform vec3 u_sunDir;      // towards the sun
uniform vec3 u_sunCol;
uniform vec3 u_zenith, u_upper, u_horizon, u_below, u_deep;
uniform vec3 u_cloudCol, u_cloudShade;
uniform vec4 u_skyParams;   // x: time, y: cloud cover, z: sun size, w: glow strength
uniform vec4 u_skyParams2;  // x: stars, y: aurora, z: specks, w: lightning flash
uniform vec3 u_eye;
uniform vec2 u_fog;         // start, end

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}

// Base sky gradient (no sun), used for fog and as the sky's lowest layer.
vec3 skyGradient(vec3 d) {
  float y = d.y;
  vec3 c;
  if (y > 0.0) {
    float t1 = smoothstep(0.0, 0.22, y), t2 = smoothstep(0.18, 0.85, y);
    c = mix(u_horizon, u_upper, t1);
    c = mix(c, u_zenith, t2);
  } else {
    float t = smoothstep(0.0, -0.35, y), t2 = smoothstep(-0.25, -1.0, y);
    c = mix(u_horizon, u_below, t);
    c = mix(c, u_deep, t2);
  }
  // warm the side of the sky facing the sun
  float sd = max(dot(d, u_sunDir), 0.0);
  c += u_sunCol * pow(sd, 6.0) * 0.22 * u_skyParams.w;
  return c;
}

vec3 fogColor(vec3 d) {
  vec3 c = skyGradient(d);
  float sd = max(dot(d, u_sunDir), 0.0);
  c += u_sunCol * pow(sd, 24.0) * 0.35 * u_skyParams.w;
  return c;
}

vec3 applyFog(vec3 col, vec3 worldPos) {
  vec3 v = worldPos - u_eye;
  float dist = length(v);
  float f = smoothstep(u_fog.x, u_fog.y, dist);
  f = f * f * (3.0 - 2.0 * f);
  return mix(col, fogColor(v / dist), f);
}
`;

const SKY_VS = GLSL_COMMON + `
layout(location=0) in vec2 a_pos;
uniform mat4 u_invViewProj;
uniform vec3 u_eye;
out vec3 v_dir;
void main() {
  vec4 p = u_invViewProj * vec4(a_pos, 1.0, 1.0);
  v_dir = p.xyz / p.w - u_eye;
  gl_Position = vec4(a_pos, 0.9999, 1.0);
}
`;

const SKY_FS = GLSL_COMMON + GLSL_SKY + `
in vec3 v_dir;
out vec4 o_col;
void main() {
  vec3 d = normalize(v_dir);
  vec3 c = skyGradient(d);
  float sd = max(dot(d, u_sunDir), 0.0);
  // sun disc with a soft edge and a wide glow
  float size = u_skyParams.z;
  float disc = smoothstep(1.0 - size * 1.15, 1.0 - size * 0.85, sd);
  c = mix(c, u_sunCol * 1.08, disc);
  c += u_sunCol * (pow(sd, 18.0) * 0.45 + pow(sd, 120.0) * 0.5) * u_skyParams.w;
  o_col = vec4(c, 1.0);
}
`;

// Tiles: an instanced pillow mesh fitted to 4 corners (so trapezoids in shape morphs work too).
const TILE_VS = GLSL_COMMON + `
layout(location=0) in vec3 a_uvw;      // u, v in [0,1]; w = height along the tile normal (units)
layout(location=1) in vec3 a_nrm;      // normal in tile space (u, v, w axes)
layout(location=2) in float a_edge;    // 0 centre -> 1 rim
layout(location=3) in vec3 a_c0;
layout(location=4) in vec3 a_c1;
layout(location=5) in vec3 a_c2;
layout(location=6) in vec3 a_c3;
layout(location=7) in vec3 a_n0;
layout(location=8) in vec3 a_n1;
layout(location=9) in vec4 a_info;     // type, variant, row, state
uniform mat4 u_viewProj;
uniform mat4 u_model;
out vec3 v_pos;
out vec3 v_nrm;
out vec2 v_uv;
out float v_edge;
out vec4 v_info;
out vec3 v_tN;
void main() {
  float u = a_uvw.x, v = a_uvw.y;
  vec3 p0 = mix(a_c0, a_c1, u), p1 = mix(a_c2, a_c3, u);
  vec3 base = mix(p0, p1, v);
  vec3 N = normalize(mix(a_n0, a_n1, u));
  vec3 T = normalize(mix(a_c1 - a_c0, a_c3 - a_c2, v));
  vec3 B = normalize(mix(a_c2 - a_c0, a_c3 - a_c1, u));
  vec3 pos = base + N * a_uvw.z;
  vec3 n = normalize(T * a_nrm.x + B * a_nrm.y + N * a_nrm.z);
  vec4 wp = u_model * vec4(pos, 1.0);
  v_pos = wp.xyz;
  v_nrm = mat3(u_model) * n;
  v_tN = mat3(u_model) * N;
  v_uv = vec2(u, v);
  v_edge = a_edge;
  v_info = a_info;
  gl_Position = u_viewProj * wp;
}
`;

const TILE_FS = GLSL_COMMON + GLSL_SKY + `
in vec3 v_pos;
in vec3 v_nrm;
in vec2 v_uv;
in float v_edge;
in vec4 v_info;
in vec3 v_tN;
out vec4 o_col;
uniform vec3 u_tileBase, u_tileAccent, u_tileSeam;
void main() {
  vec3 n = normalize(v_nrm);
  vec3 v = normalize(u_eye - v_pos);
  vec3 l = u_sunDir;
  float variant = v_info.y;
  vec3 base = mix(u_tileBase, u_tileBase * vec3(1.02, 0.97, 0.98), step(0.5, fract(variant * 7.13)));
  // gummy light: wrapped diffuse, sky fill, rim
  float wrap = 0.45;
  float dif = clamp((dot(n, l) + wrap) / (1.0 + wrap), 0.0, 1.0);
  vec3 skyUp = mix(u_below, u_upper, n.y * 0.5 + 0.5);
  vec3 col = base * (u_sunCol * dif * 0.75 + skyUp * 0.55);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += u_sunCol * fres * 0.18;
  // seam / soft cartoon edge
  col = mix(col, u_tileSeam * (0.6 + 0.4 * dif), smoothstep(0.55, 1.0, v_edge) * 0.85);
  o_col = vec4(applyFog(col, v_pos), 1.0);
}
`;

// The blob: a sphere (plus eyes and features) deformed by spring values in the vertex shader.
const BLOB_VS = GLSL_COMMON + `
layout(location=0) in vec3 a_pos;     // unit-radius local space: x right, y up, z forward
layout(location=1) in vec3 a_nrm;
layout(location=2) in float a_part;   // 0 body, 1 eye white, 2 pupil, 3 feature A, 4 feature B
uniform mat4 u_viewProj;
uniform vec3 u_origin;                // ground contact point (world)
uniform vec3 u_right, u_up, u_fwd;    // blob frame (world)
uniform float u_radius;
uniform vec4 u_squash;                // x: vertical scale, y: lean (shear x by y), z: jiggle x, w: jiggle z
uniform vec4 u_stretch;               // xyz: local stretch dir, w: stretch factor (>=1)
uniform vec4 u_wobble;                // x: time, y: amplitude, z: landing splat (0..1), w: blink
uniform vec2 u_look;
out vec3 v_pos;
out vec3 v_nrm;
out float v_part;
out vec3 v_local;

vec3 deform(vec3 p) {
  // goo wobble: low-frequency surface waves
  float w = sin(u_wobble.x * 9.0 + p.y * 3.1 + p.x * 2.3) * 0.5 + sin(u_wobble.x * 13.0 - p.z * 3.7) * 0.5;
  p += normalize(p + 1e-4) * w * u_wobble.y;
  // stretch along velocity, volume kept
  float s = u_stretch.w;
  vec3 dir = u_stretch.xyz;
  float along = dot(p, dir);
  vec3 perp = p - dir * along;
  p = dir * along * s + perp / sqrt(s);
  // squash: vertical scale with horizontal compensation (volume kept)
  float sy = u_squash.x;
  float sxz = 1.0 / sqrt(sy);
  p = vec3(p.x * sxz, p.y * sy, p.z * sxz);
  // lean and jiggle: shear by height
  float hgt = p.y + sy; // 0 at the bottom
  p.x += (u_squash.y + u_squash.z) * hgt;
  p.z += u_squash.w * hgt;
  // landing splat: flatten the bottom and spread it
  float splat = u_wobble.z;
  float bottom = smoothstep(-0.2, -1.0, p.y / sy);
  p.xz *= 1.0 + bottom * splat * 0.35;
  return p;
}

void main() {
  vec3 p = a_pos;
  if (a_part == 2.0) p.xy += u_look * 0.06;
  if (a_part == 1.0 || a_part == 2.0) {
    // blink: squash eyes vertically around their own centre height
    p.y = mix(p.y, 0.55, u_wobble.w * 0.85);
  }
  vec3 q = deform(p);
  // normal by finite differences of the deformation (cheap enough for ~800 verts)
  vec3 t1 = normalize(cross(a_nrm, abs(a_nrm.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0)));
  vec3 t2 = cross(a_nrm, t1);
  vec3 q1 = deform(p + t1 * 0.02), q2 = deform(p + t2 * 0.02);
  vec3 n = normalize(cross(q1 - q, q2 - q));
  if (dot(n, a_nrm) < 0.0) n = -n;
  float bottomY = -u_squash.x;
  vec3 lp = vec3(q.x, q.y - bottomY, q.z) * u_radius;
  vec3 wp = u_origin + u_right * lp.x + u_up * lp.y + u_fwd * lp.z;
  v_pos = wp;
  v_nrm = u_right * n.x + u_up * n.y + u_fwd * n.z;
  v_part = a_part;
  v_local = a_pos;
  gl_Position = u_viewProj * vec4(wp, 1.0);
}
`;

const BLOB_FS = GLSL_COMMON + GLSL_SKY + `
in vec3 v_pos;
in vec3 v_nrm;
in float v_part;
in vec3 v_local;
out vec4 o_col;
uniform vec3 u_body, u_belly, u_featA, u_featB, u_glow;
void main() {
  vec3 n = normalize(v_nrm);
  vec3 v = normalize(u_eye - v_pos);
  vec3 l = u_sunDir;
  vec3 base = u_body;
  if (v_part == 1.0) base = vec3(0.98, 0.97, 0.96);
  else if (v_part == 2.0) base = vec3(0.08, 0.06, 0.12);
  else if (v_part == 3.0) base = u_featA;
  else if (v_part == 4.0) base = u_featB;
  else base = mix(u_body, u_belly, smoothstep(0.1, 0.9, v_local.z * 0.7 - v_local.y * 0.6));
  float wrap = 0.6;
  float dif = clamp((dot(n, l) + wrap) / (1.0 + wrap), 0.0, 1.0);
  vec3 skyUp = mix(u_below, u_upper, n.y * 0.5 + 0.5);
  float ndv = max(dot(n, v), 0.0);
  vec3 col = base * (u_sunCol * dif * 0.7 + skyUp * 0.5);
  // fake subsurface: light leaking through the thin edges, and an inner glow
  float fres = pow(1.0 - ndv, 2.5);
  if (v_part == 0.0 || v_part >= 3.0) {
    col += u_glow * (0.25 + 0.35 * fres);
    col += u_sunCol * base * pow(max(dot(-v, l), 0.0), 3.0) * fres * 1.2;
  }
  // glossy highlight
  vec3 h = normalize(l + v);
  float spec = pow(max(dot(n, h), 0.0), 80.0);
  col += u_sunCol * spec * (v_part == 2.0 ? 0.9 : 0.6);
  col += vec3(1.0) * pow(max(dot(n, normalize(v + vec3(0.0, 0.6, 0.0))), 0.0), 40.0) * 0.18;
  o_col = vec4(applyFog(col, v_pos), 1.0);
}
`;

// Soft particles: camera-facing quads drawn as glossy droplets or soft puffs.
const FX_VS = GLSL_COMMON + `
layout(location=0) in vec2 a_corner;
layout(location=1) in vec4 a_posSize;   // xyz, size
layout(location=2) in vec4 a_col;       // rgb, alpha
layout(location=3) in vec2 a_kind;      // x: 0 droplet, 1 puff, 2 sparkle; y: stretch
layout(location=4) in vec3 a_vel;
uniform mat4 u_viewProj;
uniform vec3 u_camRight, u_camUp;
out vec2 v_uv;
out vec4 v_col;
out float v_kind;
out vec3 v_pos;
void main() {
  vec3 right = u_camRight, up = u_camUp;
  // stretch droplets along their velocity on screen
  float st = a_kind.y;
  vec3 vdir = a_vel;
  float vl = length(vdir);
  vec3 off = right * a_corner.x + up * a_corner.y;
  if (st > 0.0 && vl > 0.01) {
    vec3 vd = vdir / vl;
    off += vd * dot(off, vd) * st;
  }
  vec3 wp = a_posSize.xyz + off * a_posSize.w;
  v_uv = a_corner;
  v_col = a_col;
  v_kind = a_kind.x;
  v_pos = wp;
  gl_Position = u_viewProj * vec4(wp, 1.0);
}
`;

const FX_FS = GLSL_COMMON + GLSL_SKY + `
in vec2 v_uv;
in vec4 v_col;
in float v_kind;
in vec3 v_pos;
out vec4 o_col;
void main() {
  float r2 = dot(v_uv, v_uv);
  if (r2 > 1.0) discard;
  vec3 col = v_col.rgb;
  float a = v_col.a;
  if (v_kind < 0.5) {
    // droplet: shaded sphere with a highlight
    vec3 n = vec3(v_uv, sqrt(1.0 - r2));
    float lit = 0.65 + 0.35 * dot(n, normalize(vec3(-0.4, 0.6, 0.7)));
    col *= lit;
    col += vec3(1.0) * pow(max(dot(n, normalize(vec3(-0.35, 0.5, 0.8))), 0.0), 30.0) * 0.8;
    a *= smoothstep(1.0, 0.85, r2);
  } else if (v_kind < 1.5) {
    a *= (1.0 - r2) * (1.0 - r2);
  } else {
    float s = max(1.0 - abs(v_uv.x) * 6.0, 0.0) * (1.0 - abs(v_uv.y)) + max(1.0 - abs(v_uv.y) * 6.0, 0.0) * (1.0 - abs(v_uv.x));
    a *= clamp(s + (1.0 - r2) * 0.4 * (1.0 - r2), 0.0, 1.0);
  }
  vec3 fc = applyFog(col, v_pos);
  o_col = vec4(fc, a);
}
`;

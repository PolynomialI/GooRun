'use strict';
// GLSL sources. The sky function is shared by the sky pass and by fog in every other shader,
// so the tunnel always fades into exactly the sky behind it (PLAN F12).

const GLSL_COMMON = `#version 300 es
precision highp float;
precision highp int;
// smoothstep with its edges reversed (falls from 1 to 0): GLSL leaves smoothstep(a, b, x)
// undefined when a >= b, so it is never called that way
float rstep(float a, float b, float x) { return 1.0 - smoothstep(b, a, x); }
// The bent-world view (PLAN §7.6): everything is drawn bent away from the camera by an amount that
// grows with the square of the distance along the tunnel, so the tunnel ahead sweeps left, right,
// up and down while what is near the blob stays straight. Visual only: play is unchanged.
uniform vec4 u_bend;   // x: camera z, y: sideways curve, z: up-down curve
vec3 bendWorld(vec3 p) { float dz = p.z - u_bend.x; p.xy += u_bend.yz * (dz * dz / (1.0 + dz * dz * 2.5e-5)); return p; }
`;

// World look uniforms shared by all shaders (set from the world palette each frame).
const GLSL_SKY = `
uniform vec3 u_sunDir;      // towards the sun
uniform vec3 u_sunCol;
uniform vec3 u_zenith, u_upper, u_horizon, u_below, u_deep;
uniform vec3 u_cloudCol, u_cloudShade;
uniform vec4 u_skyParams;   // x: time, y: cloud cover, z: sun size, w: glow strength
uniform vec4 u_skyParams2;  // x: stars, y: aurora, z: specks, w: lightning flash
uniform vec4 u_skyParams3;  // x: moon (0 sun, 1 full, 2 crescent, 3 none), y: neon bands, z: flash bearing, w: storm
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
    float t = rstep(0.0, -0.35, y), t2 = rstep(-0.25, -1.0, y);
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

// Soft shoulder above 0.75 so bright sky and glows roll off instead of clipping to white.
vec3 tonemap(vec3 c) {
  vec3 k = max(c - 0.75, 0.0);
  return min(c, 0.75) + k / (1.0 + k * 1.6);
}

vec3 applyFog(vec3 col, vec3 worldPos) {
  vec3 v = worldPos - u_eye;
  float dist = length(v);
  float f = smoothstep(u_fog.x, u_fog.y, dist);
  f = f * f * (3.0 - 2.0 * f);
  return tonemap(mix(col, fogColor(v / dist), f));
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
uniform float u_skyWorld;   // 1-5: each world's own showpiece in the sky (Dec 21)

// A planet hanging in the sky: a lit sphere with soft bands, and a tilted ring round it.
vec3 planet(vec3 c, vec3 d, vec3 pd, float rad, vec3 colA, vec3 colB, float bands, vec3 ringCol, float tilt, vec3 sunD) {
  float pz = dot(d, pd);
  if (pz < 0.5) return c;
  vec3 rt = normalize(cross(pd, vec3(0.0, 1.0, 0.0))), up2 = cross(rt, pd);
  vec2 m = vec2(dot(d, rt), dot(d, up2)) / rad;
  float ct = cos(tilt), st = sin(tilt);
  vec2 rm = vec2(m.x * ct - m.y * st, m.x * st + m.y * ct);      // the ring's own frame
  float r = length(m);
  // ring (an ellipse round the planet); the half in front is drawn over the planet
  vec2 re = vec2(rm.x, rm.y / 0.26);
  float rr = length(re);
  float ring = smoothstep(1.35, 1.42, rr) * (1.0 - smoothstep(2.15, 2.3, rr)) * (0.55 + 0.45 * sin(rr * 26.0));
  bool front = rm.y < 0.0;
  if (r < 1.0) {
    float z = sqrt(1.0 - r * r);
    vec3 nw = rt * m.x + up2 * m.y - pd * z;
    // lit from the upper side facing the viewer, so a planet always reads as a bright ball
    vec3 L = normalize(-pd + up2 * 0.7 + rt * (sunD.x > 0.0 ? 0.6 : -0.6));
    float dif = 0.38 + 0.62 * clamp(dot(nw, L), 0.0, 1.0);
    float lat = rm.y + 0.08 * sin(rm.x * 7.0);
    vec3 pc = mix(colA, colB, 0.5 + 0.5 * sin(lat * bands));
    pc *= dif;
    pc += colA * pow(1.0 - z, 3.0) * 0.6;                      // a soft atmosphere at the rim
    float edge = smoothstep(1.0, 0.97, r);
    c = mix(c, mix(pc, c, 0.12), edge);
    if (front) c = mix(c, ringCol, ring * 0.85);
  } else {
    c += colA * exp(-(r - 1.0) * 9.0) * 0.18;                  // glow round the planet
    c = mix(c, ringCol, ring * 0.85);
  }
  return c;
}

// Far rock spires: thin silhouettes along the horizon, by azimuth.
float spires(float az, float el) {
  float h = 0.0;
  for (int i = 0; i < 3; i++) {
    float f = 7.0 + float(i) * 5.0;
    float cell = floor(az * f);
    float x = fract(az * f) - 0.5;
    float r = hash12(vec2(cell, float(i) * 17.0));
    if (r < 0.55) continue;
    float w = 0.05 + 0.08 * hash12(vec2(cell, 3.0 + float(i)));
    float top = (0.04 + 0.11 * hash12(vec2(cell, 9.0 + float(i)))) * (1.0 - float(i) * 0.25);
    // tall tapering spire with a slightly rounded tip and a wider foot
    float xn = abs(x) / w;
    float shape = top * (1.0 - smoothstep(0.0, 1.0, xn)) * (1.0 - 0.55 * sqrt(min(xn, 1.0)));
    shape = max(shape, top * 0.12 * (1.0 - smoothstep(0.0, 1.8, xn)));
    h = max(h, shape);
  }
  return rstep(h, h - 0.004, el);
}

void main() {
  vec3 d = normalize(v_dir);
  float t = u_skyParams.x;
  float cover = u_skyParams.y;
  vec3 c = skyGradient(d);
  float az = atan(d.x, d.z) / 6.2831853;
  float el = d.y;
  vec3 sunD = u_sunDir;
  float sd = max(dot(d, sunD), 0.0);

  // stars / sparkles high up
  if (u_skyParams2.x > 0.0 && el > 0.1) {
    vec2 g = vec2(az * 220.0, el * 90.0);
    vec2 cell = floor(g);
    float r = hash12(cell);
    vec2 f = fract(g) - 0.5 - (vec2(hash12(cell + 7.1), hash12(cell + 3.3)) - 0.5) * 0.6;
    float star = rstep(0.08, 0.0, length(f)) * step(0.93, r);
    star *= 0.6 + 0.4 * sin(t * (1.5 + r * 3.0) + r * 40.0);
    c += vec3(1.0, 0.95, 0.9) * star * u_skyParams2.x * smoothstep(0.1, 0.5, el);
  }


  // sun or moon: soft disc and layered glow
  float size = u_skyParams.z;
  float ang = acos(clamp(sd, -1.0, 1.0));
  float moon = u_skyParams3.x;
  vec3 glowCol = mix(u_horizon, u_sunCol, 0.45);
  c += glowCol * (pow(sd, 5.0) * 0.16 + pow(sd, 36.0) * 0.32) * u_skyParams.w;
  if (moon < 0.5) {
    float disc = rstep(size, size * 0.86, ang);
    c += u_sunCol * rstep(size * 2.2, size, ang) * 0.25 * u_skyParams.w;
    c = mix(c, mix(u_sunCol, vec3(1.0, 0.98, 0.9), 0.35) * 1.12, disc);
  } else if (moon < 2.5 && size > 0.0) {
    // moon: a pale disc with soft grey seas, a thin halo; a crescent shows the dark part faintly
    vec3 rt = normalize(cross(sunD, vec3(0.0, 1.0, 0.0)));
    vec3 up2 = cross(rt, sunD);
    vec2 m = vec2(dot(d, rt), dot(d, up2)) / size;
    float r = length(m);
    float disc = 1.0 - smoothstep(0.92, 1.0, r);
    float seas = smoothstep(0.45, 0.7, vnoise(m * 2.3 + 5.0)) * 0.22 + smoothstep(0.5, 0.8, vnoise(m * 5.0 + 1.0)) * 0.1;
    vec3 face = mix(vec3(1.0, 0.99, 0.95), u_sunCol, 0.3) * (1.05 - seas);
    float lit = 1.0;
    if (moon > 1.5) lit = smoothstep(0.86, 1.0, length(m - vec2(-0.42, 0.18)));
    face = mix(c + face * 0.06, face, lit);
    c += u_sunCol * exp(-max(r - 1.0, 0.0) * 2.2) * 0.12 * (1.0 - disc);
    c = mix(c, face, disc);
  }

  // each world's showpiece (behind the clouds)
  int sw = int(u_skyWorld + 0.5);
  if (sw == 1) {        // Sunset Candy: a candy-striped planet with a sugar ring
    c = planet(c, d, normalize(vec3(-0.34, 0.15, 0.9)), 0.12, vec3(1.0, 0.5, 0.72), vec3(1.0, 0.86, 0.62), 30.0, vec3(1.0, 0.9, 0.95), 0.35, sunD);
  } else if (sw == 2) { // Lagoon Dusk: a pale banded giant and a small second moon
    c = planet(c, d, normalize(vec3(0.3, 0.07, 0.95)), 0.15, vec3(1.0, 0.6, 0.5), vec3(1.0, 0.86, 0.68), 18.0, vec3(0.85, 1.0, 0.95), -0.3, sunD);
    c = planet(c, d, normalize(vec3(0.08, 0.2, 0.95)), 0.03, vec3(1.0, 0.85, 0.8), vec3(0.9, 0.7, 0.75), 6.0, vec3(0.0), 0.0, sunD);
  } else if (sw == 3) { // Aurora Night: shooting stars now and then
    for (int i = 0; i < 3; i++) {
      float fi = float(i), per = 4.0 + fi * 1.7, k = floor((t + fi * 2.3) / per), ph = fract((t + fi * 2.3) / per);
      vec2 p0 = vec2(hash12(vec2(k, fi)) - 0.5, 0.3 + 0.35 * hash12(vec2(fi, k + 3.0)));
      vec2 dir = normalize(vec2(hash12(vec2(k + 7.0, fi)) > 0.5 ? 1.0 : -1.0, -0.45));
      vec2 head = p0 + dir * ph * 0.5;
      vec2 q = vec2(fract(az + 0.5) - 0.5, el) - head;
      float along = dot(q, -dir), across = abs(dot(q, vec2(-dir.y, dir.x)));
      float trail = step(0.0, along) * exp(-along * 18.0) * exp(-across * across * 4.0e5);
      c += vec3(0.9, 0.95, 1.0) * trail * smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.35, 0.5, ph)) * 2.0;
    }
    // a faint band of far stars and dust across the sky
    float mw = exp(-pow((el - 0.45 - 0.15 * sin(az * 6.2832)) * 6.0, 2.0)) * smoothstep(0.1, 0.3, el);
    c += vec3(0.55, 0.6, 0.9) * mw * fbm(vec2(az * 30.0, el * 12.0)) * 0.18;
  } else if (sw == 4) { // Citrus Noon: sun rays wheeling slowly round the sun
    vec3 rt = normalize(cross(sunD, vec3(0.0, 1.0, 0.0))), up2 = cross(rt, sunD);
    float ra = atan(dot(d, up2), dot(d, rt));
    float rays = pow(0.5 + 0.5 * sin(ra * 11.0 + t * 0.06), 3.0) * 0.6 + pow(0.5 + 0.5 * sin(ra * 7.0 - t * 0.04 + 1.3), 4.0) * 0.4;
    c += u_sunCol * rays * pow(sd, 3.0) * 0.28;
  } else if (sw == 5) { // Neon Storm: a striped neon sun sitting on the horizon
    vec3 sun5 = normalize(vec3(sunD.x, 0.06, sunD.z));
    vec3 rt = normalize(cross(sun5, vec3(0.0, 1.0, 0.0))), up2 = cross(rt, sun5);
    vec2 m = vec2(dot(d, rt), dot(d, up2)) / 0.2;
    float r = length(m);
    if (dot(d, sun5) > 0.5 && r < 1.0) {
      float stripe = m.y < 0.0 ? step(0.38 + m.y * 0.5, fract(m.y * 5.0 - t * 0.15)) : 1.0;
      vec3 sc = mix(vec3(1.0, 0.2, 0.65), vec3(1.0, 0.85, 0.3), smoothstep(-0.8, 0.9, m.y));
      c = mix(c, sc * 1.2, smoothstep(1.0, 0.97, r) * stripe);
    }
    if (dot(d, sun5) > 0.5) c += vec3(1.0, 0.3, 0.7) * exp(-max(r - 1.0, 0.0) * 4.0) * 0.12;
  }

  // cloud banks near the horizon (puffy rows), lit from the sun side
  if (el > -0.02 && el < 0.32) {
    vec2 q = vec2(az * 9.0 + t * 0.004, el * 26.0);
    float n = fbm(q + vec2(0.0, fbm(q * 0.5) * 1.5));
    float band = rstep(0.30, 0.02, el) * smoothstep(-0.02, 0.03, el);
    float dens = smoothstep(0.55 - cover * 0.25, 0.72 - cover * 0.2, n * band + band * 0.28);
    float nl = fbm(q + vec2(-sunD.x * 0.6, -0.45));
    float lit = clamp((n - nl) * 4.0 + 0.45 + (1.0 - el * 3.0) * 0.1, 0.0, 1.0);
    vec3 cc = mix(u_cloudShade, u_cloudCol, lit);
    cc = mix(cc, u_cloudShade * 0.85, smoothstep(0.75, 1.0, dens) * 0.25);
    cc += u_sunCol * pow(sd, 8.0) * 0.6 * (1.0 - dens * 0.5);
    c = mix(c, cc, dens * 0.92);
  }

  // far lightning (Neon Storm): the clouds round one bearing light up from inside
  if (u_skyParams2.w > 0.0) {
    float da = abs(fract(az - u_skyParams3.z + 0.5) - 0.5);
    float near = exp(-da * da * 160.0) * exp(-max(el - 0.05, 0.0) * 8.0) * smoothstep(-0.05, 0.05, el);
    c += vec3(0.85, 0.75, 1.0) * u_skyParams2.w * (near * 1.3 + 0.06);
  }

  // distant spires standing out of the cloud banks, hazed towards the horizon colour
  float sp = spires(az + 0.13, el + 0.004);
  c = mix(c, mix(u_horizon, u_cloudShade, 0.75) * 0.82, sp * 0.75);

  // neon bands (Neon Storm): soft magenta and cyan stripes drifting across the upper sky
  if (u_skyParams3.y > 0.0 && el > 0.0) {
    float b = 0.5 + 0.5 * sin(el * 34.0 - t * 0.25 + sin(az * 12.566 + t * 0.05) * 0.6);
    vec3 bc = mix(vec3(0.15, 0.85, 1.0), vec3(1.0, 0.3, 0.85), smoothstep(0.1, 0.5, el));
    c = mix(c, bc * 0.55, u_skyParams3.y * 0.22 * b * smoothstep(0.02, 0.2, el) * (1.0 - smoothstep(0.55, 0.95, el)));
  }

  // aurora (Aurora Night): two slow ribbons; each a bright lower edge with streaky curtains above it
  if (u_skyParams2.y > 0.0 && el > 0.0) {
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      float a2 = az * 6.2832;
      float y0 = 0.2 + fi * 0.13 + 0.06 * sin(a2 * 2.0 + t * 0.05 + fi * 2.1) + 0.03 * sin(a2 * 5.0 - t * 0.08 + fi);
      float above = el - y0;
      float edge = exp(-above * above * 900.0);
      float curtain = smoothstep(-0.01, 0.0, above) * exp(-max(above, 0.0) * (7.0 + fi * 3.0));
      float streak = 0.55 + 0.45 * vnoise(vec2(az * 260.0 + fi * 40.0, t * 0.25));
      float span = smoothstep(0.15, 0.6, 0.5 + 0.5 * sin(a2 * 1.0 + fi * 2.6 + t * 0.02));
      vec3 ac = mix(vec3(0.25, 1.0, 0.72), vec3(1.0, 0.42, 0.85), smoothstep(0.0, 0.18, above));
      c += ac * (edge * 0.55 + curtain * 0.5 * streak) * span * u_skyParams2.y * smoothstep(0.0, 0.08, el);
    }
  }

  // rising specks (Lagoon Dusk): small glowing motes drifting slowly up
  if (u_skyParams2.z > 0.0 && el > -0.2 && el < 0.55) {
    vec2 g = vec2(az * 70.0, el * 34.0 - t * 0.22);
    vec2 cell = floor(g);
    float r = hash12(cell + 11.0);
    vec2 f = fract(g) - 0.5 - (vec2(hash12(cell + 4.0), hash12(cell + 8.0)) - 0.5) * 0.5;
    float sp = rstep(0.2, 0.0, length(f * vec2(1.0, 0.8))) * step(0.76, r);
    sp += rstep(0.5, 0.0, length(f)) * step(0.76, r) * 0.18;   // soft halo round each mote
    sp *= 0.55 + 0.45 * sin(t * (1.0 + r * 2.0) + r * 30.0);
    vec3 scol = mix(vec3(1.0, 0.85, 0.55), vec3(0.6, 1.0, 0.9), hash12(cell + 2.0));
    c += scol * sp * u_skyParams2.z * 1.3 * smoothstep(-0.2, 0.0, el) * (1.0 - smoothstep(0.35, 0.55, el));
  }

  // high thin clouds (a flat layer above), drifting
  if (el > 0.02) {
    vec2 uv = d.xz / (el + 0.08) * 0.5 + vec2(t * 0.006, t * 0.002);
    float n = fbm(uv * 1.3);
    float dens = smoothstep(0.55 - cover * 0.2, 0.85, n) * smoothstep(0.02, 0.2, el) * rstep(0.95, 0.5, el);
    vec3 cc = mix(u_cloudShade, u_cloudCol, 0.6 + 0.4 * sd);
    c = mix(c, cc, dens * 0.55);
  }

  // cloud sea far below, catching the sun
  if (el < 0.0) {
    float k = -el;
    vec2 uv = d.xz / (k + 0.02) * 0.35 + vec2(t * 0.01, t * 0.004);
    float n = fbm(uv);
    float n2 = fbm(uv * 2.7 + 4.0);
    float h = n * 0.7 + n2 * 0.3;
    float tops = smoothstep(0.35, 0.75, h);
    // puffy relief (Dec 22, performance aside): the slope of the cloud heights, lit from the sun's
    // side, so the sea below reads as billows instead of a flat print
    float e = 0.06;
    float hx = fbm(uv + vec2(e, 0.0)) * 0.7 + fbm((uv + vec2(e, 0.0)) * 2.7 + 4.0) * 0.3;
    float hz = fbm(uv + vec2(0.0, e)) * 0.7 + fbm((uv + vec2(0.0, e)) * 2.7 + 4.0) * 0.3;
    vec3 cn = normalize(vec3(-(hx - h) * 7.0, 1.0, -(hz - h) * 7.0));
    float lamb = clamp(dot(cn, normalize(vec3(sunD.x, 0.55, sunD.z))) * 0.5 + 0.5, 0.0, 1.0);
    vec3 sea = mix(u_cloudShade, u_cloudCol, tops * 0.6 + lamb * 0.55);
    sea *= 0.86 + 0.24 * lamb;
    sea = mix(sea, u_below, 0.3);
    // sun glitter on the cloud tops
    float glint = pow(max(dot(normalize(vec3(d.x, -d.y, d.z)), sunD), 0.0), 30.0);
    sea += u_sunCol * glint * (0.25 + tops * 0.5);
    if (int(u_skyWorld + 0.5) == 5) {
      // Neon Storm: a glowing grid running away over the sea below
      vec2 gq = d.xz / (k + 0.02) * 1.6 + vec2(0.0, t * 0.6);
      vec2 gl = abs(fract(gq) - 0.5);
      float line = max(rstep(0.03, 0.0, gl.x - 0.47), rstep(0.03, 0.0, gl.y - 0.47));
      sea = mix(sea, vec3(1.0, 0.3, 0.85), line * 0.55 * smoothstep(0.0, 0.08, k) * (1.0 - smoothstep(0.4, 0.8, k)));
    }
    float haze = smoothstep(0.0, 0.25, k);
    c = mix(c, sea, haze * 0.95);
    c = mix(c, u_deep, smoothstep(0.35, 1.0, k) * 0.6);
  }
  // horizon haze line
  c += u_horizon * 0.08 * exp(-abs(el) * 40.0);
  o_col = vec4(tonemap(c), 1.0);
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
layout(location=9) in vec4 a_info;     // type, faceOdd + 2*drum + variant, row, column
uniform mat4 u_viewProj;
uniform mat4 u_model;
uniform vec4 u_game;                   // x: sim time, y: beat length, z: crumble delay, w: crumble count
uniform vec4 u_crumble[16];            // triggered patches: patch id, row touched, time touched, wave speed
uniform vec3 u_bounce;                 // last pad used: row, column, time
out vec3 v_pos;
out vec3 v_nrm;
out vec2 v_uv;
out float v_edge;
flat out vec4 v_info;
out vec3 v_tN;
out float v_w;
out float v_state;                     // per-type animation state for the fragment shader

void main() {
  float u = a_uvw.x, v = a_uvw.y;
  float w = a_uvw.z;
  int type = int(a_info.x + 0.5);
  float t = u_game.x;
  float state = 0.0;
  float inset = 0.0;    // shrink towards the tile centre (0..1)
  float lift = 0.0;     // extra height along the normal
  vec2 shake = vec2(0.0);
  float centre = 1.0 - a_edge;
  if (type == 2) {                       // bounce pad: springy dome that breathes, squashes when used
    float used = (abs(u_bounce.x - a_info.z) < 0.5 && abs(u_bounce.y - a_info.w) < 0.5) ? t - u_bounce.z : 9.0;
    float sq = used < 0.6 ? exp(-used * 7.0) * cos(used * 30.0) : 0.0;
    state = sq;
    lift = (0.05 + 0.02 * sin(t * 6.0 + a_info.z) - 0.14 * sq) * centre * step(0.0, w);
  } else if (type == 4) {                // slow goo: sags in the middle, wobbles
    lift = -0.035 * centre * step(0.0, w) + 0.012 * sin(t * 3.0 + u * 7.0 + v * 5.0 + a_info.z) * centre;
  } else if (type == 8) {                // crumble: shake once touched, then fall away
    int n = int(u_game.w + 0.5);
    float patchId = floor(floor(a_info.y) / 4.0);
    for (int i = 0; i < 16; i++) {
      if (i >= n) break;
      vec4 c = u_crumble[i];
      if (abs(c.x - patchId) < 0.5) {
        float dt = t - (c.z + abs(a_info.z - c.y) * 1.6 / c.w);
        if (dt < 0.0) continue;
        if (dt < u_game.z) {
          state = dt / u_game.z;
          shake = vec2(sin(dt * 75.0), cos(dt * 61.0)) * 0.035 * (0.4 + state);
        } else {
          float f = dt - u_game.z;
          state = 1.0 + f;
          lift = -9.0 * f * f - 1.5 * f;
          inset = min(1.0, f * 1.4);
        }
      }
    }
  } else if (type == 9 || type == 10) {  // beat tiles: pop up when on, sink to a frame when off
    float b = t / u_game.y;
    float n = floor(b), f = b - n;
    bool even = mod(n, 2.0) < 0.5;
    bool on = (type == 9) == even;
    // quick pop at each switch (first 0.1 of the beat)
    float pop = smoothstep(0.0, 0.12, f);
    float onAmt = on ? pop : 1.0 - pop;
    state = (on ? 1.0 : 0.0) + f * 0.999;   // integer part: on/off, fraction: progress through the beat
    lift = -0.16 * (1.0 - onAmt);
    inset = 0.08 * (1.0 - onAmt);
  } else if (type == 11) {               // track: rails sit a little lower than the tiles
    lift = -0.05;
    w = min(w, 0.0) * 0.25;
  }
  vec2 uv2 = mix(vec2(u, v), vec2(0.5), inset);
  vec3 p0 = mix(a_c0, a_c1, uv2.x), p1 = mix(a_c2, a_c3, uv2.x);
  vec3 base = mix(p0, p1, uv2.y);
  vec3 N = normalize(mix(a_n0, a_n1, u));
  vec3 T = normalize(mix(a_c1 - a_c0, a_c3 - a_c2, v));
  vec3 B = normalize(mix(a_c2 - a_c0, a_c3 - a_c1, u));
  vec3 pos = base + N * (w + lift) + T * shake.x + B * shake.y * 0.5;
  vec3 n = normalize(T * a_nrm.x + B * a_nrm.y + N * a_nrm.z);
  if (type == 8 && state > 2.2) pos = vec3(0.0, 0.0, -1e5);   // long gone
  vec4 wp = u_model * vec4(pos, 1.0);
  v_pos = wp.xyz;
  v_nrm = mat3(u_model) * n;
  v_tN = mat3(u_model) * N;
  v_uv = vec2(u, v);
  v_edge = a_edge;
  v_info = a_info;
  v_w = w;
  v_state = state;
  gl_Position = u_viewProj * vec4(bendWorld(wp.xyz), wp.w);
}
`;

const TILE_FS = GLSL_COMMON + GLSL_SKY + `
in vec3 v_pos;
in vec3 v_nrm;
in vec2 v_uv;
in float v_edge;
flat in vec4 v_info;
in vec3 v_tN;
in float v_w;
in float v_state;
out vec4 o_col;
uniform vec3 u_tileBase, u_tileAccent, u_tileSeam;
uniform vec2 u_tileStyle;              // x: glass (reflects the sky), y: glowing edges
uniform vec4 u_game;
uniform float u_worldIx;               // which world (1-5): each has its own texture on plain tiles
uniform vec4 u_secRows[2];             // the rows where sections start (checkpoints), up to 8; 1e6 = none

// Each section of a level has its own tile hue, blended over 12 rows where one section meets the
// next (owner, Dec 21: a gradient between sections instead of a gate that splats).
vec3 hueShift(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}
float sectionAt(float row) {
  float s = 0.0;
  for (int i = 0; i < 8; i++) { float r = u_secRows[i / 4][i % 4]; s += smoothstep(r - 6.0, r + 6.0, row); }
  return s;
}

// Piece colours are the same in every world, so a piece always reads the same (shape language).
const vec3 C_PAD = vec3(0.13, 0.80, 0.93);
const vec3 C_SPEED = vec3(1.00, 0.74, 0.18);
const vec3 C_SLOW = vec3(0.47, 0.26, 0.74);
const vec3 C_ICE = vec3(0.86, 0.95, 1.00);
const vec3 C_CONV = vec3(0.16, 0.72, 0.55);
const vec3 C_CRUMBLE = vec3(0.86, 0.62, 0.38);
const vec3 C_BEAT_A = vec3(0.38, 0.88, 0.66);
const vec3 C_BEAT_B = vec3(1.00, 0.45, 0.55);
const vec3 C_RAIL = vec3(0.42, 0.30, 0.52);
const vec3 C_DRUM = vec3(0.45, 0.36, 0.86);

// Shared gummy lighting: wrapped warm key from the sun, sky-coloured hemisphere fill, soft sheen, rim.
vec3 gummyLight(vec3 base, vec3 n, vec3 v, float wrap, float sheen, float rim) {
  vec3 l = u_sunDir;
  float dif = clamp((dot(n, l) + wrap) / (1.0 + wrap), 0.0, 1.0);
  vec3 fillUp = mix(u_upper, u_zenith, 0.3), fillDown = mix(u_below, u_cloudCol, 0.5);
  vec3 fill = mix(fillDown, fillUp, n.y * 0.5 + 0.5);
  fill = mix(fill, vec3(dot(fill, vec3(0.3, 0.55, 0.15))), 0.45); // keep tile colours true
  vec3 col = base * (u_sunCol * dif * 0.62 + fill * 0.42 + 0.3);
  vec3 h = normalize(l + v);
  col += u_sunCol * pow(max(dot(n, h), 0.0), 28.0) * sheen;
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += mix(u_horizon, u_sunCol, 0.5) * fres * rim;
  return col;
}

// Distance to the nearest cell border of a jittered grid (cracks, ice facets).
float cellEdge(vec2 p, float seed) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = vec2(hash12(i + g + seed), hash12(i + g + seed + 17.0)) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}

// Chevron stripe pattern: 1 on a stripe. 'along' runs in the arrow direction.
float chevrons(float along, float across, float k) {
  float f = fract(along + abs(across) * k);
  return smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.38, 0.46, f));
}

void main() {
  vec3 n = normalize(v_nrm);
  vec3 vv = normalize(u_eye - v_pos);
  int type = int(v_info.x + 0.5);
  float flags = floor(v_info.y);
  float variant = fract(v_info.y);
  float faceOdd = mod(flags, 2.0);
  float drum = mod(floor(flags / 2.0), 2.0);
  float t = u_game.x;
  float side = rstep(-0.02, -0.07, v_w);
  float top = 1.0 - side;
  float rimBand = smoothstep(0.55, 0.85, v_edge) * top;
  vec2 uv = v_uv;
  vec2 cuv = uv - 0.5;
  float along = v_info.z + uv.y;     // continuous along the tunnel, in rows
  float across = v_info.w + uv.x;    // continuous around the tunnel, in columns

  // the section's tint: the accent turned round the colour wheel, washed into the base (none in the first)
  float secS = sin(sectionAt(along) * 2.2);
  vec3 tAcc = max(hueShift(u_tileAccent, secS * 0.95), 0.0);
  float lumB = dot(u_tileBase, vec3(0.3, 0.55, 0.15)), lumA = max(0.05, dot(tAcc, vec3(0.3, 0.55, 0.15)));
  vec3 tBase = mix(u_tileBase, min(tAcc * (lumB / lumA), vec3(1.0)), 0.22 * abs(secS)); // same brightness, new hue
  vec3 cream = tBase * (0.97 + 0.05 * variant);
  cream = mix(cream, tAcc, faceOdd * 0.22);
  vec3 rimCol = mix(cream, tAcc, 0.5);
  vec3 sideCol = tAcc * 0.9;
  vec3 topCol = cream;
  float wrap = 0.55, sheen = 0.18, rimL = 0.2;
  vec3 glow = vec3(0.0);

  if (type == 2) {                                   // bounce pad: rings rippling outward
    float r = length(cuv) * 2.0;
    float ring = rstep(0.08, 0.0, abs(fract(r * 1.6 - t * 1.4) - 0.5) - 0.12) * rstep(1.0, 0.85, r);
    float dot0 = rstep(0.2, 0.15, r);
    topCol = mix(C_PAD, vec3(1.0), max(ring * 0.75, dot0));
    // coiled rim: a spiral of light and dark around the edge
    float coil = step(0.5, fract(atan(cuv.y, cuv.x) * 1.9 + v_w * 30.0));
    rimCol = mix(C_PAD * 0.7, vec3(0.85, 1.0, 1.0), coil * 0.6); sideCol = mix(C_PAD * 0.55, C_PAD * 0.85, coil);
    sheen = 0.4; glow = C_PAD * (0.15 + 0.4 * abs(v_state));
  } else if (type == 3) {                            // speed strip: chevrons racing forward
    float ch = chevrons(along * 1.4 - t * 2.6, cuv.x, 0.9);
    topCol = mix(C_SPEED, vec3(1.0, 0.97, 0.85), ch);
    rimCol = C_SPEED * 0.85; sideCol = vec3(0.95, 0.5, 0.15);
    glow = C_SPEED * (0.12 + 0.18 * ch);
  } else if (type == 4) {                            // slow goo: dark, bubbling
    float bub = 0.0;
    vec2 q = vec2(across * 3.0, along * 3.0);
    vec2 cell = floor(q), f = fract(q) - 0.5;
    float h = hash12(cell);
    float life = fract(t * 0.5 + h);
    float br = 0.12 + 0.18 * life;
    bub = rstep(br, br - 0.05, length(f + (vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5) * 0.4)) * step(0.45, h) * (1.0 - life);
    float mottle = fbm(vec2(across, along) * 2.0 + t * 0.15);
    topCol = mix(C_SLOW * 0.75, C_SLOW * 1.2, mottle);
    topCol = mix(topCol, vec3(0.85, 0.7, 1.0), bub * 0.8);
    rimCol = C_SLOW * 0.7; sideCol = C_SLOW * 0.5;
    sheen = 0.55; wrap = 0.35;
  } else if (type == 5) {                            // ice: pale cyan glass, faceted, mirror-glossy, tiny twinkles
    vec2 q = vec2(across, along);
    float e = cellEdge(q * 2.2, 5.0);
    float crack = rstep(0.05, 0.0, e);
    vec2 gc = floor(q * 5.0), gf = fract(q * 5.0);
    vec2 gp = vec2(hash12(gc + 1.3), hash12(gc + 8.1)) * 0.6 + 0.2;
    float tw = pow(max(0.0, sin(t * 2.3 + hash12(gc) * 60.0)), 24.0) * step(0.55, hash12(gc + 4.4));
    float star = rstep(0.07, 0.0, length(gf - gp)) + rstep(0.012, 0.0, abs(gf.x - gp.x)) * rstep(0.2, 0.0, abs(gf.y - gp.y)) + rstep(0.012, 0.0, abs(gf.y - gp.y)) * rstep(0.2, 0.0, abs(gf.x - gp.x));
    vec3 refl = skyGradient(reflect(-vv, n));
    topCol = mix(C_ICE, vec3(0.55, 0.84, 1.0), 0.35 + crack * 0.4);
    topCol = mix(topCol, refl, 0.3);
    rimCol = vec3(0.62, 0.86, 1.0); sideCol = vec3(0.45, 0.72, 0.95);
    sheen = 1.2; rimL = 0.6;
    glow = vec3(1.0) * star * tw * 1.2 * top;
  } else if (type == 6 || type == 7) {               // conveyor: arrows sliding sideways
    float dir = type == 6 ? -1.0 : 1.0;
    float ch = chevrons(dir * (-across * 1.5) + t * 2.2, cuv.y, 0.9);
    // the arrows point in the direction they push
    topCol = mix(C_CONV, vec3(0.9, 1.0, 0.95), ch * 0.85);
    rimCol = C_CONV * 0.8; sideCol = C_CONV * 0.6;
  } else if (type == 8) {                            // crumble: a paler tile crazed with cracks (owner, Dec 21)
    // two layers of jagged cracks: big plates split by fine hairlines that wander (warped grid)
    vec2 q = vec2(across, along);
    vec2 w = vec2(fbm(q * 1.7 + 3.1), fbm(q * 1.7 + 8.4)) - 0.5;
    float big = cellEdge(q * 2.2 + w * 0.9, 11.0);
    float fine = cellEdge(q * 5.5 + w * 1.6, 23.0);
    float touched = clamp(v_state, 0.0, 1.0);
    float crack = max(smoothstep(0.07 + 0.1 * touched, 0.0, big), smoothstep(0.035 + 0.05 * touched, 0.0, fine) * 0.7);
    vec3 pale = mix(cream, vec3(1.0, 0.98, 0.95), 0.45);
    vec3 cut = mix(tAcc, vec3(0.2, 0.12, 0.16), 0.55);
    topCol = mix(pale, cut, crack);
    topCol *= 0.94 + 0.08 * fbm(q * 3.0);
    topCol = mix(topCol, vec3(1.0, 0.95, 0.85), touched * 0.2 * (1.0 - crack));
    rimCol = mix(pale, tAcc, 0.35); sideCol = mix(pale, cut, 0.5);
    sheen = 0.08;
    // keep it lighter than the world's plain tiles in every light (night worlds and glass included)
    glow += pale * (0.22 * (1.0 - crack)) * top;
  } else if (type == 9 || type == 10) {              // beat tiles: A has a ring inset, B a diamond; it shrinks over the beat
    vec3 bc = type == 9 ? C_BEAT_A : C_BEAT_B;
    bool on = v_state >= 1.0;
    float f = fract(v_state);
    float r = type == 9 ? length(cuv) * 2.0 : (abs(cuv.x) + abs(cuv.y)) * 1.45;
    float size = on ? 0.78 * (1.0 - f) + 0.08 : 0.08 + 0.7 * f;   // on: closes in; off: grows back
    float ins = rstep(0.06, 0.0, abs(r - size) - 0.05);
    float warn = (on && f > 1.0 - 0.25 / u_game.y) ? 0.5 + 0.5 * sin(t * 40.0) : 0.0;  // last 0.25 s: flicker
    if (on) {
      topCol = mix(bc, vec3(1.0), ins * 0.85);
      topCol = mix(topCol, vec3(1.0), warn * 0.35);
      rimCol = bc * 0.8; sideCol = bc * 0.6;
      glow = bc * (0.1 + 0.15 * warn);
    } else {
      // off: a thin light frame on top and the growing inset only (no sides, so it reads as "not there")
      if (side > 0.5 || (v_edge < 0.86 && ins < 0.5)) discard;
      vec3 ghost = mix(bc, vec3(1.0), 0.45);
      topCol = ghost; rimCol = ghost; sideCol = ghost;
    }
  } else if (type == 11) {                           // track: two rails across the lane
    float rail = max(rstep(0.06, 0.03, abs(uv.y - 0.22)), rstep(0.06, 0.03, abs(uv.y - 0.78)));
    if (rail < 0.5) discard;
    topCol = C_RAIL; rimCol = C_RAIL; sideCol = C_RAIL * 0.7;
    sheen = 0.6;
  } else if (type == 12) {                           // moving tile (drawn from the dynamic buffer)
    float arrow = chevrons(abs(cuv.x) * 3.0 - 0.15, cuv.y, 0.9) * step(0.12, abs(cuv.x)) * step(abs(cuv.x), 0.4);
    topCol = mix(cream, C_DRUM, arrow * 0.8);
    rimCol = mix(C_DRUM, vec3(1.0), 0.35); sideCol = C_DRUM * 0.8;
  }
  if (drum > 0.5 && type != 11) {
    // gear-tooth rims mark the turning section
    float teeth = step(0.5, fract(uv.y * 3.0 + uv.x * 3.0));
    rimCol = mix(rimCol, mix(C_DRUM, vec3(0.95, 0.9, 1.0), 0.35 + teeth * 0.2), 0.6);
    sideCol = mix(sideCol, mix(C_DRUM * 0.75, C_DRUM * 0.95, teeth), 0.85);
  }

  if (type == 1) {
    // each world's plain tiles get a surface of their own (owner, Dec 21: better tile texturing)
    vec2 q = vec2(across, along);
    int wi = int(u_worldIx + 0.5);
    if (wi == 1) {                       // Sunset Candy: a scatter of sugar sprinkles
      vec2 cq = q * 3.0, cell = floor(cq), f = fract(cq) - 0.5;
      float h = hash12(cell + 0.37);
      if (h > 0.6) {
        float an = hash12(cell + 9.1) * 6.2832;
        vec2 d = vec2(cos(an), sin(an)), o = (vec2(hash12(cell + 2.2), hash12(cell + 5.3)) - 0.5) * 0.45, pp = f - o;
        float sd = length(vec2(max(abs(dot(pp, d)) - 0.1, 0.0), dot(pp, vec2(-d.y, d.x)))) - 0.04;
        vec3 sc = h > 0.9 ? vec3(1.0, 0.42, 0.62) : h > 0.8 ? vec3(0.5, 0.82, 1.0) : h > 0.7 ? vec3(1.0, 0.88, 0.4) : vec3(0.62, 0.92, 0.55);
        topCol = mix(topCol, sc, rstep(0.012, -0.012, sd) * 0.9 * top);
      }
    } else if (wi == 2) {                // Lagoon Dusk: light from the water dancing over the tiles
      vec2 pp = q * 1.2;
      vec2 wv = vec2(fbm(pp + t * 0.15), fbm(pp.yx - t * 0.12)) * 2.0;
      float c = pow(1.0 - abs(sin((pp.x + wv.x) * 3.0 + t * 0.8) * sin((pp.y + wv.y) * 3.0 - t * 0.6)), 7.0);
      topCol += vec3(0.8, 1.0, 1.0) * c * 0.2 * top;
    } else if (wi == 3) {                // Aurora Night: frost veins and the odd glint
      float vein = rstep(0.05, 0.0, cellEdge(q * 3.0, 5.0));
      topCol = mix(topCol, vec3(0.95, 0.98, 1.0), vein * 0.4 * top);
      // clear ice: cold blue depths under the surface, lit cyan where the cloudy patches thin out
      // (Dec 22: the tiles read as grey slate)
      float deep = fbm(q * 1.3 + 7.0);
      topCol = mix(topCol, topCol * vec3(0.78, 0.9, 1.08), smoothstep(0.35, 0.7, deep) * top);
      glow += vec3(0.35, 0.75, 1.0) * smoothstep(0.55, 0.8, deep) * 0.1 * top;
      vec2 gc = floor(q * 6.0);
      float gl = pow(max(0.0, sin(t * 1.7 + hash12(gc) * 40.0)), 60.0) * step(0.82, hash12(gc + 3.0));
      glow += vec3(0.85, 0.95, 1.0) * gl * 0.7 * top * rstep(0.2, 0.0, length(fract(q * 6.0) - 0.5));
    } else if (wi == 4) {                // Citrus Noon: peel pores and a pale segment fan
      vec2 cq = q * 7.0, cell = floor(cq), f = fract(cq) - 0.5;
      float pore = rstep(0.13, 0.05, length(f - (vec2(hash12(cell), hash12(cell + 4.0)) - 0.5) * 0.5));
      topCol *= 1.0 - pore * 0.08 * top;
      float ang = atan(cuv.y, cuv.x);
      float seg = rstep(0.035, 0.0, abs(fract(ang * 6.0 / 6.2832) - 0.5) - 0.465) * rstep(0.42, 0.28, length(cuv)) * step(0.08, length(cuv));
      topCol = mix(topCol, vec3(1.0, 0.98, 0.88), seg * 0.4 * top);
    } else if (wi == 5) {                // Neon Storm: circuit traces with light running along them
      vec2 cq = q * 2.0, g = fract(cq), cell = floor(cq);
      float h = hash12(cell);
      float tr = h > 0.5 ? rstep(0.035, 0.0, abs(g.x - 0.5)) : rstep(0.035, 0.0, abs(g.y - 0.5));
      float node = rstep(0.1, 0.07, length(g - 0.5)) * step(0.3, h);
      float pulse = pow(fract((h > 0.5 ? g.y : g.x) - t * 0.7 + h * 3.0), 10.0);
      topCol = mix(topCol, u_tileAccent * 0.5, (tr * 0.5 + node) * top);
      glow += u_tileAccent * (tr * pulse * 0.9 + node * 0.25) * top;
    }
  }
  vec3 base = mix(topCol, rimCol, rimBand);
  base = mix(base, sideCol, side);
  vec3 col = gummyLight(base, n, vv, wrap, sheen, rimL) + glow;
  // soft cartoon edge: a darker seam at the very bottom of the rim
  col *= 1.0 - 0.28 * rstep(-0.1, -0.26, v_w);
  if (u_tileStyle.x > 0.0) {
    // glassy tiles: the sky reflected in them, more at grazing angles
    float fr = pow(1.0 - max(dot(n, vv), 0.0), 2.0);
    vec3 env = skyGradient(reflect(-vv, n));
    col = mix(col, col * 0.55 + env * 0.6, u_tileStyle.x * (0.3 + 0.7 * fr));
  }
  if (u_tileStyle.y > 0.0) {
    // glowing edges round each tile's top (plain tiles fully, piece tiles a little)
    float edgeGlow = rimBand * 0.8 + smoothstep(0.9, 1.0, v_edge) * top * 0.7;
    col += u_tileSeam * u_tileStyle.y * edgeGlow * (type == 1 ? 1.0 : 0.35);
  }
  // falling crumble pieces fade into the fog
  if (type == 8 && v_state > 1.0) col = mix(col, fogColor(normalize(v_pos - u_eye)), clamp(v_state - 1.0, 0.0, 1.0));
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
uniform vec4 u_anim;                  // x: flap angle, y: puff (0..1), z: time, w: arm curl
uniform vec4 u_anim2;                 // x: eye centre height (blinks close towards it), y: body centre height, zw: body half-width, half-height
uniform vec4 u_joints;                // hip x, hip y, shoulder x, shoulder y
uniform vec4 u_limbs;                 // fore/aft swing (rad, + forward): left leg, right leg, left arm, right arm
uniform vec4 u_limbs2;                // x: arms raised outward (rad), y: legs spread outward (rad)
out vec3 v_pos;
out vec3 v_nrm;
flat out float v_part;
out vec3 v_local;

// Swing a limb about its joint: fore/aft (around x), then out to the side (around z).
vec3 limb(vec3 p, vec3 pivot, float fore, float side) {
  vec3 q = p - pivot;
  float c = cos(-fore), s = sin(-fore);
  q.yz = vec2(q.y * c - q.z * s, q.y * s + q.z * c);
  c = cos(side); s = sin(side);
  q.xy = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  return pivot + q;
}

// Character parts that move on their own: legs and arms swing, wings flap, spikes pop out, arms wiggle.
vec3 partMove(vec3 p, float part) {
  float cy = u_anim2.y; // body centre
  if (part >= 10.0) {
    float sx = sign(p.x);
    bool left = sx < 0.0;
    if (part == 10.0 || part == 12.0) return limb(p, vec3(sx * u_joints.x, u_joints.y, 0.0), left ? u_limbs.x : u_limbs.y, sx * u_limbs2.y);
    return limb(p, vec3(sx * u_joints.z, u_joints.w, 0.0), left ? u_limbs.z : u_limbs.w, sx * u_limbs2.x);
  }
  if (part == 6.0) {
    // rotate about a hinge at the body's side, around the forward axis
    float sx = sign(p.x);
    vec2 hinge = vec2(sx * 0.7 * u_anim2.z, cy + 0.1 * u_anim2.w);
    float a = sx * u_anim.x;
    vec2 q = p.xy - hinge;
    p.xy = hinge + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  } else if (part == 7.0) {
    vec3 c3 = vec3(0.0, cy, 0.0);
    float L = length(p - c3);
    float R0 = u_anim2.z * 0.92; // body radius the spikes grow from
    p = c3 + (p - c3) / L * (R0 + (L - R0) * (0.35 + 0.9 * u_anim.y));
  } else if (part == 8.0) {
    float a = atan(p.z, p.x);
    float k = clamp(-(p.y - cy) / u_anim2.w - 0.55, 0.0, 1.0);
    p.xz += vec2(cos(a), sin(a)) * k * (0.12 * sin(u_anim.z * 7.0 + a * 3.0) + 0.25 * u_anim.w);
    p.y += k * 0.2 * u_anim.w;
  }
  // puffed up: the body swells about its centre (legs and arms stay put)
  vec3 c3 = vec3(0.0, cy, 0.0);
  return c3 + (p - c3) * (1.0 + 0.22 * u_anim.y);
}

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
  float bottom = rstep(-0.2, -1.0, p.y / sy);
  p.xz *= 1.0 + bottom * splat * 0.35;
  return p;
}

void main() {
  vec3 p = partMove(a_pos, a_part);
  if (a_part == 2.0) p.xy += u_look * 0.06;
  if (a_part == 1.0 || a_part == 2.0) {
    // blink: squash eyes vertically around their own centre height
    p.y = mix(p.y, u_anim2.x, u_wobble.w * 0.85);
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
  // the belly and shell patterns are laid out on the unscaled round body
  v_local = (a_pos - vec3(0.0, u_anim2.y, 0.0)) / u_anim2.zwz;
  gl_Position = u_viewProj * vec4(bendWorld(wp), 1.0);
}
`;

const BLOB_FS = GLSL_COMMON + GLSL_SKY + `
in vec3 v_pos;
in vec3 v_nrm;
flat in float v_part;
in vec3 v_local;
out vec4 o_col;
uniform vec3 u_body, u_belly, u_featA, u_featB, u_glow;
void main() {
  vec3 n = normalize(v_nrm);
  vec3 v = normalize(u_eye - v_pos);
  vec3 l = u_sunDir;
  float ndv = max(dot(n, v), 0.0);
  float fres = pow(1.0 - ndv, 2.2);
  vec3 col;
  if (v_part == 1.0 || v_part == 2.0) {
    // eyes: glossy, slightly bluish whites, dark pupils
    vec3 base = v_part == 1.0 ? vec3(1.0, 0.99, 0.98) : vec3(0.07, 0.05, 0.12);
    float dif = clamp((dot(n, l) + 0.9) / 1.9, 0.0, 1.0);
    col = base * (0.78 + 0.3 * dif) + mix(u_upper, u_below, 0.5) * 0.05;
    col += vec3(1.0) * pow(max(dot(n, normalize(l + v)), 0.0), 60.0) * 0.9;
    col += vec3(1.0) * pow(max(dot(n, normalize(v + vec3(-0.3, 0.7, 0.2))), 0.0), 50.0) * 0.6;
  } else {
    vec3 base = u_body;
    if (v_part == 10.0 || v_part == 11.0) base = u_body;
    else if (v_part == 12.0 || v_part == 13.0) base = mix(u_body, u_belly, 0.4);
    else if (v_part == 3.0 || v_part == 6.0 || v_part == 7.0 || v_part == 8.0) base = u_featA;
    else if (v_part == 4.0) base = u_featB;
    else if (v_part == 5.0) base = vec3(0.13, 0.07, 0.12);
    else if (v_part == 9.0) {
      // shell: a spiral stripe winding into the centre of its side
      vec2 q = vec2(v_local.z + 0.5, v_local.y - 0.38);
      float r = length(q), a = atan(q.y, q.x) / 6.2832;
      float sp = fract(a + r * 2.6);
      base = mix(u_featA, u_featB, smoothstep(0.42, 0.5, sp) * (1.0 - smoothstep(0.92, 1.0, sp)));
    }
    else base = mix(u_body, u_belly, smoothstep(0.2, 0.95, v_local.z * 0.6 - v_local.y * 0.55));
    // Candy-jelly material (Dec 21, after the owner's gel-blob style guide): wrapped light with
    // blue-violet shadows, light glowing through thin goo, a sharp wet highlight and a second glint,
    // the sky reflected at grazing angles, a milky see-through pass and a bright candy rim.
    // Hands and feet fade into an accent: the body's colour turned round the wheel and deepened.
    const vec3 kk = vec3(0.57735);
    float ca = cos(0.9), sa = sin(0.9);
    vec3 accent = (u_body * ca + cross(kk, u_body) * sa + kk * dot(kk, u_body) * (1.0 - ca)) * 0.78;
    float thin = 0.0;
    if (v_part == 12.0 || v_part == 13.0) { base = mix(base, accent, 0.85); thin = 0.85; }
    else if (v_part == 10.0 || v_part == 11.0) { base = mix(base, accent, 0.18); thin = 0.7; }
    else thin = pow(1.0 - ndv, 1.6) * 0.75;
    // living goo: faint cloudy swirls drifting slowly inside
    float tt = u_skyParams.x;
    float sw = vnoise(v_local.xz * 2.4 + vec2(v_local.y * 1.2, tt * 0.12)) + vnoise(v_local.xy * 3.1 - vec2(tt * 0.1, 0.0));
    base *= 0.93 + 0.12 * (sw - 1.0) * 1.4;
    base = max(base, 0.0);
    float ndl = dot(n, l);
    float wrap = clamp((ndl + 0.32) / 1.32, 0.0, 1.0);
    wrap = wrap * wrap * (3.0 - 2.0 * wrap);
    vec3 hemi = mix(mix(u_below, u_cloudCol, 0.5), mix(u_upper, vec3(1.0), 0.4), n.y * 0.5 + 0.5);
    vec3 shadowTint = mix(vec3(0.42, 0.5, 0.95), vec3(1.0), wrap);
    col = base * (hemi * 0.5 + u_sunCol * wrap * 0.92) * shadowTint;
    col += base * vec3(0.55, 0.95, 1.0) * thin * 0.34;
    col += base * u_sunCol * pow(clamp(dot(v, -l), 0.0, 1.0), 3.0) * thin * 0.3;
    vec3 h = normalize(l + v);
    float nh = max(dot(n, h), 0.0);
    float spec = pow(nh, 130.0) * 1.5 + pow(nh, 16.0) * 0.12;
    float spec2 = pow(max(dot(n, normalize(normalize(vec3(-0.5, 0.75, -0.3)) + v)), 0.0), 80.0) * 0.5;
    col += u_sunCol * spec + vec3(1.0) * spec2;
    float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
    col += skyGradient(reflect(-v, n)) * F * 0.45;
    float lum = dot(base, vec3(0.3, 0.55, 0.15));
    col = mix(col, base * 0.85 + col * 0.35, 0.3);                                  // milky, see-through
    col += mix(base, vec3(1.0), 0.5) * pow(1.0 - ndv, 2.4) * (0.42 + 0.3 * (1.0 - lum));  // candy rim
    col += base * thin * 0.15 + u_glow * (0.18 * ndv + 0.05);
  }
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
flat out float v_kind;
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
  gl_Position = u_viewProj * vec4(bendWorld(wp), 1.0);
}
`;

const FX_FS = GLSL_COMMON + GLSL_SKY + `
in vec2 v_uv;
in vec4 v_col;
flat in float v_kind;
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
    a *= rstep(1.0, 0.85, r2);
  } else if (v_kind < 1.5) {
    a *= (1.0 - r2) * (1.0 - r2);
  } else if (v_kind > 2.5) {
    a *= (1.0 - r2);             // wind streak: soft line (stretched along its velocity in the vertex shader)
  } else {
    float s = max(1.0 - abs(v_uv.x) * 6.0, 0.0) * (1.0 - abs(v_uv.y)) + max(1.0 - abs(v_uv.y) * 6.0, 0.0) * (1.0 - abs(v_uv.x));
    a *= clamp(s + (1.0 - r2) * 0.4 * (1.0 - r2), 0.0, 1.0);
  }
  vec3 fc = applyFog(col, v_pos);
  o_col = vec4(fc, a);
}
`;

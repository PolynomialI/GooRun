'use strict';
// Post effects (Dec 22): the scene is drawn into an antialiased offscreen buffer, then a soft bloom
// (bright parts blurred at half and quarter size and added back), a gentle colour lift and a light
// vignette go on top. Off on the "low" quality setting, where the scene draws straight to the canvas.

const POST_VS = `#version 300 es
layout(location=0) in vec2 a_pos;
out vec2 v_uv;
void main() { v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

// bright pass: keeps what is brighter than the knee, softly, and lets saturated light through more
// (neon edges, sparkles, the sun) than plain white tiles
const POST_BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_texel;
uniform float u_knee;
out vec4 o_col;
void main() {
  vec3 c = vec3(0.0);
  // 4 taps: a small box filter while halving the size
  c += texture(u_tex, v_uv + u_texel * vec2(-0.5, -0.5)).rgb;
  c += texture(u_tex, v_uv + u_texel * vec2(0.5, -0.5)).rgb;
  c += texture(u_tex, v_uv + u_texel * vec2(-0.5, 0.5)).rgb;
  c += texture(u_tex, v_uv + u_texel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
  float k = u_knee - sat * 0.18;
  float w = smoothstep(k, k + 0.22, mx);
  o_col = vec4(c * w, 1.0);
}
`;

const POST_BLUR_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_dir;
out vec4 o_col;
void main() {
  // 9-tap gaussian using linear filtering (5 fetches)
  vec3 c = texture(u_tex, v_uv).rgb * 0.2270270;
  c += texture(u_tex, v_uv + u_dir * 1.3846154).rgb * 0.3162162;
  c += texture(u_tex, v_uv - u_dir * 1.3846154).rgb * 0.3162162;
  c += texture(u_tex, v_uv + u_dir * 3.2307692).rgb * 0.0702703;
  c += texture(u_tex, v_uv - u_dir * 3.2307692).rgb * 0.0702703;
  o_col = vec4(c, 1.0);
}
`;

// light shafts: the glow texture smeared toward the sun's place on screen (32 steps)
const POST_RAYS_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_sun;      // the sun's place on screen, 0..1
uniform float u_len;
out vec4 o_col;
void main() {
  vec2 step = (u_sun - v_uv) * u_len / 32.0;
  vec2 p = v_uv;
  vec3 c = vec3(0.0);
  float w = 1.0;
  for (int i = 0; i < 32; i++) { c += texture(u_tex, p).rgb * w; w *= 0.955; p += step; }
  o_col = vec4(c / 14.0, 1.0);
}
`;

const POST_COMPOSE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_scene, u_b1, u_b2, u_rays;
uniform float u_rayAmt, u_speed;
uniform vec3 u_amt; // x: bloom near, y: bloom wide, z: vignette
uniform float u_aspect;
out vec4 o_col;
void main() {
  vec3 c = texture(u_scene, v_uv).rgb;
  // speed blur: at a boost the edges of the screen smear towards the middle (radial, 8 taps)
  if (u_speed > 0.01) {
    vec2 dv = v_uv - 0.5;
    float edge = smoothstep(0.12, 0.6, length(dv * vec2(u_aspect, 1.0)));
    vec3 acc = c;
    for (int i = 1; i < 8; i++) acc += texture(u_scene, v_uv - dv * float(i) * 0.012 * u_speed).rgb;
    c = mix(c, acc / 8.0, edge * min(1.0, u_speed * 1.5));
  }
  vec3 b = texture(u_b1, v_uv).rgb * u_amt.x + texture(u_b2, v_uv).rgb * u_amt.y + texture(u_rays, v_uv).rgb * u_rayAmt;
  // screen-blend the glow so whites don't clip into flat patches
  c = 1.0 - (1.0 - c) * (1.0 - b);
  // a touch more colour in the mid-tones
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.06);
  // soft vignette
  vec2 q = (v_uv - 0.5) * vec2(u_aspect, 1.0);
  c *= 1.0 - u_amt.z * smoothstep(0.35, 1.0, length(q));
  o_col = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;

function makePost(R) {
  const gl = R.gl;
  const P = {
    on: true, w: 0, h: 0, ok: false,
    bright: glProgram(gl, POST_VS, POST_BRIGHT_FS, 'postBright'),
    blur: glProgram(gl, POST_VS, POST_BLUR_FS, 'postBlur'),
    compose: glProgram(gl, POST_VS, POST_COMPOSE_FS, 'postCompose'),
    rays: glProgram(gl, POST_VS, POST_RAYS_FS, 'postRays'),
    vao: gl.createVertexArray(), vbo: gl.createBuffer(),
    msFbo: gl.createFramebuffer(), msColor: gl.createRenderbuffer(), msDepth: gl.createRenderbuffer(),
    scene: null, t: [],
  };
  gl.bindVertexArray(P.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, P.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return P;
}

function postTarget(gl, w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fbo, w, h };
}

function postResize(P, gl, w, h) {
  if (w === P.w && h === P.h) return;
  P.w = w; P.h = h;
  const free = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } };
  free(P.scene); P.t.forEach(free);
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
  gl.bindRenderbuffer(gl.RENDERBUFFER, P.msColor);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
  gl.bindRenderbuffer(gl.RENDERBUFFER, P.msDepth);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, P.msFbo);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, P.msColor);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, P.msDepth);
  P.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  P.scene = postTarget(gl, w, h);
  const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1), w4 = Math.max(1, w >> 2), h4 = Math.max(1, h >> 2);
  P.t = [postTarget(gl, w2, h2), postTarget(gl, w2, h2), postTarget(gl, w4, h4), postTarget(gl, w4, h4), postTarget(gl, w2, h2)];
  P.ok = P.ok && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// Before the scene: draw into the offscreen buffer (returns false to draw straight to the canvas).
function postBegin(R) {
  const P = R.post, gl = R.gl;
  if (!P || !P.on) return false;
  postResize(P, gl, R.canvas.width, R.canvas.height);
  if (!P.ok) return false;
  gl.bindFramebuffer(gl.FRAMEBUFFER, P.msFbo);
  return true;
}

function postPass(R, prog, target, tex, setup) {
  const gl = R.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
  gl.viewport(0, 0, target ? target.w : R.canvas.width, target ? target.h : R.canvas.height);
  gl.useProgram(prog.prog);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  if (prog.u.u_tex) gl.uniform1i(prog.u.u_tex, 0);
  setup(prog.u);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  R.stats.drawCalls++;
}

// After the scene: resolve, bloom, compose onto the canvas.
function postEnd(R) {
  const P = R.post, gl = R.gl, w = P.w, h = P.h;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.msFbo);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.scene.fbo);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
  gl.bindVertexArray(P.vao);
  const [a, b, c, d] = P.t, knee = R.world.bloomKnee || 0.74;
  postPass(R, P.bright, a, P.scene.tex, (u) => { gl.uniform2f(u.u_texel, 1 / w, 1 / h); gl.uniform1f(u.u_knee, knee); });
  postPass(R, P.blur, b, a.tex, (u) => gl.uniform2f(u.u_dir, 1 / a.w, 0));
  postPass(R, P.blur, a, b.tex, (u) => gl.uniform2f(u.u_dir, 0, 1 / a.h));
  postPass(R, P.blur, c, a.tex, (u) => gl.uniform2f(u.u_dir, 1.5 / c.w, 0));   // downsample while blurring
  postPass(R, P.blur, d, c.tex, (u) => gl.uniform2f(u.u_dir, 0, 1.5 / c.h));
  postPass(R, P.blur, c, d.tex, (u) => gl.uniform2f(u.u_dir, 2.5 / c.w, 0));
  postPass(R, P.blur, d, c.tex, (u) => gl.uniform2f(u.u_dir, 0, 2.5 / c.h));
  // light shafts from the sun when it is in front of the camera; the bright pass (in b, unblurred
  // copy) is what gets smeared, so only bright sky and lit edges throw shafts
  const sp = postSunScreen(R), rayAmt = sp ? (R.world.rays || 0) * sp[2] : 0;
  if (rayAmt > 0.001) {
    postPass(R, P.bright, b, P.scene.tex, (u) => { gl.uniform2f(u.u_texel, 1 / w, 1 / h); gl.uniform1f(u.u_knee, knee + 0.04); });
    postPass(R, P.rays, P.t[4], b.tex, (u) => { gl.uniform2f(u.u_sun, sp[0], sp[1]); gl.uniform1f(u.u_len, 0.85); });
  }
  const amt = R.world.bloom || [0.5, 0.55];
  postPass(R, P.compose, null, P.scene.tex, (u) => {
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, a.tex); gl.uniform1i(u.u_b1, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, d.tex); gl.uniform1i(u.u_b2, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, P.t[4].tex); gl.uniform1i(u.u_rays, 3);
    gl.uniform1f(u.u_rayAmt, rayAmt);
    gl.uniform1i(u.u_scene, 0);
    gl.uniform3f(u.u_amt, amt[0], amt[1], 0.22);
    gl.uniform1f(u.u_aspect, w / h);
    gl.uniform1f(u.u_speed, R.speedFx || 0);
  });
  gl.activeTexture(gl.TEXTURE0);
  gl.bindVertexArray(null);
  gl.depthMask(true);
}

// The sun's place on screen [x, y, strength] (strength fades as it nears or leaves the edges), or null.
const _sv = new Float32Array(4);
function postSunScreen(R) {
  const e = R.eye, d = R.sunDir, m = R.viewProj;
  const x = e[0] + d[0] * 400, y = e[1] + d[1] * 400, z = e[2] + d[2] * 400;
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (cw <= 0) return null;
  const sx = cx / cw * 0.5 + 0.5, sy = cy / cw * 0.5 + 0.5;
  const edge = Math.min(sx + 0.3, 1.3 - sx, sy + 0.3, 1.3 - sy);
  if (edge <= 0) return null;
  _sv[0] = sx; _sv[1] = sy; _sv[2] = Math.min(1, edge / 0.35);
  return _sv;
}

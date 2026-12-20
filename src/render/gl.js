'use strict';
// Thin WebGL2 helpers.

function glCreate(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: true, alpha: false, depth: true, stencil: false, premultipliedAlpha: false,
    preserveDrawingBuffer: false, powerPreference: 'high-performance',
  });
  return gl;
}

function glShader(gl, type, src, name) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    const lines = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
    throw new Error(`shader ${name} failed:\n${log}\n${lines}`);
  }
  return s;
}

// Compile a program; returns {prog, u: {uniformName: location}, a: {attribName: location}}.
function glProgram(gl, vsSrc, fsSrc, name) {
  const p = gl.createProgram();
  gl.attachShader(p, glShader(gl, gl.VERTEX_SHADER, vsSrc, name + '.vs'));
  gl.attachShader(p, glShader(gl, gl.FRAGMENT_SHADER, fsSrc, name + '.fs'));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program ${name}: ${gl.getProgramInfoLog(p)}`);
  const u = {}, a = {};
  const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < nu; i++) {
    const info = gl.getActiveUniform(p, i);
    const nm = info.name.replace(/\[0\]$/, '');
    u[nm] = gl.getUniformLocation(p, info.name);
  }
  const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < na; i++) { const info = gl.getActiveAttrib(p, i); a[info.name] = gl.getAttribLocation(p, info.name); }
  return { prog: p, u, a, name };
}

function glBuffer(gl, data, usage, target) {
  const b = gl.createBuffer();
  gl.bindBuffer(target || gl.ARRAY_BUFFER, b);
  gl.bufferData(target || gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
  return b;
}

// Bind interleaved float attributes. layout: [[location, size], ...] in order; divisor for instancing.
function glAttribs(gl, buf, layout, divisor) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  let stride = 0;
  for (const [, n] of layout) stride += n * 4;
  let off = 0;
  for (const [loc, n] of layout) {
    if (loc != null && loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride, off);
      gl.vertexAttribDivisor(loc, divisor || 0);
    }
    off += n * 4;
  }
  return stride;
}

'use strict';
// Renderer: sky, streamed tile chunks, the blob, particles.

const CHUNK_ROWS = 16;
const VIEW_BEHIND = 6, VIEW_AHEAD = 100;
const TILE_FLOATS = 22;
const MAX_FX = 320;
const MAX_MOVERS = 64;

function makeRenderer(canvas) {
  const gl = glCreate(canvas);
  if (!gl) return null;
  const R = {
    gl, canvas, level: null, chunks: new Map(), world: WORLDS[1],
    view: M4.create(), proj: M4.create(), viewProj: M4.create(), invViewProj: M4.create(), model: M4.create(),
    sunDir: new Float32Array(3), stats: { drawCalls: 0, instances: 0, tris: 0 }, bend: new Float32Array(4), bendAmp: 0, bendPhase: 0,
    dpr: 1, w: 0, h: 0, time: 0, blobChar: null,
    fx: { n: 0, data: new Float32Array(MAX_FX * 16), parts: [] },
  };
  // programs
  R.pSky = glProgram(gl, SKY_VS, SKY_FS, 'sky');
  R.pTile = glProgram(gl, TILE_VS, TILE_FS, 'tile');
  R.pBlob = glProgram(gl, BLOB_VS, BLOB_FS, 'blob');
  R.pFx = glProgram(gl, FX_VS, FX_FS, 'fx');

  // sky: one big triangle
  R.skyVao = gl.createVertexArray();
  gl.bindVertexArray(R.skyVao);
  glAttribs(gl, glBuffer(gl, new Float32Array([-1, -1, 3, -1, -1, 3])), [[0, 2]]);

  // tile meshes: near and far level of detail
  R.lods = [buildPillowMesh(), buildPillowMesh({ k: 1, rings: [[0.0, -0.30], [0.0, -0.08], [0.05, 0.0], [0.3, 0.04], [0.6, 0.048]] })]
    .map((m) => ({ count: m.index.length, vbo: glBuffer(gl, m.data), ibo: glBuffer(gl, m.index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER) }));

  // fx quad
  R.fxVao = gl.createVertexArray();
  gl.bindVertexArray(R.fxVao);
  glAttribs(gl, glBuffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), [[0, 2]]);
  R.fxVbo = glBuffer(gl, R.fx.data, gl.DYNAMIC_DRAW);
  glAttribs(gl, R.fxVbo, [[1, 4], [2, 4], [3, 2], [4, 3], [null, 3]], 1);
  gl.bindVertexArray(null);
  // moving tiles: a small dynamic instance buffer, refilled each frame
  R.mov = { data: new Float32Array(MAX_MOVERS * TILE_FLOATS), n: 0 };
  R.mov.vbo = glBuffer(gl, R.mov.data, gl.DYNAMIC_DRAW);
  R.mov.vao = gl.createVertexArray();
  gl.bindVertexArray(R.mov.vao);
  glAttribs(gl, R.lods[0].vbo, [[0, 3], [1, 3], [2, 1]]);
  glAttribs(gl, R.mov.vbo, [[3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [9, 4]], 1);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, R.lods[0].ibo);
  gl.bindVertexArray(null);
  R.crumbleU = new Float32Array(16 * 4);
  R.items = makeItems(R);
  R.islands = makeIslands(R);
  R.effects = makeEffects(R);
  R.post = makePost(R);
  return R;
}

function rendererSetBlob(R, charName) {
  const gl = R.gl;
  if (R.blobChar === charName) return;
  const m = buildBlobMesh(charName);
  if (R.blobVao) { gl.deleteVertexArray(R.blobVao); gl.deleteBuffer(R.blobVbo); gl.deleteBuffer(R.blobIbo); }
  R.blobVao = gl.createVertexArray();
  gl.bindVertexArray(R.blobVao);
  R.blobVbo = glBuffer(gl, m.data);
  glAttribs(gl, R.blobVbo, [[0, 3], [1, 3], [2, 1]]);
  R.blobIbo = glBuffer(gl, m.index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
  R.blobCount = m.index.length;
  R.blobIndexType = m.index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  gl.bindVertexArray(null);
  R.blobChar = charName; R.blobEyeY = m.eyeY || 0.7; R.blobTrunk = m.trunk; R.blobJoints = m.joints;
}

function rendererSetLevel(R, level) {
  for (const ch of R.chunks.values()) freeChunk(R, ch);
  R.chunks.clear();
  R.level = level;
  R.world = worldLook(worldOf(level), level.sky);
  R.clouds = level.sky && level.sky.clouds != null && isFinite(+level.sky.clouds) ? +level.sky.clouds : 0.5;
  // how strongly the tunnel ahead curves: per world, overridable per level with sky bend=
  const w = worldOf(level);
  R.bendAmp = level.sky && level.sky.bend != null && isFinite(+level.sky.bend) ? +level.sky.bend : BEND_BY_WORLD[w] != null ? BEND_BY_WORLD[w] : 0.5;
  R.bendPhase = hash01(level.rows * 13 + w) * 6.283;
  // section starts (checkpoints) for the tile hue gradient
  R.secRows = new Float32Array(8).fill(1e6);
  level.checkpoints.slice(0, 8).forEach((cp, i) => { R.secRows[i] = cp.row; });
}
const BEND_BY_WORLD = [2.5, 3, 4.5, 4, 5, 6.5]; // index 0: menus and dev levels

function freeChunk(R, ch) {
  const gl = R.gl;
  gl.deleteBuffer(ch.vbo); for (const v of ch.vaos) gl.deleteVertexArray(v);
}

// Build the static instances for rows [r0, r1). Rows of one chunk never mix drum and non-drum rows.
const _PA = makePoly(), _PB = makePoly();
function buildChunk(R, r0, r1, drum) {
  const gl = R.gl, lv = R.level;
  const list = [];
  for (let r = r0; r < r1; r++) {
    polyFromShapes(_PA, lv.rowShapeA[r], lv.rowShapeB[r], lv.rowMix0[r], 0);
    polyFromShapes(_PB, lv.rowShapeA[r], lv.rowShapeB[r], lv.rowMix1[r], 0);
    const C = _PA.C, z0 = r * ROW_LEN, z1 = (r + 1) * ROW_LEN;
    const round = SHAPE_LIST[lv.rowShapeA[r]].round && SHAPE_LIST[lv.rowShapeB[r]].round;
    const tiles = lv.rowTiles[r];
    for (let c = 0; c < C; c++) {
      const type = tiles[c];
      if (!TILE_SOLID[type] && type !== TILE.TRACK) continue;
      const c1 = (c + 1) % C;
      list.push(_PA.vx[c], _PA.vy[c], z0, _PA.vx[c1], _PA.vy[c1], z0, _PB.vx[c], _PB.vy[c], z1, _PB.vx[c1], _PB.vy[c1], z1);
      if (round) {
        // smooth normals at the shared vertices make round tubes look round
        const cp = (c + C - 1) % C, cn = (c + 2) % C;
        let ax = _PA.nx[cp] + _PA.nx[c], ay = _PA.ny[cp] + _PA.ny[c], al = Math.hypot(ax, ay);
        let bx = _PA.nx[c] + _PA.nx[c1], by = _PA.ny[c] + _PA.ny[c1], bl = Math.hypot(bx, by);
        list.push(ax / al, ay / al, 0, bx / bl, by / bl, 0);
        void cn;
      } else {
        list.push(_PA.nx[c], _PA.ny[c], 0, _PA.nx[c], _PA.ny[c], 0);
      }
      const faceOdd = Math.floor(c / SHAPE_LIST[lv.rowShapeA[r]].lanes) & 1;
      const patch = type === TILE.CRUMBLE ? lv.crumblePatch[r * 16 + c] : 0;
      list.push(type, faceOdd + (drum >= 0 ? 2 : 0) + patch * 4 + hash01(r * 131 + c * 7 + 3) * 0.999, r, c);
    }
  }
  const data = new Float32Array(list);
  const vbo = glBuffer(gl, data);
  const vaos = R.lods.map((lod) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    glAttribs(gl, lod.vbo, [[0, 3], [1, 3], [2, 1]]);
    glAttribs(gl, vbo, [[3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [9, 4]], 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lod.ibo);
    return vao;
  });
  gl.bindVertexArray(null);
  return { r0, r1, drum, vaos, vbo, count: data.length / TILE_FLOATS };
}

// Keep chunks covering the visible rows; build missing ones, free far ones.
function streamChunks(R, row) {
  const lv = R.level;
  const lo = Math.max(0, row - VIEW_BEHIND), hi = Math.min(lv.rows, row + VIEW_AHEAD);
  const want = new Set();
  // chunk boundaries: every CHUNK_ROWS, plus drum boundaries
  let r = Math.floor(lo / CHUNK_ROWS) * CHUNK_ROWS;
  // walk back to a drum start if inside one
  while (r < hi) {
    const d = lv.rowDrum[r];
    let end = Math.min(lv.rows, (Math.floor(r / CHUNK_ROWS) + 1) * CHUNK_ROWS);
    for (let k = r + 1; k < end; k++) if (lv.rowDrum[k] !== d) { end = k; break; }
    const key = r;
    want.add(key);
    if (!R.chunks.has(key)) R.chunks.set(key, buildChunk(R, r, end, d));
    r = end;
  }
  for (const [key, ch] of R.chunks) if (!want.has(key)) { freeChunk(R, ch); R.chunks.delete(key); }
}

function setSkyUniforms(R, prog) {
  const gl = R.gl, W = R.world, u = prog.u;
  gl.uniform3fv(u.u_sunDir, R.sunDir);
  gl.uniform3fv(u.u_sunCol, W.sunCol);
  gl.uniform3fv(u.u_zenith, W.zenith); gl.uniform3fv(u.u_upper, W.upper); gl.uniform3fv(u.u_horizon, W.horizon);
  gl.uniform3fv(u.u_below, W.below); gl.uniform3fv(u.u_deep, W.deep);
  if (u.u_cloudCol) { gl.uniform3fv(u.u_cloudCol, W.cloudCol); gl.uniform3fv(u.u_cloudShade, W.cloudShade); }
  gl.uniform4f(u.u_skyParams, R.time, R.clouds != null ? R.clouds : 0.5, W.sunSize, W.glow);
  if (u.u_skyParams2) gl.uniform4f(u.u_skyParams2, W.stars, W.aurora, W.specks, R.flash || 0);
  if (u.u_skyParams3) gl.uniform4f(u.u_skyParams3, W.moon, W.bands, R.flashAz || 0, W.lightning);
  gl.uniform3fv(u.u_eye, R.eye);
  gl.uniform2f(u.u_fog, W.fog[0], W.fog[1]);
  if (u.u_skyWorld) gl.uniform1f(u.u_skyWorld, W.index || 1);
}

function rendererResize(R, w, h, dpr) {
  if (w === R.w && h === R.h && dpr === R.dpr) return;
  R.w = w; R.h = h; R.dpr = dpr;
  R.canvas.width = Math.round(w * dpr); R.canvas.height = Math.round(h * dpr);
}

// view: { cam, blob: {...}, row }
function rendererDraw(R, view) {
  const gl = R.gl, cam = view.cam;
  R.stats.drawCalls = 0; R.stats.instances = 0; R.stats.tris = 0;
  R.eye = cam.eye;
  const aspect = R.canvas.width / R.canvas.height;
  M4.perspective(R.proj, cam.fov * Math.PI / 180, aspect, 0.05, 700);
  M4.lookAt(R.view, cam.eye[0], cam.eye[1], cam.eye[2], cam.target[0], cam.target[1], cam.target[2], cam.up[0], cam.up[1], cam.up[2]);
  // bent world (PLAN §7.6): the curve slowly changes direction as you travel
  const bz = cam.eye[2], ba = R.bendAmp * 1e-3;
  R.bend[0] = bz; R.bend[1] = ba * Math.sin(bz / 52 + R.bendPhase); R.bend[2] = ba * 0.55 * Math.sin(bz / 77 + R.bendPhase * 1.7 + 1.3);
  M4.mul(R.viewProj, R.proj, R.view);
  M4.invert(R.invViewProj, R.viewProj);
  sunDirection(R.world.sunEl, R.world.sunAz, R.sunDir);
  // far lightning (Neon Storm): a flash every 4-9 s, a double flicker of about 0.3 s at a random bearing
  R.flash = 0;
  if (R.world.lightning > 0) {
    const slot = Math.floor(R.time / 6.5), start = slot * 6.5 + hash01(slot * 31 + 7) * 3.5, ph = R.time - start;
    if (ph > 0 && ph < 0.32) R.flash = R.world.lightning * (ph < 0.07 ? ph / 0.07 : ph < 0.12 ? 0.35 : ph < 0.17 ? 1 : 1 - (ph - 0.17) / 0.15);
    R.flashAz = hash01(slot * 17 + 3) - 0.5;
  }

  const post = postBegin(R);
  gl.viewport(0, 0, R.canvas.width, R.canvas.height);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // tiles
  streamChunks(R, view.row);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  const pt = R.pTile;
  gl.useProgram(pt.prog);
  gl.uniformMatrix4fv(pt.u.u_viewProj, false, R.viewProj); if (pt.u.u_bend) gl.uniform4fv(pt.u.u_bend, R.bend);
  setSkyUniforms(R, pt);
  gl.uniform3fv(pt.u.u_tileBase, R.world.tileBase);
  gl.uniform3fv(pt.u.u_tileAccent, R.world.tileAccent);
  gl.uniform3fv(pt.u.u_tileSeam, R.world.tileSeam);
  gl.uniform2fv(pt.u.u_tileStyle, R.world.tileStyle);
  if (pt.u.u_secRows && R.secRows) gl.uniform4fv(pt.u.u_secRows, R.secRows);
  if (pt.u.u_worldIx) gl.uniform1f(pt.u.u_worldIx, R.world.index || 1);
  const sim = view.play ? view.play.sim : null;
  let ncr = 0;
  if (sim) {
    for (let i = sim.crumbles.length - 1; i >= 0 && ncr < 16; i--) {
      const cr = sim.crumbles[i];
      R.crumbleU[ncr * 4] = cr.patch; R.crumbleU[ncr * 4 + 1] = cr.row0; R.crumbleU[ncr * 4 + 2] = cr.t0; R.crumbleU[ncr * 4 + 3] = cr.v; ncr++;
    }
  }
  gl.uniform4f(pt.u.u_game, view.simTime || 0, TUNE.beat, TUNE.crumbleDelay, ncr);
  if (ncr) gl.uniform4fv(pt.u.u_crumble, R.crumbleU, 0, ncr * 4);
  const bo = view.play && view.play.lastBounce;
  gl.uniform3f(pt.u.u_bounce, bo ? bo.row : -99, bo ? bo.col : -99, bo ? bo.t : -99);
  for (const ch of R.chunks.values()) {
    if (!ch.count) continue;
    if (ch.drum >= 0) {
      const a = drumAngle(R.level.drums[ch.drum], view.simTime);
      M4.identity(R.model); const c = Math.cos(a), s = Math.sin(a);
      R.model[0] = c; R.model[1] = s; R.model[4] = -s; R.model[5] = c;
    } else M4.identity(R.model);
    gl.uniformMatrix4fv(pt.u.u_model, false, R.model);
    const li = ch.r0 > view.row + 28 ? 1 : 0, lod = R.lods[li];
    gl.bindVertexArray(ch.vaos[li]);
    gl.drawElementsInstanced(gl.TRIANGLES, lod.count, gl.UNSIGNED_SHORT, 0, ch.count);
    R.stats.drawCalls++; R.stats.instances += ch.count; R.stats.tris += ch.count * lod.count / 3;
  }

  // moving tiles
  if (sim) drawMovers(R, sim, view.row);

  // blob
  if (view.blob && R.blobVao) drawBlob(R, view.blob);

  // pickups, bars and gates
  if (sim) itemsDraw(R, R.items, sim, view.row, false);

  // distant islands
  islandsUpdate(R.islands, cam.eye[2], R.level ? R.level.rows : 0, R.world.islands);
  islandsDraw(R, R.islands);

  // sky last (depth 0.9999, only where nothing was drawn)
  gl.disable(gl.CULL_FACE);
  gl.depthMask(false);
  gl.useProgram(R.pSky.prog);
  gl.uniformMatrix4fv(R.pSky.u.u_invViewProj, false, R.invViewProj);
  setSkyUniforms(R, R.pSky);
  gl.bindVertexArray(R.skyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  R.stats.drawCalls++;

  // bars and gates the blob or camera has reached, see-through over the blob and sky
  if (sim) itemsDrawFaded(R, R.items, sim);

  // soft effects (shadow, trail, streak, membranes), then particles; blended, no depth write
  if (view.play) { effectsBuild(R, R.effects, view.play, cam); effectsDraw(R, R.effects); }
  drawFx(R, cam);
  gl.depthMask(true);
  gl.bindVertexArray(null);
  if (post) postEnd(R);
}

// Moving tiles: each slides along its track (one face of the tunnel, so its corners are collinear).
const _mvp = { pos: 0, vel: 0 }, _PM = makePoly(), _PM2 = makePoly();
function drawMovers(R, sim, row) {
  const lv = sim.level, M = R.mov, D = M.data;
  if (!lv.movers.length) return;
  let n = 0;
  for (let i = 0; i < lv.movers.length && n < MAX_MOVERS; i++) {
    const m = lv.movers[i];
    if (m.row < row - VIEW_BEHIND || m.row > row + VIEW_AHEAD) continue;
    moverPos(sim, m, _mvp);
    polyFromShapes(_PM, lv.rowShapeA[m.row], lv.rowShapeB[m.row], lv.rowMix0[m.row], 0);
    polyFromShapes(_PM2, lv.rowShapeA[m.row], lv.rowShapeB[m.row], lv.rowMix1[m.row], 0);
    const a = m.c0 + _mvp.pos, z0 = m.row * ROW_LEN, z1 = z0 + ROW_LEN;
    const o = n * TILE_FLOATS;
    moverCorner(_PM, a, D, o, z0); moverCorner(_PM, a + 1, D, o + 3, z0);
    moverCorner(_PM2, a, D, o + 6, z1); moverCorner(_PM2, a + 1, D, o + 9, z1);
    const c = m.c0;
    D[o + 12] = _PM.nx[c]; D[o + 13] = _PM.ny[c]; D[o + 14] = 0; D[o + 15] = _PM.nx[c]; D[o + 16] = _PM.ny[c]; D[o + 17] = 0;
    D[o + 18] = 12; D[o + 19] = 0.5; D[o + 20] = m.row; D[o + 21] = a;
    n++;
  }
  if (!n) return;
  const gl = R.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, M.vbo);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * TILE_FLOATS);
  M4.identity(R.model);
  gl.uniformMatrix4fv(R.pTile.u.u_model, false, R.model);
  gl.bindVertexArray(M.vao);
  gl.drawElementsInstanced(gl.TRIANGLES, R.lods[0].count, gl.UNSIGNED_SHORT, 0, n);
  R.stats.drawCalls++; R.stats.instances += n;
}
function moverCorner(P, a, D, o, z) {
  const i = Math.min(Math.floor(a), P.C - 1), f = a - i, j = (i + 1) % P.C;
  D[o] = P.vx[i] + (P.vx[j] - P.vx[i]) * f; D[o + 1] = P.vy[i] + (P.vy[j] - P.vy[i]) * f; D[o + 2] = z;
}

// The goo body (head on a body, legs, arms) is slimmer than the old ball, so it is drawn a little
// bigger (1.3x) to read as well as the old ball from the chase camera (visual only; physics keep TUNE.radius).
const BLOB_DRAW_SCALE = 1.3;
function drawBlob(R, b) {
  const gl = R.gl, p = R.pBlob, u = p.u;
  gl.useProgram(p.prog);
  gl.uniformMatrix4fv(u.u_viewProj, false, R.viewProj); if (u.u_bend) gl.uniform4fv(u.u_bend, R.bend);
  setSkyUniforms(R, p);
  gl.uniform3f(u.u_origin, b.ox, b.oy, b.oz);
  gl.uniform3f(u.u_right, b.rx, b.ry, b.rz);
  gl.uniform3f(u.u_up, b.ux, b.uy, b.uz);
  gl.uniform3f(u.u_fwd, b.fx, b.fy, b.fz);
  gl.uniform1f(u.u_radius, TUNE.radius * BLOB_DRAW_SCALE * (b.pop || 1));
  gl.uniform4f(u.u_squash, b.sy, b.lean, b.jigX, b.jigZ);
  gl.uniform4f(u.u_stretch, b.sdx, b.sdy, b.sdz, b.st);
  gl.uniform4f(u.u_wobble, R.time, b.wob, b.splat, b.blink);
  gl.uniform2f(u.u_look, b.lookX, b.lookY);
  gl.uniform4f(u.u_anim, b.flap || 0, b.puff || 0, R.time, b.curl || 0);
  gl.uniform4f(u.u_anim2, R.blobEyeY, R.blobTrunk[0], R.blobTrunk[1], R.blobTrunk[2]);
  gl.uniform4f(u.u_joints, R.blobJoints[0], R.blobJoints[1], R.blobJoints[2], R.blobJoints[3]);
  gl.uniform4f(u.u_limbs, b.legL || 0, b.legR || 0, b.armL || 0, b.armR || 0);
  gl.uniform4f(u.u_limbs2, b.armOut || 0, b.legOut || 0, 0, 0);
  gl.uniform3fv(u.u_body, b.body); gl.uniform3fv(u.u_belly, b.belly);
  gl.uniform3fv(u.u_featA, b.featA); gl.uniform3fv(u.u_featB, b.featB); gl.uniform3fv(u.u_glow, b.glow);
  // the blob's local frame (right, up, forward) is mirrored in world space, so skip culling
  gl.disable(gl.CULL_FACE);
  gl.bindVertexArray(R.blobVao);
  gl.drawElements(gl.TRIANGLES, R.blobCount, R.blobIndexType, 0);
  R.stats.drawCalls++; R.stats.tris += R.blobCount / 3;
}

// ---- particles ----------------------------------------------------------------------------
// Each particle: pos, vel, gravity dir, life, size, colour, kind. Updated on the CPU (no allocation).
function fxSpawn(R, kind, x, y, z, vx, vy, vz, gx, gy, gz, life, size, r, g, b, a) {
  const P = R.fx.parts;
  let p = null;
  for (let i = 0; i < P.length; i++) if (P[i].life <= 0) { p = P[i]; break; }
  if (!p) { if (P.length >= MAX_FX) return; p = {}; P.push(p); }
  p.kind = kind; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.gx = gx; p.gy = gy; p.gz = gz;
  p.life = life; p.max = life; p.size = size; p.r = r; p.g = g; p.b = b; p.a = a;
}

function fxUpdate(R, dt) {
  const P = R.fx.parts;
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    p.vx += p.gx * dt; p.vy += p.gy * dt; p.vz += p.gz * dt;
    if (p.kind === 1) { const k = Math.exp(-dt * 5); p.vx *= k; p.vy *= k; p.vz *= k; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
}

function drawFx(R, cam) {
  const gl = R.gl, P = R.fx.parts, D = R.fx.data;
  let n = 0;
  for (let i = 0; i < P.length && n < MAX_FX; i++) {
    const p = P[i];
    if (p.life <= 0) continue;
    const k = p.life / p.max;
    const o = n * 16;
    const size = p.kind === 1 ? p.size * (1.6 - 0.6 * k) : p.kind === 3 ? p.size : p.size * (0.4 + 0.6 * Math.min(1, k * 2.5));
    D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = size;
    D[o + 4] = p.r; D[o + 5] = p.g; D[o + 6] = p.b; D[o + 7] = p.a * (p.kind === 1 ? k : p.kind === 3 ? Math.sin(k * Math.PI) : Math.min(1, k * 3));
    D[o + 8] = p.kind; D[o + 9] = p.kind === 0 ? 0.9 : p.kind === 3 ? 24 : 0;
    D[o + 10] = p.vx; D[o + 11] = p.vy; D[o + 12] = p.vz;
    n++;
  }
  if (!n) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, R.fxVbo);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 16);
  gl.useProgram(R.pFx.prog);
  const u = R.pFx.u;
  gl.uniformMatrix4fv(u.u_viewProj, false, R.viewProj); if (u.u_bend) gl.uniform4fv(u.u_bend, R.bend);
  setSkyUniforms(R, R.pFx);
  // camera right/up from the view matrix rows
  gl.uniform3f(u.u_camRight, R.view[0], R.view[4], R.view[8]);
  gl.uniform3f(u.u_camUp, R.view[1], R.view[5], R.view[9]);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindVertexArray(R.fxVao);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  gl.disable(gl.BLEND);
  R.stats.drawCalls++;
}

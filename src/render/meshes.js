'use strict';
// Procedural meshes: the pillow tile, spheres, and blob bodies with their features.

const TILE_NOMINAL = 1.6;

// Pillow tile in tile space. Returns {data: Float32Array [u,v,w, nu,nv,nw, edge], index: Uint16Array}.
// Rounded-rectangle rings stepping inward and up, so the top is a soft dome and the rim rolls down.
function buildPillowMesh(opts) {
  opts = opts || {};
  const S = TILE_NOMINAL;
  const gap = opts.gap != null ? opts.gap : 0.018;
  const rc = opts.corner != null ? opts.corner : 0.2;
  const K = opts.k || 3; // segments per corner arc
  // [inset from outline, height]
  const rings = opts.rings || [
    [0.0, -0.30], [0.0, -0.08], [0.025, -0.025], [0.07, 0.008], [0.16, 0.030], [0.36, 0.044], [0.6, 0.048],
  ];
  const ringPts = 4 * (K + 1);
  const pos = [], ringIdx = [];
  const half = S / 2 - gap;
  for (let ri = 0; ri < rings.length; ri++) {
    const [o, w] = rings[ri];
    const hx = half - o, r = Math.max(rc - o, 0.03);
    const idx = [];
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; // counter-clockwise in (x, y)
    for (let ci = 0; ci < 4; ci++) {
      const [sx, sy] = corners[ci];
      const cx = sx * (hx - r), cy = sy * (hx - r);
      const a0 = ci * Math.PI / 2;
      for (let k = 0; k <= K; k++) {
        const a = a0 + (k / K) * (Math.PI / 2);
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        idx.push(pos.length / 4);
        const edge = ri <= 1 ? 1 : clamp(1 - o / 0.26, 0, 1);
        pos.push(x, y, w, edge);
      }
    }
    ringIdx.push(idx);
  }
  const centre = pos.length / 4;
  pos.push(0, 0, rings[rings.length - 1][1] + 0.004, 0);
  const tris = [];
  for (let ri = 0; ri < rings.length - 1; ri++) {
    const a = ringIdx[ri], b = ringIdx[ri + 1];
    for (let i = 0; i < ringPts; i++) {
      const i1 = (i + 1) % ringPts;
      tris.push(a[i], a[i1], b[i1], a[i], b[i1], b[i]);
    }
  }
  const last = ringIdx[rings.length - 1];
  for (let i = 0; i < ringPts; i++) tris.push(last[i], last[(i + 1) % ringPts], centre);
  // flat bottom so tiles look solid from outside the tunnel
  const bc = pos.length / 4;
  pos.push(0, 0, rings[0][1], 1);
  const first = ringIdx[0];
  for (let i = 0; i < ringPts; i++) tris.push(first[(i + 1) % ringPts], first[i], bc);
  // smooth normals
  const n = pos.length / 4, nrm = new Float64Array(n * 3);
  for (let t = 0; t < tris.length; t += 3) {
    const i0 = tris[t], i1 = tris[t + 1], i2 = tris[t + 2];
    const ax = pos[i1 * 4] - pos[i0 * 4], ay = pos[i1 * 4 + 1] - pos[i0 * 4 + 1], az = pos[i1 * 4 + 2] - pos[i0 * 4 + 2];
    const bx = pos[i2 * 4] - pos[i0 * 4], by = pos[i2 * 4 + 1] - pos[i0 * 4 + 1], bz = pos[i2 * 4 + 2] - pos[i0 * 4 + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    for (const i of [i0, i1, i2]) { nrm[i * 3] += cx; nrm[i * 3 + 1] += cy; nrm[i * 3 + 2] += cz; }
  }
  const data = new Float32Array(n * 7);
  for (let i = 0; i < n; i++) {
    let nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (nz < 0 && pos[i * 4 + 2] > -0.05) { nx = -nx; ny = -ny; nz = -nz; }
    data[i * 7] = pos[i * 4] / S + 0.5;
    data[i * 7 + 1] = pos[i * 4 + 1] / S + 0.5;
    data[i * 7 + 2] = pos[i * 4 + 2];
    data[i * 7 + 3] = nx; data[i * 7 + 4] = ny; data[i * 7 + 5] = nz;
    data[i * 7 + 6] = pos[i * 4 + 3];
  }
  return { data, index: Uint16Array.from(tris) };
}

// Icosphere with `sub` subdivisions. Returns {pos: number[], tris: number[]} on the unit sphere.
function icosphere(sub) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  v = v.map(([x, y, z]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; });
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < sub; s++) {
    const cache = new Map(), nf = [];
    const mid = (a, b) => {
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      let i = cache.get(key);
      if (i == null) {
        const [x, y, z] = [(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2];
        const l = Math.hypot(x, y, z); i = v.length; v.push([x / l, y / l, z / l]); cache.set(key, i);
      }
      return i;
    };
    for (const [a, b, c] of f) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = nf;
  }
  return { pos: v, tris: f };
}

// Mesh builder that merges parts into one interleaved buffer [x,y,z, nx,ny,nz, part].
function makeMeshBuilder() {
  const data = [], index = [];
  return {
    // sphere/ellipsoid part: centre c, radii r (vec3), optional orientation basis (3 unit vectors)
    ellipsoid(c, r, part, sub, basis) {
      const ico = icosphere(sub == null ? 2 : sub);
      const base = data.length / 7;
      const B = basis || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      for (const [x, y, z] of ico.pos) {
        const lx = x * r[0], ly = y * r[1], lz = z * r[2];
        const px = c[0] + B[0][0] * lx + B[1][0] * ly + B[2][0] * lz;
        const py = c[1] + B[0][1] * lx + B[1][1] * ly + B[2][1] * lz;
        const pz = c[2] + B[0][2] * lx + B[1][2] * ly + B[2][2] * lz;
        // ellipsoid normal
        let nx = x / r[0], ny = y / r[1], nz = z / r[2];
        const wx = B[0][0] * nx + B[1][0] * ny + B[2][0] * nz, wy = B[0][1] * nx + B[1][1] * ny + B[2][1] * nz, wz = B[0][2] * nx + B[1][2] * ny + B[2][2] * nz;
        const l = Math.hypot(wx, wy, wz) || 1;
        data.push(px, py, pz, wx / l, wy / l, wz / l, part);
      }
      for (const [a, b, cc] of ico.tris) index.push(base + a, base + b, base + cc);
      return this;
    },
    // a soft cone (ear, beak, spike) from base centre along dir
    cone(c, dir, len, rad, part, seg) {
      seg = seg || 10;
      const base = data.length / 7;
      const d = norm3(dir);
      const t1 = norm3(cross3(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross3(d, t1);
      const rings = 5;
      for (let i = 0; i <= rings; i++) {
        const k = i / rings;
        const rr = rad * Math.pow(1 - k, 0.8) * (0.85 + 0.15 * Math.sin(k * Math.PI));
        for (let s = 0; s < seg; s++) {
          const a = (s / seg) * Math.PI * 2;
          const ox = Math.cos(a), oy = Math.sin(a);
          const px = c[0] + d[0] * len * k + (t1[0] * ox + t2[0] * oy) * rr;
          const py = c[1] + d[1] * len * k + (t1[1] * ox + t2[1] * oy) * rr;
          const pz = c[2] + d[2] * len * k + (t1[2] * ox + t2[2] * oy) * rr;
          const nn = norm3([t1[0] * ox + t2[0] * oy + d[0] * 0.4, t1[1] * ox + t2[1] * oy + d[1] * 0.4, t1[2] * ox + t2[2] * oy + d[2] * 0.4]);
          data.push(px, py, pz, nn[0], nn[1], nn[2], part);
        }
      }
      for (let i = 0; i < rings; i++) for (let s = 0; s < seg; s++) {
        const a = base + i * seg + s, b = base + i * seg + (s + 1) % seg, cc = a + seg, dd = b + seg;
        index.push(a, b, dd, a, dd, cc);
      }
      return this;
    },
    // teardrop: round bottom, pinched tip pointing up (+y)
    drop(c, r, part, sub) {
      const ico = icosphere(sub == null ? 2 : sub);
      const base = data.length / 7;
      const P = ico.pos.map(([x, y, z]) => {
        const k = y > 0 ? Math.pow(1 - y, 0.85) * (1 + 0.35 * y) : 1;
        return [x * k * r, (y > 0 ? y * 1.55 : y) * r, z * k * r];
      });
      const N = P.map(() => [0, 0, 0]);
      for (const [a, b, cc] of ico.tris) {
        const n = cross3([P[b][0] - P[a][0], P[b][1] - P[a][1], P[b][2] - P[a][2]], [P[cc][0] - P[a][0], P[cc][1] - P[a][1], P[cc][2] - P[a][2]]);
        for (const i of [a, b, cc]) { N[i][0] += n[0]; N[i][1] += n[1]; N[i][2] += n[2]; }
      }
      P.forEach((q, i) => { const n = norm3(N[i]); data.push(c[0] + q[0], c[1] + q[1], c[2] + q[2], n[0], n[1], n[2], part); });
      for (const [a, b, cc] of ico.tris) index.push(base + a, base + b, base + cc);
      return this;
    },
    // torus around axis z (the hole faces forward)
    torus(c, R, r, part, seg, tube, flat) {
      seg = seg || 32; tube = tube || 10;
      const base = data.length / 7;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        for (let j = 0; j < tube; j++) {
          const b = (j / tube) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b);
          if (flat) data.push(c[0] + (R + r * cb) * ca, c[1] + r * sb, c[2] + (R + r * cb) * sa, cb * ca, sb, cb * sa, part);
          else data.push(c[0] + (R + r * cb) * ca, c[1] + (R + r * cb) * sa, c[2] + r * sb, cb * ca, cb * sa, sb, part);
        }
      }
      for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
        const a = base + i * tube + j, b = base + i * tube + (j + 1) % tube, cc = base + ((i + 1) % seg) * tube + j, dd = base + ((i + 1) % seg) * tube + (j + 1) % tube;
        index.push(a, cc, dd, a, dd, b);
      }
      return this;
    },
    // capped cylinder from a to b
    cylinder(a, b, r, part, seg) {
      seg = seg || 14;
      const d = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const t1 = norm3(cross3(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross3(d, t1);
      const base = data.length / 7;
      for (const e of [a, b]) for (let s = 0; s < seg; s++) {
        const ang = (s / seg) * Math.PI * 2, ox = Math.cos(ang), oy = Math.sin(ang);
        const n = [t1[0] * ox + t2[0] * oy, t1[1] * ox + t2[1] * oy, t1[2] * ox + t2[2] * oy];
        data.push(e[0] + n[0] * r, e[1] + n[1] * r, e[2] + n[2] * r, n[0], n[1], n[2], part);
      }
      for (let s = 0; s < seg; s++) { const i0 = base + s, i1 = base + (s + 1) % seg; index.push(i0, i1, i1 + seg, i0, i1 + seg, i0 + seg); }
      // caps: rounded look comes from small spheres at each end
      this.ellipsoid(a, [r, r, r], part, 1); this.ellipsoid(b, [r, r, r], part, 1);
      return this;
    },
    // rounded box (soft corners from normals blended towards the centre)
    box(c, h, part) {
      const base = data.length / 7;
      const faces = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
      for (const [ax, u, v, sgn] of faces) {
        const b0 = data.length / 7;
        for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const p = [0, 0, 0]; p[ax] = sgn * h[ax]; p[u] = su * h[u]; p[v] = sv * h[v] * sgn;
          const n = [0, 0, 0]; n[ax] = sgn; n[u] = su * 0.25; n[v] = sv * sgn * 0.25;
          const nn = norm3(n);
          data.push(c[0] + p[0], c[1] + p[1], c[2] + p[2], nn[0], nn[1], nn[2], part);
        }
        index.push(b0, b0 + 1, b0 + 3, b0, b0 + 3, b0 + 2);
      }
      void base;
      return this;
    },
    // a smooth pill (capsule) from a to b with end radii ra and rb: a sphere split at its equator,
    // the lower half placed at a and the upper half at b
    pill(a, b, ra, rb, part, sub) {
      const ico = icosphere(sub == null ? 2 : sub);
      const base = data.length / 7;
      const d = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const t1 = norm3(cross3(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross3(d, t1);
      for (const [x, y, z] of ico.pos) {
        const top = y > 0, c = top ? b : a, r = top ? rb : ra;
        // local sphere axes: y along the limb, x and z across it
        const nx = t1[0] * x + d[0] * y + t2[0] * z, ny = t1[1] * x + d[1] * y + t2[1] * z, nz = t1[2] * x + d[2] * y + t2[2] * z;
        data.push(c[0] + nx * r, c[1] + ny * r, c[2] + nz * r, nx, ny, nz, part);
      }
      for (const [p, q, s] of ico.tris) index.push(base + p, base + q, base + s);
      return this;
    },
    // scale (per axis) and move every vertex added since `from` (body and features before the limbs)
    reshape(from, s, off) {
      for (let i = from * 7; i < data.length; i += 7) {
        data[i] = data[i] * s[0] + off[0]; data[i + 1] = data[i + 1] * s[1] + off[1]; data[i + 2] = data[i + 2] * s[2] + off[2];
        // normals of a non-uniform scale: divide by the scale, renormalise
        const nx = data[i + 3] / s[0], ny = data[i + 4] / s[1], nz = data[i + 5] / s[2], l = Math.hypot(nx, ny, nz) || 1;
        data[i + 3] = nx / l; data[i + 4] = ny / l; data[i + 5] = nz / l;
      }
      return this;
    },
    build() { return { data: new Float32Array(data), index: data.length / 7 > 65535 ? new Uint32Array(index) : new Uint16Array(index) }; },
  };
}

function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

// Eyes sit high on the front so they peek over the top when seen from behind.
function addEyes(mb, opts) {
  opts = opts || {};
  const spread = opts.spread || 0.34, lift = opts.lift || 0.95, size = opts.size || 0.28;
  mb.eyeY = norm3([spread, lift, 0.6])[1] * 0.86;
  for (const sx of [-1, 1]) {
    const e = norm3([sx * spread, lift, 0.6]);
    const c = [e[0] * 0.86, e[1] * 0.86, e[2] * 0.86];
    mb.ellipsoid(c, [size, size * 1.08, size * 0.9], 1, 2);
    const pd = norm3([e[0] * 0.6, e[1] * 0.4, 1]);
    mb.ellipsoid([c[0] + pd[0] * size * 0.8, c[1] + pd[1] * size * 0.8, c[2] + pd[2] * size * 0.8], [size * 0.55, size * 0.62, size * 0.3], 2, 2);
  }
  return mb;
}

// Body + eyes + the character's features. Features are placed in the undeformed local space,
// so the vertex shader squashes and stretches them with the body.
// Parts: 0 body, 1 eye white, 2 pupil, 3 feature A, 4 feature B, 5 dark detail, 6 wing (flaps),
// 7 spike (pops out when puffed), 8 arm (wiggles), 9 shell (swirl pattern).
function buildBlobMesh(charName) {
  const mb = makeMeshBuilder();
  const n3 = norm3;
  switch (charName) {
    case 'frog': {
      mb.ellipsoid([0, -0.04, 0], [1.06, 0.92, 1.0], 0, 3);
      // eyes up on two bumps
      for (const sx of [-1, 1]) mb.ellipsoid([sx * 0.4, 0.72, 0.32], [0.3, 0.28, 0.28], 3, 2);
      addEyes(mb, { spread: 0.42, lift: 1.25, size: 0.24 });
      // a wide mouth line across the front
      mb.ellipsoid([0, 0.12, 0.93], [0.52, 0.035, 0.08], 5, 2);
      break;
    }
    case 'fox': {
      mb.ellipsoid([0, 0, 0], [1, 1, 1], 0, 3);
      addEyes(mb, { spread: 0.32, size: 0.25 });
      for (const sx of [-1, 1]) {
        mb.cone([sx * 0.45, 0.74, -0.02], [sx * 0.35, 1, -0.1], 0.6, 0.27, 0, 10);
        mb.cone([sx * 0.62, 1.13, -0.08], [sx * 0.35, 1, -0.1], 0.2, 0.1, 4, 8);   // dark ear tips
        mb.ellipsoid([sx * 0.55, 0.05, 0.72], [0.3, 0.22, 0.2], 3, 2);           // cream cheeks
      }
      mb.ellipsoid([0, 0.22, 0.98], [0.09, 0.07, 0.06], 4, 1);                     // nose
      mb.cone([0, -0.35, -0.85], [0, 0.35, -1], 0.55, 0.32, 0, 10);                // tail
      mb.ellipsoid([0, -0.17, -1.38], [0.2, 0.2, 0.22], 3, 2);                      // cream tail tip
      break;
    }
    case 'puffer': {
      mb.ellipsoid([0, 0, 0], [1, 1, 1], 0, 3);
      addEyes(mb, { spread: 0.36, size: 0.27 });
      // round spikes spread over the body (golden-angle spiral), skipping the face and the bottom
      for (let i = 0; i < 46; i++) {
        const y = 1 - (i + 0.5) / 46 * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
        const d = [Math.cos(a) * r, y, Math.sin(a) * r];
        if (d[1] < -0.55 || (d[2] > 0.55 && d[1] > -0.1 && d[1] < 0.75)) continue;
        mb.cone([d[0] * 0.92, d[1] * 0.92, d[2] * 0.92], d, 0.36, 0.1, 7, 6);
      }
      mb.ellipsoid([0, 0.1, 0.96], [0.14, 0.09, 0.08], 4, 1);                      // little lips
      break;
    }
    case 'octopus': {
      mb.ellipsoid([0, 0.08, -0.06], [0.98, 1.02, 1.04], 0, 3);
      addEyes(mb, { spread: 0.36, lift: 0.85, size: 0.26 });
      // eight short arms round the bottom, curling outward
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const bx = Math.cos(a), bz = Math.sin(a);
        mb.cone([bx * 0.55, -0.62, bz * 0.55], [bx * 0.9, -0.45, bz * 0.9], 0.62, 0.2, 8, 8);
        mb.ellipsoid([bx * 1.02, -0.9, bz * 1.02], [0.12, 0.1, 0.12], 8, 1);
      }
      break;
    }
    case 'penguin': {
      mb.ellipsoid([0, 0.04, 0], [0.95, 1.04, 0.96], 0, 3);
      addEyes(mb, { spread: 0.3, size: 0.24 });
      mb.cone([0, 0.34, 0.84], [0, -0.2, 1], 0.42, 0.2, 4, 12);                     // beak
      for (const sx of [-1, 1]) {
        mb.ellipsoid([sx * 0.95, -0.05, -0.05], [0.13, 0.5, 0.32], 6, 2);          // flippers
      }
      break;
    }
    case 'bat': {
      mb.ellipsoid([0, 0, 0], [1, 1, 1], 0, 3);
      addEyes(mb, { spread: 0.34, size: 0.26 });
      for (const sx of [-1, 1]) {
        mb.cone([sx * 0.4, 0.78, 0.0], [sx * 0.45, 1, 0.05], 0.55, 0.22, 0, 10);  // ears
        // wings: flat, wide, scalloped by three lobes
        mb.ellipsoid([sx * 1.25, 0.15, -0.1], [0.65, 0.42, 0.07], 6, 2);
        mb.ellipsoid([sx * 1.7, 0.1, -0.12], [0.35, 0.3, 0.06], 6, 1);
        mb.ellipsoid([sx * 0.9, -0.12, -0.1], [0.35, 0.3, 0.07], 6, 1);
        mb.cone([sx * 0.12, 0.05, 0.94], [0, -1, 0.3], 0.16, 0.05, 4, 6);          // tiny fangs
      }
      break;
    }
    case 'snail': {
      mb.ellipsoid([0, -0.18, 0.1], [0.9, 0.82, 1.12], 0, 3);
      addEyes(mb, { spread: 0.3, lift: 1.5, size: 0.2 });
      for (const sx of [-1, 1]) mb.cone([sx * 0.22, 0.5, 0.52], [sx * 0.25, 1, 0.12], 0.62, 0.09, 0, 8); // eye stalks
      mb.ellipsoid([0, 0.38, -0.5], [0.66, 0.78, 0.8], 9, 3);                       // swirled shell
      break;
    }
    default: // Goob: a little goo sprout curling back off the top, so it reads from behind too
      mb.ellipsoid([0, 0, 0], [1, 1, 1], 0, 3);
      addEyes(mb, { size: 0.31, lift: 0.85 });
      // a small smile under the eyes: beads along a curve on the body's surface
      for (let i = -9; i <= 9; i++) {
        const x = i * 0.021, d = norm3([x, 0.2 + 1.5 * x * x, 0.95]);
        mb.ellipsoid([d[0] * 0.995, d[1] * 0.995, d[2] * 0.995], [0.03, 0.026, 0.025], 5, 1);
      }
      mb.cone([0, 0.84, -0.22], [0, 0.75, -1], 0.46, 0.25, 0, 14);
  }
  void n3;
  // Chubby arms and legs (owner's request, Dec 20). The round body shrinks and sits higher so stubby
  // legs carry it, and the feet still touch the ground at y = -1 (the physics contact point).
  // Octopus walks on its own arms and the snail glides on its foot, so they keep their shapes;
  // the bat's wings and the penguin's flippers are its arms.
  const L = BLOB_LIMBS[charName] || BLOB_LIMBS.goob;
  if (L.reshape) {
    mb.reshape(0, BODY_SCALE, [0, BODY_LIFT, 0]);
    mb.eyeY = mb.eyeY * BODY_SCALE[1] + BODY_LIFT;
  }
  if (L.legs) for (const sx of [-1, 1]) {
    // thigh-to-ankle pill, fat at the hip; a round foot that pokes forward
    mb.pill([sx * 0.33, -0.78, 0.02], [sx * 0.3, -0.36, 0.0], 0.21, 0.25, 10, 2);
    mb.ellipsoid([sx * 0.35, -0.87, 0.12], [0.23, 0.14, 0.29], 12, 2);
  }
  if (L.arms) for (const sx of [-1, 1]) {
    // shoulder-to-wrist pill hanging a little out from the body; a round hand
    mb.pill([sx * 0.68, 0.1, 0.02], [sx * 0.97, -0.26, 0.08], 0.21, 0.17, 11, 2);
    mb.ellipsoid([sx * 1.02, -0.36, 0.1], [0.19, 0.18, 0.18], 13, 2);
  }
  const out = mb.build();
  out.eyeY = mb.eyeY;
  out.reshaped = !!L.reshape;
  return out;
}
// The round body is drawn this much smaller and this much higher when the blob has legs.
const BODY_SCALE = [0.86, 0.74, 0.84], BODY_LIFT = 0.24;
const BLOB_LIMBS = {
  goob: { reshape: true, legs: true, arms: true }, frog: { reshape: true, legs: true, arms: true },
  fox: { reshape: true, legs: true, arms: true }, puffer: { reshape: true, legs: true, arms: true },
  penguin: { reshape: true, legs: true, arms: false }, bat: { reshape: true, legs: true, arms: false },
  octopus: { reshape: false, legs: false, arms: false }, snail: { reshape: false, legs: false, arms: true },
};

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
    build() { return { data: new Float32Array(data), index: data.length / 7 > 65535 ? new Uint32Array(index) : new Uint16Array(index) }; },
  };
}

function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

// Eyes sit high on the front so they peek over the top when seen from behind.
function addEyes(mb, opts) {
  opts = opts || {};
  const spread = opts.spread || 0.34, lift = opts.lift || 0.95, size = opts.size || 0.28;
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
function buildBlobMesh(charName) {
  const mb = makeMeshBuilder();
  mb.ellipsoid([0, 0, 0], [1, 1, 1], 0, 3);
  addEyes(mb);
  switch (charName) {
    default: // Goob: a little goo sprout curling back off the top, so it reads from behind too
      mb.cone([0, 0.84, -0.22], [0, 0.75, -1], 0.46, 0.25, 0, 14);
  }
  return mb.build();
}

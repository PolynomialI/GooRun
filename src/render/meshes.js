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
  const K = opts.k || 5; // segments per corner arc
  // [inset from outline, height]; (Dec 22: two more rings near the top, and the inner rings turn
  // round, so the dome no longer shows an X of creases from the corners to the middle)
  const rings = opts.rings || [
    [0.0, -0.30], [0.0, -0.08], [0.025, -0.025], [0.07, 0.008], [0.16, 0.030], [0.28, 0.040], [0.42, 0.0455], [0.56, 0.0478], [0.68, 0.0488],
  ];
  const round = !opts.rings;
  const ringPts = 4 * (K + 1);
  const pos = [], ringIdx = [];
  const half = S / 2 - gap;
  for (let ri = 0; ri < rings.length; ri++) {
    const [o, w] = rings[ri];
    const hx = half - o, r = round && o > 0.2 ? Math.min(hx, rc + (o - 0.2) * 1.4) : Math.max(rc - o, 0.03);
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
  const data = [], index = [], prims = [];
  const mb = {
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
    // a box with properly rounded edges (radius r): an icosphere pushed out onto the rounded box's surface
    softBox(c, h, r, part, sub) {
      const ico = icosphere(sub == null ? 4 : sub);
      const base = data.length / 7;
      const sd = (x, y, z) => {
        const qx = Math.abs(x) - h[0] + r, qy = Math.abs(y) - h[1] + r, qz = Math.abs(z) - h[2] + r;
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
      };
      for (const [x, y, z] of ico.pos) {
        // march out from the centre to the surface along this direction
        let t0 = 0, t1 = Math.hypot(h[0], h[1], h[2]) * 1.01;
        for (let k = 0; k < 30; k++) { const tm = (t0 + t1) / 2; if (sd(x * tm, y * tm, z * tm) < 0) t0 = tm; else t1 = tm; }
        const t = (t0 + t1) / 2, px = x * t, py = y * t, pz = z * t, e = 1e-3;
        const n = norm3([sd(px + e, py, pz) - sd(px - e, py, pz), sd(px, py + e, pz) - sd(px, py - e, pz), sd(px, py, pz + e) - sd(px, py, pz - e)]);
        data.push(c[0] + px, c[1] + py, c[2] + pz, n[0], n[1], n[2], part);
      }
      for (const [a, b, cc] of ico.tris) index.push(base + a, base + b, base + cc);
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
    // push raw vertices [x,y,z, nx,ny,nz, part] and triangles (indices relative to the first new vertex)
    raw(verts, tris) {
      const base = data.length / 7;
      for (const v of verts) data.push(v[0], v[1], v[2], v[3], v[4], v[5], v[6]);
      for (const t of tris) index.push(base + t[0], base + t[1], base + t[2]);
      return this;
    },
    // the shapes added so far, one entry per call: vertex and index ranges
    prims,
    data,
    // leave a shape out of the mesh (its vertices stay, unused)
    omit(pr) { pr.dropped = true; return this; },
    // move every vertex of each shape (outermost call only) by fn(x, y, z, prim) -> {p:[x,y,z], s:[sx,sy,sz]}
    // where s is the local scale used to fix the normals
    remap(fn) {
      const done = new Uint8Array(data.length / 7);
      const list = prims.filter((q) => !q.dropped).sort((a, b) => (b.v1 - b.v0) - (a.v1 - a.v0));
      for (const pr of list) {
        let cx = 0, cy = 0, cz = 0, n = 0;
        for (let v = pr.v0; v < pr.v1; v++) { if (done[v]) continue; cx += data[v * 7]; cy += data[v * 7 + 1]; cz += data[v * 7 + 2]; n++; }
        if (!n) continue;
        const m = fn([cx / n, cy / n, cz / n], pr);
        for (let v = pr.v0; v < pr.v1; v++) {
          if (done[v]) continue; done[v] = 1;
          const i = v * 7;
          data[i] = m.o[0] + data[i] * m.s[0]; data[i + 1] = m.o[1] + data[i + 1] * m.s[1]; data[i + 2] = m.o[2] + data[i + 2] * m.s[2];
          const nx = data[i + 3] / m.s[0], ny = data[i + 4] / m.s[1], nz = data[i + 5] / m.s[2], l = Math.hypot(nx, ny, nz) || 1;
          data[i + 3] = nx / l; data[i + 4] = ny / l; data[i + 5] = nz / l;
        }
      }
      return this;
    },
    build() {
      let idx = index;
      const gone = prims.filter((q) => q.dropped);
      if (gone.length) {
        const keep = new Uint8Array(index.length).fill(1);
        for (const q of gone) for (let i = q.i0; i < q.i1; i++) keep[i] = 0;
        idx = index.filter((_, i) => keep[i]);
      }
      return { data: new Float32Array(data), index: data.length / 7 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
    },
  };
  // record each shape's ranges (a shape made of others, like a capped cylinder, records them too)
  for (const k of ['ellipsoid', 'pill', 'cone', 'drop', 'torus', 'cylinder', 'box', 'softBox', 'raw']) {
    const f = mb[k];
    mb[k] = function (...a) { const v0 = data.length / 7, i0 = index.length; f.apply(this, a); prims.push({ kind: k, v0, v1: data.length / 7, i0, i1: index.length }); return this; };
  }
  return mb;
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
      addEyes(mb, { spread: 0.34, size: 0.27, lift: 0.6 });
      for (const sx of [-1, 1]) {
        mb.cone([sx * 0.45, 0.74, -0.02], [sx * 0.35, 1, -0.1], 0.6, 0.27, 0, 10);
        mb.cone([sx * 0.62, 1.13, -0.08], [sx * 0.35, 1, -0.1], 0.2, 0.1, 4, 8);   // dark ear tips
      }
      // a pointed cream muzzle with a dark nose at its tip (was two round cheeks: they read as
      // cotton balls stuck to the head once it became a small head on a body)
      mb.ellipsoid([0, -0.28, 0.74], [0.4, 0.27, 0.46], 3, 2);
      mb.ellipsoid([0, -0.16, 1.17], [0.12, 0.09, 0.08], 5, 1);                    // nose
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
        mb.cone([d[0] * 0.88, d[1] * 0.88, d[2] * 0.88], d, 0.62, 0.13, 7, 6);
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
        // flippers: flat paddles hanging off the shoulders, tipped outward
        const a = sx * 0.35;
        mb.ellipsoid([sx * 1.02, -0.05, 0.0], [0.11, 0.55, 0.3], 6, 2, [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1]]);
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
      addEyes(mb, { spread: 0.36, lift: 1.6, size: 0.3 });
      for (const sx of [-1, 1]) mb.cone([sx * 0.25, 0.5, 0.5], [sx * 0.3, 1, 0.12], 0.85, 0.13, 0, 8); // eye stalks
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
  // Goo bodies (owner's request, Dec 21, after the gel references): a round head melted onto a
  // pear-shaped body, legs under it and arms ending in big round fists. The old round body is
  // dropped; its features move onto the new head (anything high up or on the face) or the body.
  const G = GOO_BODY[charName] || GOO_BODY.goob;
  const pr0 = mb.prims[0];          // the old round body is always the first shape
  mb.omit(pr0);
  mb.remap((c, pr) => {
    const head = G.headOf ? G.headOf(c, pr) : (c[1] > 0.45 || c[2] > 0.5);
    return head ? { o: G.H, s: [G.rh, G.rh, G.rh] } : { o: [0, G.T[1], 0], s: G.R };
  });
  mb.eyeY = G.H[1] + mb.eyeY * G.rh;
  gooTrunk(mb, G.shapes, G.centre || [0, G.T[1], 0]);
  const J = G.joints;
  if (G.legs) for (const sx of [-1, 1]) {
    // a leg from the hip, a touch wider at the top; a round foot that pokes forward
    mb.pill([sx * J[0] * 1.05, -0.86, 0.02], [sx * J[0], J[1], 0.0], 0.13, 0.16, 10, 2);
    mb.ellipsoid([sx * J[0] * 1.08, -0.9, 0.09], [0.15, 0.1, 0.21], 12, 2);
  }
  if (G.arms) for (const sx of [-1, 1]) {
    // upper arm and forearm hanging from the shoulder, thinning towards a big round fist
    const sh = [sx * J[2], J[3], 0.0], el = [sx * (J[2] + 0.1), J[3] - 0.3, 0.03], fi = [sx * (J[2] + 0.13), J[3] - 0.56, 0.1];
    mb.pill(sh, el, 0.11, 0.1, 11, 2);
    mb.pill(el, fi, 0.1, 0.09, 11, 2);
    mb.ellipsoid(fi, [0.155, 0.15, 0.155], 13, 2);
  }
  const out = mb.build();
  out.eyeY = mb.eyeY;
  out.trunk = [G.T[1], G.R[0], G.R[1]];
  out.joints = J;
  return out;
}

// Smooth union (polynomial smooth minimum): where two shapes meet they flow into each other.
function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

// One smooth goo surface from ellipsoids melted together (each shape's k is its blend with the ones
// before it). Built by casting a ray from a point inside along each direction of an icosphere and
// finding where the blended distance field crosses zero; normals come from the field's gradient.
function gooTrunk(mb, shapes, centre) {
  const sdf = (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      const qx = (x - s.c[0]) / s.r[0], qy = (y - s.c[1]) / s.r[1], qz = (z - s.c[2]) / s.r[2];
      const k0 = Math.hypot(qx, qy, qz), k1 = Math.hypot(qx / s.r[0], qy / s.r[1], qz / s.r[2]);
      const e = k1 > 1e-6 ? k0 * (k0 - 1) / k1 : -Math.min(s.r[0], s.r[1], s.r[2]);
      d = i ? smin(d, e, s.k || 0) : e;
    }
    return d;
  };
  const ico = icosphere(4), verts = [];
  for (const [dx, dy, dz] of ico.pos) {
    let t = 0, lo = 0;
    while (t < 2.5 && sdf(centre[0] + dx * t, centre[1] + dy * t, centre[2] + dz * t) < 0) { lo = t; t += 0.02; }
    let hi = t;
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (sdf(centre[0] + dx * m, centre[1] + dy * m, centre[2] + dz * m) < 0) lo = m; else hi = m; }
    const x = centre[0] + dx * lo, y = centre[1] + dy * lo, z = centre[2] + dz * lo, e = 0.002;
    const n = norm3([sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)]);
    verts.push([x, y, z, n[0], n[1], n[2], 0]);
  }
  mb.raw(verts, ico.tris);
}

// Each blob's goo body, in its local space (feet at y = -1, about 2 tall). shapes: pelvis, chest, head
// and any extra lumps, melted together with blend k. H/rh: where the old face features go (the head);
// T/R: where the body features go (a box round the body, so tails, wings and shells land on it).
// joints: hip x, hip y, shoulder x, shoulder y (the vertex shader swings legs and arms about them).
const GOO_BODY = {
  goob: {
    shapes: [{ c: [0, -0.18, 0], r: [0.4, 0.36, 0.37] }, { c: [0, 0.14, 0], r: [0.44, 0.32, 0.37], k: 0.2 }, { c: [0, 0.66, 0.04], r: [0.31, 0.3, 0.3], k: 0.1 }],
    H: [0, 0.66, 0.04], rh: 0.31, T: [0, 0.02, 0], R: [0.45, 0.45, 0.4], joints: [0.2, -0.36, 0.37, 0.33], legs: true, arms: true,
  },
  frog: { // squat and wide, the head a wide flat dome straight on the shoulders
    shapes: [{ c: [0, -0.2, 0], r: [0.48, 0.36, 0.42] }, { c: [0, 0.12, 0], r: [0.53, 0.32, 0.43], k: 0.24 }, { c: [0, 0.44, 0.05], r: [0.47, 0.3, 0.4], k: 0.22 }],
    H: [0, 0.4, 0.05], rh: 0.44, T: [0, -0.04, 0], R: [0.5, 0.42, 0.44], joints: [0.25, -0.4, 0.45, 0.2], legs: true, arms: true,
  },
  fox: {
    shapes: [{ c: [0, -0.18, 0], r: [0.37, 0.36, 0.36] }, { c: [0, 0.12, 0], r: [0.41, 0.31, 0.35], k: 0.2 }, { c: [0, 0.63, 0.05], r: [0.33, 0.31, 0.32], k: 0.1 }],
    H: [0, 0.63, 0.05], rh: 0.33, T: [0, 0.0, 0], R: [0.42, 0.42, 0.4], joints: [0.19, -0.38, 0.35, 0.3], legs: true, arms: true,
  },
  puffer: { // a round belly that puffs up, a small head melted on top
    shapes: [{ c: [0, -0.08, 0], r: [0.55, 0.52, 0.52] }, { c: [0, 0.6, 0.06], r: [0.32, 0.3, 0.31], k: 0.2 }],
    H: [0, 0.6, 0.06], rh: 0.32, T: [0, -0.08, 0], R: [0.55, 0.52, 0.52], joints: [0.22, -0.45, 0.47, 0.18], legs: true, arms: true,
    headOf: (c, pr) => pr.kind !== 'cone' && (c[1] > 0.45 || c[2] > 0.5),
  },
  penguin: { // a tall egg
    shapes: [{ c: [0, -0.14, 0], r: [0.44, 0.42, 0.4] }, { c: [0, 0.22, 0], r: [0.4, 0.38, 0.37], k: 0.24 }, { c: [0, 0.64, 0.03], r: [0.32, 0.31, 0.31], k: 0.2 }],
    H: [0, 0.64, 0.03], rh: 0.32, T: [0, 0.04, 0], R: [0.44, 0.5, 0.4], joints: [0.2, -0.4, 0.38, 0.32], legs: true, arms: false,
  },
  bat: { // a small body under a big round head
    shapes: [{ c: [0, -0.22, 0], r: [0.33, 0.32, 0.31] }, { c: [0, 0.06, 0], r: [0.36, 0.28, 0.31], k: 0.18 }, { c: [0, 0.58, 0.04], r: [0.38, 0.36, 0.36], k: 0.1 }],
    H: [0, 0.58, 0.04], rh: 0.38, T: [0, 0.05, 0], R: [0.38, 0.4, 0.34], joints: [0.17, -0.42, 0.33, 0.2], legs: true, arms: false,
  },
  octopus: { // a tall soft mantle over a rounder face; arms round the bottom
    shapes: [{ c: [0, -0.4, 0.05], r: [0.56, 0.44, 0.52] }, { c: [0, 0.22, -0.12], r: [0.5, 0.62, 0.52], k: 0.26 }],
    H: [0, -0.18, 0.12], rh: 0.56, T: [0, -0.15, 0], R: [0.58, 0.82, 0.58], joints: [0, 0, 0, 0], legs: false, arms: false,
    headOf: (c) => c[2] > 0.5 || (c[1] > 0.45 && c[2] > 0.1),
  },
  snail: { // a long low foot, a head rising at the front, the shell on its back
    shapes: [{ c: [0, -0.74, 0.05], r: [0.5, 0.26, 0.95] }, { c: [0, -0.22, 0.48], r: [0.34, 0.36, 0.32], k: 0.26 }],
    centre: [0, -0.6, 0.2],
    H: [0, -0.18, 0.48], rh: 0.36, T: [0, -0.35, 0], R: [0.75, 0.75, 0.75], joints: [0.34, -0.4, 0.34, -0.2], legs: false, arms: false,
    headOf: (c) => c[1] > 0.2 && c[2] > 0.1,
  },
};

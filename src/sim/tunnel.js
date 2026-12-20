'use strict';
// Tunnel geometry: cross-section shapes, the per-z polygon, tile types.
// World axes: the tunnel runs along +z. The cross-section is in x/y; face 0 is the floor (y < 0).
// Columns run "to the right" as seen standing on the floor looking along +z, which is -x,
// then up the right wall, across the ceiling and down the left wall.

const ROW_LEN = 1.6;            // tile length along z
const MAX_COLS = 16;

const TILE = {
  GAP: 0, PLAIN: 1, PAD: 2, SPEED: 3, SLOW: 4, ICE: 5, CONV_L: 6, CONV_R: 7,
  CRUMBLE: 8, BEAT_A: 9, BEAT_B: 10, TRACK: 11,
};
// Which tile types hold you up (TRACK is the rail a moving tile slides on; the rail itself is empty).
const TILE_SOLID = new Uint8Array([0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]);

// faces x lanes = columns. Shapes that may bend into each other share a column count and perimeter.
const SHAPES = {
  square:  { id: 0, faces: 4,  lanes: 3, tileW: 1.6 },   // 12 cols, perimeter 19.2
  hex:     { id: 1, faces: 6,  lanes: 2, tileW: 1.6 },   // 12 cols, perimeter 19.2
  round12: { id: 2, faces: 12, lanes: 1, tileW: 1.6 },   // 12 cols, perimeter 19.2
  oct:     { id: 3, faces: 8,  lanes: 2, tileW: 1.3 },   // 16 cols, perimeter 20.8
  round16: { id: 4, faces: 16, lanes: 1, tileW: 1.3 },   // 16 cols, perimeter 20.8
  pent:    { id: 5, faces: 5,  lanes: 2, tileW: 1.75 },  // 10 cols, perimeter 17.5
};
const SHAPE_LIST = [];
for (const name in SHAPES) {
  const s = SHAPES[name];
  s.name = name;
  s.cols = s.faces * s.lanes;
  s.halfFace = s.lanes * s.tileW / 2;
  s.apothem = s.halfFace / Math.tan(Math.PI / s.faces);
  s.round = s.faces >= 12;
  s.opposite = s.faces % 2 === 0; // has a face straight across (needed for the Snail's ceiling cling)
  // Column boundary vertices.
  const vx = new Float64Array(s.cols), vy = new Float64Array(s.cols);
  const R = s.apothem / Math.cos(Math.PI / s.faces);
  for (let f = 0; f < s.faces; f++) {
    // Face centre angle in a (p = screen-right, q = up) frame; floor at -90 deg; counter-clockwise.
    const th = -Math.PI / 2 + f * (2 * Math.PI / s.faces);
    const a0 = th - Math.PI / s.faces, a1 = th + Math.PI / s.faces;
    const p0 = R * Math.cos(a0), q0 = R * Math.sin(a0), p1 = R * Math.cos(a1), q1 = R * Math.sin(a1);
    for (let j = 0; j < s.lanes; j++) {
      const t = j / s.lanes, c = f * s.lanes + j;
      vx[c] = -(p0 + (p1 - p0) * t); // world x = -p
      vy[c] = q0 + (q1 - q0) * t;
    }
  }
  s.vx = vx; s.vy = vy;
  SHAPE_LIST[s.id] = s;
}

// A reusable polygon: column vertices plus per-column edge direction, inward normal, length,
// and per-vertex corner factor k = tan(turn/2), where turn is the bend between the two columns.
// A point at height h above column c stays on c while  d >= h*k[c]  and  d <= L[c] - h*k[c+1].
function makePoly() {
  return {
    C: 0, rot: 0,
    vx: new Float64Array(MAX_COLS), vy: new Float64Array(MAX_COLS),
    ex: new Float64Array(MAX_COLS), ey: new Float64Array(MAX_COLS),
    nx: new Float64Array(MAX_COLS), ny: new Float64Array(MAX_COLS),
    L: new Float64Array(MAX_COLS), k: new Float64Array(MAX_COLS),
    apothem: 0, shapeA: 0, shapeB: 0, mix: 0,
  };
}

function polyFinish(P) {
  const C = P.C;
  for (let c = 0; c < C; c++) {
    const c1 = (c + 1) % C;
    let ex = P.vx[c1] - P.vx[c], ey = P.vy[c1] - P.vy[c];
    const L = Math.hypot(ex, ey);
    ex /= L; ey /= L;
    P.ex[c] = ex; P.ey[c] = ey; P.L[c] = L;
    P.nx[c] = ey; P.ny[c] = -ex;   // inward normal
  }
  for (let c = 0; c < C; c++) {
    const cp = (c + C - 1) % C;
    // turn angle between column cp and c
    const cr = P.ex[cp] * P.ey[c] - P.ey[cp] * P.ex[c];
    const dt = P.ex[cp] * P.ex[c] + P.ey[cp] * P.ey[c];
    const turn = Math.atan2(Math.abs(cr), dt);
    P.k[c] = turn < 1e-6 ? 0 : Math.tan(turn / 2);
  }
  // apothem-ish: distance from the axis to column 0's line (used for launch caps)
  let a = Infinity;
  for (let c = 0; c < C; c++) {
    const d = -(P.vx[c] * P.nx[c] + P.vy[c] * P.ny[c]);
    if (d < a) a = d;
  }
  P.apothem = a;
  return P;
}

// Fill P with the polygon of a shape mix and rotation.
function polyFromShapes(P, A, B, mix, rot) {
  if (P.C && P.shapeA === A && P.shapeB === B && P.mix === mix && P.rot === rot) return P; // unchanged
  const sa = SHAPE_LIST[A], sb = SHAPE_LIST[B];
  const C = sa.cols;
  P.C = C; P.shapeA = A; P.shapeB = B; P.mix = mix; P.rot = rot;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  for (let c = 0; c < C; c++) {
    let x = sa.vx[c], y = sa.vy[c];
    if (mix > 0) { x += (sb.vx[c] - x) * mix; y += (sb.vy[c] - y) * mix; }
    P.vx[c] = x * cr - y * sr;
    P.vy[c] = x * sr + y * cr;
  }
  return polyFinish(P);
}

// Rotation of a drum at time t: turns `step` faces every `beat` seconds, each turn eased over `turn` s.
function drumAngle(drum, t) {
  const s = SHAPE_LIST[drum.shape];
  const faceAng = (2 * Math.PI / s.faces) * drum.step * drum.dir;
  const n = Math.floor(t / drum.beat);
  const p = (t - n * drum.beat) / drum.turn;
  return (n + easeInOut(p)) * faceAng + drum.phase;
}

// Polygon at distance z and time t for a level.
function polyAt(P, level, z, t) {
  let row = Math.floor(z / ROW_LEN);
  if (row < 0) row = 0;
  if (row >= level.rows) row = level.rows - 1;
  const f = clamp(z / ROW_LEN - row, 0, 1);
  const m0 = level.rowMix0[row], m1 = level.rowMix1[row];
  const di = level.rowDrum[row];
  const rot = di >= 0 ? drumAngle(level.drums[di], t) : 0;
  return polyFromShapes(P, level.rowShapeA[row], level.rowShapeB[row], m0 === m1 ? m0 : m0 + (m1 - m0) * f, rot);
}

// Which "frame" a row belongs to: rows in the same frame share a continuous surface,
// so player coordinates carry over without conversion. Changes at shape seams and drum ends.
function rowFrame(level, row) {
  if (row < 0) row = 0;
  if (row >= level.rows) row = level.rows - 1;
  return level.rowFrame[row];
}

// Convert a world-space cross-section point (x, y) to column coordinates on polygon P.
// Writes into out {c, d, h}. Picks the column whose bisector region contains the point;
// for points outside the polygon, picks the nearest face.
function polyLocate(P, x, y, out) {
  let best = -1, bestScore = -Infinity;
  for (let c = 0; c < P.C; c++) {
    const rx = x - P.vx[c], ry = y - P.vy[c];
    const d = rx * P.ex[c] + ry * P.ey[c];
    const h = rx * P.nx[c] + ry * P.ny[c];
    const c1 = (c + 1) % P.C;
    const hh = h > 0 ? h : 0;
    const lo = hh * P.k[c], hi = P.L[c] - hh * P.k[c1];
    // score: how far inside this column's region the point is (negative = outside)
    const score = Math.min(d - lo, hi - d, h < 0 ? h * 4 : Infinity);
    if (score > bestScore) { bestScore = score; best = c; out.c = c; out.d = d; out.h = h; }
  }
  return out;
}

// World position of column coordinates on polygon P (cross-section only).
function polyPoint(P, c, d, h, out) {
  out.x = P.vx[c] + d * P.ex[c] + h * P.nx[c];
  out.y = P.vy[c] + d * P.ey[c] + h * P.ny[c];
  return out;
}

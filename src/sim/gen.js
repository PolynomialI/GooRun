'use strict';
// Generated stretches for levels: `!gen` in a level file expands into rows here, at parse time, the
// same way in the game, the bot and the tests (a seed makes it repeatable). PLAN.md §6.1.
//
// A stretch has two layers:
//  - a route: a solid band 1–3 lanes wide that wanders round the tunnel (onto the walls and the
//    ceiling), now and then broken by a gap of 1–3 rows to jump, with drops along it;
//  - the field: everything off the route, tiled where a smooth noise pattern is high and open where
//    it is low, so the tunnel reads as worn-through lace rather than a grid. Field tiles can be a
//    special skin (ice, crumble, slow goo...).
// The route guarantees a way through within the jump reach table (PLAN §3.2); the bot still proves
// every level, and `node tools/levels.mjs` searches seeds when one does not pass.
//
// Options (all optional):
//   rows=40     length                       seed=1     any number
//   fill=0.55   share of field tiles kept    scale=3    noise blob size in rows
//   width=2     route width in lanes         wiggle=0.5 how far the route drifts (lanes per row, max 1)
//   spiral=0    steady drift (lanes per 10 rows, + right) for helix routes
//   gaps=0.5    how often the route breaks   maxgap=3   longest break (rows, 1–5; a jump clears 6)
//   shift=0     how far the route steps sideways across a break (lanes, 0–2): steer in the air
//   drops=5     a drop every N route rows (0: none)
//   from=c      route's first column (default: the level's start column)
//   to=c        route's last column (eased in over the last rows)
//   skin=#      field tile char              path=#     route tile char
//   gold=1      put a golden drop on a field tile beside the route (risk for reward)
//   edge=2      fully solid rows at each end (default 2), so any column can enter and leave
//   funnel=12   the route starts as wide as the tunnel and narrows to `width` over this many rows,
//               and widens again over the last ones, so the stretch joins whatever is around it

function genNoise2(seed, k, x, y) {
  // value noise, periodic in x with k cells (x in [0, k)), smooth in y
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const h = (a, b) => hash01((((a % k) + k) % k) * 7919 + b * 104729 + seed * 1543);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

// rows: array of strings, each one tunnel row of C chars (no face spaces)
function genStretch(shape, kv, startCol) {
  const C = shape.cols, lanes = shape.lanes;
  const n = Math.max(6, Math.min(400, kv.rows | 0 || 40));
  const seed = (kv.seed | 0) || 1;
  const fill = kv.fill != null ? +kv.fill : 0.55;
  const scale = Math.max(1, kv.scale != null ? +kv.scale : 3);
  const width = Math.max(1, Math.min(3, kv.width != null ? kv.width | 0 : 2));
  const wiggle = Math.max(0, Math.min(1, kv.wiggle != null ? +kv.wiggle : 0.5));
  const spiral = kv.spiral != null ? +kv.spiral / 10 : 0;
  const gapRate = Math.max(0, Math.min(1, kv.gaps != null ? +kv.gaps : 0.5));
  const maxGap = Math.max(1, Math.min(5, kv.maxgap != null ? kv.maxgap | 0 : 3));
  const shiftMax = Math.max(0, Math.min(2, kv.shift != null ? +kv.shift : 0));
  const dropEvery = kv.drops != null ? kv.drops | 0 : 5;
  const skin = typeof kv.skin === 'string' ? kv.skin[0] : '#';
  const pathCh = typeof kv.path === 'string' ? kv.path[0] : '#';
  const edge = kv.edge != null ? kv.edge | 0 : 2;
  const funnel = Math.max(0, kv.funnel != null ? kv.funnel | 0 : 12);
  const rng = makeRng(seed * 977 + 13);
  const wrap = (c) => ((c % C) + C) % C;

  // ---- route centre per row (float column), with breaks marked
  const from = kv.from != null ? +kv.from : (shape.lanes - 1) / 2;
  void startCol;
  const to = kv.to != null ? +kv.to : null;
  const centre = new Float64Array(n), gap = new Uint8Array(n), gapFrom = new Float64Array(n).fill(NaN);
  // breaks: solid run-ups of at least 5 rows and landings of 4; none in the first/last 6 rows
  let r = Math.max(6, edge + funnel) + Math.floor(rng() * 4);
  while (r < n - Math.max(8, edge + funnel + 3)) {
    if (rng() < 0.25 + gapRate * 0.75) {
      const len = 1 + Math.floor(rng() * maxGap);
      for (let i = 0; i < len; i++) gap[r + i] = 1;
      r += len + 5 + Math.floor(rng() * (10 - gapRate * 6));
    } else r += 4 + Math.floor(rng() * 6);
  }
  // drift: smooth 1D noise for the speed of drifting, plus the spiral; held straight around breaks
  let c = from;
  for (let i = 0; i < n; i++) {
    const nearGap = gap[i] || gap[i + 1] || gap[i + 2] || (i > 0 && gap[i - 1]);
    let v = (genNoise2(seed + 5, 64, i / (scale * 2.2), 0.5) * 2 - 1) * wiggle * 1.6 + spiral;
    v = Math.max(-0.5, Math.min(0.5, v)); // the blob steers about half a lane per row at run speed
    if (!nearGap) c += v;
    // a sideways step across a break: the landing is off to one side, so the jump needs steering
    if (shiftMax > 0 && gap[i] && (i === 0 || !gap[i - 1])) {
      const st = Math.round((0.5 + rng() * 0.5) * shiftMax) * (rng() < 0.5 ? -1 : 1);
      gapFrom[i] = c; c += st;
    }
    if (to != null && i > n - 10) c += (to - c) * 0.35;
    centre[i] = c;
  }

  // ---- field: periodic noise round the tunnel, domain-warped along it, thresholded to `fill`
  const k = Math.max(2, Math.round(C / Math.max(1, scale * 0.8)));
  const val = new Float64Array(n * C);
  for (let i = 0; i < n; i++) for (let col = 0; col < C; col++) {
    const x = col * k / C, y = i / scale;
    const warp = (genNoise2(seed + 3, k, x * 0.7, y * 0.5) - 0.5) * 2.2;
    const v = genNoise2(seed, k, x, y + warp) * 0.68 + genNoise2(seed + 9, k * 2, x * 2, (y + warp) * 2) * 0.32;
    val[i * C + col] = v;
  }
  const sorted = Array.from(val).sort((a, b) => a - b);
  const thr = sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((1 - fill) * sorted.length)))];

  // the middle row of each break carries a floating drop, to show the jump
  const gapMid = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (gap[i] && (i === 0 || !gap[i - 1])) { let L = 0; while (gap[i + L]) L++; gapMid[i + (L >> 1)] = 1; }
  // ---- assemble rows
  const out = [];
  const half = (width - 1) / 2;
  // route width per row: the funnel at both ends, `width` in between
  const wAt = (i) => {
    const k = Math.min(i - edge, n - 1 - edge - i);
    if (funnel <= 0 || k >= funnel) return width;
    return Math.max(width, Math.round(width + (C - width) * (1 - Math.max(0, k) / funnel)));
  };
  const onRoute = (i, col) => {
    // the band at this row, joined with the previous row's band so a drift never leaves a diagonal step
    for (const j of [i, i - 1]) {
      if (j < 0) continue;
      const w = wAt(j);
      if (w >= C) return true;
      const lo = Math.round(centre[j] - (w - 1) / 2), hi = lo + w - 1;
      for (let q = lo; q <= hi; q++) if (wrap(q) === col) return true;
    }
    return false;
  };
  let sinceDrop = 0;
  const goldAt = kv.gold ? Math.floor(n * (0.45 + rng() * 0.25)) : -1;
  let goldPlaced = false;
  for (let i = 0; i < n; i++) {
    const row = new Array(C);
    const nearGapRow = gap[i];
    const routeCols = [];
    for (let col = 0; col < C; col++) {
      const route = onRoute(i, col);
      if (route) routeCols.push(col);
      if (gap[i]) {
        // a break: nothing on or right beside the route, so the jump is the way on
        // (and nothing beside where the route was before a sideways step)
        let gi = i; while (gi > 0 && gap[gi - 1]) gi--;
        const near = (cen) => { const cc = Math.round(cen); let d = Math.abs(wrap(col - cc)); d = Math.min(d, C - d); return d <= half + 1.5; };
        row[col] = near(centre[i]) || (!isNaN(gapFrom[gi]) && near(gapFrom[gi])) ? '.' : (val[i * C + col] > thr ? skin : '.');
      } else if (route) row[col] = pathCh;
      else row[col] = val[i * C + col] > thr ? skin : '.';
    }
    if (i < edge || i >= n - edge) for (let col = 0; col < C; col++) row[col] = pathCh;
    // drops along the route centre, floating drops over the middle of each break
    if (!nearGapRow && dropEvery > 0 && ++sinceDrop >= dropEvery) {
      const cc = wrap(Math.round(centre[i]));
      if (row[cc] === pathCh && pathCh === '#') { row[cc] = 'o'; sinceDrop = 0; }
    }
    if (gapMid[i] && dropEvery > 0) row[wrap(Math.round(centre[i]))] = ':';
    // golden drop: on a field tile two lanes from the route
    if (!goldPlaced && i >= goldAt && goldAt >= 0 && !gap[i]) {
      for (const dc of [2, -2, 3, -3]) {
        const gc = wrap(Math.round(centre[i]) + dc);
        if (row[gc] === skin && skin === '#' && !onRoute(i, gc)) { row[gc] = 'g'; goldPlaced = true; break; }
      }
    }
    out.push(row.join(''));
  }
  void lanes;
  return out;
}

// Wear (PLAN §6.1): a level header line `wear fill=0.8 seed=1 scale=2 run=2` knocks a noise pattern
// of holes into the plain stretches between a level's set pieces, so the run-ups read as worn-through
// rather than as flat blocks. Only plain tiles are touched, in rows of plain tiles and holes (and
// their neighbours too), with plain ground two tiles all round them as written, away from the start,
// checkpoints, hints, the finish, bends, drums, ability spots and generated stretches. Every hole is
// a straight jump: in each column an open run is at most `run` rows (1–5), with at least 3 solid rows
// before it and 2 after.
//   rows[r]  Uint8Array tiles     keep(r) -> true when row r must not be touched
//   itemAt   Set of r*16+c tiles that carry an item (kept solid)
function wearRows(rows, keep, itemAt, kv) {
  const n = rows.length;
  const fill = Math.max(0.3, Math.min(1, kv.fill != null ? +kv.fill : 0.8));
  const seed = (kv.seed | 0) || 1;
  const scale = Math.max(1, kv.scale != null ? +kv.scale : 2);
  const maxRun = Math.max(1, Math.min(5, kv.run != null ? kv.run | 0 : 2));
  const plain = new Uint8Array(n);
  for (let r = 0; r < n; r++) {
    if (keep(r)) continue;
    const t = rows[r]; let ok = true;
    for (let c = 0; c < t.length; c++) if (t[c] !== TILE.PLAIN && t[c] !== TILE.GAP) { ok = false; break; }
    plain[r] = ok ? 1 : 0;
  }
  // a row can wear when it and the rows either side of it are plain (so no set piece is next to a hole)
  const same = (r, d) => r + d >= 0 && r + d < n && rows[r + d].length === rows[r].length;
  const quiet = new Uint8Array(n);
  for (let r = 1; r < n - 2; r++) quiet[r] = plain[r] && plain[r - 1] && plain[r + 1] && same(r, -1) && same(r, 2) ? 1 : 0;
  const val = (r, c, C) => {
    const k = Math.max(2, Math.round(C / Math.max(1, scale * 0.9)));
    const x = c * k / C, y = r / scale;
    const warp = (genNoise2(seed + 3, k, x * 0.7, y * 0.5) - 0.5) * 2.0;
    return genNoise2(seed, k, x, y + warp) * 0.7 + genNoise2(seed + 9, k * 2, x * 2, (y + warp) * 2) * 0.3;
  };
  // threshold over the quiet tiles, so about (1 - fill) of them would open before the jump rules
  const vals = [];
  for (let r = 0; r < n; r++) if (quiet[r]) for (let c = 0; c < rows[r].length; c++) vals.push(val(r, c, rows[r].length));
  if (!vals.length) return 0;
  vals.sort((a, b) => a - b);
  const thr = vals[Math.min(vals.length - 1, Math.floor(fill * vals.length))];
  const solidAt = (r, c) => r < n && TILE_SOLID[rows[r][c]] === 1;
  // rows may already have designed holes: a tile opens only with 2 tiles of solid ground, as
  // written, all round it (2 rows back and forward, 2 columns either side), so a ledge or a
  // designed gap keeps its shape
  const orig = rows.map((t) => Uint8Array.from(t));
  const clear = (r, c) => {
    const C = orig[r].length;
    for (let d = -2; d <= 2; d++) {
      const rr = r + d;
      if (rr < 0 || rr >= n || orig[rr].length !== C) return false;
      for (let e = -2; e <= 2; e++) if (orig[rr][((c + e) % C + C) % C] !== TILE.PLAIN) return false;
    }
    return true;
  };
  let opened = 0;
  const openRun = new Int16Array(16), solidRun = new Int16Array(16);
  let lastC = -1;
  for (let r = 0; r < n; r++) {
    const t = rows[r], C = t.length;
    if (C !== lastC) { openRun.fill(0); solidRun.fill(0); lastC = C; }
    for (let c = 0; c < C; c++) {
      // every hole is a straight jump: at most maxRun rows, 3+ solid rows before it in that column,
      // and the two rows after any hole row solid as written, so wherever the run stops there is ground
      const open = quiet[r] && !itemAt.has(r * 16 + c) && val(r, c, C) > thr && clear(r, c) &&
        (openRun[c] > 0 ? openRun[c] < maxRun : solidRun[c] >= 3) && solidAt(r + 1, c) && solidAt(r + 2, c);
      if (open) { t[c] = TILE.GAP; openRun[c]++; solidRun[c] = 0; opened++; }
      else { openRun[c] = 0; solidRun[c] = TILE_SOLID[t[c]] ? solidRun[c] + 1 : 0; }
    }
  }
  return opened;
}

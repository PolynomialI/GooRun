'use strict';
// Level text format -> level object. See PLAN.md section 6.

const ITEM = { DROP: 1, GOLD: 2, RING: 3, BAR: 4, GATE: 5 };
const ITEM_NAMES = ['', 'drop', 'gold', 'ring', 'bar', 'gate'];

// char -> [tile, item, itemHeight]
const CHAR_MAP = {
  '#': [TILE.PLAIN, 0, 0], '.': [TILE.GAP, 0, 0], '^': [TILE.PAD, 0, 0], '>': [TILE.SPEED, 0, 0],
  '~': [TILE.SLOW, 0, 0], '*': [TILE.ICE, 0, 0], '[': [TILE.CONV_L, 0, 0], ']': [TILE.CONV_R, 0, 0],
  '%': [TILE.CRUMBLE, 0, 0], 'A': [TILE.BEAT_A, 0, 0], 'B': [TILE.BEAT_B, 0, 0], 'm': [TILE.TRACK, 0, 0],
  'o': [TILE.PLAIN, ITEM.DROP, 0.35], ':': [TILE.GAP, ITEM.DROP, 1.0], "'": [TILE.GAP, ITEM.DROP, 1.9],
  'g': [TILE.PLAIN, ITEM.GOLD, 0.45], 'G': [TILE.GAP, ITEM.GOLD, 1.3],
  'r': [TILE.PLAIN, ITEM.RING, 1.0], 'b': [TILE.PLAIN, ITEM.BAR, 0], 'L': [TILE.PLAIN, ITEM.GATE, 0],
  'h': [TILE.PLAIN, ITEM.DROP, 2.7], 'H': [TILE.GAP, ITEM.DROP, 2.7], 'q': [TILE.CRUMBLE, ITEM.DROP, 0.35],
};

const HINTS = { left: 1, right: 2, jump: 3, wallL: 4, wallR: 5, hold: 6 };

class LevelError extends Error {
  constructor(msg, line) { super(line ? `line ${line}: ${msg}` : msg); this.line = line; }
}

function parseKV(parts, from) {
  const o = {};
  for (let i = from; i < parts.length; i++) {
    const m = /^([a-zA-Z]+)=(.+)$/.exec(parts[i]);
    if (m) o[m[1]] = isNaN(+m[2]) ? m[2] : +m[2];
  }
  return o;
}

function parseLevel(text, name) {
  const lines = text.replace(/\r/g, '').split('\n');
  const L = {
    name: name || 'level', title: '', speed: 10, sky: { time: 0.5, clouds: 0.5, world: 1 },
    startCol: 1, shape: 'square',
  };
  const patterns = Object.create(null);
  const seq = []; // sequence of {type:'row', chars, line} | {type:'dir', ...}
  let curPattern = null;

  const rowLineRe = /^[#.\^>~*\[\]%ABmo:'gGrbLhHq ]+?(?:\s+x(\d+))?$/;
  for (let i = 0; i < lines.length; i++) {
    const ln = i + 1;
    let raw = lines[i];
    const ci = raw.indexOf('//');
    if (ci >= 0) raw = raw.slice(0, ci);
    const line = raw.trim();
    if (!line) { curPattern = null; continue; }
    const parts = line.split(/\s+/);
    const key = parts[0];
    if (!curPattern || key === 'pattern' || key === 'run' || key.startsWith('!')) {
      if (key === 'title') { L.title = line.slice(5).trim(); continue; }
      if (key === 'speed') { L.speed = +parts[1]; continue; }
      if (key === 'shape' && !seq.length) { L.shape = parts[1]; continue; }
      if (key === 'start') { const kv = parseKV(parts, 1); if (kv.col != null) L.startCol = kv.col; continue; }
      if (key === 'sky') { Object.assign(L.sky, parseKV(parts, 1)); continue; }
      if (key === 'wear') { L.wear = parseKV(parts, 1); continue; }
      if (key === 'pattern') {
        if (!parts[1]) throw new LevelError('pattern needs a name', ln);
        curPattern = patterns[parts[1]] = { rows: [], line: ln };
        continue;
      }
      if (key === 'run') {
        const p = patterns[parts[1]];
        if (!p) throw new LevelError(`unknown pattern "${parts[1]}"`, ln);
        let rot = 0, mirror = false, times = 1;
        for (let j = 2; j < parts.length; j++) {
          const m = /^rot(-?\d+)$/.exec(parts[j]);
          if (m) rot = +m[1];
          else if (parts[j] === 'mirror') mirror = true;
          else if (/^x\d+$/.test(parts[j])) times = +parts[j].slice(1);
          else throw new LevelError(`bad run option "${parts[j]}"`, ln);
        }
        for (let t = 0; t < times; t++) for (const r of p.rows) seq.push({ type: 'row', chars: r.chars, rot, mirror, line: ln });
        continue;
      }
      if (key.startsWith('!')) {
        seq.push({ type: 'dir', name: key.slice(1), args: parts.slice(1), kv: parseKV(parts, 1), line: ln });
        continue;
      }
    }
    // a row line (in a pattern or directly in the sequence)
    const m = rowLineRe.exec(line);
    if (!m) throw new LevelError(`can't read "${line}"`, ln);
    const times = m[1] ? +m[1] : 1;
    const chars = line.replace(/\s+x\d+$/, '').replace(/\s+/g, '');
    for (let t = 0; t < times; t++) {
      const r = { chars, line: ln };
      if (curPattern) curPattern.rows.push(r);
      else seq.push({ type: 'row', chars, rot: 0, mirror: false, line: ln });
    }
  }
  return buildLevel(L, seq);
}

function buildLevel(L, seq) {
  const shape0 = SHAPES[L.shape];
  if (!shape0) throw new LevelError(`unknown shape "${L.shape}"`);
  const rowsT = [];   // per row: Uint8Array tiles
  const rowShapeA = [], rowShapeB = [], rowMix0 = [], rowMix1 = [], rowDrum = [], rowFrameA = [], rowSpeed = [];
  const rowHint = [], rowKeep = []; // rowKeep: generated, or inside an ability spot (left as written by !wear)
  const items = [], checkpoints = [], drums = [], movers = [], seams = [];
  let shape = shape0, morph = null, drum = null, frame = 0, speed = L.speed, finishRow = -1;
  let pendingCheck = null, pendingFinish = false, pendingHint = 0, spot = null;

  for (let si = 0; si < seq.length; si++) {
    const e = seq[si];
    if (e.type === 'dir') {
      switch (e.name) {
        case 'check': pendingCheck = { col: e.kv.col != null ? e.kv.col : null, line: e.line }; break;
        case 'finish': pendingFinish = true; break;
        case 'spot':
          if (!CHARS[e.args[0]]) throw new LevelError(`unknown blob "${e.args[0]}" for !spot`, e.line);
          spot = e.args[0]; break;
        case 'endspot': spot = null; break;
        case 'speed': speed = +e.args[0]; break;
        case 'hint':
          if (!HINTS[e.args[0]]) throw new LevelError(`unknown hint "${e.args[0]}"`, e.line);
          pendingHint = HINTS[e.args[0]]; break;
        case 'shape': {
          const s = SHAPES[e.args[0]];
          if (!s) throw new LevelError(`unknown shape "${e.args[0]}"`, e.line);
          if (drum) throw new LevelError('can\'t change shape inside a drum', e.line);
          seams.push({ row: rowsT.length, line: e.line, kind: 'shape' });
          shape = s; frame++; break;
        }
        case 'morph': {
          const s = SHAPES[e.args[0]], n = +e.args[1];
          if (!s) throw new LevelError(`unknown shape "${e.args[0]}"`, e.line);
          if (s.cols !== shape.cols) throw new LevelError(`can't bend ${shape.name} (${shape.cols} columns) into ${s.name} (${s.cols} columns); use !shape across a gap row`, e.line);
          if (!(n >= 2 && n <= 16)) throw new LevelError('morph length must be 2..16 rows', e.line);
          if (drum) throw new LevelError('can\'t morph inside a drum', e.line);
          morph = { from: shape, to: s, n, done: 0 };
          break;
        }
        case 'drum': {
          if (drum) throw new LevelError('drum already open', e.line);
          drum = {
            shape: shape.id, beat: e.kv.beat || 1.6, turn: e.kv.turn || 0.5, step: e.kv.step || 1,
            dir: e.kv.dir || 1, phase: (e.kv.phase || 0) * (2 * Math.PI / shape.faces),
            startRow: rowsT.length, endRow: -1, line: e.line,
          };
          drums.push(drum); frame++;
          seams.push({ row: rowsT.length, line: e.line, kind: 'drum' });
          break;
        }
        case 'enddrum':
          if (!drum) throw new LevelError('no drum to end', e.line);
          drum.endRow = rowsT.length; drum = null; frame++;
          seams.push({ row: rowsT.length, line: e.line, kind: 'drum' });
          break;
        case 'gen': {
          // a generated stretch (src/sim/gen.js): its rows go in right here, in the current shape
          if (drum) throw new LevelError('!gen can\'t start inside a drum', e.line);
          // inside a bend both shapes have the same columns; lay the stretch out on the one it bends to
          const rows = genStretch(morph ? morph.to : shape, e.kv, L.startCol);
          seq.splice(si + 1, 0, ...rows.map((chars) => ({ type: 'row', chars, rot: 0, mirror: false, line: e.line, gen: true })));
          break;
        }
        default: throw new LevelError(`unknown directive "!${e.name}"`, e.line);
      }
      continue;
    }
    // row
    const C = shape.cols;
    if (e.chars.length !== C) throw new LevelError(`row has ${e.chars.length} columns, ${shape.name} needs ${C}`, e.line);
    const row = rowsT.length;
    const tiles = new Uint8Array(C);
    const shift = (e.rot || 0) * shape.lanes;
    for (let i = 0; i < C; i++) {
      const ch = e.chars[i];
      const map = CHAR_MAP[ch];
      if (!map) throw new LevelError(`unknown tile "${ch}"`, e.line);
      let col = i;
      if (e.mirror) col = (((shape.lanes - 1 - col) % C) + C) % C;
      col = (((col + shift) % C) + C) % C;
      tiles[col] = map[0];
      if (map[1]) items.push({ kind: map[1], row, col, h: map[2], line: e.line, spot: spot || undefined });
    }
    // moving-tile tracks: contiguous TRACK runs (no wrap)
    for (let c = 0; c < C; c++) {
      if (tiles[c] === TILE.TRACK && (c === 0 || tiles[c - 1] !== TILE.TRACK)) {
        let n = 0; while (c + n < C && tiles[c + n] === TILE.TRACK) n++;
        // rows that continue the same track above move together as one long platform
        const prev = movers.find((m) => m.row === row - 1 && m.c0 === c && m.len === n);
        movers.push({ row, c0: c, len: n, block: prev ? prev.block : row, line: e.line });
      }
    }
    rowsT.push(tiles);
    if (morph) {
      rowShapeA.push(morph.from.id); rowShapeB.push(morph.to.id);
      rowMix0.push(easeInOut(morph.done / morph.n)); rowMix1.push(easeInOut((morph.done + 1) / morph.n));
      morph.done++;
      if (morph.done >= morph.n) { shape = morph.to; morph = null; }
    } else {
      rowShapeA.push(shape.id); rowShapeB.push(shape.id); rowMix0.push(0); rowMix1.push(0);
    }
    rowDrum.push(drum ? drums.length - 1 : -1);
    rowFrameA.push(frame);
    rowSpeed.push(speed);
    rowHint.push(pendingHint); pendingHint = 0;
    rowKeep.push(e.gen || spot ? 1 : 0);
    if (pendingCheck) {
      const col = pendingCheck.col != null ? pendingCheck.col : L.startCol;
      checkpoints.push({ row, col, line: pendingCheck.line });
      pendingCheck = null;
    }
    if (pendingFinish) { finishRow = row; pendingFinish = false; }
  }
  if (drum) throw new LevelError('drum not closed', drum.line);
  if (morph) throw new LevelError('morph runs past the end of the level');

  const rows = rowsT.length;
  if (!rows) throw new LevelError('level has no rows');
  if (L.wear) {
    // worn plain stretches between the set pieces (src/sim/gen.js wearRows)
    const near = new Uint8Array(rows);
    const mark = (a, b) => { for (let r = Math.max(0, a); r <= Math.min(rows - 1, b); r++) near[r] = 1; };
    mark(0, 11);
    for (const cp of checkpoints) mark(cp.row - 3, cp.row + 7);
    if (finishRow >= 0) mark(finishRow - 4, rows - 1);
    for (let r = 0; r < rows; r++) if (rowHint[r]) mark(r - 2, r + 4);
    const itemAt = new Set(items.map((it) => it.row * 16 + it.col));
    wearRows(rowsT, (r) => near[r] || rowKeep[r] || rowDrum[r] >= 0 || rowShapeA[r] !== rowShapeB[r], itemAt, L.wear);
  }
  const level = {
    name: L.name, title: L.title, speed: L.speed, sky: L.sky, startCol: L.startCol, shape: shape0.name,
    rows, rowShapeA: Int8Array.from(rowShapeA), rowShapeB: Int8Array.from(rowShapeB),
    rowMix0: Float32Array.from(rowMix0), rowMix1: Float32Array.from(rowMix1),
    rowDrum: Int16Array.from(rowDrum), rowFrame: Int16Array.from(rowFrameA), rowSpeed: Float32Array.from(rowSpeed),
    rowHint: Uint8Array.from(rowHint), rowTiles: rowsT, items, checkpoints, drums, movers, seams, finishRow,
  };
  items.forEach((it, i) => { it.id = i; });
  // crumble patches: connected crumble tiles (sideways and along the tunnel) fall as one wave
  const CP = new Int16Array(rows * 16).fill(-1);
  let patches = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < rowsT[r].length; c++) {
    if (rowsT[r][c] !== TILE.CRUMBLE || CP[r * 16 + c] >= 0) continue;
    const stack = [[r, c]]; CP[r * 16 + c] = patches;
    while (stack.length) {
      const [rr, cc] = stack.pop();
      const C = rowsT[rr].length;
      const nb = [[rr, (cc + 1) % C], [rr, (cc + C - 1) % C], [rr - 1, cc], [rr + 1, cc]];
      for (const [nr, nc] of nb) {
        if (nr < 0 || nr >= rows || nc >= rowsT[nr].length) continue;
        if (rowsT[nr][nc] === TILE.CRUMBLE && CP[nr * 16 + nc] < 0) { CP[nr * 16 + nc] = patches; stack.push([nr, nc]); }
      }
    }
    patches++;
  }
  level.crumblePatch = CP; level.crumblePatches = patches;
  return level;
}

function rowCols(level, row) {
  return SHAPE_LIST[level.rowShapeA[clamp(row, 0, level.rows - 1)]].cols;
}

// Static tile type at row/col (no dynamic state). Out-of-range rows are gaps.
function tileAt(level, row, col) {
  if (row < 0 || row >= level.rows) return TILE.GAP;
  const t = level.rowTiles[row];
  const C = t.length;
  return t[((col % C) + C) % C];
}

// Static checks on a built level (PLAN section 6). strict = a real level (not a dev test layout).
// Returns { errors: [{msg, line}], warnings: [{msg, line}], info: {...} }.
function validateLevel(lv, strict) {
  const errors = [], warnings = [];
  const err = (msg, line) => errors.push({ msg, line: line || 0 });
  const warn = (msg, line) => warnings.push({ msg, line: line || 0 });
  const solidRow = (r) => { const t = lv.rowTiles[r]; for (let c = 0; c < t.length; c++) if (TILE_SOLID[t[c]] || t[c] === TILE.TRACK) return true; return false; };
  const shapeOf = (r) => SHAPE_LIST[lv.rowShapeA[r]];

  // finish and run-out
  if (lv.finishRow < 0) err('no !finish');
  else if (lv.rows - lv.finishRow < 8) err(`only ${lv.rows - lv.finishRow} rows after the finish (need 8 to run out)`);
  // start lane
  for (let r = 0; r < Math.min(6, lv.rows); r++) {
    if (!TILE_SOLID[lv.rowTiles[r][lv.startCol]]) { err(`start lane (col ${lv.startCol}) needs solid tiles for the first 6 rows; row ${r} is open`); break; }
  }
  // drums: an open row before and after, so you always jump in and out (F9)
  for (const d of lv.drums) {
    if (d.startRow === 0 || solidRow(d.startRow - 1)) err('a drum needs a fully open row just before it', d.line);
    if (d.endRow >= lv.rows || solidRow(d.endRow)) err('a drum needs a fully open row just after it', d.line);
    if (d.endRow - d.startRow < 3) warn('drum shorter than 3 rows', d.line);
    if (d.turn >= d.beat) err('drum turn time must be shorter than its beat', d.line);
  }
  // no square tunnels in real levels: the owner asked for five sides at the least (Dec 21)
  if (strict) for (let r = 0; r < lv.rows; r++) {
    if (lv.rowShapeA[r] === SHAPES.square.id || lv.rowShapeB[r] === SHAPES.square.id) { err(`square tunnel at row ${r} (use hex or a shape with more sides)`); break; }
  }
  // instant shape changes happen across an open row (F8)
  for (const s of lv.seams) {
    if (s.kind !== 'shape') continue;
    if (!(s.row > 0 && !solidRow(s.row - 1)) && !(s.row < lv.rows && !solidRow(s.row))) err('!shape must sit next to a fully open row', s.line);
  }
  // moving tiles stay on one flat face, outside drums and bends
  for (const m of lv.movers) {
    const sh = shapeOf(m.row);
    // in a square a tile sliding round a 90° corner would cut through the tunnel; from six sides
    // up the corners are 60° or less and the sliding tile rounds them like a chord (Dec 21)
    if (sh.faces < 6 && Math.floor(m.c0 / sh.lanes) !== Math.floor((m.c0 + m.len - 1) / sh.lanes)) err('a moving-tile track must stay on one face', m.line);
    if (m.len < 2) err('a moving-tile track needs at least 2 columns', m.line);
    if (lv.rowDrum[m.row] >= 0) err('no moving tiles inside a drum', m.line);
    if (lv.rowShapeA[m.row] !== lv.rowShapeB[m.row]) err('no moving tiles inside a bend', m.line);
  }
  // checkpoints stand on firm ground
  lv.checkpoints.forEach((cp, i) => {
    const t = lv.rowTiles[cp.row][cp.col];
    if (!(t === TILE.PLAIN || t === TILE.SPEED || t === TILE.SLOW)) err(`checkpoint ${i + 1} must be on a plain tile (col ${cp.col})`, cp.line);
    if (lv.rowDrum[cp.row] >= 0) err(`checkpoint ${i + 1} is inside a drum`, cp.line);
    if (lv.finishRow >= 0 && cp.row >= lv.finishRow) err(`checkpoint ${i + 1} is after the finish`, cp.line);
  });
  // items
  let golds = 0, drops = 0;
  for (const it of lv.items) {
    if (it.kind === ITEM.GOLD) golds++;
    if (it.kind === ITEM.DROP) drops++;
    if (it.kind === ITEM.RING) drops += 3;
    if (lv.finishRow >= 0 && it.row >= lv.finishRow && it.kind !== ITEM.DROP) warn(`${ITEM_NAMES[it.kind]} after the finish`, it.line);
  }
  // open stretches no jump can cross (warning: pads, speed strips and wall routes may still make it)
  const air = Math.sqrt(2 * TUNE.jumpH / TUNE.gravUp) + Math.sqrt(2 * TUNE.jumpH / TUNE.gravDown);
  let run = 0;
  for (let r = 0; r <= lv.rows; r++) {
    if (r < lv.rows && !solidRow(r)) { run++; continue; }
    if (run) {
      const reach = lv.rowSpeed[Math.max(0, r - run - 1)] * (air + TUNE.coyote) + TUNE.zGrace;
      if (run * ROW_LEN > reach) warn(`${run} fully open rows end at row ${r}: longer than a plain jump reaches (${(reach / ROW_LEN).toFixed(1)} rows)`);
    }
    run = 0;
  }
  // length at run speed
  let seconds = 0;
  const end = lv.finishRow >= 0 ? lv.finishRow : lv.rows;
  for (let r = 0; r < end; r++) seconds += ROW_LEN / lv.rowSpeed[r];
  if (strict) {
    if (lv.checkpoints.length < 2 || lv.checkpoints.length > 5) err(`${lv.checkpoints.length} checkpoints (need 2 to 5)`);
    if (golds !== 3) err(`${golds} golden drops (need 3)`);
    if (seconds < 45 || seconds > 120) err(`about ${seconds.toFixed(0)} s long at run speed (need 45 to 120)`);
    if (!lv.title) err('no title');
  }
  return { errors, warnings, info: { seconds, golds, drops, checkpoints: lv.checkpoints.length, rows: lv.rows } };
}

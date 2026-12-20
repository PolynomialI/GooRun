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

  const rowLineRe = /^[#.\^>~*\[\]%ABmo:'gGrbL ]+?(?:\s+x(\d+))?$/;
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
  const rowHint = [];
  const items = [], checkpoints = [], drums = [], movers = [], seams = [];
  let shape = shape0, morph = null, drum = null, frame = 0, speed = L.speed, finishRow = -1;
  let pendingCheck = null, pendingFinish = false, pendingHint = 0;

  for (const e of seq) {
    if (e.type === 'dir') {
      switch (e.name) {
        case 'check': pendingCheck = { col: e.kv.col != null ? e.kv.col : null, line: e.line }; break;
        case 'finish': pendingFinish = true; break;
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
      if (map[1]) items.push({ kind: map[1], row, col, h: map[2], line: e.line });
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
  const level = {
    name: L.name, title: L.title, speed: L.speed, sky: L.sky, startCol: L.startCol, shape: shape0.name,
    rows, rowShapeA: Int8Array.from(rowShapeA), rowShapeB: Int8Array.from(rowShapeB),
    rowMix0: Float32Array.from(rowMix0), rowMix1: Float32Array.from(rowMix1),
    rowDrum: Int16Array.from(rowDrum), rowFrame: Int16Array.from(rowFrameA), rowSpeed: Float32Array.from(rowSpeed),
    rowHint: Uint8Array.from(rowHint), rowTiles: rowsT, items, checkpoints, drums, movers, seams, finishRow,
  };
  items.forEach((it, i) => { it.id = i; });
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

// Completion bot: beam search over steer/jump decisions using the real simulation.
// Saves the winning input path to levels/paths/<level>.<char>.json.
// Run: node tools/bot.mjs <level name> [char] [--width 96] [--golds]
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, readLevel, ROOT } from './simload.mjs';

export const INTERVAL = 6; // sim steps per decision (0.05 s)
// action index -> input. 0..2 steer -1/0/1 without jump, 3..5 with jump held, 6 duck (penguin)
export const ACTIONS = [
  { steer: -1, jump: false, duck: false }, { steer: 0, jump: false, duck: false }, { steer: 1, jump: false, duck: false },
  { steer: -1, jump: true, duck: false }, { steer: 0, jump: true, duck: false }, { steer: 1, jump: true, duck: false },
  { steer: 0, jump: false, duck: true },
];
const CODE = 'abcdefg';

export function encode(actions) {
  let out = '', i = 0;
  while (i < actions.length) {
    let j = i; while (j < actions.length && actions[j] === actions[i]) j++;
    out += CODE[actions[i]] + (j - i > 1 ? (j - i) : '');
    i = j;
  }
  return out;
}
export function decode(s) {
  const out = [];
  for (const m of s.matchAll(/([a-g])(\d*)/g)) { const n = m[2] ? +m[2] : 1; for (let k = 0; k < n; k++) out.push(CODE.indexOf(m[1])); }
  return out;
}

export function replay(S, level, char, actions) {
  const sim = S.createSim(level, char, { events: false });
  for (const a of actions) { for (let k = 0; k < INTERVAL; k++) S.simStep(sim, ACTIONS[a]); if (sim.finished) break; }
  // run on a little in case the finish needs the last interval to settle
  for (let k = 0; k < 240 && !sim.finished; k++) S.simStep(sim, ACTIONS[1]);
  return sim;
}

export function solve(S, level, char, opts = {}) {
  const W = opts.width || 96;
  const wantGolds = !!opts.golds;
  const allowed = opts.duck ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5];
  const maxIter = opts.maxIter || 6000;
  const sim = S.createSim(level, char, { events: false });
  const spotIds = opts.spot ? level.items.filter((it) => it.spot === opts.spot && it.kind !== S.ITEM.BAR && it.kind !== S.ITEM.GATE).map((it) => it.id) : [];
  const spotCount = () => { let n = 0; for (const id of spotIds) n += sim.collected[id]; return n; };
  let beam = [{ s: S.simSave(sim), acts: null, score: 0, z: sim.p.z, c: sim.p.c }];
  const goldBonus = 6; // metres of progress a golden drop is worth when searching for golds
  for (let it = 0; it < maxIter; it++) {
    const next = [];
    const seen = new Map();
    for (const node of beam) {
      for (const a of allowed) {
        S.simLoad(sim, node.s);
        for (let k = 0; k < INTERVAL; k++) { S.simStep(sim, ACTIONS[a]); if (sim.finished) break; }
        const p = sim.p;
        if (sim.falls > 0 || p.falling || sim.respawnTimer > 0) continue;
        // a human-looking path: few steering changes, stays on the floor unless the level asks otherwise
        const lanes = S.SHAPE_LIST[sim.level.rowShapeA[Math.min(sim.level.rows - 1, Math.floor(p.z / S.ROW_LEN))]].lanes;
        const prevA = node.acts ? node.acts.a : 1;
        const cost = (node.cost || 0) + (ACTIONS[a].steer !== ACTIONS[prevA].steer ? 0.04 : 0) + (ACTIONS[a].jump && !ACTIONS[prevA].jump ? 0.03 : 0) +
          (Math.floor(p.c / lanes) !== 0 ? 0.012 : 0) + Math.abs(p.d - sim.P.L[p.c] / 2) * 0.004;
        const acts = { a, prev: node.acts };
        if (sim.finished) {
          const list = []; for (let n = acts; n; n = n.prev) list.push(n.a); list.reverse();
          return { ok: true, actions: list, time: sim.finishTime, golds: sim.golds, drops: sim.drops, iters: it, spot: spotIds.length ? spotCount() : 0, spotOf: spotIds.length };
        }
        let score = p.z + (wantGolds ? sim.golds * goldBonus : 0) + sim.drops * (opts.dropW || 0.02) - (p.stun > 0 ? 2 : 0) + footing(S, sim) - cost + (spotIds.length ? spotCount() * 8 : 0);
        // diversity: one state per coarse cell
        const key = `${Math.round(p.z * 2)}|${p.c}|${Math.round(p.d * 5)}|${Math.round(p.h * 4)}|${p.grounded ? 1 : 0}|${Math.round(p.vh)}|${Math.round(p.vl / 2)}|${p.jumpHeld ? 1 : 0}|${wantGolds ? sim.golds : 0}|${spotIds.length ? spotCount() : 0}`;
        const prev = seen.get(key);
        if (prev && prev.score >= score) continue;
        const entry = { s: S.simSave(sim), acts, score, z: p.z, c: p.c, g: p.grounded ? 1 : 0, cost };
        seen.set(key, entry);
      }
    }
    if (!seen.size) return { ok: false, reason: 'all branches fell', z: beam[0] ? beam[0].z || 0 : 0, iters: it };
    // keep variety: round-robin over columns (routes on walls and ceiling survive) and over
    // grounded/airborne (so early jumps are not crowded out by nodes still running)
    const groups = new Map();
    for (const e of seen.values()) {
      const g = e.c * 2 + e.g;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(e);
    }
    for (const g of groups.values()) g.sort((x, y) => y.score - x.score);
    const lists = [...groups.values()].sort((x, y) => y[0].score - x[0].score);
    beam = [];
    for (let k = 0; beam.length < W; k++) {
      let added = false;
      for (const g of lists) if (k < g.length && beam.length < W) { beam.push(g[k]); added = true; }
      if (!added) break;
    }
    beam.sort((x, y) => y.score - x.score);
    if (opts.progress && it % 200 === 0) opts.progress(it, beam[0].z);
    if (opts.debug) opts.debug(it, beam);
  }
  return { ok: false, reason: 'iteration limit', z: beam[0].z };
}

// Cheap look-ahead: is there something to land on (or keep running on)? Ballistic landing estimate
// for airborne states, the tile ahead for grounded ones. Keeps doomed states out of the beam.
function footing(S, sim) {
  const p = sim.p, T = S.TUNE, lv = sim.level;
  const solidNear = (z) => {
    const row = Math.floor(z / S.ROW_LEN);
    if (row >= lv.rows) return true;
    const C = sim.P.C;
    for (const dc of [0, -1, 1]) { const c = (p.c + dc + C) % C; if (S.tileSolidNow(sim, row, c) || S.tileAt(lv, row, c) === S.TILE.TRACK) return true; }
    return false;
  };
  if (p.grounded) return solidNear(p.z + p.vz * 0.15) ? 0.3 : 0;
  if (p.cling) return 0.2;
  // time until h comes back to 0 (up with gravUp, down with gravDown)
  let t = 0;
  const hang = sim.char.hang || 1, h = Math.max(0, p.h), gm = (p.padFloat ? T.padGrav : 1) / (hang * hang), gu = T.gravUp * gm, gd = T.gravDown * gm;
  if (p.vh > 0) { const tu = p.vh / gu; const hm = h + p.vh * p.vh / (2 * gu); t = tu + Math.sqrt(2 * hm / gd); }
  else { const v = -p.vh; t = (-v + Math.sqrt(v * v + 2 * gd * h)) / gd; }
  const zl = p.z + p.vz * t;
  return solidNear(zl + 0.15) ? 0.25 : -3;
}

export function pathFile(levelName, char) {
  return path.join(ROOT, 'levels', 'paths', `${levelName.replace(/\//g, '_')}.${char}.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const S = loadSim();
  const name = process.argv[2];
  const char = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'goob';
  const wi = process.argv.indexOf('--width');
  const width = wi > 0 ? +process.argv[wi + 1] : 0;
  const level = S.parseLevel(readLevel(`levels/${name}.txt`), name);
  const t0 = Date.now();
  // widen the beam until it solves; the width needed is a rough difficulty measure
  let r;
  for (const w of width ? [width] : [64, 256, 1024]) {
    r = solve(S, level, char, { width: w, golds: process.argv.includes('--golds'), duck: char === 'penguin',
      progress: (it, z) => process.stdout.write(`\r  width ${w} iter ${it} z=${z.toFixed(1)} / ${(level.rows * S.ROW_LEN).toFixed(0)}   `) });
    process.stdout.write('\n');
    r.width = w;
    if (r.ok) break;
  }
  if (!r.ok) { console.log(`FAILED ${name} (${char}): ${r.reason} at z=${(r.z || 0).toFixed(1)}`); process.exit(1); }
  const check = replay(S, level, char, r.actions);
  if (!check.finished || check.falls) { console.log('replay mismatch!'); process.exit(1); }
  fs.mkdirSync(path.dirname(pathFile(name, char)), { recursive: true });
  fs.writeFileSync(pathFile(name, char), JSON.stringify({ level: name, char, interval: INTERVAL, time: +r.time.toFixed(2),
    golds: r.golds, drops: r.drops, beam: r.width, actions: encode(r.actions) }) + '\n');
  console.log(`solved ${name} (${char}) in ${((Date.now() - t0) / 1000).toFixed(1)} s with beam ${r.width}: level time ${r.time.toFixed(1)} s, golds ${r.golds}, drops ${r.drops}`);
}

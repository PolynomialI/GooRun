// Level maps for review: each level's tunnel unrolled flat (columns across, rows down, the floor
// face in the middle), with tile types, items, checkpoints, shape changes and the bot's route.
// Writes shots/maps/<name>.png (via tools/levelmap.py) and prints a few numbers per level.
// Run: node tools/levelmap.mjs [level names...]   (default: every real level)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadSim, readLevel, ROOT } from './simload.mjs';
import { realLevels } from './build.mjs';
import { decode, ACTIONS, INTERVAL } from './bot.mjs';

const S = loadSim();
const names = process.argv.slice(2).length ? process.argv.slice(2) : realLevels().filter((n) => /^w\d\//.test(n));
const outDir = path.join(ROOT, 'shots', 'maps');
fs.mkdirSync(outDir, { recursive: true });
for (const name of names) {
  const lv = S.parseLevel(readLevel(`levels/${name}.txt`), name);
  const rows = [];
  for (let r = 0; r < lv.rows; r++) rows.push({ t: Array.from(lv.rowTiles[r]), s: S.SHAPE_LIST[lv.rowShapeB[r]].name, lanes: S.SHAPE_LIST[lv.rowShapeB[r]].lanes, drum: lv.rowDrum[r] >= 0 });
  // the bot's route: (row, column) every sim step
  const route = [];
  const pf = path.join(ROOT, 'levels', 'paths', `${name.replace(/\//g, '_')}.goob.json`);
  if (fs.existsSync(pf)) {
    const sim = S.createSim(lv, 'goob', { events: false });
    for (const a of decode(JSON.parse(fs.readFileSync(pf, 'utf8')).actions)) {
      for (let k = 0; k < INTERVAL; k++) { S.simStep(sim, ACTIONS[a]); if (k % 3 === 0) route.push([sim.p.z / S.ROW_LEN, sim.p.c + sim.p.d / sim.P.L[sim.p.c], sim.p.grounded ? 1 : 0]); }
      if (sim.finished) break;
    }
  }
  const items = lv.items.map((it) => [it.row, it.col, it.kind]);
  const json = { name, title: lv.title, rows, items, checks: lv.checkpoints.map((c) => c.row), finish: lv.finishRow, route };
  const jf = path.join(outDir, `${name.replace(/\//g, '_')}.json`);
  fs.writeFileSync(jf, JSON.stringify(json));
  execFileSync('python3', [path.join(ROOT, 'tools', 'levelmap.py'), jf, jf.replace(/\.json$/, '.png')]);
  // numbers: share of tiles that are open, longest fully open run on the bot's lane, shapes
  let open = 0, all = 0; const shapes = new Set();
  for (const r of rows) { shapes.add(r.s); for (const t of r.t) { all++; if (!t) open++; } }
  console.log(`${name.padEnd(6)} ${String(lv.title).padEnd(18)} rows ${String(lv.rows).padStart(4)}  open ${(open / all * 100).toFixed(0).padStart(3)}%  shapes ${[...shapes].join(',')}`);
}

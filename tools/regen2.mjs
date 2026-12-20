// One-off (owner's request, Dec 20): every level gets a signature generated stretch just before the
// finish, in its world's shape, a little harder than the rest of the level. See tools/regen.py.
// Run: node tools/regen2.mjs [w1 ...]
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, ROOT } from './simload.mjs';
const S = loadSim();
const SIG = { 1: ['hex', 'square', 'round12', 'hex'], 2: ['round12', 'oct', 'round12', 'hex'], 3: ['round16', 'oct', 'round16', 'oct'],
  4: ['pent', 'oct', 'pent', 'hex'], 5: ['round16', 'pent', 'oct', 'round16'] };
const SKIN = { 3: '*' };
const worlds = process.argv.slice(2).length ? process.argv.slice(2).map((a) => +a.slice(1)) : [1, 2, 3, 4, 5];
for (const w of worlds) for (let n = 1; n <= 8; n++) {
  const file = path.join(ROOT, 'levels', `w${w}`, `${n}.txt`);
  let text = fs.readFileSync(file, 'utf8');
  if (text.includes('// signature stretch')) { console.log(`w${w}/${n}: already has one`); continue; }
  const lv = S.parseLevel(text, `w${w}/${n}`);
  const cur = S.SHAPE_LIST[lv.rowShapeB[lv.finishRow - 1]];
  const target = S.SHAPES[SIG[w][n % 4]];
  const h = Math.min(1, (w - 1) / 5 + (n - 1) / 30 + 0.12);
  const kv = { rows: 48 + n * 4, seed: w * 100 + n * 11 + 3, fill: +(0.58 - 0.32 * h).toFixed(2), width: h < 0.3 ? 3 : h < 0.65 ? 2 : 1,
    wiggle: +(0.35 + 0.55 * h).toFixed(2), gaps: +(0.3 + 0.6 * h).toFixed(2), maxgap: h < 0.3 ? 2 : 3, scale: [2.5, 3, 3.5, 2][n % 4], drops: 4 };
  if ((w === 2 || w === 5) && n % 2) kv.spiral = n % 4 === 1 ? 1.5 : -1.5;
  if (SKIN[w]) kv.skin = SKIN[w];
  const gen = `!gen ${Object.entries(kv).map(([k, v]) => `${k}=${v}`).join(' ')}`;
  const solid = (s, k) => `${'#'.repeat(s.cols)}  x${k}`;
  const block = [`// signature stretch (${target.name}), generated: see src/sim/gen.js`];
  if (lv.checkpoints.length < 5) block.push('!check');
  if (target.name === cur.name) block.push(solid(cur, 4), gen);
  else if (target.cols === cur.cols) block.push(solid(cur, 2), `!morph ${target.name} 6`, solid(cur, 6), gen, `!morph ${cur.name} 6`, solid(cur, 6));
  else block.push(solid(cur, 3), '.'.repeat(cur.cols), `!shape ${target.name}`, gen, '.'.repeat(target.cols), `!shape ${cur.name}`, solid(cur, 4));
  // goes in right before the !finish line
  const lines = text.split('\n');
  const fi = lines.findIndex((l) => l.trim().startsWith('!finish'));
  lines.splice(fi, 0, ...block);
  fs.writeFileSync(file, lines.join('\n'));
  console.log(`w${w}/${n}: ${cur.name} -> ${target.name}, ${kv.rows} rows, h ${h.toFixed(2)}`);
}

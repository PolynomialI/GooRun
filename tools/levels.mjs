// Prove every real level: strict validation, then the bot finishes it (beam widens until it does),
// then a second search that tries to collect all 3 golden drops. Saves paths and prints a table.
// Run: node tools/levels.mjs [w1] [w1/3] [--force]
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, readLevel, ROOT } from './simload.mjs';
import { solve, replay, encode, pathFile, INTERVAL } from './bot.mjs';
import { writeManifest } from './build.mjs';
writeManifest();

const S = loadSim();
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const force = process.argv.includes('--force');
const names = [];
for (const w of fs.readdirSync(path.join(ROOT, 'levels')).filter((d) => /^w\d$/.test(d)).sort()) {
  for (const f of fs.readdirSync(path.join(ROOT, 'levels', w)).filter((f) => f.endsWith('.txt')).sort((a, b) => parseInt(a) - parseInt(b))) {
    const n = `${w}/${f.replace(/\.txt$/, '')}`;
    if (!args.length || args.some((a) => n === a || n.startsWith(a + '/'))) names.push(n);
  }
}

const rows = [];
let bad = 0;
for (const name of names) {
  const text = readLevel(`levels/${name}.txt`);
  const level = S.parseLevel(text, name);
  const v = S.validateLevel(level, true);
  const row = { name, title: level.title, est: v.info.seconds, errors: v.errors.map((e) => (e.line ? `line ${e.line}: ` : '') + e.msg), warnings: v.warnings.length };
  rows.push(row);
  if (v.errors.length) { bad++; continue; }
  const file = pathFile(name, 'goob');
  // reuse a saved path if it still replays
  if (!force && fs.existsSync(file) && !JSON.parse(fs.readFileSync(file, 'utf8')).quick) {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    const sim = replay(S, level, 'goob', decodeActs(j.actions));
    if (sim.finished && !sim.falls) { Object.assign(row, { time: sim.finishTime, beam: j.beam, golds: j.goldsBest != null ? j.goldsBest : j.golds, cached: true }); continue; }
  }
  const t0 = Date.now();
  let r;
  for (const w of [64, 256, 1024]) { r = solve(S, level, 'goob', { width: w }); r.width = w; if (r.ok) break; }
  if (!r.ok) { row.fail = `${r.reason} at z=${(r.z || 0).toFixed(1)} (row ${Math.floor((r.z || 0) / S.ROW_LEN)})`; bad++; continue; }
  const check = replay(S, level, 'goob', r.actions);
  if (!check.finished || check.falls) { row.fail = 'replay mismatch'; bad++; continue; }
  // golds: a search that values them
  let g = solve(S, level, 'goob', { width: 256, golds: true });
  if (!g.ok || g.golds < 3) { const g2 = solve(S, level, 'goob', { width: 1024, golds: true }); if (g2.ok && (!g.ok || g2.golds > g.golds)) g = g2; }
  if (g.ok) { const gc = replay(S, level, 'goob', g.actions); if (!gc.finished || gc.falls || gc.golds !== g.golds) { row.fail = 'golds path replay mismatch'; bad++; continue; } }
  const goldsBest = g.ok ? g.golds : r.golds;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ level: name, char: 'goob', interval: INTERVAL, time: +r.time.toFixed(2), golds: r.golds, drops: r.drops,
    beam: r.width, goldsBest, actions: encode(r.actions), goldsActions: g.ok ? encode(g.actions) : undefined }) + '\n');
  Object.assign(row, { time: r.time, beam: r.width, golds: goldsBest, secs: (Date.now() - t0) / 1000 });
}

// ability spots: the owner collects its spot (path saved), Goob collects none of it
for (const row of rows) {
  if (row.errors.length || row.fail) continue;
  const level = S.parseLevel(readLevel(`levels/${row.name}.txt`), row.name);
  const spots = [...new Set(level.items.filter((i) => i.spot).map((i) => i.spot))];
  row.spots = [];
  for (const ch of spots) {
    const file = pathFile(row.name, ch).replace(/\.json$/, '.spot.json');
    if (!force && fs.existsSync(file)) {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      const sim = replay(S, level, ch, decodeActs(j.actions));
      const got = level.items.filter((i) => i.spot === ch && sim.collected[i.id]).length;
      if (sim.finished && !sim.falls && got === j.got) { row.spots.push(`${ch} ${got}/${j.of} (Goob ${j.goob})`); continue; }
    }
    let own;
    for (const w of [256, 1024]) { own = solve(S, level, ch, { width: w, spot: ch, duck: ch === 'penguin' }); if (own.ok && own.spot >= Math.ceil(own.spotOf * 0.6)) break; }
    const goob = solve(S, level, 'goob', { width: 256, spot: ch });
    if (!own.ok || own.spot < Math.ceil(own.spotOf * 0.6) || !goob.ok || goob.spot > 0) {
      row.fail = (row.fail ? row.fail + '; ' : '') + `${ch} spot: own ${own.ok ? own.spot : 'fail'}/${own.spotOf}, Goob ${goob.ok ? goob.spot : 'fail'}`; bad++; continue;
    }
    fs.writeFileSync(file, JSON.stringify({ level: row.name, char: ch, interval: INTERVAL, got: own.spot, of: own.spotOf, goob: goob.spot, time: +own.time.toFixed(2), actions: encode(own.actions) }) + '\n');
    row.spots.push(`${ch} ${own.spot}/${own.spotOf} (Goob ${goob.spot})`);
  }
}

// endless: two fixed seeds, 1500 rows each (past the top speed and into the hardest tier)
if (!args.length || args.includes('endless')) {
  const chunksText = readLevel('levels/endless/chunks.txt');
  for (const seed of [1, 2]) {
    const name = `endless/s${seed}`, gen = S.endlessText(chunksText, seed, 1500);
    const level = S.parseLevel(gen.text, name);
    const file = pathFile(name, 'goob');
    const row = { name, title: `Endless seed ${seed}`, est: level.rows * S.ROW_LEN / 12, errors: [], warnings: 0 };
    rows.push(row);
    if (!force && fs.existsSync(file)) {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      const sim = replay(S, level, 'goob', decodeActs(j.actions));
      if (sim.finished && !sim.falls) { Object.assign(row, { time: sim.finishTime, beam: j.beam, golds: 0, cached: true }); continue; }
    }
    let r;
    for (const w of [64, 256, 1024]) { r = solve(S, level, 'goob', { width: w, maxIter: 40000 }); r.width = w; if (r.ok) break; }
    if (!r.ok) { row.fail = `${r.reason} at row ${Math.floor((r.z || 0) / S.ROW_LEN)}`; bad++; continue; }
    fs.writeFileSync(file, JSON.stringify({ level: name, endless: true, seed, rows: 1500, char: 'goob', interval: INTERVAL, time: +r.time.toFixed(2), beam: r.width, actions: encode(r.actions) }) + '\n');
    Object.assign(row, { time: r.time, beam: r.width, golds: 0 });
  }
}

function decodeActs(s) { const C = 'abcdefg', out = []; for (const m of s.matchAll(/([a-g])(\d*)/g)) { const n = m[2] ? +m[2] : 1; for (let k = 0; k < n; k++) out.push(C.indexOf(m[1])); } return out; }

console.log('\n| Level | Title | Run-speed estimate | Bot finish time | Beam needed | Golds the bot reached | Notes |');
console.log('| --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows) {
  const notes = [...r.errors, r.fail ? 'BOT FAILED: ' + r.fail : '', r.spots && r.spots.length ? 'spot: ' + r.spots.join(', ') : '', r.warnings ? `${r.warnings} warnings` : '', r.cached ? 'saved path' : ''].filter(Boolean).join('; ');
  console.log(`| ${r.name} | ${r.title} | ${r.est.toFixed(1)} s | ${r.time != null ? r.time.toFixed(1) + ' s' : '-'} | ${r.beam || '-'} | ${r.golds != null ? r.golds + '/3' : '-'} | ${notes} |`);
}
process.exit(bad ? 1 : 0);

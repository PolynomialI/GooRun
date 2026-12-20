// Prove every real level: strict validation, then the bot finishes it (beam widens until it does),
// then a second search that tries to collect all 3 golden drops. Saves paths and prints a table.
// Run: node tools/levels.mjs [w1] [w1/3] [--force]
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, readLevel, ROOT } from './simload.mjs';
import { solve, replay, encode, pathFile, INTERVAL } from './bot.mjs';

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
  if (!force && fs.existsSync(file)) {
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
  const g = solve(S, level, 'goob', { width: 256, golds: true });
  if (g.ok) { const gc = replay(S, level, 'goob', g.actions); if (!gc.finished || gc.falls || gc.golds !== g.golds) { row.fail = 'golds path replay mismatch'; bad++; continue; } }
  const goldsBest = g.ok ? g.golds : r.golds;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ level: name, char: 'goob', interval: INTERVAL, time: +r.time.toFixed(2), golds: r.golds, drops: r.drops,
    beam: r.width, goldsBest, actions: encode(r.actions), goldsActions: g.ok ? encode(g.actions) : undefined }) + '\n');
  Object.assign(row, { time: r.time, beam: r.width, golds: goldsBest, secs: (Date.now() - t0) / 1000 });
}

function decodeActs(s) { const C = 'abcdefg', out = []; for (const m of s.matchAll(/([a-g])(\d*)/g)) { const n = m[2] ? +m[2] : 1; for (let k = 0; k < n; k++) out.push(C.indexOf(m[1])); } return out; }

console.log('\n| Level | Title | Run-speed estimate | Bot finish time | Beam needed | Golds the bot reached | Notes |');
console.log('| --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows) {
  const notes = [...r.errors, r.fail ? 'BOT FAILED: ' + r.fail : '', r.warnings ? `${r.warnings} warnings` : '', r.cached ? 'saved path' : ''].filter(Boolean).join('; ');
  console.log(`| ${r.name} | ${r.title} | ${r.est.toFixed(1)} s | ${r.time != null ? r.time.toFixed(1) + ' s' : '-'} | ${r.beam || '-'} | ${r.golds != null ? r.golds + '/3' : '-'} | ${notes} |`);
}
process.exit(bad ? 1 : 0);

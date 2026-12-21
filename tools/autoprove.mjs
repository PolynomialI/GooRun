// Prove levels with generated stretches and worn rows (`wear`): when the bot can't finish a level, it bumps the seed of
// the generated stretch it got stuck in and tries again (up to 12 times), then rewrites the file.
// Only finishing is checked here; tools/levels.mjs does the full proof (golds, spots) afterwards.
// Run: node tools/autoprove.mjs [w1 w2/3 ...]
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, readLevel, ROOT } from './simload.mjs';
import { solve, encode, pathFile, INTERVAL } from './bot.mjs';
const S = loadSim();
const args = process.argv.slice(2);
const names = [];
for (let w = 1; w <= 5; w++) for (let n = 1; n <= 8; n++) { const nm = `w${w}/${n}`; if (!args.length || args.some((a) => nm === a || nm.startsWith(a + '/'))) names.push(nm); }
for (const name of names) {
  const file = path.join(ROOT, 'levels', `${name}.txt`);
  let text = fs.readFileSync(file, 'utf8');
  let note = '';
  for (let tries = 0; tries < 13; tries++) {
    let lv;
    try { lv = S.parseLevel(text, name); } catch (e) { note = 'parse: ' + e.message; break; }
    const v = S.validateLevel(lv, true);
    if (v.errors.length) { note = 'invalid: ' + v.errors.map((e) => (e.line ? `line ${e.line}: ` : '') + e.msg).join('; '); break; }
    let r;
    for (const w of [64, 256]) { r = solve(S, lv, 'goob', { width: w }); if (r.ok) break; }
    if (r.ok) {
      // keep the path so the maps, the difficulty numbers and the review shots can use it now;
      // marked quick, so tools/levels.mjs still does the full proof (golds path) over it
      fs.writeFileSync(pathFile(name, 'goob'), JSON.stringify({ level: name, char: 'goob', interval: INTERVAL, time: +r.time.toFixed(2), golds: r.golds, drops: r.drops, quick: true, actions: encode(r.actions) }) + '\n');
      note = `ok in ${r.time.toFixed(1)} s` + (tries ? ` after ${tries} reseed(s)` : '') + `, est ${v.info.seconds.toFixed(0)} s`; break; }
    // which source line made the row it got stuck on? (a few rows back: the trouble starts before the fall)
    const row = Math.max(0, Math.floor((r.z || 0) / S.ROW_LEN));
    let src = genLineFor(text, lv, row);
    const lines = text.split('\n');
    // not in a generated stretch: reseed the level's worn stretches instead (the `wear` line)
    if (!src) src = lines.findIndex((l) => /^wear\s/.test(l)) + 1;
    if (!src) { note = `stuck at row ${row}, not in a generated stretch`; break; }
    lines[src - 1] = lines[src - 1].replace(/seed=(\d+)/, (m, s) => `seed=${+s + 101}`);
    text = lines.join('\n');
    note = `stuck at row ${row}`;
  }
  fs.writeFileSync(file, text);
  console.log(`${name.padEnd(6)} ${note}`);
}
// The !gen line whose rows include `row` or end just before it (the landing after a break counts).
function genLineFor(text, lv, row) {
  // re-parse with line tags: rows from a !gen carry that line number
  const lines = text.split('\n');
  const genLines = lines.map((l, i) => (l.trim().startsWith('!gen') ? i + 1 : 0)).filter(Boolean);
  if (!genLines.length) return 0;
  // find, for each !gen, its row range by parsing with only that line commented out (cheap enough)
  let best = 0, bestD = 1e9;
  const total = lv.rows;
  for (const gl of genLines) {
    const t2 = lines.map((l, i) => (i + 1 === gl ? l.replace('!gen', '!gen rows=6 seed=1 fill=1 edge=6 drops=0 //') : l)).join('\n');
    let lv2; try { lv2 = S.parseLevel(t2, 'x'); } catch (e) { continue; }
    const kv = /rows=(\d+)/.exec(lines[gl - 1]); const n = kv ? +kv[1] : 40;
    const end = findEnd(lv, lv2, n, total);
    const start = end - n;
    const d = row < start - 4 ? start - row : row > end + 6 ? row - end : 0;
    if (d < bestD) { bestD = d; best = gl; }
  }
  return bestD <= 12 ? best : 0;
}
// first row where the two parses differ in length-shift: the stretch ends where the shift appears
function findEnd(a, b, n, total) {
  const shift = a.rows - b.rows; // n - 6
  for (let r = total - 1; r >= 0; r--) {
    const ra = a.rowTiles[r], rb = b.rowTiles[r - shift];
    if (!rb || ra.length !== rb.length || ra.some((t, i) => t !== rb[i])) return r + 1;
  }
  return 0;
}

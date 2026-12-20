// Difficulty numbers per level, from the level and its proven bot path:
//  jumps/min   jumps the bot had to make, per minute of play
//  narrow      share of rows where the solid ground under the bot is 2 lanes wide or less
//  width       average solid width under the bot (lanes)
//  open        share of the tunnel surface that is open sky
// The curve should rise through each world and from world to world (PLAN §6.1).
// Run: node tools/difficulty.mjs [w1 ...]
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, readLevel, ROOT } from './simload.mjs';
import { decode, ACTIONS, INTERVAL } from './bot.mjs';
const S = loadSim();
const args = process.argv.slice(2);
const out = [];
for (let w = 1; w <= 5; w++) for (let n = 1; n <= 8; n++) {
  const name = `w${w}/${n}`;
  if (args.length && !args.some((a) => name === a || name.startsWith(a + '/'))) continue;
  const lv = S.parseLevel(readLevel(`levels/${name}.txt`), name);
  const pf = path.join(ROOT, 'levels', 'paths', `${name.replace('/', '_')}.goob.json`);
  if (!fs.existsSync(pf)) { out.push(`${name}: no path`); continue; }
  const acts = decode(JSON.parse(fs.readFileSync(pf, 'utf8')).actions);
  const sim = S.createSim(lv, 'goob', { events: false });
  let jumps = 0, wasGround = true, rowsSeen = new Map();
  for (const a of acts) {
    for (let k = 0; k < INTERVAL; k++) {
      S.simStep(sim, ACTIONS[a]);
      if (wasGround && !sim.p.grounded && sim.p.vh > 0) jumps++;
      wasGround = sim.p.grounded;
      const r = Math.floor(sim.p.z / S.ROW_LEN);
      if (sim.p.grounded && !rowsSeen.has(r)) rowsSeen.set(r, sim.p.c);
    }
    if (sim.finished) break;
  }
  let narrow = 0, wsum = 0, open = 0, all = 0;
  for (const [r, c] of rowsSeen) {
    const t = lv.rowTiles[r], C = t.length;
    let wd = 1; for (let d = 1; d < C && S.TILE_SOLID[t[(c + d) % C]]; d++) wd++;
    for (let d = 1; d < C && S.TILE_SOLID[t[(c - d + C) % C]]; d++) wd++;
    wd = Math.min(wd, C);
    wsum += wd; if (wd <= 2) narrow++;
  }
  for (let r = 0; r < lv.rows; r++) for (const t of lv.rowTiles[r]) { all++; if (!S.TILE_SOLID[t]) open++; }
  const mins = sim.finishTime / 60;
  out.push(`${name.padEnd(5)} ${String(lv.title).padEnd(18)} ${sim.finishTime.toFixed(0).padStart(3)} s  jumps/min ${(jumps / mins).toFixed(0).padStart(3)}  narrow ${(narrow / rowsSeen.size * 100).toFixed(0).padStart(3)}%  width ${(wsum / rowsSeen.size).toFixed(1).padStart(4)}  open ${(open / all * 100).toFixed(0).padStart(3)}%`);
}
console.log(out.join('\n'));

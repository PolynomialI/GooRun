// Check a level's ability spots: each blob collects its own spot's drops; Goob collects none of them.
// Run: node tools/spots.mjs <level> [blob ...]
import { loadSim, readLevel } from './simload.mjs';
import { solve } from './bot.mjs';
const S = loadSim();
const name = process.argv[2];
const level = S.parseLevel(readLevel(`levels/${name}.txt`), name);
const chars = process.argv.slice(3).length ? process.argv.slice(3) : [...new Set(level.items.filter((i) => i.spot).map((i) => i.spot))];
for (const ch of chars) {
  const own = solve(S, level, ch, { width: 256, spot: ch, duck: ch === 'penguin' });
  const goob = solve(S, level, 'goob', { width: 256, spot: ch });
  console.log(`${ch}: own ${own.ok ? own.spot : 'FAIL ' + own.reason}/${own.spotOf || '?'}  goob ${goob.ok ? goob.spot : 'FAIL ' + goob.reason}`);
}

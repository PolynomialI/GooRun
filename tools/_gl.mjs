import { loadSim, readLevel } from '/home/claude/goorun/tools/simload.mjs';
import { solve, replay } from '/home/claude/goorun/tools/bot.mjs';
const S = loadSim(); const name = process.argv[2];
const lv = S.parseLevel(readLevel(`levels/${name}.txt`), name);
const g = solve(S, lv, 'goob', { width: +(process.argv[3] || 256), golds: true });
const sim = replay(S, lv, 'goob', g.actions);
for (const it of lv.items.filter((i) => i.kind === 2)) console.log('gold line', it.line, 'row', it.row, 'col', it.col, sim.collected[it.id] ? 'GOT' : 'missed');
console.log('ok', g.ok, 'falls', sim.falls);

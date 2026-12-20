import { loadSim, readLevel } from './simload.mjs';
const S = loadSim(); const name = process.argv[2], r0 = +process.argv[3];
const lv = S.parseLevel(readLevel(`levels/${name}.txt`), name);
for (let r = r0 - 12; r <= r0 + 6; r++) { let s = ''; const t = lv.rowTiles[r] || []; for (let c = 0; c < t.length; c++) s += (c % 3 === 0 && c ? ' ' : '') + (t[c] === 0 ? '.' : String(t[c])); console.log(r, s, lv.rowLine ? lv.rowLine[r] : ''); }

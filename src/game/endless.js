'use strict';
// Endless mode: a long tunnel strung together from tested chunks (levels/endless/chunks.txt).
// Harder chunks come in further along and the run speed rises; the sky moves through the five
// worlds. Pure functions (tested in Node): the page parses the text like any level.

const ENDLESS = {
  startSpeed: 10, maxSpeed: 13.5, speedGain: 0.0025, // u/s added per row run
  tier2At: 120, tier3At: 420,                         // rows where harder chunks start to appear
  rows: 6000,                                         // about 11 minutes at top speed
  worldEvery: 500,                                    // the sky moves to the next world this often
  genChance: 0.3,                                     // after a chunk: chance of a generated stretch
};

function parseChunks(text) {
  const out = [];
  let cur = null;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/\/\/.*$/, '').replace(/\s+$/, '');
    const m = /^===\s+(\S+)\s+tier=(\d)/.exec(line);
    if (m) { cur = { name: m[1], tier: +m[2], lines: [], rows: 0 }; out.push(cur); continue; }
    if (!cur || !line.trim()) continue;
    cur.lines.push(line);
    if (!line.startsWith('!')) { const x = /\sx(\d+)$/.exec(line); cur.rows += x ? +x[1] : 1; }
  }
  return out;
}

const endlessSpeed = (row) => Math.min(ENDLESS.maxSpeed, ENDLESS.startSpeed + row * ENDLESS.speedGain);
const endlessWorld = (row) => 1 + (Math.floor(row / ENDLESS.worldEvery) % 5);

// Build one run's level text from a seed. Returns { text, order } (order = chunk names, for tests).
function endlessText(chunksText, seed, rows) {
  const chunks = parseChunks(chunksText);
  const rng = makeRng(seed);
  const total = rows || ENDLESS.rows;
  const out = ['title  Endless', `speed  ${ENDLESS.startSpeed}`, 'sky    time=0.5 clouds=0.45', 'shape  square', 'start  col=1', '', '### ### ### ###  x24'];
  const order = [];
  let row = 24, last = '';
  while (row < total) {
    const tierMax = row >= ENDLESS.tier3At ? 3 : row >= ENDLESS.tier2At ? 2 : 1;
    const pool = chunks.filter((c) => c.tier <= tierMax && c.name !== last);
    // favour the newest tier a little, so a new tier shows up soon after it opens
    const weights = pool.map((c) => (c.tier === tierMax ? 1.6 : 1));
    let r = rng() * weights.reduce((a, b) => a + b, 0), pick = pool[0];
    for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { pick = pool[i]; break; } }
    out.push(`!speed ${endlessSpeed(row).toFixed(2)}`);
    out.push(...pick.lines);
    row += pick.rows; order.push(pick.name); last = pick.name;
    const gap = 3 + Math.floor(rng() * 4);
    out.push(`### ### ### ###  x${gap}`); row += gap;
    // now and then a generated stretch (src/sim/gen.js): a winding, worn path, sometimes in a
    // hexagon or round tunnel, harder further along
    if (row > 60 && row < total - 80 && rng() < ENDLESS.genChance) {
      const t = tierMax, n = 28 + Math.floor(rng() * 28);
      const fill = [0, 0.62, 0.52, 0.44][t], width = t === 1 ? 3 : 2;
      const g = `!gen rows=${n} seed=${1 + Math.floor(rng() * 99999)} fill=${fill} width=${width} wiggle=${(0.3 + rng() * 0.35).toFixed(2)} gaps=${[0, 0.25, 0.4, 0.55][t]} maxgap=${t === 3 ? 3 : 2} scale=${(2 + rng()).toFixed(1)} drops=4`;
      const shape = t >= 2 && rng() < 0.6 ? (rng() < 0.5 ? 'hex' : 'round12') : null;
      if (shape) out.push(`!morph ${shape} 6`, '############  x6', g, '!morph square 6', '############  x6');
      else out.push(g);
      out.push('### ### ### ###  x4');
      row += n + (shape ? 12 : 0) + 4; order.push('gen' + (shape ? '-' + shape : ''));
    }
  }
  out.push('!finish', '### ### ### ###  x10');
  return { text: out.join('\n') + '\n', order, rows: row };
}

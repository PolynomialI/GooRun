'use strict';
// Endless mode: a long tunnel strung together from tested chunks (levels/endless/chunks.txt).
// Harder chunks come in further along and the run speed rises; the sky moves through the five
// worlds. Pure functions (tested in Node): the page parses the text like any level.

const ENDLESS = {
  startSpeed: 10, maxSpeed: 13.5, speedGain: 0.0025, // u/s added per row run
  tier2At: 120, tier3At: 420,                         // rows where harder chunks start to appear
  rows: 6000,                                         // about 11 minutes at top speed
  worldEvery: 500,                                    // the sky moves to the next world this often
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
  }
  out.push('!finish', '### ### ### ###  x10');
  return { text: out.join('\n') + '\n', order, rows: row };
}

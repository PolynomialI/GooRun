'use strict';
// Progress and saves: pure functions (tested in Node) plus a storage wrapper that survives corrupt data,
// missing localStorage (some portal iframes throw on access) and quota errors.

const WORLDS_N = 5, LEVELS_PER_WORLD = 8;
const LEVEL_ORDER = [];
for (let w = 1; w <= WORLDS_N; w++) for (let n = 1; n <= LEVELS_PER_WORLD; n++) LEVEL_ORDER.push(`w${w}/${n}`);
// Unlocks (PLAN section 4): a blob unlocks by total drops, or free when its world is finished.
const BLOB_UNLOCK = {
  goob: { drops: 0 }, frog: { drops: 60, world: 1 }, fox: { drops: 150, world: 2 }, puffer: { drops: 260, world: 3 },
  octopus: { drops: 380, world: 4 }, penguin: { drops: 500, world: 5 }, bat: { drops: 650 }, snail: { drops: 800 },
};
// Three extra colours per blob, unlocked at the blob's own threshold + 40, + 80, + 120 drops.
const COLOUR_STEPS = [40, 80, 120];
const SKIP_AFTER_FALLS = 10;     // a level can be skipped after this many falls in it (PLAN F13)
const SAVE_KEY = 'goorun.save.v1', SAVE_KEY_B = 'goorun.save.v1.b';

function newSave() {
  return {
    v: 1, levels: {}, blob: 'goob', colours: {}, seen: { goob: 1 },
    settings: { music: 0.6, sfx: 0.8, mute: false, quality: 'auto', motion: 1 },
    endless: { best: 0, drops: 0 }, falls: {}, n: 0,
  };
}

const num = (x, lo, hi, d) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
// Keep only well-formed fields; anything odd falls back to the default. Never throws.
function sanitizeSave(raw) {
  const s = newSave();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return s;
  if (raw.levels && typeof raw.levels === 'object') {
    for (const name of LEVEL_ORDER) {
      const L = raw.levels[name];
      if (!L || typeof L !== 'object') continue;
      const golds = Array.isArray(L.golds) ? [0, 1, 2].map((i) => !!L.golds[i]) : [false, false, false];
      s.levels[name] = { done: !!L.done, skipped: !!L.skipped && !L.done, golds, clean: !!L.clean && !!L.done, drops: num(L.drops, 0, 9999, 0) | 0, best: num(L.best, 0, 3600, 0) };
    }
  }
  if (typeof raw.blob === 'string' && BLOB_UNLOCK[raw.blob]) s.blob = raw.blob;
  if (raw.colours && typeof raw.colours === 'object') for (const b in BLOB_UNLOCK) { const c = raw.colours[b]; if (c != null) s.colours[b] = num(c, 0, 3, 0) | 0; }
  if (raw.seen && typeof raw.seen === 'object') for (const b in BLOB_UNLOCK) if (raw.seen[b]) s.seen[b] = 1;
  const st = raw.settings || {};
  s.settings.music = num(st.music, 0, 1, s.settings.music);
  s.settings.sfx = num(st.sfx, 0, 1, s.settings.sfx);
  s.settings.mute = !!st.mute;
  s.settings.quality = ['auto', 'low', 'high'].includes(st.quality) ? st.quality : 'auto';
  s.settings.motion = num(st.motion, 0, 1, 1);
  if (raw.endless) { s.endless.best = num(raw.endless.best, 0, 1e7, 0); s.endless.drops = num(raw.endless.drops, 0, 9999, 0) | 0; }
  if (raw.falls && typeof raw.falls === 'object') for (const name of LEVEL_ORDER) if (raw.falls[name] != null) s.falls[name] = num(raw.falls[name], 0, 1e6, 0) | 0;
  s.n = num(raw.n, 0, 1e9, 0) | 0;
  // a blob that is somehow selected but locked goes back to Goob
  if (!blobUnlocked(s, s.blob)) s.blob = 'goob';
  return s;
}

// Drops count as the best haul per level, so replaying a level never farms drops.
// Endless adds its best run's drops the same way (one best, not a sum of runs).
function totalDrops(s) { let t = s.endless ? s.endless.drops | 0 : 0; for (const k in s.levels) t += s.levels[k].drops; return t; }
// Endless opens once World 1 is finished (brief).
function endlessUnlocked(s) { return worldFinished(s, 1); }
// Record an endless run: distance in units, drops picked up. Returns what changed.
function recordEndless(s, dist, drops) {
  const before = Object.keys(BLOB_UNLOCK).filter((b) => blobUnlocked(s, b));
  const out = { newBest: dist > s.endless.best, best: Math.max(s.endless.best, dist), dropsGained: Math.max(0, drops - s.endless.drops) };
  s.endless.best = out.best; s.endless.drops = Math.max(s.endless.drops, drops | 0); s.n++;
  out.newBlobs = Object.keys(BLOB_UNLOCK).filter((b) => blobUnlocked(s, b) && !before.includes(b));
  return out;
}
function goldCount(s) { let t = 0; for (const k in s.levels) for (const g of s.levels[k].golds) t += g ? 1 : 0; return t; }
// Stars per level (brief: finishing, all 3 golden drops, finishing without falling). A skipped level has none.
function levelStars(s, name) {
  const L = s.levels[name];
  if (!L || !L.done) return [false, false, false];
  return [true, L.golds.every(Boolean), !!L.clean];
}
function starCount(s) { let t = 0; for (const k in s.levels) for (const x of levelStars(s, k)) t += x ? 1 : 0; return t; }
function levelCleared(s, name) { const L = s.levels[name]; return !!(L && (L.done || L.skipped)); }
function worldFinished(s, w) { for (let n = 1; n <= LEVELS_PER_WORLD; n++) if (!levelCleared(s, `w${w}/${n}`)) return false; return true; }
function blobUnlocked(s, blob) {
  const u = BLOB_UNLOCK[blob];
  if (!u) return false;
  return totalDrops(s) >= u.drops || (u.world != null && worldFinished(s, u.world));
}
function coloursUnlocked(s, blob) {
  if (!blobUnlocked(s, blob)) return 0;
  const base = BLOB_UNLOCK[blob].drops, d = totalDrops(s);
  let n = 1;
  for (const step of COLOUR_STEPS) if (d >= base + step) n++;
  return n; // 1 = the blob's own colour only
}
// The first level is open; each next one opens when the one before is finished or skipped.
// A world's first level opens when the previous world is finished.
function levelUnlocked(s, name) {
  const i = LEVEL_ORDER.indexOf(name);
  if (i < 0) return false;
  if (i === 0) return true;
  return levelCleared(s, LEVEL_ORDER[i - 1]);
}
function canSkip(s, name) { return !levelCleared(s, name) && (s.falls[name] || 0) >= SKIP_AFTER_FALLS; }

// Record a finished run. goldsGot: array of 3 booleans (by golden drop order in the level).
// Returns what changed, for the results screen: new best, new golds, newly unlocked blobs and levels.
function recordRun(s, name, run) {
  const before = { drops: totalDrops(s), blobs: Object.keys(BLOB_UNLOCK).filter((b) => blobUnlocked(s, b)) };
  const L = s.levels[name] || (s.levels[name] = { done: false, skipped: false, golds: [false, false, false], clean: false, drops: 0, best: 0 });
  const starsBefore = levelStars(s, name);
  const out = { firstClear: !L.done, newBest: false, newGolds: [], newBlobs: [], newStars: [], nextLevel: null, dropsGained: 0 };
  if (run.finished) {
    if (!run.falls) L.clean = true;
    if (!L.best || run.time < L.best) { out.newBest = !!L.best; L.best = run.time; }
    L.done = true; L.skipped = false;
    for (let i = 0; i < 3; i++) if (run.golds[i] && !L.golds[i]) { L.golds[i] = true; out.newGolds.push(i); }
    if (run.drops > L.drops) { out.dropsGained = run.drops - L.drops; L.drops = run.drops; }
  }
  s.n++;
  const starsAfter = levelStars(s, name);
  out.newStars = [0, 1, 2].filter((i) => starsAfter[i] && !starsBefore[i]);
  out.stars = starsAfter;
  const i = LEVEL_ORDER.indexOf(name);
  if (i >= 0 && i + 1 < LEVEL_ORDER.length) out.nextLevel = LEVEL_ORDER[i + 1];
  out.newBlobs = Object.keys(BLOB_UNLOCK).filter((b) => blobUnlocked(s, b) && !before.blobs.includes(b));
  return out;
}
// Rewarded "double drops": this run's drops count twice toward the level's best haul.
// Offered only when doubling beats the level's best (otherwise the ad would give nothing).
function canDouble(s, name, drops) { const L = s.levels[name]; return drops > 0 && !!L && drops * 2 > L.drops; }
function recordDouble(s, name, drops) {
  const before = Object.keys(BLOB_UNLOCK).filter((b) => blobUnlocked(s, b));
  const L = s.levels[name];
  const out = { dropsGained: 0, newBlobs: [] };
  if (!L || drops <= 0) return out;
  const d = Math.min(9999, drops * 2);
  if (d > L.drops) { out.dropsGained = d - L.drops; L.drops = d; }
  out.newBlobs = Object.keys(BLOB_UNLOCK).filter((b) => blobUnlocked(s, b) && !before.includes(b));
  return out;
}
function recordSkip(s, name) {
  const L = s.levels[name] || (s.levels[name] = { done: false, skipped: false, golds: [false, false, false], clean: false, drops: 0, best: 0 });
  if (!L.done) L.skipped = true;
}
function recordFall(s, name) { s.falls[name] = (s.falls[name] || 0) + 1; }

// ---- storage -----------------------------------------------------------------------------
// Two copies, written alternately with a counter, so a write cut off half-way leaves the other intact.
function makeStore(storage) {
  let ls = storage;
  if (ls === undefined) { try { ls = window.localStorage; ls.getItem('x'); } catch (e) { ls = null; } }
  const mem = {};
  const get = (k) => { try { return ls ? ls.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } };
  const set = (k, v) => { try { if (ls) ls.setItem(k, v); else mem[k] = v; return true; } catch (e) { mem[k] = v; return false; } };
  return {
    load() {
      const parse = (t) => { if (!t) return null; try { const o = JSON.parse(t); return o && o.v === 1 ? o : null; } catch (e) { return null; } };
      const a = parse(get(SAVE_KEY)), b = parse(get(SAVE_KEY_B));
      // the copy with the higher write counter wins; a corrupt copy is ignored
      const pick = a && b ? ((a.n | 0) >= (b.n | 0) ? a : b) : a || b;
      return sanitizeSave(pick);
    },
    save(s) {
      const text = JSON.stringify(s);
      // write the older copy first, then the newer one, so one is always whole
      return set((s.n & 1) ? SAVE_KEY_B : SAVE_KEY, text) & set((s.n & 1) ? SAVE_KEY : SAVE_KEY_B, text);
    },
  };
}

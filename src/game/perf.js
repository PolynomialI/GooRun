'use strict';
// Render-scale controller for the "auto" quality setting (PLAN F5). Frame times are collected in
// windows of 60 frames; the window's median decides. A slow window (median over 19 ms, under about
// 52 fps) steps the scale down at once; three fast windows in a row (median under 12.5 ms) step it
// back up, so it does not flicker between two steps. A gap over 250 ms (tab hidden, loading) restarts
// the window. Pure logic, tested in Node.
const RENDER_SCALES = [1, 0.85, 0.72, 0.6, 0.5];
function makeScaler() {
  const S = { i: 0, buf: new Float32Array(60), n: 0, fast: 0, sorted: new Float32Array(60) };
  S.scale = () => RENDER_SCALES[S.i];
  S.reset = () => { S.n = 0; S.fast = 0; };
  // dtMs: time since the last frame. Returns true when the scale changed.
  S.push = (dtMs) => {
    if (!(dtMs > 0) || dtMs > 250) { S.n = 0; return false; } // hidden tab, a load, a long hitch: start the window again
    S.buf[S.n++] = dtMs;
    if (S.n < S.buf.length) return false;
    S.n = 0;
    S.sorted.set(S.buf); S.sorted.sort();
    const med = S.sorted[S.sorted.length >> 1];
    if (med > 19 && S.i < RENDER_SCALES.length - 1) { S.i++; S.fast = 0; return true; }
    if (med < 12.5) { if (++S.fast >= 3 && S.i > 0) { S.i--; S.fast = 0; return true; } } else S.fast = 0;
    return false;
  };
  return S;
}

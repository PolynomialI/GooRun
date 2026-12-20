'use strict';
// Fixed-step driver. The browser calls this once per animation frame with the frame's dt;
// tests call it with simulated frame rates. Returns the interpolation fraction for rendering.
const MAX_STEPS_PER_FRAME = 12;

function runFixed(state, frameDt, stepFn) {
  state.acc = (state.acc || 0) + Math.min(frameDt, 0.25);
  let n = 0;
  while (state.acc >= STEP && n < MAX_STEPS_PER_FRAME) {
    stepFn();
    state.acc -= STEP;
    n++;
  }
  if (n === MAX_STEPS_PER_FRAME) state.acc = 0; // fell behind badly: drop the backlog, don't spiral
  return state.acc / STEP;
}

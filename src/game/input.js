'use strict';
// Keyboard input (touch is added in the touch module). Produces {steer, jump, duck} for the sim.

function makeInput(target) {
  const keys = new Set();
  const I = {
    keys, touch: { left: false, right: false, jump: false, duck: false },
    onPause: null, onAny: null, enabled: true,
    state: { steer: 0, jump: false, duck: false },
    read() {
      const k = keys, t = I.touch;
      const left = k.has('KeyA') || k.has('ArrowLeft') || t.left;
      const right = k.has('KeyD') || k.has('ArrowRight') || t.right;
      I.state.steer = (right ? 1 : 0) - (left ? 1 : 0);
      I.state.jump = k.has('Space') || k.has('KeyW') || k.has('ArrowUp') || t.jump;
      I.state.duck = k.has('KeyS') || k.has('ArrowDown') || t.duck;
      return I.state;
    },
    clear() { keys.clear(); Object.keys(I.touch).forEach((n) => { I.touch[n] = false; }); },
  };
  const GAME_KEYS = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);
  target.addEventListener('keydown', (e) => {
    if (!I.enabled) { if (GAME_KEYS.has(e.code)) e.preventDefault(); return; }
    if (I.onAny) I.onAny();
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat && I.onPause) I.onPause(); e.preventDefault(); return; }
    if (GAME_KEYS.has(e.code)) { keys.add(e.code); e.preventDefault(); }
  });
  target.addEventListener('keyup', (e) => { keys.delete(e.code); });
  window.addEventListener('blur', () => I.clear());
  // the page must never scroll under the game (portal rule): wheel and touch-move do nothing
  window.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  return I;
}

'use strict';
// Touch controls (brief: phone held sideways). Left thumb: one pad with left and right halves, so the
// thumb can roll from one to the other without lifting. Right thumb: a big jump button; duck shows
// only for Penguin (PLAN F14). The buttons appear once the screen is touched (or on a touch-first
// device) and hide again when a key is pressed, so keyboard players never see them.
// Each finger is tracked by its pointer id; any finger on a half holds that direction.

const TOUCH_CSS = `
#ui .touch { display: none; }
#ui.touchy .touch { display: block; }
#ui .tz-l { position: absolute; left: calc(.45em + env(safe-area-inset-left)); bottom: .45em; display: flex; gap: .5em; padding: .4em; margin: -.4em; pointer-events: auto; font-size: var(--s); touch-action: none; }
#ui .tz-r { position: absolute; right: calc(.45em + env(safe-area-inset-right)); bottom: .45em; display: flex; align-items: flex-end; gap: .55em; font-size: var(--s); }
#ui .tb { width: 3.9em; height: 3.9em; border-radius: 50%; box-sizing: border-box; display: flex; align-items: center; justify-content: center;
  background: rgba(255,255,255,.15); border: .12em solid rgba(255,255,255,.5); color: rgba(255,255,255,.92);
  box-shadow: 0 .15em .5em rgba(40,10,40,.22); transition: transform .06s, background .06s; touch-action: none; }
#ui .tb .ic { width: 1.7em; height: 1.7em; filter: drop-shadow(0 .06em .06em rgba(60,10,50,.45)); }
#ui .tb.on { background: rgba(255,255,255,.58); border-color: #fff; color: #e2558f; transform: scale(.9); }
#ui .tb.jump, #ui .tb.duck { pointer-events: auto; }
#ui .tb.jump { width: 5.3em; height: 5.3em; }
#ui .tb.jump .ic { width: 2.3em; height: 2.3em; }
#ui .tb.duck { display: none; width: 3.5em; height: 3.5em; }
#ui .touch.peng .tb.duck { display: flex; }
@media (max-height: 460px) { #ui .tz-l, #ui .tz-r { bottom: .3em; } }
`;

function makeTouch(input, ui) {
  const st = document.createElement('style'); st.textContent = TOUCH_CSS; document.head.appendChild(st);
  const box = document.createElement('div'); box.className = 'touch';
  box.innerHTML = `<div class="tz-l"><div class="tb" data-t="left">${icon('left')}</div><div class="tb" data-t="right">${icon('right')}</div></div>
    <div class="tz-r"><div class="tb duck" data-t="duck">${icon('down')}</div><div class="tb jump" data-t="jump">${icon('up')}</div></div>`;
  ui.screens.hud.appendChild(box);
  const T = { box, fingers: new Map() };
  const el = (n) => box.querySelector(`[data-t=${n}]`);
  const pad = box.querySelector('.tz-l'), L = el('left'), Rb = el('right');

  function refresh() {
    let left = false, right = false, jump = false, duck = false;
    for (const f of T.fingers.values()) { if (f === 'left') left = true; else if (f === 'right') right = true; else if (f === 'jump') jump = true; else if (f === 'duck') duck = true; }
    Object.assign(input.touch, { left, right, jump, duck });
    L.classList.toggle('on', left); Rb.classList.toggle('on', right);
    el('jump').classList.toggle('on', jump); el('duck').classList.toggle('on', duck);
  }
  // which half of the pad a finger is over: split at the gap between the two buttons
  const sideAt = (x) => { const a = L.getBoundingClientRect(), b = Rb.getBoundingClientRect(); return x < (a.right + b.left) / 2 ? 'left' : 'right'; };
  const grab = (e, what) => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ } T.fingers.set(e.pointerId, what); refresh(); };
  const lift = (e) => { if (T.fingers.delete(e.pointerId)) refresh(); };
  pad.addEventListener('pointerdown', (e) => grab(e, sideAt(e.clientX)));
  pad.addEventListener('pointermove', (e) => { if (T.fingers.has(e.pointerId)) { T.fingers.set(e.pointerId, sideAt(e.clientX)); refresh(); } });
  for (const n of ['jump', 'duck']) el(n).addEventListener('pointerdown', (e) => grab(e, n));
  for (const t of [pad, el('jump'), el('duck')]) for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) t.addEventListener(ev, lift);
  box.addEventListener('contextmenu', (e) => e.preventDefault());

  T.reset = () => { T.fingers.clear(); refresh(); };
  T.setBlob = (name) => box.classList.toggle('peng', name === 'penguin');
  T.show = (on) => { ui.root.classList.toggle('touchy', on); if (!on) T.reset(); };
  // a touch shows the buttons, a key press hides them
  window.addEventListener('touchstart', () => T.show(true), { capture: true, passive: true });
  window.addEventListener('keydown', (e) => { if (!e.repeat) T.show(false); }, { capture: true });
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) T.show(true);
  return T;
}

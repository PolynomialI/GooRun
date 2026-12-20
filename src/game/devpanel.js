'use strict';
// Dev-only tuning panel: open the game with ?tune. Sliders change values live; "Copy" puts the
// changed values on the clipboard as JSON. Nothing here runs unless ?tune is in the address.

const DEV_SLIDERS = [
  ['TUNE', 'gravUp', 10, 50, 0.5], ['TUNE', 'gravDown', 10, 70, 0.5], ['TUNE', 'jumpH', 0.6, 2.0, 0.05],
  ['TUNE', 'shortHopCut', 0.1, 1, 0.05], ['TUNE', 'coyote', 0, 0.25, 0.01], ['TUNE', 'buffer', 0, 0.25, 0.01],
  ['TUNE', 'steerMax', 3, 10, 0.1], ['TUNE', 'steerAccel', 10, 150, 1], ['TUNE', 'airAccel', 5, 120, 1],
  ['TUNE', 'squashK', 80, 700, 10], ['TUNE', 'squashZ', 0.05, 1, 0.01], ['TUNE', 'squashImpulse', 0.2, 2.5, 0.05],
  ['TUNE', 'stretchPer', 0, 0.05, 0.001], ['TUNE', 'leanPer', 0, 0.15, 0.005],
  ['CAM', 'rollK', 50, 1500, 10], ['CAM', 'dist', 2.5, 7, 0.1], ['CAM', 'height', 0.8, 3, 0.05],
  ['CAM', 'lookAhead', 0, 6, 0.1], ['CAM', 'vertFollow', 0, 1, 0.05], ['CAM', 'fov', 45, 90, 1],
];

function devPanelInit() {
  if (!/[?&]tune\b/.test(location.search)) return;
  const tables = { TUNE, CAM };
  const start = {};
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;right:8px;top:8px;z-index:99;background:rgba(30,16,36,.86);color:#fff;font:11px system-ui;padding:8px;border-radius:10px;max-height:94vh;overflow:auto;width:230px';
  for (const [t, k, lo, hi, st] of DEV_SLIDERS) {
    start[t + '.' + k] = tables[t][k];
    const row = document.createElement('label');
    row.style.cssText = 'display:grid;grid-template-columns:86px 1fr 40px;gap:4px;align-items:center;margin:2px 0';
    const val = document.createElement('span');
    const inp = document.createElement('input');
    inp.type = 'range'; inp.min = lo; inp.max = hi; inp.step = st; inp.value = tables[t][k];
    val.textContent = (+inp.value).toFixed(3).replace(/\.?0+$/, '');
    inp.oninput = () => { tables[t][k] = +inp.value; val.textContent = (+inp.value).toFixed(3).replace(/\.?0+$/, ''); };
    inp.onkeydown = (e) => e.stopPropagation();
    row.append(Object.assign(document.createElement('span'), { textContent: k }), inp, val);
    box.append(row);
  }
  const copy = document.createElement('button');
  copy.textContent = 'Copy';
  copy.onclick = () => {
    const out = {};
    for (const [t, k] of DEV_SLIDERS) if (tables[t][k] !== start[t + '.' + k]) out[t + '.' + k] = tables[t][k];
    navigator.clipboard && navigator.clipboard.writeText(JSON.stringify(out));
    copy.textContent = 'Copied';
  };
  box.append(copy);
  document.body.append(box);
}

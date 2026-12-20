'use strict';
// Dev-only level editing loop: open the game with ?live from tools/serve.mjs. Saving the level file
// reloads it in place (you go back to the checkpoint behind you), and parse or validator problems
// show in a corner box with line numbers. Nothing here runs without ?live.

function devLiveInit() {
  if (!/[?&]live\b/.test(location.search) || typeof EventSource === 'undefined') return;
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;max-width:60vw;margin:0;padding:6px 8px;border-radius:8px;font:12px ui-monospace,monospace;background:rgba(30,16,36,.88);color:#ffd3e2;white-space:pre-wrap;display:none';
  document.body.appendChild(box);
  const show = (lines) => { box.textContent = lines.join('\n'); box.style.display = lines.length ? 'block' : 'none'; };
  const check = (lv) => {
    const v = validateLevel(lv, /^w\d\//.test(lv.name));
    show([...v.errors.map((e) => (e.line ? `line ${e.line}: ` : '') + e.msg), ...v.warnings.map((e) => 'warn ' + (e.line ? `line ${e.line}: ` : '') + e.msg)]);
  };
  if (GAME.play) check(GAME.play.level);
  const es = new EventSource('/__watch');
  es.onmessage = async (m) => {
    const play = GAME.play;
    if (!play || m.data !== play.level.name) return;
    try {
      const text = await levelText(play.level.name);
      const lv = parseLevel(text, play.level.name);
      const row = Math.floor(play.sim.p.z / ROW_LEN);
      let cp = 0;
      lv.checkpoints.forEach((c, i) => { if (c.row <= row) cp = i + 1; });
      GAME.play = makePlay(GAME.R, lv, play.charName);
      GAME.play.sim.checkpoint = cp;
      spawnAt(GAME.play.sim, cp);
      GAME.play.cur = snapOf(GAME.play.sim); GAME.play.prev = snapOf(GAME.play.sim);
      GAME.play.snap = true;
      check(lv);
    } catch (e) {
      show([String(e.message || e)]);
    }
  };
}

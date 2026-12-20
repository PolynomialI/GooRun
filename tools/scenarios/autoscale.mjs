// "Auto" quality: the page's frame loop lowers the render scale when frames are slow and raises it
// again when they are fast. Headless Chromium's frame clock says nothing about GPU cost (it issues a
// few frames a second on its own clock), so whole frames are run on a made-up clock instead:
// 40 ms apart (25 fps, a GPU that can't keep up), then 8 ms apart (a fast one).
export default {
  sizes: [[1100, 720]],
  query: 'level=w1/1',
  async run(A) {
    const st = () => A.eval(() => ({ scale: GAME.scaler.scale(), w: GAME.R.canvas.width, h: GAME.R.canvas.height }));
    await A.eval(() => { GAME.save.settings.quality = 'auto'; GAME.scaler.reset(); });
    const log = [];
    for (let k = 0; k < 6; k++) { await A.eval(() => window.__goo.frames(60, 40)); log.push(['25 fps', await st()]); }
    for (let k = 0; k < 15; k++) { await A.eval(() => window.__goo.frames(60, 8)); log.push(['125 fps', await st()]); }
    for (const [f, s] of log) A.log(`${f}: scale ${s.scale}, canvas ${s.w}x${s.h}`);
    const low = log.slice(0, 6).map((x) => x[1].scale), high = log[log.length - 1][1];
    if (!(low[1] < 1 && low[5] === 0.5)) throw new Error('slow frames did not step the scale down to 0.5');
    if (high.scale !== 1 || high.w !== 1100) throw new Error('fast frames did not bring the scale back to 1');
    // fixed settings ignore it
    await A.eval(() => { GAME.save.settings.quality = 'high'; GAME.applySettings(); window.__goo.frames(70, 40); });
    const fixed = await st();
    A.log(`quality high, 25 fps: canvas ${fixed.w}x${fixed.h}`);
    if (fixed.w !== 1100) throw new Error('"high" should not scale');
  },
};

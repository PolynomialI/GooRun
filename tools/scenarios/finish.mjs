// The finish portal on the way in and the burst after it, following w1/1's recorded path.
import fs from 'node:fs';
const path = JSON.parse(fs.readFileSync(new URL('../../levels/paths/w1_1.goob.json', import.meta.url), 'utf8'));
export default {
  sizes: [[1100, 720], [640, 360]],
  query: 'level=w1/1',
  async run(A) {
    await A.eval((s) => window.__goo.loadPath(s), path.goldsActions || path.actions);
    const go = (expr) => A.eval((e) => window.__goo.pathUntil(e, 90), expr);
    const fr = await A.eval(() => GAME.play.sim.level.finishRow);
    for (const d of [14, 6, 2]) {
      await go(`s.z > ${(fr - d) * 1.6}`);
      await A.shot('fin_ahead_' + d);
    }
    await go('s.finished');
    for (const [i, dt] of [[1, 0.1], [2, 0.25], [3, 0.45]]) {
      await A.adv(dt, 'path');
      await A.shot('fin_burst_' + i);
    }
  },
};

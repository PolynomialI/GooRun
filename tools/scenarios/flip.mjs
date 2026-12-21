// The blob's roll through the air: replays a level's bot path to its first jump after z 30 and
// photographs it every 0.12 s until it lands, from the chase camera and from the side.
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url).pathname;
const NAME = process.env.LEVEL || 'w1/1';
export default {
  sizes: [[1100, 720]],
  async run(A) {
    const actions = JSON.parse(fs.readFileSync(ROOT + `levels/paths/${NAME.replace('/', '_')}.goob.json`, 'utf8')).actions;
    await A.eval((n) => GAME.startLevel(n, 'goob'), NAME);
    await A.eval((x) => window.__goo.loadPath(x), actions);
    await A.eval(() => window.__goo.pathUntil('s.z > 30 && !s.grounded && s.vh > 0', 4000));
    for (let i = 0; i < 9; i++) {
      await A.shot(`flip_${i}`);
      await A.adv(0.12, 'path');
    }
    if (process.env.SIDE) {
      await A.eval(() => window.__goo.pathUntil('s.z > 60 && !s.grounded && s.vh > 0', 4000));
      await A.eval(() => window.__goo.camOverride([3.6, 0.5, 0.3, 45, -0.1]));
      for (let i = 0; i < 9; i++) { await A.shot(`side_${i}`); await A.adv(0.12, 'path'); }
    }
  },
};

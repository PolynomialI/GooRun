// World 1 level 1: the teaching moments, following the bot's recorded path.
import fs from 'node:fs';
const path = JSON.parse(fs.readFileSync(new URL('../../levels/paths/w1_1.goob.json', import.meta.url), 'utf8'));
const R = 1.6;
export default {
  sizes: [[1100, 720], [640, 360]],
  query: 'level=w1/1',
  async run(A) {
    const small = A.size[0] < 1000;
    await A.eval((s) => window.__goo.loadPath(s), path.goldsActions || path.actions);
    const go = (expr) => A.eval((e) => window.__goo.pathUntil(e, 60), expr);
    await go('s.t > 0.4');
    await A.shot('l1_01_start');
    await go(`s.z > 24 * ${R}`);
    await A.shot('l1_02_steer_hint');
    await go(`s.z > 31 * ${R}`);
    await A.shot('l1_03_hole');
    if (!small) {
      await go(`s.z > 60 * ${R}`);
      await A.shot('l1_04_jump_hint');
    }
    await go(`s.z > 66.5 * ${R}`);
    await A.shot('l1_05_jump_air');
    if (!small) {
      await go(`s.z > 120 * ${R}`);
      await A.shot('l1_06_slalom');
      await go(`s.z > 141 * ${R}`);
      await A.shot('l1_07_wall_hint');
    }
    await go(`s.z > 150 * ${R}`);
    await A.shot('l1_08_right_wall');
    if (!small) {
      await go(`s.z > 157 * ${R}`);
      await A.shot('l1_09_ceiling_gold');
      await go(`s.z > 268 * ${R}`);
      await A.shot('l1_10_bridge');
      await go('s.finished');
      await A.adv(0.2, 'path');
      await A.shot('l1_11_finish');
    }
    const st = await A.state();
    A.log(`falls ${st.falls}, finished ${st.finished}, golds ${await A.eval(() => GAME.play.sim.golds)}`);
  },
};

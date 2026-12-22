// Milestone 3: every piece on screen, from the chase camera and from close views.
// (Dec 22: follows the bot's solved path; the old autopilot fell 43 times under the hole rule)
import fs from 'node:fs';
const path = JSON.parse(fs.readFileSync(new URL('../../levels/paths/dev_pieces.goob.json', import.meta.url), 'utf8'));
const F = 1 / 60;
export default {
  sizes: [[1100, 720], [640, 360]],
  query: 'level=dev/pieces',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    const small = A.size[0] < 1000;
    const until = (expr) => A.eval((e) => window.__goo.pathUntil(e, 40), expr);
    await A.eval((s) => window.__goo.loadPath(s), path.actions);
    await A.adv(0.3, S());
    await A.shot('pc_01_start');
    if (!small) {
      await until('s.z > 3.3 * 1.6');
      await A.shot('pc_01b_hints');
    }
    await until('s.z > 9 * 1.6');
    await A.shot('pc_02_pad_speed_slow');
    if (small) return;
    await until('s.z > 17 * 1.6');
    await A.shot('pc_03_drops_ice_conv');
    await until('s.z > 30 * 1.6');
    await A.shot('pc_04_crumble_beat');
    await until('s.z > 44 * 1.6');
    await A.shot('pc_05_beat_mover');
    await until('s.z > 52 * 1.6');
    await A.shot('pc_06_bar_gate');
    await until('s.z > 62 * 1.6');
    await A.shot('pc_07_morph');
    A.log('falls ' + (await A.state()).falls);
    await until('s.z > 86 * 1.6');
    await A.shot('pc_08_finish_ahead');
    await until('s.finished');
    await A.adv(0.15, 'path');
    await A.shot('pc_09_finish_burst');
    // close-ups of the items: restart and look from the side
    await A.eval(() => window.__goo.start('dev/pieces'));
    await A.eval((s) => window.__goo.loadPath(s), path.actions);
    await until('s.z > 10 * 1.6');
    // floor is at y = -2.05 in the square tunnel; look along the centre lane at the drops
    await A.eval(() => window.__goo.camFree([1.3, -0.9, 3.0, 0, -1.5, 8.5, 46]));
    await A.shot('pc_10_items_close');
    await until('s.z > 19.5 * 1.6');
    await A.eval(() => window.__goo.camFree([1.2, -0.8, 3.0, 0, -1.1, 6.5, 46]));
    await A.shot('pc_10b_ring_close');
    await until('s.z > 50 * 1.6');
    await A.eval(() => window.__goo.camFree([1.5, -0.5, 3.0, 0, -1.4, 9.0, 46]));
    await A.shot('pc_11_bar_gate_close');
    await A.eval(() => window.__goo.camFree(null));
    A.log('stats ' + JSON.stringify(await A.stats()));
  },
};

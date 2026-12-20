// Milestone 2 gate evidence: 8 frames at 1100x720 (6 required) and 3 at 640x360.
const F = 1 / 60;
const STEPS = [
  ['tunnel', 0.6], ['bridge_sky', 0], ['jump_shadow', 0], ['landing', 0], ['checkpoint', 0], ['boost_streak', 0], ['wall_roll', 0], ['thumbnail', 0],
];
void STEPS;
export default {
  sizes: [[1100, 720], [640, 360]],
  query: 'level=dev/art',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    const small = A.size[0] < 1000;
    const until = async (fn, inp, max = 900) => { let st; for (let i = 0; i < max; i++) { st = await A.state(); if (fn(st)) return st; await A.adv(F, S(inp)); } return st; };
    await A.adv(0.6, S());
    await A.shot('m2_01_tunnel');
    await until((s) => s.z > 36 * 1.6);
    await A.shot('m2_02_bridge_sky');
    await A.adv(F * 18, S({ jump: true }));
    if (!small) await A.shot('m2_03_jump_shadow');
    await until((s) => s.grounded, { jump: true });
    await A.adv(F * 3, S());
    await A.shot('m2_04_landing');
    if (small) return;
    await until((s) => s.z > 64 * 1.6 - 8);
    await A.shot('m2_05_checkpoint');
    await until((s) => s.z > 74 * 1.6);
    await A.eval(() => window.__goo.set({ boost: 1 }));
    await A.adv(0.35, S());
    await A.shot('m2_06_boost_streak');
    await until((s) => s.c >= 3, { steer: 1 }, 80);
    await A.adv(F * 4, S({ steer: 1 }));
    await A.shot('m2_07_wall_roll');
    // thumbnail: back to the bridge on a fresh run, close camera at a jump peak
    await A.eval(() => window.__goo.start('dev/art'));
    await until((s) => s.z > 38 * 1.6);
    await A.adv(F * 20, S({ jump: true }));
    await A.eval(() => window.__goo.camOverride([-1.9, 0.45, -2.3, 56]));
    await A.shot('m2_08_thumbnail');
    await A.eval(() => window.__goo.camOverride(null));
    A.log('stats ' + JSON.stringify(await A.stats()));
  },
};

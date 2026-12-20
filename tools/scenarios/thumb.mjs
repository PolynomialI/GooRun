// Thumbnail candidates: a backlit jump on the bridge facing the sunset, and a front close-up.
const F = 1 / 60;
export default {
  sizes: [[1100, 720], [640, 360]],
  query: 'level=dev/art',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    let st;
    for (let i = 0; i < 600; i++) { st = await A.state(); if (st.z > 38 * 1.6) break; await A.adv(F, S()); }
    await A.adv(F * 20, S({ jump: true }));
    await A.shot('thumb_01_game_jump');
    await A.eval(() => window.__goo.camOverride([-1.1, 0.5, -2.6, 50]));
    await A.shot('thumb_02_close_jump');
    await A.eval(() => window.__goo.camOverride([1.3, 0.35, 2.4, 42]));
    await A.shot('thumb_03_face');
    await A.eval(() => window.__goo.camOverride(null));
  },
};

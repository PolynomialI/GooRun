// Checkpoint membrane before and after passing.
const F = 1 / 60;
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/art',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    let st;
    for (let i = 0; i < 600; i++) { st = await A.state(); if (st.z > 64 * 1.6 - 9) break; await A.adv(F, S()); }
    await A.shot('cp_01_ahead');
    for (let i = 0; i < 200; i++) { st = await A.state(); if (st.checkpoint >= 1) break; await A.adv(F, S()); }
    await A.adv(F * 3, S());
    await A.shot('cp_02_splat');
    await A.adv(F * 12, S());
    await A.shot('cp_03_after');
  },
};

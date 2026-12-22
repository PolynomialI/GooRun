// A fall and the respawn after it: w1/1 run straight ahead with no steering until it drops through a hole.
export default {
  sizes: [[1100, 720], [640, 360]],
  query: 'level=w1/1',
  async run(A) {
    const S = { steer: 0, jump: false, duck: false };
    let st, k = 0;
    for (let i = 0; i < 600; i++) { await A.adv(1 / 30, S); st = await A.state(); if (st.falls > 0 || st.h < -0.6) break; }
    A.log(`falling at z ${st.z.toFixed(1)}`);
    for (const dt of [0.05, 0.25, 0.4, 0.4, 0.05, 0.08, 0.1, 0.3]) { await A.adv(dt, S); await A.shot('fall_' + (++k)); }
    st = await A.state();
    A.log(`falls ${st.falls}`);
  },
};

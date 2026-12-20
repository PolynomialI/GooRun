// Cloud motion check: same camera, sky time +20 s.
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/art',
  async run(A) {
    const S = { steer: 0, jump: false, duck: false };
    let st;
    for (let i = 0; i < 600; i++) { st = await A.state(); if (st.z > 40 * 1.6) break; await A.adv(1 / 60, S); }
    await A.shot('sky_t0');
    await A.eval(() => window.__goo.addSkyTime(20));
    await A.shot('sky_t20');
  },
};

// The first second of a level: the camera's opening swoop down behind the blob.
export default {
  sizes: [[1100, 720], [640, 360]],
  query: 'level=w1/1',
  async run(A) {
    const S = { steer: 0, jump: false, duck: false };
    let k = 0;
    for (const dt of [0.03, 0.3, 0.35, 0.5]) { await A.adv(dt, S); await A.shot('intro_' + (++k)); }
  },
};

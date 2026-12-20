// Velocity stretch comparison: take-off frame with three stretch rates.
const F = 1 / 60;
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/m1shots',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    for (const k of [0.010, 0.018, 0.028]) {
      await A.eval(([v]) => window.__goo.tune('stretchPer', v), [k]);
      await A.eval(() => window.__goo.start('dev/m1shots'));
      await A.adv(0.5, S());
      await A.shot(`stretch_${k}_run`);
      await A.adv(F * 3, S({ jump: true }));
      await A.shot(`stretch_${k}_takeoff`);
    }
  },
};

const F = 1 / 60;
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/art',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    await A.adv(0.3, S());
    await A.eval(() => window.__goo.set({ boost: 1 }));
    await A.adv(0.4, S());
    await A.shot('boost_a');
    await A.adv(0.3, S({ steer: 1 }));
    await A.shot('boost_b');
  },
};

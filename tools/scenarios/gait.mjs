// The run cycle and a jump as a strip of side views (CH= picks the blob).
export default {
  sizes: [[1100, 720]],
  query: '',
  async run(A) {
    const ch = process.env.CH || 'goob';
    await A.eval(([n, c]) => window.__goo.start(n, c), ['dev/m1shots', ch]);
    await A.eval(() => GAME.ui.show(null));
    await A.adv(0.5, null);
    for (let i = 0; i < 4; i++) {
      await A.adv(0.055, null);
      await A.eval(() => window.__goo.camOverride([-1.45, 0.25, 0.0, 72]));
      await A.shot(`gait_${ch}_run${i}`);
    }
    for (let i = 0; i < 4; i++) {
      await A.adv(i ? 0.14 : 0.06, { steer: 0, jump: true, duck: false });
      await A.eval(() => window.__goo.camOverride([-1.45, 0.25, 0.0, 78]));
      await A.shot(`gait_${ch}_jump${i}`);
    }
  },
};

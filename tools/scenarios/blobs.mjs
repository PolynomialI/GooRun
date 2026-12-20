// Every blob: front close-up, three-quarter view, and the chase camera.
const CHARS = (process.env.CHARS || 'goob,frog,fox,puffer,octopus,penguin,bat,snail').split(',');
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/m1shots',
  async run(A) {
    for (const ch of CHARS) {
      await A.eval(([n, c]) => window.__goo.start(n, c), ['dev/m1shots', ch]);
      await A.adv(0.7, null);
      await A.eval(() => window.__goo.camOverride([0.0, 0.35, 3.1, 38]));
      await A.shot(`blob_${ch}_front`);
      await A.eval(() => window.__goo.camOverride([-2.2, 0.6, -1.6, 40]));
      await A.shot(`blob_${ch}_side`);
      await A.eval(() => window.__goo.camOverride(null));
      await A.adv(1 / 60, null);
      await A.shot(`blob_${ch}_chase`);
      // mid-leap, side view: arms up, legs apart
      await A.adv(0.22, { steer: 0, jump: true, duck: false });
      await A.eval(() => window.__goo.camOverride([-2.6, 0.3, 0.6, 40]));
      await A.shot(`blob_${ch}_air`);
      await A.eval(() => window.__goo.camOverride(null));
    }
  },
};

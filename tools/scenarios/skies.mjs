// Milestone 5: every world's sky and tiles on the same art test level (dev/art), three views each:
// inside the tunnel, out on the bridge, and a close thumbnail-style view at a jump peak.
// WORLDS=2,3 limits the worlds; TIME=0.2 sets the sky time (default 0.5).
const F = 1 / 60;
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/art',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    const until = async (fn, inp, max = 900) => { let st; for (let i = 0; i < max; i++) { st = await A.state(); if (fn(st)) return st; await A.adv(F, S(inp)); } return st; };
    const worlds = (process.env.WORLDS || '1,2,3,4,5').split(',').map(Number);
    const time = process.env.TIME != null ? +process.env.TIME : 0.5;
    for (const w of worlds) {
      const set = () => A.eval(([n, t]) => { GAME.R.world = worldLook(n, { time: t }); GAME.R.clouds = 0.45; }, [w, time]);
      await A.eval(() => window.__goo.start('dev/art')); await set();
      await A.adv(0.6, S());
      await A.shot(`sky_w${w}_1_tunnel`);
      await until((s) => s.z > 40 * 1.6);
      await A.adv(0.5, S());
      await A.shot(`sky_w${w}_2_bridge`);
      await A.eval(() => window.__goo.start('dev/art')); await set();
      await until((s) => s.z > 38 * 1.6);
      await A.adv(F * 20, S({ jump: true }));
      await A.eval(() => window.__goo.camOverride([-1.9, 0.45, -2.3, 56]));
      await A.shot(`sky_w${w}_3_thumb`);
      if (w === 5) {
        // catch a lightning flash: move the sky clock into the next flash window
        await A.eval(() => { const R = GAME.R, s = Math.floor(R.time / 6.5) + 1; R.time = s * 6.5 + hash01(s * 31 + 7) * 3.5 + 0.15; });
        await A.shot(`sky_w${w}_4_flash`);
      }
      await A.eval(() => window.__goo.camOverride(null));
    }
  },
};

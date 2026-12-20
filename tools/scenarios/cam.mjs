// Camera tuning comparison: apex of a jump with three vertical-follow settings, and look-ahead.
const F = 1 / 60;
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/feel',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    for (const vf of [0.3, 0.55, 0.8]) {
      await A.eval(([v]) => window.__goo.tune('vertFollow', v), [vf]);
      await A.eval(() => window.__goo.start('dev/feel'));
      await A.eval(() => window.__goo.manual(true));
      await A.adv(0.9, S());
      await A.adv(F * 18, S({ jump: true }));
      const st = await A.state();
      await A.shot(`cam_vert${String(vf).replace('.', '')}`);
      A.log(`vertFollow ${vf}: h=${st.h.toFixed(2)}`);
    }
    await A.eval(() => window.__goo.tune('vertFollow', 0.55));
    for (const [dist, height] of [[3.6, 1.3], [4.2, 1.55], [5.0, 1.9]]) {
      await A.eval(([d, h]) => { window.__goo.tune('dist', d); window.__goo.tune('height', h); }, [dist, height]);
      await A.eval(() => window.__goo.start('dev/feel'));
      await A.adv(0.9, S());
      await A.shot(`cam_dist${dist}`);
    }
  },
};

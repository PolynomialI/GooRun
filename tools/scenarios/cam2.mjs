// Camera pitch comparison: ground and jump apex for three rigs.
const F = 1 / 60;
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/feel',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    for (const [h, lu, la, d] of [[1.55, 0.55, 3.5, 4.2], [1.8, 0.2, 3.0, 4.4], [2.0, 0.0, 2.5, 4.6]]) {
      await A.eval(([h, lu, la, d]) => { const g = window.__goo; g.tune('height', h); g.tune('lookUp', lu); g.tune('lookAhead', la); g.tune('dist', d); }, [h, lu, la, d]);
      await A.eval(() => window.__goo.start('dev/feel'));
      await A.adv(0.9, S());
      await A.shot(`cam2_${h}_ground`);
      await A.adv(F * 20, S({ jump: true }));
      await A.shot(`cam2_${h}_apex`);
    }
  },
};

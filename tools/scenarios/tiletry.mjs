// Try tile colours for one world on the art level: TRY="#hex,#hex,..." WORLD=n (dev helper)
const F = 1 / 60;
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/art',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    const w = +(process.env.WORLD || 2);
    const tries = (process.env.TRY || '').split(',').filter(Boolean);
    for (let i = 0; i < tries.length; i++) {
      const [base, acc, seam] = tries[i].split('/');
      await A.eval(() => window.__goo.start('dev/art'));
      await A.eval(([n, b, a, s]) => {
        const h = (x) => { const v = parseInt(x.replace('#', ''), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
        GAME.R.world = worldLook(n, { time: 0.5 }); GAME.R.clouds = 0.45;
        GAME.R.world.tileBase = h(b); if (a) GAME.R.world.tileAccent = h(a); if (s) GAME.R.world.tileSeam = h(s);
      }, [w, base, acc, seam]);
      await A.adv(0.6, S());
      await A.shot(`try_${i}`);
    }
  },
};

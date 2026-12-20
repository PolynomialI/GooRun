// One look at every World 1 level: two moments on the bot's golds path, plus the finish.
import fs from 'node:fs';
const R = 1.6;
const W1SPOTS = { 1: [0.33, 0.55], 2: [0.12, 0.6], 3: [0.18, 0.62], 4: [0.2, 0.42], 5: [0.17, 0.66], 6: [0.2, 0.42], 7: [0.27, 0.5], 8: [0.4, 0.7] };
// WORLD=2 replays another world (shots at 30% and 65% of each level)
const WORLD = +(process.env.WORLD || 1);
const SPOTS = WORLD === 1 ? W1SPOTS : Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, [0.3, 0.65]]));
export default {
  sizes: [[1100, 720], [640, 360]],
  query: `level=w${WORLD}/1`,
  async run(A) {
    const small = A.size[0] < 1000;
    const only = (process.env.W1 || '1,2,3,4,5,6,7,8').split(',').map(Number);
    for (const n of only) {
      const j = JSON.parse(fs.readFileSync(new URL(`../../levels/paths/w${WORLD}_${n}.goob.json`, import.meta.url), 'utf8'));
      await A.eval((name) => window.__goo.start(name), `w${WORLD}/${n}`);
      await A.eval((s) => window.__goo.loadPath(s), j.goldsActions || j.actions);
      const fin = await A.eval(() => GAME.play.level.finishRow);
      const spots = small ? [SPOTS[n][1]] : SPOTS[n];
      for (let k = 0; k < spots.length; k++) {
        await A.eval((e) => window.__goo.pathUntil(e, 120), `s.z > ${(fin * spots[k]).toFixed(1)} * ${R}`);
        await A.shot(`w${WORLD}_${n}_${k + 1}`);
      }
      if (!small) {
        await A.eval((e) => window.__goo.pathUntil(e, 120), 's.finished');
        const st = await A.eval(() => ({ falls: GAME.play.sim.falls, golds: GAME.play.sim.golds, drops: GAME.play.sim.drops, t: GAME.play.sim.finishTime }));
        A.log(`w${WORLD}/${n}: finished in ${st.t.toFixed(1)} s, falls ${st.falls}, golds ${st.golds}, drops ${st.drops}`);
      }
    }
    A.log('stats ' + JSON.stringify(await A.stats()));
  },
};

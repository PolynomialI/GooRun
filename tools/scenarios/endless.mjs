// Milestone 5: endless mode in the page. Seed 1 replays its proven bot path; shots as the sky
// moves through the worlds; then a fall ends the run and the endless results show.
import fs from 'node:fs';
const P1 = JSON.parse(fs.readFileSync(new URL('../../levels/paths/endless_s1.goob.json', import.meta.url), 'utf8'));
export default {
  sizes: [[1100, 720], [640, 360]],
  query: '',
  async run(A) {
    const small = A.size[0] < 1000;
    // open endless: finish World 1 in the save
    await A.eval(() => { for (let n = 1; n <= 8; n++) recordRun(GAME.save, `w1/${n}`, { finished: true, golds: [true, false, false], drops: 20, time: 50, falls: 0 }); GAME.persist(); return GAME.goHome(); });
    await A.adv(0.5, null);
    await A.shot('en_01_home');
    await A.eval(() => startEndless(1));
    await A.eval((s) => window.__goo.loadPath(s), P1.actions);
    const marks = small ? [300] : [300, 900, 1700, 2300]; // the proven path ends at row 1500 (z 2400)
    for (let k = 0; k < marks.length; k++) {
      await A.eval((e) => window.__goo.pathUntil(e, 240), `s.z > ${marks[k]}`);
      await A.adv(0.01, 'path');
      const st = await A.eval(() => ({ world: GAME.endless.world, z: Math.floor(GAME.play.sim.p.z), v: GAME.play.sim.p.vz.toFixed(1), falls: GAME.play.sim.falls }));
      A.log(`at ${st.z}: world ${st.world}, speed ${st.v} u/s, falls ${st.falls}`);
      if (st.falls) throw new Error('the proven path fell in the page');
      await A.adv(3.2, 'path'); // whole frames (sky blend, HUD), still on the path
      await A.shot(`en_0${k + 2}_run`);
    }
    // a fall ends the run: steer off the floor into a gap
    await A.eval(() => { const s = GAME.play.sim; s.p.z += 0; });
    const fell = await A.eval(() => { for (let i = 0; i < 60 * 30 && !GAME.endless.ended; i++) window.__goo.advance(1 / 60, { steer: 1, jump: false, duck: false }); return GAME.endless.ended; });
    if (!fell) throw new Error('could not fall');
    await A.eval(() => { GAME.resultsAt = performance.now(); });
    await A.adv(0.1, null);
    await A.adv(0.5, null);
    const res = await A.eval(() => ({ mode: GAME.mode, best: GAME.save.endless.best, drops: GAME.save.endless.drops, total: totalDrops(GAME.save) }));
    A.log(`results: ${JSON.stringify(res)}`);
    if (res.mode !== 'results' || !(res.best > 0)) throw new Error('no endless results');
    await A.shot('en_09_results');
  },
};

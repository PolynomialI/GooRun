// Each blob's ability spot, replayed in the page with that blob: a shot in the middle of the
// spot, then the run to the finish, checking the page collects what the Node bot did.
import fs from 'node:fs';
const DIR = new URL('../../levels/paths/', import.meta.url);
export default {
  sizes: [[1100, 720]],
  query: 'level=w1/1',
  async run(A) {
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.spot.json')).sort();
    for (const f of files) {
      const j = JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8'));
      await A.eval(([n, c]) => window.__goo.start(n, c), [j.level, j.char]);
      await A.eval((s) => window.__goo.loadPath(s), j.actions);
      const mid = await A.eval((c) => { const its = GAME.play.level.items.filter((i) => i.spot === c); return (its[0].row + its[its.length - 1].row) / 2 * 1.6; }, j.char);
      await A.eval((e) => window.__goo.pathUntil(e, 120), `s.z > ${(mid - 1.2).toFixed(2)}`);
      await A.shot(`spot_${j.char}`);
      const ok = await A.eval(() => window.__goo.pathUntil('s.finished', 150));
      const got = await A.eval((c) => GAME.play.level.items.filter((i) => i.spot === c && GAME.play.sim.collected[i.id]).length, j.char);
      const falls = await A.eval(() => GAME.play.sim.falls);
      A.log(`${j.char} in ${j.level}: finished ${ok}, falls ${falls}, spot ${got}/${j.of} (Node bot ${j.got})`);
      if (!ok || falls || got !== j.got) throw new Error(`${j.char} replay differs in the page`);
    }
  },
};

// The crumble tile up close: replays a level's bot path to a few rows before its first crumble
// tile (LEVEL, default w1/4) and photographs it, then again as the blob crosses it.
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url).pathname;
const NAME = process.env.LEVEL || 'w1/4';
export default {
  sizes: [[1100, 720], [640, 360]],
  async run(A) {
    const actions = JSON.parse(fs.readFileSync(ROOT + `levels/paths/${NAME.replace('/', '_')}.goob.json`, 'utf8')).actions;
    await A.eval((n) => window.__goo.start(n), NAME);
    await A.eval((x) => window.__goo.loadPath(x), actions);
    const row = await A.eval(() => { const L = GAME.play.level; for (let r = 0; r < L.rows; r++) if (L.rowTiles[r].includes(TILE.CRUMBLE)) return r; return -1; });
    const first = row > 0 ? row : 30;
    await A.eval((z) => window.__goo.pathUntil(`s.z > ${z}`, 60), (first - 7) * 1.6);
    await A.shot('crumble_1_ahead');
    await A.eval((z) => window.__goo.pathUntil(`s.z > ${z}`, 60), (first + 1) * 1.6);
    await A.adv(0.3, 'path');
    await A.shot('crumble_2_after');
  },
};

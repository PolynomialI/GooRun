import fs from 'node:fs';
const path = JSON.parse(fs.readFileSync(new URL('../../levels/paths/w1_1.goob.json', import.meta.url), 'utf8'));
export default {
  sizes: [[1100, 720]],
  query: 'level=w1/1',
  async run(A) {
    await A.eval((s) => window.__goo.loadPath(s), path.goldsActions || path.actions);
    await A.eval((e) => window.__goo.pathUntil(e, 60), `s.z > ${(288 * 0.33).toFixed(1)} * 1.6`);
    const b = await A.eval(() => { const b = GAME.play.blobView, v = GAME.play.view; return { sy: b.sy, lean: b.lean, jigX: b.jigX, jigZ: b.jigZ, st: b.st, sd: [b.sdx, b.sdy, b.sdz], vl: v.vl, vh: v.vh, grounded: v.grounded, up: [b.ux, b.uy], n: [v.nx, v.ny] }; });
    A.log(JSON.stringify(b));
    await A.shot('probe');
  },
};

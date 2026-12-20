import fs from 'node:fs';
const path = JSON.parse(fs.readFileSync(new URL('../../levels/paths/w1_1.goob.json', import.meta.url), 'utf8'));
export default {
  sizes: [[1100, 720]],
  query: 'level=w1/1',
  async run(A) {
    await A.eval((s) => window.__goo.loadPath(s), path.goldsActions || path.actions);
    for (const z of [2, 10, 20, 24, 28, 31, 34]) {
      await A.eval((e) => window.__goo.pathUntil(e, 60), `s.z > ${z} * 1.6`);
      const s = await A.state();
      A.log(`row ${z}: c ${s.c} d ${s.d.toFixed(2)} h ${s.h.toFixed(2)} roll ${(s.roll * 57.3).toFixed(0)}`);
    }
  },
};

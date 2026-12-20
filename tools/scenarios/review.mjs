// Review shots: replays each level's proven bot path in the real page and photographs it from the
// chase camera at five points along the level, at both sizes. LEVELS=w1/1,w2/3 (default: all real
// levels; WORLD=n for one world). Contact sheets: python3 tools/sheet.py.
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url).pathname;
const all = JSON.parse(fs.readFileSync(ROOT + 'levels/manifest.json', 'utf8')).filter((n) => /^w\d\//.test(n));
const LEVELS = process.env.LEVELS ? process.env.LEVELS.split(',') : process.env.WORLD ? all.filter((n) => n.startsWith('w' + process.env.WORLD + '/')) : all;
const AT = (process.env.AT || '0.12,0.3,0.5,0.7,0.9').split(',').map(Number);
export default {
  sizes: process.env.SMALL ? [[640, 360]] : process.env.BIG ? [[1100, 720]] : [[1100, 720], [640, 360]],
  async run(A) {
    for (const name of LEVELS) {
      const pf = ROOT + `levels/paths/${name.replace(/\//g, '_')}.goob.json`;
      if (!fs.existsSync(pf)) { A.log(`${name}: no bot path`); continue; }
      const actions = JSON.parse(fs.readFileSync(pf, 'utf8')).actions;
      await A.eval((n) => GAME.startLevel(n, 'goob'), name);
      await A.eval((x) => window.__goo.loadPath(x), actions);
      if (process.env.EXPR) await A.eval(process.env.EXPR);
      const rows = await A.eval(() => GAME.level.finishRow);
      for (let k = 0; k < AT.length; k++) {
        const z = AT[k] * rows * 1.6;
        await A.eval((zz) => window.__goo.pathUntil(`s.z >= ${zz}`, 200), z);
        await A.adv(1 / 60, 'path');
        await A.shot(`${name.replace('/', '_')}_${k}`);
      }
      const st = await A.state();
      A.log(`${name}: shots at ${AT.join(',')}, falls ${st.falls}`);
    }
  },
};

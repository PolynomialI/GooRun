// Thumbnail source shots for the portal listing (LISTING.md). Each replays a level's proven bot
// path until the blob is in the air near a jump peak, then frames it close with camOverride.
// SHOT=1,2,3 picks shots; CAM_n="x,y,z,fov,aim" overrides a camera while tuning.
import fs from 'node:fs';
const path = (n) => JSON.parse(fs.readFileSync(new URL(`../../levels/paths/${n}.goob.json`, import.meta.url), 'utf8')).actions;
const SHOTS = [
  { n: 1, name: 'listing_1_sunset_leap', level: 'w1/1', blob: 'goob', path: 'w1_1', until: '!s.grounded && s.vh < 1.5 && s.h > 0.8 && s.c <= 2 && s.z > (GAME.level.finishRow - 45) * 1.6', cam: [-1.2, 0.2, 2.2, 48, 0.15] },
  { n: 2, name: 'listing_2_lagoon', level: 'w2/8', blob: 'frog', path: 'w2_8', until: '!s.grounded && s.vh < 1.5 && s.h > 0.8 && s.c <= 2 && s.z > (GAME.level.finishRow - 45) * 1.6', cam: [1.6, 0.45, -2.4, 54, 0] },
  { n: 3, name: 'listing_3_storm', level: 'w5/8', blob: 'goob', path: 'w5_8', until: '!s.grounded && s.vh < 1.5 && s.h > 0.8 && s.z > GAME.level.finishRow * 1.6 * 0.6', cam: [1.4, 0.35, 2.6, 46, 0.1], flash: true },
];
const pick = (process.env.SHOT || '1,2,3').split(',').map(Number);
export default {
  sizes: [[1100, 720]],
  async run(A) {
    for (const S of SHOTS.filter((s) => pick.includes(s.n))) {
      const cam = process.env['CAM_' + S.n] ? process.env['CAM_' + S.n].split(',').map(Number) : S.cam;
      // the path is the Goob path; the other blob's look is swapped in after (same physics for this run)
      await A.eval(([l]) => GAME.startLevel(l, 'goob'), [S.level]);
      await A.eval((x) => window.__goo.loadPath(x), path(S.path));
      const ok = await A.eval((u) => window.__goo.pathUntil(u, 120), S.until);
      if (!ok) throw new Error('moment not found for ' + S.name);
      await A.adv(1 / 60, 'path');
      if (S.blob !== 'goob') await A.eval((b) => { rendererSetBlob(GAME.R, b); GAME.play.charName = b; GAME.play.look = blobLook(b, 0); }, S.blob);
      await A.adv(1 / 60, 'path'); // one frame so the new colours reach the blob
      await A.eval(() => { GAME.ui.show(null); });
      if (S.flash) await A.eval(() => { const R = GAME.R, s = Math.floor(R.time / 6.5) + 1; R.time = s * 6.5 + hash01(s * 31 + 7) * 3.5 + 0.15; });
      const st = await A.state();
      const cams = process.env.VARIANTS ? process.env.VARIANTS.split(';').map((v) => v.split(',').map(Number)) : [cam];
      for (let i = 0; i < cams.length; i++) {
        await A.eval((c) => window.__goo.camOverride(c), cams[i]);
        A.log(`${S.name}${cams.length > 1 ? '_v' + i : ''}: z ${st.z.toFixed(1)} h ${st.h.toFixed(2)} cam ${cams[i].join(',')}`);
        await A.shot(S.name + (cams.length > 1 ? '_v' + i : ''));
      }
      await A.eval(() => window.__goo.camOverride(null));
    }
  },
};

// All 8 blobs on the closet stage (one tile over the cloud sea, nothing in front of the camera),
// as the closet shows them, plus a three-quarter view. CHARS= limits the blobs.
const CHARS = (process.env.CHARS || 'goob,frog,fox,puffer,octopus,penguin,bat,snail').split(',');
export default {
  sizes: [[1100, 720]],
  async run(A) {
    await A.eval(() => { for (const b of CHAR_ORDER) GAME.save.unlocked = GAME.save.unlocked || {}; return GAME.goCloset(); });
    for (const ch of CHARS) {
      await A.eval((c) => GAME.closetShow(c), ch);
      await A.eval(() => { GAME.play.look = blobLook(GAME.play.charName, 0); });
      if (process.env.EXPR) await A.eval(process.env.EXPR);
      await A.eval(() => window.__goo.frames(40, 1000 / 60));
      await A.eval(() => GAME.ui.show(null));
      await A.shot(`closet_${ch}`);
      await A.eval(() => window.__goo.camOverride([2.2, 0.9, 2.4, 40, -0.1]));
      await A.shot(`closet34_${ch}`);
      await A.eval(() => window.__goo.camOverride(null));
    }
  },
};

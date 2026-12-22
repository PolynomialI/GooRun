// Each quality setting draws: low goes straight to the canvas, auto and high through post.js.
export default {
  sizes: [[1100, 720]],
  query: 'level=w5/1',
  async run(A) {
    for (const q of ['low', 'auto', 'high']) {
      await A.eval((q) => { GAME.save.settings.quality = q; GAMEAPI.applySettings(); }, q);
      await A.adv(0.5, { steer: 0, jump: false, duck: false });
      await A.shot('q_' + q); // (drawn only before a shot, so check after it)
      const on = await A.eval(() => GAME.R.post.on && GAME.R.post.ok);
      A.log(`${q}: post ${on ? 'on' : 'off'}`);
      if ((q === 'low') === on) throw new Error('post effects in the wrong state for ' + q);
    }
  },
};

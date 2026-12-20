// Milestone 4: every screen at both sizes.
export default {
  sizes: [[1100, 720], [640, 360]],
  query: '',
  async run(A) {
    // give the save some progress so the map and closet show their states
    await A.eval(() => {
      const s = GAME.save;
      recordRun(s, 'w1/1', { finished: true, golds: [true, true, false], drops: 40, time: 51 });
      recordRun(s, 'w1/2', { finished: true, golds: [true, false, true], drops: 38, time: 52 });
      recordRun(s, 'w1/3', { finished: true, golds: [false, false, false], drops: 30, time: 57 });
      GAME.persist();
    });
    await A.eval(() => window.__goo.go('home'));
    await A.adv(1.5, null);
    await A.shot('sc_01_home');
    await A.eval(() => window.__goo.go('map'));
    await A.adv(0.3, null);
    await A.shot('sc_02_map');
    await A.eval(() => window.__goo.go('closet'));
    await A.adv(0.6, null);
    await A.shot('sc_03_closet_goob');
    await A.eval(() => { GAME.ui.closetMove(1); });
    await A.adv(0.6, null);
    await A.shot('sc_04_closet_frog');
    await A.eval(() => { GAME.ui.closetMove(5); });
    await A.adv(0.6, null);
    await A.shot('sc_05_closet_locked');
    await A.eval(() => window.__goo.start('w1/4'));
    await A.adv(2.0, 'auto');
    await A.shot('sc_06_hud');
    await A.eval(() => GAME.pause(true));
    await A.adv(0.1, null);
    await A.shot('sc_07_pause');
    await A.eval(() => GAME.ui.showSettings());
    await A.shot('sc_08_settings');
    await A.eval(() => { GAME.ui.hideSettings(); GAME.pause(false); });
    // results: jump the blob to the finish
    await A.eval(() => { const s = GAME.play.sim; s.p.z = (GAME.play.level.finishRow - 1) * 1.6; s.collected[GAME.play.level.items.find((i) => i.kind === 2).id] = 1; s.golds = 1; s.drops = 37; });
    await A.adv(0.4, null);
    await A.eval(() => { GAME.resultsAt = performance.now(); });
    await A.adv(0.1, null);
    await A.adv(1.0, null);
    await new Promise((r) => setTimeout(r, 1200)); // the golds pop in on real-time timers
    await A.shot('sc_09_results');
  },
};

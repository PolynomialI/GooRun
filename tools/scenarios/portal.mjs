// Milestone 6: the portal adapter in a real page. Runs the plain build (stub, zero outside requests),
// then the Poki and CrazyGames builds with their SDK script answered by a fake that logs every call.
// Checks: loading done once, gameplay start/stop at the right moments, a break between levels with
// sound muted and input blocked while it plays, rewarded double drops and rewarded skip.
// Run: node tools/shoot.mjs portal --dist   (PORTAL=poki|crazygames|stub picks one)
import fs from 'node:fs';
const PATH1 = JSON.parse(fs.readFileSync(new URL('../../levels/paths/w1_1.goob.json', import.meta.url), 'utf8')).actions;
const FAKE_POKI = `window.__sdk = [];
window.PokiSDK = {
  init() { __sdk.push('init'); return Promise.resolve(); },
  gameLoadingFinished() { __sdk.push('loaded'); },
  gameplayStart() { __sdk.push('start'); }, gameplayStop() { __sdk.push('stop'); },
  commercialBreak(cb) { __sdk.push('break'); cb(); __sdk.push('muted ' + (GAME.audio.muteReasons ? [...GAME.audio.muteReasons].join('+') : '?') + ' input ' + GAME.input.enabled + ' cover ' + GAME.ui.root.classList.contains('ad'));
    return new Promise((r) => setTimeout(r, 300)); },
  rewardedBreak(o) { __sdk.push('rewarded'); o.onStart(); __sdk.push('muted ' + [...GAME.audio.muteReasons].join('+') + ' input ' + GAME.input.enabled + ' cover ' + GAME.ui.root.classList.contains('ad')); return new Promise((r) => setTimeout(() => r(true), 300)); },
};`;
const FAKE_CG = `window.__sdk = [];
window.CrazyGames = { SDK: {
  environment: 'crazygames',
  init() { __sdk.push('init'); return Promise.resolve(); },
  game: { loadingStart() { __sdk.push('loadingStart'); }, loadingStop() { __sdk.push('loaded'); },
    gameplayStart() { __sdk.push('start'); }, gameplayStop() { __sdk.push('stop'); } },
  ad: { requestAd(type, cb) { __sdk.push(type === 'midgame' ? 'break' : 'rewarded');
    setTimeout(() => { cb.adStarted(); __sdk.push('muted ' + (GAME.audio.muteReasons ? [...GAME.audio.muteReasons].join('+') : '?') + ' input ' + GAME.input.enabled + ' cover ' + GAME.ui.root.classList.contains('ad'));
      setTimeout(() => cb.adFinished(), 300); }, 50); } },
} };`;
const which = process.env.PORTAL || 'poki';
const cfg = {
  stub: { file: 'dist/index.html' },
  poki: { file: 'dist/poki/index.html', routes: { 'https://game-cdn.poki.com/**': FAKE_POKI } },
  crazygames: { file: 'dist/crazygames/index.html', routes: { 'https://sdk.crazygames.com/**': FAKE_CG } },
}[which];
export default {
  sizes: [[1100, 720]],
  file: cfg.file, routes: cfg.routes,
  async run(A) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const sdk = () => A.eval(() => (window.__sdk || []).slice());
    const tap = async (sel) => { const b = await A.page.locator(sel).boundingBox(); await A.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
    const expect = (c, msg) => { if (!c) throw new Error(msg); A.log('ok: ' + msg); };
    await wait(700); // the first frame and the loading fade
    const P = await A.eval(() => window.__goo.portal());
    A.log(`portal kind ${P.kind}; outside requests: ${JSON.stringify(A.page.__outside)}`);
    expect(!document_has_load(await A.eval(() => !!document.getElementById('load'))), 'loading screen removed');
    if (which === 'stub') {
      expect(P.kind === 'stub' && A.page.__outside.length === 0, 'plain build: stub adapter, zero outside requests');
    } else {
      expect(P.kind === which, `${which} SDK found`);
      const s0 = await sdk();
      expect(s0.filter((x) => x === 'loaded').length === 1, 'loading done reported once: ' + s0.join(','));
    }
    // play level 1 to the end with its bot path
    await A.eval(() => { localStorage.clear(); GAME.save = newSave(); GAME.persist(); return GAME.startLevel('w1/1'); });
    await A.eval((s) => window.__goo.loadPath(s), PATH1);
    await A.eval(() => window.__goo.pathUntil('s.finished', 120));
    await A.eval(() => { GAME.resultsAt = performance.now(); }); await A.adv(0.1, null);
    expect(await A.eval(() => GAME.mode) === 'results', 'results screen');
    const dbl = await A.eval(() => getComputedStyle(document.querySelector('#ui-results [data-a=double]')).display);
    expect((dbl !== 'none') === (which !== 'stub'), `double drops offer ${dbl !== 'none' ? 'shown' : 'hidden'}`);
    await A.shot(`${which}_results`);
    if (which !== 'stub') {
      const before = await A.eval(() => totalDrops(GAME.save));
      await tap('#ui-results [data-a=double]');
      await wait(80);
      // while the ad plays, a tap on Next is swallowed by the cover
      await tap('#ui-results [data-a=next]');
      await wait(700);
      const after = await A.eval(() => totalDrops(GAME.save));
      expect(after > before, `rewarded double drops: ${before} -> ${after}`);
    }
    // next level from results: a break plays first, then gameplay starts
    expect(await A.eval(() => GAME.mode) === 'results', 'still on results (the tap during the ad did nothing)');
    await tap('#ui-results [data-a=next]');
    await wait(900);
    expect(await A.eval(() => GAME.mode) === 'play' && await A.eval(() => GAME.level.name) === 'w1/2', 'next level started after the break');
    expect(await A.eval(() => GAME.input.enabled && !GAME.ui.root.classList.contains('ad')), 'input back after the break');
    // pause, then a rewarded skip once 10 falls are on the record
    await A.eval(() => { GAME.save.falls['w1/2'] = 10; GAME.pause(true); });
    await A.shot(`${which}_pause_skip`);
    await tap('#ui-pause [data-a=skip]');
    await wait(900);
    expect(await A.eval(() => GAME.level.name) === 'w1/3', 'skip moved on to w1/3');
    await A.eval(() => GAME.goHome());
    const P2 = await A.eval(() => window.__goo.portal());
    A.log('adapter log: ' + P2.log.join(' | '));
    if (which !== 'stub') {
      const s = await sdk();
      A.log('sdk calls: ' + s.join(', '));
      // start/stop must alternate, starting with start
      const ss = s.filter((x) => x === 'start' || x === 'stop');
      expect(ss.every((x, i) => x === (i % 2 ? 'stop' : 'start')) && ss[ss.length - 1] === 'stop', 'gameplay start/stop alternate: ' + ss.join(','));
      const muted = s.filter((x) => x.startsWith('muted'));
      expect(muted.length === 3 && muted.every((m) => /ad/.test(m) && /input false/.test(m) && /cover true/.test(m)), 'every ad: sound muted, input blocked, taps covered: ' + muted.join(' / '));
      expect(s.indexOf('break') > s.indexOf('rewarded') && s.indexOf('break') < s.lastIndexOf('rewarded'), 'break comes between the two rewarded ads');
    }
  },
};
function document_has_load(x) { return x; }

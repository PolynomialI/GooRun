// Milestone 6: save robustness in the page. Garbage in both save copies, then a reload: the game
// starts on the home screen with a fresh save. Then storage that refuses every write (full or
// blocked): a whole level still plays and finishes, with progress kept in memory.
import fs from 'node:fs';
const PATH1 = JSON.parse(fs.readFileSync(new URL('../../levels/paths/w1_1.goob.json', import.meta.url), 'utf8')).actions;
export default {
  sizes: [[1100, 720]],
  async run(A) {
    const p = A.page;
    const expect = (c, msg) => { if (!c) throw new Error(msg); A.log('ok: ' + msg); };
    await A.eval(() => { localStorage.setItem('goorun.save.v1', '{"v":1,"levels":{"w1/1":{"drops":"lots"'); localStorage.setItem('goorun.save.v1.b', '\u0000\uffff[[['); });
    await p.reload(); await p.waitForFunction(() => window.__goo && window.__goo.ready);
    expect(await A.eval(() => GAME.mode) === 'home' && await A.eval(() => totalDrops(GAME.save)) === 0, 'garbage in both copies: home screen, fresh save');
    await A.eval(() => { localStorage.setItem('goorun.save.v1', JSON.stringify({ v: 1, n: 3, blob: 'bat', levels: { 'w1/1': { done: true, golds: [true, true, true], drops: 99999, best: -1 } }, settings: { music: 7, sfx: -2, quality: 'ultra' } })); localStorage.removeItem('goorun.save.v1.b'); });
    await p.reload(); await p.waitForFunction(() => window.__goo && window.__goo.ready);
    const s = await A.eval(() => ({ blob: GAME.save.blob, drops: GAME.save.levels['w1/1'].drops, music: GAME.save.settings.music, q: GAME.save.settings.quality }));
    expect(s.blob === 'goob' && s.drops === 9999 && s.music <= 1 && s.q !== 'ultra', 'out-of-range values clamped, locked blob refused: ' + JSON.stringify(s));
    // storage that throws on every write
    await A.eval(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; GAME.save = newSave(); return GAME.startLevel('w1/1'); });
    await A.eval((x) => window.__goo.loadPath(x), PATH1);
    await A.eval(() => window.__goo.pathUntil('s.finished', 120));
    await A.eval(() => { GAME.resultsAt = performance.now(); }); await A.adv(0.1);
    expect(await A.eval(() => GAME.mode) === 'results' && await A.eval(() => GAME.save.levels['w1/1'].done), 'writes refused: level still finishes, progress kept in memory');
  },
};

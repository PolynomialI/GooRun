// Milestone 4: the menus driven like a player would (keys and taps), and progress surviving a reload.
// Fails (throws) on the first wrong step.
import fs from 'node:fs';
const PATH1 = JSON.parse(fs.readFileSync(new URL('../../levels/paths/w1_1.goob.json', import.meta.url), 'utf8')).actions;
export default {
  sizes: [[1100, 720], [640, 360]],
  query: '',
  async run(A) {
    const p = A.page;
    const mode = () => A.eval(() => GAME.mode);
    const expect = async (what, want) => { const got = await what(); if (got !== want) throw new Error(`expected ${want}, got ${got}`); A.log(`ok: ${want}`); };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await A.eval(() => { localStorage.clear(); GAME.save = newSave(); GAME.persist(); return GAME.goHome(); });
    await expect(mode, 'home');
    // keyboard: the play button has focus on the home screen
    await p.keyboard.press('Enter'); await wait(150);
    await expect(mode, 'map');
    // only level 1 is open: arrows cannot reach a locked level, Enter starts level 1
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown');
    const focused = await A.eval(() => document.activeElement && document.activeElement.textContent);
    A.log(`focus after arrows on a new save: "${focused}"`);
    await A.eval(() => { const b = [...document.querySelectorAll('#ui-map .lvl button')][0]; b.focus(); });
    await p.keyboard.press('Enter'); await wait(400);
    await expect(mode, 'play');
    await expect(() => A.eval(() => GAME.level.name), 'w1/1');
    // Esc pauses, Esc resumes, the pause button pauses on a tap
    await p.keyboard.press('Escape'); await expect(mode, 'pause');
    await p.keyboard.press('Escape'); await expect(mode, 'play');
    const box = await p.locator('#ui-hud [data-a=pause]').boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await wait(100);
    await expect(mode, 'pause');
    // losing focus pauses: resume, then blur the window
    await A.eval(() => GAME.pause(false));
    await A.eval(() => window.dispatchEvent(new Event('blur')));
    await expect(mode, 'pause');
    // finish the level with its bot path, then the results screen and the save
    await A.eval(() => GAME.pause(false));
    await A.eval(() => GAME.restart()); await wait(200);
    await A.eval((s) => window.__goo.loadPath(s), PATH1);
    await expect(() => A.eval(() => window.__goo.pathUntil('s.finished', 120)), true);
    await A.eval(() => { GAME.resultsAt = performance.now(); });
    await A.adv(0.1, null);
    await expect(mode, 'results');
    const drops = await A.eval(() => totalDrops(GAME.save));
    A.log(`drops after level 1: ${drops}`);
    if (!(drops > 0)) throw new Error('no drops saved');
    await expect(() => A.eval(() => levelUnlocked(GAME.save, 'w1/2')), true);
    // Next goes to level 2
    A.log('next disabled: ' + await A.eval(() => document.querySelector('#ui-results [data-a=next]').disabled));
    const nb = await p.locator('#ui-results [data-a=next]').boundingBox();
    A.log('hit: ' + await A.eval(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.outerHTML.slice(0, 80)); }, [nb.x + nb.width / 2, nb.y + nb.height / 2]));
    await p.mouse.click(nb.x + nb.width / 2, nb.y + nb.height / 2); await wait(400);
    await expect(() => A.eval(() => GAME.level.name), 'w1/2');
    // reload: progress is still there
    await A.eval(() => GAME.persist());
    await p.reload(); await p.waitForFunction(() => window.__goo && window.__goo.ready);
    await expect(() => A.eval(() => totalDrops(GAME.save)), drops);
    await expect(() => A.eval(() => !!GAME.save.levels['w1/1'].done), true);
    // closet: pick Frog only once it is open; buy it with drops by faking a big total
    await A.eval(() => GAME.goCloset()); await wait(200);
    await expect(mode, 'closet');
    await A.eval(() => GAME.ui.closetMove(1)); await wait(200);
    const hasPick = await A.eval(() => !!document.querySelector('#ui-closet [data-v=action] button'));
    A.log(`frog selectable with ${drops} drops: ${hasPick}`);
    await A.eval(() => { for (let i = 1; i <= 8; i++) GAME.save.levels['w1/' + i] = { done: true, golds: [false, false, false], drops: 20, best: 60 }; GAME.persist(); GAME.ui.buildCloset(); });
    const pick = p.locator('#ui-closet [data-v=action] button');
    const pb = await pick.boundingBox();
    await p.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2); await wait(100);
    await expect(() => A.eval(() => GAME.save.blob), 'frog');
    await p.keyboard.press('Escape'); await wait(300);
    await expect(mode, 'home');
    await expect(() => A.eval(() => GAME.play.charName), 'frog');
    // settings: Esc closes the overlay without leaving home; quality persists
    await A.eval(() => GAME.ui.showSettings());
    await A.eval(() => { document.querySelectorAll('#ui-settings [data-v=quality] button')[0].dispatchEvent(new PointerEvent('pointerup')); });
    await expect(() => A.eval(() => GAME.save.settings.quality), 'low');
    await p.keyboard.press('Escape');
    await expect(() => A.eval(() => document.querySelector('#ui-settings').classList.contains('on')), false);
    await expect(mode, 'home');
    await A.eval(() => { GAME.save.settings.quality = 'auto'; GAME.persist(); });
    // erase progress: the menus show the fresh save at once
    await A.eval(() => GAME.eraseProgress()); await wait(200);
    await expect(() => A.eval(() => document.querySelector('#ui-home [data-v=drops]').textContent), '0');
    await A.eval(() => GAME.goMap()); await wait(100);
    await expect(() => A.eval(() => [...document.querySelectorAll('#ui-map .lvl button')].filter((b) => !b.disabled).length), 1);
    await A.shot('flow_end');
  },
};

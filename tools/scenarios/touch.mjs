// Milestone 6: touch controls on a phone held sideways (640x360, touch, mobile) and a tablet (1100x720),
// plus the upright-phone screen. Fingers are real touch events (CDP), several at once.
export default {
  sizes: [[640, 360], [1100, 720], [360, 640]],
  touch: true,
  async run(A) {
    const p = A.page, [w, h] = A.size;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const expect = (c, msg) => { if (!c) throw new Error(msg); A.log('ok: ' + msg); };
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
    const center = async (sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };
    if (h > w) {
      await A.eval(() => GAME.startLevel('w1/1'));
      await wait(200);
      const vis = await A.eval(() => getComputedStyle(document.getElementById('turn')).display);
      expect(vis === 'flex', 'upright phone: turn-sideways screen shows');
      await A.eval(() => window.dispatchEvent(new Event('resize')));
      expect(await A.eval(() => GAME.mode) === 'pause', 'round paused while upright');
      await A.page.screenshot({ path: new URL(`../../shots/touch/turn_${w}x${h}.jpg`, import.meta.url).pathname, type: 'jpeg', quality: 90 });
      return;
    }
    await A.eval(() => { GAME.save.blob = 'goob'; return GAME.startLevel('w1/1'); });
    expect(await A.eval(() => getComputedStyle(document.querySelector('#ui-hud .touch')).display) === 'block', 'touch buttons show on a touch device');
    expect(await A.eval(() => getComputedStyle(document.querySelector('#ui-hud .tb.duck')).display) === 'none', 'no duck button for Goob');
    const [lx, ly, lb] = await center('#ui-hud [data-t=left]');
    const [rx, ry, rb] = await center('#ui-hud [data-t=right]');
    const [jx, jy, jb] = await center('#ui-hud [data-t=jump]');
    A.log(`sizes px: left ${lb.width.toFixed(0)}, right ${rb.width.toFixed(0)}, jump ${jb.width.toFixed(0)}; gap from screen edge ${lb.x.toFixed(0)}/${(w - jb.x - jb.width).toFixed(0)}`);
    const t = () => A.eval(() => Object.assign({}, GAME.input.touch));
    // left thumb down on left, then roll to right without lifting, while the right thumb holds jump
    await touch('touchStart', [[lx, ly]]);
    let s = await t(); expect(s.left && !s.right, 'left held');
    await touch('touchMove', [[rx, ry]]);
    s = await t(); expect(!s.left && s.right, 'rolled to right without lifting');
    await touch('touchStart', [[rx, ry], [jx, jy]]);
    s = await t(); expect(s.right && s.jump, 'right and jump at once (two fingers)');
    A.log('pressed classes: ' + await A.eval(() => [...document.querySelectorAll('#ui-hud .tb')].map((b) => b.dataset.t + (b.classList.contains('on') ? '*' : '')).join(' ')));
    await A.adv(0.05, { steer: 0, jump: false, duck: false });
    await A.shot('pressed');
    // the input reaches the blob: steer right moves it across
    const pos = () => A.eval(() => ({ x: GAME.play.sim.p.c + GAME.play.sim.p.d, h: GAME.play.sim.p.h, g: GAME.play.sim.p.grounded }));
    const q0 = await pos();
    await A.eval(() => window.__goo.frames(12, 1000 / 60));
    const q1 = await pos();
    A.log(`held right+jump 0.2 s: lane ${q0.x.toFixed(2)} -> ${q1.x.toFixed(2)}, height ${q0.h.toFixed(2)} -> ${q1.h.toFixed(2)}`);
    expect(q1.x > q0.x + 0.2 && q1.h > 0.3, 'the fingers move and lift the blob');
    await touch('touchEnd', []);
    s = await t(); expect(!s.left && !s.right && !s.jump, 'all released');
    // a key press hides the buttons, a touch brings them back
    await p.keyboard.press('KeyD');
    expect(await A.eval(() => getComputedStyle(document.querySelector('#ui-hud .touch')).display) === 'none', 'key press hides touch buttons');
    await touch('touchStart', [[w / 2, h / 2]]); await touch('touchEnd', []);
    expect(await A.eval(() => getComputedStyle(document.querySelector('#ui-hud .touch')).display) === 'block', 'touch shows them again');
    // Penguin gets the duck button
    await A.eval(() => { GAME.save.blob = 'penguin'; return GAME.startLevel('w1/1'); });
    expect(await A.eval(() => getComputedStyle(document.querySelector('#ui-hud .tb.duck')).display) === 'flex', 'duck button for Penguin');
    const [dx, dy] = await center('#ui-hud [data-t=duck]');
    await touch('touchStart', [[dx, dy]]); s = await t(); expect(s.duck, 'duck held'); await touch('touchEnd', []);
    await A.adv(1.2);
    await A.shot('penguin');
    // the pause button still works with a tap
    const [px, py] = await center('#ui-hud [data-a=pause]');
    await touch('touchStart', [[px, py]]); await touch('touchEnd', []); await wait(100);
    expect(await A.eval(() => GAME.mode) === 'pause', 'tap on pause pauses');
    await A.eval(() => { GAME.save.blob = 'goob'; GAME.persist(); });
  },
};

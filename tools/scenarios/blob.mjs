// Blob close-ups: from behind (game view), side, front, and a landing splat from the side.
const F = 1 / 60;
export default {
  sizes: [[1100, 720]],
  query: 'level=dev/m1shots',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    await A.adv(0.5, S());
    await A.shot('blob_game');
    for (const [name, o] of [['behind', [0, 0.9, -2.2, 35]], ['side', [2.2, 0.4, 0, 35]], ['front', [0.3, 0.5, 2.2, 35]], ['above', [0, 2.0, -1.2, 35]]]) {
      await A.eval(([o]) => window.__goo.camOverride(o), [o]);
      await A.shot('blob_' + name);
    }
    await A.eval(() => window.__goo.camOverride([2.4, 0.5, 0.3, 38]));
    await A.adv(F * 2, S({ jump: true }));
    await A.shot('blob_side_takeoff');
    let st;
    for (let i = 0; i < 80; i++) { await A.adv(F, S({ jump: true })); st = await A.state(); if (st.grounded) break; }
    await A.adv(F * 3, S());
    await A.shot('blob_side_splat');
  },
};

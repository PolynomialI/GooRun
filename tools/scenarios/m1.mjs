// Milestone 1 evidence: landing, jump at speed, wall change. Frame-by-frame at 60 fps game time.
const F = 1 / 60;
export default {
  sizes: [[1100, 720], [640, 360]],
  query: 'level=dev/m1shots',
  async run(A) {
    const S = (o) => Object.assign({ steer: 0, jump: false, duck: false }, o);
    await A.adv(0.4, S());
    await A.shot('m1_00_run');
    // --- wall change: steer right from the floor onto the right wall
    const before = await A.state();
    await A.shot('m1_05_wall_before');
    let crossedAt = -1, st;
    for (let i = 0; i < 90; i++) {
      await A.adv(F, S({ steer: 1 }));
      st = await A.state();
      if (crossedAt < 0 && st.c >= 3) crossedAt = i;
      if (crossedAt >= 0) {
        const k = i - crossedAt;
        if ([1, 4, 8, 15].includes(k)) {
          await A.shot(`m1_06_wall_f${String(k).padStart(2, '0')}`);
          A.log(`wall f${k}: roll=${(st.roll * 180 / Math.PI).toFixed(1)} deg c=${st.c}`);
        }
        if (k >= 15) break;
      }
    }
    A.log(`wall change: started c=${before.c}, crossed after ${crossedAt} frames`);
    // back to the floor centre lane
    for (let i = 0; i < 80; i++) { st = await A.state(); if (st.c === 1) break; await A.adv(F, S({ steer: -1 })); }
    await A.adv(0.3, S());
    // --- jump at speed over the floor gap at row 30: take off ~1 row before
    for (let i = 0; i < 200; i++) { st = await A.state(); if (st.z > 30 * 1.6 - 1.0) break; await A.adv(F, S()); }
    await A.adv(F, S({ jump: true }));
    await A.adv(F * 2, S({ jump: true }));
    await A.shot('m1_01_takeoff');
    st = await A.state();
    A.log(`takeoff: h=${st.h.toFixed(2)} vh=${st.vh.toFixed(2)}`);
    await A.adv(F * 15, S({ jump: true }));
    st = await A.state();
    await A.shot('m1_02_apex');
    A.log(`apex: h=${st.h.toFixed(2)} vh=${st.vh.toFixed(2)}`);
    for (let i = 0; i < 60; i++) { await A.adv(F, S({ jump: true })); st = await A.state(); if (st.vh < 0 && st.h < 0.35) break; }
    await A.shot('m1_03_falling');
    let landed = -1;
    const seq = [];
    for (let i = 0; i < 40; i++) {
      await A.adv(F, S({ jump: true }));
      st = await A.state();
      if (landed < 0 && st.grounded) landed = i;
      if (landed >= 0) {
        const k = i - landed;
        seq.push(`${k}:${st.sq.toFixed(3)}`);
        if ([0, 2, 5, 9, 16].includes(k)) await A.shot(`m1_04_land_f${String(k).padStart(2, '0')}`);
        if (k > 24) break;
      }
    }
    A.log('landing squash per frame after impact: ' + seq.join(' '));
    A.log('falls during the sequence: ' + (await A.state()).falls);
    // FOV widening at high speed: apply a full speed-strip boost and read the camera
    const fov0 = (await A.eval(() => window.__goo.debug())).cam.fov;
    await A.eval(() => window.__goo.set({ boost: 1 }));
    await A.adv(0.5, S());
    const fov1 = (await A.eval(() => window.__goo.debug())).cam.fov;
    A.log(`fov at run speed ${fov0.toFixed(1)} deg, 0.5 s into a full boost ${fov1.toFixed(1)} deg, speed ${(await A.state()).vz.toFixed(1)} u/s`);
    await A.shot('m1_07_boost_fov');
    A.log('stats ' + JSON.stringify(await A.stats()));
  },
};

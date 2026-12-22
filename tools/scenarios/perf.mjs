// Milestone 6 performance numbers (PLAN F5). For the busiest level of each world and endless, runs
// 600 frames (10 s of play) of logic + draw-call building on the level's bot path, and reports:
// JS ms per frame (median / 95th percentile / max), draw calls, instances, triangles, and the bytes
// allocated per frame in that loop (V8 sampling heap profiler, counting objects freed by minor and
// major GCs too), with the functions that allocate the most.
// Note: the browser here draws on the CPU (SwiftShader), so GPU time is not measured; JS time is
// the work the game itself adds to every frame.
import fs from 'node:fs';
const LEVELS = (process.env.LEVELS || 'w1/8,w2/8,w3/8,w4/8,w5/8,endless').split(',');
const N = +(process.env.FRAMES || 600);
export default {
  sizes: [[1100, 720]],
  async run(A) {
    const p = A.page;
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('HeapProfiler.enable');
    const rows = [];
    const load = async (name) => {
      const file = name === 'endless' ? 'endless_s1.goob.json' : `${name.replace('/', '_')}.goob.json`;
      const j = JSON.parse(fs.readFileSync(new URL(`../../levels/paths/${file}`, import.meta.url), 'utf8'));
      if (name === 'endless') await A.eval((seed) => startEndless(seed), j.seed);
      else await A.eval((n) => GAME.startLevel(n), name);
      await A.eval((s) => window.__goo.loadPath(s), j.actions);
      if (process.env.EXPR) await A.eval(process.env.EXPR);
      await A.eval((w) => window.__goo.bench(w, true), +(process.env.WARM || 120)); // warm up (shader programs, JIT)
      await cdp.send('HeapProfiler.collectGarbage');
    };
    // Two rounds. Times first, for every level, before the heap profiler has ever sampled: once it
    // has, a major GC can stall a frame for 20-30 s (Dec 22: the "27 s worst frame" in World 5 and
    // endless was the profiler, not the game). Then allocations, with the profiler sampling.
    const times = {};
    for (const name of LEVELS) { await load(name); times[name] = await A.eval((n) => window.__goo.bench(n, true), N); }
    for (const name of LEVELS) {
      const r = times[name];
      let total = 0, top = '';
      if (!process.env.NOPROF) {
        await load(name);
        await cdp.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMinorGC: true, includeObjectsCollectedByMajorGC: true });
        await A.eval((n) => window.__goo.bench(n, true), N);
        const prof = (await cdp.send('HeapProfiler.stopSampling')).profile;
        if (process.env.AFTER) A.log('after: ' + JSON.stringify(await A.eval(process.env.AFTER)));
        // sum allocations per function
        const by = new Map();
        const walk = (node) => { const sz = node.selfSize; if (sz) { const k = `${node.callFrame.functionName || '(anon)'} ${node.callFrame.url.split('/').pop()}:${node.callFrame.lineNumber + 1}`; by.set(k, (by.get(k) || 0) + sz); total += sz; } for (const c of node.children) walk(c); };
        walk(prof.head);
        top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 4)).map(([k, v]) => `${k} ${(v / N).toFixed(0)} B/f`).join('; ');
      }
      const row = `${name.padEnd(8)} js ${r.med.toFixed(2)} / ${r.p95.toFixed(2)} / ${r.max.toFixed(2)} ms  draws ${r.drawCalls}  inst ${r.instances}  tris ${(r.tris / 1000).toFixed(0)}k  alloc ${(total / N).toFixed(0)} B/frame  worst at frame ${r.worstAt} (z ${r.worstZ.toFixed(0)})`;
      rows.push(row);
      A.log(row);
      if (top) A.log('   top: ' + top);
    }
    const mem = await cdp.send('Runtime.getHeapUsage');
    A.log(`heap in use at the end: ${(mem.usedSize / 1048576).toFixed(1)} MB of ${(mem.totalSize / 1048576).toFixed(1)} MB`);
  },
};

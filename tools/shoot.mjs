// Screenshot scenarios. Run: node tools/shoot.mjs <scenario> [--dist]
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launch, openGame, shotsDir } from './browser.mjs';
import { buildAll } from './build.mjs';

const scen = process.argv[2] || 'm1';
const useDist = process.argv.includes('--dist');
if (useDist) buildAll({ includeDev: true });
const file = useDist ? 'dist/index.html' : 'index.html';
const SCEN = (await import(`./scenarios/${scen}.mjs`)).default;

const { srv, url } = await startServer();
const browser = await launch();
const out = shotsDir(scen);
const log = [];
let failed = false;
try {
  for (const size of SCEN.sizes || [[1100, 720]]) {
    const page = await openGame(browser, url, { w: size[0], h: size[1], query: SCEN.query || '', file: SCEN.file || file, init: SCEN.init, routes: SCEN.routes, touch: SCEN.touch });
    const api = {
      page, size, log: (s) => { log.push(s); console.log(s); },
      adv: (sec, input) => page.evaluate(([s, i]) => window.__goo.advance(s, i), [sec, input || null]),
      advFn: (sec, fnSrc) => page.evaluate(([s, f]) => window.__goo.advance(s, new Function('sim', f)), [sec, fnSrc]),
      state: () => page.evaluate(() => window.__goo.state()),
      stats: () => page.evaluate(() => window.__goo.stats()),
      eval: (fn, arg) => page.evaluate(fn, arg),
      shot: async (name) => { await page.evaluate(() => new Promise((r) => { const busy = () => document.getAnimations().some((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations !== Infinity); const t0 = performance.now(); const tick = () => (!busy() || performance.now() - t0 > 900 ? r() : setTimeout(tick, 30)); tick(); })); await page.evaluate(() => window.__goo.render()); const f = path.join(out, `${name}_${size[0]}x${size[1]}.jpg`); await page.screenshot({ path: f, type: "jpeg", quality: 90 }); return f; },
    };
    await SCEN.run(api);
    if (page.__errors.length) { failed = true; console.log('CONSOLE ERRORS', size, page.__errors); }
    else console.log(`console clean at ${size[0]}x${size[1]} (load ${page.__loadMs} ms, ${page.__outside.length} outside requests)`);
    await page.context().close();
  }
} catch (e) { failed = true; console.error(e); }
fs.writeFileSync(path.join(out, 'log.txt'), log.join('\n') + '\n');
await browser.close(); srv.close();
process.exit(failed ? 1 : 0);

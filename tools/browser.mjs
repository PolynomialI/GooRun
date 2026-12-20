// Headless Chromium harness: static server + page helpers. Uses the globally installed Playwright
// library and a bundled Chromium (see STATUS.md "Tooling"). Not a project dependency.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './simload.mjs';

const PW = process.env.PW_LIB || '/opt/node-tools/node_modules/playwright/index.mjs';
const CHROME = process.env.CHROME_BIN || '/opt/headless/bin/chromium';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css' };

export function startServer(root = ROOT) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      let p = path.join(root, decodeURIComponent(u.pathname));
      if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      if (!fs.existsSync(p)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}

export async function launch() {
  process.env.LD_LIBRARY_PATH = `${path.dirname(CHROME)}:${process.env.LD_LIBRARY_PATH || ''}`;
  const { chromium } = await import(PW);
  return chromium.launch({
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--no-sandbox', '--no-zygote', '--in-process-gpu', '--autoplay-policy=no-user-gesture-required',
      ...(process.env.JSFLAGS ? ['--js-flags=' + process.env.JSFLAGS] : [])],
  });
}

// Open the game; collects console errors into page.__errors.
export async function openGame(browser, base, { w = 1100, h = 720, query = '', file = 'index.html', touch = false, init = null, routes = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  page.__errors = [];
  // every request that leaves the local test server is noted (the plain build must make none)
  page.__outside = [];
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) page.__outside.push(r.url()); });
  if (init) await page.addInitScript(init);
  if (routes) for (const pat in routes) await page.route(pat, (rt) => rt.fulfill({ status: 200, contentType: 'text/javascript', body: routes[pat] }));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') page.__errors.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => page.__errors.push('pageerror: ' + e.message));
  const t0 = Date.now();
  await page.goto(`${base}/${file}?manual&${query}`);
  try {
    await page.waitForFunction(() => window.__goo && window.__goo.ready, null, { timeout: 60000 });
    // the loading screen fades out after the first frame; shots wait until it is gone
    await page.waitForFunction(() => !document.getElementById('load') || document.body.classList.contains('nogl'), null, { timeout: 60000 });
  } catch (e) {
    throw new Error('game did not start: ' + page.__errors.join(' | ').slice(0, 3000));
  }
  page.__loadMs = Date.now() - t0;
  return page;
}

export function shotsDir(sub) {
  const d = path.join(ROOT, 'shots', sub || '');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

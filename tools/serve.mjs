// Dev server: serves the repo and pushes level-file changes to the page (open with ?live).
// Run: node tools/serve.mjs [port]   then open http://localhost:8080/?live&level=w1/1
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './simload.mjs';

const port = +(process.argv[2] || 8080);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css' };
const clients = new Set();

const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__watch') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write('retry: 500\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  let p = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});

// watch levels/ (recursive) and tell every page which level changed
let timer = null;
const pending = new Set();
fs.watch(path.join(ROOT, 'levels'), { recursive: true }, (ev, file) => {
  if (!file || !file.endsWith('.txt')) return;
  pending.add(file.replace(/\\/g, '/').replace(/\.txt$/, ''));
  clearTimeout(timer);
  timer = setTimeout(() => {
    for (const name of pending) for (const c of clients) c.write(`data: ${name}\n\n`);
    console.log('changed:', [...pending].join(', '));
    pending.clear();
  }, 80);
});

srv.listen(port, () => console.log(`dev server on http://localhost:${port}/?live&level=dev/pieces`));

// Build: inline every script listed in index.html (between the SCRIPTS markers) and all level
// files into a single dist/index.html. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './simload.mjs';

export function listScripts() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const block = html.slice(html.indexOf('<!-- SCRIPTS -->'), html.indexOf('<!-- /SCRIPTS -->'));
  return [...block.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

// levels/manifest.json: the real levels (w<n>/<k>), so the unbuilt dev page knows which exist
// without asking for files that aren't there. Written by the build and by tools/levels.mjs;
// tools/test.mjs checks it matches the files.
export function realLevels() {
  const out = [];
  for (const w of fs.readdirSync(path.join(ROOT, 'levels')).filter((d) => /^w\d$/.test(d)).sort())
    for (const f of fs.readdirSync(path.join(ROOT, 'levels', w)).filter((f) => /^\d+\.txt$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b)))
      out.push(`${w}/${f.replace(/\.txt$/, '')}`);
  return out;
}
export function writeManifest() {
  fs.writeFileSync(path.join(ROOT, 'levels', 'manifest.json'), JSON.stringify(realLevels()) + '\n');
}

export function build(opts = {}) {
  writeManifest();
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scripts = listScripts();
  const levels = {};
  for (const f of walk(path.join(ROOT, 'levels'))) {
    if (!f.endsWith('.txt')) continue;
    const name = path.relative(path.join(ROOT, 'levels'), f).replace(/\\/g, '/').replace(/\.txt$/, '');
    if (!opts.dev && name.startsWith('dev/') && !opts.includeDev) continue;
    levels[name] = fs.readFileSync(f, 'utf8');
  }
  let js = `'use strict';\nconst LEVEL_TEXT = ${JSON.stringify(levels)};\n`;
  for (const s of scripts) js += `// ---- ${s}\n` + fs.readFileSync(path.join(ROOT, s), 'utf8').replace(/^'use strict';\n/, '') + '\n';
  if (js.includes('</script')) throw new Error('script text contains </script');
  const start = html.indexOf('<!-- SCRIPTS -->'), end = html.indexOf('<!-- /SCRIPTS -->') + '<!-- /SCRIPTS -->'.length;
  let out = html.slice(0, start) + `<script>\n${js}</script>` + html.slice(end);
  if (opts.portalTag) out = out.replace('</head>', opts.portalTag + '\n</head>');
  const dir = path.join(ROOT, 'dist');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, opts.out || 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
  return { file, bytes: Buffer.byteLength(out), scripts: scripts.length, levels: Object.keys(levels).length };
}

// Portal builds: the same file plus the one SDK <script> tag each portal requires (PLAN F4).
// The game finds the SDK if it loaded; if it did not (blocked, offline), it runs as the plain build.
export const PORTALS = {
  poki: '<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>',
  crazygames: '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>',
};
export function buildAll(opts = {}) {
  const out = [build(opts)];
  for (const k in PORTALS) out.push(build(Object.assign({}, opts, { portalTag: PORTALS[k], out: `${k}/index.html` })));
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const r of buildAll({ includeDev: process.argv.includes('--dev-levels') }))
    console.log(`built ${path.relative(ROOT, r.file)}: ${(r.bytes / 1024).toFixed(1)} kB, ${r.scripts} scripts, ${r.levels} levels`);
}

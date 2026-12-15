// The preview image on each card of the demos home (owner 2026-12-14: "each card shows a real preview of the running demo").
// A screenshot of the real demo page, running from this repo's build with the recorded answers (tools/fixtures/demos-api.json),
// at 1280 x 800, dark and light, scaled to 640 x 400 JPEG: examples/demos/previews/<id>-dark.jpg and <id>-light.jpg.
//   node tools/build-demos.mjs [--with vite,nextjs]     then
//   node tools/demo-previews.mjs [--dist demos-dist] [--only swap,terminal]
// Not a mock-up: nothing is drawn here but the page itself. The numbers in a preview are the recorded ones; the card says "Preview".
// Re-run when a demo changes on purpose; tools/demos.test.mjs fails when a demo in demo-kit/demos.js has no preview pair.
import http from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { api, marks } from './demo-api-fixtures.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const dist = resolve(opt('dist', join(root, 'demos-dist'))); const ONLY = opt('only', null)?.split(',');
const OUT = join(root, 'examples/demos/previews');
let chromium;
for (const p of [process.env.PLAYWRIGHT_PATH, root, process.env.USERPROFILE, process.env.HOME].filter(Boolean)) { try { ({ chromium } = createRequire(pathToFileURL(join(p, 'x.js')))('playwright-core')); break; } catch { /* next */ } }
if (!chromium) { console.error('playwright-core not found (set PLAYWRIGHT_PATH)'); process.exit(2); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = join(dist, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!f.startsWith(dist) || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const BASE = `http://127.0.0.1:${srv.address().port}`;
const built = JSON.parse(readFileSync(join(dist, 'build.json'), 'utf8'));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(); const made = [];
for (const theme of ['dark', 'light']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await ctx.route('https://api.routerhouse.xyz/**', (r) => api(r, 'fixtures')); await ctx.route('https://routerhouse.xyz/**', (r) => marks(r)); await ctx.route('**/__events', (r) => r.abort());
  for (const route of built.routes.filter((r) => !ONLY || ONLY.includes(r))) {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/${route}/?theme=${theme}`, { waitUntil: 'load' }); await page.waitForTimeout(route === "terminal" || route === "token-box" ? 12500 : 2600); // the chart line starts with the second quote (every 10 s)
    const png = await page.screenshot({ type: 'png' }); await page.close();
    const p2 = await ctx.newPage(); await p2.setViewportSize({ width: 640, height: 400 });
    await p2.setContent(`<body style="margin:0"><img src="data:image/png;base64,${png.toString('base64')}" width="640" height="400" style="display:block">`); await p2.waitForTimeout(150);
    const jpg = await p2.screenshot({ type: 'jpeg', quality: 74 }); await p2.close();
    writeFileSync(join(OUT, `${route}-${theme}.jpg`), jpg); made.push(`${route}-${theme}.jpg ${(jpg.length / 1024).toFixed(0)} KB`);
  }
  await ctx.close();
}
await browser.close(); srv.close();
console.log(made.join('\n'));

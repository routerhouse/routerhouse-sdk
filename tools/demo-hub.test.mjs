// The demos home (demo.routerhouse.xyz/) in a real browser (skipped when no Chromium). Owner-reported "bad ux" 2026-12-14:
// eleven identical text cards, no preview of any demo, no featured demo, and the page wider than the screen at about 1040 px.
//   node --test tools/demo-hub.test.mjs        (DEMO_HUB_DIST=<built dir> reuses a build)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
for (const p of [process.env.PLAYWRIGHT_PATH, root, process.env.USERPROFILE, process.env.HOME].filter(Boolean)) { try { ({ chromium } = createRequire(pathToFileURL(join(p, 'x.js')))('playwright-core')); break; } catch { /* next */ } }
let browser = null; if (chromium) { try { browser = await chromium.launch({ args: ['--no-sandbox'] }); } catch { browser = null; } }
const skip = !browser && 'no Chromium available';
test.after(async () => { await browser?.close(); });
const { DEMOS } = await import(pathToFileURL(join(root, 'examples/demo-kit/demos.js')).href);

// dated ratchet 2026-12-14: demos whose preview cannot be captured on a laptop (the Next.js static export needs the Linux build box).
// The list may only shrink: capture it with `node tools/demo-previews.mjs` after `node tools/build-demos.mjs --with vite,nextjs` there.
const NO_PREVIEW_YET = ['nextjs'];
test('every demo has a dark and a light preview image in the repo, or is on the shrinking list', () => {
  for (const d of DEMOS) if (NO_PREVIEW_YET.includes(d.id)) assert.ok(!existsSync(join(root, 'examples/demos/previews', `${d.id}-dark.jpg`)), `${d.id} has a preview now: remove it from NO_PREVIEW_YET`); else for (const t of ['dark', 'light']) { const f = join(root, 'examples/demos/previews', `${d.id}-${t}.jpg`); assert.ok(existsSync(f) && statSync(f).size > 5000, `examples/demos/previews/${d.id}-${t}.jpg (node tools/demo-previews.mjs)`); }
});

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
let srv; let base = '';
test.before(async () => {
  if (!browser) return;
  let dist = process.env.DEMO_HUB_DIST; if (!dist) { dist = mkdtempSync(join(tmpdir(), 'rhhub-')); execFileSync(process.execPath, [join(root, 'tools/build-demos.mjs'), '--out', dist], { stdio: 'ignore' }); }
  srv = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = join(dist, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${srv.address().port}`;
}, { timeout: 300000 });
test.after(() => srv?.close());

const open = async (w, h = 900, theme = 'dark') => { const page = await browser.newPage({ viewport: { width: w, height: h } }); await page.route('https://**', (r) => r.abort()); await page.goto(`${base}/?theme=${theme}`, { waitUntil: 'load' }); await page.waitForTimeout(900); return page; };

for (const w of [360, 768, 1040, 1440, 1920]) {
  test(`${w}: no sideways scroll`, { skip }, async () => {
    const page = await open(w); const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); await page.close();
    assert.ok(m.sw <= m.cw, `scrollWidth ${m.sw} > ${m.cw}`);
  });
}

for (const theme of ['dark', 'light']) {
  test(`${theme}: every card shows a real preview of its demo, and it loads`, { skip }, async () => {
    const page = await open(1440, 900, theme);
    const n = await page.$$eval('article.card.demo', (e) => e.length); assert.equal(n, DEMOS.length, 'one card per demo');
    const bad = [];
    for (const d of DEMOS.filter((x) => !NO_PREVIEW_YET.includes(x.id))) {
      const img = page.locator(`article.card#${d.id} img.shot:visible`); await page.locator(`article.card#${d.id}`).scrollIntoViewIfNeeded();
      if (await img.count() !== 1) { bad.push(`${d.id}: no visible preview image`); continue; }
      await page.waitForFunction((id) => { const i = document.querySelector(`article.card#${id} img.shot:not([hidden])`); return [...document.querySelectorAll(`article.card#${id} img.shot`)].some((x) => x.offsetParent && x.complete && x.naturalWidth > 0); }, d.id, { timeout: 5000 }).catch(() => bad.push(`${d.id}: preview did not load`));
      const info = await img.evaluate((i) => ({ lazy: i.loading, alt: i.alt, w: i.getAttribute('width'), h: i.getAttribute('height') }));
      if (info.lazy !== 'lazy') bad.push(`${d.id}: preview is not lazy-loaded`); if (!info.alt || !info.w || !info.h) bad.push(`${d.id}: preview needs alt and width/height (no layout shift)`);
    }
    await page.close(); assert.deepEqual(bad, []);
  });
}

test('1440: one featured demo is large at the top with the live quote, and the header has one action "Open app"', { skip }, async () => {
  const page = await open(1440, 900);
  const f = await page.evaluate(() => { const e = document.querySelector('[data-featured]'); if (!e) return null; const r = e.getBoundingClientRect(); const img = e.querySelector('img.shot'); const ir = img?.getBoundingClientRect();
    return { top: r.top, w: r.width, imgW: ir?.width || 0, quote: !!e.querySelector('#live'), open: !!e.querySelector('a[data-demo]'), code: !!e.querySelector('a[data-code]'), n: document.querySelectorAll('[data-featured]').length }; });
  assert.ok(f, 'a [data-featured] block'); assert.equal(f.n, 1); assert.ok(f.top < 400 && f.imgW >= 400, `featured is large and high (top ${f.top}, image ${f.imgW})`); assert.ok(f.quote && f.open && f.code, 'live quote, Demo and Code in it');
  const acts = await page.evaluate(() => [...document.querySelectorAll('header .btn.p, header a.btn-p, header .ra-open, header [data-open-app]')].map((a) => a.textContent.trim())); assert.deepEqual(acts, ['Open app']);
  await page.close();
});

test('filter chips hide whole groups and the page stays inside the screen at 390', { skip }, async () => {
  const page = await open(390, 844); await page.click('button[data-f="bots"]'); const vis = await page.$$eval('section.grp', (g) => g.filter((x) => !x.hidden).map((x) => x.dataset.g)); const sw = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  await page.close(); assert.deepEqual(vis, ['bots']); assert.ok(sw);
});

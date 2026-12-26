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
const NO_PREVIEW_YET = [];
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
  const acts = await page.evaluate(() => [...document.querySelectorAll('header .rh-btn-p, header .btn.p, header [data-open-app]')].filter((a) => a.getClientRects().length).map((a) => a.textContent.trim())); assert.deepEqual(acts, ['Open app']);
  await page.close();
});

test('filter chips hide whole groups and the page stays inside the screen at 390', { skip }, async () => {
  const page = await open(390, 844); await page.click('button[data-f="bots"]'); const vis = await page.$$eval('section.grp', (g) => g.filter((x) => !x.hidden).map((x) => x.dataset.g)); const sw = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  await page.close(); assert.deepEqual(vis, ['bots']); assert.ok(sw);
});

// ---- owner 2026-12-21 ("still not updated"): an empty cell after the last card, two stacked footers, and a header behind the site's ----
const { gridOf } = await import(pathToFileURL(join(root, 'tools/build-demos.mjs')).href);
const { GROUPS } = await import(pathToFileURL(join(root, 'examples/demo-kit/demos.js')).href);
const CHROME = Object.fromEntries(['header', 'footer'].map((n) => [n, readFileSync(join(root, `examples/demo-kit/chrome/${n}.html`), 'utf8')]));

test('gridOf: at every column step every row of a group is full, for any number of demos', () => {
  for (let n = 1; n <= 24; n++) { const g = gridOf(n);
    for (const cols of g.cols) { const m = g.last.match(cols === 2 ? /w(2)/ : cols === 4 ? /x(\d)/ : /^$/); const span = cols > 1 && m && m[1] ? Number(m[1]) : 1; assert.equal((n - 1 + span) % cols, 0, `${n} demos at ${cols} columns (${g.cls} ${g.last})`); } }
  for (const g of GROUPS) { const n = DEMOS.filter((d) => d.group === g.id).length; if (n) assert.equal(gridOf(n).last, '', `${g.id}: ${n} cards fill their rows without a stretched card`); }
});

for (const w of [390, 700, 768, 1024, 1200, 1440, 1920]) {
  test(`${w}: no group ends on an empty cell`, { skip }, async () => {
    const page = await open(w);
    const holes = await page.evaluate(() => [...document.querySelectorAll('.cards')].map((g) => { const gr = g.getBoundingClientRect(); const rows = new Map(); for (const k of g.children) { const r = k.getBoundingClientRect(); const y = Math.round(r.top); rows.set(y, Math.max(rows.get(y) || 0, r.right)); }
      return [...rows.values()].filter((right) => Math.abs(gr.right - right) > 1).map((right) => `${g.parentElement.id}: a row ends ${Math.round(gr.right - right)} px before the edge`); }).flat());
    await page.close(); assert.deepEqual(holes, []);
  });
}

test('one footer: the compact site footer, and nothing footer-like stacked above it', () => {
  assert.equal((CHROME.footer.match(/<footer/g) || []).length, 1); assert.match(CHROME.footer, /ra-foot-c/, 'the compact footer (gully-ops chromeFooter opts.compact)');
  assert.doesNotMatch(CHROME.footer, /class="ft-top"/, 'no open link columns: they are under "All RouterHouse links"'); assert.match(CHROME.footer, /All RouterHouse links/);
  const ui = readFileSync(join(root, 'examples/demo-kit/ui.js'), 'utf8') + readFileSync(join(root, 'examples/demos/gallery.js'), 'utf8'); assert.doesNotMatch(ui, /h\('footer'/);
  assert.doesNotMatch(readFileSync(join(root, 'examples/demos/index.html'), 'utf8'), /<footer/);
});
for (const [w, max] of [[390, 420], [768, 360], [1440, 160]]) {
  test(`${w}: one compact footer (at most ${max} px), right under the content`, { skip }, async () => {
    const page = await open(w); await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(300);
    const m = await page.evaluate(() => { const f = [...document.querySelectorAll('footer')].filter((e) => e.getClientRects().length); const r = f[0]?.getBoundingClientRect(); const fee = document.querySelector('.feeline').getBoundingClientRect();
      return { n: f.length, h: Math.round(r?.height || 0), gap: Math.round((r?.top || 0) - fee.bottom), open: !!document.querySelector('footer details.ra-more[open]'), end: Math.round(document.documentElement.scrollHeight - (r ? r.bottom + scrollY : 0)) }; });
    await page.close(); assert.equal(m.n, 1, 'one footer'); assert.ok(m.h > 0 && m.h <= max, `footer ${m.h} px`); assert.ok(!m.open, 'the link columns stay folded'); assert.ok(m.gap >= 16 && m.gap <= 80, `${m.gap} px between the fee line and the footer`); assert.ok(m.end <= 1, 'nothing under the footer');
  });
}

test('the header is the current site menu: Swap, Venues, Explorer, Build, More and the one action Open app, an icon on each', () => {
  const bar = CHROME.header.match(/<nav class="rh-nav[^"]*" aria-label="Main">([\s\S]*?)<\/nav>/)[1].replace(/<div class="rh-mp[\s\S]*?<\/div>(?=<\/div>)/g, '');
  const items = [...bar.matchAll(/<(?:a|button) class="rh-ml[^"]*"[^>]*>(<span class="rh-ic"[^>]*><svg[\s\S]*?<\/svg><\/span>)?([^<]+)/g)].map((m) => [m[2].trim(), !!m[1]]);
  assert.deepEqual(items, [['Swap', true], ['Venues', true], ['Explorer', true], ['Build', true], ['More', true]]);
  const acts = [...CHROME.header.matchAll(/<a class="[^"]*rh-act-main[^"]*" href="([^"]+)">(<span class="rh-ic"[^>]*><svg[\s\S]*?<\/svg><\/span>)?([^<]+)/g)].map((m) => [m[3].trim(), new URL(m[1]).origin, !!m[2]]);
  assert.ok(acts.length >= 1); for (const a of acts) assert.deepEqual(a, ['Open app', 'https://app.routerhouse.xyz', true]);
});
test('1440: the bar shows the five menu items and Open app, every target is at least 36 px (44 on touch), and every mark in the header and footer loads', { skip }, async () => {
  const page = await open(1440);
  const m = await page.evaluate(() => { const vis = (e) => e.getClientRects().length > 0; return {
    bar: [...document.querySelectorAll('header nav.rh-nav > a, header nav.rh-nav > .rh-mi > button')].filter(vis).map((e) => ({ t: e.textContent.trim(), icon: !!e.querySelector('svg'), h: Math.round(e.getBoundingClientRect().height) })),
    act: [...document.querySelectorAll('header .rh-act-main')].filter(vis).map((e) => ({ t: e.textContent.trim(), href: e.href, icon: !!e.querySelector('svg'), h: Math.round(e.getBoundingClientRect().height) })) }; });
  assert.deepEqual(m.bar.map((x) => x.t), ['Swap', 'Venues', 'Explorer', 'Build', 'More']); assert.ok(m.bar.every((x) => x.icon && x.h >= 44), JSON.stringify(m.bar));
  assert.equal(m.act.length, 1); assert.equal(m.act[0].t, 'Open app'); assert.ok(m.act[0].href.startsWith('https://app.routerhouse.xyz/') && m.act[0].icon && m.act[0].h >= 44, JSON.stringify(m.act));
  await page.evaluate(() => { document.querySelectorAll('footer details').forEach((d) => { d.open = true; }); scrollTo(0, document.documentElement.scrollHeight); }); await page.waitForTimeout(600);
  const broken = await page.evaluate(() => [...document.querySelectorAll('header img, footer img')].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute('src')));
  await page.close(); assert.deepEqual([...new Set(broken)], [], 'official marks that do not load');
});
test('390: the Menu sheet holds the same five items and Open app, 44 px rows', { skip }, async () => {
  const page = await open(390, 844); await page.click('header button[aria-label="Menu"]'); await page.waitForTimeout(400);
  const m = await page.evaluate(() => { const s = document.getElementById('rh-sheet'); const vis = (e) => e.getClientRects().length > 0; const rows = [...s.querySelectorAll('nav > a, nav > details > summary, nav > .rh-mi > button, nav > button, .rh-sh-act a')].filter(vis);
    return { open: !s.hidden, t: rows.map((e) => e.textContent.trim().split('\n')[0]), small: rows.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim()), sw: document.documentElement.scrollWidth <= document.documentElement.clientWidth }; });
  await page.close(); assert.ok(m.open, 'the sheet opens'); for (const w of ['Swap', 'Venues', 'Explorer', 'Build', 'More', 'Open app']) assert.ok(m.t.some((x) => x.startsWith(w)), `${w} in the sheet (${m.t.join(', ')})`); assert.deepEqual(m.small, []); assert.ok(m.sw);
});
test('theme: dark on a first visit with no flash (set by a head script before paint), then Dark, Light, System, remembered', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' }); const page = await ctx.newPage(); await page.route('https://**', (r) => r.abort());
  await page.goto(`${base}/`, { waitUntil: 'commit' }); const first = await page.evaluate(() => new Promise((r) => { const go = () => (document.body ? r(document.documentElement.dataset.theme) : requestAnimationFrame(go)); go(); }));
  assert.equal(first, 'dark', 'dark before the body paints, even when the system is light');
  await page.waitForLoadState('load'); await page.waitForTimeout(900); const seen = [];
  for (let i = 0; i < 3; i++) { await page.click('header .rh-themebtn'); seen.push(await page.evaluate(() => `${document.documentElement.dataset.themePref}/${document.documentElement.dataset.theme}`)); }
  assert.deepEqual(seen, ['light/light', 'system/light', 'dark/dark']);
  await page.click('header .rh-themebtn'); await page.reload({ waitUntil: 'load' }); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light', 'remembered');
  await ctx.close();
});

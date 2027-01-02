// Zayden's price chart in the token box: where it may stand, its colours, the way back to the box's own charts, and no further
// price-chart library beside the two that are the way back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, server, AERO } from './_harness.mjs';

const SRC = new URL('../src/', import.meta.url), PACKS = new URL('../../', import.meta.url);
const LIBRARY = /lightweight-charts|klinecharts|highcharts|apexcharts|react-financial-charts|trading-vue|tradingview-charting|amcharts|chartiq/i;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (/^(node_modules|dist|fixtures)$/.test(f) ? [] : walk(p)) : [p]; });
const path = (u) => u.pathname.replace(/^\/([A-Za-z]:)/, '$1');

test('no further price-chart library: only the two own charts that are the way back', () => {
  const users = walk(path(SRC)).filter((f) => /(from|import\()\s*'[^'.][^']*'/.test(readFileSync(f, 'utf8')) && [...readFileSync(f, 'utf8').matchAll(/(?:from|import\()\s*'([^'.][^']*)'/g)].some((m) => LIBRARY.test(m[1]))).map((f) => f.replace(/\\/g, '/').split('/src/')[1]).sort();
  assert.deepEqual(users, ['token/chart.ts', 'token/pro.ts']);
  for (const d of readdirSync(path(PACKS))) {
    const f = join(path(PACKS), d, 'package.json'); if (!existsSync(f)) continue; const j = JSON.parse(readFileSync(f, 'utf8'));
    const names = Object.keys({ ...j.dependencies, ...j.devDependencies, ...j.peerDependencies, ...j.optionalDependencies }).filter((n) => LIBRARY.test(n)).sort();
    assert.deepEqual(names, d === 'widget' ? ['klinecharts', 'lightweight-charts'] : [], `${d}/package.json`);
  }
});

// What the frame says is told by a stand-in for askzayden.xyz: this test is about the box, not about Zayden's drawing.
const STANDIN = '<!doctype html><body style="margin:0;height:500px">Stand-in<script>addEventListener("load",()=>parent.postMessage({zaydenChart:"height",height:512},"*"))</script>';
async function open({ host = 'app.routerhouse.xyz', attrs = `chain="base" token="${AERO.address}"`, zayden = STANDIN, width = 390, framed = false }) {
  const { srv, seen } = server({}); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const local = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width, height: 900 } }); const asked = [], errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'askzayden.xyz') { asked.push(u); return zayden === null ? r.abort() : r.fulfill({ contentType: 'text/html', body: zayden }); }
    if (u.hostname === 'api.routerhouse.xyz' || (u.hostname === host && u.pathname.startsWith('/dist/'))) { const a = await fetch(local + u.pathname + u.search); return r.fulfill({ status: a.status, headers: { 'content-type': a.headers.get('content-type'), 'access-control-allow-origin': '*' }, body: await a.text() }); }
    if (u.hostname === host) return r.fulfill({ contentType: 'text/html', body: framed && u.pathname === '/' ? `<iframe src="/in" style="width:380px;height:850px"></iframe>` : `<!doctype html><meta name=viewport content="width=device-width"><body><routerhouse-token ${attrs}></routerhouse-token><script type="module" src="/dist/token/routerhouse-token.js"></script>` });
    return r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"/>' });
  });
  await page.goto(`https://${host}/`);
  return { page, box: (framed ? page.frameLocator('iframe') : page).locator('routerhouse-token'), asked, seen, errors, close: async () => { await browser.close(); srv.close(); } };
}
const skip = !chromium && 'playwright not found';

test('on routerhouse.xyz: Zayden\'s chart, in the box\'s colours, one chart only', { skip }, async () => {
  for (const [layout, width, theme] of [['card', 390, 'dark'], ['terminal', 1440, 'light']]) {
    const t = await open({ attrs: `chain="base" token="${AERO.address}" layout="${layout}" theme="${theme}"`, width });
    try {
      await t.box.locator('iframe.zc').waitFor();
      await t.page.waitForFunction(() => document.querySelector('routerhouse-token').shadowRoot.querySelector('iframe.zc')?.style.height === '512px');
      const u = t.asked[0]; assert.equal(u.pathname, `/embed/pro/chart/base/${AERO.address}`); assert.equal(u.searchParams.get('theme'), theme);
      assert.match(u.searchParams.get('look'), theme === 'dark' ? /bg:181611.*primary:5bc26a.*c4:ff5c73/ : /bg:fffdf8.*primary:296d2d.*c4:c81e3a/);
      assert.equal(await t.box.locator('[data-chart], [data-pro], [data-feature~="pro-open"], [data-feature~="ranges"]').count(), 0, 'no second chart and no buttons for one');
      assert.match(await t.box.locator('.by').textContent(), /Chart: Zayden/); assert.equal(await t.box.locator('[data-live]').count(), layout === 'terminal' ? 1 : 0, 'the chart says itself how new it is');
      await t.page.waitForTimeout(8600); assert.equal(await t.box.locator('iframe.zc').count(), 1, 'it stays after the eight seconds'); assert.equal(t.asked.length, 1, 'and is not loaded again');
      assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
  }
});
test('silent for eight seconds (blocked, or an error page): the box\'s own charts come back', { skip }, async () => {
  for (const [layout, zayden, own] of [['card', null, '[data-chart] canvas'], ['terminal', '<p>Not found</p>', '[data-pro] canvas']]) {
    const t = await open({ attrs: `chain="base" token="${AERO.address}" layout="${layout}"`, zayden, width: layout === 'card' ? 390 : 1440 });
    try { await t.box.locator('iframe.zc').waitFor(); await t.box.locator(own).first().waitFor({ timeout: 15_000 }); assert.equal(await t.box.locator('iframe.zc').count(), 0); assert.doesNotMatch(await t.box.locator('.by').textContent(), /Zayden/); assert.deepEqual(t.errors, []); } finally { await t.close(); }
  }
});
test('somebody else\'s site, a page inside a frame, a chain Zayden does not read, and price-chart="classic": the own chart at once', { skip }, async () => {
  for (const o of [{ host: 'shop.example' }, { host: 'routerhouse.xyz.example' }, { framed: true }, { attrs: `chain="6714" token="${AERO.address}"` }, { attrs: `chain="base" token="${AERO.address}" price-chart="classic"` }]) {
    const t = await open(o); try { await t.box.locator('[data-chart] canvas').first().waitFor({ timeout: 6000 }); assert.equal(t.asked.length, 0, JSON.stringify(o)); } finally { await t.close(); }
  }
});

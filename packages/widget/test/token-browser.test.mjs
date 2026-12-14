// Real-browser test of <routerhouse-token> against answers recorded from the live API on 2026-12-14 (test/fixtures:
// AERO on Base, DEEP on Solana). A local server plays api.routerhouse.xyz with those recorded bodies; the page runs under a
// strict Content-Security-Policy (no inline style or script besides one nonce): a violation fails. No wallet prompt is
// reached. SHOTS=<dir> writes screenshots. Needs playwright(-core), else skipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

let chromium = null;
for (const id of ['playwright', 'playwright-core']) {
  try { chromium = createRequire(join(process.env.PW_FROM || process.cwd(), 'x.js'))(id).chromium; break; } catch { /* next */ }
}
const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), 'utf8'));
const AERO = fx('token-live-aero-base'); const DEEP = fx('token-live-deep-solana');
const DIST = new URL('../dist/token/', import.meta.url);
const RECIP = '0x1111111111111111111111111111111111111111';

function server(opts = {}) {
  const seen = []; let tradeCalls = 0;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); seen.push(u.pathname + u.search);
    const j = (code, b) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'x-api-key' }); res.end(JSON.stringify(b)); };
    if (req.method === 'OPTIONS') return j(204, {});
    if (u.pathname.startsWith('/dist/')) { const f = new URL(u.pathname.slice(6), new URL('../', DIST)); if (!existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(readFileSync(f)); }
    if (opts.down && u.pathname.startsWith('/v1/')) return j(500, { error: { code: 'INTERNAL', message: 'down' } });
    if (u.pathname === '/v1/chains') return j(200, { chains: AERO.chains.map((c) => ({ ...c, family: c.chainId === 'solana' ? 'solana' : 'evm', nativeToken: 'ETH', status: 'live', venues: 8, outsideVenues: 6, fillRouter: { address: null } })) });
    const m = u.pathname.match(/^\/v1\/launchpad\/tokens\/(\w+)\/(\w+)(\/candles|\/trades)?$/);
    if (m) {
      const d = m[1] === 'solana' ? DEEP : AERO;
      if (opts.unknown) return j(404, { error: { code: 'TOKEN_NOT_FOUND', message: 'No token with that address was found on this chain.' } });
      if (opts.unread) return j(200, m[3] === '/candles' ? { candles: [], source: 'none' } : m[3] === '/trades' ? { trades: [] } : { ...d.token, markets: [], market: null, coverage: { state: 'curve-not-read', launchpad: 'Virtuals Protocol', requestUrl: 'https://docs.routerhouse.xyz/launchpad-adapters#request' } });
      if (m[3] === '/candles') return j(200, d.candles);
      if (m[3] === '/trades') {
        tradeCalls++;
        const t = d.trades; if (opts.live && tradeCalls > 1) { const x = { ...t.trades[0], id: 'live-1', time: Date.now(), side: 'buy', usd: 900, priceUsd: t.trades[0].priceUsd * 1.5 }; return j(200, { ...t, trades: [x, ...t.trades] }); }
        return j(200, t);
      }
      return j(200, d.token);
    }
    if (u.pathname.startsWith('/v1/safety/')) return j(200, AERO.safety);
    if (u.pathname === '/v1/quote' && u.searchParams.get('chainId') === 'solana') return j(200, fx('quote-live-deep-solana'));
    if (u.pathname === '/v1/quote') return j(404, { error: { code: 'NO_ROUTE', message: 'no route' } });
    const attrs = u.searchParams.get('attrs') || `chain="base" token="${AERO.address}"`;
    const base = `http://127.0.0.1:${srv.address().port}`;
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': `default-src 'none'; script-src 'self' 'nonce-t3st'; style-src 'none'; connect-src ${base}; img-src data: https:` });
    res.end(`<!doctype html><meta name=viewport content="width=device-width"><body>
<routerhouse-token ${attrs} base-url="${base}"></routerhouse-token>
<script nonce="t3st">window.csp = []; document.addEventListener('securitypolicyviolation', (e) => window.csp.push(e.violatedDirective + ' ' + e.blockedURI));</script>
<script type="module" src="/dist/token/routerhouse-token.js"></script>`);
  });
  return { srv, seen };
}
async function open(opts, attrs, vp = { width: 390, height: 900 }, pre) {
  const { srv, seen } = server(opts); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const page = await browser.newPage({ viewport: vp });
  const marks = []; const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console: ' + m.text()); }); page.on('requestfailed', (r) => errors.push('REQFAIL ' + r.url())); page.on('response', (r) => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  await page.route('https://**/*', (r) => { const u = r.request().url(); if (/routerhouse\.xyz\/(marks|chains)/.test(u)) marks.push(u); return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#888"/></svg>' }); });
  if (pre) await pre(page);
  await page.goto(`http://127.0.0.1:${srv.address().port}/?attrs=${encodeURIComponent(attrs ?? '')}`);
  return { page, seen, marks, errors, close: async () => { if (process.env.TB_DEBUG) console.log(JSON.stringify({ seen, errors }, null, 1)); await browser.close(); srv.close(); } };
}
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, name + '.png'), fullPage: true }); };
const skip = !chromium && 'playwright not found';

test('card: header, lazy chart with venue marks, trades, swap beside it with the fee passed through (strict CSP)', { skip }, async () => {
  const t = await open({}, `chain="base" token="${AERO.address}" fee-bps="50" fee-recipient="${RECIP}" referral="rh-demo" swap="open"`);
  try {
    const host = t.page.locator('routerhouse-token');
    await host.locator('[data-feature~="price-roll"]').waitFor();
    assert.equal(await host.locator('.sym').textContent().then((s) => s.trim().split(' ')[0]), 'AERO');
    assert.equal(await host.locator('[data-feature~="price-roll"]').textContent(), '$0.3372');
    assert.match(await host.locator('[data-feature~="change24h"]').textContent(), /-0\.17% 24 h/);
    assert.match(await host.locator('[data-feature~="mcap"]').textContent(), /\$677\.55M/);
    assert.equal(await host.locator('[data-feature~="holders"]').count(), 0, 'holders null in the API answer: tile hidden');
    // the chart chunk is lazy: it is requested after the first paint, then a canvas is drawn
    await host.locator('[data-chart] canvas').first().waitFor();
    assert.ok(t.seen.some((s) => /candles\?interval=15m/.test(s)));
    // each trade marker shows the official venue mark (routerhouse.xyz/marks/venues/uniswap.svg)
    await host.locator('button.vm').first().waitFor();
    assert.ok(await host.locator('button.vm').count() >= 1);
    assert.ok(t.marks.some((u) => u.endsWith('/marks/venues/uniswap.svg')), 'the official Uniswap mark was asked for');
    assert.match(await host.locator('button.vm').first().getAttribute('aria-label'), /(Bought|Sold|trades)/);
    // swap box beside the chart: locked to the token, fee + recipient passed exactly, referral on the app link
    const sw = host.locator('routerhouse-swap');
    assert.equal(await sw.getAttribute('lock'), 'buy'); assert.equal(await sw.getAttribute('buy'), AERO.address);
    assert.equal(await sw.getAttribute('fee-bps'), '50'); assert.equal(await sw.getAttribute('fee-recipient'), RECIP);
    assert.match(await host.locator('a[href*="ref=rh-demo"]').first().getAttribute('href'), /app\.routerhouse\.xyz\/\?chain=8453&buy=0x940181/);
    assert.equal(await sw.locator('[data-fee="ok"]').count(), 1, 'Base has integrator fees open: the fee line says it is sent');
    // safety is a folded checklist, pressure and route strip are drawn from the trades
    await host.locator('[data-feature~="safety"]').waitFor();
    assert.match(await host.locator('[data-feature~="safety"] summary').first().textContent(), /6 passed, 1 found/);
    assert.ok(await host.locator('[data-feature~="pressure"] .pbar').count());
    assert.ok(await host.locator('[data-feature~="route-strip"] .route').count());
    // 44 px targets and no horizontal overflow at 390
    for (const b of await host.locator(".toolbar .tabs button").all()) { const bb = await b.boundingBox(); assert.ok(bb && bb.height >= 44, await b.textContent() + " " + JSON.stringify(bb)); }
    assert.ok(await t.page.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll at 390');
    assert.deepEqual(await t.page.evaluate(() => window.csp), [], 'no CSP violation');
    assert.deepEqual(t.errors, []);
    await shot(t.page, 'card-390');
  } finally { await t.close(); }
});

test('sparse token (DEEP on Solana), card: a stepped area with the trades, never a field of dots', { skip }, async () => {
  const t = await open({}, `chain="solana" token="${DEEP.address}"`, { width: 390, height: 900 });
  try {
    const host = t.page.locator('routerhouse-token');
    await host.locator('[data-chart] canvas').first().waitFor();
    assert.ok(await host.locator('.chartbox.sparse').count(), 'sparse candles: stepped line');
    assert.ok(t.marks.some((u) => u.endsWith('/marks/venues/deep.png')), 'DeepSwap shows its official mark');
    assert.ok(await host.locator('[data-feature~="holders"]').count() === 1 || DEEP.token.holders == null);
    const box = await host.locator('.box').boundingBox(); assert.ok(box.height <= 760, `card is ${box.height} px at 390`);
    // an unknown or unloadable token logo is the RouterHouse kit mark, never an empty circle
    await host.locator('.logos .logo').first().waitFor();
    assert.equal(await host.locator('.logos .logo:not(.kit):not([src])').count(), 0, 'no empty logo circle');
    await shot(t.page, 'card-390-deep');
  } finally { await t.close(); }
});

const PRO_CHUNK = readdirSync(DIST).filter((f) => f.endsWith('.js') && readFileSync(new URL(f, DIST), 'utf8').includes('rhMeasure'))[0];
test('terminal: the pro chart is the chart; intervals, indicators, drawings, keys, touch, saved per token (strict CSP)', { skip }, async () => {
  const t = await open({}, `chain="solana" token="${DEEP.address}" layout="terminal"`, { width: 1440, height: 1000 });
  try {
    const host = t.page.locator('routerhouse-token');
    await host.locator('[data-pro] canvas').first().waitFor();
    assert.equal(await host.locator('[data-chart]').count(), 0, 'terminal loads no second chart');
    assert.ok(t.seen.some((u) => u.endsWith(PRO_CHUNK)), 'the pro chunk was requested');
    assert.ok(t.marks.some((u) => u.endsWith('/marks/venues/deep.png')), 'DeepSwap shows its official mark under the pro chart');
    assert.equal(await host.locator('.terminal').count(), 1);
    // all six intervals go to the candles route
    for (const iv of ['1m', '5m', '1h', '4h', '1d', '15m']) { await host.locator(`[data-feature~="pro-intervals"][data-id="${iv}"]`).click(); await t.page.waitForTimeout(250); }
    for (const iv of ['1m', '5m', '15m', '1h', '4h', '1d']) assert.ok(t.seen.some((u) => u.includes(`candles?interval=${iv}`)), `interval ${iv} requested`);
    // chart types, scale, indicators in panes
    for (const id of ['ha', 'baseline', 'candles']) { await host.locator('button[aria-label="Chart type"]').click(); await host.locator(`.pmenu .pt[data-id="${id}"]`).click(); }
    assert.equal(await host.locator('select').count(), 0, 'no native select in the chart controls');
    await host.locator('[data-feature~="pro-scale"][data-id="log"]').click(); await host.locator('[data-feature~="pro-scale"][data-id="pct"]').click(); await host.locator('[data-feature~="pro-scale"][data-id="auto"]').click();
    await host.locator('button[aria-label="Indicators"]').click();
    for (const id of ['MA', 'EMA', 'VWAP', 'BOLL', 'RSI', 'MACD']) await host.locator(`.pmenu .pt[data-id="${id}"]`).click();
    await t.page.keyboard.press('Escape');
    // drawing with the mouse, undo, saved per token
    const pl = await host.locator('.pplot').boundingBox();
    await host.locator('[data-tool="trend"]').click(); await t.page.mouse.click(pl.x + 200, pl.y + 100); await t.page.mouse.click(pl.x + 420, pl.y + 60);
    await host.locator('[data-tool="measure"]').click(); await t.page.mouse.click(pl.x + 150, pl.y + 120); await t.page.mouse.click(pl.x + 300, pl.y + 70); await t.page.mouse.click(pl.x + 300, pl.y + 70);
    const key = () => t.page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('rh-token-draw')); return k ? JSON.parse(localStorage.getItem(k)) : []; });
    const n1 = (await key()).length; assert.ok(n1 >= 1, `drawings saved (${n1})`);
    await host.locator('.pro').focus(); await t.page.keyboard.press('Control+z');
    assert.equal((await key()).length, n1 - 1, 'undo removes the last drawing');
    // legend, fullscreen button, no sideways scroll, no CSP violation
    assert.match(await host.locator('[data-feature~="crosshair"]').textContent(), /DEEP.*O .*H .*L .*C .*V /s);
    assert.ok(await host.locator('[data-feature~="fullscreen"]').count());
    assert.deepEqual(await t.page.evaluate(() => window.csp), [], 'no CSP violation');
    assert.deepEqual(t.errors, []);
    await shot(t.page, 'pro-terminal-1440');
  } finally { await t.close(); }
});

test('card: the pro chart loads only on "Open pro chart"; tools sit in a bottom row on a phone', { skip }, async () => {
  const t = await open({}, `chain="base" token="${AERO.address}"`, { width: 390, height: 844 });
  try {
    const host = t.page.locator('routerhouse-token');
    await host.locator('[data-chart] canvas').first().waitFor();
    assert.ok(!t.seen.some((u) => u.endsWith(PRO_CHUNK)), 'the pro chunk is not requested before the click');
    await host.locator('[data-feature~="pro-open"]').click();
    await host.locator('[data-pro] canvas').first().waitFor();
    assert.ok(t.seen.some((u) => u.endsWith(PRO_CHUNK)), 'the pro chunk is requested after the click');
    const top = (await host.locator('.prail').boundingBox()).y; const pl = await host.locator('.pplot').boundingBox();
    assert.ok(top > pl.y + pl.height - 2, 'phone: the tool rail is under the chart');
    for (const b of await host.locator('.prail .pb').all()) assert.ok((await b.boundingBox()).height >= 44);
  } finally { await t.close(); }
});

test('states: unknown token, API down with retry, unread launchpad with the request link', { skip }, async () => {
  let t = await open({ unknown: true }, `chain="base" token="${AERO.address}"`);
  try { await t.page.locator('routerhouse-token .state').waitFor(); assert.match(await t.page.locator('routerhouse-token .state strong').textContent(), /Token not found/); assert.equal(await t.page.locator('routerhouse-token canvas').count(), 0); } finally { await t.close(); }
  t = await open({ down: true }, `chain="base" token="${AERO.address}"`);
  try { await t.page.locator('routerhouse-token .state button').waitFor(); assert.match(await t.page.locator('routerhouse-token .state strong').textContent(), /not reachable/); } finally { await t.close(); }
  t = await open({ unread: true }, `chain="base" token="${AERO.address}"`);
  try {
    await t.page.locator('routerhouse-token [data-feature~="unread-state"]').waitFor();
    assert.equal(await t.page.locator('routerhouse-token [data-feature~="unread-state"] strong').textContent(), 'Virtuals Protocol curve is not read yet');
    assert.match(await t.page.locator('routerhouse-token [data-feature~="unread-state"] a').getAttribute('href'), /launchpad-adapters#request/);
    assert.equal(await t.page.locator('routerhouse-token routerhouse-swap').count(), 1, 'the swap box stays usable');
    assert.equal(await t.page.locator('routerhouse-token canvas').count(), 0, 'no empty chart is drawn');
  } finally { await t.close(); }
  t = await open({}, `chain="base" token="0x123"`);
  try { await t.page.locator('routerhouse-token .state').waitFor(); assert.match(await t.page.locator('routerhouse-token .state strong').textContent(), /Token not found/); } finally { await t.close(); }
});

test('live: a new trade arrives on the next poll, drops onto the chart as a venue mark and toasts', { skip }, async () => {
  const t = await open({ live: true }, `chain="base" token="${AERO.address}"`, { width: 390, height: 900 }, (p) => p.clock.install());
  try {
    const host = t.page.locator('routerhouse-token');
    await host.locator('button.vm').first().waitFor();
    await t.page.clock.runFor(8500);
    await host.locator('.toast').first().waitFor();
    assert.match(await host.locator('.toast').first().textContent(), /Buy \$900\.00 at Uniswap v3/);
    assert.ok(await host.locator('.toast.m').count(), 'a big buy is a milestone');
  } finally { await t.close(); }
});

test('reduced motion: no toasts, no animation', { skip }, async () => {
  const t = await open({ live: true }, `chain="base" token="${AERO.address}"`, { width: 390, height: 900 }, async (p) => { await p.emulateMedia({ reducedMotion: 'reduce' }); await p.clock.install(); });
  try {
    await t.page.locator('routerhouse-token button.vm').first().waitFor(); await t.page.clock.runFor(8500);
    assert.equal(await t.page.locator('routerhouse-token .toast').count(), 0);
  } finally { await t.close(); }
});

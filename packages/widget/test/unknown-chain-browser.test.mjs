// A chain or coin the box does not know must never become another one (found 2026-12-27: chain="solana" sold ETH for USDC
// on Base). Real browser, local stand-in for the API. No form, no quote, no order; one short line and a console message.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium, server } from './_harness.mjs';

const skip = !chromium && 'playwright not found';
const DEEP = 'pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn';
const AERO = '0x940181a94a35a4569e4529a3cdfb74e38fd98631';
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const LIVE = [[1, 'Ethereum', 'ETH'], [56, 'BNB Chain', 'BNB'], [4663, 'Robinhood Chain', 'ETH'], [8453, 'Base', 'ETH'], [42161, 'Arbitrum One', 'ETH']];
const js = (f) => readFileSync(new URL(`../dist/${f}`, import.meta.url), 'utf8');

async function open(html, fn, { file = 'routerhouse-widget.js', chains = true, busy = 0, busyCode = 429, retryAfter = 0 } = {}) {
  const asked = []; const logs = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const j = (code, b) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (u.pathname === '/w.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(js(file)); }
    if (u.pathname.startsWith('/v1/')) asked.push(u.pathname + u.search);
    if (u.pathname === '/v1/chains') return chains ? j(200, { chains: LIVE.map(([chainId, name, nativeToken]) => ({ chainId, name, nativeToken, family: 'evm', status: 'live' })) }) : j(500, { error: { code: 'INTERNAL', message: 'down' } });
    if (u.pathname.startsWith('/v1/tokens/') && busy-- > 0) { if (retryAfter) { res.setHeader('retry-after', String(retryAfter)); res.setHeader('access-control-expose-headers', 'Retry-After'); } return j(busyCode, { error: { code: busyCode === 429 ? 'RATE_LIMITED' : 'UPSTREAM_UNAVAILABLE', message: 'later' } }); }
    if (u.pathname === '/v1/tokens/42161/0x1111111111111111111111111111111111111111') return j(200, { chainId: 42161, address: '0x1111111111111111111111111111111111111111', symbol: 'COIN', decimals: 18 });
    if (u.pathname.startsWith('/v1/')) return j(404, { error: { code: 'NO_ROUTE', message: 'no route' } });
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><body>${html.replaceAll('BASE', `http://127.0.0.1:${srv.address().port}`)}<script src="/w.js"></script>`);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage(); page.on('console', (m) => logs.push(m.text())); page.on('pageerror', (e) => logs.push('PAGE ERROR ' + e.message));
    await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForTimeout(900);
    await fn({ page, asked, logs, trades: () => asked.filter((x) => /quote|order/.test(x)) });
    assert.deepEqual(logs.filter((l) => l.startsWith('PAGE ERROR')), []);
  } finally { await browser.close(); srv.close(); }
}
const text = (page, tag = 'routerhouse-swap') => page.evaluate((t) => { const r = document.querySelector(t).shadowRoot; return [...r.children].filter((x) => x.tagName !== 'STYLE').map((x) => x.textContent).join(' ').trim(); }, tag);
const swap = (a) => `<routerhouse-swap base-url="BASE" ${a}></routerhouse-swap>`;
const CHAIN_LINE = 'This chain is not available in this box yet'; const TOKEN_LINE = 'This token is not available in this box yet';

for (const [name, attrs, value] of [
  ['solana', 'chain="solana"', 'solana'], ['solana with a coin', `chain="solana" sell="SOL" buy="${DEEP}"`, 'solana'], ['a misspelt name', 'chain="xyz"', 'xyz'],
  ['a chain not served', 'chain="137"', '137'], ['an empty value', 'chain=""', ''], ['a Base pair on an unknown chain', `chain="solana" sell="ETH" buy="${USDC}" lock="pair"`, 'solana'],
]) test(`swap box, ${name}: no form, no quote, one line`, { skip }, () => open(swap(attrs), async ({ page, trades, logs }) => {
  assert.equal(await text(page), CHAIN_LINE);
  assert.equal(await page.locator('routerhouse-swap button, routerhouse-swap input').count(), 0);
  assert.deepEqual(trades(), []);
  assert.equal(logs.filter((l) => l === `RouterHouse: This chain is not available in this box yet ${value}`).length, 1, logs.join('\n'));
}));

for (const [name, attrs] of [['a misspelt coin to buy', 'chain="8453" buy="UDSC"'], ['a misspelt coin to sell', 'chain="8453" sell="ETHH"'], ['a coin of another chain', 'chain="56" buy="USDG"'], ['a Solana mint on Base', `chain="8453" buy="${DEEP}"`]])
  test(`swap box, ${name}: no form, no quote, one line`, { skip }, () => open(swap(attrs), async ({ page, trades, logs }) => {
    assert.equal(await text(page), TOKEN_LINE); assert.deepEqual(trades(), []); assert.ok(logs.some((l) => l.includes('This token is not available')));
  }));

test('swap box: an unknown chain stays unknown when the chain list cannot be read', { skip }, () => open(swap('chain="solana"'), async ({ page, trades }) => {
  assert.equal(await text(page), CHAIN_LINE); assert.deepEqual(trades(), []);
}, { chains: false }));

test('swap box: a known chain works as before, by number, by name, not set, and one only the live list knows', { skip }, async () => {
  for (const [attrs, id] of [['', 8453], ['chain="8453"', 8453], ['chain="base"', 8453], ['chain="BNB"', 56], ['chain="56"', 56], ['chain="42161" buy="0x1111111111111111111111111111111111111111"', 42161]])
    await open(swap(attrs + ' amount="1"'), async ({ page, trades, logs }) => {
      assert.ok(await page.locator('routerhouse-swap input').count(), attrs); assert.ok(trades().length, attrs);
      assert.ok(trades().every((x) => x.includes(`chainId=${id}&`)), attrs + ' ' + trades()); assert.deepEqual(logs.filter((l) => l.includes('not available')), []);
    });
});

// A coin lookup the API was too busy to answer says nothing about the coin (found 2026-12-27 on the token box demo: one 429 left
// "That token address was not found on this chain" for good, with no price, no fee row and no way to trade).
const COIN = 'chain="42161" buy="0x1111111111111111111111111111111111111111" amount="1"';
for (const busyCode of [429, 503]) test(`swap box: a coin lookup answered ${busyCode} is asked again, and the box never says the coin does not exist`, { skip }, () => open(swap(COIN), async ({ page, asked, trades }) => {
  const seen = []; for (let i = 0; i < 30 && !trades().length; i++) { seen.push(await text(page)); await page.waitForTimeout(400); }
  assert.ok(!seen.some((t) => /was not found/.test(t)), 'never "not found": ' + seen.at(-1)); assert.ok(seen.some((t) => /busy/i.test(t)), seen[0]);
  assert.ok(trades().length, 'the price is asked once the coin is known'); assert.match(await text(page), /COIN/);
  assert.ok(asked.filter((x) => x.startsWith('/v1/tokens/')).length <= 4, asked.join(' '));
}, { busy: 1, busyCode }));
test('swap box: a busy API that names a wait (Retry-After) is not asked before it, and "Try again" asks at once', { skip }, () => open(swap(COIN), async ({ page, asked, trades }) => {
  const reads = () => asked.filter((x) => x.startsWith('/v1/tokens/')).length;
  await page.waitForTimeout(7000); const before = reads(); assert.match(await text(page), /busy/i); assert.ok(before <= 2, 'asked before the wait was over: ' + asked.join(' ')); assert.deepEqual(trades(), []);
  await page.locator('routerhouse-swap').getByRole('button', { name: 'Try again' }).click(); await page.waitForTimeout(2500);
  assert.ok(reads() > before); assert.ok(trades().length, 'the price is asked after the button'); assert.match(await text(page), /COIN/);
}, { busy: 1, retryAfter: 30 }));
test('swap box: a coin the chain does not have still says so, and is not asked again', { skip }, () => open(swap('chain="42161" buy="0x2222222222222222222222222222222222222222" amount="1"'), async ({ page, asked, trades }) => {
  await page.waitForTimeout(6000); assert.match(await text(page), /That token address was not found on this chain/); assert.deepEqual(trades(), []);
  assert.ok(asked.filter((x) => x.startsWith('/v1/tokens/')).length <= 2, asked.join(' '));
}));

test('swap box: changing the chain to an unknown one takes the form away, a known one brings it back', { skip }, () => open(swap('chain="8453" amount="1"'), async ({ page, asked, trades }) => {
  assert.ok(trades().length); asked.length = 0;
  await page.evaluate(() => { const w = document.querySelector('routerhouse-swap'); w.setAttribute('chain', 'solana'); w.setAttribute('amount', '5'); w.setAttribute('theme', 'light'); });
  await page.waitForTimeout(700); assert.equal(await text(page), CHAIN_LINE); assert.deepEqual(trades(), []);
  await page.evaluate(() => document.querySelector('routerhouse-swap').setAttribute('chain', '56'));
  await page.waitForTimeout(900); assert.ok(await page.locator('routerhouse-swap input').count()); assert.ok(trades().length && trades().every((x) => x.includes('chainId=56&')));
}));

for (const [name, attrs] of [['solana', `chain="solana" buy="${DEEP}"`], ['xyz with a Base coin', `chain="xyz" buy="${AERO}"`], ['a misspelt coin', 'chain="8453" buy="AEROO"'], ['no coin named', 'chain="8453"']])
  test(`Buy button, ${name}: opens no form and asks no price`, { skip }, () => open(`<routerhouse-buy base-url="BASE" ${attrs}></routerhouse-buy>`, async ({ page, asked, trades }) => {
    await page.evaluate(() => document.querySelector('routerhouse-buy').shadowRoot.querySelector('button').click()); await page.waitForTimeout(900);
    assert.equal(await page.locator('routerhouse-swap input').count(), 0); assert.deepEqual(trades(), []); assert.ok(!asked.some((x) => x.includes('/8453/') && name.startsWith('xyz')));
    assert.match(await page.evaluate(() => { const f = (r) => [...r.querySelectorAll('*')].flatMap((e) => (e.shadowRoot ? [e.shadowRoot.textContent, f(e.shadowRoot)] : [])).join(' '); return f(document); }), /is not available in this box yet/);
  }));

test('Buy button on a known chain opens that chain', { skip }, () => open(`<routerhouse-buy base-url="BASE" chain="56" buy="USDT" amount="1"></routerhouse-buy>`, async ({ page, trades }) => {
  await page.evaluate(() => document.querySelector('routerhouse-buy').shadowRoot.querySelector('button').click()); await page.waitForTimeout(900);
  assert.ok(trades().length && trades().every((x) => x.includes('chainId=56&')));
}));

test('token picker of the kit: an unknown chain lists no coin of Base', { skip }, () => open('<routerhouse-token-picker base-url="BASE" chain="solana"></routerhouse-token-picker>', async ({ page }) => {
  const t = await page.evaluate(() => { const p = document.querySelector('routerhouse-token-picker'); p.open?.(); return p.shadowRoot.textContent; });
  assert.doesNotMatch(t.replace(/\{[^}]*\}/g, ''), /USDC|WETH/); assert.match(t, new RegExp(CHAIN_LINE));
}, { file: 'routerhouse-kit.js' }));

for (const [name, attrs] of [['a misspelt chain', `chain="solanna" token="${DEEP}"`], ['a Base coin on an unknown chain', `chain="xyz" token="${AERO}"`]])
  test(`token box, ${name}: no data of another chain, no swap box`, { skip }, async () => {
    const { srv, seen } = server(); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const browser = await chromium.launch();
    try {
      const page = await browser.newPage(); const logs = []; page.on('console', (m) => logs.push(m.text()));
      await page.goto(`http://127.0.0.1:${srv.address().port}/?attrs=${encodeURIComponent(attrs)}`); await page.waitForTimeout(1200);
      assert.equal(await page.locator('routerhouse-swap').count(), 0); assert.match(await text(page, 'routerhouse-token'), /Token not found/);
      assert.ok(!seen.some((x) => /^\/v1\/(quote|order|launchpad|safety)/.test(x)), seen.join(' ')); assert.ok(logs.some((l) => l.includes('This chain is not available')));
    } finally { await browser.close(); srv.close(); }
  });

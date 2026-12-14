// Real-browser test of the embeddable parts: lock="buy" / lock="pair", coin facts with the mini chart, the site fee shown
// as "coming soon" (never sent), the curve note, and <routerhouse-buy> opening the locked swap sheet. The page runs under
// a strict Content-Security-Policy (no inline styles, scripts only from 'self' plus one nonce): any violation fails.
// Needs playwright (or playwright-core); skipped otherwise. SHOTS=<dir> writes screenshots at 390 / 1440, dark / light.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

let chromium = null;
for (const id of ['playwright', 'playwright-core']) {
  try { chromium = createRequire(join(process.env.PW_FROM || process.cwd(), 'x.js'))(id).chromium; break; } catch { /* next */ }
}
const COIN = '0xaAaAaAaaAaAaAaaAaAAAAAAAAaaaAaAaAaaAaaAa';
const BARE = '0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB';
const now = Date.now();
const FACTS = {
  chainId: 8453, address: COIN, symbol: 'MOON', name: 'Moon Coin', decimals: 18, logo: null, testToken: null,
  priceUsd: 0.01997, unpriced: false, price: { usd: 0.01997, source: 'routerhouse-quote', text: 'From a $20 RouterHouse buy quote' },
  marketCapUsd: 19970000, marketCap: { usd: 19970000, basis: 'fully-diluted', text: 'Price x total supply' },
  liquidity: { usd: 312, thin: true, pool: null, text: 'Thin: about $312 in the pool.' },
  change24hPct: 12.5,
  chart: { range: '24h', source: 'routerhouse-samples', text: 'RouterHouse quote prices', points: Array.from({ length: 24 }, (_, i) => [now - (23 - i) * 3600000, 0.0177 + Math.sin(i / 3) * 0.001 + i * 0.0001]) },
  curve: { onCurve: false, venue: null, graduatesTo: null, routing: 'not-listed', text: 'No launchpad curve is routed on this chain yet.' }, notes: [],
};
const BARE_FACTS = { ...FACTS, address: BARE, symbol: 'BARE', name: 'Bare', priceUsd: null, unpriced: true, price: null, marketCapUsd: null, marketCap: null, liquidity: null, change24hPct: null, chart: { range: '24h', points: [], source: 'none', text: 'No price history yet.' } };
const QUOTE = (out) => ({ chainId: 8453, inputToken: '0x0000000000000000000000000000000000000000', outputToken: out, inAmount: '10000000000000000', outAmount: '1234500000000000000000', minOutAmount: '1230000000000000000000', slippageBps: 30, slippageMode: 'auto', priceImpactBps: 4, route: { venue: 'UNISWAP_V3', via: 'fill-router', contract: '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6', legs: [] }, venues: [{ venue: 'UNISWAP_V3', name: 'Uniswap v3', via: 'fill-router', outAmount: '1234500000000000000000', netOutAmount: '1234000000000000000000', gasCostInOutputToken: '1', chosen: true, vsChosenBps: 0 }], routerFee: { bps: 15, amount: '1', token: '0x0000000000000000000000000000000000000000', readFrom: null, note: '' }, platformFee: { supported: false, note: '' }, gas: {}, notes: [], fairPrice: { verdict: 'none', code: 'no-reference', text: 'No independent price for this token.' }, safety: { summary: 'not-checked', summaryText: 'Not checked.', risks: [], outputToken: { stock: false }, inputToken: { stock: false } }, tradable: true, tradableReason: null });

function server() {
  const js = readFileSync(new URL('../dist/routerhouse-widget.js', import.meta.url), 'utf8');
  const seen = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    seen.push(u.pathname + u.search);
    const j = (code, b) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'x-api-key' }); res.end(JSON.stringify(b)); };
    if (req.method === 'OPTIONS') return j(204, {});
    if (u.pathname === '/w.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(js); }
    // the chain list as /v1/chains answered on 2026-12-14: integrator fees open on Base (cap 100 bps)
    if (u.pathname === '/v1/chains') return j(200, { chains: [{ chainId: 8453, name: 'Base', family: 'evm', nativeToken: 'ETH', status: 'live', venues: 8, outsideVenues: 6, routerFeeBps: 15, gullyCorePoolFeeBps: 0, fillRouter: { address: null }, integratorFees: { open: true, maxBps: 100 } }] });
    if (u.pathname === `/v1/tokens/8453/${COIN}`) return j(200, FACTS);
    if (u.pathname === `/v1/tokens/8453/${BARE}`) return j(200, BARE_FACTS);
    if (u.pathname === '/v1/quote') return u.searchParams.get('outputToken')?.toLowerCase() === BARE.toLowerCase() ? j(404, { error: { code: 'NO_ROUTE', message: 'no route' } }) : j(200, QUOTE(u.searchParams.get('outputToken')));
    const theme = u.searchParams.get('theme') || 'dark';
    const bg = theme === 'light' ? '#FBF5E9' : '#0F0E0B';
    const base = `http://127.0.0.1:${srv.address().port}`;
    const mode = u.searchParams.get('mode') || 'swap';
    const body = mode === 'buy'
      ? `<routerhouse-buy chain="8453" buy="${COIN}" base-url="${base}" theme="${theme}"></routerhouse-buy>`
      : mode === 'bare'
        ? `<routerhouse-swap chain="8453" sell="ETH" buy="${BARE}" lock="buy" base-url="${base}" theme="${theme}" amount="0.01"></routerhouse-swap>`
        : `<routerhouse-swap chain="8453" sell="ETH" buy="${COIN}" lock="${u.searchParams.get('lock') || 'buy'}" fee-bps="50" fee-recipient="0x1111111111111111111111111111111111111111" base-url="${base}" theme="${theme}" amount="0.01"></routerhouse-swap>`;
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': `default-src 'none'; script-src 'self' 'nonce-t3st'; style-src 'none'; connect-src ${base}; img-src data: https:` });
    res.end(`<!doctype html><meta name=viewport content="width=device-width"><body data-bg="${bg}">${body}
<script nonce="t3st">document.body.style.cssText = 'margin:24px;background:${bg}'; window.csp = []; document.addEventListener('securitypolicyviolation', (e) => window.csp.push(e.violatedDirective + ' ' + e.blockedURI));</script>
<script src="/w.js"></script>`);
  });
  return { srv, seen };
}

test('embed: lock, coin facts, site fee coming soon, curve note, buy button sheet (strict CSP)', { skip: !chromium && 'playwright not found' }, async () => {
  const { srv, seen } = server();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + '?lock=buy');
    const w = page.locator('routerhouse-swap');
    // lock="buy": the bought token is a fixed label (no picker), the chain is fixed, no flip; the sold token can change
    await w.locator('[data-locked="buy"]').waitFor();
    assert.match(await w.locator('[data-locked="buy"]').textContent(), /MOON/);
    assert.equal(await w.locator('button.pick[aria-label^="Token you buy:"]').count(), 0);
    assert.equal(await w.locator('button.pick[aria-label^="Token you sell:"]').count(), 1);
    assert.equal(await w.locator('button.pick[aria-label^="Chain:"]').isDisabled(), true);
    assert.equal(await w.locator('.flip').isHidden(), true);
    // coin facts: USD price, 24 h change, market cap, liquidity with Thin, a drawn mini chart
    const coin = w.locator('.coin');
    await coin.waitFor();
    assert.equal(await coin.locator('[data-fact="price"]').textContent(), '$0.01997');
    assert.equal(await coin.locator('[data-fact="change"]').textContent(), '+12.50% 24h');
    assert.match(await coin.locator('[data-fact="mcap"]').textContent(), /Market cap\$19\.97M/);
    assert.match(await coin.locator('[data-fact="liquidity"]').textContent(), /\$312Thin/);
    assert.equal(await coin.locator('svg.spark path').count(), 1);
    assert.equal(await coin.locator('[data-fact="curve"]').count(), 0);
    // the site fee: Base has integrator fees open (read from /v1/chains), so it is shown as part of the quote and sent
    await w.locator('.venues .v.on').waitFor();
    assert.match(await w.locator('[data-fee="ok"]').textContent(), /Site fee 0\.5%, paid to 0x1111…1111 in the same transactionshown in the quote before you sign/);
    assert.ok(seen.some((s) => s.startsWith('/v1/quote')), 'a quote was asked');
    assert.ok(seen.some((s) => s.startsWith('/v1/quote') && /platformFeeBps=50/.test(s) && /feeRecipient=0x1111111111111111111111111111111111111111/i.test(s)), 'the fee reaches the quote');
    assert.match(await w.locator('.venues').textContent(), /after network fee/);
    // lock="pair": both sides are fixed labels
    const p2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p2.goto(base + '?lock=pair');
    await p2.locator('routerhouse-swap [data-locked="sell"]').waitFor();
    assert.equal(await p2.locator('routerhouse-swap button.pick[aria-label^="Token you sell:"]').count(), 0);
    assert.equal(await p2.locator('routerhouse-swap .flip').isHidden(), true, 'no flip under lock="pair" either');
    await p2.close();
    // an unpriced coin with no route: "Unpriced", never $0, and the honest launchpad note
    const p3 = await browser.newPage({ viewport: { width: 390, height: 900 } });
    await p3.goto(base + '?mode=bare');
    const w3 = p3.locator('routerhouse-swap');
    await w3.locator('.coin').waitFor();
    assert.equal(await w3.locator('[data-fact="price"]').textContent(), 'Unpriced');
    assert.match(await w3.locator('[data-fact="mcap"]').textContent(), /unpriced/);
    await w3.locator('[role="status"].err').waitFor();
    assert.match(await w3.locator('[role="status"].err').textContent(), /launchpad curve/);
    await p3.close();
    // <routerhouse-buy>: "Buy $MOON", opens the sheet with the pair locked, Escape closes it
    const p4 = await browser.newPage({ viewport: { width: 390, height: 900 } });
    const e4 = []; p4.on('pageerror', (e) => e4.push(e.message));
    await p4.goto(base + '?mode=buy');
    const b = p4.locator('routerhouse-buy');
    await b.locator('button.buy', { hasText: 'Buy $MOON' }).waitFor();
    await b.locator('button.buy').click();
    const inner = b.locator('dialog routerhouse-swap');
    await inner.locator('[data-locked="buy"]').waitFor();
    assert.equal(await inner.getAttribute('lock'), 'pair');
    assert.equal(await inner.locator('button.pick[aria-label^="Token you sell:"]').count(), 0);
    await p4.keyboard.press('Escape');
    await b.locator('dialog').waitFor({ state: 'hidden' });
    assert.deepEqual(e4, []);
    assert.deepEqual(await p4.evaluate(() => window.csp), []);
    await p4.close();
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'no sideways scroll at 390');
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => window.csp), [], 'no Content-Security-Policy violation');
    if (process.env.SHOTS) {
      for (const [width, theme] of [[390, 'dark'], [1440, 'dark'], [390, 'light'], [1440, 'light']]) {
        for (const mode of ['swap', 'buy']) {
          const p = await browser.newPage({ viewport: { width, height: 900 } });
          await p.goto(`${base}?theme=${theme}&mode=${mode}`);
          if (mode === 'buy') { await p.locator('routerhouse-buy button.buy', { hasText: 'MOON' }).click(); await p.locator('routerhouse-buy dialog .coin').waitFor(); }
          else await p.locator('routerhouse-swap .coin').waitFor();
          await p.waitForTimeout(400);
          assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= width, `no sideways scroll ${mode} ${theme} ${width}`);
          await p.screenshot({ path: join(process.env.SHOTS, `embed-${mode}-${theme}-${width}.png`) });
          await p.close();
        }
      }
    }
  } finally { await browser.close(); srv.close(); }
});

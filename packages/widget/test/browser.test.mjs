// Real-browser test of <routerhouse-swap> against a mock RouterHouse API and a fake EIP-6963 Gully Wallet.
// Needs playwright (or playwright-core) resolvable; skipped otherwise. SHOTS=<dir> also writes screenshots.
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
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const QUOTE = { chainId: 8453, inputToken: '0x0000000000000000000000000000000000000000', outputToken: USDC, inAmount: '10000000000000000', outAmount: '14531027', minOutAmount: '14487434', slippageBps: 30, slippageMode: 'auto', priceImpactBps: 0, route: { venue: 'UNISWAP_V3', via: 'fill-router', contract: '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6', legs: [] }, venues: [{ venue: 'UNISWAP_V3', name: 'Uniswap v3', via: 'fill-router', outAmount: '14531027', netOutAmount: '14528434', gasCostInOutputToken: '2593', chosen: true, vsChosenBps: 0 }, { venue: 'AERODROME_SLIPSTREAM', name: 'Aerodrome Slipstream', via: 'fill-router', outAmount: '14530236', netOutAmount: '14526758', gasCostInOutputToken: '3478', chosen: false, vsChosenBps: -1 }], routerFee: { bps: 15, amount: '1', token: '0x0000000000000000000000000000000000000000', readFrom: null, note: '' }, platformFee: { supported: false, note: '' }, gas: {}, notes: [], fairPrice: { verdict: 'ok', code: 'within-band', deviationBps: 14, text: 'Within 0.14 % of the independent price.' }, safety: { summary: 'reference-token', summaryText: 'A widely priced token: the transfer and sell-back checks are not needed.', risks: [], outputToken: { stock: false }, inputToken: { stock: false } }, tradable: true, tradableReason: null };
const REFUSED = { ...QUOTE, fairPrice: { verdict: 'refuse', code: 'gap-refuse', deviationBps: 900, text: 'The route gives 9 % less than the independent price.' }, tradable: false, tradableReason: 'Refused by the fair-price rule.' };
const STOCK = 'NVDAx is a tokenised stock issued by Backpack Securities. Not offered in the US, Canada or the UK.';

test('widget: quote, venue list, Gully Wallet first, swap signed by the wallet', { skip: !chromium && 'playwright not found' }, async () => {
  const js = readFileSync(new URL('../dist/routerhouse-widget.js', import.meta.url), 'utf8');
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const j = (b) => { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(b)); };
    if (u.pathname === '/w.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(js); }
    if (u.pathname === '/v1/quote' && String(req.headers.referer || '').includes('stock=1')) return j({ ...QUOTE, notes: ['Quotes move.', STOCK] });
    if (u.pathname === '/v1/quote') return j(String(req.headers.referer || '').includes('refused=1') ? REFUSED : QUOTE);
    if (u.pathname === '/v1/order') return j({ ...QUOTE, taker: u.searchParams.get('taker'), approvals: [], transaction: { chainId: 8453, to: '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6', data: '0xabcdef01', value: '10000000000000000' }, simulated: true, next: '' });
    if (u.pathname.startsWith('/v1/status/')) return j({ status: 'success' });
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><meta name=viewport content="width=device-width"><body style="margin:24px;background:${u.searchParams.get('bg') || '#0F0E0B'}">
<routerhouse-swap base-url="${'http://127.0.0.1:' + srv.address().port}" theme="${u.searchParams.get('theme') || 'dark'}"></routerhouse-swap>
<script>
window.sent = [];
const provider = { async request(a) { if (a.method === 'eth_requestAccounts') return ['0x1111111111111111111111111111111111111111'];
  if (a.method === 'eth_chainId') return '0x2105'; if (a.method === 'eth_sendTransaction') { window.sent.push(a.params[0]); return '0x' + 'ab'.repeat(32); } throw new Error(a.method); } };
window.addEventListener('eip6963:requestProvider', () => {
  window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info: { uuid: 'x', name: 'Other', rdns: 'io.other', icon: 'javascript:alert(1)' }, provider } }));
  window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info: { uuid: 'g', name: 'Gully Wallet', rdns: 'xyz.gullyid.wallet', icon: 'data:image/svg+xml;base64,PHN2Zy8+' }, provider } }));
});
</script><script src="/w.js"></script>`);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    const w = page.locator('routerhouse-swap');
    await w.locator('input').fill('0.01');
    await w.locator('.venues .v').first().waitFor();
    assert.equal(await w.locator('.out').textContent(), '14.531027');
    assert.match(await w.locator('.facts').textContent(), /At least14\.487434 USDC/);
    assert.match(await w.locator('[data-check="fair-price"]').textContent(), /Fair price Within 0\.14 %/);
    assert.match(await w.locator('[data-check="safety"]').textContent(), /widely priced token/);
    assert.equal(await w.locator('[data-check="stock"]').count(), 0, 'no stock, no line');
    // a tokenised stock: issuer and countries show with the quote, before a wallet is asked
    const ps = await browser.newPage({ viewport: { width: 390, height: 844 } }); await ps.goto(base + '?stock=1'); const ws = ps.locator('routerhouse-swap'); await ws.locator('input').fill('0.01');
    await ws.locator('[data-check="stock"]').waitFor(); assert.deepEqual(await ws.locator('[data-check="stock"]').allTextContents(), [STOCK]); assert.equal(await ws.locator('.go').textContent(), 'Connect wallet');
    assert.ok(await ps.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await ps.close();
    await w.locator('.go').click();
    const first = w.locator('.wallets button').first();
    await first.waitFor();
    assert.equal((await first.textContent()).trim(), 'Gully Wallet');
    assert.equal(await w.locator('.wallets img').count(), 1, 'a javascript: icon is never used');
    await first.click();
    await w.getByText('Swap on Base').click();
    await w.getByText('Swap done.').waitFor();
    const sent = await page.evaluate(() => window.sent);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].data, '0xabcdef01');
    assert.equal(sent[0].value, '0x2386f26fc10000');
    // A refused route: the reason shows and the swap button stays off, even with a wallet connected.
    const p2 = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await p2.goto(base + '?refused=1');
    const w2 = p2.locator('routerhouse-swap');
    await w2.locator('input').fill('0.01');
    await w2.locator('[data-check="not-tradable"]').waitFor();
    await w2.locator('.go').click();
    await w2.locator('.wallets button').first().click();
    await w2.locator('.go', { hasText: 'Not tradable' }).waitFor();
    assert.equal(await w2.locator('.go').isDisabled(), true);
    assert.deepEqual(await p2.evaluate(() => window.sent), []);
    await p2.close();
    const sw = await page.evaluate(() => document.documentElement.scrollWidth); 
    assert.ok(sw <= 390, 'no sideways scroll at 390');
    assert.deepEqual(errors, []);
    if (process.env.SHOTS) {
      for (const [width, theme, bg] of [[390, 'dark', '#0F0E0B'], [1440, 'dark', '#0F0E0B'], [390, 'light', '#FBF5E9'], [1440, 'light', '#FBF5E9']]) {
        const p = await browser.newPage({ viewport: { width, height: 900 } });
        await p.goto(`${base}?theme=${theme}&bg=${encodeURIComponent(bg)}`);
        await p.locator('routerhouse-swap input').fill('0.01');
        await p.locator('routerhouse-swap').locator('.venues .v').first().waitFor();
        await p.screenshot({ path: join(process.env.SHOTS, `widget-${theme}-${width}.png`) });
        await p.close();
      }
    }
  } finally { await browser.close(); srv.close(); }
});

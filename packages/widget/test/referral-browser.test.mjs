// An integrator's box in a real browser: the visitor swaps, and the order that builds the signed transaction carries the
// integrator's own referral. A box without one sends exactly what it sent before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { server, chromium, AERO, DEEP } from './_harness.mjs';

const skip = !chromium && 'playwright not found';
const REF = '0x19a7c0CFa14B528E07d9b58BF67920c8656af7a1';
const SOLREF = 'HNrmPZm4iegRDRRg6CR3tijVXfHg7jGg2LPFzrvNdTE8';
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const Q = { chainId: 8453, inputToken: '0x0000000000000000000000000000000000000000', outputToken: USDC, inAmount: '10000000000000000', outAmount: '14531027', minOutAmount: '14487434', slippageBps: 30, slippageMode: 'auto', route: { venue: 'X' }, venues: [], routerFee: { bps: 15 }, platformFee: { supported: false } };

/** One swap in <routerhouse-swap ...attrs>: the /v1/quote and /v1/order addresses it asked for, and what the wallet signed. */
async function swap(attrs) {
  const js = readFileSync(new URL('../dist/routerhouse-widget.js', import.meta.url), 'utf8');
  const asked = { quote: [], order: [] };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const j = (b) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (u.pathname === '/w.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(js); }
    if (u.pathname === '/v1/quote') { asked.quote.push(u.search); return j(Q); }
    if (u.pathname === '/v1/order') { asked.order.push(u.search); return j({ ...Q, taker: u.searchParams.get('taker'), recipient: u.searchParams.get('taker'), approvals: [], transaction: { chainId: 8453, to: '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6', data: '0xabcdef01', value: '10000000000000000' } }); }
    if (u.pathname.startsWith('/v1/status/')) return j({ status: 'success' });
    if (u.pathname.startsWith('/v1/')) return j({});
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><body><routerhouse-swap base-url="http://127.0.0.1:${srv.address().port}" ${attrs}></routerhouse-swap><script>
window.sent = [];
const provider = { async request(a) { if (a.method === 'eth_requestAccounts') return ['0x1111111111111111111111111111111111111111']; if (a.method === 'eth_chainId') return '0x2105'; if (a.method === 'eth_sendTransaction') { window.sent.push(a.params[0]); return '0x' + 'ab'.repeat(32); } throw new Error(a.method); } };
window.addEventListener('eip6963:requestProvider', () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info: { uuid: 'g', name: 'Test wallet', rdns: 'x.y', icon: '' }, provider } })));
</script><script src="/w.js"></script>`);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${srv.address().port}/`);
    const w = page.locator('routerhouse-swap');
    await w.locator('input').fill('0.01');
    await w.locator('.out', { hasText: '14.531027' }).waitFor();
    await w.locator('.go').click(); await w.locator('.wallets button').first().click();
    await w.getByText('Swap on Base').click(); await w.getByText('Swap done.').waitFor();
    return { ...asked, sent: await page.evaluate(() => window.sent) };
  } finally { await browser.close(); srv.close(); }
}

test('swap box: the order carries the box\'s referral; quote and transaction are the same as without one', { skip }, async () => {
  const plain = await swap(''); const withRef = await swap(`referral="${REF}"`); const code = await swap('referral="my-code"');
  assert.ok(plain.order.length); assert.ok(plain.order.every((s) => !s.includes('ref=')), 'no referral: nothing new is sent');
  assert.ok(withRef.order.length); assert.ok(withRef.order.every((s) => new URLSearchParams(s).get('ref') === REF));
  assert.deepEqual(withRef.order.map((s) => s.replace(`&ref=${REF}`, '')), plain.order, 'ref is the only difference');
  // the box may ask for the price again while the test runs, so the sets of requests are compared, not how many there were
  assert.ok(withRef.quote.length); assert.ok([...plain.quote, ...withRef.quote].every((s) => !s.includes('ref=')), 'the price is asked for without the referral');
  assert.deepEqual([...new Set(withRef.quote)].sort(), [...new Set(plain.quote)].sort(), 'the price is asked for in the same way');
  assert.deepEqual(withRef.sent, plain.sent, 'the wallet signs the same transaction');
  assert.deepEqual(code.order, plain.order, 'a word that is not a wallet is not sent');
});

test('token box: its swap box gets the referral; a Solana token hands the Solana wallet to the app', { skip }, async () => {
  const browser = await chromium.launch();
  const open = async (attrs) => {
    const { srv } = server({}); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); srv.unref(); // a failed check must end the run, not leave it waiting
    const page = await browser.newPage();
    await page.route('https://**/*', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
    await page.goto(`http://127.0.0.1:${srv.address().port}/?attrs=${encodeURIComponent(attrs)}`);
    return { box: page.locator('routerhouse-token'), close: async () => { await page.close(); srv.close(); } };
  };
  try {
    const both = `referral="${REF}" referral-solana="${SOLREF}" swap="open"`;
    const evm = await open(`chain="base" token="${AERO.address}" ${both}`);
    await evm.box.locator('routerhouse-swap').waitFor();
    assert.equal(await evm.box.locator('routerhouse-swap').getAttribute('referral'), REF);
    await evm.close();
    const sol = await open(`chain="solana" token="${DEEP.address}" ${both}`);
    const href = await sol.box.locator('a[href*="app.routerhouse.xyz/?chain=solana"]').first().getAttribute('href');
    assert.equal(new URL(href).searchParams.get('ref'), SOLREF);
    await sol.close();
    const noSol = await open(`chain="solana" token="${DEEP.address}" referral="${REF}" swap="open"`); // a site that named no Solana wallet
    assert.equal(new URL(await noSol.box.locator('a[href*="app.routerhouse.xyz/?chain=solana"]').first().getAttribute('href')).searchParams.has('ref'), false, 'its 0x wallet is not sent for Solana');
    await noSol.close();
    const none = await open(`chain="solana" token="${DEEP.address}" swap="open"`);
    assert.equal(new URL(await none.box.locator('a[href*="app.routerhouse.xyz/?chain=solana"]').first().getAttribute('href')).searchParams.has('ref'), false);
    await none.close();
  } finally { await browser.close(); }
});

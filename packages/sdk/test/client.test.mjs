import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RouterHouse, RouterHouseError, executeOrder, eip1193Sender, checkApproval, formatUnits, parseUnits, resolveToken, chainName, tokensFor, NATIVE, FALLBACK_CHAINS } from '../dist/index.js';

const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const TAKER = '0x1111111111111111111111111111111111111111';
function fake(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const u = new URL(url);
    const h = routes(u, calls.length);
    return new Response(JSON.stringify(h.body), { status: h.status ?? 200, headers: { 'content-type': 'application/json', 'x-ratelimit-limit': '5', 'x-ratelimit-remaining': '4', 'x-ratelimit-tier': 'keyless', ...(h.headers ?? {}) } });
  };
  return { fetch, calls };
}

test('quote builds the query and reads rate-limit headers', async () => {
  const f = fake(() => ({ body: { outAmount: '10', venues: [] } }));
  const rh = new RouterHouse({ fetch: f.fetch, apiKey: 'rk_x' });
  const q = await rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: 10n ** 15n, slippageBps: 'auto', excludeVenues: ['UNISWAP_V2'] });
  assert.equal(q.outAmount, '10');
  const u = new URL(f.calls[0].url);
  assert.equal(u.origin, 'https://api.routerhouse.xyz');
  assert.equal(u.pathname, '/v1/quote');
  assert.equal(u.searchParams.get('amount'), '1000000000000000');
  assert.equal(u.searchParams.get('slippageBps'), 'auto');
  assert.equal(u.searchParams.get('excludeVenues'), 'UNISWAP_V2');
  assert.equal(f.calls[0].init.headers['x-api-key'], 'rk_x');
  assert.equal(rh.lastRateLimit.limit, 5);
});

test('errors are typed with the API code and retry hint', async () => {
  const f = fake(() => ({ status: 429, body: { error: { code: 'RATE_LIMITED', message: 'slow down' } }, headers: { 'retry-after': '2' } }));
  const rh = new RouterHouse({ fetch: f.fetch, retries: 0 });
  await assert.rejects(rh.chains(), (e) => e instanceof RouterHouseError && e.code === 'RATE_LIMITED' && e.status === 429 && e.retryAfter === 2 && e.retryable);
  const n = new RouterHouse({ fetch: async () => { throw new TypeError('fetch failed'); }, retries: 0 });
  await assert.rejects(n.chains(), (e) => e.code === 'NETWORK');
});

const FILL = '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6';
const PERMIT2 = '0x000000000022D473030F116dDEE9F6B43aC78BA3';
const UR = '0x2029000000000000000000000000000000002b90';
const BASE_ORDER = { chainId: 8453, inputToken: USDC, outputToken: NATIVE, inAmount: '1000000', outAmount: '500000000000000', minOutAmount: '498500000000000', taker: TAKER, recipient: TAKER, venues: [] };
const w = (x) => BigInt(x).toString(16).padStart(64, '0');
const a = (x) => x.toLowerCase().slice(2).padStart(64, '0');
const erc20Step = (amount = 1000000n, spender = FILL) => ({ kind: 'erc20-approve', token: USDC, spender, amount: String(amount), transaction: { chainId: 8453, to: USDC, data: '0x095ea7b3' + a(spender) + w(amount), value: '0' } });
const permit2Step = (exp, amount = 1000000n) => ({ kind: 'permit2-approve', token: USDC, spender: UR, amount: String(amount), transaction: { chainId: 8453, to: PERMIT2, data: '0x87517c45' + a(USDC) + a(UR) + w(amount) + w(exp), value: '0' } });

test('executeOrder: approvals first, waits for them, then the swap; the wallet signs every step', async () => {
  let orders = 0;
  const f = fake((u) => {
    if (u.pathname === '/v1/order') {
      orders++;
      return { body: orders === 1
        ? { ...BASE_ORDER, approvals: [erc20Step()], transaction: null, next: 'approve' }
        : { ...BASE_ORDER, approvals: [], transaction: { chainId: 8453, to: FILL, data: '0xabcdef01', value: '0' } } };
    }
    if (u.pathname === '/v1/quote') return { body: { ...BASE_ORDER } };
    if (u.pathname.startsWith('/v1/status/')) return { body: { status: 'success' } };
    return { status: 404, body: {} };
  });
  const sent = [];
  const sender = { async sendTransaction(tx) { sent.push(tx); return '0x' + String(sent.length).padStart(64, '0'); } };
  const rh = new RouterHouse({ fetch: f.fetch });
  const r = await executeOrder(rh, sender, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER });
  assert.equal(sent.length, 2);
  assert.equal(sent[0].to, USDC);
  assert.equal(sent[1].data, '0xabcdef01');
  assert.equal(orders, 2);
  assert.match(r.hash, /^0x0+2$/);
});

test('eip1193Sender switches chain when needed and sends hex value', async () => {
  const reqs = [];
  let chain = '0x1';
  const provider = { async request(a) { reqs.push(a); if (a.method === 'eth_chainId') return chain; if (a.method === 'wallet_switchEthereumChain') { chain = a.params[0].chainId; return null; } return '0xhash'; } };
  const h = await eip1193Sender(provider).sendTransaction({ to: USDC, data: '0x', value: 16n, chainId: 8453, account: TAKER });
  assert.equal(h, '0xhash');
  assert.deepEqual(reqs[1], { method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2105' }] });
  const sent = reqs.find((r) => r.method === 'eth_sendTransaction');
  assert.equal(sent.params[0].value, '0x10');
  assert.equal(sent.params[0].chainId, '0x2105', 'the chain is named on the transaction');
});

test('eip1193Sender refuses to send when the wallet did not really switch chain', async () => {
  const reqs = [];
  const provider = { async request(a) { reqs.push(a); if (a.method === 'eth_chainId') return '0x38'; return null; } };
  await assert.rejects(eip1193Sender(provider).sendTransaction({ to: USDC, data: '0x', value: 0n, chainId: 8453, account: TAKER }), (e) => e.code === 'UNSAFE_ORDER');
  assert.equal(reqs.filter((r) => r.method === 'eth_sendTransaction').length, 0);
});

test('timeoutMs also covers a body that never ends', async () => {
  const { createServer } = await import('node:http');
  const srv = createServer((_q, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.write('{"chains":'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const rh = new RouterHouse({ baseUrl: `http://127.0.0.1:${srv.address().port}`, timeoutMs: 200, retries: 0 });
    await assert.rejects(rh.chains(), (e) => e.code === 'TIMEOUT');
  } finally { srv.closeAllConnections(); srv.close(); }
});

test('executeOrder: an exact-output order re-solved to a slightly larger input gets its new approval', async () => {
  const R = '0x7577aecb9862a7a6022dcf1d3a3623ed91edd9c6';
  let approved = 0n; let n = 0;
  const ap = (amt) => ({ token: USDC, spender: R, transaction: { to: USDC, value: '0', chainId: 8453, data: '0x095ea7b3' + R.slice(2).padStart(64, '0') + amt.toString(16).padStart(64, '0') } });
  const client = {
    order: async () => { const need = 146878n + (n++ ? 3n : 0n); const ok = approved >= need;
      return { chainId: 8453, inputToken: USDC, inAmount: String(need), outAmount: '1000', minOutAmount: '1000', taker: TAKER, recipient: TAKER, route: { contract: R }, approvals: ok ? [] : [ap(need)], transaction: ok ? { to: R, data: '0x', value: '0', chainId: 8453 } : null, next: 'approve first' }; },
    waitForStatus: async () => ({ status: 'success' }), quote: async () => ({ outAmount: '1000' }),
  };
  const sender = { sendTransaction: async (tx) => { if (tx.to.toLowerCase() === USDC.toLowerCase()) approved = BigInt('0x' + tx.data.slice(74)); return '0x' + 'ab'.repeat(32); } };
  const r = await executeOrder(client, sender, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amountOut: 10n ** 14n, taker: TAKER });
  assert.match(r.hash, /^0x(ab){32}$/);
  assert.equal(approved, 146881n);
});

test('units', () => {
  assert.equal(formatUnits(1500000n, 6), '1.5');
  assert.equal(parseUnits('0.01', 18), 10n ** 16n);
  assert.throws(() => parseUnits('1.2345678', 6));
});

// ---- added in the pre-publish audit ----

test('Gully Wallet rule: the output must go to the taker', async () => {
  const f = fake(() => ({ body: { ...BASE_ORDER, recipient: '0x2222222222222222222222222222222222222222', approvals: [], transaction: { chainId: 8453, to: FILL, data: '0x', value: '0' } } }));
  const sender = { async sendTransaction() { throw new Error('must not be called'); } };
  const rh = new RouterHouse({ fetch: f.fetch });
  await assert.rejects(executeOrder(rh, sender, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER, recipient: '0x2222222222222222222222222222222222222222' }), (e) => e.code === 'BAD_REQUEST');
  await assert.rejects(executeOrder(rh, sender, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER }), (e) => e.code === 'UNSAFE_ORDER');
});

test('approvals: exact amount only; unlimited or wrong spender refused; Permit2 expiry cut to under 1 hour', () => {
  const now = 1_800_000_000;
  assert.equal(checkApproval(erc20Step(), BASE_ORDER, now).to, USDC);
  assert.throws(() => checkApproval(erc20Step(2n ** 256n - 1n), BASE_ORDER, now), (e) => e.code === 'UNSAFE_APPROVAL');
  const wrongSpender = erc20Step(); wrongSpender.spender = UR;
  assert.throws(() => checkApproval(wrongSpender, BASE_ORDER, now), /spender/);
  const thirty = checkApproval(permit2Step(now + 30 * 86400), BASE_ORDER, now);
  const exp = BigInt('0x' + thirty.data.slice(-64));
  assert.ok(exp <= BigInt(now + 3600) && exp > BigInt(now), String(exp));
  const day = checkApproval(permit2Step(now + 30 * 86400), BASE_ORDER, now, 86400);
  assert.ok(BigInt('0x' + day.data.slice(10 + 192)) <= BigInt(now + 86400), 'an integrator may raise the cap, up to what the wallet takes');
  assert.equal(thirty.data.slice(0, 10 + 192), permit2Step(now + 30 * 86400).transaction.data.slice(0, 10 + 192));
  const short = checkApproval(permit2Step(now + 600), BASE_ORDER, now);
  assert.equal(BigInt('0x' + short.data.slice(-64)), BigInt(now + 600));
  assert.throws(() => checkApproval(permit2Step(now - 1), BASE_ORDER, now), /past/);
});

test('approvals go as one wallet_sendCalls batch when the wallet supports it, else one by one', async () => {
  let orders = 0;
  const f = fake((u) => {
    if (u.pathname === '/v1/order') { orders++; return { body: orders === 1 ? { ...BASE_ORDER, approvals: [erc20Step(1000000n, PERMIT2), permit2Step(Math.floor(Date.now() / 1000) + 30 * 86400)], transaction: null } : { ...BASE_ORDER, approvals: [], transaction: { chainId: 8453, to: UR, data: '0x3593564c', value: '0' } } }; }
    if (u.pathname === '/v1/quote') return { body: BASE_ORDER };
    return { body: { status: 'success' } };
  });
  const reqs = [];
  const provider = { async request(r) { reqs.push(r);
    if (r.method === 'eth_chainId') return '0x2105';
    if (r.method === 'wallet_sendCalls') return { id: 'b1' };
    if (r.method === 'wallet_getCallsStatus') return { status: 200, receipts: [{ transactionHash: '0x' + 'a'.repeat(64), status: '0x1' }, { transactionHash: '0x' + 'b'.repeat(64), status: '0x1' }] };
    return '0x' + 'c'.repeat(64); } };
  await executeOrder(new RouterHouse({ fetch: f.fetch }), eip1193Sender(provider, { pollMs: 1 }), { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER });
  const batch = reqs.find((r) => r.method === 'wallet_sendCalls');
  assert.equal(batch.params[0].calls.length, 2);
  assert.equal(batch.params[0].from, TAKER);
  assert.equal(reqs.filter((r) => r.method === 'eth_sendTransaction').length, 1, 'only the swap goes alone');
  // A wallet without wallet_sendCalls: same order, one transaction per step.
  orders = 0; const reqs2 = [];
  const old = { async request(r) { reqs2.push(r); if (r.method === 'eth_chainId') return '0x2105'; if (r.method === 'wallet_sendCalls') { const e = new Error('Method not supported'); e.code = 4200; throw e; } return '0x' + 'd'.repeat(64); } };
  await executeOrder(new RouterHouse({ fetch: f.fetch }), eip1193Sender(old), { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER });
  assert.equal(reqs2.filter((r) => r.method === 'eth_sendTransaction').length, 3);
});

test('price check: a minimum more than 5 % under a fresh quote is refused before signing', async () => {
  const f = fake((u) => u.pathname === '/v1/quote'
    ? { body: { ...BASE_ORDER, outAmount: '600000000000000' } }
    : { body: { ...BASE_ORDER, approvals: [], transaction: { chainId: 8453, to: FILL, data: '0x', value: '0' } } });
  const sender = { async sendTransaction() { throw new Error('must not be called'); } };
  await assert.rejects(executeOrder(new RouterHouse({ fetch: f.fetch }), sender, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER }), (e) => e.code === 'PRICE_MOVED');
});

test('EVM integrator fee: accepted where open (the platformFee answer passes through); on a closed chain the refusal is NOT_OPEN_YET, never dropped', async () => {
  const APP = '0x00000000000000000000000000000000000a0a0a';
  const fee = { supported: true, bps: 25, amount: '2500', token: NATIVE, recipient: APP, note: 'The app fee' };
  const f = fake((u) => (['8453', '56', '4663'].includes(u.searchParams.get('chainId'))
    ? { body: { outAmount: '10', venues: [], platformFee: fee } }
    : { status: 422, body: { error: { code: 'NOT_SUPPORTED_YET', message: `Integrator fees are not open on chain ${u.searchParams.get('chainId')} yet.` } } }));
  const c = new RouterHouse({ fetch: f.fetch, retries: 0 });
  for (const chainId of [8453, 56, 4663]) assert.deepEqual((await c.quote({ chainId, inputToken: NATIVE, outputToken: USDC, amount: '1', integratorFeeBps: 25, integrator: APP })).platformFee, fee);
  await assert.rejects(c.quote({ chainId: 99901, inputToken: NATIVE, outputToken: USDC, amount: '1', platformFeeBps: 25, integrator: APP }), (e) => e.code === 'NOT_OPEN_YET' && e.details.apiCode === 'NOT_SUPPORTED_YET' && e.status === 422 && !e.retryable && /not open on chain 99901/.test(e.message));
});

test('integrator fee: integratorFeeBps + integrator go out as the API names platformFeeBps + integrator (feeRecipient as given)', async () => {
  const seen = [];
  const f = fake((u) => { seen.push([u.searchParams.get('platformFeeBps'), u.searchParams.get('integrator') ?? u.searchParams.get('feeRecipient')]); return { body: {} }; });
  const c = new RouterHouse({ fetch: f.fetch });
  const APP = '0x00000000000000000000000000000000000a0a0a';
  await c.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: '1', integratorFeeBps: 30, integrator: APP }).catch(() => {});
  await c.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: '1', platformFeeBps: 20, feeRecipient: APP }).catch(() => {});
  assert.deepEqual(seen[0], ['30', APP]);
  assert.deepEqual(seen[1], ['20', APP]);
});

test('retries: 429 waits for Retry-After then succeeds; caller abort stops; retries: 0 does not retry', async () => {
  let n = 0;
  const f = fake(() => (++n === 1 ? { status: 429, body: { error: { code: 'RATE_LIMITED', message: 'x' } }, headers: { 'retry-after': '0' } } : { body: { chains: [] } }));
  assert.deepEqual(await new RouterHouse({ fetch: f.fetch }).chains(), []);
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(new RouterHouse({ fetch: f.fetch, retries: 0 }).chains(), (e) => e.code === 'RATE_LIMITED');
  const long = fake(() => ({ status: 503, body: { error: { code: 'BUSY', message: 'x' } }, headers: { 'retry-after': '60' } }));
  const t0 = Date.now();
  await assert.rejects(new RouterHouse({ fetch: long.fetch }).chains(), (e) => e.code === 'BUSY' && e.retryAfter === 60);
  assert.ok(Date.now() - t0 < 2000, 'a Retry-After above maxRetryDelayMs is not waited for');
  const ac = new AbortController(); ac.abort();
  await assert.rejects(new RouterHouse({ fetch: f.fetch }).chains(ac.signal));
});

test('chains come from the API at runtime; a new chain works with no code change; fallback only when offline', async () => {
  const arb = { chainId: 42161, name: 'Arbitrum One', family: 'evm', nativeToken: 'ETH', status: 'live', venues: 3, outsideVenues: 3, routerFeeBps: 15, gullyCorePoolFeeBps: 0, fillRouter: null };
  const f = fake(() => ({ body: { chains: [arb] } }));
  const rh = new RouterHouse({ fetch: f.fetch });
  const live = await rh.getChains();
  assert.equal(live[0].chainId, 42161);
  assert.equal(chainName(42161, live), 'Arbitrum One');
  assert.deepEqual(resolveToken(42161, 'eth', live), { address: NATIVE, symbol: 'ETH', decimals: 18 });
  assert.equal(tokensFor(42161, live).length, 1);
  await rh.getChains(); assert.equal(f.calls.length, 1, 'cached');
  const off = new RouterHouse({ fetch: async () => { throw new TypeError('offline'); }, retries: 0 });
  const fb = await off.getChains();
  assert.deepEqual(fb.map((c) => c.chainId), FALLBACK_CHAINS.map((c) => c.chainId));
  assert.ok(fb.every((c) => c.fallback === true));
  await assert.rejects(off.getChains({ fallback: false }), (e) => e.code === 'NETWORK');
});

test('Anubis and Elysium: names, native coins and default tokens resolve', () => {
  assert.equal(chainName(6714), 'Anubis');
  assert.equal(chainName(99901), 'Kinetiq Elysium');
  assert.equal(resolveToken(6714, 'gasdai').address, NATIVE);
  assert.equal(resolveToken(6714, 'native').symbol, 'gasDAI');
  assert.equal(resolveToken(99901, 'HYPE').address, NATIVE);
  assert.ok(resolveToken(6714, 'DAI'));
  assert.equal(chainName(424242), 'Chain 424242');
});

test('stocks: list and dollar quote use the spec paths and params', async () => {
  const f = fake((u) => ({ body: u.pathname === '/v1/stocks' ? { chainId: 4663, tradable: false, tradableReason: 'quotes only', stocks: [], notes: [] } : { tradable: false } }));
  const rh = new RouterHouse({ fetch: f.fetch });
  assert.equal((await rh.stocks(4663)).tradable, false);
  await rh.stockQuote({ chainId: 4663, token: USDC, side: 'sell', amountUsd: 250 });
  const u = new URL(f.calls[1].url);
  assert.equal(u.pathname, '/v1/stocks/quote');
  assert.equal(u.searchParams.get('token'), USDC);
  assert.equal(u.searchParams.get('side'), 'sell');
  assert.equal(u.searchParams.get('amountUsd'), '250');
});

test('private mode is sent as ?private=1', async () => {
  const f = fake(() => ({ body: {} }));
  await new RouterHouse({ fetch: f.fetch }).quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: '1', private: true });
  assert.equal(new URL(f.calls[0].url).searchParams.get('private'), '1');
});

test('executeOrder sends nothing (not even an approval) for a refused route or a stock token', async () => {
  const sender = { async sendTransaction() { throw new Error('must not be called'); }, async sendCalls() { throw new Error('must not be called'); } };
  const refused = fake(() => ({ body: { ...BASE_ORDER, tradable: false, tradableReason: 'The route gives 9 % less than the independent price.', fairPrice: { verdict: 'refuse', text: '9 % under' }, safety: { outputToken: { stock: false }, inputToken: { stock: false } }, approvals: [erc20Step()], transaction: null } }));
  await assert.rejects(executeOrder(new RouterHouse({ fetch: refused.fetch }), sender, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER }), (e) => e.code === 'FAIR_PRICE_REFUSED');
  const stock = fake(() => ({ body: { ...BASE_ORDER, tradable: false, tradableReason: 'Stock trading opens after audit and counsel.', fairPrice: { verdict: 'ok', text: 'ok' }, safety: { outputToken: { stock: true }, inputToken: { stock: false } }, approvals: [], transaction: null } }));
  await assert.rejects(executeOrder(new RouterHouse({ fetch: stock.fetch }), sender, { chainId: 4663, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER }), (e) => e.code === 'STOCK_TRADING_CLOSED');
});

test('the swap and its approvals must be for the contract the route names', async () => {
  const route = { venue: 'UNISWAP_V3', via: 'fill-router', contract: FILL, legs: [] };
  const sender = { async sendTransaction() { throw new Error('must not be called'); } };
  const P = { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER };
  const elsewhere = fake(() => ({ body: { ...BASE_ORDER, route, approvals: [], transaction: { chainId: 8453, to: UR, data: '0x', value: '0' } } }));
  await assert.rejects(executeOrder(new RouterHouse({ fetch: elsewhere.fetch }), sender, P), (e) => e.code === 'UNSAFE_ORDER' && /contract the route names/.test(e.message));
  const stranger = fake(() => ({ body: { ...BASE_ORDER, route, approvals: [erc20Step(1000000n, UR)], transaction: null } }));
  await assert.rejects(executeOrder(new RouterHouse({ fetch: stranger.fetch }), sender, P), (e) => e.code === 'UNSAFE_APPROVAL');
  // Permit2 in between is fine: token -> Permit2 -> the route's contract.
  let orders = 0; const sent = [];
  const good = fake((u) => {
    if (u.pathname === '/v1/order') { orders++; return { body: orders === 1 ? { ...BASE_ORDER, route: { ...route, contract: UR }, approvals: [erc20Step(1000000n, PERMIT2), permit2Step(Math.floor(Date.now() / 1000) + 600)], transaction: null } : { ...BASE_ORDER, route: { ...route, contract: UR }, approvals: [], transaction: { chainId: 8453, to: UR, data: '0x3593564c', value: '0' } } }; }
    if (u.pathname === '/v1/quote') return { body: BASE_ORDER };
    return { body: { status: 'success' } };
  });
  await executeOrder(new RouterHouse({ fetch: good.fetch }), { async sendTransaction(tx) { sent.push(tx); return '0x' + String(sent.length).padStart(64, '0'); } }, P);
  assert.equal(sent.length, 3);
  assert.equal(sent[2].to, UR);
});

test('a route that moves to another contract during the approval gets one more approval round, not a dead end', async () => {
  let orders = 0; const sent = [];
  const f = fake((u) => {
    if (u.pathname === '/v1/order') {
      orders++;
      if (orders === 1) return { body: { ...BASE_ORDER, route: { contract: FILL }, approvals: [erc20Step(1000000n, FILL)], transaction: null } };
      if (orders === 2) return { body: { ...BASE_ORDER, route: { contract: UR }, approvals: [erc20Step(1000000n, UR)], transaction: null } };
      return { body: { ...BASE_ORDER, route: { contract: UR }, approvals: orders === 3 ? [] : [erc20Step(1000000n, UR)], transaction: orders === 3 ? { chainId: 8453, to: UR, data: '0x01', value: '0' } : null } };
    }
    if (u.pathname === '/v1/quote') return { body: BASE_ORDER };
    return { body: { status: 'success' } };
  });
  const r = await executeOrder(new RouterHouse({ fetch: f.fetch }), { async sendTransaction(tx) { sent.push(tx); return '0x' + String(sent.length).padStart(64, '0'); } }, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER });
  assert.equal(sent.length, 3, 'two approvals, then the swap');
  assert.equal(orders, 3);
  assert.match(r.hash, /^0x0+3$/);
});

test('an approval already sent is not asked for again when the API has not seen it yet', async () => {
  const sent = [];
  const f = fake((u) => (u.pathname === '/v1/order' ? { body: { ...BASE_ORDER, route: { contract: FILL }, approvals: [erc20Step()], transaction: null, next: 'approve first' } } : { body: { status: 'success' } }));
  await assert.rejects(executeOrder(new RouterHouse({ fetch: f.fetch }), { async sendTransaction(tx) { sent.push(tx); return '0x' + '1'.repeat(64); } }, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER }), (e) => e.code === 'APPROVAL_PENDING');
  assert.equal(sent.length, 1, 'one approval prompt, not two');
});

test('an API key is never sent over plain http (a local mock is fine)', () => {
  assert.throws(() => new RouterHouse({ apiKey: 'k_test_123456', baseUrl: 'http://api.example.com', fetch: async () => new Response('{}') }), /https/);
  assert.ok(new RouterHouse({ apiKey: 'k_test_123456', baseUrl: 'http://127.0.0.1:8787', fetch: async () => new Response('{}') }));
  assert.ok(new RouterHouse({ baseUrl: 'http://api.example.com', fetch: async () => new Response('{}') }), 'no key: nothing to protect');
});

test('Solana: quote/order with chainId "solana" send base58 mints, dexes, taker; venues("solana")', async () => {
  const { SOLANA, SOL_MINT, resolveSolanaToken } = await import('../dist/index.js');
  const DEEP = 'DpyVL7crxmDAgKuCZ6heGVkPzGAWyx7fkRDRrASadeep';
  const f = fake((u) => ({ body: u.pathname.endsWith('/venues') ? { chainId: 'solana', venues: [{ id: 'DEEPSWAP', contract: 'HCrCy6bzHhZ1b6bXwQAucEFkKXyzYMh3hgAR8UPrYSEP', enabled: true }] } : { chain: 'solana', outAmount: '7', routePlan: [], ...(u.searchParams.get('closeInputAccount') ? { closeAccount: { requested: u.searchParams.get('closeInputAccount') === 'auto' ? 'auto' : true, applied: false, reason: 'not_full_balance', rentReclaimLamports: 0, feeLamports: 0 } } : {}) } }));
  const rh = new RouterHouse({ fetch: f.fetch });
  const q = await rh.quote({ chainId: SOLANA, inputMint: SOL_MINT, outputMint: DEEP, amount: 10_000_000n, dexes: ['DeepSwap', 'DEEP Curve'] });
  assert.equal(q.chain, 'solana');
  let u = new URL(f.calls[0].url);
  assert.equal(u.searchParams.get('chainId'), 'solana');
  assert.equal(u.searchParams.get('inputMint'), SOL_MINT);
  assert.equal(u.searchParams.get('dexes'), 'DeepSwap,DEEP Curve');
  assert.equal(u.searchParams.get('inputToken'), null);
  await rh.order({ chainId: 'solana', inputMint: SOL_MINT, outputMint: DEEP, amount: '10000000', taker: 'BXcKbgkXR3KmWW1xqfY3aRXwMHuGVvVK7AEJe3QcFxjM' });
  u = new URL(f.calls[1].url);
  assert.equal(u.pathname, '/v1/order');
  assert.equal(u.searchParams.get('taker'), 'BXcKbgkXR3KmWW1xqfY3aRXwMHuGVvVK7AEJe3QcFxjM');
  // sell all and reclaim the deposit: only sent when asked for
  assert.equal(u.searchParams.get('closeInputAccount'), null);
  await rh.order({ chainId: 'solana', inputMint: DEEP, outputMint: SOL_MINT, amount: '5', taker: 'BXcKbgkXR3KmWW1xqfY3aRXwMHuGVvVK7AEJe3QcFxjM', closeInputAccount: 'auto' });
  assert.equal(new URL(f.calls.at(-1).url).searchParams.get('closeInputAccount'), 'auto');
  await rh.order({ chainId: 'solana', inputMint: DEEP, outputMint: SOL_MINT, amount: '5', taker: 'BXcKbgkXR3KmWW1xqfY3aRXwMHuGVvVK7AEJe3QcFxjM', closeInputAccount: true });
  assert.equal(new URL(f.calls.at(-1).url).searchParams.get('closeInputAccount'), 'true');
  await rh.order({ chainId: 'solana', inputMint: DEEP, outputMint: SOL_MINT, amount: '5', taker: 'BXcKbgkXR3KmWW1xqfY3aRXwMHuGVvVK7AEJe3QcFxjM', closeInputAccount: false });
  assert.equal(new URL(f.calls.at(-1).url).searchParams.get('closeInputAccount'), null);
  const n = f.calls.length;
  const v = await rh.venues('solana');
  assert.equal(new URL(f.calls[n].url).pathname, '/v1/chains/solana/venues');
  assert.equal(v.venues[0].id, 'DEEPSWAP');
  assert.equal(resolveSolanaToken('deep').decimals, 6);
  assert.ok(FALLBACK_CHAINS.every((c) => typeof c.chainId === 'number'));
});

test('stockNotes: only the lines that say a token is a tokenised stock', async () => {
  const { stockNotes } = await import('../dist/index.js');
  const l = ['COIN is a tokenised stock issued by Coinbase. Country limits are not recorded here.', 'X is a tokenised stock; its issuer is not known to us.', 'Y follows a stock price; its issuer is not known to us.'];
  assert.deepEqual(stockNotes({ notes: ['Quotes move.', ...l, 'Stock orders follow the market hours.'] }), l); assert.deepEqual(stockNotes({}), []);
});

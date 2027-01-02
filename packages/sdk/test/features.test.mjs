// 0.2.0 features: typed error classes, retries with Retry-After, timeouts and AbortSignal, token search (not open yet,
// with a capability check), order issues (balance / gas) before any wallet prompt, verifyWebhook with the shared test
// vectors, and the wallet adapters (viem, ethers, Solana Wallet Standard). LIVE=1 adds checks against the real API that
// turn on by themselves once the API serves search or issues.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  RouterHouse, RouterHouseError, RateLimitedError, BusyError, NoRouteError, PriceRefusedError, NotOpenYetError, NetworkError, InsufficientBalanceError,
  InsufficientGasError, UpstreamError, ERROR_CLASSES, routerHouseError, isRouterHouseError, verifyWebhook, orderIssues, executeOrder, NATIVE,
} from '../dist/index.js';
import { viemSender, executeOrderWithViem } from '../dist/viem.js';
import { ethersSender } from '../dist/ethers.js';
import { solanaHeight, solanaStatus, executeSolanaOrder, base58, feePayerOf } from '../dist/solana.js';

const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const TAKER = '0x1111111111111111111111111111111111111111';
const FILL = '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6';
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const VEC = JSON.parse(readFileSync(new URL('../../../tools/fixtures/webhook-vectors.json', import.meta.url), 'utf8'));

test('every API error is an instance of its kind class and still a RouterHouseError', async () => {
  const cases = [[429, 'RATE_LIMITED', RateLimitedError], [503, 'BUSY', BusyError], [422, 'NO_ROUTE', NoRouteError], [422, 'FAIR_PRICE_REFUSED', PriceRefusedError], [422, 'NOT_SUPPORTED_YET', NotOpenYetError]];
  for (const [status, code, C] of cases) {
    const rh = new RouterHouse({ retries: 0, fetch: async () => json({ error: { code, message: code } }, status) });
    await assert.rejects(rh.chains(), (e) => e instanceof C && e instanceof RouterHouseError && e.code === code && e.status === status && isRouterHouseError(e) && e.name === C.name);
  }
  const unknown = routerHouseError('x', 'BRAND_NEW_CODE', 400);
  assert.equal(unknown.constructor, RouterHouseError, 'a code the SDK does not know gets the base class');
  // Solana: no route only when the search finished; the rest is worth asking again
  assert.equal(ERROR_CLASSES.ROUTE_NOT_FOUND, NoRouteError);
  for (const c of ['SOLANA_UNAVAILABLE', 'SOLANA_TOO_FAST', 'NO_ROUTE_NOW']) assert.ok(routerHouseError('x', c, 503, undefined, 2) instanceof UpstreamError && routerHouseError('x', c, 503).retryable, c);
  assert.equal(ERROR_CLASSES.TIMEOUT, NetworkError);
  assert.equal(isRouterHouseError({ isRouterHouseError: true, code: 'X' }), true, 'works across bundles');
});

test('reads retry on 429/503 waiting Retry-After (seconds or HTTP date); onRetry sees each wait', async () => {
  let n = 0;
  const waits = [];
  const rh = new RouterHouse({
    retries: 3, onRetry: (i) => waits.push(i),
    fetch: async () => (++n === 1 ? json({ error: { code: 'RATE_LIMITED', message: 'slow' } }, 429, { 'retry-after': '0' })
      : n === 2 ? json({ error: { code: 'BUSY', message: 'busy' } }, 503, { 'retry-after': new Date(Date.now() - 1000).toUTCString() })
        : json({ chains: [] })),
  });
  assert.deepEqual(await rh.chains(), []);
  assert.equal(n, 3);
  assert.deepEqual(waits.map((w) => [w.attempt, w.error.code, w.method]), [[1, 'RATE_LIMITED', 'GET'], [2, 'BUSY', 'GET']]);
  assert.equal(waits[1].waitMs, 0, 'an HTTP-date Retry-After in the past means retry now');
});

test('a write is retried after 429 RATE_LIMITED only (never after 503 or a lost answer); a long Retry-After is not waited for', async () => {
  let posts = 0;
  const rh = new RouterHouse({ apiKey: 'rk_x', retries: 2, fetch: async (_u, init) => { posts++; return posts === 1 ? json({ error: { code: 'RATE_LIMITED', message: 'slow' } }, 429, { 'retry-after': '0' }) : json({ id: 'whe_1', secret: 's' }); } });
  assert.equal((await rh.webhooks.create({ url: 'https://example.com/h' })).id, 'whe_1');
  assert.equal(posts, 2);
  let busy = 0;
  const b = new RouterHouse({ apiKey: 'rk_x', retries: 2, fetch: async () => { busy++; return json({ error: { code: 'BUSY', message: 'busy' } }, 503, { 'retry-after': '0' }); } });
  await assert.rejects(b.webhooks.create({ url: 'https://example.com/h' }), BusyError);
  assert.equal(busy, 1);
  let long = 0;
  const l = new RouterHouse({ retries: 2, maxRetryDelayMs: 1000, fetch: async () => { long++; return json({ error: { code: 'RATE_LIMITED', message: 'slow' } }, 429, { 'retry-after': '30' }); } });
  await assert.rejects(l.chains(), (e) => e instanceof RateLimitedError && e.retryAfter === 30);
  assert.equal(long, 1);
});

test('a request that does not answer in time is a NetworkError TIMEOUT; an AbortSignal stops the call and its retry wait', async () => {
  const hang = (_u, init) => new Promise((_r, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))));
  const t = new RouterHouse({ timeoutMs: 30, retries: 0, fetch: hang });
  await assert.rejects(t.chains(), (e) => e instanceof NetworkError && e.code === 'TIMEOUT');
  const ac = new AbortController();
  const r = new RouterHouse({ retries: 5, fetch: async () => json({ error: { code: 'BUSY', message: 'busy' } }, 503, { 'retry-after': '5' }) });
  const p = r.chains(ac.signal);
  setTimeout(() => ac.abort(new Error('user left')), 20);
  await assert.rejects(p, /user left/);
});

test('searchTokens sends q, limit and depth and returns the answer as-is; supports() reads the spec', async () => {
  let url;
  const open = new RouterHouse({ fetch: async (u) => { url = new URL(u); return String(u).includes('/openapi.json') ? json({ paths: { '/v1/tokens/search': {}, '/v1/stream': {} }, components: { schemas: { ExactOut: {}, Order: { allOf: [{}, { properties: { issues: {} } }] } } } }) : json({ chainId: 8453, query: 'degen', results: [{ chainId: 8453, address: '0x4ed4', symbol: 'DEGEN', name: 'Degen', decimals: 18, kind: 'token', liquidityUsd: 1e6, thin: false, depthRead: true }], sources: [], indexedAt: '', tokensIndexed: 1, rankedBy: '', note: '' }); } });
  const r = await open.searchTokens(8453, ' degen ', { limit: 5, depth: false });
  assert.equal(r.results[0].symbol, 'DEGEN');
  assert.equal(url.pathname, '/v1/tokens/search');
  assert.equal(url.searchParams.get('q'), 'degen');
  assert.equal(url.searchParams.get('limit'), '5');
  assert.equal(url.searchParams.get('depth'), 'false');
  for (const f of ['tokenSearch', 'orderIssues', 'orderStream', 'exactOut']) assert.equal(await open.supports(f), true);
  const closed = new RouterHouse({ retries: 0, fetch: async () => json({ paths: {}, components: { schemas: { Order: { properties: {} } } } }) });
  assert.equal(await closed.supports('tokenSearch'), false);
});

test('exact output, recipients and checkFunds go on the query; amount and amountOut are exclusive', async () => {
  let url;
  const rh = new RouterHouse({ fetch: async (u) => { url = new URL(u); return json({}); } });
  await rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amountOut: 5000000n });
  assert.equal(url.searchParams.get('amountOut'), '5000000');
  assert.equal(url.searchParams.get('amount'), null);
  assert.throws(() => rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: '1', amountOut: '1' }), /amount OR amountOut/);
  await rh.order({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: '1000', taker: TAKER, recipients: [{ address: TAKER, bps: 2500 }, { address: USDC, amount: 7n }], checkFunds: false });
  assert.deepEqual(JSON.parse(url.searchParams.get('recipients')), [{ address: TAKER, bps: 2500 }, { address: USDC, amount: '7' }]);
  assert.equal(url.searchParams.get('batch'), 'true');
  assert.equal(url.searchParams.get('checkFunds'), 'false');
  await rh.solanaTokenFacts('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
  assert.equal(url.pathname, '/v1/tokens/solana/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
});

test('orderStream: key sent as the first message (never in the URL), subscriptions after ready, events and errors passed on', async () => {
  const sockets = [];
  class FakeWS {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; this.l = {}; sockets.push(this); queueMicrotask(() => { this.readyState = 1; this.emit('open', {}); }); }
    addEventListener(t, f) { (this.l[t] ??= []).push(f); }
    emit(t, ev) { for (const f of this.l[t] ?? []) f(ev); }
    send(d) { this.sent.push(JSON.parse(d)); }
    close() { this.readyState = 3; this.emit('close', { code: 1000 }); }
  }
  assert.throws(() => new RouterHouse({ fetch: async () => json({}) }).orderStream({ onEvent() {}, WebSocket: FakeWS }), (e) => e.code === 'KEY_REQUIRED');
  const events = []; const errors = []; let ready = 0;
  const rh = new RouterHouse({ apiKey: 'rk_test', fetch: async () => json({}) });
  const s = rh.orderStream({ WebSocket: FakeWS, pingMs: 0, subscribe: { all: true }, onEvent: (e) => events.push(e), onError: (e) => errors.push(e), onReady: () => ready++ });
  await new Promise((r) => setTimeout(r, 5));
  const ws = sockets[0];
  assert.equal(ws.url, 'wss://api.routerhouse.xyz/v1/stream');
  assert.ok(!ws.url.includes('rk_test'));
  assert.deepEqual(ws.sent[0], { op: 'auth', key: 'rk_test' });
  assert.equal(ws.sent.length, 1, 'no subscription before ready');
  ws.emit('message', { data: JSON.stringify({ type: 'ready' }) });
  assert.deepEqual(ws.sent[1], { op: 'subscribe', all: true });
  s.subscribe({ orderId: 'ord_1' });
  assert.deepEqual(ws.sent[2], { op: 'subscribe', orderId: 'ord_1' });
  ws.emit('message', { data: JSON.stringify({ type: 'event', event: { id: 'evt_1', type: 'order.filled', createdAt: 'x', data: {} } }) });
  ws.emit('message', { data: JSON.stringify({ type: 'error', error: { code: 'TOO_MANY_STREAMS', message: 'At most 5' } }) });
  assert.equal(ready, 1);
  assert.equal(events[0].type, 'order.filled');
  assert.equal(errors[0].code, 'TOO_MANY_STREAMS');
  s.close();
});

test('order issues: typed on the order, and executeOrder stops before any wallet prompt', async () => {
  const issues = { balance: { token: USDC, have: '0', need: '1000000' }, gas: { token: NATIVE, have: '0', need: '20000000000000' } };
  const order = { chainId: 8453, inputToken: USDC, outputToken: NATIVE, inAmount: '1000000', outAmount: '1', minOutAmount: '1', taker: TAKER, recipient: TAKER, approvals: [], transaction: null, venues: [], issues };
  assert.deepEqual(orderIssues(order).map((x) => x.kind), ['balance', 'gas']);
  assert.deepEqual(orderIssues({ issues: null }), []);
  const rh = new RouterHouse({ fetch: async () => json(order) });
  const sender = { sendTransaction: async () => { throw new Error('the wallet must not be asked'); } };
  await assert.rejects(executeOrder(rh, sender, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER }),
    (e) => e instanceof InsufficientBalanceError && e.details.need === '1000000' && e.code === 'INSUFFICIENT_BALANCE');
  const gasOnly = new RouterHouse({ fetch: async () => json({ ...order, issues: { gas: issues.gas } }) });
  await assert.rejects(executeOrder(gasOnly, sender, { chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '1000000', taker: TAKER }), InsufficientGasError);
});

test('verifyWebhook: every shared test vector (also used by the Python and Go clients)', async () => {
  assert.ok(VEC.cases.length >= 15);
  for (const c of VEC.cases) {
    const got = await verifyWebhook(c.body, c.header, VEC.secret, { toleranceSec: c.toleranceSec, nowSec: c.now });
    assert.equal(got, c.valid, c.name);
    assert.equal(await verifyWebhook(new TextEncoder().encode(c.body), c.header, VEC.secret, { toleranceSec: c.toleranceSec, nowSec: c.now }), c.valid, `${c.name} (bytes)`);
  }
});

test('verifyWebhook compares in constant time (no early exit on the first differing character)', () => {
  const src = readFileSync(new URL('../src/webhook.ts', import.meta.url), 'utf8');
  assert.match(src, /d \|= a\.charCodeAt\(i\) \^ b\.charCodeAt\(i\)/);
  assert.doesNotMatch(src.slice(src.indexOf('function same')), /^\s*if \(a\[i\] !== b\[i\]\)/m);
});

// ------------------------------------------------------------------------------------------------- wallet adapters
const swapOrder = { chainId: 8453, inputToken: NATIVE, outputToken: USDC, inAmount: '1000', outAmount: '500', minOutAmount: '499', taker: TAKER, recipient: TAKER, venues: [], approvals: [], route: { contract: FILL }, transaction: { chainId: 8453, to: FILL, data: '0xabcdef01', value: '1000' } };
const orderApi = () => new RouterHouse({ fetch: async (u) => json(new URL(u).pathname === '/v1/quote' ? { ...swapOrder } : swapOrder) });

test('viem: a JSON-RPC account is switched to the order chain and sends with chain: null; a local account on another chain is refused', async () => {
  const calls = [];
  let chain = 1;
  const wc = {
    account: { address: TAKER, type: 'json-rpc' },
    request: async (a) => { calls.push(a.method); return null; },
    getChainId: async () => chain,
    switchChain: async ({ id }) => { calls.push(`switch:${id}`); chain = id; },
    sendTransaction: async (tx) => { calls.push(tx); return '0xhash'; },
  };
  const r = await executeOrderWithViem(orderApi(), wc, { chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: '1000' });
  assert.equal(r.hash, '0xhash');
  assert.ok(calls.includes('switch:8453'));
  const sent = calls.find((c) => typeof c === 'object');
  assert.equal(sent.chain, null);
  assert.equal(sent.value, 1000n);
  assert.equal(sent.account, TAKER);
  const local = { ...wc, account: { address: TAKER, type: 'local' }, getChainId: async () => 1, switchChain: undefined };
  await assert.rejects(viemSender(local).sendTransaction({ to: FILL, data: '0x', value: 0n, chainId: 8453, account: TAKER }), (e) => e.code === 'UNSAFE_ORDER');
  assert.equal(viemSender(local).sendCalls, undefined, 'a local account sends approvals one by one');
});

test('ethers v6: the signer sends with chainId as bigint and must be the taker; BrowserProvider switches chain', async () => {
  const seen = [];
  let chain = 1n;
  const signer = {
    getAddress: async () => TAKER,
    sendTransaction: async (tx) => { seen.push(tx); return { hash: '0xeth' }; },
    provider: { getNetwork: async () => ({ chainId: chain }), send: async (m, p) => { seen.push([m, p]); if (m === 'wallet_switchEthereumChain') chain = BigInt(p[0].chainId); return null; } },
  };
  const h = await ethersSender(signer).sendTransaction({ to: FILL, data: '0xab', value: 5n, chainId: 8453, account: TAKER });
  assert.equal(h, '0xeth');
  assert.deepEqual(seen[0], ['wallet_switchEthereumChain', [{ chainId: '0x2105' }]]);
  assert.equal(seen[1].chainId, 8453n);
  await assert.rejects(ethersSender(signer).sendTransaction({ to: FILL, data: '0x', value: 0n, chainId: 8453, account: '0x2222222222222222222222222222222222222222' }), (e) => e.code === 'UNSAFE_ORDER');
  const noSend = { ...signer, provider: { getNetwork: async () => ({ chainId: 1n }) } };
  await assert.rejects(ethersSender(noSend).sendTransaction({ to: FILL, data: '0x', value: 0n, chainId: 8453, account: TAKER }), (e) => e.code === 'UNSAFE_ORDER');
});

// A versioned transaction: 1 signature slot, v0 prefix, header, 2 account keys (fee payer first), the rest left out.
const solTx = (payerKey) => Buffer.concat([Buffer.from([1]), Buffer.alloc(64), Buffer.from([0x80, 1, 0, 1, 2]), Buffer.from(payerKey), Buffer.alloc(32, 7), Buffer.from('rest')]);

test('Solana Wallet Standard: the order built for the wallet account goes to the wallet as bytes; signature in base58', async () => {
  const payerKey = new Uint8Array(32).map((_, i) => i + 1);
  const PAYER = base58(payerKey);
  const txBytes = solTx(payerKey);
  assert.equal(feePayerOf(new Uint8Array(txBytes)), PAYER);
  assert.equal(feePayerOf(new Uint8Array([0])), null);
  // cut anywhere before the end of the first account: no payer, never a wrong one
  for (let n = 0; n < 1 + 64 + 1 + 3 + 1 + 32; n++) assert.equal(feePayerOf(new Uint8Array(txBytes.subarray(0, n))), null, `cut at ${n}`);
  const tx = txBytes.toString('base64');
  let asked;
  const rh = new RouterHouse({ fetch: async (u) => { if (new URL(u).pathname.endsWith('/height')) return json({ blockHeight: 900 }); asked = new URL(u); return json({ lastValidBlockHeight: 1000, signWithinSeconds: 28, chain: 'solana', inputMint: 'So11111111111111111111111111111111111111112', outputMint: 'X', inAmount: '1', outAmount: '1', otherAmountThreshold: '1', slippageBps: 50, routePlan: [], gullyFee: null, platformFee: null, notes: [], transaction: tx }); } });
  let got;
  const wallet = {
    name: 'Test', accounts: [{ address: PAYER, chains: ['solana:mainnet'] }],
    features: { 'solana:signAndSendTransaction': { signAndSendTransaction: async (input) => { got = input; return [{ signature: new Uint8Array([0, 0, 1, 2, 3]) }]; } } },
  };
  const r = await executeSolanaOrder(rh, wallet, { inputMint: 'So11111111111111111111111111111111111111112', outputMint: 'X', amount: '1' });
  assert.equal(asked.searchParams.get('taker'), PAYER);
  assert.deepEqual(Buffer.from(got.transaction), txBytes);
  assert.equal(got.chain, 'solana:mainnet');
  assert.equal(r.signature, base58(new Uint8Array([0, 0, 1, 2, 3])));
  assert.equal(base58(new Uint8Array([0, 0, 1, 2, 3])), '11Ldp');
  await assert.rejects(executeSolanaOrder(rh, wallet, { inputMint: 'A', outputMint: 'B', amount: '1', taker: 'SomeoneElse' }), (e) => e.code === 'UNSAFE_ORDER');
  // a transaction paid by another account is never handed to the wallet
  const other = new RouterHouse({ fetch: async () => json({ chain: 'solana', inAmount: '1', outAmount: '1', transaction: solTx(new Uint8Array(32).fill(9)).toString('base64') }) });
  got = undefined;
  await assert.rejects(executeSolanaOrder(other, wallet, { inputMint: 'A', outputMint: 'B', amount: '1' }), (e) => e.code === 'UNSAFE_ORDER');
  assert.equal(got, undefined);
  const issueApi = new RouterHouse({ fetch: async () => json({ transaction: null, issues: { gas: { token: 'SOL', have: '0', need: '5000' } } }) });
  await assert.rejects(executeSolanaOrder(issueApi, wallet, { inputMint: 'A', outputMint: 'B', amount: '1' }), InsufficientGasError);
});

test('Solana: simulate on the order only, the height, and a status that says expired or what was received', async () => {
  const seen = [];
  const rh = new RouterHouse({ retries: 0, fetch: async (u) => { seen.push(new URL(u)); return json({ chainId: 'solana', blockHeight: 900, slot: 1000, status: 'expired' }); } });
  const p = { chainId: 'solana', inputMint: 'A', outputMint: 'B', amount: '1' };
  await rh.order({ ...p, taker: 'T', simulate: true }); assert.equal(seen.at(-1).searchParams.get('simulate'), 'true');
  await rh.order({ ...p, taker: 'T' }); assert.equal(seen.at(-1).searchParams.has('simulate'), false);
  await rh.quote({ ...p, simulate: true }); assert.equal(seen.at(-1).searchParams.has('simulate'), false, 'a quote has nothing to run');
  assert.equal((await solanaHeight(rh)).blockHeight, 900); assert.equal(seen.at(-1).pathname, '/v1/chains/solana/height');
  assert.equal((await solanaStatus(rh, 'sig', { taker: 'T', outputMint: 'B', lastValidBlockHeight: 1000, orderId: 'ord_1' })).status, 'expired');
  assert.equal(seen.at(-1).pathname + seen.at(-1).search, '/v1/status/sig?chainId=solana&taker=T&outputMint=B&lastValidBlockHeight=1000&orderId=ord_1');
  await solanaStatus(rh, 'sig', { lastValidBlockHeight: null }); assert.equal(seen.at(-1).search, '?chainId=solana');
  const down = new RouterHouse({ retries: 0, fetch: async () => json({ error: { code: 'SOLANA_UNAVAILABLE', message: 'x' } }, 503) });
  await assert.rejects(solanaHeight(down), (e) => e instanceof UpstreamError && e.code === 'SOLANA_UNAVAILABLE');
});

test('onStep may return anything: code that compiled on 0.4.5 still compiles', () => {
  const at = (p) => fileURLToPath(new URL(p, import.meta.url));
  execFileSync(process.execPath, [at('../../../node_modules/typescript/bin/tsc'), '--noEmit', '--strict', '--skipLibCheck', '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler', '--lib', 'es2022,dom', '--types', 'node', at('./types/on-step.ts')], { stdio: 'pipe', encoding: 'utf8' });
});

test('a Solana order goes to the wallet only while it can still be signed', async (t) => {
  const payer = new Uint8Array(32).fill(8); const me = base58(payer);
  const tx = Buffer.concat([Buffer.from([1]), Buffer.alloc(64), Buffer.from([0x80, 1, 0, 0, 1]), Buffer.from(payer), Buffer.alloc(32), Buffer.from([0, 0])]).toString('base64');
  const setup = ({ order = {}, height = () => json({ blockHeight: 900 }) } = {}) => {
    const c = { asked: 0, opened: 0, orders: 0 };
    const rh = new RouterHouse({ retries: 0, fetch: async (u) => { if (new URL(u).pathname === '/v1/chains/solana/height') { c.asked++; return height(); } c.orders++; return json({ chain: 'solana', inAmount: '1', outAmount: '1', transaction: tx, lastValidBlockHeight: 1000, signWithinSeconds: 28, ...order }); } });
    const wallet = { name: 'T', accounts: [{ address: me }], features: { 'solana:signAndSendTransaction': { signAndSendTransaction: async () => { c.opened++; return [{ signature: new Uint8Array([1]) }]; } } } };
    return { c, run: (opts) => executeSolanaOrder(rh, wallet, { inputMint: 'A', outputMint: 'B', amount: '1' }, opts) };
  };
  const expired = (e) => e.code === 'ORDER_EXPIRED' && e.details.lastValidBlockHeight === 1000;
  let s = setup(); await s.run(); assert.deepEqual(s.c, { asked: 1, opened: 1, orders: 1 });
  // the app shows the order and waits for the person: that wait counts, also when the device slept (only the wall clock moved)
  let skip = 0; const wall = Date.now.bind(Date); t.mock.method(Date, 'now', () => wall() + skip);
  s = setup(); await assert.rejects(s.run({ onStep: async () => { await new Promise((r) => setTimeout(r, 20)); skip += 29_000; } }), expired);
  assert.deepEqual(s.c, { asked: 0, opened: 0, orders: 1 }, 'no wallet, and never a new order on its own');
  // the chain is past it
  s = setup({ height: () => json({ blockHeight: 1001 }) }); await assert.rejects(s.run(), expired); assert.equal(s.c.opened, 0);
  // the height cannot be read: not signed, the API's own error
  s = setup({ height: () => json({ error: { code: 'UPSTREAM_UNAVAILABLE', message: 'x' } }, 503) }); await assert.rejects(s.run(), (e) => e.code === 'UPSTREAM_UNAVAILABLE'); assert.equal(s.c.opened, 0);
  s = setup({ height: () => json({}) }); await assert.rejects(s.run(), expired); assert.equal(s.c.opened, 0);
  // too few blocks left to sign, send and land
  s = setup({ height: () => json({ blockHeight: 991 }) }); await assert.rejects(s.run(), expired); assert.equal(s.c.opened, 0);
  s = setup({ height: () => json({ blockHeight: 990 }) }); await s.run(); assert.equal(s.c.opened, 1);
  // the API does not know the seconds (null): the block height still decides
  s = setup({ order: { signWithinSeconds: null }, height: () => json({ blockHeight: 1001 }) }); await assert.rejects(s.run(), expired); assert.equal(s.c.opened, 0);
  s = setup({ order: { signWithinSeconds: null } }); await s.run(); assert.deepEqual(s.c, { asked: 1, opened: 1, orders: 1 });
  // the seconds are missing: the block height still decides (2027-01-01: an order dead at block 1000 opened the wallet at 1001)
  s = setup({ order: { signWithinSeconds: undefined }, height: () => json({ blockHeight: 1001 }) }); await assert.rejects(s.run(), expired); assert.equal(s.c.opened, 0);
  s = setup({ order: { signWithinSeconds: undefined } }); await s.run(); assert.deepEqual(s.c, { asked: 1, opened: 1, orders: 1 });
  // only the seconds are known: they decide
  s = setup({ order: { lastValidBlockHeight: null } }); await s.run(); assert.deepEqual(s.c, { asked: 0, opened: 1, orders: 1 });
  // neither is known: nobody can say whether it still lands, so the wallet stays closed
  for (const none of [undefined, null]) { s = setup({ order: { signWithinSeconds: none, lastValidBlockHeight: none } }); await assert.rejects(s.run(), (e) => e.code === 'UNSAFE_ORDER' && /no end time/.test(e.message)); assert.equal(s.c.opened, 0); }
  // a rejected onStep promise stops the swap
  s = setup(); await assert.rejects(s.run({ onStep: async () => { throw new Error('closed'); } }), /closed/); assert.equal(s.c.opened, 0);
  // a runtime without performance (some React Native engines)
  const perf = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  Object.defineProperty(globalThis, 'performance', { value: undefined, configurable: true, writable: true });
  try { s = setup(); await s.run(); assert.equal(s.c.opened, 1); } finally { Object.defineProperty(globalThis, 'performance', perf); }
  // stopped while the order was shown
  const ac = new AbortController(); s = setup(); await assert.rejects(s.run({ signal: ac.signal, onStep: async () => { ac.abort(); } })); assert.equal(s.c.opened, 0);
});

// ----------------------------------------------------------------------------------- live: turns on with the API
const LIVE = !!process.env.LIVE;
test('LIVE: token search finds USDC on Base by its symbol', { skip: !LIVE }, async () => {
  const rh = new RouterHouse({ retries: 2 });
  const r = await rh.searchTokens(8453, 'usdc', { limit: 5 });
  assert.ok(Array.isArray(r.results) && r.results.length > 0, 'search returns tokens');
  assert.ok(r.results.some((x) => x.address.toLowerCase() === USDC.toLowerCase()), 'USDC on Base is found by its symbol');
});

test('LIVE: an order for an empty wallet carries issues once the API checks balances', { skip: !LIVE }, async (t) => {
  const rh = new RouterHouse({ retries: 2 });
  const empty = '0x000000000000000000000000000000000000dEaD'.replace('dEaD', '1234');
  // today the live API refuses such an order with 409 INSUFFICIENT_BALANCE (a typed InsufficientBalanceError)
  const o = await rh.order({ chainId: 8453, inputToken: USDC, outputToken: NATIVE, amount: '5000000', taker: empty }).catch((e) => {
    if (e instanceof InsufficientBalanceError && e.code === 'INSUFFICIENT_BALANCE') return null;
    throw e;
  });
  if (o === null) { t.diagnostic('the API refuses the order with INSUFFICIENT_BALANCE (typed)'); return; }
  if (!(await rh.supports('orderIssues')) && !o.issues) { t.diagnostic('the API does not send issues yet'); return; }
  assert.equal(orderIssues(o)[0]?.kind, 'balance');
  assert.equal(o.transaction, null);
});

test('coin facts in parts: ?partial=1 only when asked; the answer carries parts and pending; the signal is still the third argument', async () => {
  const seen = [];
  const body = { parts: { price: { state: 'not-read-yet', readAt: null }, supply: { state: 'read', readAt: '2026-12-27T00:00:00Z' } }, pending: true, priceUsd: null, unpriced: false };
  const rh = new RouterHouse({ fetch: async (u) => { seen.push(new URL(u)); return json(body); } });
  const facts = await rh.tokenFacts(8453, '0xAbC', undefined, true);
  assert.equal(facts.pending, true);
  assert.equal(facts.parts.price.state, 'not-read-yet');
  await rh.tokenFacts(8453, '0xAbC');
  await rh.tokenFacts(8453, '0xAbC', new AbortController().signal);
  await rh.tokenFacts(8453, '0xAbC', undefined, false);
  assert.deepEqual(seen.map((u) => u.pathname + u.search), ['/v1/tokens/8453/0xAbC?partial=1', '/v1/tokens/8453/0xAbC', '/v1/tokens/8453/0xAbC', '/v1/tokens/8453/0xAbC']);
  const stop = new AbortController(); stop.abort();
  await assert.rejects(rh.tokenFacts(8453, '0xAbC', stop.signal, true));
  assert.equal(seen.length, 4, 'a stopped call asks nothing');
});

test('launchpad data: coverage, token, trades and candles hit their paths with their query', async () => {
  const urls = [];
  const rh = new RouterHouse({ fetch: async (u) => { urls.push(new URL(u)); return json({}); } });
  await rh.launchpadCoverage();
  await rh.launchpadToken(8453, '0xAbC');
  await rh.launchpadTrades('solana', 'MiNt', { limit: 20, before: 'n1' });
  await rh.launchpadCandles(99901, '0xdef', { interval: '1h', limit: 50 });
  await rh.launchpadTrades(56, '0x1');
  assert.deepEqual(urls.map((u) => u.pathname + u.search), [
    '/v1/launchpad/coverage',
    '/v1/launchpad/tokens/8453/0xAbC',
    '/v1/launchpad/tokens/solana/MiNt/trades?limit=20&before=n1',
    '/v1/launchpad/tokens/99901/0xdef/candles?interval=1h&limit=50',
    '/v1/launchpad/tokens/56/0x1/trades',
  ]);
});

// Cross-chain helpers (opens when RouterHouse switches cross-chain on). Fixtures only, no live call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RouterHouse, RouterHouseError, executeXchainOrder, checkXchainOrder, decodeOpenCalldata, xchainQuery, waitForXchain, GULLY_ORDER_DATA_TYPEHASH } from '../dist/index.js';

const ZERO = '0x0000000000000000000000000000000000000000';
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const U = '0x1111111111111111111111111111111111111111';
const OS = '0x9999999999999999999999999999999999999999';
const N = '0x' + '22'.repeat(32);
const w = (x) => BigInt(x).toString(16).padStart(64, '0');
const a = (x) => x.toLowerCase().slice(2).padStart(64, '0');

// open() calldata for this order (pinned against `cast calldata` in gully-ops l3/routerhouse-api/tests/xchain.test.mjs)
const DATA = { inputToken: USDC, inputAmount: '10000000', destinationChainId: 4663, outputToken: ZERO, outputAmount: '4919700000000000', recipient: U, refundTo: U, nonce: N };
const openData = (d = DATA, deadline = 1765368600) => '0xe917a962' + w(32) + w(deadline) + GULLY_ORDER_DATA_TYPEHASH.slice(2) + w(96) + w(256) + a(d.inputToken) + w(d.inputAmount) + w(d.destinationChainId) + a(d.outputToken) + w(d.outputAmount) + a(d.recipient) + a(d.refundTo) + N.slice(2);
const ORDER = () => ({
  state: 'ready',
  orderId: '0x' + 'ab'.repeat(32),
  order: { originChainId: 8453, originSettler: OS, user: U, fillDeadline: 1765368600, orderDataType: GULLY_ORDER_DATA_TYPEHASH, orderData: { ...DATA } },
  steps: [
    { step: 'approve-lock', chainId: 8453, transaction: { chainId: 8453, from: U, to: USDC, data: '0x095ea7b3' + a(OS) + w(DATA.inputAmount), value: '0' } },
    { step: 'open', chainId: 8453, transaction: { chainId: 8453, from: U, to: OS, data: openData(), value: '0' } },
  ],
  next: 'sign',
});
const PARAMS = { from: 8453, to: 4663, tokenIn: USDC, amountIn: 10_000_000n, tokenOut: ZERO, sender: U };

function fake(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const h = routes(new URL(url), init);
    return new Response(JSON.stringify(h.body), { status: h.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, calls };
}

test('xchainQuery: names the API uses, bigint amounts as integers', () => {
  const q = new URLSearchParams(xchainQuery({ ...PARAMS, slippageBps: 'auto' }));
  assert.equal(q.get('from'), '8453');
  assert.equal(q.get('to'), '4663');
  assert.equal(q.get('amountIn'), '10000000');
  assert.equal(q.get('slippageBps'), 'auto');
});

test('client.xchain: pairs and quote are GETs, order is a JSON POST with the sender, status names both chains', async () => {
  const f = fake((u) => ({ body: u.pathname === '/v1/xchain/order' ? ORDER() : { ok: true } }));
  const rh = new RouterHouse({ fetch: f.fetch });
  await rh.xchain.pairs();
  await rh.xchain.quote(PARAMS);
  await rh.xchain.order(PARAMS);
  await rh.xchain.status('0x' + 'ab'.repeat(32), 8453, 4663);
  assert.deepEqual(f.calls.map((c) => [c.init.method, new URL(c.url).pathname]), [['GET', '/v1/xchain/pairs'], ['GET', '/v1/xchain/quote'], ['POST', '/v1/xchain/order'], ['GET', '/v1/xchain/orders/0x' + 'ab'.repeat(32)]]);
  assert.deepEqual(JSON.parse(f.calls[2].init.body), { from: 8453, to: 4663, tokenIn: USDC, amountIn: '10000000', tokenOut: ZERO, sender: U });
  assert.equal(new URL(f.calls[3].url).search, '?from=8453&to=4663');
});

test('while cross-chain is off the API answers 404 and the helpers reject with it', async () => {
  const f = fake(() => ({ status: 404, body: { error: { code: 'NOT_FOUND', message: 'Unknown path' } } }));
  const rh = new RouterHouse({ fetch: f.fetch, retries: 0 });
  await assert.rejects(rh.xchain.quote(PARAMS), (e) => e instanceof RouterHouseError && e.status === 404);
  await assert.rejects(executeXchainOrder(rh, { sendTransaction: async () => { throw new Error('must not sign'); } }, PARAMS), (e) => e.status === 404);
});

test('decodeOpenCalldata reads the terms back', () => {
  const d = decodeOpenCalldata(openData());
  assert.equal(d.fillDeadline, 1765368600);
  assert.deepEqual(d.orderData, { ...DATA, inputToken: USDC });
});

test('checkXchainOrder refuses an order that pays someone else, refunds elsewhere, approves too much or hides other terms in open()', () => {
  assert.doesNotThrow(() => checkXchainOrder(ORDER(), PARAMS));
  const other = '0x7777777777777777777777777777777777777777';
  const o1 = ORDER(); o1.order.orderData.recipient = other;
  assert.throws(() => checkXchainOrder(o1, PARAMS), /another recipient/);
  const o2 = ORDER(); o2.order.orderData.refundTo = other;
  assert.throws(() => checkXchainOrder(o2, PARAMS), /refunds would go/);
  const o3 = ORDER(); o3.steps[0].transaction.data = '0x095ea7b3' + a(OS) + w(10n ** 30n);
  assert.throws(() => checkXchainOrder(o3, PARAMS), (e) => e.code === 'UNSAFE_APPROVAL');
  const o4 = ORDER(); o4.steps[1].transaction.data = openData({ ...DATA, recipient: other });
  assert.throws(() => checkXchainOrder(o4, PARAMS), /open\(\) carries another recipient/);
  const o5 = ORDER(); o5.steps[1].transaction.to = other;
  assert.throws(() => checkXchainOrder(o5, PARAMS), /not sent to the order settler/);
  const o6 = ORDER(); o6.steps[0].chainId = 56;
  assert.throws(() => checkXchainOrder(o6, PARAMS), /not on chain 8453/);
  const o7 = ORDER(); o7.steps[1].transaction.value = '5';
  assert.throws(() => checkXchainOrder(o7, PARAMS), /wrong value/);
});

test('executeXchainOrder: the wallet signs approve then open, each mined before the next; the destination swap is left to the recipient', async () => {
  let n = 0;
  const f = fake((u) => {
    if (u.pathname === '/v1/xchain/order') return { body: ORDER() };
    if (u.pathname.startsWith('/v1/status/')) return { body: { status: 'success' } };
    return { status: 404, body: {} };
  });
  const rh = new RouterHouse({ fetch: f.fetch });
  const sent = [];
  const sender = { sendTransaction: async (tx) => { sent.push(tx); return '0x' + String(++n).padStart(64, '0'); } };
  const r = await executeXchainOrder(rh, sender, PARAMS);
  assert.equal(r.orderId, '0x' + 'ab'.repeat(32));
  assert.equal(sent.length, 2);
  assert.ok(sent[0].data.startsWith('0x095ea7b3'));
  assert.ok(sent[1].data.startsWith('0xe917a962'));
  assert.ok(sent.every((t) => t.chainId === 8453 && t.account === U));
  assert.equal(r.hashes.length, 2);
});

test('executeXchainOrder: nothing is signed when the order fails the checks', async () => {
  const bad = ORDER(); bad.order.orderData.recipient = '0x7777777777777777777777777777777777777777';
  const f = fake(() => ({ body: bad }));
  const rh = new RouterHouse({ fetch: f.fetch });
  await assert.rejects(executeXchainOrder(rh, { sendTransaction: async () => { throw new Error('must not sign'); } }, PARAMS), (e) => e.code === 'UNSAFE_ORDER');
});

test('executeXchainOrder: a batching wallet gets the steps in one request', async () => {
  const f = fake(() => ({ body: ORDER() }));
  const rh = new RouterHouse({ fetch: f.fetch });
  let batch = null;
  const sender = { sendTransaction: async () => { throw new Error('one by one not expected'); }, sendCalls: async (calls) => { batch = calls; return ['0x' + '01'.repeat(32), '0x' + '02'.repeat(32)]; } };
  const r = await executeXchainOrder(rh, sender, PARAMS);
  assert.equal(batch.length, 2);
  assert.equal(r.hashes.length, 2);
});

test('waitForXchain polls until a final state', async () => {
  let i = 0;
  const f = fake(() => ({ body: { state: ++i < 2 ? 'open' : 'claimed' } }));
  const rh = new RouterHouse({ fetch: f.fetch });
  const st = await waitForXchain(rh, '0x' + 'ab'.repeat(32), 8453, 4663, { intervalMs: 1 });
  assert.equal(st.state, 'claimed');
});

test('waitForXchain stops at once when its signal is aborted', async () => {
  const f = fake(() => ({ body: { state: 'open' } }));
  const rh = new RouterHouse({ fetch: f.fetch });
  const ac = new AbortController();
  const p = waitForXchain(rh, '0x' + 'ab'.repeat(32), 8453, 4663, { intervalMs: 60_000, signal: ac.signal });
  setTimeout(() => ac.abort(new Error('stopped by the caller')), 20);
  const t0 = Date.now();
  await assert.rejects(p, /stopped by the caller/);
  assert.ok(Date.now() - t0 < 5000, 'did not wait out the interval');
  const done = new AbortController(); done.abort(new Error('already stopped'));
  await assert.rejects(waitForXchain(rh, '0x' + 'ab'.repeat(32), 8453, 4663, { signal: done.signal }), /already stopped/);
});

// ---- origin swap + origin approval (paying with a token that is not the lock asset) -------------------------------
const DAI = '0x50c5725949a6f0c72e6c4a641f24049a917db0cb';
const ROUTER = '0x7577aecb9862a7a6022dcf1d3a3623ed91edd9c6';
const P2 = '0x000000000022d473030f116ddee9f6b43ac78ba3';
const NOW = 1_800_000_000;
const SWAP_PARAMS = { ...PARAMS, tokenIn: DAI, amountIn: 25_000_000_000_000_000_000n };
const originSteps = (o = {}) => [
  { step: 'origin-approval', chainId: 8453, transaction: { chainId: 8453, from: U, to: o.approveTo ?? DAI, data: '0x095ea7b3' + a(o.spender ?? ROUTER) + w(o.amount ?? SWAP_PARAMS.amountIn), value: '0' } },
  { step: 'origin-swap', chainId: 8453, transaction: { chainId: 8453, from: U, to: o.swapTo ?? ROUTER, data: '0xabcdef01', value: o.swapValue ?? '0' } },
];
const SWAP_ORDER = (o) => { const x = ORDER(); x.steps = [...originSteps(o), ...x.steps]; return x; };
const chk = (ord, opts = {}) => checkXchainOrder(ord, SWAP_PARAMS, { routers: [ROUTER], now: () => NOW, ...opts });

test('checkXchainOrder: origin swap only to a RouterHouse router; origin approvals exact, to the router or Permit2', () => {
  assert.doesNotThrow(() => chk(SWAP_ORDER()));
  assert.throws(() => checkXchainOrder(SWAP_ORDER(), SWAP_PARAMS), /without the chain's router contracts/);
  assert.throws(() => chk(SWAP_ORDER({ swapTo: '0x7777777777777777777777777777777777777777' })), /not sent to a RouterHouse router/);
  assert.throws(() => chk(SWAP_ORDER({ swapValue: '1' })), /wrong value/);
  assert.throws(() => chk(SWAP_ORDER({ amount: (1n << 256n) - 1n })), (e) => e.code === 'UNSAFE_APPROVAL' && /exact amount/.test(e.message));
  assert.throws(() => chk(SWAP_ORDER({ spender: '0x7777777777777777777777777777777777777777' })), (e) => e.code === 'UNSAFE_APPROVAL');
  assert.throws(() => chk(SWAP_ORDER({ approveTo: USDC })), /token you pay with/);
  assert.doesNotThrow(() => chk(SWAP_ORDER({ spender: P2 })));
  const p2 = (spender, amount, exp) => { const x = SWAP_ORDER(); x.steps.splice(1, 0, { step: 'origin-approval', chainId: 8453, transaction: { chainId: 8453, from: U, to: P2, data: '0x87517c45' + a(DAI) + a(spender) + w(amount) + w(exp), value: '0' } }); x.steps[0].transaction.data = '0x095ea7b3' + a(P2) + w(SWAP_PARAMS.amountIn); return x; };
  assert.doesNotThrow(() => chk(p2(ROUTER, SWAP_PARAMS.amountIn, NOW + 1800)));
  assert.throws(() => chk(p2(ROUTER, SWAP_PARAMS.amountIn, NOW + 30 * 86400)), /more than 1 hour/);
  assert.throws(() => chk(p2(ROUTER, (1n << 160n) - 1n, NOW + 1800)), /exact amount/);
  assert.throws(() => chk(p2('0x7777777777777777777777777777777777777777', SWAP_PARAMS.amountIn, NOW + 1800)), /not a RouterHouse router/);
});

test('executeXchainOrder reads the origin chain routers before signing an origin swap, and refuses one aimed elsewhere', async () => {
  const venues = { chainId: 8453, venues: [], routers: { gullyCorePools: null, fillRouter: ROUTER } };
  const okF = fake((u) => (u.pathname === '/v1/xchain/order' ? { body: SWAP_ORDER() } : u.pathname.startsWith('/v1/chains/8453/venues') ? { body: venues } : { status: 404, body: {} }));
  let batch = null;
  const r = await executeXchainOrder(new RouterHouse({ fetch: okF.fetch }), { sendTransaction: async () => { throw new Error('one by one not expected'); }, sendCalls: async (c) => { batch = c; return c.map((_, i) => '0x' + String(i + 1).padStart(64, '0')); } }, SWAP_PARAMS);
  assert.equal(batch.length, 4);
  assert.equal(r.hashes.length, 4);
  const badF = fake((u) => (u.pathname === '/v1/xchain/order' ? { body: SWAP_ORDER({ swapTo: '0x7777777777777777777777777777777777777777' }) } : u.pathname.startsWith('/v1/chains/8453/venues') ? { body: venues } : { status: 404, body: {} }));
  await assert.rejects(executeXchainOrder(new RouterHouse({ fetch: badF.fetch }), { sendTransaction: async () => { throw new Error('must not sign'); } }, SWAP_PARAMS), (e) => e.code === 'UNSAFE_ORDER');
});

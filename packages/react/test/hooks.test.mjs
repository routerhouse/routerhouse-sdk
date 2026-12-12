import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import * as mod from '../dist/index.js';

// React's scheduler keeps a MessageChannel open, which would keep this test process alive after the last test. Without
// one it falls back to timers.
delete globalThis.MessageChannel;
const { default: TestRenderer, act } = await import('react-test-renderer');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { RouterHouseProvider, useQuote, useOrder, useChains, RouterHouse, RouterHouseError } = mod;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('exports', () => {
  for (const k of ['useQuote', 'useOrder', 'useChains', 'useRouterHouse', 'RouterHouseProvider', 'RouterHouse', 'RouterHouseError']) assert.equal(typeof mod[k], 'function', k);
});

/** A client whose fetch is a recorded fake: every call is listed in `seen`; `answer(url)` gives { status, body }. */
function fake(answer) {
  const seen = [];
  const fetchFn = async (url, init) => {
    seen.push(String(url));
    await sleep(5);
    if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const a = answer(new URL(String(url)));
    return new Response(JSON.stringify(a.body), { status: a.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { client: new RouterHouse({ fetch: fetchFn, retries: 0 }), seen };
}

/** Renders one hook under the provider and keeps its latest state. */
async function mount(client, hook) {
  const state = { current: null };
  let props = {};
  const Probe = (p) => { state.current = hook(p); return null; };
  let r;
  await act(async () => { r = TestRenderer.create(createElement(RouterHouseProvider, { client }, createElement(Probe, props))); });
  return {
    state,
    async set(next) { props = next; await act(async () => { r.update(createElement(RouterHouseProvider, { client }, createElement(Probe, props))); }); },
    // act() applies queued updates when it returns, so a long wait is made of short ones.
    async wait(ms) { for (let left = ms; left > 0; left -= 25) await act(async () => { await sleep(Math.min(25, left)); }); },
    async unmount() { await act(async () => { r.unmount(); }); },
  };
}

const Q = (chainId, amount) => ({ chainId, inputToken: '0x0000000000000000000000000000000000000000', outputToken: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', amount });

test('useQuote: waits for the debounce, then holds the quote; null pauses', async () => {
  const { client, seen } = fake((u) => ({ body: { outAmount: u.searchParams.get('amount') + '00' } }));
  const h = await mount(client, (p) => useQuote(p.params ?? null, { debounceMs: 400, refreshMs: 0 }));
  assert.equal(seen.length, 0, 'nothing is asked while paused');
  await h.set({ params: Q(8453, 1n) });
  await h.wait(15);
  assert.equal(seen.length, 0, 'still inside the debounce');
  await h.wait(800);
  assert.equal(seen.length, 1);
  assert.equal(h.state.current.data.outAmount, '100');
  assert.equal(h.state.current.loading, false);
  assert.equal(h.state.current.error, null);
  await h.unmount();
});

test('useQuote: typing asks once for the last value, also after a refresh has happened', async () => {
  const { client, seen } = fake((u) => ({ body: { outAmount: u.searchParams.get('amount') } }));
  const h = await mount(client, (p) => useQuote(p.params, { debounceMs: 400, refreshMs: 0 }));
  await h.set({ params: Q(8453, 1n) });
  await h.wait(700);
  await act(async () => { h.state.current.refresh(); });
  await h.wait(150);
  assert.equal(seen.length, 2, 'refresh() asks at once, without the debounce');
  for (const a of [2n, 3n, 4n]) await h.set({ params: Q(8453, a) });
  await h.wait(900);
  assert.equal(seen.length, 3, `three quick changes after a refresh make one request, saw ${seen.length - 2}`);
  assert.equal(h.state.current.data.outAmount, '4');
  await h.unmount();
});

test('useQuote: an API refusal lands in error with its code; data clears', async () => {
  const { client } = fake(() => ({ status: 422, body: { error: { code: 'NO_ROUTE', message: 'No route' } } }));
  const h = await mount(client, () => useQuote(Q(8453, 5n), { debounceMs: 0, refreshMs: 0 }));
  await h.wait(80);
  assert.ok(h.state.current.error instanceof RouterHouseError);
  assert.equal(h.state.current.error.code, 'NO_ROUTE');
  assert.equal(h.state.current.data, null);
  await h.unmount();
});

test('useQuote: refreshMs asks again while mounted and stops after unmount', async () => {
  const { client, seen } = fake(() => ({ body: { outAmount: '1' } }));
  const h = await mount(client, () => useQuote(Q(56, 1n), { debounceMs: 0, refreshMs: 50 }));
  await h.wait(1200);
  const n = seen.length;
  assert.ok(n >= 3, `asked ${n} times in 1.2 s`);
  await h.unmount();
  await sleep(300);
  assert.equal(seen.length, n, 'no request after unmount');
});

test('useOrder asks /v1/order with the taker; useChains reads /v1/chains', async () => {
  const { client, seen } = fake((u) => (u.pathname === '/v1/chains' ? { body: { chains: [{ chainId: 6714, name: 'Anubis', family: 'evm', nativeToken: 'gasDAI', status: 'live' }] } } : { body: { approvals: [], transaction: null } }));
  const taker = '0x1111111111111111111111111111111111111111';
  const h = await mount(client, () => ({ order: useOrder({ ...Q(8453, 1n), taker }, { debounceMs: 0 }), chains: useChains() }));
  await h.wait(100);
  assert.ok(seen.some((u) => u.includes('/v1/order?') && u.includes(`taker=${taker}`)));
  assert.equal(h.state.current.chains.data[0].name, 'Anubis');
  assert.deepEqual(h.state.current.order.data.approvals, []);
  await h.unmount();
});

test.after(() => { const left = process.getActiveResourcesInfo().filter((x) => x !== 'TTYWrap' && x !== 'PipeWrap'); if (left.length) console.log('still open after the tests:', left.join(', ')); });

test('useOrder: an order for other parameters is never shown (no stale transaction to sign)', async () => {
  const { client } = fake((u) => ({ body: { inAmount: u.searchParams.get('amount'), transaction: { to: '0x1', data: '0x', value: '0', chainId: 8453 } } }));
  const T = '0x1111111111111111111111111111111111111111';
  const h = await mount(client, (p) => useOrder(p.params ?? null, { debounceMs: 300 }));
  await h.set({ params: { ...Q(8453, 1n), taker: T } });
  await h.wait(500);
  assert.equal(h.state.current.data.inAmount, '1');
  await h.set({ params: { ...Q(8453, 2n), taker: T } });
  assert.equal(h.state.current.data, null, 'the amount-1 order is gone as soon as the amount changes');
  await h.wait(500);
  assert.equal(h.state.current.data.inAmount, '2');
  await h.set({ params: null });
  assert.equal(h.state.current.data, null, 'paused (wallet disconnected): no order shown');
  await h.unmount();
});

// Solana price impact (2026-12-27): from 15 % nothing goes to the wallet until the person agreed, also while the API does not ask yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RouterHouse, PriceRefusedError } from '../dist/index.js';
import { executeSolanaOrder, base58 } from '../dist/solana.js';

const KEY = new Uint8Array(32).fill(7); const ADDR = base58(KEY);
const TX = Buffer.concat([Buffer.from([1]), Buffer.alloc(64), Buffer.from([0x80, 1, 0, 0, 1]), Buffer.from(KEY), Buffer.alloc(32), Buffer.from([0, 0])]).toString('base64');
const P = { inputMint: 'So11111111111111111111111111111111111111112', outputMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', amount: '800000000000' };
function setup({ guard, impacts }) {
  const seen = []; let sent = 0; let i = 0;
  const fetch = async (u) => {
    const a = new URL(u).searchParams.get('acceptPriceImpactBps'); seen.push(a); const im = impacts[Math.min(i++, impacts.length - 1)];
    const refuse = guard && im >= 1500 && !(a && Number(a) >= im);
    return new Response(JSON.stringify(refuse ? { error: { code: 'PRICE_IMPACT_CONFIRM', message: 'x', details: { priceImpactBps: im, quote: { minOutAmount: '1' } } } } : { priceImpactBps: im, transaction: TX, notes: [], minOutAmount: '1' }), { status: refuse ? 422 : 200, headers: { 'content-type': 'application/json' } });
  };
  const wallet = { accounts: [{ address: ADDR }], features: { 'solana:signAndSendTransaction': { signAndSendTransaction: async () => { sent++; return [{ signature: new Uint8Array(64).fill(1) }]; } } } };
  return { client: new RouterHouse({ fetch }), wallet, seen, sent: () => sent };
}
for (const guard of [false, true]) {
  const api = guard ? 'API asks' : 'API does not ask yet';
  test(`${api}: a normal trade goes straight through`, async () => {
    const s = setup({ guard, impacts: [17.1] }); await executeSolanaOrder(s.client, s.wallet, P); assert.deepEqual(s.seen, [null]); assert.equal(s.sent(), 1);
  });
  test(`${api}: no confirmImpact means a refusal, never a signature`, async () => {
    const s = setup({ guard, impacts: [8977.97] });
    await assert.rejects(executeSolanaOrder(s.client, s.wallet, P), (e) => e instanceof PriceRefusedError && e.code === 'PRICE_IMPACT_CONFIRM' && e.details.priceImpactBps === 8977.97); assert.equal(s.sent(), 0);
  });
  test(`${api}: a no stops it`, async () => {
    const s = setup({ guard, impacts: [8977.97] }); await assert.rejects(executeSolanaOrder(s.client, s.wallet, P, { confirmImpact: () => false }), { code: 'PRICE_IMPACT_CONFIRM' }); assert.equal(s.sent(), 0);
  });
  test(`${api}: a yes covers what was shown plus one point; a worse price is asked again`, async () => {
    const s = setup({ guard, impacts: [2000, 3000] }); const asked = [];
    await executeSolanaOrder(s.client, s.wallet, P, { confirmImpact: async (d) => { asked.push(d.priceImpactBps); return true; } });
    assert.deepEqual(asked, [2000, 3000]); assert.deepEqual(s.seen, [null, '2100', '3100']); assert.equal(s.sent(), 1);
  });
}
test('beforeSign sees the order and the bytes; when it throws the wallet is never called and the error is unchanged', async () => {
  const s = setup({ impacts: [17.1] }); const stop = new Error('not this one'); let got;
  await assert.rejects(executeSolanaOrder(s.client, s.wallet, P, { beforeSign: async (d) => { got = d; throw stop; } }), (e) => e === stop); assert.equal(s.sent(), 0);
  assert.equal(got.taker, ADDR); assert.equal(got.order.transaction, TX); assert.equal(Buffer.from(got.transaction).toString('base64'), TX);
  await executeSolanaOrder(s.client, s.wallet, P, { beforeSign: () => {} }); assert.equal(s.sent(), 1);
});

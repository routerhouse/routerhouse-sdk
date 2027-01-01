// An agent never gets a Solana transaction that loses 15 % or more until it says the person agreed (2026-12-27).
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from '../dist/index.js';
import { RouterHouse } from '@routerhouse/sdk';
const Q = { chain: 'solana', inputMint: 'So11111111111111111111111111111111111111112', outputMint: 'DpyVL7crxmDAgKuCZ6heGVkPzGAWyx7fkRDRrASadeep', inAmount: '1', outAmount: '100', otherAmountThreshold: '99', slippageBps: 50, priceImpactBps: 8977.97, priceImpactPct: '0.897797', gullyFee: null, platformFee: null, routePlan: [], notes: [], transaction: 'QUJD' };
const ctx = { client: new RouterHouse({ fetch: async (u) => new Response(JSON.stringify(/chains/.test(u) ? { chains: [] } : Q), { status: 200, headers: { 'content-type': 'application/json' } }) }), fetch };
const tool = (n) => TOOLS.find((t) => t.name === n);
const A = { chain: 'solana', inputToken: 'SOL', outputToken: 'DEEP', amount: '800', taker: 'US517G5965aydkZ46HS38QLi7UQiSojurfbQfKCELFx' };
test('quote says the impact in basis points and in words', async () => {
  const r = await tool('quote').run(ctx, A); assert.equal(r.data.priceImpactBps, 8977.97); assert.match(r.data.priceImpact, /89\.78 %/);
});
test('build_order stops, and gives no transaction', async () => {
  await assert.rejects(tool('build_order').run(ctx, A), (e) => e.code === 'needs_user_confirmation' && /89\.78 %/.test(e.message) && !JSON.stringify(e.extra).includes('QUJD'));
  const r = await tool('build_order').run(ctx, { ...A, acceptPriceImpactBps: 9100 }); assert.equal(r.data.transaction, 'QUJD');
});

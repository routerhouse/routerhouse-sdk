// The words and sums of the Solana box, without a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const r = await build({ entryPoints: [fileURLToPath(new URL('../src/solana/logic.ts', import.meta.url))], bundle: true, write: false, format: 'esm' });
const m = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
const W = '6hbgMtJxFruCv7nRm14qQeqsLirTs9Tat5QujYVYrc4r'; const USDC = m.SOL_TOKENS[1].mint; const DEEP = m.SOL_TOKENS[2].mint;
test('amounts keep small numbers readable and never round up', () => { assert.equal(m.amt('8869250809', 6), '8,869.250809'); assert.equal(m.amt('4733', 9), '0.00000473'); assert.equal(m.amt('149250', 9), '0.000149'); assert.equal(m.amt('0', 9), '0'); });
test('the site fee: which coin, which wallet, and why not', () => {
  assert.equal(m.solSiteFee(null, W, m.SOL, DEEP).state, 'none'); assert.equal(m.solSiteFee('5000', W, m.SOL, DEEP).state, 'over'); assert.equal(m.solSiteFee('0.5', W, m.SOL, DEEP).state, 'over'); assert.equal(m.solSiteFee('50', '0x1111111111111111111111111111111111111111', m.SOL, DEEP).state, 'norecipient');
  const f = (a, b) => { const x = m.solSiteFee('50', W, a, b); return [x.mode, x.inSol]; }; assert.deepEqual(f(m.SOL, DEEP), ['inputMint', true]); assert.deepEqual(f(DEEP, m.SOL), ['outputMint', true]); assert.deepEqual(f(USDC, DEEP), ['inputMint', false]);
});
test('price impact: warned from 1 %, a yes from 15 %, unknown is said as unknown', () => { assert.deepEqual([99, 100, 1500, null].map((b) => m.impactOf({ priceImpactBps: b }).level), ['', 'warn', 'bad', 'warn']); assert.equal(m.impactOf({}).text, 'not known'); });
test('failed test runs and wallet answers in plain words', () => { assert.match(m.simWords({ InstructionError: [1, { Custom: 1 }] }), /not hold enough/); assert.match(m.simWords('BlockhashNotFound'), /expired/); assert.match(m.simWords({ InstructionError: [3, { Custom: 6001 }] }), /not sent to your wallet/); assert.match(m.errWords({ code: 4001 }), /declined/); assert.match(m.errWords({ code: 'NO_ROUTE' }), /No route/); });

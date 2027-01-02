// The check that reads a Solana order before a wallet sees it, against orders recorded from the live router (one per venue),
// and against the same orders changed the way a thief would change them. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSolanaOrder, tokenAccountOf, isSolanaAddress, SOLANA_CHECKED_VENUES, SOLANA_ROUTER_FEE_WALLETS, base58 } from '../dist/solana.js';
import * as all from '../dist/solana.js';

import { fx, T, SITE, THIEF, USDC, TOKEN, BUDGET, un58, bytes, ask, swapKey, redo, same, BAD } from './solana-check-cases.mjs';

for (const n of Object.keys(fx.orders)) test(`a real order passes: ${n}`, async () => {
  const o = fx.orders[n]; const r = await checkSolanaOrder(bytes(o), ask(n));
  assert.deepEqual(r.problems, []); assert.equal(r.ok, true);
  assert.ok(r.spends <= BigInt(o.inAmount)); assert.ok(r.getsAtLeast >= BigInt(o.minOutAmount));
  assert.deepEqual([...r.venues].sort(), [...new Set(o.routePlan.map((l) => l.venue))].sort());
  assert.equal(r.routerFee?.amount, BigInt(o.gullyFee.amount)); assert.ok(SOLANA_ROUTER_FEE_WALLETS.includes(r.routerFee.to));
  if (o.platformFee) { assert.equal(r.siteFee?.amount, BigInt(o.platformFee.amount)); assert.equal(r.siteFee.to, SITE[n]); }
});
test('every venue the check claims to read has a recorded order', () => {
  const seen = new Set(Object.values(fx.orders).flatMap((o) => o.routePlan.map((l) => l.venue)));
  assert.deepEqual(SOLANA_CHECKED_VENUES.filter((v) => !seen.has(v)), []);
});
test('token accounts are derived as Solana does', async () => {
  // USDC accounts of the recorded taker and of the router fee wallet, both present in the recorded orders
  const usdc = fx.orders['usdc-sol'].inputMint; const tx = Buffer.from(bytes(fx.orders['usdc-sol']));
  for (const w of [T, SOLANA_ROUTER_FEE_WALLETS[0]]) assert.ok(tx.includes(un58(await tokenAccountOf(w, usdc))));
  assert.equal(isSolanaAddress(T), true); assert.equal(isSolanaAddress('0x' + '1'.repeat(40)), false); assert.equal(isSolanaAddress(T.slice(0, 30)), false); assert.equal(base58(un58(T)), T);
});

for (const c of BAD) test(`refused: ${c.name}`, async () => {
  const r = await checkSolanaOrder(c.tx, c.ask); assert.equal(r.ok, false); assert.match(r.problems.join(' '), c.why);
});
test('the vectors other products use are the cases of this file', async () => {
  assert.equal(await (await import('../../../tools/solana-check-file.mjs')).vectors(), readFileSync(new URL('../../../tools/stand-in/solana-check-vectors.json', import.meta.url), 'utf8'), 'run node tools/solana-check-file.mjs');
});
test('the helper that changes a step leaves an unchanged order alone', () => { for (const o of Object.values(fx.orders)) assert.deepEqual(redo(bytes(o), BUDGET, same), bytes(o)); });
test('a token account under a program that is not one of the two token programs is refused', async () => {
  const o = fx.orders['usdc-sol']; const fake = THIEF; const wrong = await tokenAccountOf(T, o.inputMint, fake); const real = await tokenAccountOf(T, o.inputMint);
  const r = await checkSolanaOrder(swapKey(swapKey(bytes(o), TOKEN, fake), real, wrong), ask('usdc-sol')); assert.equal(r.ok, false);
});
test('decimals: the built-in ones win over what a page was told', async () => {
  const r = await checkSolanaOrder(bytes(fx.orders['usdc-sol']), ask('usdc-sol', { decimals: { input: 9, output: 9 } }));
  assert.equal(r.ok, false); assert.match(r.problems.join(' '), /decimals/); // "sell 0.01 USDC" while 10 are sold
  const ok = await checkSolanaOrder(bytes(fx.orders['usdc-sol']), ask('usdc-sol', { decimals: { input: 6, output: 9 } })); assert.deepEqual(ok.problems, []); assert.deepEqual(ok.decimalsProved, { input: true, output: true });
  assert.equal(all.solanaDecimals(USDC, 9), 6); assert.equal(all.solanaDecimals(THIEF, 5), 5); assert.equal(all.solanaDecimals(THIEF), null);
});
test('decimals: a coin nobody built in is proved by the payment step of the order, and said when it is not', async () => {
  const o = fx.orders['c-sell-sol']; const r = await checkSolanaOrder(bytes(o), ask('c-sell-sol', { decimals: { input: 6, output: 9 } }));
  assert.deepEqual(r.problems, []); assert.deepEqual(r.decimalsProved, { input: false, output: true });
});
test('the accounts an order opens and leaves open are named: each holds a deposit', async () => {
  const at = async (n) => (await checkSolanaOrder(bytes(fx.orders[n]), ask(n))).opens;
  assert.deepEqual(await at('sol-usdc'), [USDC]); assert.deepEqual(await at('usdc-sol'), []); // the account for wrapped SOL is closed again
});
test('random damage never passes with a changed meaning', async () => {
  const o = fx.orders['c-buy-deep']; const base = bytes(o); let passed = 0; let seed = 7;
  for (let k = 0; k < 400; k++) { seed = (seed * 1103515245 + 12345) % 2147483648; const at = 65 + (seed % (base.length - 65)); const b = base.slice(); b[at] ^= 1 << (seed % 8); const r = await checkSolanaOrder(b, ask('c-buy-deep')); if (r.ok) { passed++; assert.ok(r.spends <= BigInt(o.inAmount) && r.getsAtLeast >= BigInt(o.minOutAmount)); } }
  assert.ok(passed < 400);
});

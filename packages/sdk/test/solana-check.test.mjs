// The check that reads a Solana order before a wallet sees it, against orders recorded from the live router (one per venue),
// and against the same orders changed the way a thief would change them. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSolanaOrder, tokenAccountOf, isSolanaAddress, SOLANA_CHECKED_VENUES, SOLANA_ROUTER_FEE_WALLETS, base58 } from '../dist/solana.js';

const fx = JSON.parse(readFileSync(new URL('../../../tools/stand-in/solana-answers.json', import.meta.url), 'utf8'));
const T = fx.taker; const SITE = { 'sol-deep-fee': SOLANA_ROUTER_FEE_WALLETS[0], 'fee-out-sol': '7S9b5c2vEYhiVzqijW2SehGzJ5DAio1X2KdN2fEXgykX' };
const bytes = (o) => new Uint8Array(Buffer.from(o.transaction, 'base64'));
const ask = (n, over = {}) => { const o = fx.orders[n]; return { taker: T, inputMint: o.inputMint, outputMint: o.outputMint, amount: o.inAmount, minOutAmount: o.minOutAmount, routerFee: o.gullyFee, siteFee: o.platformFee ? { ...o.platformFee, to: SITE[n] } : null, ...over }; };
const B = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const un58 = (s) => { let n = 0n; for (const c of s) n = n * 58n + BigInt(B.indexOf(c)); return Buffer.from(n.toString(16).padStart(64, '0'), 'hex'); };
const swapKey = (buf, from, to) => { const b = Buffer.from(buf); const f = un58(from); let i = b.indexOf(f); assert.ok(i >= 0, 'the account is in the transaction'); while (i >= 0) { un58(to).copy(b, i); i = b.indexOf(f, i + 32); } return new Uint8Array(b); };
const u64 = (v) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b; };
const swapBytes = (buf, from, to) => { const b = Buffer.from(buf); const i = b.lastIndexOf(from); assert.ok(i >= 0); to.copy(b, i); return new Uint8Array(b); };
const USDC_OF_TAKER = await tokenAccountOf(T, fx.orders['usdc-sol'].inputMint);
const THIEF = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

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

const bad = (name, n, make, over, why) => test(`refused: ${name}`, async () => {
  const r = await checkSolanaOrder(make(bytes(fx.orders[n])), ask(n, over)); assert.equal(r.ok, false); assert.match(r.problems.join(' '), why);
});
const same = (b) => b;
bad('paid by another account', 'sol-usdc', (b) => swapKey(b, T, THIEF), {}, /paid by another account/);
bad('the coins go to somebody else\'s account', 'sol-usdc', (b) => swapKey(b, USDC_OF_TAKER, THIEF), {}, /not yours|guarantee|somebody else/);
bad('the router fee goes to somebody else', 'sol-usdc', (b) => swapKey(b, SOLANA_ROUTER_FEE_WALLETS[0], THIEF), {}, /not RouterHouse/);
bad('the router fee goes up', 'sol-usdc', same, { routerFee: { amount: '149999' } }, /not in the review/);
bad('a site fee nobody asked for', 'sol-deep-fee', same, { siteFee: null }, /not in the review/);
bad('the site fee goes to another wallet', 'sol-deep-fee', same, { siteFee: { amount: '500000', to: THIEF } }, /not in the review/);
bad('the site fee was dropped', 'sol-usdc', same, { siteFee: { amount: '500000', to: THIEF } }, /site's fee .* not in the transaction/);
bad('it sells more than agreed', 'usdc-sol', same, { amount: '9999999' }, /more/);
bad('it sells more SOL than agreed', 'sol-usdc', same, { amount: '99999999' }, /more than you agreed/);
bad('the guaranteed amount is lower than shown', 'sol-usdc', same, { minOutAmount: '5900385' }, /least you were shown/);
bad('another coin is bought', 'sol-usdc', same, { outputMint: fx.orders.hop.outputMint }, /least you were shown/);
bad('the minimum inside the swap is lowered', 'sol-usdc', (b) => swapBytes(b, u64(5900384), u64(1)), {}, /least you were shown/);
bad('a huge network fee', 'sol-usdc', (b) => swapBytes(b, u64(10002), u64(10n ** 12n)), {}, /network fee/);
bad('an unknown program', 'sol-usdc', (b) => swapKey(b, 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK', THIEF), {}, /program this check does not know/);
bad('a changed swap step (another function of the same program)', 'sol-usdc', (b) => swapBytes(b, Buffer.from('2b04ed0b1ac91e62', 'hex'), Buffer.from('2b04ed0b1ac91e63', 'hex')), {}, /program this check does not know/);
bad('a token approval hidden among the steps', 'sol-usdc', (b) => { const x = Buffer.from(b); const i = x.lastIndexOf(Buffer.from([1, 17])); x[i + 1] = 4; return new Uint8Array(x); }, {}, /token step/);
bad('cut short', 'sol-usdc', (b) => b.slice(0, -5), {}, /could not be read/);
bad('bytes added', 'sol-usdc', (b) => new Uint8Array([...b, 0]), {}, /could not be read/);
bad('a second signer', 'sol-usdc', (b) => { const x = Buffer.from(b); x[66] = 2; return new Uint8Array(x); }, {}, /could not be read|one signature/);
test('random damage never passes with a changed meaning', async () => {
  const o = fx.orders['c-buy-deep']; const base = bytes(o); let passed = 0; let seed = 7;
  for (let k = 0; k < 400; k++) { seed = (seed * 1103515245 + 12345) % 2147483648; const at = 65 + (seed % (base.length - 65)); const b = base.slice(); b[at] ^= 1 << (seed % 8); const r = await checkSolanaOrder(b, ask('c-buy-deep')); if (r.ok) { passed++; assert.ok(r.spends <= BigInt(o.inAmount) && r.getsAtLeast >= BigInt(o.minOutAmount)); } }
  assert.ok(passed < 400);
});

// The orders the check is held to: real ones recorded from the live router, and the same orders changed. Shared with the
// other products through tools/stand-in/solana-check-vectors.json (written by tools/solana-check-file.mjs).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokenAccountOf, SOLANA_ROUTER_FEE_WALLETS } from '../dist/solana.js';

export const fx = JSON.parse(readFileSync(new URL('../../../tools/stand-in/solana-answers.json', import.meta.url), 'utf8'));
export const T = fx.taker; export const SITE = { 'sol-deep-fee': SOLANA_ROUTER_FEE_WALLETS[0], 'fee-out-sol': '7S9b5c2vEYhiVzqijW2SehGzJ5DAio1X2KdN2fEXgykX', 'site-fee-usdc': 'HDwZVGHq9mSdW4bgJX9MbV2mNMMgiKzoneNpLEcuRET5', 'site-fee-usdc-in': 'A2C1CoPHNGKEgqUE2C6Kdu8mphkS5QWRdAFgsWY5SFbU' };
export const bytes = (o) => new Uint8Array(Buffer.from(o.transaction, 'base64'));
export const ask = (n, over = {}) => { const o = fx.orders[n]; return { taker: T, inputMint: o.inputMint, outputMint: o.outputMint, amount: o.inAmount, minOutAmount: o.minOutAmount, routerFee: o.gullyFee, siteFee: o.platformFee ? { ...o.platformFee, to: SITE[n] } : null, ...over }; };
export const B = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const un58 = (s) => { let n = 0n; for (const c of s) n = n * 58n + BigInt(B.indexOf(c)); return Buffer.from(n.toString(16).padStart(64, '0'), 'hex'); };
export const swapKey = (buf, from, to) => { const b = Buffer.from(buf); const f = un58(from); let i = b.indexOf(f); assert.ok(i >= 0, 'the account is in the transaction'); while (i >= 0) { un58(to).copy(b, i); i = b.indexOf(f, i + 32); } return new Uint8Array(b); };
const u64 = (v) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b; };
const swapBytes = (buf, from, to) => { const b = Buffer.from(buf); const i = b.lastIndexOf(from); assert.ok(i >= 0); to.copy(b, i); return new Uint8Array(b); };
const USDC_OF_TAKER = await tokenAccountOf(T, fx.orders['usdc-sol'].inputMint);
export const THIEF = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

/** Every way an order may be wrong, and the words it is refused with. */
export const BAD = [];
const bad = (name, n, make, over, why) => { BAD.push({ name, order: n, tx: make(bytes(fx.orders[n])), ask: ask(n, over), why }); };
export const same = (b) => b;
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
// ---------- owner report 2027-01-01: what the amounts MEAN is part of the order ----------
/** The steps of a transaction: where each starts, its account list and its data. */
export const walk = (tx) => {
  const b = Buffer.from(tx); let i = 0; const len = () => { let v = 0; for (let s = 0; ; s += 7) { const x = b[i++]; v |= (x & 127) << s; if (!(x & 128)) return v; } }; const skip = (n) => { i += n; };
  const sigs = len(); skip(64 * sigs); if (b[i] & 128) skip(1); skip(3); const n = len(); const keys = Array.from({ length: n }, (_, k) => b.subarray(i + 32 * k, i + 32 * k + 32)); skip(32 * n + 32);
  const top = i; const count = len(); const steps = []; for (let k = 0; k < count; k++) { const from = i; const key = keys[b[i]]; skip(1); const accAt = i; const acc = len(); const accs = i; skip(acc); const dataAt = i; const l = len(); const data = i; skip(l); steps.push({ from, key, accAt, acc, accs, dataAt, data, end: i }); }
  return { b, top, count, steps };
};
const stepOf = (w, program, nth) => { const s = w.steps.filter((x) => x.key?.equals(un58(program)))[nth]; if (!s) throw new Error('no such step'); return s; };
/** Change one instruction's data (its length may change), leave accounts out, or leave the step out. */
export const redo = (tx, program, edit, nth = 0) => { const w = walk(tx); const s = stepOf(w, program, nth); const d = Buffer.from(edit(Buffer.from(w.b.subarray(s.data, s.end)))); assert.ok(d.length < 128); return new Uint8Array(Buffer.concat([w.b.subarray(0, s.dataAt), Buffer.from([d.length]), d, w.b.subarray(s.end)])); };
/** One account fewer than the program needs (the pools of bins and ticks take more after the fixed ones). */
const dropAccount = (tx, program) => { const w = walk(tx); const s = stepOf(w, program, 0); const keep = program === DLMM ? 15 : program === CLMM ? 12 : s.acc - 1; return new Uint8Array(Buffer.concat([w.b.subarray(0, s.accAt), Buffer.from([keep]), w.b.subarray(s.accs, s.accs + keep), w.b.subarray(s.dataAt)])); };
const dropStep = (tx, program, nth) => { const w = walk(tx); const s = stepOf(w, program, nth); return new Uint8Array(Buffer.concat([w.b.subarray(0, w.top), Buffer.from([w.count - 1]), w.b.subarray(w.top + 1, s.from), w.b.subarray(s.end)])); };
const set = (at, v) => (d) => { d.writeBigUInt64LE(BigInt(v), at); return d; }; const flip = (at, v) => (d) => { d[at] = v; return d; };
export const CLMM = 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK'; export const DLMM = 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo'; export const BUDGET = 'ComputeBudget111111111111111111111111111111'; export const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'; const ATA = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'; const SYS = '11111111111111111111111111111111';
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
bad('Raydium CLMM asked for an exact amount OUT: the same numbers, another trade', 'usdc-sol', (b) => redo(b, CLMM, flip(40, 0)), {}, /layout this check does not know/);
bad('Raydium CLMM with a last byte that is neither yes nor no', 'usdc-sol', (b) => redo(b, CLMM, flip(40, 2)), {}, /layout this check does not know/);
bad('Raydium CLMM with a price limit', 'usdc-sol', (b) => redo(b, CLMM, flip(24, 1)), {}, /layout this check does not know/);
bad('10,000 USDC in the bytes, 10 on the screen', 'usdc-sol', (b) => redo(b, CLMM, set(8, 10_000_000_000)), {}, /more/);
bad('10,000 USDC in the bytes and a minimum of 0', 'usdc-sol', (b) => redo(redo(b, CLMM, set(8, 10_000_000_000)), CLMM, set(16, 0)), {}, /more/);
bad('a minimum of 0', 'usdc-sol', (b) => redo(b, CLMM, set(16, 0)), {}, /least you were shown/);
bad('Meteora DLMM with other steps counted than it lists', 'v-dlmm', (b) => redo(b, DLMM, flip(24, 1)), {}, /layout this check does not know/);
bad('Meteora DLMM with accounts of a transfer hook', 'v-dlmm', (b) => redo(b, DLMM, flip(29, 1)), {}, /layout this check does not know/);
const ONE = { 'v-cpmm': 'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C', 'sol-deep-fee': 'HCrCy6bzHhZ1b6bXwQAucEFkKXyzYMh3hgAR8UPrYSEP', 'usdc-sol': CLMM, 'v-ammv4': '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8', 'v-dlmm': DLMM, 'v-damm': 'cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG', 'c-buy-sol': '7czURwVLkQpcF1HVhhZU5GGzvPA8YniogZY1BhZHCDtA', 'c-sell-sol': '7czURwVLkQpcF1HVhhZU5GGzvPA8YniogZY1BhZHCDtA', 'c-buy-deep': '7czURwVLkQpcF1HVhhZU5GGzvPA8YniogZY1BhZHCDtA', 'c-sell-deep': '7czURwVLkQpcF1HVhhZU5GGzvPA8YniogZY1BhZHCDtA' };
for (const [n, p] of Object.entries(ONE)) {
  bad(`one byte more in the swap: ${n}`, n, (b) => redo(b, p, (d) => Buffer.concat([d, Buffer.from([0])])), {}, /layout this check does not know/);
  bad(`one byte less in the swap: ${n}`, n, (b) => redo(b, p, (d) => d.subarray(0, -1)), {}, /layout this check does not know|could not be read/);
  bad(`one account less in the swap: ${n}`, n, (b) => dropAccount(b, p), {}, /layout this check does not know|not yours/);
}
bad('a compute price with no compute limit: the network counts the most it allows', 'usdc-sol', (b) => { const x = redo(b, BUDGET, set(1, 5_000_000), 1); return dropStep(x, BUDGET, 0); }, {}, /network fee/);
bad('the compute limit named twice', 'usdc-sol', (b) => redo(b, BUDGET, () => Buffer.from([2, 1, 0, 0, 0]), 1), {}, /network setting/);
bad('bytes after the compute price', 'usdc-sol', (b) => redo(b, BUDGET, (d) => Buffer.concat([d, Buffer.from([0])]), 1), {}, /network setting/);
bad('bytes after a token payment', 'usdc-sol', (b) => redo(b, TOKEN, (d) => Buffer.concat([d, Buffer.from([0])])), {}, /token step/);
/** Without its last token step: the one that turns wrapped SOL back into SOL. */
const keepWrapped = (b) => dropStep(b, TOKEN, walk(b).steps.filter((x) => x.key?.equals(un58(TOKEN))).length - 1);
bad('SOL is bought and stays wrapped: the wallet shows no new SOL', 'usdc-sol', keepWrapped, {}, /wrapped SOL/);
bad('the account for the SOL that is sold stays open', 'sol-usdc', keepWrapped, {}, /wrapped SOL/);
bad('bytes after a SOL payment', 'sol-usdc', (b) => redo(b, SYS, (d) => Buffer.concat([d, Buffer.from([0])])), {}, /does not know/);
/** The same order with one more step: it opens the wallet's own, empty account for `mint` (a real step, only not part of this swap). */
export const openToo = async (tx, mint) => {
  const w = walk(tx); const s = stepOf(w, ATA, 0); const acc = [un58(await tokenAccountOf(T, mint)), un58(mint)];
  const at = 1 + 64 * w.b[0] + (w.b[1 + 64 * w.b[0]] & 128 ? 1 : 0); const n = w.b[at + 3]; const end = at + 4 + 32 * n; const up = (k) => (k >= n ? k + 2 : k);
  const step = (x, as) => Buffer.concat([Buffer.from([up(w.b[x.from]), x.acc, ...as]), w.b.subarray(x.dataAt, x.end)]); const list = (x) => [...w.b.subarray(x.accs, x.accs + x.acc)].map(up);
  const more = list(s); more[1] = n; more[3] = n + 1;
  return new Uint8Array(Buffer.concat([w.b.subarray(0, at + 2), Buffer.from([w.b[at + 2] + 2, n + 2]), w.b.subarray(at + 4, end), ...acc, w.b.subarray(end, end + 32), Buffer.from([w.count + 1]), step(s, more), ...w.steps.map((x) => step(x, list(x))), w.b.subarray(w.steps.at(-1).end)]));
};
const MORE = ['mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So', '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', THIEF];
for (const [n, k] of [['sol-usdc', 1], ['usdc-sol', 1], ['sol-usdc', 3], ['hop', 2]]) { let b = bytes(fx.orders[n]); for (const m of MORE.filter((x) => x !== fx.orders[n].outputMint).slice(0, k)) b = await openToo(b, m); bad(`${k} empty account(s) more, each with a deposit: ${n}`, n, () => b, {}, /opens an account for a coin that is not in this swap/); }
const rate = (n, over) => ({ routerFee: { ...fx.orders[n].gullyFee, ...over } });
bad('the fee is above the rate it is shown with, paid from the coin that is sold', 'usdc-sol', same, rate('usdc-sol', { feeBps: 14 }), /higher than the rate/);
bad('the fee is above the rate it is shown with, paid from the coin that is bought', 'c-sell-deep', same, rate('c-sell-deep', { feeBps: 14 }), /higher than the rate/);
bad('the fee is above the rate it is shown with, paid from a coin the route passes through', 'coin-coin', same, rate('coin-coin', { feeBps: 14 }), /higher than the rate/);
bad('the fee is paid in a coin no step of this swap pays out', 'coin-coin', same, rate('coin-coin', { mint: THIEF }), /not in the review/);
/** The first swap of the order, then back into the coin it sold, then the same swap again: it ends the same, and the steps pay out twice as much of the coin the fee is in. */
const AMM = '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8';
const roundTrip = (tx) => {
  const w = walk(tx); const s = stepOf(w, AMM, 0); const one = w.b.subarray(s.from, s.end); const back = Buffer.from(one); const at = s.accs - s.from; const d = s.data - s.from;
  one.copy(back, at + 5, at + 6, at + 7); one.copy(back, at + 6, at + 5, at + 6); one.copy(back, d + 1, d + 9, d + 17); one.copy(back, d + 9, d + 1, d + 9);
  return new Uint8Array(Buffer.concat([w.b.subarray(0, w.top), Buffer.from([w.count + 2]), w.b.subarray(w.top + 1, s.end), back, one, w.b.subarray(s.end)]));
};
bad('an extra round trip, so that a doubled fee looks like the rate shown', 'coin-coin', roundTrip, {}, /swaps back into a coin it already sold/);
bad('a fee rate that is no number', 'usdc-sol', same, rate('usdc-sol', { feeBps: '15' }), /higher than the rate/);
bad('a fee rate of 0 and a fee', 'sol-usdc', same, rate('sol-usdc', { feeBps: 0 }), /higher than the rate/);

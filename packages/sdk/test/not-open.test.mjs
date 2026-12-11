// Features built but NOT OPEN YET: each call must end in a clear RouterHouseError NOT_OPEN_YET, never a silent failure.
// With LIVE=1 the same calls go to the real API (https://api.routerhouse.xyz) and must give the same clear error today.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RouterHouse, RouterHouseError, SignedOrders, NOT_OPEN_YET, NATIVE } from '../dist/index.js';

const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const TAKER = '0x1111111111111111111111111111111111111111';
const APP = '0x00000000000000000000000000000000000a0a0a';
const SOL = 'So11111111111111111111111111111111111111112';
const SOL_USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const WALLET = 'BXcKbgkXR3KmWW1xqfY3aRXwMHuGVvVK7AEJe3QcFxjM';
const XC = { from: 8453, to: 4663, tokenIn: USDC, amountIn: 10_000_000n, tokenOut: NATIVE };
const isNotOpen = (feature) => (e) => e instanceof RouterHouseError && e.code === 'NOT_OPEN_YET' && e.details?.feature === feature && e.details?.notOpenYet === true && e.message.startsWith(NOT_OPEN_YET[feature]);

function fake(answer) {
  const fetch = async (url, init) => { const h = answer(new URL(url), init); return new Response(JSON.stringify(h.body), { status: h.status ?? 200, headers: { 'content-type': 'application/json' } }); };
  return fetch;
}

test('the not-open features are flagged in their types', () => {
  assert.equal(new SignedOrders().notOpenYet, true);
  assert.equal(new RouterHouse({ fetch: fake(() => ({ body: {} })) }).xchain.notOpenYet, true);
  assert.deepEqual(Object.keys(NOT_OPEN_YET).sort(), ['crossChain', 'evmIntegratorFee', 'signedOrders', 'stealth']);
});

test('cross-chain: the API 404 becomes NOT_OPEN_YET on every call', async () => {
  const rh = new RouterHouse({ fetch: fake(() => ({ status: 404, body: { error: { code: 'NOT_FOUND', message: 'Unknown path' } } })), retries: 0 });
  await assert.rejects(rh.xchain.pairs(), isNotOpen('crossChain'));
  await assert.rejects(rh.xchain.quote(XC), isNotOpen('crossChain'));
  await assert.rejects(rh.xchain.order({ ...XC, sender: TAKER }), isNotOpen('crossChain'));
  await assert.rejects(rh.xchain.status('x_1', 8453, 4663), isNotOpen('crossChain'));
});

test('signed orders: NOT_OPEN / 404 become NOT_OPEN_YET; KEY_REQUIRED stays as the API said', async () => {
  const so = new SignedOrders({ apiKey: 'rk_x', fetch: fake(() => ({ status: 404, body: { error: { code: 'NOT_OPEN', message: 'The order book is not open yet.' } } })) });
  await assert.rejects(so.getLimit('lim_1'), isNotOpen('signedOrders'));
  await assert.rejects(so.listDca(8453, TAKER), isNotOpen('signedOrders'));
  await assert.rejects(so.typedDataInfo(8453), isNotOpen('signedOrders'));
  const nokey = new SignedOrders({ fetch: fake(() => ({ status: 401, body: { error: { code: 'KEY_REQUIRED', message: 'send a key' } } })) });
  await assert.rejects(nokey.getLimit('lim_1'), (e) => e.code === 'KEY_REQUIRED' && e.status === 401);
});

test('EVM integrator fee: NOT_SUPPORTED_YET becomes NOT_OPEN_YET (quote and order); other errors pass through', async () => {
  const refuse = fake((u) => (u.searchParams.get('platformFeeBps') ? { status: 422, body: { error: { code: 'NOT_SUPPORTED_YET', message: 'Integrator fees are not supported yet.' } } } : { status: 422, body: { error: { code: 'NO_ROUTE', message: 'no route' } } }));
  const rh = new RouterHouse({ fetch: refuse, retries: 0 });
  await assert.rejects(rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: 1n, integratorFeeBps: 25, integrator: APP }), (e) => isNotOpen('evmIntegratorFee')(e) && e.details.apiCode === 'NOT_SUPPORTED_YET' && e.status === 422);
  await assert.rejects(rh.order({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: 1n, taker: TAKER, platformFeeBps: 25, feeRecipient: APP }), isNotOpen('evmIntegratorFee'));
  await assert.rejects(rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: 1n }), (e) => e.code === 'NO_ROUTE');
});

test('Solana closeInputAccount is open: sent as asked, the answer passes through (closeAccount says why when not applied)', async () => {
  const o = { chain: 'solana', transaction: 'AQAB', otherAmountThreshold: '1' };
  const without = new RouterHouse({ fetch: fake(() => ({ body: o })) });
  assert.equal((await without.order({ chainId: 'solana', inputMint: SOL_USDC, outputMint: SOL, amount: 1000000n, taker: WALLET, closeInputAccount: 'auto' })).transaction, 'AQAB');
  assert.equal((await without.order({ chainId: 'solana', inputMint: SOL_USDC, outputMint: SOL, amount: 1000000n, taker: WALLET })).transaction, 'AQAB');
  const withClose = new RouterHouse({ fetch: fake((u) => ({ body: { ...o, closeAccount: { requested: u.searchParams.get('closeInputAccount'), applied: false, reason: 'not_full_balance', rentReclaimLamports: 0, feeLamports: 0 } } })) });
  const r = await withClose.order({ chainId: 'solana', inputMint: SOL_USDC, outputMint: SOL, amount: 1000000n, taker: WALLET, closeInputAccount: 'auto' });
  assert.equal(r.closeAccount.reason, 'not_full_balance');
});

const LIVE = !!process.env.LIVE;
test('LIVE: today the real API gives the clear not-open error for each feature', { skip: !LIVE }, async () => {
  const rh = new RouterHouse({ retries: 1 });
  await assert.rejects(rh.xchain.pairs(), isNotOpen('crossChain'));
  await assert.rejects(rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: 10n ** 15n, integratorFeeBps: 25, integrator: APP }), isNotOpen('evmIntegratorFee'));
  // signed orders need a key; without one the API says KEY_REQUIRED (clear), with ROUTERHOUSE_KEY it must be NOT_OPEN_YET
  const so = new SignedOrders(process.env.ROUTERHOUSE_KEY ? { apiKey: process.env.ROUTERHOUSE_KEY } : {});
  await assert.rejects(so.typedDataInfo(8453), (e) => process.env.ROUTERHOUSE_KEY ? isNotOpen('signedOrders')(e) : e.code === 'KEY_REQUIRED' || isNotOpen('signedOrders')(e));
});

// An integrator's referral: on the order, never on the quote (so the price cannot change), for EVM and Solana.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RouterHouse, executeOrder, NATIVE } from '../dist/index.js';

const REF = '0x19a7c0CFa14B528E07d9b58BF67920c8656af7a1';
const SOLREF = 'HNrmPZm4iegRDRRg6CR3tijVXfHg7jGg2LPFzrvNdTE8';
const TAKER = '0x1111111111111111111111111111111111111111';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const evm = { chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: '1000000', taker: TAKER };
const sol = { chainId: 'solana', inputMint: 'So11111111111111111111111111111111111111112', outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', amount: '1000000', taker: 'BXcKbgkXR3KmWW1xqfY3aRXwMHuGVvVK7AEJe3QcFxjM' };
function client() {
  const urls = [];
  const fetch = async (u) => { urls.push(String(u)); return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } }); };
  return { rh: new RouterHouse({ fetch }), urls };
}

for (const [name, p, ref] of [['EVM', evm, REF], ['Solana', sol, SOLREF]]) {
  test(`${name}: the order carries the referral; the quote is the same request; without one nothing changes`, async () => {
    const { rh, urls } = client();
    await rh.quote(p); await rh.quote({ ...p, referral: ref });
    await rh.order(p); await rh.order({ ...p, referral: ref });
    assert.equal(urls[1], urls[0], 'the quote is byte-identical with and without a referral');
    assert.equal(new URL(urls[2]).searchParams.has('ref'), false);
    assert.equal(new URL(urls[3]).searchParams.get('ref'), ref);
    assert.equal(urls[3], `${urls[2]}&ref=${ref}`, 'ref is the only difference');
  });
  test(`${name}: a value that is not a wallet of the chain is an error, never a share lost in silence`, async () => {
    const { rh } = client();
    for (const bad of ['my-code', ref.slice(0, -14), name === 'EVM' ? SOLREF : REF]) await assert.rejects(rh.order({ ...p, referral: bad }), /referral must be a wallet address/);
  });
}

test('executeOrder: every order request of the swap carries the referral', async () => {
  const seen = [];
  const fetch = async (u) => {
    const q = new URL(u); seen.push(q);
    const o = { chainId: 8453, inputToken: NATIVE, outputToken: USDC, inAmount: '1000000', outAmount: '10', minOutAmount: '10', taker: TAKER, recipient: TAKER, venues: [], approvals: [], transaction: { chainId: 8453, to: '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6', data: '0xabcdef01', value: '1000000' } };
    return new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  await executeOrder(new RouterHouse({ fetch }), { sendTransaction: async () => '0x' + 'ab'.repeat(32) }, { ...evm, referral: REF });
  const orders = seen.filter((u) => u.pathname === '/v1/order');
  assert.ok(orders.length >= 1);
  assert.ok(orders.every((u) => u.searchParams.get('ref') === REF));
  assert.ok(seen.filter((u) => u.pathname === '/v1/quote').every((u) => !u.searchParams.has('ref')));
});

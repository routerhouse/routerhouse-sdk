// The demos' rules between "Sign" and the wallet (examples/demo-kit/send.js), with a made-up API and wallet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { executeOrder } from '../packages/sdk/dist/index.js';
import { saidNo, sendEvm, sendSolana } from '../examples/demo-kit/send.js';

const shown = { params: { chainId: 'solana' }, minOut: '100' };
function solana({ order = {}, height = 900, sign, q = shown } = {}) {
  const c = { opened: 0, asked: [], height };
  const rh = { order: async () => ({ transaction: 'AQAB', outAmount: '110', otherAmountThreshold: '100', lastValidBlockHeight: 1000, signWithinSeconds: 28, ...order }),
    get: async () => { if (c.height === null) throw new Error('no height'); return { blockHeight: c.height }; } };
  return { c, run: (confirm = async (x) => { c.asked.push(x); return true; }) => sendSolana({ rh, q, address: 'A', confirm, sign: async (b) => { c.opened++; return sign ? sign(b) : new Uint8Array([1]); } }) };
}
const code = (x) => (e) => e.code === x;

test('Solana: the wallet opens only while the order can still go through', async (t) => {
  let s = solana(); await s.run(); assert.deepEqual([s.c.opened, s.c.asked.length], [1, 0]);
  for (const o of [{ height: 1001 }, { height: 991 }, { height: undefined }, { height: 1001, order: { signWithinSeconds: undefined } }]) { s = solana(o); if ('height' in o && o.height === undefined) s.c.height = NaN; await assert.rejects(s.run(), code('ORDER_EXPIRED')); assert.equal(s.c.opened, 0); }
  s = solana({ height: null }); await assert.rejects(s.run(), /no height/); assert.equal(s.c.opened, 0);
  s = solana({ order: { signWithinSeconds: undefined, lastValidBlockHeight: undefined } }); await assert.rejects(s.run(), code('UNSAFE_ORDER')); assert.equal(s.c.opened, 0);
  // the signing time counts while the person looks at the new amounts
  let skip = 0; const wall = Date.now.bind(Date); t.mock.method(Date, 'now', () => wall() + skip);
  s = solana({ order: { otherAmountThreshold: '99' } }); await assert.rejects(s.run(async () => { skip += 29_000; return true; }), code('ORDER_EXPIRED')); assert.equal(s.c.opened, 0);
});

test('an order that gives less than the page showed is shown before it is signed', async () => {
  let s = solana({ order: { otherAmountThreshold: '99', outAmount: '109' } });
  await s.run(); assert.deepEqual(s.c.asked, [{ outAmount: '109', minOut: '99' }]); assert.equal(s.c.opened, 1);
  s = solana({ order: { otherAmountThreshold: '99' } }); await assert.rejects(s.run(async () => false), code('PRICE_MOVED')); assert.equal(s.c.opened, 0);
  s = solana({ order: { otherAmountThreshold: '99' } }); await assert.rejects(s.run(null), code('PRICE_MOVED')); assert.equal(s.c.opened, 0);
  s = solana({ order: { otherAmountThreshold: '101' } }); await s.run(); assert.equal(s.c.asked.length, 0, 'more is not a question');
});

test('an unclear wallet error says the swap may have been sent, and check() tells when it can no longer go through', async () => {
  for (const sign of [() => { throw new Error('Timed out'); }, () => { throw new Error('Transaction rejected'); }, () => undefined]) {
    const s = solana({ sign }); let err; await s.run().catch((e) => { err = e; });
    assert.equal(err.code, 'MAYBE_SENT');
    assert.equal(await err.check(), 'wait'); s.c.height = 1000; assert.equal(await err.check(), 'wait'); s.c.height = 1001; assert.equal(await err.check(), 'over');
    s.c.height = null; await assert.rejects(err.check());
  }
  for (const no of [Object.assign(new Error('x'), { code: 4001 }), new Error('User rejected the request.'), new Error('Cancelled by user')]) {
    assert.ok(saidNo(no)); await assert.rejects(solana({ sign: () => { throw no; } }).run(), (e) => e === no);
  }
  for (const m of ['Transaction rejected', 'access denied', 'Transaction cancelled: blockhash not found']) assert.equal(saidNo(new Error(m)), false, m);
});

test('EVM: the same rules around the SDK\'s executeOrder', async () => {
  const T = '0x1111111111111111111111111111111111111111'; const R = '0x2222222222222222222222222222222222222222';
  const order = (min) => ({ chainId: 8453, inAmount: '1', outAmount: '100', minOutAmount: min, inputToken: T, approvals: [], route: { contract: R }, transaction: { to: R, data: '0x', value: '0', chainId: 8453 } });
  const setup = ({ min = '99', fail, nonces = [5, 5] } = {}) => {
    const c = { sent: 0, asked: [] };
    const rh = { order: async () => order(min), quote: async () => ({ outAmount: '100' }) };
    const sender = { sendTransaction: async () => { c.sent++; if (fail) throw fail; return '0xabc'; } };
    return { c, run: (yes = true) => sendEvm({ rh, q: { params: { chainId: 8453 }, minOut: '99' }, address: T, sender, executeOrder, nonce: async () => nonces.shift() ?? null, confirm: async (x) => { c.asked.push(x); return yes; } }) };
  };
  let s = setup(); assert.equal((await s.run()).hash, '0xabc'); assert.equal(s.c.asked.length, 0);
  s = setup({ min: '98' }); await s.run(); assert.deepEqual(s.c.asked, [{ outAmount: '100', minOut: '98' }]);
  s = setup({ min: '98' }); await assert.rejects(s.run(false), code('PRICE_MOVED')); assert.equal(s.c.sent, 0);
  for (const [nonces, want] of [[[5, 6], 'moved'], [[5, 5], 'over'], [[], 'over']]) {
    let err; await setup({ fail: new Error('socket closed'), nonces }).run().catch((e) => { err = e; });
    assert.equal(err.code, 'MAYBE_SENT'); assert.equal(await err.check(), want);
  }
  const no = Object.assign(new Error('x'), { code: 4001 }); await assert.rejects(setup({ fail: no }).run(), (e) => e === no);
  const chain = Object.assign(new Error('Unrecognized chain'), { code: 4902 }); await assert.rejects(setup({ fail: chain }).run(), (e) => e === chain);
});

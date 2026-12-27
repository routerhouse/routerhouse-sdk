import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usd, pct, shareUrl, readFacts, readToken } from '../dist/index.js';

test('usd: compact for big figures, 4 significant digits for small prices, empty for unread', () => {
  assert.equal(usd(19970000, { compact: true }), '$19.97M');
  assert.equal(usd(10000, { compact: true }), '$10K');
  assert.equal(usd(312, { compact: true }), '$312');
  assert.equal(usd(12.345, { compact: true }), '$12.35');
  assert.equal(usd(0.01997), '$0.01997');
  assert.equal(usd(0.000012346), '$0.00001235');
  assert.equal(usd(1234.5), '$1,234.50');
  assert.equal(usd(null), '');
  assert.equal(usd(NaN), '');
});

test('pct: sign and two decimals', () => {
  assert.equal(pct(12.5), '+12.50%');
  assert.equal(pct(-3), '-3.00%');
  assert.equal(pct(null), '');
});

test('shareUrl: the card link on the API host, lock buy or pair only', () => {
  assert.equal(shareUrl('https://api.routerhouse.xyz/', 8453, '0xabc', 'pair'), 'https://api.routerhouse.xyz/s/swap?chain=8453&buy=0xabc&lock=pair');
  assert.equal(shareUrl('https://api.routerhouse.xyz', 56, '0xabc', 'weird'), 'https://api.routerhouse.xyz/s/swap?chain=56&buy=0xabc&lock=buy');
});

test('readFacts: one request per token for 30 s; a failed read is null (never a made-up figure)', async () => {
  let n = 0;
  const ok = async () => { n++; return { ok: true, json: async () => ({ symbol: 'X', decimals: 18 }) }; };
  const a = await readFacts('https://t1', null, 8453, '0x1', ok);
  const b = await readFacts('https://t1', null, 8453, '0x1', ok);
  assert.equal(a.symbol, 'X'); assert.equal(b.symbol, 'X'); assert.equal(n, 1);
  assert.equal(await readFacts('https://t2', 'k', 8453, '0x2', async () => ({ ok: false, json: async () => ({}) })), null);
  assert.equal(await readFacts('https://t3', 'k', 8453, '0x2', async () => { throw new Error('net'); }), null);
});

test('readFacts: a failed read (the keyless 429) is not kept for 30 s as "not found"; the next ask goes to the API again', async () => {
  let calls = 0;
  const f = async () => (++calls === 1 ? new Response('{}', { status: 429 }) : new Response(JSON.stringify({ decimals: 18, symbol: 'X' }), { status: 200 }));
  assert.equal(await readFacts('https://x.test', null, 8453, '0x00000000000000000000000000000000000000aa', f), null);
  const again = await readFacts('https://x.test', null, 8453, '0x00000000000000000000000000000000000000aa', f);
  assert.equal(again?.decimals, 18); assert.equal(calls, 2);
});

test('readToken: a 404 is null, a busy answer is the seconds to wait and is never kept', async () => {
  let calls = 0; const A = '0x00000000000000000000000000000000000000bb';
  const f = async () => (++calls === 1 ? new Response('{}', { status: 429, headers: { 'retry-after': '30' } }) : calls === 2 ? new Response('{}', { status: 503 }) : calls === 3 ? new Response('{}', { status: 404 }) : new Response(JSON.stringify({ decimals: 18, symbol: 'X' })));
  assert.equal(await readToken('https://y.test', null, 8453, A, f), 30); assert.equal(await readToken('https://y.test', null, 8453, A, f), 0);
  assert.equal(await readToken('https://y.test', null, 8453, A, f), null); assert.equal((await readToken('https://y.test', null, 8453, A, f)).symbol, 'X');
});

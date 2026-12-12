// node --test: the page's quote code against a stand-in SDK; LIVE=1 runs it on the live API with the hosted SDK file
// (HOSTED_SDK is a path to it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { compare, errorText, PAIRS, CHAIN_ORDER } from './src/quote.js';

test('compare: rows for every route sorted after network fee, the chosen venue, the checks, a share link', async () => {
  class Fake { async quote(p) { assert.deepEqual([p.chainId, p.outputToken, p.amount], [8453, PAIRS[8453].buy, PAIRS[8453].amount]); return { route: { venue: 'A' }, minOutAmount: '9', ranking: { basis: 'netOutAmount', text: 'ranked after network fee' }, fairPrice: { verdict: 'ok', text: 'within band' }, safety: { summary: 'reference-token', summaryText: 'known' }, tradable: true,
    venues: [{ venue: 'B', name: 'Bee', outAmount: '11', netOutAmount: '7' }, { venue: 'A', outAmount: '10', netOutAmount: '9', chosen: true }] }; } }
  // B lists more out but less after its network fee: it comes second.
  assert.deepEqual(await compare(Fake), { best: 'A', minOut: '9', ranking: 'ranked after network fee',
    rows: [{ venue: 'A', name: 'A', out: '10', net: '9', chosen: true }, { venue: 'B', name: 'Bee', out: '11', net: '7', chosen: false }],
    fairPrice: { verdict: 'ok', text: 'within band' }, checks: { summary: 'reference-token', text: 'known' }, tradable: true, tradableReason: null,
    share: `https://api.routerhouse.xyz/s/swap?chain=8453&buy=${PAIRS[8453].buy}` });
});

test('every chain in the picker has a pair; refusals read in plain words', () => {
  assert.deepEqual(CHAIN_ORDER, [8453, 56, 4663, 99901]);
  assert.deepEqual(Object.keys(PAIRS).map(Number).sort((a, b) => a - b), [...CHAIN_ORDER].sort((a, b) => a - b));
  for (const p of Object.values(PAIRS)) assert.ok(/^0x[0-9a-fA-F]{40}$/.test(p.buy) && /^\d+$/.test(p.amount) && p.name && p.symbol);
  assert.equal(errorText({ code: 'BUSY', status: 503, retryAfter: 2.2 }), 'RouterHouse is busy right now. Try again in 3 s.');
  assert.equal(errorText({ code: 'NO_ROUTE' }), 'No route for this pair right now.');
  assert.equal(errorText({ code: 'SLIPPAGE_TOO_HIGH', message: 'at most 1000 bps' }), 'No quote: SLIPPAGE_TOO_HIGH at most 1000 bps');
});

test('live quote on Base through the hosted SDK file', { skip: !(process.env.LIVE && process.env.HOSTED_SDK) && 'set LIVE=1 and HOSTED_SDK=<path to routerhouse-sdk.mjs>' }, async () => {
  const { RouterHouse } = await import(pathToFileURL(process.env.HOSTED_SDK).href);
  const r = await compare(RouterHouse);
  assert.ok(r.rows.length >= 1 && /^\d+$/.test(r.minOut) && r.rows.some((v) => v.chosen), JSON.stringify(r));
});

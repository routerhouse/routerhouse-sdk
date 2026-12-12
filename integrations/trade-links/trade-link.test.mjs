// node --test: the trade link builder. LIVE=1 also checks that the live app still reads these query names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tradeLink, tradeLinkTemplate, CHAIN_SLUGS } from './trade-link.mjs';

test('builds a link per chain', () => {
  assert.equal(tradeLink({ chain: 4663, buy: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168' }),
    'https://app.routerhouse.xyz/?chain=robinhood&out=0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168');
  assert.equal(tradeLink({ chain: 8453, sell: 'ETH', buy: 'USDC', amount: '0.01', utmSource: 'blockscout' }),
    'https://app.routerhouse.xyz/?chain=base&in=ETH&out=USDC&amount=0.01&utm_source=blockscout');
  assert.match(tradeLink({ chain: 'solana', buy: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' }), /chain=solana&out=EPjF/);
  assert.equal(tradeLinkTemplate(99901, { utmSource: 'explorer' }), 'https://app.routerhouse.xyz/?chain=elysium&out={tokenAddress}&utm_source=explorer');
});

test('refuses bad input', () => {
  assert.throws(() => tradeLink({ chain: 1, buy: 'USDC' }), /unknown chain/);
  assert.throws(() => tradeLink({ chain: 8453, buy: 'javascript:alert(1)' }), /not a token/);
  assert.throws(() => tradeLink({ chain: 8453, buy: 'USDC', amount: '1e3' }), /decimal/);
  assert.throws(() => tradeLink({ chain: 8453, buy: 'USDC', utmSource: 'A b' }), /utmSource/);
  assert.throws(() => tradeLink({ chain: 'solana', buy: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168' }), /not a token/);
});

test('live: the app still reads chain, in, out, amount', { skip: !process.env.LIVE }, async () => {
  const html = await (await fetch('https://app.routerhouse.xyz/', { signal: AbortSignal.timeout(20000) })).text();
  const src = html.match(/\/site\/swap\.js[^"']*/)?.[0];
  assert.ok(src, 'the app page loads /site/swap.js');
  const js = await (await fetch('https://app.routerhouse.xyz' + src, { signal: AbortSignal.timeout(20000) })).text();
  for (const k of ['chain', 'in', 'out', 'amount']) assert.ok(js.includes(`get('${k}')`), `swap.js reads ?${k}=`);
  for (const slug of Object.values(CHAIN_SLUGS)) assert.ok(new RegExp(`\\b${slug}: \\{ id:`).test(js), `app chain ${slug}`);
});

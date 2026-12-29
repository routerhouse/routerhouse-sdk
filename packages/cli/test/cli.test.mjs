import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, parseArgs, chainOf } from '../dist/cli.js';
import { RouterHouse } from '@routerhouse/sdk';

const QUOTE = { inAmount: '10000000000000000', outAmount: '14531027', minOutAmount: '14487434', slippageBps: 30, slippageMode: 'auto', priceImpactBps: 0, routerFee: { bps: 15 }, venues: [{ name: 'Uniswap v3', outAmount: '14531027', chosen: true, vsChosenBps: 0 }], notes: [] };
function client(seen) {
  return new RouterHouse({ fetch: async (url) => { seen.push(String(url)); const u = new URL(url);
    const body = u.pathname === '/v1/order' ? { ...QUOTE, approvals: [], transaction: { chainId: 8453, to: '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6', value: '1', data: '0xab' } } : u.pathname === '/v1/chains' ? { chains: [{ name: 'Base', chainId: 8453, status: 'live', venues: 8, routerFeeBps: 15 }] } : QUOTE;
    return new Response(JSON.stringify(body), { status: 200 }); } });
}

test('quote resolves symbols and decimals', async () => {
  const seen = []; const lines = [];
  const c = await run(['quote', '--chain', 'base', '--in', 'ETH', '--out', 'USDC', '--amount', '0.01'], (l) => lines.push(l), client(seen));
  assert.equal(c, 0);
  const u = new URL(seen.find((x) => x.includes('/v1/quote')));
  assert.equal(u.searchParams.get('amount'), '10000000000000000');
  assert.equal(u.searchParams.get('outputToken'), '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913');
  assert.match(lines.join('\n'), /about 14\.531027 USDC on Base/);
  assert.doesNotMatch(lines.join('\n'), /audited/i);
});

test('order refuses without --dry-run and prints the unsigned tx with it', async () => {
  const lines = [];
  assert.equal(await run(['order', '--chain', '8453', '--in', 'ETH', '--out', 'USDC', '--amount', '0.01', '--taker', '0x' + '1'.repeat(40)], (l) => lines.push(l), client([])), 2);
  const l2 = [];
  assert.equal(await run(['order', '--chain', '8453', '--in', 'ETH', '--out', 'USDC', '--amount', '0.01', '--taker', '0x' + '1'.repeat(40), '--dry-run'], (l) => l2.push(l), client([])), 0);
  assert.match(l2.join('\n'), /unsigned/);
});

test('json and usage errors', async () => {
  const l = [];
  assert.equal(await run(['chains', '--json'], (x) => l.push(x), client([])), 0);
  assert.equal(JSON.parse(l[0])[0].chainId, 8453);
  assert.equal(await run(['quote', '--chain', 'mars'], () => {}, client([])), 2);
  assert.deepEqual(parseArgs(['x', '--a', '1', '--b']).f, { a: '1', b: true });
  assert.equal(chainOf('elysium'), 99901);
});

test('quote prints the fair-price line and the safety lines; stocks list and quote follow the API (orders open on Robinhood today)', async () => {
  const fp = { verdict: 'warn', code: 'gap-warn', deviationBps: 140, text: '1.4 % under the independent price.' };
  const safety = { summary: 'caution', summaryText: 'One thing to look at.', risks: [{ level: 'caution', code: 'thin', text: 'The pool holds under $500.' }] };
  const seen = []; const lines = [];
  const c = new RouterHouse({ fetch: async (url) => { seen.push(String(url)); const u = new URL(url);
    const body = u.pathname === '/v1/chains' ? { chains: [{ name: 'Base', chainId: 8453, family: 'evm', nativeToken: 'ETH', status: 'live' }, { name: 'Robinhood Chain', chainId: 4663, family: 'evm', nativeToken: 'ETH', status: 'live' }] }
      : u.pathname === '/v1/stocks' ? { chainId: 4663, tradable: true, tradableReason: null, stocks: [{ address: '0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC', symbol: 'NVDA', ticker: 'NVDA', decimals: 18, issuer: 'Robinhood', quoted: true, excludedReason: null }], notes: [] }
      : u.pathname === '/v1/stocks/quote' ? { effectiveUsd: 131.2, deviationBps: 9, reference: { basis: 'official', label: 'Official feed.' }, market: { state: 'open' }, fairPrice: { verdict: 'ok', text: 'Within 0.09 %.' }, venues: [{ name: 'Uniswap v3', effectiveUsd: 131.2, best: true }], wrapper: { lines: ['The issuer can pause all transfers.'] }, tradable: true, tradableReason: null }
      : { ...QUOTE, fairPrice: fp, safety, tradable: true, tradableReason: null };
    return new Response(JSON.stringify(body), { status: 200 }); } });
  assert.equal(await run(['quote', '--chain', 'base', '--in', 'ETH', '--out', 'USDC', '--amount', '0.01'], (l) => lines.push(l), c), 0);
  const t = lines.join('\n');
  assert.match(t, /fair price: WARNING\. 1\.4 % under/);
  assert.match(t, /checks: One thing to look at\./);
  assert.match(t, /caution: The pool holds under \$500\./);
  const s1 = [];
  assert.equal(await run(['stocks', 'list', '--chain', 'robinhood'], (l) => s1.push(l), c), 0);
  assert.match(s1.join('\n'), /NVDA/);
  const s2 = [];
  assert.equal(await run(['stocks', 'quote', '--chain', 'robinhood', '--token', 'nvda', '--usd', '50'], (l) => s2.push(l), c), 0);
  assert.match(s2.join('\n'), /\$131\.20 per share-token/);
  assert.match(s2.join('\n'), /stock orders are open on this chain: build one with routerhouse order \(your own wallet signs\)/);
  assert.doesNotMatch(s1.join('\n'), /null/);
  assert.ok(seen.some((x) => x.includes('/v1/stocks/quote') && x.includes('amountUsd=50')));
});

test('launchpad token, trades and candles read the launchpad data API (Solana too)', async () => {
  const seen = []; const lines = [];
  const c = new RouterHouse({ fetch: async (url) => { seen.push(String(url)); const u = new URL(url);
    const body = u.pathname === '/v1/chains' ? { chains: [{ name: 'Base', chainId: 8453, family: 'evm', nativeToken: 'ETH', status: 'live' }] }
      : u.pathname.endsWith('/trades') ? { trades: [{ time: 1765500000000, side: 'buy', usd: 12.5, tx: '0xabc' }], next: 'n2' }
      : u.pathname.endsWith('/candles') ? { interval: '15m', source: 'trades', candles: [[1765500000, 1, 2, 0.5, 1.5, 10]] }
      : { symbol: 'PUMP', name: 'Pump', price: { usd: 0.0012 }, marketCap: { usd: 1200000 }, liquidity: null, volume24h: { usd: 5000 }, change24hPct: 3.2 };
    return new Response(JSON.stringify(body), { status: 200 }); } });
  assert.equal(await run(['launchpad', 'token', '--chain', 'base', '--token', '0xAbC'], (l) => lines.push(l), c), 0);
  assert.equal(await run(['launchpad', 'trades', '--chain', 'solana', '--token', 'MiNt', '--limit', '5'], (l) => lines.push(l), c), 0);
  assert.equal(await run(['launchpad', 'candles', '--chain', 'base', '--token', '0xAbC', '--interval', '15m'], (l) => lines.push(l), c), 0);
  const t = lines.join('\n');
  assert.match(t, /market cap \$1,200,000/);
  assert.match(t, /liquidity not read/);
  assert.match(t, /buy\s+\$12\.50/);
  assert.match(t, /1 15m candles in USD/);
  assert.ok(seen.some((x) => x.includes('/v1/launchpad/tokens/solana/MiNt/trades?limit=5')));
  assert.ok(seen.some((x) => x.includes('/v1/launchpad/tokens/8453/0xAbC/candles?interval=15m')));
});

test('chains says where orders are closed', async () => {
  const list = [
    { name: 'Base', chainId: 8453, family: 'evm', nativeToken: 'ETH', status: 'live', venues: 6, routerFeeBps: 15, ordersOpen: true, ordersPaused: null },
    { name: 'Kinetiq Elysium', chainId: 99901, family: 'evm', nativeToken: 'HYPE', status: 'live', venues: 7, routerFeeBps: 15, ordersOpen: false, ordersPaused: { code: 'ROUTER_PAUSED', text: 'paused' } },
    { name: 'Ethereum', chainId: 1, family: 'evm', nativeToken: 'ETH', status: 'live', venues: 5, routerFeeBps: 15, ordersOpen: false, ordersPaused: null },
  ];
  const l = [];
  const rh = new RouterHouse({ fetch: async () => new Response(JSON.stringify({ chains: list }), { status: 200, headers: { 'content-type': 'application/json' } }) });
  assert.equal(await run(['chains'], (x) => l.push(x), rh), 0);
  const line = (n) => l.find((x) => x.startsWith(n));
  assert.doesNotMatch(line('Base'), /orders|quotes/);
  assert.match(line('Kinetiq Elysium'), /orders paused, quotes on$/);
  assert.match(line('Ethereum'), /quotes only$/);
});

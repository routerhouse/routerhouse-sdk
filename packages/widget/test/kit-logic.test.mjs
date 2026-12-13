import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chainRows, isTestnetChain, matchToken, tokenFlags, statusStep, feeState, parseChainList, INTEGRATOR_FEE_CHAINS, INTEGRATOR_FEE_MAX_BPS, routeArcs, THIN_USD, configureIcons, resetIcons, tokenIconUrl, venueIconUrl, chainIconUrl, safeIconUrl } from '../dist/kit.js';

const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const tok = (o = {}) => ({ address: USDC, symbol: 'USDC', decimals: 6, name: 'USD Coin', ...o });

test('chain picker rows: test networks dropped, unserved chains say "Swaps open soon"', () => {
  const rows = chainRows([
    { chainId: 8453, name: 'Base', family: 'evm', nativeToken: 'ETH', status: 'live' },
    { chainId: 485590, name: 'Gully Chain Testnet', family: 'evm', nativeToken: 'ETH', status: 'live' },
    { chainId: 84532, name: 'Base Sepolia', family: 'evm', nativeToken: 'ETH', status: 'live' },
    { chainId: 1, name: 'Ethereum', family: 'evm', nativeToken: 'ETH', status: 'unavailable' },
  ]);
  assert.deepEqual(rows.map((r) => r.chainId), [8453, 1]);
  assert.equal(rows[0].live, true); assert.equal(rows[0].note, null);
  assert.equal(rows[1].live, false); assert.equal(rows[1].note, 'Swaps open soon');
  assert.equal(isTestnetChain({ chainId: 999999, name: 'Foo devnet' }), true);
  assert.equal(isTestnetChain({ chainId: 99901, name: 'Kinetiq Elysium' }), false);
});

test('token search: symbol, name, exact address', () => {
  assert.ok(matchToken(tok(), 'usd')); assert.ok(matchToken(tok(), 'coin')); assert.ok(matchToken(tok(), USDC.toLowerCase()));
  assert.ok(!matchToken(tok(), '0x833589fcd6edb6e08f4c7c32d4f71b54bda02914')); assert.ok(matchToken(tok(), '  '));
});

test('token flags: Thin under $500 from the token or the quote, risks in the API words, never a "safe" mark', () => {
  assert.deepEqual(tokenFlags(tok({ liquidityUsd: THIN_USD - 1 })).map((f) => f.code), ['thin']);
  assert.deepEqual(tokenFlags(tok({ liquidityUsd: THIN_USD })), []);
  const safety = { summary: 'caution', summaryText: 'x', risks: [{ level: 'caution', code: 'thin', text: 'Pool under $500' }, { level: 'risk', code: 'transfer-tax', text: 'Takes 5 % on transfer' }, { level: 'risk', code: 'sell-blocked-input', text: 'input' }],
    outputToken: { address: USDC.toLowerCase(), testToken: null, stock: false, transfer: null, sellBack: null, liquidity: { pool: '0x1', usd: 120, thin: true, text: '' } },
    inputToken: { address: '0x0000000000000000000000000000000000000000', testToken: null, stock: false, transfer: null } };
  const f = tokenFlags(tok(), safety);
  assert.deepEqual(f.map((x) => [x.code, x.level]), [['thin', 'warn'], ['transfer-tax', 'bad']]);
  const inF = tokenFlags(tok({ address: '0x0000000000000000000000000000000000000000', symbol: 'ETH' }), safety);
  assert.deepEqual(inF.map((x) => x.code), ['sell-blocked-input']);
  for (const x of [...f, ...inF]) assert.doesNotMatch(x.text, /\bsafe\b|verified|audited/i);
});

test('order status steps', () => {
  assert.deepEqual(statusStep(null), { step: 'sent', terminal: false });
  assert.deepEqual(statusStep({ status: 'not_found', confirmations: 0, blockNumber: null }), { step: 'sent', terminal: false });
  assert.deepEqual(statusStep({ status: 'pending', confirmations: 0, blockNumber: null }), { step: 'sent', terminal: false });
  assert.deepEqual(statusStep({ status: 'success', confirmations: 1, blockNumber: 5 }), { step: 'done', terminal: true });
  assert.deepEqual(statusStep({ status: 'success', confirmations: 1, blockNumber: 5 }, 3), { step: 'confirmed', terminal: false });
  assert.deepEqual(statusStep({ status: 'reverted', confirmations: 1, blockNumber: 5 }), { step: 'failed', terminal: true });
});

test('fee: open on Base, BNB Chain, Robinhood Chain by default; "coming" on other chains or when the given list leaves the chain out', () => {
  assert.deepEqual([...INTEGRATOR_FEE_CHAINS].sort((a, b) => a - b), [56, 4663, 8453]);
  assert.equal(INTEGRATOR_FEE_MAX_BPS, 100);
  for (const c of [8453, 56, 4663]) assert.deepEqual(feeState(25, c, undefined, 1000), { state: 'preview', bps: 25, feeUsd: 2.5 });
  assert.deepEqual(feeState(25, 99901), { state: 'coming' });
  assert.deepEqual(feeState(25, 6714), { state: 'coming' });
  assert.deepEqual(feeState(25, 8453, []), { state: 'coming' });
  assert.deepEqual(feeState(25, 8453, [56]), { state: 'coming' });
  assert.deepEqual(feeState(25, 8453, [8453], 1000), { state: 'preview', bps: 25, feeUsd: 2.5 });
  assert.equal(feeState(100, 8453).state, 'preview');
  assert.equal(feeState(101, 8453).state, 'invalid');
  assert.equal(feeState(1001, 8453, [8453]).state, 'invalid');
  assert.equal(feeState(2.5, 8453, [8453]).state, 'invalid');
  assert.deepEqual(parseChainList(' 8453, 56 x 0 -1'), [8453, 56]);
});

test('route arcs: one per leg, thickness by share, finite paths', () => {
  const a = routeArcs([{ venue: 'A', shareBps: 7000, inAmount: '1', outAmount: '1', hops: [] }, { venue: 'B', shareBps: 3000, inAmount: '1', outAmount: '1', hops: [] }]);
  assert.equal(a.length, 2); assert.ok(a[0].width > a[1].width);
  for (const x of a) assert.doesNotMatch(x.d, /NaN|Infinity/);
  assert.equal(routeArcs([]).length, 0);
});

test('icon seam: one resolver for every component, unsafe URLs dropped', () => {
  resetIcons();
  // defaults: chains and venues use their official files on routerhouse.xyz, tokens the glyph
  assert.equal(chainIconUrl(8453), 'https://routerhouse.xyz/chains/base.svg');
  assert.equal(chainIconUrl(424242), null);
  assert.equal(venueIconUrl(8453, 'UNISWAP_V3'), 'https://routerhouse.xyz/marks/venues/uniswap.svg');
  assert.equal(venueIconUrl(99901, 'BOXA_V3'), null, 'a venue with no official file gets the glyph');
  assert.equal(tokenIconUrl(8453, USDC), null);
  assert.equal(tokenIconUrl(8453, USDC, 'https://x.example/u.png'), 'https://x.example/u.png');
  assert.equal(tokenIconUrl(8453, USDC, 'javascript:alert(1)'), null);
  configureIcons({ token: (c, a) => `https://icons.example/${c}/${a}.svg`, venue: () => 'http://plain.example/v.png', chain: () => { throw new Error('x'); } });
  assert.equal(tokenIconUrl(8453, USDC), `https://icons.example/8453/${USDC.toLowerCase()}.svg`);
  assert.equal(venueIconUrl(8453, 'UNISWAP_V3'), null, 'http is refused');
  assert.equal(chainIconUrl(8453), null, 'a throwing resolver falls back to the glyph');
  assert.equal(safeIconUrl('data:image/svg+xml;base64,PHN2Zy8+'), 'data:image/svg+xml;base64,PHN2Zy8+');
  assert.equal(safeIconUrl('/relative.png'), null);
  resetIcons();
});

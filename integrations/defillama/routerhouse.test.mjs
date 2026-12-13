// node --test: the DefiLlama adapter is well formed; LIVE=1 also checks the router on every listed chain.
// Submit only per README.md (DefiLlama turns away adapters with no real activity).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./routerhouse.ts', import.meta.url), 'utf8');
const ROUTER_V2 = '0xCAdD4bCB372a721f71244908c0a1DB9F490C5263';
const V1 = '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6';
// Deploy records (gully-ops l3/routerhouse/deployments/fill-router-v2-<chainId>.json).
const DEPLOYS = {
  ROBINHOOD: { chainId: 4663, block: 135756605, rpc: 'https://robinhood-rpc.publicnode.com' },
  ELYSIUM: { chainId: 99901, block: 22637819, rpc: 'https://rpc.gullyrpc.xyz/gullychain/evm/99901' },
  BASE: { chainId: 8453, block: 69131930, rpc: 'https://base-rpc.publicnode.com' },
  BSC: { chainId: 56, block: 138777501, rpc: 'https://bsc-rpc.publicnode.com' },
  ARBITRUM: { chainId: 42161, block: 532449456, rpc: 'https://arbitrum-one-rpc.publicnode.com' },
  ETHEREUM: { chainId: 1, block: 26609112, rpc: 'https://ethereum-rpc.publicnode.com' },
};
// The adapter as submitted (DefiLlama dimension-adapters PR #11871): one `chains: [CHAIN.X, ...]` list and one `start`.
const START = src.match(/\n  start: "(\d{4}-\d{2}-\d{2})",/)?.[1];
const rows = [...(src.match(/\n  chains: \[([^\]]*)\]/)?.[1] ?? '').matchAll(/CHAIN\.([A-Z_]+)/g)].map((m) => ({ key: m[1], start: START }));

test('adapter: v2 router only, every listed chain has a deploy record, required dimensions and labels', () => {
  assert.ok(src.includes(`const ROUTER = "${ROUTER_V2}"`), 'router v2 address');
  assert.ok(!src.includes(V1), 'v1 (Gully Core fill router) is not counted: its fills cannot be attributed to RouterHouse on chain');
  assert.ok(rows.length >= 1, 'chain rows parsed');
  for (const r of rows) {
    assert.ok(DEPLOYS[r.key], `deploy record for ${r.key}`);
    assert.equal(r.start, '2026-12-11', `start = deploy day on ${r.key}`);
  }
  assert.match(src, /event Filled\(address indexed payer, address indexed target, address indexed recipient, address currencyIn, address currencyOut, uint256 amountIn, uint256 spent, uint256 feeAmount, uint256 amountOut, uint256 refund\)/);
  assert.match(src, /event IntegratorFeeCharged\(address indexed integrator, address indexed currency, uint256 amount, uint16 bps, bool paid\)/);
  assert.match(src, /BigInt\((?:log|f)\.amountIn\) - BigInt\((?:log|f)\.refund\)/, 'volume = amountIn - refund');
  // cross-chain fills are counted once, on the destination chain, from the fill settler's OrderFilled
  assert.match(src, /event OrderFilled\(bytes32 indexed orderId, address indexed solver, address indexed recipient, address token, uint256 amount, address repayTo, bytes32 messageId\)/);
  for (const k of ['dailyVolume', 'dailyFees', 'dailyRevenue', 'dailyProtocolRevenue', 'dailySupplySideRevenue']) assert.match(src, new RegExp(`return \\{[^}]*${k}`));
  for (const k of ['Volume:', 'Fees:', 'Revenue:', 'ProtocolRevenue:', 'SupplySideRevenue:']) assert.ok(src.includes(k), `methodology ${k}`);
  // Every label used in .add() appears in breakdownMethodology.
  const labels = [...src.matchAll(/LABELS\.([A-Z_]+)\)/g)].map((m) => m[1]);
  for (const l of new Set(labels)) assert.ok(src.includes(`[LABELS.${l}]:`), `breakdown for ${l}`);
  assert.match(src, /version: 2,/);
  assert.match(src, /pullHourly: true,/);
  assert.doesNotMatch(src, /noTarget|best price|audit/i);
});

test('router v2 has code on every listed chain', { skip: !process.env.LIVE && 'set LIVE=1' }, async () => {
  for (const r of rows) {
    const d = DEPLOYS[r.key];
    const res = await fetch(d.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getCode', params: [ROUTER_V2, 'latest'] }) });
    const { result } = await res.json();
    assert.ok(result && result.length > 2, `router v2 code on ${r.key}`);
  }
});

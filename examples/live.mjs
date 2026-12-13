// Live example against https://api.routerhouse.xyz (run from a machine that can reach it). Quotes and unsigned order
// builds only: nothing is signed or sent. Needs the repo build (npm run build).
import { RouterHouse, NATIVE, SOL_MINT, DEFAULT_TOKENS, formatUnits, isRouterHouseError } from '../packages/sdk/dist/index.js';

const rh = new RouterHouse({ apiKey: process.env.ROUTERHOUSE_API_KEY, baseUrl: process.env.ROUTERHOUSE_BASE_URL });
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
const why = (e) => (isRouterHouseError(e) ? `${e.code} ${e.message}` : String(e));
// a busy router or a pair with no pool is an answer, not a broken API
const soft = (e) => isRouterHouseError(e) && (e.retryable || e.code === 'NO_ROUTE' || e.code === 'STATE_UNREADABLE');

const chains = await rh.chains();
ok(chains.length >= 5 && chains.some((c) => c.chainId === 'solana'), `chains: ${chains.map((c) => `${c.name} ${c.status}`).join(', ')}`);
for (const [chainId, amount] of [[8453, 10n ** 15n], [56, 10n ** 16n], [4663, 10n ** 15n], [99901, 10n ** 16n]]) {
  // a stablecoin where the chain has one; never the wrapped native coin (wrapping is not a swap: the API refuses it)
  const list = (DEFAULT_TOKENS[chainId] ?? []).filter((t) => t.address !== NATIVE && !/^W(ETH|BNB|HYPE)$/i.test(t.symbol));
  // Kinetiq Elysium: the SDK's short list has only HYPE and WHYPE, so the example names USDC there
  const EXTRA = { 99901: { address: '0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65', symbol: 'USDC', decimals: 6 } };
  const out = list.find((t) => /^USD/i.test(t.symbol)) ?? EXTRA[chainId] ?? list[0];
  if (!out) { ok(false, `quote ${chainId}: the SDK lists no token to buy`); continue; }
  try {
    const q = await rh.quote({ chainId, inputToken: NATIVE, outputToken: out.address, amount });
    const nets = q.venues.map((v) => BigInt(v.netOutAmount));
    ok(q.venues.length >= 1 && q.venues.some((v) => v.chosen) && nets.every((n, i) => i === 0 || nets[i - 1] >= n) && q.ranking?.basis === 'netOutAmount' && q.fairPrice?.verdict && q.safety?.summary,
      `quote ${chainId}: ${formatUnits(q.outAmount, out.decimals)} ${out.symbol} via ${q.route.venue}, ${q.venues.length} route(s) compared after network fee, fair price ${q.fairPrice?.verdict}, checks ${q.safety?.summary}, router fee ${q.routerFee.bps} bps`);
  } catch (e) { ok(soft(e), `quote ${chainId}: ${why(e)}`); }
}
try {
  const q = await rh.quote({ chainId: 'solana', inputMint: SOL_MINT, outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', amount: 10n ** 7n });
  ok(BigInt(q.outAmount) > 0n && q.routePlan.length >= 1, `quote solana: 0.01 SOL -> ${formatUnits(q.outAmount, 6)} USDC, ${q.routePlan.length} leg(s), at least ${formatUnits(q.otherAmountThreshold, 6)}`);
} catch (e) { ok(soft(e), `quote solana: ${why(e)}`); }
const sol = await rh.venues('solana');
ok(sol.venues.some((v) => v.enabled) && sol.venues.every((v) => !/orca/i.test(v.name ?? '') || v.enabled === false), `Solana venues routed today: ${sol.venues.filter((v) => v.enabled).map((v) => v.name).join(', ')}`);
const usdc = DEFAULT_TOKENS[8453].find((t) => t.symbol === 'USDC');
const o = await rh.order({ chainId: 8453, inputToken: usdc.address, outputToken: NATIVE, amount: 1000000n, taker: '0x000000000000000000000000000000000000dEaD' }).catch((e) => e);
ok(isRouterHouseError(o) ? soft(o) || o.code === 'INSUFFICIENT_BALANCE' : o.transaction === null && o.approvals.length >= 1, isRouterHouseError(o) ? `order (USDC sell from an address with no USDC): ${why(o)}` : `order (USDC sell from a fresh address): ${o.approvals.length} approval step(s) first, then the swap`);
// integrator fees: open where /v1/chains says integratorFees.open (Base, BNB Chain, Robinhood Chain), NOT_OPEN_YET elsewhere
const APP = '0x00000000000000000000000000000000000a0a0a';
ok(chains.filter((c) => c.integratorFees?.open).map((c) => c.chainId).sort((a, b) => a - b).join() === '56,4663,8453', `integrator fees open on: ${chains.filter((c) => c.integratorFees?.open).map((c) => c.chainId).join(', ')}`);
try { const f = await rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: usdc.address, amount: 10n ** 15n, integratorFeeBps: 10, integrator: APP }); ok(f.platformFee.supported === true && f.platformFee.bps === 10 && f.platformFee.recipient.toLowerCase() === APP, `integrator fee on Base: ${f.platformFee.supported ? `${f.platformFee.bps} bps, ${f.platformFee.amount} wei to ${f.platformFee.recipient}` : 'not applied'}`); }
catch (e) { ok(soft(e), `integrator fee on Base: ${why(e)}`); }
const closed = chains.find((c) => c.integratorFees && !c.integratorFees.open && DEFAULT_TOKENS[c.chainId]?.length);
if (closed) {
  try { await rh.quote({ chainId: closed.chainId, inputToken: NATIVE, outputToken: DEFAULT_TOKENS[closed.chainId].find((t) => t.address !== NATIVE).address, amount: 10n ** 15n, integratorFeeBps: 10, integrator: APP }); ok(false, `integrator fee accepted on closed chain ${closed.chainId}`); }
  catch (e) { ok(isRouterHouseError(e) && (e.code === 'NOT_OPEN_YET' || soft(e)), `integrator fee on ${closed.name} (not open yet): ${why(e)}`); }
}
try { await rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: usdc.address, amount: 10n ** 15n, slippageBps: 1500 }); ok(false, 'slippage above 10 % accepted'); }
catch (e) { ok(isRouterHouseError(e) && e.code === 'SLIPPAGE_TOO_HIGH', `slippage 1500 bps: ${why(e)}`); }
try {
  // coin facts: typed in the SDK (TokenFacts); the client method comes with the next SDK version, so plain fetch here
  const r = await fetch(`${process.env.ROUTERHOUSE_BASE_URL ?? 'https://api.routerhouse.xyz'}/v1/tokens/8453/${usdc.address}`);
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { name: 'RouterHouseError', code: (await r.json().catch(() => null))?.error?.code ?? 'INTERNAL', status: r.status, retryable: r.status === 429 || r.status === 503 });
  const f = await r.json();
  ok(f.symbol === 'USDC' && f.decimals === 6 && (f.unpriced || f.priceUsd > 0), `coin facts: ${f.symbol}, $${f.priceUsd}, liquidity ${f.liquidity ? '$' + f.liquidity.usd + (f.liquidity.thin ? ' (Thin)' : '') : 'not read'}`);
} catch (e) { ok(soft(e), `coin facts: ${why(e)}`); }
try {
  const s = await rh.stocks(4663);
  ok(typeof s.tradable === 'boolean' && Array.isArray(s.stocks), `stocks on Robinhood Chain: ${s.stocks.length} token(s), orders ${s.tradable ? 'open' : 'closed'} (${String(s.tradableReason).slice(0, 80)})`);
} catch (e) { ok(soft(e) || (isRouterHouseError(e) && e.code === 'NO_STOCKS'), `stocks: ${why(e)}`); }
console.log(fails ? `${fails} FAILED` : 'all live checks passed', 'limits:', JSON.stringify(rh.lastRateLimit));
process.exit(fails ? 1 : 0);

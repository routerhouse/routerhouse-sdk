#!/usr/bin/env node
// Read-only RouterHouse quote summary. Never signs, never takes a key for a wallet.
// usage: node quote.mjs --chain 8453 --in <token> --out <token> --amount <smallest units> [--slippage 50]
// Optional API key (a Gully RPC key) from ROUTERHOUSE_API_KEY. It is sent only to api.routerhouse.xyz.
const API = 'https://api.routerhouse.xyz';
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
for (const k of ['chain', 'in', 'out', 'amount']) {
  if (!args[k]) {
    console.error('usage: node quote.mjs --chain <id|solana> --in <token> --out <token> --amount <smallest units> [--slippage <bps>]');
    process.exit(2);
  }
}
if (!/^\d+$/.test(args.amount)) {
  console.error('amount must be a whole number in the input token\'s smallest unit (wei, lamports)');
  process.exit(2);
}
const q = new URLSearchParams({ chainId: args.chain, inputToken: args.in, outputToken: args.out, amount: args.amount });
if (args.slippage) q.set('slippageBps', args.slippage);
const headers = { accept: 'application/json' };
if (process.env.ROUTERHOUSE_API_KEY) headers['x-api-key'] = process.env.ROUTERHOUSE_API_KEY;

let res;
try {
  res = await fetch(`${API}/v1/quote?${q}`, { headers, signal: AbortSignal.timeout(20000) });
} catch (e) {
  console.error(`could not reach ${API}: ${e.message}`);
  process.exit(5);
}
const body = await res.json().catch(() => null);
if (!res.ok || !body || body.error) {
  const err = body?.error ?? { code: `HTTP_${res.status}`, message: 'no JSON answer' };
  const retry = res.headers.get('retry-after');
  console.error(`${err.code}: ${err.message}${retry ? ` (retry after ${retry} s)` : ''}`);
  process.exit(res.status === 503 || res.status === 429 ? 75 : 1);
}
const venues = (body.venues ?? []).map((v) => ({ name: v.name, outAmount: v.outAmount, chosen: !!v.chosen }));
console.log(
  JSON.stringify(
    {
      chainId: body.chainId ?? body.chain,
      inAmount: body.inAmount,
      outAmount: body.outAmount,
      minOutAmount: body.minOutAmount,
      slippageBps: body.slippageBps,
      priceImpactBps: body.priceImpactBps ?? null,
      routerFee: body.routerFee ?? null,
      route: body.route?.venue ?? (body.routePlan ?? []).map((r) => r.venue),
      venuesCompared: venues,
      fairPrice: body.fairPrice ? { verdict: body.fairPrice.verdict, code: body.fairPrice.code } : null,
      safety: body.safety ? { summary: body.safety.summary, text: body.safety.summaryText, risks: body.safety.risks } : null,
      expiresAt: body.expiresAt ?? null,
      note: 'Quote only. Nothing was signed or sent. Amounts are in smallest units.',
    },
    null,
    2,
  ),
);

// One quote with the venue comparison. `RouterHouse` is passed in so the same code runs in the page and in the test.
// Tokens are addresses; the zero address is the chain's native coin.
const NATIVE = '0x0000000000000000000000000000000000000000';
/** The chain picker's order (object keys that are numbers sort by value, so the order is said here). */
export const CHAIN_ORDER = [8453, 56, 4663, 99901];
/** A small native-coin sale per chain: what the chain picker offers. */
export const PAIRS = {
  8453: { name: 'Base', sell: NATIVE, buy: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', amount: '1000000000000000', label: '0.001 ETH', symbol: 'USDC', decimals: 6 },
  56: { name: 'BNB Chain', sell: NATIVE, buy: '0x55d398326f99059fF775485246999027B3197955', amount: '10000000000000000', label: '0.01 BNB', symbol: 'USDT', decimals: 18 },
  4663: { name: 'Robinhood Chain', sell: NATIVE, buy: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168', amount: '1000000000000000', label: '0.001 ETH', symbol: 'USDG', decimals: 6 },
  99901: { name: 'Kinetiq Elysium', sell: NATIVE, buy: '0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65', amount: '10000000000000000', label: '0.01 HYPE', symbol: 'USDC', decimals: 6 },
};

export async function compare(RouterHouse, { chainId = 8453, sell = PAIRS[chainId]?.sell ?? NATIVE, buy = PAIRS[chainId]?.buy, amount = PAIRS[chainId]?.amount } = {}) {
  const rh = new RouterHouse({ baseUrl: globalThis.ROUTERHOUSE_API });
  const q = await rh.quote({ chainId, inputToken: sell, outputToken: buy, amount });
  // The router ranks on netOutAmount (amount out minus that route's network fee); `ranking.text` says so. A venue can
  // list a higher outAmount and still come after the chosen one, so the rows are sorted on `net`, never on `out`.
  const rows = q.venues.map((v) => ({ venue: v.venue, name: v.name ?? v.venue, out: v.outAmount, net: v.netOutAmount ?? v.outAmount, chosen: Boolean(v.chosen) }))
    .sort((a, b) => (BigInt(b.net) > BigInt(a.net) ? 1 : BigInt(b.net) < BigInt(a.net) ? -1 : 0));
  return {
    best: q.route.venue, minOut: q.minOutAmount, ranking: q.ranking?.text ?? '', rows,
    fairPrice: q.fairPrice ? { verdict: q.fairPrice.verdict, text: q.fairPrice.text } : null,
    checks: q.safety ? { summary: q.safety.summary, text: q.safety.summaryText ?? '' } : null,
    tradable: q.tradable !== false, tradableReason: q.tradableReason ?? null,
    // unfurls as a card in chat apps and opens the swap for the bought coin
    share: `${globalThis.ROUTERHOUSE_API ?? 'https://api.routerhouse.xyz'}/s/swap?chain=${chainId}&buy=${buy}`,
  };
}

/** Plain words for a refusal; the API's own code decides (RouterHouseError has code, status and retryAfter). */
export function errorText(e) {
  if (e?.code === 'BUSY' || e?.code === 'RATE_LIMITED' || e?.status === 429 || e?.status === 503) return `RouterHouse is busy right now.${e.retryAfter ? ` Try again in ${Math.ceil(e.retryAfter)} s.` : ''}`;
  if (e?.code === 'NO_ROUTE') return 'No route for this pair right now.';
  return `No quote: ${e?.code ? e.code + ' ' : ''}${e?.message ?? e}`;
}

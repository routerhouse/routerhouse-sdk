// Coin facts for the widgets: read from RouterHouse's own API (GET /v1/tokens/{chainId}/{address}), drawn with DOM
// nodes and textContent only (no innerHTML), so nothing from the network can become markup. A number the API could not
// read is null there and is shown as "unpriced" / "not read", never as zero or a sample.

export interface CoinFacts {
  chainId: number; address: string; symbol: string | null; name: string | null; decimals: number; logo: string | null;
  testToken: string | null; priceUsd: number | null; unpriced: boolean;
  price: { usd: number; source: string; text: string } | null;
  marketCapUsd: number | null; marketCap: { basis: string; text: string } | null;
  liquidity: { usd: number; thin: boolean; text: string } | null;
  change24hPct: number | null;
  chart: { range: string; points: Array<[number, number]>; source: string; text: string };
  curve: { onCurve: boolean; venue: string | null; graduatesTo: string | null; routing: 'live' | 'not-listed'; text: string | null };
  notes: string[];
}

export const THIN_USD = 500;

/** One read per token per page load at most every 30 s (the API caches 30 s too). */
const memo = new Map<string, { at: number; p: Promise<CoinFacts | null | number> }>();
/** The coin; null = the API says this chain has no such token; a number = no answer (busy, rate limit, no network), which says nothing about the token: the seconds the API asked to wait, or 0. */
export function readToken(baseUrl: string, apiKey: string | null, chainId: number, address: string, fetchFn: typeof fetch = fetch): Promise<CoinFacts | null | number> {
  const k = `${baseUrl}|${chainId}|${address.toLowerCase()}`;
  const hit = memo.get(k);
  if (hit && Date.now() - hit.at < 30000) return hit.p;
  const p = fetchFn(`${baseUrl.replace(/\/$/, '')}/v1/tokens/${chainId}/${address}`, { headers: { accept: 'application/json', ...(apiKey ? { 'x-api-key': apiKey } : {}) } })
    .then(async (r) => (r.ok ? ((await r.json()) as CoinFacts) : r.status === 404 || r.status === 400 ? null : Number(r.headers.get('retry-after')) || 0))
    .catch(() => 0)
    .then((v) => { if (!v || typeof v === 'number') memo.delete(k); return v; }); // a failed read (the keyless 429) is asked again, never kept as "not found"
  memo.set(k, { at: Date.now(), p });
  return p;
}
/** The coin, or null when it could not be read for any reason. */
export const readFacts = (...a: Parameters<typeof readToken>): Promise<CoinFacts | null> => readToken(...a).then((v) => (typeof v === 'number' ? null : v));

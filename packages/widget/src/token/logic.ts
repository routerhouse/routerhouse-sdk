// Pure logic of <routerhouse-token>: what to show from what the API returned. No DOM, no network, so it is unit-tested.
// Every figure comes from the launchpad routes; a value the API answered null is a dash or hidden, never a guess.

export interface Candle { t: number; o: number; h: number; l: number; c: number; v: number }
export interface Trade { id?: string; time?: number; side?: 'buy' | 'sell'; priceUsd?: number | null; usd?: number | null; amountToken?: string; quoteSymbol?: string | null; venue?: string | null; pool?: string | null; maker?: string | null; tx?: string; explorerUrl?: string | null }

/** Rows [unix seconds, open, high, low, close, volumeUsd] to candles; a row with a null price is dropped. */
export function toCandles(rows: Array<Array<number | null>> | undefined): Candle[] {
  const out: Candle[] = [];
  for (const r of rows ?? []) {
    const [t, o, h, l, c, v] = r;
    if (t == null || o == null || h == null || l == null || c == null) continue;
    out.push({ t, o, h, l, c, v: v ?? 0 });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Add one live trade to the candle list (a new 15-minute bucket or the last one). The API's own candles already hold older trades. */
export function bump(cs: Candle[], x: Trade, bucketSec = 900): Candle[] {
  if (!(x.priceUsd && x.priceUsd > 0) || !x.time) return cs;
  const b = Math.floor(x.time / 1000 / bucketSec) * bucketSec;
  const out = cs.slice();
  let c = out[out.length - 1];
  if (!c || c.t < b) { c = { t: b, o: x.priceUsd, h: x.priceUsd, l: x.priceUsd, c: x.priceUsd, v: 0 }; out.push(c); }
  else if (c.t === b) { c = { ...c }; out[out.length - 1] = c; }
  else return out; // older than the last candle: already counted by the API
  c.h = Math.max(c.h, x.priceUsd); c.l = Math.min(c.l, x.priceUsd); c.c = x.priceUsd; c.v += x.usd ?? 0;
  return out;
}

/** Few candles in the window = a chart of dots. Then draw a stepped area with trade points instead. */
export function isSparse(cs: Candle[], windowSec: number, bucketSec = 900): boolean {
  if (!cs.length) return false;
  const end = cs[cs.length - 1].t + bucketSec; const from = end - windowSec;
  const n = cs.filter((c) => c.t >= from).length;
  return n < Math.max(12, (windowSec / bucketSec) * 0.25);
}

export type MarketState = 'read' | 'unread' | 'no-market';
/** The API's coverage object on the token answer (adapters release): state, launchpad name, request link. */
export interface Coverage { state?: 'read' | 'curve-not-read' | 'no-market'; launchpad?: string | null; requestId?: string | null; requestUrl?: string | null; checkUrl?: string | null }
/** One place that decides whether the token's market is read. Reads coverage.state when the API sends it; until then: no markets and no candles = not read. */
export function marketState(token: { markets?: unknown[]; market?: unknown; coverage?: Coverage } | null, candles: Candle[]): MarketState {
  const cov = token?.coverage;
  if (cov?.state === 'curve-not-read') return 'unread';
  if (cov?.state === 'no-market') return 'no-market';
  if (cov?.state === 'read') return 'read';
  const noMk = !(token?.markets?.length) && !token?.market;
  return noMk && !candles.length ? 'unread' : 'read';
}
/** The words for an unread state, from coverage: "<launchpad> curve is not read yet" with the request link, or "No market found for this token". */
export function unreadText(cov: Coverage | undefined, state: MarketState): { title: string; url: string | null } {
  if (state === 'no-market') return { title: 'No market found for this token', url: null };
  return { title: cov?.launchpad ? `${cov.launchpad} curve is not read yet` : "This launchpad's curve is not read yet", url: cov?.requestUrl && /^https:\/\//.test(cov.requestUrl) ? cov.requestUrl : null };
}

export function pressure(trades: Trade[]): { buyUsd: number; sellUsd: number; buyPct: number; n: number } | null {
  const t = trades.filter((x) => (x.usd ?? 0) > 0);
  if (!t.length) return null;
  const buyUsd = t.filter((x) => x.side === 'buy').reduce((a, x) => a + (x.usd ?? 0), 0);
  const sellUsd = t.filter((x) => x.side === 'sell').reduce((a, x) => a + (x.usd ?? 0), 0);
  return { buyUsd, sellUsd, buyPct: Math.round((buyUsd / (buyUsd + sellUsd || 1)) * 100), n: t.length };
}

/** Milestones for a new trade: a big buy (>= max($100, 5 x the median of the others)) and a new high above the earlier candles. */
export function milestones(x: Trade, others: Trade[], cs: Candle[]): string[] {
  const out: string[] = [];
  const prior = others.filter((y) => y !== x && (y.usd ?? 0) > 0).map((y) => y.usd as number).sort((a, b) => a - b);
  const med = prior.length ? prior[Math.floor(prior.length / 2)] : 0;
  if (x.side === 'buy' && x.usd && med && x.usd >= Math.max(100, med * 5)) out.push(`Big buy ${usd(x.usd)}${x.venue ? ' at ' + x.venue : ''}`);
  const before = x.time ? Math.floor(x.time / 1000 / 900) * 900 : Infinity;
  const hi = Math.max(0, ...cs.filter((c) => c.t < before).map((c) => c.h));
  if (hi && x.priceUsd && x.priceUsd > hi) out.push(`New high ${price(x.priceUsd)}`);
  return out;
}

export function usd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  const n = Math.abs(v);
  const s = v < 0 ? '-' : '';
  if (n >= 1e9) return `${s}$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${s}$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${s}$${(n / 1e3).toFixed(n >= 1e4 ? 1 : 2)}K`;
  return `${s}$${n.toFixed(2)}`;
}
/** A price in USD: 2 decimals from $1 up, 4 significant digits below; no price = "unpriced". */
export function price(p: number | null | undefined): string {
  if (!(typeof p === 'number' && p > 0)) return 'unpriced';
  if (p >= 1) return '$' + p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const z = Math.floor(-Math.log10(p));
  return '$' + p.toFixed(Math.min(z + 4, 14));
}
export const shortAddr = (a: string | null | undefined): string => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');

/** Group trade markers that would overlap on screen (x in px, minimum gap). Returns groups with the venues counted. */
export function groupMarkers<T extends { x: number; venue: string; side: string }>(pts: T[], gap = 28): Array<{ x: number; items: T[]; venues: Array<[string, number]>; side: 'buy' | 'sell' | 'mix' }> {
  const sorted = pts.slice().sort((a, b) => a.x - b.x);
  const groups: Array<{ x0: number; x1: number; items: T[] }> = [];
  for (const p of sorted) { const g = groups[groups.length - 1]; if (g && p.x - g.x1 < gap) { g.items.push(p); g.x1 = p.x; } else groups.push({ x0: p.x, x1: p.x, items: [p] }); }
  return groups.map((g) => {
    const by = new Map<string, number>(); g.items.forEach((p) => by.set(p.venue, (by.get(p.venue) ?? 0) + 1));
    const buys = g.items.filter((p) => p.side === 'buy').length;
    return { x: (g.x0 + g.x1) / 2, items: g.items, venues: [...by].sort((a, b) => b[1] - a[1]), side: buys && buys < g.items.length ? 'mix' : buys ? 'buy' : 'sell' };
  });
}

/** The window of the chart in seconds for a range attribute (6h, 12h, 24h; anything else = 24h). */
export const rangeSeconds = (r: string | null): number => ({ '6h': 21600, '12h': 43200, '24h': 86400 } as Record<string, number>)[r ?? ''] ?? 86400;

export type Safety = { summary: { passed: number; found: number; notChecked: number; text: string }; checks: Array<{ code: string; label: string; state: string; text: string }> };
/** The token-link page address for share (the app's /t/ page). */
export const linkPage = (chain: string | number, address: string, base = 'https://app.routerhouse.xyz'): string => `${base}/t/${chain === 'solana' || chain === 'sol' ? 'solana' : CHAIN_SLUG[String(chain)] ?? chain}/${address}/`;
export const CHAIN_SLUG: Record<string, string> = { '8453': 'base', '56': 'bnb', '4663': 'robinhood', '99901': 'elysium', '6714': 'anubis', base: 'base', bnb: 'bnb', robinhood: 'robinhood', elysium: 'elysium', anubis: 'anubis', solana: 'solana' };
export const CHAIN_ID: Record<string, number | 'solana'> = { base: 8453, bnb: 56, robinhood: 4663, elysium: 99901, anubis: 6714, solana: 'solana', '8453': 8453, '56': 56, '4663': 4663, '99901': 99901, '6714': 6714 };

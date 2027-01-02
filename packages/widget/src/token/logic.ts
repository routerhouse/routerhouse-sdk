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
export interface Coverage { state?: 'read' | 'curve-not-read' | 'no-market'; launchpad?: string | null; requestId?: string | null; requestUrl?: string | null; checkUrl?: string | null; trades?: string; rereading?: boolean }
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

/** What the visitor must know about the trades shown, or null when they are whole and current (also when the API sends neither field). */
export function historyNote(cov: Coverage | null | undefined): string | null {
  if (cov?.rereading === true) return 'The history of this token is being read again. Older trades and candles come back step by step.';
  if (cov?.trades === 'behind') return 'The newest trades are not read yet.';
  return null;
}
/** The words for an empty trade list: nothing read, being read again, or nothing under the chosen filter. */
export function noTradesText(cov: Coverage | null | undefined, stored: number): string {
  return stored ? 'No trades match.' : historyNote(cov) ?? 'No trades read for this token yet.';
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

// ---------- Pro chart helpers (pure) ----------
/** The six intervals the candles route serves, with their length in seconds. */
export const INTERVALS = [['1m', 60], ['5m', 300], ['15m', 900], ['1h', 3600], ['4h', 14400], ['1d', 86400]] as const;
export type Interval = (typeof INTERVALS)[number][0];
export const intervalSec = (i: string): number => INTERVALS.find((x) => x[0] === i)?.[1] ?? 900;

/** Heikin Ashi candles from plain candles. */
export function heikin(cs: Candle[]): Candle[] {
  const out: Candle[] = []; let po = 0; let pc = 0;
  cs.forEach((c, i) => {
    const cl = (c.o + c.h + c.l + c.c) / 4; const op = i ? (po + pc) / 2 : (c.o + c.c) / 2;
    out.push({ t: c.t, o: op, h: Math.max(c.h, op, cl), l: Math.min(c.l, op, cl), c: cl, v: c.v }); po = op; pc = cl;
  });
  return out;
}
/** Decimals for a price axis: 2 from $1 up, three significant digits below. */
export function pricePrecision(p: number): number { return !(p > 0) ? 2 : p >= 1 ? 2 : Math.min(14, Math.ceil(-Math.log10(p)) + 3); }
/** VWAP restarting each UTC day (typical price x volume). */
export function vwapSeries(bars: Array<{ timestamp: number; high: number; low: number; close: number; volume?: number }>): number[] {
  let pv = 0; let vv = 0; let day = -1;
  return bars.map((k) => { const d = Math.floor(k.timestamp / 86400000); if (d !== day) { day = d; pv = 0; vv = 0; } const tp = (k.high + k.low + k.close) / 3; const v = k.volume ?? 0; pv += tp * v; vv += v; return vv ? pv / vv : tp; });
}
/** A second token's closes rebased to the main token's first common close, keyed by timestamp (ms): both lines start at the same value. */
export function rebase(main: Candle[], other: Candle[]): Map<number, number> {
  const m = new Map<number, number>(); const om = new Map(other.map((c) => [c.t, c.c])); const first = main.find((c) => om.has(c.t));
  if (!first) return m; const k = first.c / (om.get(first.t) as number);
  for (const c of main) { const v = om.get(c.t); if (v != null) m.set(c.t * 1000, v * k); }
  return m;
}
export function durationText(sec: number): string {
  const s = Math.abs(Math.round(sec)); if (s < 3600) return `${Math.round(s / 60)}m`; if (s < 86400) { const h = Math.floor(s / 3600); const m = Math.round((s % 3600) / 60); return m ? `${h}h ${m}m` : `${h}h`; }
  const d = Math.floor(s / 86400); const h = Math.round((s % 86400) / 3600); return h ? `${d}d ${h}h` : `${d}d`;
}
/** The measure tool's label: change in price, percent, bars and time between two points. */
export function measureText(v0: number, v1: number, t0: number, t1: number, bars: number, fmt: (n: number) => string): string {
  const dv = v1 - v0; const pc = v0 ? (dv / v0) * 100 : 0; return `${dv >= 0 ? '+' : '-'}${fmt(Math.abs(dv))} (${dv >= 0 ? '+' : ''}${pc.toFixed(2)}%) · ${Math.abs(bars)} bars · ${durationText((t1 - t0) / 1000)}`;
}
export const DRAWINGS_KEY = (chain: string, address: string): string => `rh-token-draw:${chain}:${address.toLowerCase()}`;

/** The 24 h change from the candles when the API answers null: last close against the open of the first candle in the window. Null when there is no window. */
export function change24hFromCandles(cs: Candle[], nowSec = Math.floor(Date.now() / 1000)): number | null {
  const win = cs.filter((c) => c.t >= nowSec - 86400);
  if (win.length < 2) return null;
  const o = win[0].o; const c = win[win.length - 1].c;
  return o > 0 ? ((c - o) / o) * 100 : null;
}

const frac = (part: string | undefined, whole: string | undefined): number | null => {
  try { if (!part || !whole) return null; const w = BigInt(whole); if (w <= 0n) return null; return Number((BigInt(part) * 1000000n) / w) / 1e6; } catch { return null; }
};
export interface FeeLine { label: string; usd: number | null; bps: number | null; to?: string }
/**
 * USD breakdown of the fees in a quote, before signing. The quote holds amounts in token units, not USD: the value of the input is
 * estimated from the bought amount at the token's live USD price (so the lines read "about"). Null when no price is read.
 */
export function feeLedger(a: { inAmount: string; outAmount: string; outDecimals: number; priceUsd: number | null; fees: Array<{ label: string; amount?: string; bps?: number | null; onInput: boolean; to?: string }> }): { inputUsd: number | null; lines: FeeLine[] } {
  const outTokens = Number(a.outAmount) / 10 ** a.outDecimals;
  const inputUsd = a.priceUsd && a.priceUsd > 0 && Number.isFinite(outTokens) && outTokens > 0 ? outTokens * a.priceUsd : null;
  const lines = a.fees.map((f): FeeLine => {
    const fr = frac(f.amount, f.onInput ? a.inAmount : a.outAmount);
    return { label: f.label, bps: f.bps ?? (fr === null ? null : Math.round(fr * 10000)), usd: inputUsd !== null && fr !== null ? inputUsd * fr : null, to: f.to };
  });
  return { inputUsd, lines };
}

/** Raw token units to a short decimal string (no rounding up, trailing zeros dropped). */
export function fmtUnits(raw: string, dec: number, max = 6): string {
  try { const v = BigInt(raw); const d = 10n ** BigInt(dec); const w = v / d; const f = (v % d).toString().padStart(dec, '0').slice(0, max).replace(/0+$/, ''); return w.toLocaleString('en-US') + (f ? '.' + f : ''); } catch { return '–'; }
}
// ---------- Zayden's chart: where it may stand, and its colours ----------
/** Our chain keys as Zayden names them. A chain that is not here keeps the box's own charts. */
const ZAYDEN_CHAINS: Record<string, string> = { '8453': 'base', '56': 'bnb', '4663': 'robinhood', '99901': 'elysium', '1': 'ethereum', solana: 'solana' };
/** Zayden lets only our own sites frame its chart, and a browser checks every page above it: a box on someone else's site, or a page
 *  that is itself in a frame (Telegram on the web, the docs demos), goes straight to the box's own charts. */
export const zaydenOn = (host: string, framed: boolean, chain: string): string | null => (!framed && /(^|\.)routerhouse\.xyz$/.test(host) ? ZAYDEN_CHAINS[chain] ?? null : null);
const ZAYDEN_LOOK: Array<[string, string]> = [['bg', '--rh-surface'], ['s1', '--rh-surface'], ['s2', '--rh-surface-2'], ['s3', '--rh-surface-2'], ['line', '--rh-line'], ['hair', '--rh-line'], ['text', '--rh-ink'], ['muted', '--rh-muted'], ['faint', '--rh-muted'], ['primary', '--rh-up'], ['c4', '--rh-down'], ['accentText', '--rh-accent-text'], ['link', '--rh-accent-text']];
const lum = (c: string) => 0.2126 * parseInt(c.slice(0, 2), 16) + 0.7152 * parseInt(c.slice(2, 4), 16) + 0.0722 * parseInt(c.slice(4), 16);
/** The box's colours where it stands, for the frame's address: six-digit colours only, the rest stays Zayden's own. */
export function zaydenLook(get: (name: string) => string): { look: string; theme: 'dark' | 'light' } {
  const on = new Map<string, string>();
  for (const [k, n] of ZAYDEN_LOOK) { const c = /^#([0-9a-f]{6})$/i.exec(get(n).trim())?.[1]; if (c) on.set(k, c.toLowerCase()); }
  const [p, a, b] = [on.get('primary'), on.get('bg'), on.get('text')];
  if (p && a && b) on.set('onPrimary', Math.abs(lum(a) - lum(p)) > Math.abs(lum(b) - lum(p)) ? a : b); // words on a button in the buy colour
  return { look: [...on].map(([k, c]) => `${k}:${c}`).join(','), theme: a && lum(a) > 128 ? 'light' : 'dark' };
}

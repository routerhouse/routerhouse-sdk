import { createContext, createElement, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { RouterHouse, RouterHouseError, type Order, type OrderParams, type Quote, type QuoteParams, type RouterHouseOptions, type Chain } from '@routerhouse/sdk';

const Ctx = createContext<RouterHouse | null>(null);

/** Optional: one client for the tree (your Gully RPC key, a base URL). Without it the hooks use a keyless client. */
export function RouterHouseProvider(props: { options?: RouterHouseOptions; client?: RouterHouse; children?: ReactNode }) {
  const client = useMemo(() => props.client ?? new RouterHouse(props.options), [props.client, props.options?.apiKey, props.options?.baseUrl]);
  return createElement(Ctx.Provider, { value: client }, props.children);
}

let fallback: RouterHouse | null = null;
export function useRouterHouse(): RouterHouse {
  const c = useContext(Ctx);
  if (c) return c;
  fallback ??= new RouterHouse();
  return fallback;
}

export interface AsyncState<T> {
  data: T | null;
  error: RouterHouseError | Error | null;
  loading: boolean;
  /** Ask again now. */
  refresh(): void;
}

export interface QueryOptions {
  /** Wait this long after the last change before asking (ms, default 350). */
  debounceMs?: number;
  /** Ask again every N ms while mounted (default 15000 for quotes, 0 = off). */
  refreshMs?: number;
  enabled?: boolean;
}

function keyOf(p: object | null | undefined): string {
  return p ? JSON.stringify(p, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)) : '';
}

function useAsk<P extends object, T>(params: P | null | undefined, ask: (c: RouterHouse, p: P, s: AbortSignal) => Promise<T>, opts: QueryOptions, defRefresh: number): AsyncState<T> {
  const client = useRouterHouse();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const key = keyOf(params);
  const latest = useRef(params);
  latest.current = params;
  // Debounce when the parameters changed; ask at once when only the refresh tick moved (timer or refresh()).
  const askedKey = useRef<string | null>(null);
  const enabled = opts.enabled !== false && !!params;
  useEffect(() => {
    // an answer for other parameters (or for none) is never shown: a stale order could be signed for the wrong amount
    if (askedKey.current !== key || !enabled) { setData(null); setError(null); }
    if (!enabled) { askedKey.current = null; setLoading(false); return; }
    const ac = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      ask(client, latest.current as P, ac.signal)
        .then((d) => { if (!ac.signal.aborted) { setData(d); setError(null); } })
        .catch((e: Error) => { if (!ac.signal.aborted) { setError(e); setData(null); } })
        .finally(() => { if (!ac.signal.aborted) setLoading(false); });
    }, askedKey.current === key ? 0 : opts.debounceMs ?? 350);
    askedKey.current = key;
    const every = opts.refreshMs ?? defRefresh;
    const iv = every > 0 ? setInterval(() => setTick((n) => n + 1), every) : undefined;
    return () => { ac.abort(); clearTimeout(t); if (iv) clearInterval(iv); };
  }, [client, key, enabled, tick]);
  return { data, error, loading, refresh: () => setTick((n) => n + 1) };
}

/** A live quote (with the venue comparison). Pass null to pause. Refreshes every 15 s by default. */
export function useQuote(params: QuoteParams | null | undefined, opts: QueryOptions = {}): AsyncState<Quote> {
  return useAsk(params, (c, p, s) => c.quote(p, s), opts, 15000);
}

/** The ready-to-sign order for a taker (or its approval steps). Pass null until a wallet is connected. No auto refresh. */
export function useOrder(params: OrderParams | null | undefined, opts: QueryOptions = {}): AsyncState<Order> {
  return useAsk(params, (c, p, s) => c.order(p, s), opts, 0);
}

/**
 * The chains RouterHouse serves, read from the API (cached 60 s); the list built into the SDK only while the API cannot
 * be reached (entries marked `fallback: true`). Build chain pickers from this, never from a hard-coded list.
 */
export function useChains(opts: QueryOptions = {}): AsyncState<Chain[]> {
  return useAsk({}, (c, _p, s) => c.getChains({ signal: s }), { debounceMs: 0, ...opts }, 0);
}

export { RouterHouse, RouterHouseError } from '@routerhouse/sdk';
export type { Quote, Order, QuoteParams, OrderParams, Chain } from '@routerhouse/sdk';

/**
 * Quote stream: a fresh router quote on every new block of an EVM chain (Server-Sent Events, GET /v1/quote/stream).
 * Kept out of the core bundle: most apps ask for one quote at a time.
 * @packageDocumentation
 * @module @routerhouse/sdk/quote-stream
 */
import { quoteQuery, type RouterHouse } from './client.js';
import { routerHouseError, type RouterHouseErrorCode } from './errors.js';
import type { Quote, QuoteParams } from './types.js';

/** What a quote stream reports. Only `onQuote` is required. */
export interface QuoteStreamHandlers {
  /** A router answer: once at the start, then one for each new block (at most one a second). */
  onQuote(quote: Quote): void;
  /** The router was busy for that block; the stream stays open. `retryAfter` is in seconds. */
  onBusy?(retryAfter: number | undefined): void;
  /** The quote of one block failed (for example NO_ROUTE); the stream stays open. */
  onError?(error: { code?: string; message?: string }): void;
}

type Inner = { baseUrl: string; apiKey?: string; fetchFn: typeof fetch };

/**
 * Opens the quote stream and reports each event until the API ends it (after 10 minutes) or `signal` aborts.
 * The promise resolves when the stream has ended, so call it again to go on. A refusal (STREAM_OFF,
 * TOO_MANY_STREAMS, NOT_SUPPORTED_YET for Solana, ...) rejects with the same error classes as every other call.
 * An open stream counts as one request of your limit.
 */
export async function quoteStream(rh: RouterHouse, params: QuoteParams, handlers: QuoteStreamHandlers, signal?: AbortSignal): Promise<void> {
  const c = rh as unknown as Inner;
  let res: Response;
  try {
    res = await c.fetchFn(`${c.baseUrl}/v1/quote/stream?${quoteQuery(params)}`, { headers: { accept: 'text/event-stream', ...(c.apiKey ? { 'x-api-key': c.apiKey } : {}) }, signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw routerHouseError('Could not reach RouterHouse', 'NETWORK', 0);
  }
  if (!res.ok || !res.body) {
    const err = ((await res.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)?.error;
    const ra = Number(res.headers.get('retry-after') ?? NaN);
    throw routerHouseError(err?.message ?? `HTTP ${res.status}`, (err?.code ?? (res.status === 429 ? 'RATE_LIMITED' : 'INTERNAL')) as RouterHouseErrorCode, res.status, err?.details, Number.isNaN(ra) ? undefined : ra);
  }
  const reader = res.body.getReader();
  const text = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buf = (buf + text.decode(value, { stream: true })).replace(/\r\n|\r(?!$)/g, '\n');
      for (let cut = buf.indexOf('\n\n'); cut >= 0; cut = buf.indexOf('\n\n')) {
        const block = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        let event = 'message';
        const data: string[] = [];
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
        }
        if (event === 'end') return;
        let body: unknown;
        try { body = data.length ? JSON.parse(data.join('\n')) : undefined; } catch { continue; } // a line this SDK does not know
        if (event === 'quote' && body) handlers.onQuote(body as Quote);
        else if (event === 'busy') handlers.onBusy?.((body as { retryAfter?: number } | undefined)?.retryAfter);
        else if (event === 'error') { const e = (body ?? {}) as { error?: { code?: string; message?: string }; code?: string; message?: string }; handlers.onError?.(e.error ?? e); }
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

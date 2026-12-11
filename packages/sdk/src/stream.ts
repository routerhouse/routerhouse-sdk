// The order stream: wss://api.routerhouse.xyz/v1/stream (RFC 6455). API keys only. The key is sent as the first
// message {"op":"auth","key":...} (it never goes in the URL), then subscriptions. Server messages: hello, ready,
// subscribed, event, error, pong. Limits (API): 5 streams per key, 100 subscriptions per stream, 10 messages a second.
import type { WebhookEventType } from './types.js';

/** The minimum of a WebSocket this module uses (the browser / Node 22 global, or the `ws` package). */
export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: (ev: { data?: unknown; code?: number; reason?: string }) => void): void;
}
export type WebSocketCtor = new (url: string) => WebSocketLike;

/** One event pushed by the stream: the webhook payload unchanged. */
export interface StreamEvent {
  id: string;
  type: WebhookEventType | 'order.submitted' | 'quote.expired' | (string & {});
  createdAt: string;
  data: Record<string, unknown>;
}

export type StreamSubscription = { orderId: string } | { taker: string } | { all: true };

export interface OrderStreamOptions {
  /** What to follow from the start: one order, one taker's orders, or every order of your key. More with subscribe(). */
  subscribe?: StreamSubscription | StreamSubscription[];
  onEvent(event: StreamEvent): void;
  /** Called once the key is accepted and the first subscriptions are sent. */
  onReady?(): void;
  /** An error message from the server ({ code, message }), or a socket error. */
  onError?(error: { code: string; message: string }): void;
  /** The stream closed (not reopened by this SDK: open a new one, then read orderState() for what you missed). */
  onClose?(info: { code?: number; reason?: string }): void;
  /** A ping every this many ms (default 30000, the API's rule). 0 = none. */
  pingMs?: number;
  WebSocket?: WebSocketCtor;
}

export interface OrderStream {
  subscribe(sub: StreamSubscription): void;
  unsubscribe(sub: StreamSubscription): void;
  close(): void;
}

export function openOrderStream(WS: WebSocketCtor, url: string, key: string, opts: OrderStreamOptions): OrderStream {
  const ws = new WS(url);
  const subs: StreamSubscription[] = opts.subscribe ? (Array.isArray(opts.subscribe) ? [...opts.subscribe] : [opts.subscribe]) : [];
  let ready = false;
  let ping: ReturnType<typeof setInterval> | undefined;
  const send = (m: Record<string, unknown>) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  ws.addEventListener('open', () => {
    send({ op: 'auth', key });
    const every = opts.pingMs ?? 30000;
    if (every > 0) ping = setInterval(() => send({ op: 'ping' }), every);
  });
  ws.addEventListener('message', (ev) => {
    let m: { type?: string; event?: StreamEvent; error?: { code?: string; message?: string }; code?: string; message?: string };
    try { m = JSON.parse(String(ev.data)); } catch { return; }
    if (m.type === 'ready' && !ready) {
      ready = true;
      for (const s of subs) send({ op: 'subscribe', ...s });
      opts.onReady?.();
    } else if (m.type === 'event' && m.event) {
      opts.onEvent(m.event);
    } else if (m.type === 'error') {
      const e = m.error ?? m;
      opts.onError?.({ code: String(e.code ?? 'STREAM_ERROR'), message: String(e.message ?? 'stream error') });
    }
  });
  ws.addEventListener('error', () => opts.onError?.({ code: 'NETWORK', message: 'order stream socket error' }));
  ws.addEventListener('close', (ev) => { if (ping) clearInterval(ping); opts.onClose?.({ code: ev.code, reason: ev.reason }); });
  return {
    subscribe(sub) { subs.push(sub); if (ready) send({ op: 'subscribe', ...sub }); },
    unsubscribe(sub) { send({ op: 'unsubscribe', ...sub }); },
    close() { if (ping) clearInterval(ping); ws.close(1000, 'client closed'); },
  };
}

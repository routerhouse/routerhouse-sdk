// Checks a RouterHouse webhook request. Header RouterHouse-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>.
// Uses WebCrypto, so it runs in Node 18+, Bun, Deno, Cloudflare Workers and other edge runtimes.
import type { WebhookEvent } from './types.js';

/** WebCrypto: the global one (browsers, Node 19+, Bun, Deno, workers), else Node's node:crypto webcrypto (Node 18). */
async function subtle(): Promise<SubtleCrypto> {
  const g = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (g) return g;
  const spec = 'node:crypto'; // a variable, so browser bundlers leave it alone
  const m = (await import(/* @vite-ignore */ /* webpackIgnore: true */ spec)) as { webcrypto: { subtle: SubtleCrypto } };
  return m.webcrypto.subtle;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Constant-time compare of two hex strings. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * True when `rawBody` (the exact bytes you received, as text) was signed by RouterHouse with your endpoint secret and
 * the timestamp is at most `toleranceS` seconds old (default 300). Refuse the request otherwise.
 * Keep the event ids you handled: retries and resends reuse the id.
 */
export async function verifyWebhookSignature(rawBody: string | Uint8Array, header: string | null | undefined, secret: string, opts: { toleranceS?: number; nowS?: number } = {}): Promise<boolean> {
  if (!header || !secret) return false;
  let t = NaN;
  const sigs: string[] = [];
  for (const kv of header.split(',')) {
    const i = kv.indexOf('=');
    if (i < 0) continue;
    const k = kv.slice(0, i).trim();
    const v = kv.slice(i + 1).trim();
    if (k === 't') t = /^\d{1,12}$/.test(v) ? Number(v) : NaN;
    else if (k === 'v1' && /^[0-9a-fA-F]{64}$/.test(v)) sigs.push(v.toLowerCase());
  }
  if (!Number.isInteger(t) || !sigs.length) return false;
  const now = opts.nowS ?? Math.floor(Date.now() / 1000);
  const tol = opts.toleranceS ?? 300;
  if (!(tol >= 0) || Math.abs(now - t) > tol) return false;
  const enc = new TextEncoder();
  const body = typeof rawBody === 'string' ? enc.encode(rawBody) : rawBody;
  const prefix = enc.encode(`${t}.`);
  const signed = new Uint8Array(prefix.length + body.length);
  signed.set(prefix, 0);
  signed.set(body, prefix.length);
  const sc = await subtle();
  const key = await sc.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = hex(await sc.sign('HMAC', key, signed));
  // compare against every v1 value (several during a secret rotation), each in constant time, no early exit
  let ok = false;
  for (const v of sigs) ok = same(mac, v) || ok;
  return ok;
}

/**
 * Checks a RouterHouse webhook request: `header` is the RouterHouse-Signature header
 * (`t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`), `rawBody` the exact bytes received (do not
 * re-serialise parsed JSON). False when the signature is wrong or the timestamp is more than `toleranceSec` (default
 * 300) seconds away from now: refuse the request then. Keep the event ids you handled: retries reuse the id.
 */
export function verifyWebhook(rawBody: string | Uint8Array, header: string | null | undefined, secret: string, opts: { toleranceSec?: number; nowSec?: number } = {}): Promise<boolean> {
  return verifyWebhookSignature(rawBody, header, secret, { toleranceS: opts.toleranceSec, nowS: opts.nowSec });
}

/** verifyWebhookSignature, then JSON.parse: returns the event, or null when the signature does not check out. */
export async function parseWebhook(rawBody: string | Uint8Array, header: string | null | undefined, secret: string, opts: { toleranceS?: number; nowS?: number } = {}): Promise<WebhookEvent | null> {
  if (!(await verifyWebhookSignature(rawBody, header, secret, opts))) return null;
  try { return JSON.parse(typeof rawBody === 'string' ? rawBody : new TextDecoder().decode(rawBody)) as WebhookEvent; } catch { return null; }
}

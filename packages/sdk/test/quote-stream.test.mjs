// GET /v1/quote/stream (Server-Sent Events): the same query as a quote, events passed on, refusals as typed errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RouterHouse, NATIVE, RouterHouseError, ERROR_CLASSES } from '../dist/index.js';
import { quoteStream } from '../dist/quote-stream.js';

const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const p = { chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: '1000000' };

/** A fetch that answers with an event stream cut into the given chunks. */
function sse(chunks, seen = []) {
  return async (u, init) => {
    seen.push({ url: String(u), headers: init?.headers ?? {} });
    const enc = new TextEncoder();
    const body = new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(enc.encode(x)); c.close(); } });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
}

test('quoteStream: same query as quote(), key in the header, quote / busy / error passed on, heartbeat skipped, end closes it', async () => {
  const seen = [];
  const quoteUrls = [];
  const plain = new RouterHouse({ fetch: async (u) => { quoteUrls.push(String(u)); return new Response('{}', { status: 200 }); } });
  await plain.quote(p);
  const chunks = [
    'event: quote\ndata: {"outAmount":"1"}\n\n: ping\n\nevent: bu', // an event split across two chunks
    'sy\ndata: {"retryAfter":2}\n\nevent: error\r\ndata: {"error":{"code":"NO_ROUTE","message":"no route"}}\r\n\r\n',
    'event: quote\ndata: {"outAmount":"2"}\n\nevent: end\ndata: {}\n\nevent: quote\ndata: {"outAmount":"3"}\n\n',
  ];
  const rh = new RouterHouse({ apiKey: 'k'.repeat(24), fetch: sse(chunks, seen) });
  const got = [];
  await quoteStream(rh, p, { onQuote: (q) => got.push(['quote', q.outAmount]), onBusy: (s) => got.push(['busy', s]), onError: (e) => got.push(['error', e.code]) });
  assert.deepEqual(got, [['quote', '1'], ['busy', 2], ['error', 'NO_ROUTE'], ['quote', '2']], 'nothing after end');
  assert.equal(seen[0].url, quoteUrls[0].replace('/v1/quote?', '/v1/quote/stream?'));
  assert.equal(seen[0].headers['x-api-key'], 'k'.repeat(24));
  assert.equal(seen[0].url.includes('k'.repeat(24)), false, 'the key is never in the URL');
});

test('quoteStream: STREAM_OFF and TOO_MANY_STREAMS reject with their error classes; only onQuote is required', async () => {
  const refuse = (status, code, headers = {}) => new RouterHouse({ fetch: async () => new Response(JSON.stringify({ error: { code, message: code } }), { status, headers }) });
  const off = await quoteStream(refuse(404, 'STREAM_OFF'), p, { onQuote() {} }).catch((e) => e);
  assert.ok(off instanceof RouterHouseError && off.code === 'STREAM_OFF' && off.status === 404);
  assert.ok(off instanceof ERROR_CLASSES.STREAM_OFF);
  const many = await quoteStream(refuse(429, 'TOO_MANY_STREAMS', { 'retry-after': '7' }), p, { onQuote() {} }).catch((e) => e);
  assert.ok(many instanceof ERROR_CLASSES.TOO_MANY_STREAMS && many.retryAfter === 7);
  const rh = new RouterHouse({ fetch: sse(['event: busy\ndata: {}\n\nevent: error\ndata: {}\n\n']) });
  await quoteStream(rh, p, { onQuote() { assert.fail('no quote was sent'); } });
});

test('ROUTER_PAUSED (swaps through outside venues paused on a chain) has an error class', () => {
  assert.ok(ERROR_CLASSES.ROUTER_PAUSED, 'ROUTER_PAUSED is mapped');
});

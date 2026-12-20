/**
 * The hosted RouterHouse MCP server (Streamable HTTP, stateless): POST /mcp. A fresh server per request, nothing kept
 * between calls, no session, no cookie. Read-only + unsigned orders only.
 *
 * Limits: the RouterHouse API's own (per caller IP without a key, the plan's with one). The hosted server passes the
 * caller's address to its API on the same machine as X-Real-IP, so every agent gets its own per-IP budget, exactly as
 * if it called api.routerhouse.xyz itself. A small per-address limiter on /mcp itself stops floods of protocol calls.
 * No IP address, key or request body is stored or logged: the limiter keys on HMAC(daily random salt, address).
 */
import http from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createRouterHouseMcp, NAME, VERSION, type RouterHouseMcpOptions } from './server.js';
import { TOOLS } from './tools.js';

export interface HttpOptions extends Omit<RouterHouseMcpOptions, 'apiKey' | 'apiHeaders'> {
  port?: number;
  host?: string;
  /** Read the caller's address from X-Real-IP (set it only behind a proxy that writes that header itself). */
  trustRealIp?: boolean;
  /** Pass the caller's address on to the API as X-Real-IP (only for an API on this machine that trusts it). */
  forwardIp?: boolean;
  /** Per-address limit on /mcp itself (requests per second, burst). */
  limit?: { rps: number; burst: number };
}

const MAX_BODY = 64_000;

class Limiter {
  private salt = randomBytes(32);
  private day = new Date().toISOString().slice(0, 10);
  private b = new Map<string, { t: number; at: number }>();
  constructor(private rps: number, private burst: number) {}
  take(addr: string): { ok: boolean; retryAfter: number } {
    const d = new Date().toISOString().slice(0, 10);
    if (d !== this.day) { this.day = d; this.salt = randomBytes(32); this.b.clear(); }
    const k = createHmac('sha256', this.salt).update(addr).digest('base64url').slice(0, 22);
    const now = Date.now() / 1000;
    const s = this.b.get(k) ?? { t: this.burst, at: now };
    s.t = Math.min(this.burst, s.t + (now - s.at) * this.rps); s.at = now;
    if (this.b.size > 50000) this.b.clear();
    if (s.t < 1) { this.b.set(k, s); return { ok: false, retryAfter: Math.max(1, Math.ceil((1 - s.t) / this.rps)) }; }
    s.t -= 1; this.b.set(k, s);
    return { ok: true, retryAfter: 0 };
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, authorization, x-api-key, mcp-protocol-version, mcp-session-id, last-event-id',
  'access-control-expose-headers': 'mcp-session-id, mcp-protocol-version, retry-after',
  'access-control-max-age': '600',
};

function keyOf(req: http.IncomingMessage): string | undefined {
  const a = req.headers['authorization'];
  if (typeof a === 'string' && /^Bearer\s+\S+$/i.test(a)) { const k = a.replace(/^Bearer\s+/i, '').trim(); if (k.length <= 200) return k; }
  const k = req.headers['x-api-key'];
  if (typeof k === 'string' && k.trim() && k.length <= 200) return k.trim();
  return undefined;
}

export function createHttpHandler(o: HttpOptions = {}) {
  const lim = new Limiter(o.limit?.rps ?? 10, o.limit?.burst ?? 40);
  const info = {
    name: NAME, version: VERSION, transport: 'streamable-http', endpoint: '/mcp', stateless: true,
    tools: TOOLS.map((t) => t.name), docs: 'https://docs.routerhouse.xyz/ai-agents/',
    note: 'Read-only: quotes, venues, status and UNSIGNED orders. Nothing is ever signed or sent. Add your Railhaus key as the X-API-Key header for your plan\'s limits.',
  };
  return async (req: http.IncomingMessage, res: http.ServerResponse) => {
    const send = (code: number, body: unknown, extra: Record<string, string> = {}) => {
      if (res.headersSent) return void res.end();
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS, ...extra }).end(JSON.stringify(body));
    };
    const url = new URL(req.url ?? '/', 'http://x');
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return void res.end(); }
    if (url.pathname === '/healthz') return send(200, { ok: true, service: 'routerhouse-mcp', version: VERSION, tools: TOOLS.length });
    if (url.pathname === '/' || url.pathname === '/.well-known/mcp.json') return send(200, info);
    if (url.pathname !== '/mcp') return send(404, { error: 'not found', ...info });
    if (req.method !== 'POST') {
      // stateless server: no GET stream, no sessions to delete
      return send(405, { jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed: POST JSON-RPC to /mcp (stateless server, no streams).' }, id: null }, { allow: 'POST, OPTIONS' });
    }
    const xr = req.headers['x-real-ip'];
    const addr = o.trustRealIp && typeof xr === 'string' && xr.trim() ? xr.trim().slice(0, 64) : req.socket.remoteAddress ?? 'unknown';
    const l = lim.take(addr);
    if (!l.ok) return send(429, { jsonrpc: '2.0', error: { code: -32000, message: 'Too many requests to the RouterHouse MCP server from this address.' }, id: null }, { 'retry-after': String(l.retryAfter) });

    let size = 0;
    const chunks: Buffer[] = [];
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > MAX_BODY) return send(413, { jsonrpc: '2.0', error: { code: -32000, message: 'Request too large.' }, id: null });
      chunks.push(c as Buffer);
    }
    let body: unknown;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {
      return send(400, { jsonrpc: '2.0', error: { code: -32700, message: 'Parse error' }, id: null });
    }
    const apiKey = keyOf(req);
    const server = createRouterHouseMcp({
      ...o,
      ...(apiKey ? { apiKey } : {}),
      ...(o.forwardIp && addr !== 'unknown' ? { apiHeaders: { 'x-real-ip': addr } } : {}),
    });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
    res.setHeader('cache-control', 'no-store');
    res.on('close', () => { void transport.close(); void server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch {
      send(500, { jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null });
    }
  };
}

export function serveHttp(o: HttpOptions = {}): http.Server {
  const s = http.createServer(createHttpHandler(o));
  s.keepAliveTimeout = 10_000;
  s.requestTimeout = 60_000;
  s.listen(o.port ?? 3333, o.host ?? '127.0.0.1', () => console.error(`${NAME} MCP ${VERSION}: streamable HTTP on http://${o.host ?? '127.0.0.1'}:${o.port ?? 3333}/mcp`));
  return s;
}

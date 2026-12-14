// Real-browser test of <routerhouse-token> against answers recorded from the live API on 2026-12-14 (test/fixtures:
// AERO on Base, DEEP on Solana). A local server plays api.routerhouse.xyz with those recorded bodies; the page runs under a
// strict Content-Security-Policy (no inline style or script besides one nonce): a violation fails. No wallet prompt is
// reached. SHOTS=<dir> writes screenshots. Needs playwright(-core), else skipped.
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

let chromium = null;
for (const id of ['playwright', 'playwright-core']) {
  try { chromium = createRequire(join(process.env.PW_FROM || process.cwd(), 'x.js'))(id).chromium; break; } catch { /* next */ }
}
const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), 'utf8'));
const AERO = fx('token-live-aero-base'); const DEEP = fx('token-live-deep-solana');
const DIST = new URL('../dist/token/', import.meta.url);
const RECIP = '0x1111111111111111111111111111111111111111';

export function server(opts = {}) {
  const seen = []; let tradeCalls = 0;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); seen.push(u.pathname + u.search);
    const j = (code, b) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'x-api-key' }); res.end(JSON.stringify(b)); };
    if (req.method === 'OPTIONS') return j(204, {});
    if (u.pathname.startsWith('/dist/')) { const f = new URL(u.pathname.slice(6), new URL('../', DIST)); if (!existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(readFileSync(f)); }
    if (opts.down && u.pathname.startsWith('/v1/')) return j(500, { error: { code: 'INTERNAL', message: 'down' } });
    if (u.pathname === '/v1/chains') return j(200, { chains: AERO.chains.map((c) => ({ ...c, family: c.chainId === 'solana' ? 'solana' : 'evm', nativeToken: 'ETH', status: 'live', venues: 8, outsideVenues: 6, fillRouter: { address: null } })) });
    const m = u.pathname.match(/^\/v1\/launchpad\/tokens\/(\w+)\/(\w+)(\/candles|\/trades)?$/);
    if (m) {
      const d = m[1] === 'solana' ? DEEP : AERO;
      if (opts.unknown) return j(404, { error: { code: 'TOKEN_NOT_FOUND', message: 'No token with that address was found on this chain.' } });
      if (opts.unread) return j(200, m[3] === '/candles' ? { candles: [], source: 'none' } : m[3] === '/trades' ? { trades: [] } : { ...d.token, markets: [], market: null, coverage: { state: 'curve-not-read', launchpad: 'Virtuals Protocol', requestUrl: 'https://docs.routerhouse.xyz/launchpad-adapters#request' } });
      if (m[3] === '/candles') return j(200, d.candles);
      if (m[3] === '/trades') {
        tradeCalls++;
        const t = d.trades; if (opts.live && tradeCalls > 1) { const x = { ...t.trades[0], id: 'live-1', time: Date.now(), side: 'buy', usd: 900, priceUsd: t.trades[0].priceUsd * 1.5 }; return j(200, { ...t, trades: [x, ...t.trades] }); }
        return j(200, t);
      }
      return j(200, d.token);
    }
    if (u.pathname.startsWith('/v1/safety/')) return j(200, AERO.safety);
    if (u.pathname === '/v1/quote' && u.searchParams.get('chainId') === 'solana') return j(200, fx('quote-live-deep-solana'));
    if (u.pathname === '/v1/quote') return j(404, { error: { code: 'NO_ROUTE', message: 'no route' } });
    const attrs = u.searchParams.get('attrs') || `chain="base" token="${AERO.address}"`;
    const base = `http://127.0.0.1:${srv.address().port}`;
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': `default-src 'none'; script-src 'self' 'nonce-t3st'; style-src 'none'; connect-src ${base}; img-src data: https:` });
    res.end(`<!doctype html><meta name=viewport content="width=device-width"><body>
<routerhouse-token ${attrs} base-url="${base}"></routerhouse-token>
<script nonce="t3st">window.csp = []; document.addEventListener('securitypolicyviolation', (e) => window.csp.push(e.violatedDirective + ' ' + e.blockedURI));</script>
<script type="module" src="/dist/token/routerhouse-token.js"></script>`);
  });
  return { srv, seen };
}

export { chromium, AERO, DEEP };

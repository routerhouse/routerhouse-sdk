// The recorded answers the demo pages are tested with (tools/fixtures/demos-api.json: recorded live answers, test only), as Playwright
// route handlers. Shared by demos-check.mjs (the real-browser check) and demo-previews.mjs (the card previews).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MARKS = join(root, 'examples/demo-kit/marks');
// routerhouse.xyz's chain and venue marks: the same bytes as examples/demo-kit/marks (served from there in this check)
export async function marks(route) {
  const p = new URL(route.request().url()).pathname; const m = p.match(/^\/(chains|marks\/venues)\/([a-z0-9-]+\.(svg|png))$/);
  if (!m) return route.abort('connectionrefused');
  try { return route.fulfill({ status: 200, contentType: m[3] === 'svg' ? 'image/svg+xml' : 'image/png', body: readFileSync(join(MARKS, m[1] === 'chains' ? 'chains' : 'venues', m[2])) }); } catch { return route.fulfill({ status: 404, body: '' }); }
}
const aero = JSON.parse(readFileSync(join(root, 'packages/widget/test/fixtures/token-live-aero-base.json'), 'utf8'));
const fx = JSON.parse(readFileSync(join(root, 'tools/fixtures/demos-api.json'), 'utf8'));
const { candles: CANDLES } = JSON.parse(readFileSync(join(root, 'tools/fixtures/demos-candles.json'), 'utf8'));
const QUOTE_DELAY = Number(process.env.DEMOS_QUOTE_DELAY_MS ?? 700);
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
// busy (2026-12-13): the first call of every path in a page is refused with 429 + Retry-After, as the keyless per-IP limit
// does under load; the page must wait it out (no "not reachable" banner, the data still arrives)
const busySeen = new WeakMap();
export async function api(route, mode) {
  if (mode === 'down') return route.abort('connectionrefused');
  const u = new URL(route.request().url()); const p = u.pathname; const q = u.searchParams;
  if (mode === 'busy') {
    const pg = route.request().frame()?.page(); const seen = busySeen.get(pg) ?? new Set(); busySeen.set(pg, seen);
    if (!seen.has(p)) { seen.add(p); return route.fulfill({ status: 429, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After', 'retry-after': '1' }, body: JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Rate limit reached (2/s).' } }) }); }
  }
  if (p === '/v1/chains') return json(route, 200, { chains: fx.chains });
  if (p === '/v1/quote' || p === '/v1/order') {
    if (QUOTE_DELAY) await new Promise((r) => setTimeout(r, QUOTE_DELAY)); // a real quote takes longer than the 500 ms a click excuses: a sheet that moves when it lands must fail here, before the swap
    const chain = q.get('chainId');
    if (chain === 'solana') return json(route, 200, { ...fx.solana, inputMint: q.get('inputMint'), outputMint: q.get('outputMint'), inAmount: q.get('amount'), ...(q.get('platformFeeBps') ? {} : { platformFee: null }), ...(p === '/v1/order' ? { transaction: 'AQID', lastValidBlockHeight: 1 } : {}) });
    const rec = fx.quotes[chain]; if (!rec) return json(route, 422, { error: { code: 'NO_ROUTE', message: 'No route for this pair and amount.' } });
    // integrator fees: open on 8453/56/4663 (the live API's integratorFees.open), refused elsewhere as the live API does
    const feeBps = Number(q.get('platformFeeBps'));
    if (feeBps > 0 && !['8453', '56', '4663'].includes(chain)) return json(route, 422, { error: { code: 'NOT_SUPPORTED_YET', message: `Integrator fees are not open on chain ${chain} yet: they need RouterHouse FillRouter v2 there.` } });
    const body = { ...rec, inputToken: q.get('inputToken'), outputToken: q.get('outputToken'), inAmount: q.get('amount'), ...(feeBps > 0 ? { platformFee: { supported: true, bps: feeBps, amount: '0', token: q.get('inputToken'), recipient: q.get('integrator') ?? q.get('feeRecipient'), note: 'The app fee (test fixture).' } } : {}) };
    return json(route, 200, p === '/v1/order' ? { ...body, taker: q.get('taker'), recipient: q.get('taker'), approvals: [], transaction: { chainId: Number(chain), to: rec.route.contract, data: '0x', value: '0' }, simulated: true, next: 'sign' } : body);
  }
  const tk = p.match(/^\/v1\/tokens\/([^/]+)\/([^/]+)$/); if (tk) { const rec = fx.tokens?.[`${tk[1]}:${tk[2].toLowerCase()}`]; return json(route, 200, rec ?? { chainId: Number(tk[1]), address: tk[2], symbol: 'TOKEN', decimals: 18, chart: { range: '24h', points: [], source: 'none', text: 'No price history yet.' } }); }
  // the Token box (examples/token-box): AERO on Base, the answers recorded from the live API on 2026-12-14 (widget test fixtures)
  const tb = p.match(/^\/v1\/launchpad\/tokens\/8453\/0x940181a94a35a4569e4529a3cdfb74e38fd98631(\/candles|\/trades)?$/i);
  if (tb) return json(route, 200, !tb[1] ? aero.token : tb[1] === '/candles' ? aero.candles : aero.trades);
  // the price history of the demo charts (terminal, swap, the widget pages): WETH on Base as the live API answered on 2026-12-27, with
  // the bucket times moved so that the newest one has just ended (the pages keep the last 24 hours). An unrecorded token gets the
  // API's own answer for a token it does not know.
  const cd = p.match(/^\/v1\/launchpad\/tokens\/([^/]+)\/([^/]+)\/candles$/);
  if (cd) { const rec = CANDLES[`${cd[1]}:${cd[2].toLowerCase()}`]; if (!rec) return json(route, 404, { error: { code: 'TOKEN_NOT_FOUND', message: 'No token with that address was found on this chain.' } }); const shift = Math.floor(Date.now() / 900e3) * 900 - 900 - rec.candles.at(-1)[0]; return json(route, 200, { ...rec, candles: rec.candles.map((c) => [c[0] + shift, ...c.slice(1)]) }); }
  if (/^\/v1\/safety\/8453\//.test(p)) return json(route, 200, aero.safety);
  // the Token chart reads a token's trades; an unrecorded token has none (the API's own empty answer)
  const lt = p.match(/^\/v1\/launchpad\/tokens\/([^/]+)\/([^/]+)\/trades$/); if (lt) return json(route, 200, fx.launchpadTrades?.[`${lt[1]}:${lt[2].toLowerCase()}`] ?? { chainId: Number(lt[1]) || lt[1], address: lt[2].toLowerCase(), trades: [] });
  // the footer's live strip (Blueprint): the public figures, recorded
  const pub = p.match(/^\/v1\/public\/(proof|improvement|routes)$/); if (pub) return json(route, 200, fx.public[pub[1]]);
  const v = p.match(/^\/v1\/chains\/([^/]+)\/venues$/); if (v) return json(route, 200, fx.venues[v[1]] ?? { venues: [] });
  return json(route, 404, { error: { code: 'NOT_FOUND', message: 'Not recorded in the test fixtures.' } });
}

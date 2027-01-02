// A stand-in RouterHouse for Solana: a local server that plays answers recorded from the live API (solana-answers.json) and a
// stand-in wallet that signs nothing. Tests and the surface check use them, so no test ever trades, needs a key or spends live credits.
import http from 'node:http';
import { readFileSync } from 'node:fs';

export const REC = JSON.parse(readFileSync(new URL('./solana-answers.json', import.meta.url), 'utf8'));
export const TAKER = REC.taker;
export const SIGNATURE = '5'.repeat(88);
/** The recorded order of this pair and amount (and fee), else null. */
export function orderFor(u) {
  const p = u.searchParams; const i = p.get('inputMint') ?? p.get('inputToken') ?? p.get('sellToken'); const o = p.get('outputMint') ?? p.get('outputToken') ?? p.get('buyToken'); const fee = Number(p.get('platformFeeBps') ?? 0);
  const hit = Object.entries(REC.orders).filter(([, x]) => x.inputMint === i && x.outputMint === o && x.inAmount === p.get('amount'));
  return hit.find(([, x]) => (x.platformFee?.feeBps ?? 0) === fee) ?? null;
}
/** opts.order(answer, url) / opts.quote(answer, url): change an answer, or return { status, body }. opts.simulation: the order's test run. opts.height(n): the block height. */
export function standIn(opts = {}) {
  const seen = []; let port = 0;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
      seen.push({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), body });
      const j = (code, b) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' }); res.end(JSON.stringify(b)); };
      if (req.method === 'OPTIONS') return j(204, {});
      const early = opts.first?.(u, req, res, j, body); if (early) return undefined;
      const P = u.pathname;
      if (P === '/v1/chains') return j(200, REC.chains);
      if (P === '/v1/chains/solana/venues/deep/markets') return j(200, REC.deep);
      if (P === '/v1/tokens/search') return j(200, { ...REC.search, results: /bonk/i.test(u.searchParams.get('q')) ? REC.search.results : [] });
      const t = P.match(/^\/v1\/tokens\/solana\/(\w+)$/); if (t) return known(t[1]) ? j(200, { ...REC.facts, ...known(t[1]), address: t[1] }) : j(404, { error: { code: 'TOKEN_NOT_FOUND', message: 'No token with that address was found.' } });
      if (P === '/v1/quote' || P === '/v1/order') {
        if (u.searchParams.get('chainId') !== 'solana') return j(404, { error: { code: 'NO_ROUTE', message: 'No route.' } });
        const hit = orderFor(u); if (!hit) return j(404, { error: { code: 'NO_ROUTE', message: 'No route for this pair and amount.' } });
        const a = JSON.parse(JSON.stringify(hit[1])); if (P === '/v1/quote') { delete a.transaction; delete a.funds; } else a.signWithinSeconds = 27;
        if (P === '/v1/order' && u.searchParams.get('simulate') === 'true') { a.simulated = true; a.simulation = opts.simulation ?? { status: 'passed', outAmount: a.outAmount, depositLamports: '0', reason: null, text: 'The swap was run on the newest state without sending it, and went through.' }; if (a.simulation.status === 'failed') { a.transaction = null; a.lastValidBlockHeight = null; a.signWithinSeconds = null; } }
        const c = (P === '/v1/quote' ? opts.quote : opts.order)?.(a, u) ?? a; return c.status && c.body ? j(c.status, c.body) : j(200, c);
      }
      if (P === '/v1/chains/solana/height') return j(200, { chainId: 'solana', blockHeight: opts.height?.(seen.filter((x) => x.path === P).length) ?? 464441000, slot: 1 });
      if (P.startsWith('/v1/status/')) return j(200, { chainId: 'solana', tx: P.slice(11), ...(opts.status?.(seen.filter((x) => x.path === P).length) ?? { status: 'success', confirmations: 1 }) });
      return j(404, { error: { code: 'NOT_FOUND', message: 'not recorded' } });
    });
  });
  return { seen, srv, start: () => new Promise((ok) => srv.listen(0, '127.0.0.1', () => { port = srv.address().port; ok(`http://127.0.0.1:${port}`); })), stop: () => new Promise((ok) => { srv.closeAllConnections?.(); srv.close(ok); }) };
}
function known(m) {
  const d = REC.deep.markets.find((x) => x.token?.mint === m)?.token; if (d) return { symbol: d.symbol, decimals: d.decimals, logo: null };
  return m === REC.search.results[0].address ? { symbol: 'BONK', decimals: 5, logo: null } : m === REC.facts.address ? {} : null;
}
/** Runs in the page before anything else: a Wallet Standard wallet that records what it is asked and signs nothing. window.wal = { asked, mode } */
export function standInWallet({ address, name = 'Stand-in Wallet', late = 0 }) {
  const mark = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#7C9BFF"/><path d="M6 9h12v7H6z" fill="#0F0E0B"/></svg>');
  const w = { version: '1.0.0', name, icon: mark, chains: ['solana:mainnet'], accounts: [], features: {} }; const st = (window.wal = window.wal ?? { asked: [], mode: 'ok', change: null });
  const account = { address, publicKey: new Uint8Array(32), chains: ['solana:mainnet'], features: ['solana:signAndSendTransaction'] };
  w.features = {
    'standard:connect': { version: '1.0.0', connect: async () => { if (st.mode === 'no-connect') throw Object.assign(new Error('User rejected the request.'), { code: 4001 }); w.accounts = [account]; return { accounts: w.accounts }; } },
    'standard:disconnect': { version: '1.0.0', disconnect: async () => { w.accounts = []; } },
    'standard:events': { version: '1.0.0', on: (_n, f) => { st.change = f; return () => { st.change = null; }; } },
    'solana:signAndSendTransaction': { version: '1.0.0', supportedTransactionVersions: ['legacy', 0], signAndSendTransaction: async (...q) => {
      for (const x of q) st.asked.push({ address: x.account.address, chain: x.chain, tx: btoa(String.fromCharCode(...x.transaction)), options: x.options });
      if (st.mode === 'decline') throw Object.assign(new Error('User rejected the request.'), { code: 4001 }); if (st.mode === 'lost') throw new Error('Transaction rejected'); if (st.mode === 'hold') await new Promise((r) => { st.go = r; });
      return q.map(() => ({ signature: new Uint8Array(64).fill(7) }));
    } },
  };
  const put = () => { const cb = (api) => api.register(w); window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: cb })); window.addEventListener('wallet-standard:app-ready', (e) => cb(e.detail)); };
  if (late) setTimeout(put, late); else put();
}

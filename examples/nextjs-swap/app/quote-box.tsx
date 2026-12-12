'use client';
import { useState } from 'react';

type Venue = { name: string; outAmount: string; netOutAmount?: string; chosen?: boolean };
type Q = { outAmount: string; minOutAmount: string; route: { venue: string }; venues: Venue[]; ranking?: { basis: string; text: string }; fairPrice?: { verdict: string; text: string }; safety?: { summary: string; summaryText?: string }; tradable?: boolean; tradableReason?: string | null; share: string };

const CHAINS = [
  { id: '8453', name: 'Base', label: '0.001 ETH', symbol: 'USDC', decimals: 6 },
  { id: '56', name: 'BNB Chain', label: '0.01 BNB', symbol: 'USDT', decimals: 18 },
  { id: '4663', name: 'Robinhood Chain', label: '0.001 ETH', symbol: 'USDG', decimals: 6 },
  { id: '99901', name: 'Kinetiq Elysium', label: '0.01 HYPE', symbol: 'USDC', decimals: 6 },
];
const net = (v: Venue) => BigInt(v.netOutAmount ?? v.outAmount);
// Each venue's own logo, the unchanged file RouterHouse serves (routerhouse.xyz/marks/venues, SOURCES.md there). A venue
// with no official file gets a plain ring, never a drawn logo.
const VENUE_MARKS: Array<[RegExp, string]> = [[/uniswap/i, 'uniswap.svg'], [/pancake/i, 'pancakeswap.svg'], [/aerodrome|slipstream/i, 'aerodrome.png'], [/ramses/i, 'ramses.png'], [/gully/i, 'gully-core.svg'], [/peddle/i, 'peddleswap.png'], [/elyspump/i, 'elyspump.svg'], [/deep/i, 'deep.png'], [/raydium/i, 'raydium.png'], [/meteora/i, 'meteora.svg']];
const venueMark = (name: string) => { const f = VENUE_MARKS.find(([re]) => re.test(name)); return f ? `https://routerhouse.xyz/marks/venues/${f[1]}` : null; };
function Mark({ name }: { name: string }) {
  const src = venueMark(name);
  return src ? <img src={src} alt="" width={20} height={20} referrerPolicy="no-referrer" /> : <span className="g" aria-hidden="true" />;
}

export function QuoteBox() {
  const [chain, setChain] = useState(CHAINS[0]);
  const [q, setQ] = useState<Q | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function run() {
    setErr(''); setQ(null); setBusy(true);
    try {
      const r = await fetch(`/api/quote?chainId=${chain.id}`);
      const j = await r.json();
      if (r.ok) setQ(j);
      else if (j.code === 'BUSY' || j.code === 'RATE_LIMITED') setErr(`RouterHouse is busy right now.${j.retryAfter ? ` Try again in ${Math.ceil(j.retryAfter)} s.` : ''}`);
      else setErr(`No quote: ${j.code ?? ''} ${j.error ?? ''}`);
    } catch { setErr('No quote: the server route did not answer.'); } finally { setBusy(false); }
  }
  const u = (raw: string | bigint) => (Number(raw) / 10 ** chain.decimals).toFixed(4);
  // The router ranks on netOutAmount (amount out minus that route's network fee): sort and show that figure.
  const rows = q ? [...q.venues].sort((a, b) => (net(b) > net(a) ? 1 : net(b) < net(a) ? -1 : 0)) : [];
  return (
    <section className="qb" aria-label="Quote box">
      <h2>Every route compared</h2>
      <label>Chain
        <select value={chain.id} onChange={(e) => { setChain(CHAINS.find((c) => c.id === e.target.value) ?? CHAINS[0]); setQ(null); setErr(''); }}>
          {CHAINS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <button onClick={run} disabled={busy}>{busy ? 'Asking…' : `Quote ${chain.label} → ${chain.symbol} on ${chain.name} (server route)`}</button>
      {err && <p role="alert">{err}</p>}
      {q && (<>
        <p className="big">{chain.label} → {u(q.outAmount)} {chain.symbol}</p>
        <p className="muted">via {q.route.venue}, at least {u(q.minOutAmount)} {chain.symbol}</p>
        <div className="vh"><span>{q.venues.length} routes compared</span><span>after network fee</span></div>
        <ul className="vt">{rows.map((v) => <li key={v.name} className={v.chosen ? 'on' : ''}><Mark name={v.name} /><span className="n">{v.name}</span><span className="a">{u(net(v))} {chain.symbol}</span>{v.chosen && <span className="t">picked</span>}</li>)}</ul>
        {q.ranking && <p className="muted">{q.ranking.text}</p>}
        {q.fairPrice && <p className="muted">Fair price: {q.fairPrice.verdict}. {q.fairPrice.text}</p>}
        {q.safety && <p className="muted">Checks: {q.safety.summary}. {q.safety.summaryText}</p>}
        {q.tradable === false && <p className="muted">No order can be built: {q.tradableReason}</p>}
        <p><a href={q.share} target="_blank" rel="noopener">Share card</a></p>
      </>)}
    </section>
  );
}

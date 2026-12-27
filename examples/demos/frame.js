// The demo page of the four widget examples (/html, /html-widget, /vite, /nextjs): the <routerhouse-swap> element
// itself on the left, and beside it what the same quote looks like through the API: the route, every venue after its
// network fee, the checks, a price line and the example's own source. "Open the example page as is" shows the
// example's unchanged page.
import { quote, findToken, chainOf, toUnits, fromUnits, toDemoError, api, isStable, tokensOf, pricePoints } from './demo-kit/core.js';
import { put, shell, h, icon, venueTable, checks, latest, skeleton, empty, srcTag, routeBeams, recentQuotes, includesPanel, codeBox } from './demo-kit/ui.js';
import { lineChart } from './demo-kit/chart.js';

const $ = (id) => document.getElementById(id);
const id = location.pathname.split('/').filter(Boolean).at(-1);
const app = shell({ id, chains: [8453], wallet: false });
document.title = `${app.demo.name} · RouterHouse demo`;
const w = $('w');
const sync = () => w.setAttribute('theme', document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); sync();
put($('feesum'), icon('info', 16), 'Router fee 0.15 % on venues outside Gully Core pools. The widget adds no demo fee (demo fee 0.10 % applies on Solana, in the Swap app demo).');
put($('asis'), icon('file'), 'Open the example page as is');
const chart = lineChart($('chart'), { label: 'Price', format: (v) => v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 2 : 6 }) });
const recent = recentQuotes(); $('recent').append(recent.el);
const inc = includesPanel(app.demo); put($('inc'), inc);
fetch('./source.txt').then((r) => (r.ok ? r.text() : null)).then((t) => { if (t) { const ref = inc.querySelector('.codebox'); ref.parentNode.insertBefore(codeBox(t.trim(), `examples/${app.demo.folder}/${app.demo.file}`), ref); } }).catch(() => {});

let px = null; let hist = null; let pairKey = '';
/** The pair the box shows, or null when this page does not know its chain or a coin: then nothing is drawn, never another pair. */
function pair() {
  const chain = chainOf(w.getAttribute('chain') ?? 8453); if (!chain) return null;
  const t = tokensOf(chain.id);
  const set = (a) => { const v = w.getAttribute(a); return v ? { v, t: findToken(chain.id, v) } : null; };
  const sell = set('sell'); const buy = set('buy'); if ((sell && !sell.t) || (buy && !buy.t)) return null;
  const tin = sell?.t ?? t[0]; const tout = buy?.t ?? t.find((x) => x.id !== tin.id);
  return { chain, tin, tout, amount: toUnits(w.getAttribute('amount') ?? '', tin.decimals) };
}
function paintChart(p) {
  const live = px?.all() ?? []; chart.set([...(hist?.pts ?? []), ...live], document.body.classList.contains('is-offline') ? 'No live price while the API is unreachable.' : 'The line starts with the next live quote.');
  $('chart-t').textContent = `${p.tin.symbol} in ${p.tout.symbol}`;
  $('chart-n').textContent = hist ? `${hist.text} Each live quote adds a point.` : `The price of each live quote in the last 24 hours, kept in this browser (${live.length} so far).`;
}
async function loadHistory(p, key) {
  if (!isStable(p.tout)) return;
  const base = p.tin.native ? tokensOf(p.chain.id).find((t) => t.symbol === 'W' + p.tin.symbol) : p.tin;
  try { const f = base ? await api(`/v1/tokens/${p.chain.id}/${base.id}`) : null; const pts = f?.chart?.points ?? []; if (key === pairKey && pts.length > 1) { hist = { pts, text: `${base.symbol} in US dollars, from the API's coin facts.` }; paintChart(p); } } catch { /* the live line still draws */ }
}
function idle(d) {
  put($('route-s'));
  put($('route'), empty(d ? 'alert' : 'route', d ? (d.offline ? 'API not reachable' : 'No quote') : 'Route', d ? d.message : 'Type an amount in the widget to see the route.'));
  put($('venues'), empty('layers', 'Venues compared', 'Every route RouterHouse scores shows here, after its network fee.'));
  put($('checks'), empty('shield', 'Checks', 'The fair-price verdict and the token checks show with the quote.'));
}
let shown = false;
const run = latest(async (signal) => {
  const p = pair();
  if (!p) { pairKey = ''; px = null; hist = null; shown = false; chart.set([], 'This page has no price for the chain or coin in the box.'); $('chart-t').textContent = 'Price'; $('chart-n').textContent = ''; return idle(); }
  const key = `${p.chain.id}:${p.tin.id}>${p.tout.id}`;
  if (key !== pairKey) { pairKey = key; px = pricePoints(`${p.chain.id}:${p.tin.symbol}>${p.tout.symbol}`); hist = null; shown = false; paintChart(p); loadHistory(p, key); }
  if (!p.amount || !p.tout) return idle();
  if (!shown) { put($('route'), h('div', { class: 'pb' }, skeleton(3, 'tall'))); put($('venues'), h('div', { class: 'pb' }, skeleton(5))); put($('checks'), skeleton(3)); }
  try {
    const q = await quote({ chainId: p.chain.id, tin: p.tin, tout: p.tout, amount: p.amount, signal });
    if (signal.aborted) return;
    shown = true; app.apiDown(Boolean(q.recorded));
    put($('route-s'), srcTag(q)); put($('route'), routeBeams(q)); put($('venues'), venueTable(q)); put($('checks'), h('h3', {}, 'Checks'), checks(q));
    recent.keep(q);
    if (!q.recorded) { px.add(Number(fromUnits(q.outAmount, q.tout.decimals)) / Number(fromUnits(q.inAmount, q.tin.decimals))); paintChart(p); }
  } catch (e) { if (signal.aborted) return; const d = toDemoError(e); shown = false; if (d.offline) app.apiDown(true); idle(d); }
});
let t; const ask = () => { clearTimeout(t); t = setTimeout(run, 450); };
new MutationObserver(ask).observe(w, { attributes: true, attributeFilter: ['chain', 'sell', 'buy', 'amount'] });
setInterval(() => { if (!document.hidden) run(); }, 20000);
run();

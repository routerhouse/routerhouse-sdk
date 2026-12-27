// The demo page of the four widget examples (/html, /html-widget, /vite, /nextjs): the <routerhouse-swap> element
// itself on the left, and beside it what the same quote looks like through the API: the route, every venue after its
// network fee, the checks, a price line and the example's own source. "Open the example page as is" shows the
// example's unchanged page.
import { quote, findToken, chainOf, toUnits, toDemoError, isStable, tokensOf, pricePoints, candlesOf, marketPrice } from './demo-kit/core.js';
import { put, shell, h, icon, venueTable, checks, latest, skeleton, empty, srcTag, routeBeams, recentQuotes, includesPanel, codeBox } from './demo-kit/ui.js';
import { lineChart } from './demo-kit/chart.js';
import { priceSeries } from './demo-kit/series.js';

const $ = (id) => document.getElementById(id);
const id = location.pathname.split('/').filter(Boolean).at(-1);
const app = shell({ id, chains: [8453], wallet: false });
document.title = `${app.demo.name} · RouterHouse demo`;
const w = $('w');
const sync = () => w.setAttribute('theme', document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); sync();
put($('feesum'), icon('info', 16), 'Router fee 0.15 % on venues outside Gully Core pools. The widget adds no demo fee.');
put($('asis'), icon('file'), 'Open the example page as is');
const chart = lineChart($('chart'), { label: 'Price', format: (v) => v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 2 : 6 }) });
const recent = recentQuotes(); $('recent').append(recent.el);
const inc = includesPanel(app.demo); put($('inc'), inc);
fetch('./source.txt').then((r) => (r.ok ? r.text() : null)).then((t) => { if (t) { const ref = inc.querySelector('.codebox'); ref.parentNode.insertBefore(codeBox(t.trim(), `examples/${app.demo.folder}/${app.demo.file}`), ref); } }).catch(() => {});

let px = null; let hist = null; let pairKey = '';
function pair() {
  const chain = chainOf(Number(w.getAttribute('chain') ?? 8453)) ?? chainOf(8453);
  const t = tokensOf(chain.id);
  const tin = findToken(chain.id, w.getAttribute('sell') ?? '') ?? t[0];
  const tout = findToken(chain.id, w.getAttribute('buy') ?? '') ?? t.find((x) => x.id !== tin.id);
  return { chain, tin, tout, amount: toUnits(w.getAttribute('amount') ?? '', tin.decimals) };
}
// the API's candles of the token (a dollar pair), then one point per live quote; no line from fewer than 10 points and none
// across a hole in the data (demo-kit/series.js)
const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const chartNote = (s) => (!s.ready ? 'One price with each live quote. The line starts at 10.' : s.historyTo ? `Last 24 h in US dollars. Trades to ${clock(s.historyTo)}, then live quotes.` : `Live quotes since ${clock(s.from)}.`);
function paintChart(p) {
  const s = priceSeries(hist, px?.all() ?? []); const off = document.body.classList.contains('is-offline');
  chart.set(s.points, off && !s.ready ? 'API not reachable' : null);
  $('chart-t').textContent = `${p.tin.symbol} in ${p.tout.symbol}`;
  $('chart-n').textContent = off && !s.ready ? ' ' : chartNote(s);
}
async function loadHistory(p, key) {
  if (!isStable(p.tout)) return;
  try { const c = await candlesOf(p.chain.id, p.tin); if (key === pairKey && c) { hist = c; paintChart(p); } } catch { /* the live line still draws */ }
}
function idle(d) {
  put($('route-s'));
  put($('route'), empty(d ? 'alert' : 'route', d ? (d.offline ? 'API not reachable' : 'No quote') : 'Route', d ? d.message : 'Type an amount in the widget to see the route.'));
  put($('venues'), empty('layers', 'Venues compared', 'Every route RouterHouse scores shows here, after its network fee.'));
  put($('checks'), empty('shield', 'Checks', 'The fair-price verdict and the token checks show with the quote.'));
}
let shown = false;
const run = latest(async (signal) => {
  const p = pair(); const key = `${p.chain.id}:${p.tin.id}>${p.tout.id}`;
  if (key !== pairKey) { pairKey = key; px = pricePoints(`${p.chain.id}:${p.tin.symbol}>${p.tout.symbol}:m`); hist = null; shown = false; paintChart(p); loadHistory(p, key); }
  if (!p.amount || !p.tout) return idle();
  if (!shown) { put($('route'), h('div', { class: 'pb' }, skeleton(3, 'tall'))); put($('venues'), h('div', { class: 'pb' }, skeleton(5))); put($('checks'), skeleton(3)); }
  try {
    const q = await quote({ chainId: p.chain.id, tin: p.tin, tout: p.tout, amount: p.amount, signal });
    if (signal.aborted) return;
    shown = true; app.apiDown(Boolean(q.recorded));
    put($('route-s'), srcTag(q)); put($('route'), routeBeams(q)); put($('venues'), venueTable(q)); put($('checks'), h('h3', {}, 'Checks'), checks(q));
    recent.keep(q);
    if (!q.recorded) { px.add(marketPrice(q)); paintChart(p); }
  } catch (e) { if (signal.aborted) return; const d = toDemoError(e); shown = false; if (d.offline) app.apiDown(true); idle(d); }
});
let t; const ask = () => { clearTimeout(t); t = setTimeout(run, 450); };
new MutationObserver(ask).observe(w, { attributes: true, attributeFilter: ['chain', 'sell', 'buy', 'amount'] });
setInterval(() => { if (!document.hidden) run(); }, 20000);
run();

// Trading terminal: a price chart and a Trade / Route / Orders drawer on the RouterHouse Order API.
// The chart is one line from two real sources: the last 24 hours of the API's own candles for the coin (built from the
// trades it reads), then the price of each live quote since the page opened (one every 10 s). It draws no line from fewer
// than 10 points and no line across a hole in the data: it says "Collecting prices" instead (demo-kit/series.js).
// Orders are the swaps you sent from this tab, with the state the chain reports. Every figure on this page comes from the API or the chain.
import { quote, tokensOf, toUnits, fmt, toDemoError, isStable, txUrl, pricePoints, candlesOf, marketPrice } from '../demo-kit/core.js';
import { put, shell, h, tokenMark, venueTable, venueName, checks, feeLines, review, latest, onChain, empty, tag, sentSwaps, onSent, srcTag, recordedNote, routeBeams } from '../demo-kit/ui.js';
import { lineChart } from '../demo-kit/chart.js';
import { priceSeries, changeOf } from '../demo-kit/series.js';

const $ = (id) => document.getElementById(id);
const app = shell({ id: 'terminal' });
const usd = (v) => '$' + v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 2 : v >= 1 ? 4 : 6 });
const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const chart = lineChart($('chart'), { label: 'Price in US dollars', format: usd });
const st = { base: null, usd: null, side: 'buy', q: null, px: null, candles: null, hist: 'reading', rec: null };

// ---- pair per chain: the chain's coin against its dollar stablecoin ----
function setPair(chain) {
  const t = tokensOf(chain.id);
  // ":m" = market prices (the router fee put back, core.marketPrice): never mixed with the points older versions kept
  st.base = t[0]; st.usd = t.find(isStable) ?? t[1]; st.q = null; st.px = pricePoints(`${chain.id}:${st.base.symbol}/${st.usd.symbol}:m`); st.candles = null; st.hist = 'reading'; st.rec = null;
  $('pair').textContent = `${st.base.symbol} / ${st.usd.symbol} · ${chain.name}`; $('price').textContent = ' '; put($('chg'), );
  for (const id of ['s-venue', 's-n', 's-lo', 's-hi']) $(id).textContent = ' ';
  $('amt').value = st.side === 'buy' ? '25' : (chain.family === 'solana' ? '0.1' : '0.01');
  paintSide(); paintChart(); tick(); setTimeout(tick, 3000); ask(); loadHistory(chain);
}
function paintSide() {
  const [tin, tout] = st.side === 'buy' ? [st.usd, st.base] : [st.base, st.usd];
  put($('tin'), tokenMark(tin, 24), tin.symbol); put($('tout'), tokenMark(tout, 24), tout.symbol);
  $('buy').classList.toggle('on', st.side === 'buy'); $('sell').classList.toggle('on', st.side === 'sell');
  $('go').textContent = `Review ${st.side === 'buy' ? 'buy' : 'sell'} in wallet`;
}
const pairOf = () => (st.side === 'buy' ? [st.usd, st.base] : [st.base, st.usd]);

// ---- the live price: one small quote every 10 s ----
let ticking = false;
async function tick() {
  if (ticking || document.hidden) return; ticking = true;
  const chain = app.chain(); const base = st.base;
  try {
    const unit = chain.family === 'solana' ? '0.1' : chain.id === 99901 ? '1' : '0.05';
    const q = await quote({ chainId: chain.id, tin: st.base, tout: st.usd, amount: toUnits(unit, st.base.decimals) });
    if (base !== st.base) return;
    app.apiDown(Boolean(q.recorded));
    const p = marketPrice(q);
    if (!q.recorded) st.px.add(p);
    st.rec = q.recorded ? q : null;
    $('price').textContent = usd(p);
    put($('s-venue'), q.chosen ? venueName(q.chosen, 16) : 'RouterHouse'); $('s-n').textContent = q.family === 'solana' ? `${q.legs.length} step route` : String(q.venues.length);
    paintChart();
  } catch (e) {
    const d = toDemoError(e); if (d.offline) app.apiDown(true);
    if (!st.px.all().length) { $('price').textContent = 'No price'; put($('chg'), tag('warn', d.offline ? 'API not reachable' : 'No quote')); }
  } finally { ticking = false; }
}
setInterval(tick, 10000);
async function loadHistory(chain) {
  const base = st.base;
  try { const c = await candlesOf(chain.id, base); if (base !== st.base) return; st.candles = c; st.hist = c ? 'ok' : 'none'; }
  catch { if (base !== st.base) return; st.hist = 'none'; }
  paintChart();
}
function paintChart() {
  const s = priceSeries(st.candles, st.px?.all() ?? []); const off = document.body.classList.contains('is-offline');
  chart.set(s.points, off && !s.ready ? 'API not reachable' : null);
  $('cnote').textContent = !s.ready ? (off ? ' ' : 'One price every 10 s. The line starts at 10.') : s.historyTo ? `Last 24 h. Trades to ${clock(s.historyTo)}, then live quotes.` : `Live quotes since ${clock(s.from)}.`;
  const c = changeOf(s); const day = c && c.spanMs >= 23 * 3600e3;
  put($('chg'), st.rec ? srcTag(st.rec) : c && Math.abs(c.pct) >= 0.005 ? h('span', { class: `chip ${c.pct >= 0 ? 'up' : 'down'}` }, `${c.pct >= 0 ? '+' : ''}${c.pct.toFixed(2)} % ${day ? '· 24 h' : `since ${clock(c.from)}`}`) : st.px?.all().length ? tag('live', 'Live') : null);
  // the range comes from the candles' own lows and highs; with no history the tiles say so
  const has = st.hist === 'ok' && s.low !== null; const since = has && s.historyTo - s.from < 20 * 3600e3 ? ` since ${clock(s.from)}` : '';
  $('s-lo-l').textContent = since ? `Low${since}` : '24 h low'; $('s-hi-l').textContent = since ? `High${since}` : '24 h high';
  $('s-lo').textContent = has ? usd(s.low) : st.hist === 'reading' ? ' ' : 'No history yet'; $('s-hi').textContent = has ? usd(s.high) : st.hist === 'reading' ? ' ' : 'No history yet';
}

// ---- trade ----
const run = latest(async (signal) => {
  const chain = app.chain(); const [tin, tout] = pairOf(); const amount = toUnits($('amt').value, tin.decimals);
  const idle = (text) => { st.q = null; $('out').textContent = '0'; $('hint').textContent = text; put($('fees'), ); $('go').disabled = true; paintRoute(); };
  if (!amount) return idle($('amt').value.trim() ? 'That is not an amount.' : 'Type an amount.');
  $('hint').textContent = 'Asking every venue…'; $('go').disabled = true;
  try {
    const q = await quote({ chainId: chain.id, tin, tout, amount, signal });
    if (signal.aborted) return;
    st.q = q; $('out').textContent = fmt(q.outAmount, tout.decimals);
    put($('hint'), srcTag(q), q.recorded ? ` ${recordedNote(q)}` : ` · at least ${fmt(q.minOut, tout.decimals)} ${tout.symbol}`);
    put($('fees'), feeLines(q)); $('go').disabled = !q.tradable; paintRoute();
  } catch (e) { if (signal.aborted) return; const d = toDemoError(e); if (d.offline) app.apiDown(true); idle(d.message); }
});
const ask = () => run();
$('amt').addEventListener('input', ask);
for (const s of ['buy', 'sell']) $(s).addEventListener('click', () => { if (st.side === s) return; st.side = s; $('amt').value = s === 'buy' ? '25' : (app.chain().family === 'solana' ? '0.1' : '0.01'); paintSide(); ask(); });
$('go').addEventListener('click', () => { const chain = app.chain(); const [tin, tout] = pairOf(); const amount = toUnits($('amt').value, tin.decimals); if (amount) review(() => quote({ chainId: chain.id, tin, tout, amount })); });
setInterval(() => { if (st.q && !document.hidden && !document.querySelector('dialog[open]')) ask(); }, 20000);

// ---- drawer tabs ----
const TABS = ['trade', 'route', 'orders'];
function tab(name) { for (const t of TABS) { $('t-' + t).classList.toggle('on', t === name); $('t-' + t).setAttribute('aria-selected', t === name); $('p-' + t).hidden = t !== name; } }
for (const t of TABS) $('t-' + t).addEventListener('click', () => tab(t));
function paintRoute() {
  put($('p-route'), ...(st.q ? [h('div', { class: 'panel' }, routeBeams(st.q)), h('div', { class: 'panel' }, venueTable(st.q)), h('h3', {}, 'Checks'), checks(st.q)] : [empty('route', 'Route', 'Type an amount on the Trade tab. The route and every venue compared show here.')]));
}
function paintOrders() {
  const list = sentSwaps();
  $('t-orders').textContent = list.length ? `Orders (${list.length})` : 'Orders';
  put($('p-orders'), list.length ? h('ul', { class: 'orders' }, list.map((o) => h('li', {}, h('div', { class: 'row' }, h('b', {}, `${fmt(o.inAmount, o.tin.decimals)} ${o.tin.symbol} to ${o.tout.symbol}`), tag(o.status === 'success' ? 'ok' : o.status === 'sent' || o.status === 'pending' ? 'warn' : 'bad', o.status === 'success' ? 'Done' : o.status === 'sent' || o.status === 'pending' ? 'Sent' : 'Failed')), h('div', { class: 'row muted' }, h('span', {}, `${o.chain.name} · ${new Date(o.at).toLocaleTimeString('en-GB')}`), h('a', { href: txUrl(o.chain, o.hash), target: '_blank', rel: 'noopener' }, 'Explorer')))))
    : empty('clock', 'No orders yet', 'Swaps you send from this tab show here with their on-chain state. The list is not stored: it ends when you close the tab.'));
}
onSent(paintOrders); paintOrders(); paintRoute();
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
onChain(setPair);
setPair(app.chain());

// Swap app: a whole swap page on the RouterHouse Order API.
// What it shows: a live quote while you type, the route as a picture, every venue compared after its network fee, the
// fair-price verdict and the token checks, the fees, a price chart, then a review sheet; the visitor's own wallet
// signs (EVM: EIP-6963, Solana: Wallet Standard). When the API cannot be reached the page says so and shows the last
// recorded quote of the pair, labelled Recorded; nothing can be signed from it.
import { quote, tokensOf, toUnits, fromUnits, fmt, toDemoError, usdSides, usd, isStable, pricePoints, candlesOf, marketPrice } from '../demo-kit/core.js';
import { put, shell, h, icon, tokenMark, tokenSheet, venueTable, checks, feeLines, review, latest, onChain, skeleton, empty, srcTag, recordedNote, routeBeams, recentQuotes, includesPanel } from '../demo-kit/ui.js';
import { balanceOf, onWallets } from '../demo-kit/wallet.js';
import { lineChart } from '../demo-kit/chart.js';
import { priceSeries } from '../demo-kit/series.js';

const $ = (id) => document.getElementById(id);
const app = shell({ id: 'swap' });
$('flip').append(icon('flip', 18));
const st = { tin: null, tout: null, q: null, bal: null, px: null, hist: null };
const chart = lineChart($('chart'), { label: 'Price', format: (v) => v.toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 2 : 6 }) });
const recent = recentQuotes(); $('recent').append(recent.el);
put($('inc'), includesPanel(app.demo, { label: 'The quote, in the SDK', code: `// the hosted, version-pinned build: nothing to install\nimport { RouterHouse } from 'https://routerhouse.xyz/sdk/0.1.0/routerhouse-sdk.mjs';\n\nconst rh = new RouterHouse();\nconst q = await rh.quote({\n  chainId: 8453,\n  inputToken: '0x0000000000000000000000000000000000000000', // ETH\n  outputToken: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', // USDC\n  amount: 100000000000000000n,                              // 0.1 ETH\n});\nq.venues;     // every route scored, ranked by what you get after its network fee\nq.fairPrice;  // the verdict against an independent price\nq.safety;     // the token checks` }));

function setPair(chain) { const t = tokensOf(chain.id); st.tin = t[0]; st.tout = t.find(isStable) ?? t[1]; $('amt').value = chain.id === 99901 ? '1' : '0.1'; pairChanged(); }
function pairChanged() { st.q = null; st.px = pricePoints(`${app.chain().id}:${st.tin.symbol}>${st.tout.symbol}:m`); st.hist = null; paintTokens(); paintChart(); loadHistory(); loadBalance(); ask(); }
function paintTokens() {
  put($('tin'), tokenMark(st.tin, 24), st.tin.symbol, icon('down', 14));
  put($('tout'), tokenMark(st.tout, 24), st.tout.symbol, icon('down', 14));
  $('chart-t').textContent = `${st.tin.symbol} in ${st.tout.symbol}`;
}

// ---- balance and Max (EVM wallets; a Solana wallet shows its own balance) ----
async function loadBalance() {
  const chain = app.chain(); const tin = st.tin; st.bal = null; put($('bal'));
  const b = await balanceOf(chain, tin); if (tin !== st.tin) return;
  if (b === null) return;
  st.bal = b;
  const spend = tin.native ? (b > 2n * 10n ** 15n ? b - 2n * 10n ** 15n : 0n) : b; // a native coin keeps a little for the network fee
  put($('bal'), `Balance ${fmt(b, tin.decimals)} `, h('button', { class: 'maxb', type: 'button', onclick: () => { $('amt').value = fromUnits(spend, tin.decimals); ask(); } }, 'Max'));
}
onWallets(loadBalance);

// ---- price chart: the API's candles of the token (a dollar pair), then one point per live quote; no line from fewer than
// 10 points and none across a hole in the data (demo-kit/series.js) ----
const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const chartNote = (s) => (!s.ready ? 'One price with each live quote. The line starts at 10.' : s.historyTo ? `Last 24 h in US dollars. Trades to ${clock(s.historyTo)}, then live quotes.` : `Live quotes since ${clock(s.from)}.`);
async function loadHistory() {
  const chain = app.chain(); const tin = st.tin; const tout = st.tout;
  if (!isStable(tout)) return; // the candles are in US dollars: they are this pair's price only against a dollar stablecoin
  try { const c = await candlesOf(chain.id, tin); if (tin !== st.tin || tout !== st.tout) return; if (c) { st.hist = c; paintChart(); } } catch { /* the live line still draws */ }
}
function paintChart() {
  const s = priceSeries(st.hist, st.px?.all() ?? []); const off = document.body.classList.contains('is-offline');
  chart.set(s.points, off && !s.ready ? 'API not reachable' : null);
  $('chart-n').textContent = off && !s.ready ? ' ' : chartNote(s);
}

function idle(text, d) {
  $('out').textContent = '0'; $('hint').textContent = text; put($('sum')); put($('usd-in')); put($('usd-out')); $('go').disabled = true; put($('route-s'));
  put($('route'), empty(d ? 'alert' : 'route', d ? (d.offline ? 'API not reachable' : 'No quote') : 'Route', d ? d.message : 'Type an amount to see the route.'));
  put($('venues'), empty('layers', 'Venues compared', 'Every route RouterHouse scores shows here, after its network fee.'));
  put($('checks'), empty('shield', 'Checks', 'The fair-price verdict and the token checks show with the quote.'));
}
const run = latest(async (signal) => {
  const chain = app.chain(); const amount = toUnits($('amt').value, st.tin.decimals);
  if (!amount) return idle($('amt').value.trim() ? 'That is not an amount.' : 'Type an amount.');
  if (!st.q) { $('hint').textContent = 'Asking every venue…'; put($('route'), h('div', { class: 'pb' }, skeleton(3, 'tall'))); put($('venues'), h('div', { class: 'pb' }, skeleton(5))); put($('checks'), skeleton(3)); }
  $('go').disabled = true;
  try {
    const q = await quote({ chainId: chain.id, tin: st.tin, tout: st.tout, amount, signal });
    if (signal.aborted) return;
    st.q = q; app.apiDown(Boolean(q.recorded));
    $('out').textContent = fmt(q.outAmount, q.tout.decimals);
    const u = usdSides(q); put($('usd-in'), u ? `about ${usd(u.pay)}` : null); put($('usd-out'), u ? `about ${usd(u.get)}` : null);
    put($('hint'), srcTag(q, q.recorded ? '' : ` · ${q.ms} ms`), q.recorded ? ` ${recordedNote(q)}` : ` · at least ${fmt(q.minOut, q.tout.decimals)} ${q.tout.symbol}`);
    put($('sum'), feeLines(q));
    put($('route-s'), srcTag(q)); put($('route'), routeBeams(q));
    put($('venues'), venueTable(q));
    put($('checks'), h('h3', {}, 'Checks'), checks(q));
    $('go').disabled = !q.tradable; recent.keep(q);
    if (!q.recorded) { st.px.add(marketPrice(q)); paintChart(); }
  } catch (e) {
    if (signal.aborted) return;
    const d = toDemoError(e); st.q = null; if (d.offline) app.apiDown(true);
    idle(d.message, d);
  }
});
const ask = () => run();
setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) ask(); }, 20000);

$('amt').addEventListener('input', ask);
$('flip').addEventListener('click', () => { [st.tin, st.tout] = [st.tout, st.tin]; pairChanged(); });
$('tin').addEventListener('click', async () => { const t = await tokenSheet(app.chain(), { exclude: st.tout }); if (t) { st.tin = t; pairChanged(); } });
$('tout').addEventListener('click', async () => { const t = await tokenSheet(app.chain(), { exclude: st.tin }); if (t) { st.tout = t; pairChanged(); } });
$('go').addEventListener('click', () => {
  const amount = toUnits($('amt').value, st.tin.decimals); if (!amount) return;
  const chain = app.chain(); const { tin, tout } = st;
  review(() => quote({ chainId: chain.id, tin, tout, amount }));
});
onChain(setPair);
setPair(app.chain());

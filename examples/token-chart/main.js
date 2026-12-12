// Token chart + swap: one token's live "Route tape" chart (every trade at the venue it filled at) with a Trade / Route / Orders
// drawer beside it, on the RouterHouse Order API. ?chain=<id>&token=<address> picks the token (default: AERO on Base).
// The chart reads the API's launchpad trades (new ones every 15 s); the drawer quotes, compares every venue after its network
// fee, shows the fees (RouterHouse's router fee and this demo's own integrator fee from ../demo-kit/fees.json) and opens the swap
// in your own wallet. Every figure comes from the API or the chain.
import { quote, tokensOf, toUnits, fromUnits, fmt, pct, toDemoError, isStable, txUrl, tokenByAddress, chainOf } from '../demo-kit/core.js';
import { put, shell, h, tokenMark, venueTable, checks, feeLines, review, latest, onChain, tag, sentSwaps, onSent, srcTag, recordedNote, routeBeams, empty } from '../demo-kit/ui.js';
import { routeTape, price } from '../demo-kit/route-tape.js';

const $ = (id) => document.getElementById(id);
const app = shell({ id: 'token-chart' });
const Q = new URLSearchParams(location.search);
const SLUG = { 8453: 'base', 56: 'bnb', 4663: 'robinhood', 99901: 'elysium', 6714: 'anubis' };
const DEFAULT = { 8453: '0x940181a94A35A4569E4529A3CDfB74e38FD98631' };
const st = { base: null, usd: null, side: 'buy', q: null, tape: null };

async function setPair(chain) {
  st.tape?.stop(); st.q = null;
  const list = tokensOf(chain.id); st.usd = list.find(isStable) ?? list[1];
  const want = Q.get('token') && String(chainOf(Q.get('chain'))?.id) === String(chain.id) ? Q.get('token') : DEFAULT[chain.id];
  st.base = (want && (await tokenByAddress(chain.id, want).catch(() => null))) || list.find((t) => !t.native && !isStable(t)) || list[0];
  $('pair').textContent = `${st.base.symbol} / ${st.usd.symbol} · ${chain.name}`; $('price').textContent = ' ';
  const addr = st.base.native ? list.find((t) => /^W/.test(t.symbol) && t.symbol.slice(1) === st.base.symbol)?.id : st.base.id;
  $('page').href = SLUG[chain.id] && addr ? `https://app.routerhouse.xyz/token/${SLUG[chain.id]}/${String(addr).toLowerCase()}/` : 'https://app.routerhouse.xyz/';
  st.tape = routeTape($('chart'), { chain: chain.family === 'solana' ? 'solana' : chain.id, address: addr || st.base.id, onState: (s) => {
    $('live').dataset.on = s.live ? '1' : '0'; $('livet').textContent = s.live ? `Live · ${new Date(s.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'Reconnecting';
  } });
  $('amt').value = '25'; paintSide(); ask(); tick();
}
function paintSide() {
  const [tin, tout] = st.side === 'buy' ? [st.usd, st.base] : [st.base, st.usd];
  put($('tin'), tokenMark(tin, 24), tin.symbol); put($('tout'), tokenMark(tout, 24), tout.symbol);
  $('buy').classList.toggle('on', st.side === 'buy'); $('sell').classList.toggle('on', st.side === 'sell');
  $('go').textContent = `Review ${st.side === 'buy' ? 'buy' : 'sell'} in wallet`;
}
const pairOf = () => (st.side === 'buy' ? [st.usd, st.base] : [st.base, st.usd]);

// the header price: a small live sell quote of the token for the stablecoin every 15 s
let ticking = false;
async function tick() {
  if (ticking || document.hidden || !st.base) return; ticking = true; const chain = app.chain(); const base = st.base;
  try {
    const q = await quote({ chainId: chain.id, tin: base, tout: st.usd, amount: toUnits(base.decimals >= 6 ? '10' : '1', base.decimals) });
    if (base !== st.base) return;
    const p = Number(fromUnits(q.outAmount, q.tout.decimals)) / Number(fromUnits(q.inAmount, q.tin.decimals));
    $('price').textContent = price(p);
    $('s-venue').textContent = q.chosen || 'RouterHouse'; $('s-n').textContent = String(q.venues?.length ?? '–');
    $('s-imp').textContent = q.impactBps === null ? 'not stated' : pct(q.impactBps); put($('s-q'), q.recorded ? srcTag(q) : tag('live', `Live · ${q.ms} ms`));
  } catch (e) { const d = toDemoError(e); if (d.offline) app.apiDown(true); } finally { ticking = false; }
}
setInterval(tick, 15000);

const run = latest(async (signal) => {
  const chain = app.chain(); const [tin, tout] = pairOf(); const amount = toUnits($('amt').value, tin.decimals);
  const idle = (text) => { st.q = null; $('out').textContent = '0'; $('hint').textContent = text; put($('fees')); $('go').disabled = true; paintRoute(); };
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
for (const s of ['buy', 'sell']) $(s).addEventListener('click', () => { if (st.side === s) return; st.side = s; $('amt').value = s === 'buy' ? '25' : '10'; paintSide(); ask(); });
$('go').addEventListener('click', () => { const chain = app.chain(); const [tin, tout] = pairOf(); const amount = toUnits($('amt').value, tin.decimals); if (amount) review(() => quote({ chainId: chain.id, tin, tout, amount })); });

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

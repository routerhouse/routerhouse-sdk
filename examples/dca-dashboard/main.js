// DCA dashboard: recurring buy plans, each priced now with a real quote.
// Scheduled buying is not open yet (it comes with RouterHouse signed orders), so a plan here is a PREVIEW kept in this
// browser's localStorage: it never buys on its own. "Buy now" runs one buy of the plan as a normal swap you sign.
import { quote, tokensOf, findToken, toUnits, fmt, toDemoError, isStable, txUrl, chainOf } from '../demo-kit/core.js';
import { put, shell, h, icon, tokenMark, review, onChain, tag, empty, toast, sentSwaps, onSent, chainMark, venueMark, choice } from '../demo-kit/ui.js';

const $ = (id) => document.getElementById(id);
const app = shell({ id: 'dca' });
choice($('f-every'), ['day', 'week', 'month'].map((v) => ({ value: v, label: v })), 'Every', 'week');
const KEY = 'rh-demo-dca-v1';
const PER_MONTH = { day: 30, week: 52 / 12, month: 1 };
const COLORS = ['var(--rh-s1)', 'var(--rh-s2)', 'var(--rh-s3)', 'var(--rh-s4)', 'var(--rh-s5)'];
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) return v; } catch { /* first visit */ } return [{ id: 'p1', chain: 'base', buy: 'ETH', pay: 'USDC', amount: '25', every: 'week' }, { id: 'p2', chain: 'solana', buy: 'SOL', pay: 'USDC', amount: '10', every: 'day' }]; };
let plans = load(); const quotes = new Map();
const save = () => localStorage.setItem(KEY, JSON.stringify(plans));
const tokensFor = (p) => { const c = chainOf(p.chain); return c ? { chain: c, buy: findToken(c.id, p.buy), pay: findToken(c.id, p.pay) } : {}; };

function fillForm(chain) {
  const t = tokensOf(chain.id); const pays = t.filter(isStable); const buys = t.filter((x) => !isStable(x));
  const opt = (x) => ({ value: x.symbol, label: x.symbol, mark: () => tokenMark(x, 20) });
  choice($('f-buy'), buys.map(opt), 'Token to buy');
  choice($('f-pay'), (pays.length ? pays : t).map(opt), 'Paid in');
}
function paint() {
  put($('plans'), ...plans.map((p) => {
    const { chain, buy, pay } = tokensFor(p); const q = quotes.get(p.id);
    if (!chain || !buy || !pay) return h('tr', {}, h('td', { colspan: '6' }, 'This plan names a token the page no longer lists.', h('button', { class: 'btn s', type: 'button', onclick: () => remove(p) }, 'Remove')));
    return h('tr', {},
      h('td', {}, h('span', { class: 'vn' }, tokenMark(buy, 24), h('span', {}, `Buy ${buy.symbol}`, h('span', { class: 'muted' }, chainMark(chain, 12), ` ${chain.name}`)))),
      h('td', { class: 'r' }, `${p.amount} ${pay.symbol}`), h('td', {}, p.every),
      h('td', { class: 'r' }, !q ? '…' : q.error ? h('span', { class: 'muted qe', title: q.error }, q.error) : q.recorded ? h('span', { class: 'muted' }, 'API not reachable') : `${fmt(q.outAmount, buy.decimals)} ${buy.symbol}`),
      h('td', {}, q && !q.error ? h('span', { class: 'vn' }, venueMark(q.chosen, 16), q.chosen) : ''),
      h('td', {}, h('div', { class: 'acts' }, h('button', { class: 'btn s p', type: 'button', disabled: !q || Boolean(q.error) || !q.tradable, onclick: () => buyNow(p) }, 'Buy now'), h('button', { class: 'ib', type: 'button', 'aria-label': `Remove the ${buy.symbol} plan`, onclick: () => remove(p) }, icon('trash')))));
  }));
  paintDonut();
}
function paintDonut() {
  const by = new Map(); let total = 0;
  for (const p of plans) { const { pay, buy } = tokensFor(p); if (!pay || !buy || !isStable(pay)) continue; const m = Number(p.amount) * PER_MONTH[p.every]; by.set(buy.symbol, (by.get(buy.symbol) ?? 0) + m); total += m; }
  const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 42 42');
  const ring = (color, len, off) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', 21); c.setAttribute('cy', 21); c.setAttribute('r', 15.915); c.setAttribute('fill', 'none'); c.setAttribute('stroke-width', 6); c.setAttribute('stroke', color); c.setAttribute('stroke-dasharray', `${len} ${100 - len}`); c.setAttribute('stroke-dashoffset', String(-off)); return c; };
  svg.append(ring('var(--rh-surface-3)', 100, 0)); let off = 0; const rows = [];
  [...by.entries()].forEach(([sym, m], i) => { const share = (m / total) * 100; svg.append(ring(COLORS[i % COLORS.length], share, off)); off += share; rows.push(h('li', {}, h('i', { style: `background:${COLORS[i % COLORS.length]}` }), sym, h('b', {}, `${share.toFixed(0)} %`))); });
  put($('donut'), svg); put($('legend'), ...(rows.length ? rows : [h('li', { class: 'muted' }, 'Add a plan paid in a dollar stablecoin.')]));
  $('month').textContent = total ? `About $${total.toLocaleString('en-US', { maximumFractionDigits: 0 })} a month across ${plans.length} plan${plans.length === 1 ? '' : 's'}, if every buy ran. Nothing runs on its own.` : ' ';
}
function paintRuns() {
  const list = sentSwaps();
  put($('runs'), list.length ? h('div', { class: 'tw' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'Buy'), h('th', {}, 'Chain'), h('th', {}, 'State'), h('th', {}, ''))), h('tbody', {}, list.map((o) => h('tr', {}, h('td', {}, new Date(o.at).toLocaleTimeString('en-GB')), h('td', {}, `${fmt(o.inAmount, o.tin.decimals)} ${o.tin.symbol} to ${o.tout.symbol}`), h('td', {}, o.chain.name), h('td', {}, tag(o.status === 'success' ? 'ok' : o.status === 'failed' || o.status === 'reverted' ? 'bad' : 'warn', o.status === 'success' ? 'Done' : o.status === 'failed' || o.status === 'reverted' ? 'Failed' : 'Sent')), h('td', {}, h('a', { href: txUrl(o.chain, o.hash), target: '_blank', rel: 'noopener' }, 'Explorer')))))))
    : empty('clock', 'No buys yet', 'A buy you sign from a plan shows here. The list is not stored: it ends when you close the tab.'));
}
function remove(p) { plans = plans.filter((x) => x !== p); quotes.delete(p.id); save(); paint(); }
function buyNow(p) {
  const { chain, buy, pay } = tokensFor(p); const amount = toUnits(p.amount, pay.decimals); if (!amount) return;
  if (app.chain() !== chain) toast(`This plan buys on ${chain.name}. The review uses a ${chain.family === 'solana' ? 'Solana' : 'EVM'} wallet.`);
  review(() => quote({ chainId: chain.id, tin: pay, tout: buy, amount }), { title: `One buy of the ${buy.symbol} plan` });
}

// One quote per plan, one after the other (the keyless API limit is small), again every 30 s.
let running = false;
async function price() {
  if (running || document.hidden) return; running = true; let down = false;
  put($('pstate'), h('span', { class: 'muted' }, 'Pricing…'));
  for (const p of plans.slice()) {
    const { chain, buy, pay } = tokensFor(p); const amount = pay && toUnits(p.amount, pay.decimals);
    if (!chain || !buy || !pay || !amount) continue;
    try { const q = await quote({ chainId: chain.id, tin: pay, tout: buy, amount }); down ||= Boolean(q.recorded); quotes.set(p.id, q); }
    catch (e) { const d = toDemoError(e); down ||= d.offline; quotes.set(p.id, { error: d.offline ? 'API not reachable' : d.message }); }
    paint();
  }
  app.apiDown(down); put($('pstate'), down ? tag('warn', 'API not reachable') : tag('live', 'Live quotes'));
  running = false;
}
$('add').addEventListener('submit', (e) => {
  e.preventDefault(); const chain = app.chain(); const pay = findToken(chain.id, $('f-pay').value); const amt = $('f-amt').value.trim();
  if (!pay || !toUnits(amt, pay.decimals)) return toast('That is not an amount.', 'bad');
  if ($('f-buy').value === pay.symbol) return toast('Pick two different tokens.', 'bad');
  if (plans.length >= 8) return toast('Eight plans is the most this preview keeps.', 'bad');
  plans.push({ id: 'p' + Date.now().toString(36), chain: chain.key, buy: $('f-buy').value, pay: pay.symbol, amount: amt, every: $('f-every').value }); save(); paint(); price();
});
onChain((c) => { fillForm(c); price(); }); onSent(paintRuns);
fillForm(app.chain()); paint(); paintRuns(); price();
setInterval(price, 30000);

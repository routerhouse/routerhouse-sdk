// The demos home (Blueprint, owner 2026-12-13): the featured demo with the live quote, the API state and the filters, all drawn
// from the ONE quote this page asks for every 30 s. The card previews are screenshots of the running demos (tools/demo-previews.mjs),
// not drawn here. When the API cannot be reached it says so and the quote shows the recorded one labelled Recorded, or nothing.
import { quote, findToken, toUnits, fmt, toDemoError } from './demo-kit/core.js';
import { put, shell, h, icon, tag, venueMark, srcTag } from './demo-kit/ui.js';
import { DEMOS } from './demo-kit/demos.js';

const app = shell({ name: 'All demos', icon: 'grid', home: './', gallery: true, chains: [8453], wallet: false });
const built = await fetch('./build.json').then((r) => r.json()).catch(() => ({ routes: DEMOS.map((d) => d.id) }));

// ---- the demo cards: written by the build into the served HTML; from the repo straight, a plain list ----
const list = document.getElementById('list');
if (!list.querySelector('.card')) put(list, ...DEMOS.map((d) => h('article', { class: 'card demo', id: d.id, 'data-g': d.group },
  h('div', { class: 'card-h' }, h('span', { class: 'card-i' }, icon(d.icon, 20)), h('h3', {}, d.name)),
  h('div', { class: 'acts' }, built.routes.includes(d.id) ? h('a', { class: 'btn p', href: `./${d.id}/`, 'data-demo': d.id }, icon('play'), 'Open demo') : tag('soon', 'Not in this build')))));

// ---- filters: All, Apps, Bots and agents, Drop-in widget ----
const filters = document.querySelector('.filters');
filters?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  for (const x of filters.querySelectorAll('button[data-f]')) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); }
  for (const g of list.querySelectorAll('.grp')) g.hidden = b.dataset.f !== 'all' && g.dataset.g !== b.dataset.f;
});

// ---- the live quote: the featured demo, the API state ----
const live = document.getElementById('live'); const api = document.getElementById('api');
const setApi = (ok, text) => { api.classList.toggle('down', !ok); put(api, h('i', { class: 'ldot', 'aria-hidden': 'true' }), h('span', {}, text)); };
async function liveQuote() {
  const tin = findToken(8453, 'ETH'), tout = findToken(8453, 'USDC');
  try {
    const q = await quote({ chainId: 8453, tin, tout, amount: toUnits('0.1', 18) });
    app.apiDown(Boolean(q.recorded));
    setApi(!q.recorded, q.recorded ? 'API not reachable: recorded quote shown' : `API answering · ${q.ms} ms`);
    put(live, h('div', { class: 'row' }, srcTag(q), h('span', { class: 'muted' }, q.recorded ? `${fmt(q.inAmount, 18)} ETH on Base` : `${fmt(q.inAmount, 18)} ETH on Base · ${q.ms} ms`)), h('b', { class: 'lq' }, `${fmt(q.outAmount, 6, 2)} USDC`),
      h('div', { class: 'vline' }, venueMark(q.chosen, 16), h('span', {}, `${q.chosen} ${q.recorded ? 'gave' : 'gives'} the most of ${q.venues.length} routes, after network fees`)));
  } catch (e) {
    const d = toDemoError(e); if (d.offline) app.apiDown(true);
    setApi(false, d.offline ? 'API not reachable' : 'No quote right now');
    put(live, h('div', { class: 'row' }, tag('warn', d.offline ? 'API not reachable' : 'No quote')), h('span', { class: 'muted' }, d.offline ? 'The RouterHouse servers do not answer right now. The demos open, and say the same.' : d.message));
  }
}
requestAnimationFrame(() => setTimeout(liveQuote, 0));
setInterval(() => { if (!document.hidden) liveQuote(); }, 30000);

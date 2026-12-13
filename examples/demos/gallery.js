// The demos home (Blueprint, owner 2026-12-13): the live quote card, the API state, the filters, and a live thumbnail on
// each card, all drawn from the ONE quote this page asks for every 30 s (no extra calls per card). When the API cannot be
// reached it says so, the thumbnails show the recorded quote labelled Recorded, or nothing.
import { quote, findToken, toUnits, fmt, toDemoError, KIT } from './demo-kit/core.js';
import { put, shell, h, icon, tag, venueMark, srcTag } from './demo-kit/ui.js';
import { DEMOS } from './demo-kit/demos.js';

const app = shell({ name: 'All demos', icon: 'grid', home: './', chains: [8453], wallet: false });
const built = await fetch('./build.json').then((r) => r.json()).catch(() => ({ routes: DEMOS.map((d) => d.id) }));
const S = 'http://www.w3.org/2000/svg';
const svg = (tagName, a = {}, ...kids) => { const e = document.createElementNS(S, tagName); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); e.append(...kids); return e; };

// ---- the demo cards: written by the build into the served HTML; from the repo straight, a plain list ----
const list = document.getElementById('list');
if (!list.querySelector('.card')) put(list, ...DEMOS.map((d) => h('article', { class: 'card demo', id: d.id, 'data-g': d.group },
  h('div', { class: 'card-h' }, h('span', { class: 'card-i' }, icon(d.icon, 20)), h('h3', {}, d.name)), h('p', { class: 'muted' }, d.what),
  h('div', { class: 'acts' }, built.routes.includes(d.id) ? h('a', { class: 'btn p', href: `./${d.id}/`, 'data-demo': d.id }, icon('play'), 'Open demo') : tag('soon', 'Not in this build')))));

// ---- filters: All, Apps, Bots and agents, Drop-in widget ----
const filters = document.querySelector('.filters');
filters?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  for (const x of filters.querySelectorAll('button[data-f]')) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); }
  for (const g of list.querySelectorAll('.grp')) g.hidden = b.dataset.f !== 'all' && g.dataset.g !== b.dataset.f;
});

// ---- the live quote: the hero card, the API state and every card's thumbnail ----
const live = document.getElementById('live'); const api = document.getElementById('api');
const history = [];
const setApi = (ok, text) => { api.classList.toggle('down', !ok); put(api, h('i', { class: 'ldot', 'aria-hidden': 'true' }), h('span', {}, text)); };
function thumbs(q) {
  const out = history.slice(-24); const lo = Math.min(...out), hi = Math.max(...out), sp = hi - lo || 1;
  for (const t of document.querySelectorAll('.thumb[data-thumb]')) {
    const k = t.dataset.thumb; let el;
    if (k === 'bars' && q.venues?.length) {
      const v = q.venues.slice(0, 4); const nums = v.map((x) => Number(x.net)); const top = Math.max(...nums), bot = Math.min(...nums), span = top - bot || 1;
      el = svg('svg', { viewBox: '0 0 120 48', preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Venues on the newest quote' }, ...v.map((x, i) => svg('rect', { class: x.chosen ? 'on' : 'b', x: 0, y: i * 12 + 1, width: (20 + ((Number(x.net) - bot) / span) * 100).toFixed(1), height: 9, rx: 2 })));
    } else if ((k === 'line' || k === 'steps') && out.length >= 2) {
      el = k === 'line' ? svg('svg', { viewBox: '0 0 120 48', preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Quote readings' }, svg('path', { class: 'ln', d: 'M' + out.map((x, i) => `${((i / (out.length - 1)) * 120).toFixed(1)} ${(44 - ((x - lo) / sp) * 40).toFixed(1)}`).join(' L') }))
        : svg('svg', { viewBox: '0 0 120 48', preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Quote readings' }, ...out.map((x, i) => svg('rect', { class: 'b', x: (i * (120 / out.length)).toFixed(1), y: (44 - ((x - lo) / sp) * 40).toFixed(1), width: (120 / out.length - 1).toFixed(1), height: (4 + ((x - lo) / sp) * 40).toFixed(1) })));
    } else if (k === 'chat') el = [h('span', { class: 'bub me' }, 'swap 0.1 ETH to USDC on Base'), h('span', { class: 'bub' }, venueMark(q.chosen, 14), `${fmt(q.outAmount, 6, 2)} USDC via ${q.chosen}`)];
    else el = h('span', { class: 'wbox' }, h('img', { class: 'im', src: `${KIT}marks/tokens/eth.svg`, width: 16, height: 16, alt: '' }), h('span', { class: 'mono' }, '0.1'), icon('arrow', 14), h('img', { class: 'im', src: `${KIT}marks/tokens/usdc.svg`, width: 16, height: 16, alt: '' }), h('b', { class: 'mono' }, fmt(q.outAmount, 6, 2)));
    put(t, el); if (q.recorded) t.append(tag('warn', 'Recorded'));
  }
}
async function liveQuote() {
  const tin = findToken(8453, 'ETH'), tout = findToken(8453, 'USDC');
  try {
    const q = await quote({ chainId: 8453, tin, tout, amount: toUnits('0.1', 18) });
    app.apiDown(Boolean(q.recorded));
    if (!q.recorded) history.push(Number(q.outAmount) / 1e6);
    setApi(!q.recorded, q.recorded ? 'API not reachable: recorded quote shown' : `API answering · ${q.ms} ms`);
    put(live, h('div', { class: 'row' }, srcTag(q), h('span', { class: 'muted' }, q.recorded ? `${fmt(q.inAmount, 18)} ETH on Base` : `${fmt(q.inAmount, 18)} ETH on Base · ${q.ms} ms`)), h('b', { class: 'lq' }, `${fmt(q.outAmount, 6, 2)} USDC`),
      h('div', { class: 'vline' }, venueMark(q.chosen, 16), h('span', {}, `${q.chosen} ${q.recorded ? 'gave' : 'gives'} the most of ${q.venues.length} routes, after network fees`)));
    thumbs(q);
  } catch (e) {
    const d = toDemoError(e); if (d.offline) app.apiDown(true);
    setApi(false, d.offline ? 'API not reachable' : 'No quote right now');
    put(live, h('div', { class: 'row' }, tag('warn', d.offline ? 'API not reachable' : 'No quote')), h('span', { class: 'muted' }, d.offline ? 'The RouterHouse servers do not answer right now. The demos open, and say the same.' : d.message));
  }
}
// thumbnails sit below the first text: the first quote starts once the page has painted
requestAnimationFrame(() => setTimeout(liveQuote, 0));
setInterval(() => { if (!document.hidden) liveQuote(); }, 30000);

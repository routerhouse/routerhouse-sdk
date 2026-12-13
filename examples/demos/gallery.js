// The demos gallery (direction B: a list on the left, one open demo on the right). The line at the top is one real
// quote from the Order API; when the API cannot be reached it says so and shows no number.
import { quote, findToken, toUnits, fmt, toDemoError, REPO, KIT } from './demo-kit/core.js';
import { put, shell, h, icon, tag, skeleton, venueMark, srcTag, codeBox, templateLines } from './demo-kit/ui.js';
import { DEMOS } from './demo-kit/demos.js';

const app = shell({ name: 'All demos', icon: 'grid', home: './', chains: [8453], wallet: false });
const built = await fetch('./build.json').then((r) => r.json()).catch(() => ({ routes: DEMOS.map((d) => d.id) }));

// ---- one real quote at the top ----
const live = document.getElementById('live');
async function liveQuote() {
  put(live, skeleton(2));
  const tin = findToken(8453, 'ETH'), tout = findToken(8453, 'USDC');
  try {
    const q = await quote({ chainId: 8453, tin, tout, amount: toUnits('0.1', 18) });
    app.apiDown(Boolean(q.recorded));
    put(live, h('div', { class: 'row' }, srcTag(q), h('span', { class: 'muted' }, q.recorded ? `${fmt(q.inAmount, 18)} ETH on Base` : `${fmt(q.inAmount, 18)} ETH on Base · ${q.ms} ms`)), h('b', {}, `${fmt(q.outAmount, 6, 2)} USDC`),
      h('div', { class: 'vline' }, venueMark(q.chosen, 16), h('span', {}, `${q.chosen} ${q.recorded ? 'gave' : 'gives'} the most of ${q.venues.length} routes, after network fees`)));
  } catch (e) {
    const d = toDemoError(e); if (d.offline) app.apiDown(true);
    put(live, h('div', { class: 'row' }, tag('warn', d.offline ? 'API not reachable' : 'No quote')), h('span', { class: 'muted' }, d.offline ? 'The RouterHouse servers do not answer right now. The demos open, and say the same.' : d.message));
  }
}
liveQuote(); setInterval(() => { if (!document.hidden) liveQuote(); }, 30000);

// ---- every demo as a card: Demo (opens it) and Code (its folder on GitHub), both real links ----
const list = document.getElementById('list');
// the build writes the cards into the served HTML; drawn here only when the page is opened straight from the repo
if (!list.querySelector('.card')) put(list, ...DEMOS.map((d) => {
  const ok = built.routes.includes(d.id);
  return h('article', { class: 'card', id: d.id },
    h('div', { class: 'card-h' }, h('span', { class: 'card-i' }, icon(d.icon, 20)), h('span', { class: 'tt' }, h('h2', {}, d.name), h('small', {}, d.stack)), ok ? null : tag('soon', 'Not in this build')),
    h('p', { class: 'muted' }, d.what),
    h('div', { class: 'acts' },
      ok ? h('a', { class: 'btn p', href: `./${d.id}/`, 'data-demo': d.id }, icon('play'), 'Demo') : h('span', { class: 'btn', 'aria-disabled': 'true' }, 'Not in this build'),
      h('a', { class: 'btn', href: `${REPO}/tree/main/examples/${d.folder}`, target: '_blank', rel: 'noopener', 'data-code': d.id }, icon('code'), 'Code')));
}));
document.getElementById('open').append(
  h('p', { class: 'risk' }, 'Every demo swap pays the RouterHouse router fee (0.15 % on venues outside Gully Core pools). The demos add their own integrator fee only on Solana today: 0.10 %, to RouterHouse (none on EVM chains yet). Each review shows the fee lines before you sign.'));
void KIT; void codeBox; void templateLines;

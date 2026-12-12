import { RouterHouse } from './vendor/routerhouse-sdk.mjs';
import { compare, errorText, PAIRS } from './quote.js';

// The widget is the swap box (the visitor's own wallet signs). Below it: every route the router compared, after its
// network fee, with the fair-price verdict and the checks. The chain picker asks again and moves the widget too.
const $ = (id) => document.getElementById(id);
const el = (tag, text) => { const n = document.createElement(tag); n.textContent = text; return n; };
// Each venue's own logo, the unchanged file RouterHouse serves (routerhouse.xyz/marks/venues, SOURCES.md there). A venue
// with no official file gets a plain ring, never a drawn logo.
const VENUE_MARKS = [[/uniswap/i, 'uniswap.svg'], [/pancake/i, 'pancakeswap.svg'], [/aerodrome|slipstream/i, 'aerodrome.png'], [/ramses/i, 'ramses.png'], [/gully/i, 'gully-core.svg'], [/peddle/i, 'peddleswap.png'], [/elyspump/i, 'elyspump.svg'], [/deep/i, 'deep.png'], [/raydium/i, 'raydium.png'], [/meteora/i, 'meteora.svg']];
function venueMark(name) {
  const f = VENUE_MARKS.find(([re]) => re.test(name));
  if (!f) { const g = document.createElement('span'); g.className = 'g'; return g; }
  const i = document.createElement('img'); i.src = `https://routerhouse.xyz/marks/venues/${f[1]}`; i.alt = ''; i.width = 20; i.height = 20; i.referrerPolicy = 'no-referrer';
  return i;
}
const pick = $('chain');
for (const [id, p] of Object.entries(PAIRS)) { const o = el('option', p.name); o.value = id; pick.append(o); }
pick.value = '8453';

async function show(chainId) {
  const p = PAIRS[chainId]; const table = $('venues'); const facts = $('facts');
  table.replaceChildren(el('caption', `Asking for ${p.label} → ${p.symbol} on ${p.name}…`)); facts.replaceChildren();
  try {
    const r = await compare(RouterHouse, { chainId: Number(chainId) });
    if (String(pick.value) !== String(chainId)) return; // the visitor moved on
    table.replaceChildren(el('caption', `${r.rows.length} routes compared, after network fee. ${r.ranking}`.trim()), ...r.rows.map((v) => {
      const tr = document.createElement('tr');
      const name = document.createElement('td'); name.className = 'n'; name.append(venueMark(v.name), el('span', v.name));
      const a = el('td', `${(Number(v.net) / 10 ** p.decimals).toFixed(4)} ${p.symbol}`); a.className = 'a';
      const t = el('td', v.chosen ? 'picked' : ''); t.className = 't';
      tr.append(name, a, t);
      return tr;
    }));
    const share = el('a', 'Share card'); share.href = r.share; share.target = '_blank'; share.rel = 'noopener';
    facts.append(
      el('li', `At least ${(Number(r.minOut) / 10 ** p.decimals).toFixed(4)} ${p.symbol}`),
      ...(r.fairPrice ? [el('li', `Fair price: ${r.fairPrice.verdict}. ${r.fairPrice.text}`)] : []),
      ...(r.checks ? [el('li', `Checks: ${r.checks.summary}. ${r.checks.text}`)] : []),
      ...(r.tradable ? [] : [el('li', `No order can be built: ${r.tradableReason}`)]),
    );
    const li = document.createElement('li'); li.append(share); facts.append(li);
  } catch (e) { table.replaceChildren(el('caption', errorText(e))); }
}
pick.addEventListener('change', () => {
  const w = $('swap'); w.removeAttribute('sell'); w.removeAttribute('buy'); w.setAttribute('chain', pick.value); // the widget picks that chain's default pair
  show(pick.value);
});
show(pick.value);

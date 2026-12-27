// Discord bot demo: the bot's own logic file (../discord-bot/bot.mjs, the one a real bot deploys) runs here in the
// browser against the live Order API, and this file draws the message the way Discord would: one embed, fields, buttons.
// On Discord the button is a link to a swap page; here "Swap in my wallet" opens the review sheet so your own wallet signs.
import { COMMANDS, CHAINS, TOKENS, commandMessage, parseQuote } from '../discord-bot/bot.mjs';
import { rh, quote, findToken, chainOf, REPO } from '../demo-kit/core.js';
import { put, shell, h, icon, review, tag, setChain, choice, tokenMark, chainMark } from '../demo-kit/ui.js';

const $ = (id) => document.getElementById(id);
shell({ id: 'discord' });
const log = $('log');
const add = (el) => { log.append(el); log.scrollTop = log.scrollHeight; return el; };
const bold = (s) => String(s).split(/(\*\*[^*]+\*\*)/).map((p) => (p.startsWith('**') ? h('b', {}, p.slice(2, -2)) : p));

function draw(cmdText, m, swap) {
  add(h('div', { class: 'msg u' }, h('pre', {}, cmdText)));
  const kids = [h('span', { class: 'who' }, icon('hash', 14), 'Your bot')];
  if (m.content) kids.push(h('p', {}, m.content));
  for (const e of m.embeds ?? []) kids.push(h('div', { class: 'embed' }, h('h4', {}, e.title), e.description ? h('div', {}, e.description.split('\n').map((l) => h('div', {}, bold(l)))) : null,
    e.fields ? h('div', { class: 'fields' }, e.fields.map((f) => h('div', { class: f.inline ? '' : 'wide' }, h('small', {}, f.name), h('span', {}, f.value.split('\n').map((l) => h('div', {}, l)))))) : null, e.footer ? h('footer', {}, e.footer.text) : null));
  const links = (m.components ?? []).flatMap((r) => r.components ?? []).filter((c) => c.url);
  const p = swap && (m.embeds ?? []).length ? parseQuote(swap) : null;
  if (links.length || (p && !p.error)) kids.push(h('div', { class: 'kb' },
    p && !p.error ? h('button', { class: 'btn s p', type: 'button', onclick: () => {
      const chain = chainOf(p.chainId); setChain(chain.id);
      const tin = findToken(chain.id, p.input), tout = findToken(chain.id, p.output);
      if (tin && tout) review(() => quote({ chainId: chain.id, tin, tout, amount: p.units }));
    } }, icon('wallet'), 'Swap in my wallet') : null,
    links.filter((c) => /share/i.test(c.label)).map((c) => h('a', { class: 'btn s', href: c.url, target: '_blank', rel: 'noopener' }, icon('share'), c.label))));
  add(h('div', { class: 'msg b' }, ...kids));
}
let busy = false;
async function run(name, options, text) { if (busy) return; busy = true; try { draw(text, await commandMessage({ data: { name, options: Object.entries(options).map(([n, value]) => ({ name: n, value })) } }, rh), name === 'quote' ? options : null); } finally { busy = false; } }

const chainSel = $('c-chain');
const tokMark = (sym) => () => { const c = chainOf(CHAINS[chainSel.value].id); const t = c && findToken(c.id, sym); return t ? tokenMark(t, 20) : null; };
function fillTokens() {
  const t = Object.keys(TOKENS[chainSel.value]);
  choice($('c-sell'), t.map((s) => ({ value: s, label: s, mark: tokMark(s) })), 'Token you sell'); const stable = (s) => /^(USDC|USDT|USDG|DAI)$/.test(s); const wrappedOf = (s) => s === 'W' + t[0];
  // the buy list starts with a dollar stablecoin (selling the native coin for its own wrapped form is not a swap)
  choice($('c-buy'), [...t.filter(stable), ...t.filter((s) => !stable(s) && s !== t[0] && !wrappedOf(s)), ...t.filter((s) => s === t[0] || wrappedOf(s))].map((s) => ({ value: s, label: s, mark: tokMark(s) })), 'Token you buy'); }
choice(chainSel, Object.entries(CHAINS).map(([k, c]) => ({ value: k, label: c.name, mark: () => (chainOf(c.id) ? chainMark(chainOf(c.id), 20) : null) })), 'Chain');
chainSel.addEventListener('change', fillTokens); fillTokens();
$('f').addEventListener('submit', (e) => { e.preventDefault(); const o = { amount: $('c-amt').value.trim(), sell: $('c-sell').value, buy: $('c-buy').value, chain: chainSel.value }; run('quote', o, `/quote amount:${o.amount} sell:${o.sell} buy:${o.buy} chain:${o.chain}`); });
put($('sugg'), ...Object.keys(CHAINS).map((k) => h('button', { class: 'chip', type: 'button', onclick: () => run('venues', { chain: k }, `/venues chain:${k}`) }, `/venues ${k}`)));
put($('side'), 
  h('h3', {}, 'What you are looking at'),
  h('p', { class: 'muted' }, 'Every reply is produced by the bot\'s own file, the one you deploy (examples/discord-bot): slash commands answered with embeds and link buttons. It quotes only and holds no key.'),
  h('div', { class: 'panel pb stack' }, h('b', {}, 'Commands'), h('ul', { class: 'legs' }, COMMANDS.map((c) => h('li', {}, icon('terminal'), h('span', {}, h('b', {}, '/' + c.name), ' ', h('span', { class: 'muted' }, c.description)))))),
  h('div', { class: 'panel pb stack' }, h('div', { class: 'row' }, h('b', {}, 'RouterHouse on Discord'), h('span', { class: 'sp' }), tag('live', 'Live')), h('p', { class: 'muted' }, 'It answers in the RouterHouse Discord server. This demo is the starter for your own server.')),
  h('a', { class: 'btn', href: `${REPO}/tree/main/examples/discord-bot`, target: '_blank', rel: 'noopener' }, icon('code'), 'The bot\'s code'),
  h('p', { class: 'risk' }, 'A bot must never ask for a private key or a seed phrase. Swaps can lose money.'));
run('venues', { chain: 'base' }, '/venues chain:base');

// AI agent chat, with NO model: one sentence is read by fixed rules, the same ones the RouterHouse MCP server uses in
// its parse_order tool (./parse.js is generated from packages/mcp/src/parse.ts). Anything that can be read two ways is
// refused with the reason. The steps below mirror what an agent does with the MCP tools:
//   parse_order -> the user confirms -> quote -> build_order (unsigned) -> the user signs in their own wallet.
// A real agent (any model with the RouterHouse MCP server) follows the same path; the parser keeps it honest.
import { parseOrder, toBaseUnits } from './parse.js';
import { quote, findToken, tokenByAddress, fmt, pct, toDemoError, chainOf } from '../demo-kit/core.js';
import { put, shell, h, icon, venueTable, checks, feeLines, amounts, review, empty, setChain, srcTag, recordedNote, routeBeams } from '../demo-kit/ui.js';

const $ = (id) => document.getElementById(id);
const app = shell({ id: 'agent', chains: [8453, 56, 4663, 99901], showChain: true });
const log = $('log');
const say = (who, ...kids) => { const m = h('div', { class: `msg ${who}` }, who === 'b' ? h('span', { class: 'who' }, icon('bot', 14), 'Agent · fixed rules, no model') : null, ...kids); log.append(m); log.scrollTop = log.scrollHeight; return m; };
const steps = () => { const box = h('div', { class: 'toolsteps' }); log.append(box); return (text, ok = true) => { box.append(h('span', { class: ok ? '' : 'no' }, icon(ok ? 'check' : 'x', 14), text)); log.scrollTop = log.scrollHeight; }; };
const SUGGEST = ['swap 0.01 ETH to USDC on Base', 'buy ETH with $25 of USDC on Base', 'sell 0.05 BNB for USDT on BNB Chain, max 1% slippage', 'swap 1 HYPE to USDC on Elysium', 'swap all my ETH to USDC on Base'];
put($('sugg'), ...SUGGEST.map((s) => h('button', { class: 'chip', type: 'button', onclick: () => handle(s) }, s)));

function sideIdle() { put($('side'), h('h3', {}, 'Review the order'), empty('file', 'No order yet', 'Send an order in the chat. It shows here with every venue compared, the checks and the fees before anything is signed.'), h('p', { class: 'risk' }, 'The agent never holds a key and never sends. Swaps can lose money.')); }
function sidePaint(q, ask) {
  put($('side'), 
    h('div', { class: 'row' }, h('h3', {}, 'Review the order'), h('span', { class: 'sp' }), srcTag(q)),
    q.recorded ? h('p', { class: 'risk' }, recordedNote(q)) : null,
    h('div', { class: 'panel' }, routeBeams(q)),
    h('div', { class: 'panel pb stack' }, amounts(q), h('h3', {}, 'Fees'), feeLines(q)),
    h('div', { class: 'panel pb stack' }, h('h3', {}, 'Checks'), checks(q)),
    h('div', { class: 'panel' }, venueTable(q, { max: 5 })),
    h('button', { class: 'btn p big', type: 'button', disabled: !q.tradable, onclick: () => review(ask, { title: 'Sign the agent\'s order' }) }, icon('lock'), 'Review and sign in my wallet'),
    h('p', { class: 'risk' }, 'The agent never holds a key and never sends. Swaps can lose money.'));
}

async function tokenOf(chainId, ref) {
  if (ref.kind === 'known') return findToken(chainId, ref.address) ?? findToken(chainId, ref.symbol);
  return tokenByAddress(chainId, ref.address);
}
let busy = false;
async function handle(text) {
  text = String(text).trim(); if (!text || busy) return; busy = true;
  say('u', text); let step = steps();
  try {
    const r = parseOrder(text);
    if (!r.ok) { step(`parse_order refused: ${r.code}`, false); say('b', h('p', {}, r.reason), r.hint ? h('p', { class: 'muted' }, r.hint) : null); return; }
    const o = r.order; step(`parse_order chain=${o.chainId} slippage=${o.slippageBps}`);
    const chain = chainOf(o.chainId);
    if (!chain) { say('b', h('p', {}, `${o.chainName} is not in this demo's chain list.`)); return; }
    setChain(chain.id);
    const [tin, tout] = await Promise.all([tokenOf(chain.id, o.tokenIn), tokenOf(chain.id, o.tokenOut)]);
    if (!tin || !tout) { step('token lookup failed', false); say('b', h('p', {}, 'I could not read one of the tokens on this chain. Give its address.')); return; }
    if (o.amount.kind === 'usd' && !(o.tokenIn.kind === 'known' && o.tokenIn.usdStable)) { say('b', h('p', {}, `I need the amount in ${tin.symbol}: a dollar amount is only taken for a dollar stablecoin (nothing else is treated as $1).`)); return; }
    const amount = toBaseUnits(o.amount.value, tin.decimals);
    say('b', h('p', {}, 'I read it as: ', h('b', {}, o.confirm)), ...o.warnings.map((w) => h('p', { class: 'muted' }, w)));
    step = steps(); // the quote's steps go under the message above: a late step must not push an older message down
    const ask = () => quote({ chainId: chain.id, tin, tout, amount, slippageBps: o.slippageBps });
    const q = await ask(); app.apiDown(Boolean(q.recorded));
    if (q.recorded) step('quote: API not reachable, showing the recorded answer', false); else { step(`quote ${q.venues.length} routes scored in ${q.ms} ms`); step('build_order waits for your wallet (unsigned)'); }
    sidePaint(q, ask);
    say('b', h('p', {}, `${fmt(q.inAmount, tin.decimals)} ${tin.symbol} gets ${fmt(q.outAmount, tout.decimals)} ${tout.symbol} through ${q.chosen}, the most of ${q.venues.length} route${q.venues.length === 1 ? '' : 's'} after network fees. At least ${fmt(q.minOut, tout.decimals)} ${tout.symbol} (price protection ${pct(q.slippageBps)}).`),
      q.fair ? h('p', { class: 'muted' }, q.fair.text) : null, q.tradable ? h('p', {}, 'The order is in the review panel. Check it and sign it in your own wallet if it is right.') : h('p', {}, `I will not build this one: ${q.reason ?? 'it is not tradable right now.'}`));
  } catch (e) {
    const d = toDemoError(e); if (d.offline) app.apiDown(true);
    step(d.offline ? 'quote: API not reachable' : `quote refused: ${d.code}`, false); say('b', h('p', {}, d.message));
  } finally { busy = false; }
}
$('f').addEventListener('submit', (e) => { e.preventDefault(); const v = $('in').value; $('in').value = ''; handle(v); });
say('b', h('p', {}, 'Tell me one swap in plain English, for example "swap 0.01 ETH to USDC on Base". I read it with fixed rules (the RouterHouse MCP server\'s parse_order rules; no language model here), ask the router for a quote and put an unsigned order in the review panel. You sign it in your own wallet.'), h('p', { class: 'muted' }, 'I refuse anything I could read two ways: no "all", no "about", no two orders at once. EVM chains only for now.'));
sideIdle();

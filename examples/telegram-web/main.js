// Telegram bot demo: this page runs the starter bot's own logic (../telegram-bot/bot.mjs, the file a real bot uses)
// in the browser, against the live Order API. What the bot would send to Telegram is what you read here.
// The buttons under a quote are what a real bot would send as an inline keyboard that links to a swap page; here they
// open the review sheet so the swap is signed in your own wallet.
import { handle, parse, TOKENS } from '../telegram-bot/bot.mjs';
import { rh, quote, findToken, tokenByAddress, chainOf, REPO } from '../demo-kit/core.js';
import { put, shell, h, icon, review, tag, setChain } from '../demo-kit/ui.js';
import { connection } from '../demo-kit/wallet.js';

const $ = (id) => document.getElementById(id);
shell({ id: 'telegram', chains: [8453, 56, 4663, 99901] });
const log = $('log');
const say = (who, ...kids) => { const m = h('div', { class: `msg ${who}` }, who === 'b' ? h('span', { class: 'who' }, icon('send', 14), 'Your trading bot') : null, ...kids); log.append(m); log.scrollTop = log.scrollHeight; return m; };
put($('sugg'), ...['/start', '/quote 0.1 ETH USDC base', '/quote 0.5 BNB USDT bnb', '/quote 1 HYPE USDC elysium', '/order 0.01 ETH USDC base'].map((s) => h('button', { class: 'chip', type: 'button', onclick: () => send(s) }, s)));
put($('side'), 
  h('h3', {}, 'What you are looking at'),
  h('p', { class: 'muted' }, 'Every reply is produced by the bot\'s own file, the one you deploy: it quotes, and it builds an unsigned order for an address you give it. It holds no key and sends nothing.'),
  h('div', { class: 'panel pb stack' }, h('div', { class: 'row' }, h('b', {}, 'RouterHouse bot on Telegram'), h('span', { class: 'sp' }), tag('live', 'Live')), h('p', { class: 'muted' }, 'RouterHouse\'s own bot, ', h('a', { href: 'https://t.me/routerhousebot', target: '_blank', rel: 'noopener' }, '@routerhousebot'), ', is live on Telegram for quotes. This demo is the starter for your own bot.')),
  h('a', { class: 'btn', href: `${REPO}/tree/main/examples/telegram-bot`, target: '_blank', rel: 'noopener' }, icon('code'), 'The bot\'s code'),
  h('p', { class: 'risk' }, 'A real bot must never ask for a private key or a seed phrase. Swaps can lose money.'));

let busy = false;
async function send(text) {
  text = String(text).trim(); if (!text || busy) return; busy = true;
  // /order needs the user's own address: the demo adds the connected wallet's, as a bot would after /connect.
  if (/^\/order\b/.test(text) && text.split(/\s+/).length === 5) { const c = connection('evm'); if (c) text += ' ' + c.address; }
  say('u', text);
  const reply = await handle(text, rh);
  const kids = [h('pre', {}, reply)];
  const p = /^\/quote\b/.test(text) ? parse(text) : null;
  if (p && !p.error && !/^RouterHouse could not/.test(reply)) {
    const chain = chainOf(p.chainId);
    if (chain) kids.push(h('div', { class: 'kb' }, h('button', { class: 'btn s p', type: 'button', onclick: async () => {
      setChain(chain.id);
      const tin = findToken(chain.id, p.input) ?? await tokenByAddress(chain.id, p.input).catch(() => null); const tout = findToken(chain.id, p.output) ?? await tokenByAddress(chain.id, p.output).catch(() => null);
      if (tin && tout) review(() => quote({ chainId: chain.id, tin, tout, amount: p.units }));
    } }, icon('wallet'), 'Swap this in my wallet')));
  }
  say('b', ...kids); busy = false;
}
$('f').addEventListener('submit', (e) => { e.preventDefault(); const v = $('in').value; $('in').value = ''; send(v); });
send('/start');
void TOKENS;

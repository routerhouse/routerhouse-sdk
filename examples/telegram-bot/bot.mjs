// Starter trading bot for Telegram on RouterHouse: the logic, with no Telegram and no network in it (index.mjs is the
// wire). It quotes, and it builds an UNSIGNED order for the user's own wallet address. It never holds a key, never
// signs, never sends, never moves funds: the user signs in their own wallet. Change the words, add commands, keep that rule.
//
//   /start                                   a menu: Quote, Chains, Open the app, Help
//   /quote                                   pick a chain, then a pair (buttons)
//   /quote 0.1 ETH USDC base                 the route, every route compared after its network fee, the least you get
//   /order 0.1 ETH USDC base 0xYourAddress   the approval step(s) or the transaction to sign in your own wallet
//
// `rh` is a client with quote(), order() and chains() (rh.mjs here, or new RouterHouse() from @routerhouse/sdk).
// handleUpdate() turns one Telegram update into a list of Bot API calls: [{ method, params }]. Tests pass a fake client.
export const APP = 'https://app.routerhouse.xyz/';
export const API = 'https://api.routerhouse.xyz';
const NATIVE = '0x0000000000000000000000000000000000000000';

/** key -> chain. `id` is what the API takes as chainId. Solana uses mints instead of 0x addresses. */
export const CHAINS = {
  base: { id: 8453, name: 'Base' },
  bnb: { id: 56, name: 'BNB Chain' },
  robinhood: { id: 4663, name: 'Robinhood Chain' },
  elysium: { id: 99901, name: 'Kinetiq Elysium' },
  anubis: { id: 6714, name: 'Anubis' },
  solana: { id: 'solana', name: 'Solana' },
};
const ALIAS = { bsc: 'bnb', sol: 'solana', rh: 'robinhood', hyperevm: null };
/** chain key -> symbol -> [address or mint, decimals] */
export const TOKENS = {
  base: { ETH: [NATIVE, 18], USDC: ['0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 6], WETH: ['0x4200000000000000000000000000000000000006', 18] },
  bnb: { BNB: [NATIVE, 18], USDT: ['0x55d398326f99059fF775485246999027B3197955', 18] },
  robinhood: { ETH: [NATIVE, 18], USDG: ['0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168', 6] },
  elysium: { HYPE: [NATIVE, 18], USDC: ['0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65', 6] },
  anubis: { gasDAI: [NATIVE, 18], DAI: ['0x83fd06f0846d9d90b3016bf670efe2e0b11cde14', 18] },
  solana: { SOL: ['So11111111111111111111111111111111111111112', 9], USDC: ['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 6] },
};
/** The pairs behind the buttons: [amount, sell, buy] per chain. */
export const PRESETS = {
  base: [['0.01', 'ETH', 'USDC'], ['25', 'USDC', 'ETH']],
  bnb: [['0.05', 'BNB', 'USDT'], ['25', 'USDT', 'BNB']],
  robinhood: [['0.01', 'ETH', 'USDG'], ['25', 'USDG', 'ETH']],
  elysium: [['0.5', 'HYPE', 'USDC'], ['25', 'USDC', 'HYPE']],
  anubis: [['5', 'gasDAI', 'DAI'], ['5', 'DAI', 'gasDAI']],
  solana: [['0.1', 'SOL', 'USDC'], ['25', 'USDC', 'SOL']],
};
const RULE = 'I never ask for a private key or seed phrase and never sign: you sign in your own wallet.';
const HELP = `Commands:\n/quote (pick with buttons)\n/quote 0.1 ETH USDC base\n/order 0.1 ETH USDC base 0xYourAddress (private chat only)\n/chains\n\nChains: ${Object.keys(CHAINS).join(', ')}\n\n${RULE}`;

export function toUnits(v, dec) {
  const s = String(v).replace(',', '.');
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const [w, f = ''] = s.split('.');
  if (f.length > dec) return null;
  return BigInt(w || '0') * 10n ** BigInt(dec) + BigInt((f + '0'.repeat(dec)).slice(0, dec) || '0');
}
export function fromUnits(raw, dec) {
  const b = BigInt(raw); const d = 10n ** BigInt(dec);
  const frac = (b % d).toString().padStart(dec, '0').slice(0, 6).replace(/0+$/, '');
  return `${b / d}${frac ? '.' + frac : ''}`;
}
const chainKey = (w) => { const k = String(w ?? '').toLowerCase(); return CHAINS[k] ? k : ALIAS[k] ?? null; };

/** "/order 0.1 eth usdc base 0x…" -> parsed args or { error } */
export function parse(text) {
  const [cmdRaw, amount, a, b, chainWord = 'base', taker] = String(text).trim().split(/\s+/);
  const cmd = cmdRaw.replace(/@\w+$/, '');
  const chain = chainKey(chainWord);
  if (!chain) return { error: `Unknown chain. Use: ${Object.keys(CHAINS).join(', ')}` };
  const t = TOKENS[chain]; const sym = (x) => Object.keys(t).find((k) => k.toUpperCase() === String(x).toUpperCase()) ?? String(x).toUpperCase(); const ti = t[sym(a)]; const to = t[sym(b)];
  if (!ti || !to) return { error: `Tokens on ${CHAINS[chain].name}: ${Object.keys(t).join(', ')}` };
  const units = toUnits(amount, ti[1]);
  if (!units) return { error: 'That is not an amount.' };
  const okTaker = chain === 'solana' ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(taker)) : /^0x[0-9a-fA-F]{40}$/.test(String(taker));
  if (cmd === '/order' && !okTaker) return { error: `Add your own wallet address at the end: /order ${amount} ${a} ${b} ${chain} ${chain === 'solana' ? '<your Solana address>' : '0x…'}` };
  return { cmd, chain, chainId: CHAINS[chain].id, input: ti[0], output: to[0], inDec: ti[1], outDec: to[1], units, symbols: [sym(a), sym(b)], amount: String(amount), taker };
}

/** The API's parameter names: mints on Solana, token addresses elsewhere. */
export function swapParams(p) {
  return p.chain === 'solana'
    ? { chainId: 'solana', inputMint: p.input, outputMint: p.output, amount: p.units }
    : { chainId: p.chainId, inputToken: p.input, outputToken: p.output, amount: p.units };
}

/** Every route the router compared, most output after its network fee first (the router ranks on netOutAmount). */
export function routesAfterFee(q) {
  return (q.venues ?? []).map((v) => ({ name: v.name ?? v.venue, net: BigInt(v.netOutAmount ?? v.outAmount), chosen: Boolean(v.chosen), vsChosenBps: v.vsChosenBps ?? null }))
    .sort((x, y) => (y.net > x.net ? 1 : y.net < x.net ? -1 : 0));
}

/** Links under a quote. The share link unfurls as a card in the chat; the app link opens the swap for the bought coin. */
export function links(p) {
  if (p.chain === 'solana' || p.output === NATIVE) return { app: APP, share: null };
  return { app: `${APP}embed/swap/?chain=${p.chainId}&buy=${p.output}&lock=buy`, share: `${API}/s/swap?chain=${p.chainId}&buy=${p.output}` };
}

/** Plain words for a refusal: the API's code decides. */
export function errorText(e) {
  const code = e?.code ?? '';
  if (code === 'BUSY' || code === 'RATE_LIMITED' || e?.status === 429 || e?.status === 503) return `RouterHouse is busy right now.${e?.retryAfter ? ` Try again in ${Math.ceil(e.retryAfter)} s.` : ' Try again in a moment.'}`;
  if (code === 'NETWORK' || code === 'TIMEOUT') return 'Could not reach RouterHouse. Try again in a moment.';
  if (code === 'NO_ROUTE') return 'No route for this pair right now.';
  if (code === 'SLIPPAGE_TOO_HIGH') return 'That slippage is above the limit (10 %).';
  if (code === 'FAIR_PRICE_REFUSED') return 'RouterHouse built no order: the route is too far from the reference price.';
  if (code === 'INSUFFICIENT_BALANCE') return 'That wallet does not hold enough for this swap.';
  return `RouterHouse could not do that: ${code} ${String(e?.message ?? e).slice(0, 120)}`.trim();
}

export function quoteText(p, q) {
  const [si, so] = p.symbols; const chainName = CHAINS[p.chain].name;
  const head = `${p.amount} ${si} → ${fromUnits(q.outAmount, p.outDec)} ${so} on ${chainName}`;
  if (p.chain === 'solana') {
    const legs = (q.routePlan ?? []).map((l) => l.venue ?? l.label).filter(Boolean).join(' + ');
    const fee = q.gullyFee?.feeBps !== undefined ? ` · router fee ${q.gullyFee.feeBps / 100} %` : '';
    return [head, `Route: ${legs || 'one route'}`, `At least ${fromUnits(q.otherAmountThreshold ?? q.minOutAmount ?? '0', p.outDec)} ${so}${fee}`].join('\n');
  }
  const rows = routesAfterFee(q);
  const chosen = rows.find((v) => v.chosen);
  const lines = [head, `Route: ${chosen?.name ?? q.route?.venue ?? '?'}`];
  if (rows.length) {
    lines.push(`After network fee (${rows.length} route${rows.length === 1 ? '' : 's'} compared):`);
    for (const v of rows.slice(0, 4)) lines.push(`${v.chosen ? '✓' : '•'} ${v.name}: ${fromUnits(v.net, p.outDec)} ${so}${!v.chosen && typeof v.vsChosenBps === 'number' ? ` (${v.vsChosenBps > 0 ? '+' : ''}${v.vsChosenBps} bps)` : ''}`);
  }
  lines.push(`At least ${fromUnits(q.minOutAmount, p.outDec)} ${so}${typeof q.routerFee?.bps === 'number' ? ` · router fee ${q.routerFee.bps / 100} %` : ''}`);
  const checks = [q.fairPrice?.verdict ? `Fair price: ${q.fairPrice.verdict}` : null, q.safety?.summary ? `Checks: ${q.safety.summary}` : null].filter(Boolean);
  if (checks.length) lines.push(checks.join(' · '));
  if (q.tradable === false) lines.push(`No order can be built: ${q.tradableReason ?? 'not tradable right now'}`);
  return lines.join('\n');
}

// ---- keyboards (callback data: q = pick a chain, c:<chain> = pick a pair, p:<chain>:<i> = quote that pair) ----------
const kb = (rows) => ({ inline_keyboard: rows });
export const menuKeyboard = () => kb([[{ text: '📈 Quote', callback_data: 'q' }, { text: '⛓ Chains', callback_data: 'chains' }], [{ text: '🌐 Open RouterHouse', url: APP }, { text: '❔ Help', callback_data: 'help' }]]);
export const chainKeyboard = () => kb([...Object.entries(CHAINS).reduce((rows, [k, c], i) => { if (i % 2 === 0) rows.push([]); rows.at(-1).push({ text: c.name, callback_data: `c:${k}` }); return rows; }, []), [{ text: '⬅ Menu', callback_data: 'menu' }]]);
export const pairKeyboard = (chain) => kb([...PRESETS[chain].map(([amt, a, b], i) => [{ text: `${amt} ${a} → ${b}`, callback_data: `p:${chain}:${i}` }]), [{ text: '⬅ Chains', callback_data: 'q' }]]);
export function quoteKeyboard(p, refresh) {
  const l = links(p);
  const rows = [[{ text: '🔁 Swap in app', url: l.app }]];
  if (l.share) rows[0].push({ text: '🔗 Share card', url: l.share });
  rows.push([...(refresh ? [{ text: '🔄 Refresh', callback_data: refresh }] : []), { text: '⬅ Chains', callback_data: 'q' }]);
  return kb(rows);
}

async function quoteReply(p, rh, refresh) {
  try {
    const q = await rh.quote(swapParams(p));
    return { text: quoteText(p, q), reply_markup: quoteKeyboard(p, refresh) };
  } catch (e) {
    return { text: errorText(e), reply_markup: kb([[...(refresh ? [{ text: '🔄 Try again', callback_data: refresh }] : []), { text: '⬅ Chains', callback_data: 'q' }]]) };
  }
}

async function orderText(p, rh) {
  try {
    const o = await rh.order({ ...swapParams(p), taker: p.taker });
    const so = p.symbols[1];
    // a short taker gets HTTP 200 with code INSUFFICIENT_BALANCE and transaction: null (API funds check, 2026-12-11)
    if (o.code === 'INSUFFICIENT_BALANCE') return errorText({ code: 'INSUFFICIENT_BALANCE' });
    if (p.chain === 'solana') {
      if (!o.transaction) return 'RouterHouse built no transaction for this swap.';
      return [`Unsigned transaction for ${p.taker} (base64, ${String(o.transaction).length} characters):`, String(o.transaction).slice(0, 80) + '…', `You get at least ${fromUnits(o.otherAmountThreshold ?? '0', p.outDec)} ${so}. Sign it in your own wallet; check it there first.`].join('\n');
    }
    if (o.tradable === false && !o.transaction && !(o.approvals ?? []).length) return `No order was built: ${o.tradableReason ?? 'not tradable right now'}`;
    const steps = o.transaction ? [o.transaction] : (o.approvals ?? []).map((a) => a.transaction);
    const head = o.transaction ? 'Sign this transaction in your own wallet:' : `First ${steps.length} approval step(s), then send /order again:`;
    return [head, ...steps.map((s, i) => `${i + 1}. to ${s.to}\n   value ${s.value ?? '0'}\n   data ${String(s.data).slice(0, 66)}…`), `You get at least ${fromUnits(o.minOutAmount ?? '0', p.outDec)} ${so}. Check it in your wallet before you sign.`].join('\n');
  } catch (e) { return errorText(e); }
}

async function chainsText(rh) {
  try {
    const list = await rh.chains();
    const rows = (Array.isArray(list) ? list : list?.chains ?? []).filter((c) => c.status !== 'unavailable');
    if (rows.length) return ['Chains RouterHouse serves now:', ...rows.map((c) => `• ${c.name}${typeof c.venues === 'number' ? `: ${c.venues} venue${c.venues === 1 ? '' : 's'}` : ''}`)].join('\n');
  } catch { /* fall through to the list this bot knows */ }
  return ['Chains this bot knows:', ...Object.values(CHAINS).map((c) => `• ${c.name}`)].join('\n');
}

const WELCOME = `RouterHouse swap quotes.\nPick a chain and a pair: you see the route, every route compared after its network fee, and the least you get.\n\n${RULE}`;
const send = (chat_id, text, reply_markup) => ({ method: 'sendMessage', params: { chat_id, text, disable_web_page_preview: true, ...(reply_markup ? { reply_markup } : {}) } });

/** One Telegram update -> the Bot API calls to make, in order. Never throws. */
export async function handleUpdate(update, rh) {
  const cq = update?.callback_query;
  if (cq) {
    const chat_id = cq.message?.chat?.id; const message_id = cq.message?.message_id; const d = String(cq.data ?? '');
    const out = [{ method: 'answerCallbackQuery', params: { callback_query_id: cq.id } }]; // always answered: the button stops spinning
    if (chat_id === undefined || message_id === undefined) return out;
    const edit = (text, reply_markup) => out.push({ method: 'editMessageText', params: { chat_id, message_id, text, disable_web_page_preview: true, ...(reply_markup ? { reply_markup } : {}) } });
    let m;
    if (d === 'menu') edit(WELCOME, menuKeyboard());
    else if (d === 'help') edit(HELP, kb([[{ text: '⬅ Menu', callback_data: 'menu' }]]));
    else if (d === 'q') edit('Pick a chain:', chainKeyboard());
    else if (d === 'chains') edit(await chainsText(rh), kb([[{ text: '📈 Quote', callback_data: 'q' }, { text: '⬅ Menu', callback_data: 'menu' }]]));
    else if ((m = d.match(/^c:(\w+)$/)) && PRESETS[m[1]]) edit(`Pick a pair on ${CHAINS[m[1]].name}:`, pairKeyboard(m[1]));
    else if ((m = d.match(/^p:(\w+):(\d)$/)) && PRESETS[m[1]]?.[Number(m[2])]) {
      const [amt, a, b] = PRESETS[m[1]][Number(m[2])];
      const r = await quoteReply(parse(`/quote ${amt} ${a} ${b} ${m[1]}`), rh, d);
      edit(r.text, r.reply_markup);
    } else edit(WELCOME, menuKeyboard());
    return out;
  }
  const msg = update?.message;
  if (!msg?.text || msg.from?.is_bot) return [];
  const chat_id = msg.chat.id; const t = msg.text.trim(); const cmd = t.split(/\s+/)[0].replace(/@\w+$/, '');
  if (cmd === '/start') return [send(chat_id, WELCOME, menuKeyboard())];
  if (cmd === '/chains') return [send(chat_id, await chainsText(rh), kb([[{ text: '📈 Quote', callback_data: 'q' }]]))];
  if (cmd === '/quote' && t.split(/\s+/).length === 1) return [send(chat_id, 'Pick a chain:', chainKeyboard())];
  if (cmd === '/quote' || cmd === '/order') {
    // An order shows a wallet address and a transaction: keep it out of groups.
    if (cmd === '/order' && msg.chat.type && msg.chat.type !== 'private') return [send(chat_id, 'Orders only in a private chat with me. /quote works here.')];
    const p = parse(t);
    if (p.error) return [send(chat_id, p.error)];
    if (cmd === '/order') return [send(chat_id, await orderText(p, rh))];
    const r = await quoteReply(p, rh, null);
    return [send(chat_id, r.text, r.reply_markup)];
  }
  if (msg.chat.type && msg.chat.type !== 'private' && !t.startsWith('/')) return []; // stay quiet in groups unless asked
  return [send(chat_id, HELP, menuKeyboard())];
}

/** text of a message -> reply text (the dry run and simple wires use this). */
export async function handle(text, rh) {
  const calls = await handleUpdate({ message: { text: String(text ?? ''), chat: { id: 0, type: 'private' } } }, rh);
  return calls.map((c) => c.params.text).join('\n');
}

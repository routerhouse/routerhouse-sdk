// A Discord bot on RouterHouse: the logic, with no Discord and no network in it (server.mjs is the wire).
// Slash commands answered with embeds and link buttons:
//   /quote chain:Base sell:ETH buy:USDC amount:0.1    the route and every route compared after its network fee
//   /venues chain:Base                                the venues RouterHouse routes through on that chain today
// It quotes only. It never holds a key, never signs, never sends: the "Swap in app" button opens RouterHouse, where the
// user's own wallet signs. `rh` is a client with quote(), venues() and chains() (rh.mjs here, or @routerhouse/sdk).
export const APP = 'https://app.routerhouse.xyz/';
export const API = 'https://api.routerhouse.xyz';
const NATIVE = '0x0000000000000000000000000000000000000000';

export const CHAINS = {
  base: { id: 8453, name: 'Base' },
  bnb: { id: 56, name: 'BNB Chain' },
  robinhood: { id: 4663, name: 'Robinhood Chain' },
  elysium: { id: 99901, name: 'Kinetiq Elysium' },
  anubis: { id: 6714, name: 'Anubis' },
  solana: { id: 'solana', name: 'Solana' },
};
/** chain key -> symbol -> [address or mint, decimals]. A 0x address (EVM) is accepted too when you pass its decimals. */
export const TOKENS = {
  base: { ETH: [NATIVE, 18], USDC: ['0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 6], WETH: ['0x4200000000000000000000000000000000000006', 18] },
  bnb: { BNB: [NATIVE, 18], USDT: ['0x55d398326f99059fF775485246999027B3197955', 18] },
  robinhood: { ETH: [NATIVE, 18], USDG: ['0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168', 6] },
  elysium: { HYPE: [NATIVE, 18], USDC: ['0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65', 6] },
  anubis: { gasDAI: [NATIVE, 18], DAI: ['0x83fd06f0846d9d90b3016bf670efe2e0b11cde14', 18] },
  solana: { SOL: ['So11111111111111111111111111111111111111112', 9], USDC: ['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 6] },
};
const chainChoices = Object.entries(CHAINS).map(([value, c]) => ({ name: c.name, value }));

/** The slash commands register.mjs sends to Discord. */
export const COMMANDS = [
  { name: 'quote', description: 'A swap quote on RouterHouse: the route and every route compared', type: 1, options: [
    { name: 'chain', description: 'Chain', type: 3, required: true, choices: chainChoices },
    { name: 'sell', description: 'Token you sell, e.g. ETH', type: 3, required: true, max_length: 12 },
    { name: 'buy', description: 'Token you buy, e.g. USDC', type: 3, required: true, max_length: 12 },
    { name: 'amount', description: 'How much you sell, e.g. 0.1', type: 3, required: true, max_length: 24 },
  ] },
  { name: 'venues', description: 'Venues RouterHouse routes through on a chain today', type: 1, options: [
    { name: 'chain', description: 'Chain', type: 3, required: true, choices: chainChoices },
  ] },
];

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

/** Options of /quote -> what to ask, or { error }. */
export function parseQuote(o) {
  const chain = String(o.chain ?? '').toLowerCase();
  if (!CHAINS[chain]) return { error: `Unknown chain. Use: ${Object.keys(CHAINS).join(', ')}` };
  const t = TOKENS[chain]; const sym = (x) => Object.keys(t).find((k) => k.toUpperCase() === String(x ?? '').toUpperCase()) ?? String(x ?? '').toUpperCase(); const a = sym(o.sell); const b = sym(o.buy);
  if (!t[a] || !t[b] || a === b) return { error: `Tokens on ${CHAINS[chain].name}: ${Object.keys(t).join(', ')}` };
  const units = toUnits(o.amount, t[a][1]);
  if (!units) return { error: 'That is not an amount.' };
  return { chain, chainId: CHAINS[chain].id, input: t[a][0], output: t[b][0], outDec: t[b][1], units, symbols: [a, b], amount: String(o.amount) };
}
export const swapParams = (p) => (p.chain === 'solana'
  ? { chainId: 'solana', inputMint: p.input, outputMint: p.output, amount: p.units }
  : { chainId: p.chainId, inputToken: p.input, outputToken: p.output, amount: p.units });

/** Every route the router compared, most output after its network fee first (the router ranks on netOutAmount). */
export function routesAfterFee(q) {
  return (q.venues ?? []).map((v) => ({ name: v.name ?? v.venue, net: BigInt(v.netOutAmount ?? v.outAmount), chosen: Boolean(v.chosen), vsChosenBps: v.vsChosenBps ?? null }))
    .sort((x, y) => (y.net > x.net ? 1 : y.net < x.net ? -1 : 0));
}
export function links(p) {
  if (p.chain === 'solana' || p.output === NATIVE) return { app: APP, share: null };
  return { app: `${APP}embed/swap/?chain=${p.chainId}&buy=${p.output}&lock=buy`, share: `${API}/s/swap?chain=${p.chainId}&buy=${p.output}` };
}
export function errorText(e) {
  const code = e?.code ?? '';
  if (code === 'BUSY' || code === 'RATE_LIMITED' || e?.status === 429 || e?.status === 503) return `RouterHouse is busy right now.${e?.retryAfter ? ` Try again in ${Math.ceil(e.retryAfter)} s.` : ' Try again in a moment.'}`;
  if (code === 'NETWORK' || code === 'TIMEOUT') return 'Could not reach RouterHouse. Try again in a moment.';
  if (code === 'NO_ROUTE') return 'No route for this pair right now.';
  if (code === 'FAIR_PRICE_REFUSED') return 'The route is too far from the reference price, so RouterHouse offers no order for it.';
  return `RouterHouse could not do that: ${code} ${String(e?.message ?? e).slice(0, 120)}`.trim();
}
const linkRow = (buttons) => [{ type: 1, components: buttons.filter((b) => b.url).map((b) => ({ type: 2, style: 5, label: b.label, url: b.url })) }];
const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));

/** The message for a quote: one embed and a row of link buttons. */
export function quoteMessage(p, q) {
  const [si, so] = p.symbols; const l = links(p);
  const fields = [];
  let route;
  if (p.chain === 'solana') {
    route = (q.routePlan ?? []).map((x) => x.venue ?? x.label).filter(Boolean).join(' + ') || 'one route';
    fields.push({ name: 'At least', value: `${fromUnits(q.otherAmountThreshold ?? q.minOutAmount ?? '0', p.outDec)} ${so}`, inline: true });
    if (q.gullyFee?.feeBps !== undefined) fields.push({ name: 'Router fee', value: `${q.gullyFee.feeBps / 100} %`, inline: true });
  } else {
    const rows = routesAfterFee(q);
    route = rows.find((v) => v.chosen)?.name ?? q.route?.venue ?? '?';
    if (rows.length) fields.push({ name: `After network fee (${rows.length} route${rows.length === 1 ? '' : 's'} compared)`, value: cut(rows.slice(0, 6).map((v) => `${v.chosen ? '✓' : '•'} ${v.name}: ${fromUnits(v.net, p.outDec)} ${so}${!v.chosen && typeof v.vsChosenBps === 'number' ? ` (${v.vsChosenBps > 0 ? '+' : ''}${v.vsChosenBps} bps)` : ''}`).join('\n'), 1024) });
    fields.push({ name: 'At least', value: `${fromUnits(q.minOutAmount, p.outDec)} ${so}`, inline: true });
    if (typeof q.routerFee?.bps === 'number') fields.push({ name: 'Router fee', value: `${q.routerFee.bps / 100} %`, inline: true });
    if (q.fairPrice?.verdict) fields.push({ name: 'Fair price', value: cut(`${q.fairPrice.verdict}${q.fairPrice.text ? `: ${q.fairPrice.text}` : ''}`, 300), inline: false });
    if (q.safety?.summary) fields.push({ name: 'Checks', value: cut(`${q.safety.summary}${q.safety.summaryText ? `: ${q.safety.summaryText}` : ''}`, 300), inline: false });
    if (q.tradable === false) fields.push({ name: 'No order can be built', value: cut(q.tradableReason ?? 'not tradable right now', 300), inline: false });
  }
  return {
    embeds: [{ title: cut(`${p.amount} ${si} → ${fromUnits(q.outAmount, p.outDec)} ${so} on ${CHAINS[p.chain].name}`, 256), description: `Route: ${route}`, fields, footer: { text: 'A quote, not an order. Your own wallet signs in the app.' } }],
    components: linkRow([{ label: 'Swap in app', url: l.app }, { label: 'Share card', url: l.share }]),
  };
}

/** The message for /venues: what is routed today (`enabled`), by how it is reached. A venue that is off is left out. */
export function venuesMessage(chain, list) {
  const all = Array.isArray(list) ? list : list?.venues ?? [];
  const on = all.filter((v) => v.enabled !== false && v.status !== 'off' && !v.paused); // a paused venue is not switched on
  const line = (v) => `• ${v.name ?? v.id}${v.status === 'testing' ? ' (testing)' : ''}`;
  const core = on.filter((v) => v.via === 'gully-core-pools'); const outside = on.filter((v) => v.via !== 'gully-core-pools');
  const fields = [];
  if (outside.length) fields.push({ name: `Venues (${outside.length})`, value: cut(outside.map(line).join('\n'), 1024) });
  if (core.length) fields.push({ name: `Gully Core pools (${core.length})`, value: cut(core.map(line).join('\n'), 1024) });
  return {
    embeds: [{ title: `Venues on ${CHAINS[chain].name}`, description: on.length ? `${on.length} switched on now. Every quote compares them.` : 'No venue is routed on this chain right now.', fields }],
    components: linkRow([{ label: 'Open RouterHouse', url: APP }]),
  };
}

const options = (data) => Object.fromEntries((data?.options ?? []).map((o) => [o.name, o.value]));
const plain = (content) => ({ content, embeds: [], components: [] });

/** A slash command -> the message to show. Never throws. */
export async function commandMessage(interaction, rh) {
  const name = interaction?.data?.name; const o = options(interaction?.data);
  try {
    if (name === 'quote') {
      const p = parseQuote(o);
      if (p.error) return plain(p.error);
      return quoteMessage(p, await rh.quote(swapParams(p)));
    }
    if (name === 'venues') {
      const chain = String(o.chain ?? '').toLowerCase();
      if (!CHAINS[chain]) return plain(`Unknown chain. Use: ${Object.keys(CHAINS).join(', ')}`);
      return venuesMessage(chain, await rh.venues(CHAINS[chain].id));
    }
    return plain('Commands: /quote and /venues.');
  } catch (e) { return plain(errorText(e)); }
}

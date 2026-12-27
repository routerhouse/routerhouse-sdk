// RouterHouse demo kit, core: chains, tokens, amounts, the fee settings and one quote function for every demo.
// No framework and no build step. The only import is the RouterHouse SDK (./sdk.js).
//
// Rules every demo keeps:
//   - quotes and orders come from the live Order API; when it cannot be reached the page says so and shows no numbers;
//   - the visitor's own wallet signs; nothing here ever sees a key;
//   - the fair-price verdict, the pre-sign checks and the fees are shown before anything is signed.
import { RouterHouse, DEFAULT_TOKENS, SOLANA_TOKENS, isRouterHouseError } from './sdk.js';
import { solanaImpactBps } from './impact.js';

export const KIT = new URL('.', import.meta.url).href;
// reads are retried on 429 / 503 / network errors (the SDK honours Retry-After): a busy moment on the keyless per-IP limit
// is waited out, not shown as an outage (demo deploy 2026-12-13: three live-check failures were 429s, not a down API)
// An answer that says the API is not there (network, timeout, 502+) is reported at once through onOffline, while the
// retry still runs: the page says "not reachable" right away and clears it when an answer lands. A 429 is never reported.
export const onOffline = new Set();
export const rh = new RouterHouse({ timeoutMs: 20000, retries: 3, onRetry: ({ error }) => { if (toDemoError(error).offline) onOffline.forEach((f) => f()); } });
export const NATIVE = '0x0000000000000000000000000000000000000000';
export const SOL = 'So11111111111111111111111111111111111111112';
export const REPO = 'https://github.com/routerhouse/routerhouse-sdk';

/** Chains the demos offer. Names and explorers are replaced by the API's own list when it answers (liveChains). */
export const CHAINS = [
  { id: 8453, key: 'base', name: 'Base', family: 'evm', mark: 'base.svg', native: 'ETH', explorer: 'https://basescan.org' },
  { id: 56, key: 'bnb', name: 'BNB Chain', family: 'evm', mark: 'bnb.svg', native: 'BNB', explorer: 'https://bscscan.com' },
  { id: 4663, key: 'robinhood', name: 'Robinhood Chain', family: 'evm', mark: 'robinhood.svg', native: 'ETH', explorer: 'https://robinhoodchain.blockscout.com' },
  { id: 99901, key: 'elysium', name: 'Kinetiq Elysium', family: 'evm', mark: 'elysium.svg', native: 'HYPE', explorer: 'https://elysium.kinetiq.xyz/explorer' },
  // Anubis is offered only while the live /v1/chains lists it (servedChains): no list on the page is hard-coded
  { id: 6714, key: 'anubis', name: 'Anubis', family: 'evm', mark: 'anubis.svg', native: 'gasDAI', explorer: '', liveOnly: true },
  // Ethereum: quotes; its swaps open when /v1/chains says ordersOpen (chain.ordersOpen, read in liveChains)
  { id: 1, key: 'ethereum', name: 'Ethereum', family: 'evm', mark: 'ethereum.svg', native: 'ETH', explorer: 'https://etherscan.io', liveOnly: true },
  { id: 'solana', key: 'solana', name: 'Solana', family: 'solana', mark: 'solana.svg', native: 'SOL', explorer: 'https://solscan.io' },
];
/** The chains the live /v1/chains answer lists as live, in the API's order, each with its official mark. Nothing else is offered. */
export const servedChains = (list) => (list ?? []).filter((c) => c.status === 'live').map((c) => chainOf(c.chainId)).filter(Boolean);
export const chainOf = (id) => CHAINS.find((c) => String(c.id) === String(id) || c.key === String(id).toLowerCase()) ?? null;
export const txUrl = (chain, hash) => (chain.explorer ? `${chain.explorer}/tx/${hash}` : '');

const TOKEN_MARK = { ETH: 'eth.svg', WETH: 'eth.svg', USDC: 'usdc.svg', USDT: 'usdt.svg', USDG: 'usdg.png', BNB: 'bnb.svg', WBNB: 'bnb.svg', SOL: 'sol.svg', DEEP: 'deep.png' };
const EXTRA = { 1: [{ address: NATIVE, symbol: 'ETH', decimals: 18 }, { address: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', symbol: 'USDC', decimals: 6 }, { address: '0xdac17f958d2ee523a2206206994597c13d831ec7', symbol: 'USDT', decimals: 6 }, { address: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', symbol: 'WETH', decimals: 18 }],
  99901: [{ address: '0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65', symbol: 'USDC', decimals: 6 }] };
const mk = (chain, id, symbol, decimals) => ({ chain: chain.id, id, symbol, decimals, native: id === NATIVE || id === SOL,
  mark: TOKEN_MARK[symbol] ? `${KIT}marks/tokens/${TOKEN_MARK[symbol]}` : symbol.includes('HYPE') ? `${KIT}marks/chains/elysium.svg` : null });

/** A short token list per chain (from the SDK). Any other EVM token works by address: see tokenByAddress. */
export function tokensOf(chainId) {
  const chain = chainOf(chainId);
  if (!chain) return [];
  if (chain.family === 'solana') return SOLANA_TOKENS.map((t) => mk(chain, t.mint, t.symbol, t.decimals));
  return [...(DEFAULT_TOKENS[chain.id] ?? []), ...(EXTRA[chain.id] ?? [])].map((t) => mk(chain, t.address, t.symbol, t.decimals));
}
export function findToken(chainId, s) {
  const l = String(s).toLowerCase();
  return tokensOf(chainId).find((t) => t.symbol.toLowerCase() === l || t.id.toLowerCase() === l) ?? null;
}
/** An EVM token that is not in the short list: symbol and decimals from the API's coin facts. */
export async function tokenByAddress(chainId, address, signal) {
  const chain = chainOf(chainId);
  if (!chain || chain.family !== 'evm' || !/^0x[0-9a-fA-F]{40}$/.test(address)) return null;
  const known = findToken(chainId, address);
  if (known) return known;
  const f = await api(`/v1/tokens/${chain.id}/${address}`, signal);
  if (typeof f?.decimals !== 'number') return null;
  return { ...mk(chain, address.toLowerCase(), String(f.symbol ?? 'TOKEN').slice(0, 12), f.decimals), facts: f };
}

/** A GET the SDK has no method for (coin facts, prices). Same errors as the SDK. */
export async function api(path, signal, tries = 0) {
  let res;
  try { res = await fetch(rh.baseUrl + path, { headers: { accept: 'application/json' }, signal }); }
  catch (e) { if (signal?.aborted) throw e; throw Object.assign(new Error('Could not reach RouterHouse'), { name: 'RouterHouseError', code: 'NETWORK', status: 0 }); }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    // the per-IP limit without a key: wait as the API asks (Retry-After, at most 10 s) and ask again, up to 3 times, like the SDK
    if (res.status === 429 && (tries ?? 0) < 3 && !signal?.aborted) {
      const ra = Number(res.headers.get('retry-after')); const ms = Math.min(10000, ra > 0 ? ra * 1000 : 500 * 2 ** (tries ?? 0) * (0.75 + Math.random() * 0.5));
      await new Promise((r) => setTimeout(r, ms));
      return api(path, signal, (tries ?? 0) + 1);
    }
    throw Object.assign(new Error(body?.error?.message ?? `RouterHouse answered ${res.status}`), { name: 'RouterHouseError', code: body?.error?.code ?? 'INTERNAL', status: res.status });
  }
  return body;
}

// ---------- amounts ----------
// in units.js (no imports), so the review's summary and the price series are tested without a browser
import { toUnits, fromUnits, fmt, pct, short, isStable, usd } from './units.js';
export { toUnits, fromUnits, fmt, pct, short, isStable, usd };

// ---------- the demo fee ----------
let feesP;
/** fees.json: RouterHouse's own integrator fee on these demos. One file, so a release can switch EVM on without a build. */
export const loadFees = () => (feesP ??= fetch(`${KIT}fees.json`).then((r) => r.json()));

/**
 * The integrator fee parameters for one swap, and what to tell the visitor.
 *   Solana: 10 bps to the RouterHouse Squad. SOL is paid as lamports to the Squad wallet; another token goes to the
 *           Squad's token account of that mint. A pair with neither is quoted without the demo fee, and says so.
 *   EVM:    off (fees.json). Which chains take an integrator fee is only ever read from GET /v1/chains
 *           (integratorFees.open): a list written here goes out of date the day a chain opens.
 */
export function feeParams(fees, chain, tin, tout) {
  if (chain.family === 'solana') {
    const s = fees.solana;
    if (!s?.enabled) return { params: {}, state: { kind: 'off', text: 'No demo fee on this swap.' } };
    const pick = (mint, mode) => (mint === SOL ? { feeAccount: s.wallet, platformFeeMode: mode } : s.tokenAccounts?.[mint] ? { feeAccount: s.tokenAccounts[mint], platformFeeMode: mode } : null);
    const p = pick(tin.id, 'inputMint') ?? pick(tout.id, 'outputMint');
    if (!p) return { params: {}, state: { kind: 'off', text: 'No demo fee on this pair (RouterHouse holds no account for either token).' } };
    return { params: { platformFeeBps: fees.bps, ...p }, state: { kind: 'asked', bps: fees.bps, to: s.wallet } };
  }
  const e = fees.evm; const to = e?.recipients?.[String(chain.id)];
  if (!e?.enabled || !to) return { params: {}, state: { kind: 'evm-off', text: 'No demo fee on this swap: these demos charge none on EVM chains.' } };
  return { params: { platformFeeBps: fees.bps, feeRecipient: to }, state: { kind: 'asked', bps: fees.bps, to } };
}

// ---------- one quote, any chain ----------
export class DemoError extends Error {
  constructor(message, code, offline = false) { super(message); this.code = code; this.offline = offline; }
}
const PLAIN = {
  NETWORK: 'The RouterHouse API is not reachable right now.', TIMEOUT: 'The RouterHouse API did not answer in time.',
  NO_ROUTE: 'No route for this pair and amount.', RATE_LIMITED: 'Too many requests from this network. Try again in a moment.',
  BUSY: 'The router is busy. Try again in a moment.', INSUFFICIENT_BALANCE: 'This wallet does not hold enough for the swap and the network fee.',
};
export function toDemoError(e) {
  if (e instanceof DemoError) return e;
  if (isRouterHouseError(e) || e?.name === 'RouterHouseError') {
    const offline = e.code === 'NETWORK' || e.code === 'TIMEOUT' || e.status >= 502;
    return new DemoError(PLAIN[e.code] ?? e.message, e.code, offline);
  }
  if (e?.code === 4001 || /reject|denied|cancel/i.test(String(e?.message))) return new DemoError('You closed the wallet without signing. Nothing was sent.', 'USER_REJECTED');
  return new DemoError(String(e?.message ?? e).slice(0, 200), 'ERROR');
}

/**
 * Quote (or, with `taker` and `order: true`, a ready-to-sign order) in one shape for every chain:
 *   { chain, tin, tout, inAmount, outAmount, minOut, slippageBps, impactBps, venues[], chosen, rankingText,
 *     routerFee, demoFee, network, fair, safety, tradable, reason, notes[], raw, ms, at, params }
 */
export async function quote({ chainId, tin, tout, amount, taker, order = false, slippageBps = 'auto', signal }) {
  const chain = chainOf(chainId);
  const fees = await loadFees();
  let fee = feeParams(fees, chain, tin, tout);
  const sol = chain.family === 'solana';
  const base = sol ? { chainId: 'solana', inputMint: tin.id, outputMint: tout.id, amount: amount.toString(), slippageBps }
    : { chainId: chain.id, inputToken: tin.id, outputToken: tout.id, amount: amount.toString(), slippageBps };
  const ask = (p) => (order ? rh.order({ ...p, taker }, signal) : rh.quote(p, signal));
  const t0 = performance.now();
  let raw; let params = { ...base, ...fee.params };
  try {
    raw = await ask(params);
  } catch (e0) {
    let e = e0;
    // The API cannot be reached: show the last recorded answer for this pair when there is one. It is labelled
    // "Recorded" with its date everywhere, its amount is the recorded one, and nothing can be signed from it.
    if (!order && toDemoError(e).offline) {
      const rec = (await loadRecorded())?.quotes?.[`${chain.id}:${tin.symbol}>${tout.symbol}`];
      if (rec) { const q = (sol ? normSolana : normEvm)(rec.raw, { chain, tin, tout, fee, ms: 0, params, taker }); return { ...q, recorded: { at: rec.at }, tradable: false, reason: 'This is a recorded quote. Signing opens again when the API answers.', at: Date.parse(rec.at) }; }
    }
    // The chain does not take an integrator fee yet: quoted without it and the page says so.
    if (fee.state.kind === 'asked' && ['NOT_SUPPORTED_YET', 'NOT_OPEN_YET'].includes(e?.code)) {
      fee = { params: {}, state: { kind: 'evm-off', text: `No demo fee: integrator fees are not open on ${chain.name} yet.` } };
      params = { ...base };
      try { raw = await ask(params); } catch (e2) { throw toDemoError(e2); }
    } else throw toDemoError(e);
  }
  const ms = Math.round(performance.now() - t0);
  // Since the API's funds check (2026-12-11) a short taker gets HTTP 200 with code INSUFFICIENT_BALANCE, issues and
  // transaction: null, not a 409. Same plain state as before: nothing can be signed.
  if (order && raw?.code === 'INSUFFICIENT_BALANCE') throw new DemoError(PLAIN.INSUFFICIENT_BALANCE, 'INSUFFICIENT_BALANCE');
  return sol ? normSolana(raw, { chain, tin, tout, fee, ms, params, taker }) : normEvm(raw, { chain, tin, tout, fee, ms, params, taker });
}

function normEvm(q, { chain, tin, tout, fee, ms, params, taker }) {
  const venues = (q.venues ?? []).map((v) => ({ id: v.venue, name: v.name ?? v.venue, out: v.outAmount, net: v.netOutAmount ?? v.outAmount, gas: v.gasCostInOutputToken ?? null, chosen: Boolean(v.chosen), vs: v.vsChosenBps ?? null, via: v.via }));
  const chosen = venues.find((v) => v.chosen) ?? null;
  const rf = q.routerFee ?? {};
  const feeTok = String(rf.token ?? '').toLowerCase() === String(tout.id).toLowerCase() ? tout : tin;
  const pf = q.platformFee;
  const demoFee = fee.state.kind === 'asked' && pf && pf.supported !== false && pf.amount
    ? { kind: 'charged', bps: pf.bps ?? fee.state.bps, amount: pf.amount, token: String(pf.token ?? '').toLowerCase() === String(tout.id).toLowerCase() ? tout : tin, to: fee.state.to }
    : { kind: 'off', text: fee.state.kind === 'asked' ? (pf?.note ?? 'No demo fee on this swap.') : fee.state.text };
  return {
    family: 'evm', chain, tin, tout, taker: taker ?? null, inAmount: q.inAmount, outAmount: q.outAmount, minOut: q.minOutAmount, slippageBps: q.slippageBps, slippageRule: q.slippageMode === 'auto' ? q.slippageRule : null,
    impactBps: q.priceImpactBps ?? null, venues, chosen: chosen?.name ?? q.route?.venue ?? '', rankingText: q.ranking?.text ?? null,
    routerFee: { bps: rf.bps ?? null, amount: rf.amount ?? null, token: feeTok, note: rf.note ?? null },
    demoFee, network: q.gas?.costNative ? { amount: q.gas.costNative, symbol: chain.native, decimals: 18 } : null,
    fair: q.fairPrice ? { verdict: q.fairPrice.verdict, code: q.fairPrice.code, text: q.fairPrice.text, deviationBps: q.fairPrice.deviationBps ?? null } : null,
    safety: q.safety ? { summary: q.safety.summary, text: q.safety.summaryText ?? '', risks: q.safety.risks ?? [], notChecked: q.safety.notChecked ?? [] } : null,
    stock: q.stockLinked?.text ?? null,
    // a chain whose swaps are not open yet still answers quotes: the page shows the price and says so, before a wallet is asked
    tradable: q.tradable !== false && q.fairPrice?.verdict !== 'refuse' && chain.ordersOpen !== false, reason: chain.ordersOpen === false ? `Quotes on ${chain.name} are live. Swaps: Soon.` : q.tradableReason ?? (q.fairPrice?.verdict === 'refuse' ? q.fairPrice.text : null),
    notes: q.notes ?? [], contract: q.route?.contract ?? null, expiresAt: q.expiresAt ?? null,
    approvals: q.approvals ?? null, transaction: q.transaction ?? null, next: q.next ?? null, raw: q, ms, at: Date.now(), params,
  };
}

function normSolana(q, { chain, tin, tout, fee, ms, params, taker }) {
  const legs = (q.routePlan ?? []).map((l) => l.venue ?? l.swapInfo?.label ?? 'venue');
  const tokOf = (mint) => (mint === tout.id ? tout : tin);
  const feeOf = (f) => (f && BigInt(f.amount ?? 0) > 0n && !['none', 'not_configured', 'no_fee_account'].includes(f.status ?? 'charged') ? { amount: f.amount, bps: f.feeBps, token: tokOf(f.mint) } : null);
  const g = feeOf(q.gullyFee); const p = feeOf(q.platformFee);
  const why = { none: 'No router fee on this route (Gully Core pool).', not_configured: 'The router fee is not collected right now.', no_fee_account: 'The router fee is skipped on this pair (no fee account).' };
  return {
    family: 'solana', chain, tin, tout, taker: taker ?? null, inAmount: q.inAmount, outAmount: q.outAmount, minOut: q.otherAmountThreshold, slippageBps: q.slippageBps, slippageRule: null,
    impactBps: solanaImpactBps(q),
    // The Solana router answers with the route it picked (routePlan), not a list of every venue it scored.
    venues: [], legs, chosen: [...new Set(legs)].join(' then '), rankingText: null,
    routerFee: g ? { bps: g.bps, amount: g.amount, token: g.token, note: 'Inside the amounts above; paid to RouterHouse in the same transaction.' } : { bps: null, amount: null, token: tin, note: why[q.gullyFee?.status] ?? 'No router fee on this route.' },
    demoFee: p && fee.state.kind === 'asked' ? { kind: 'charged', bps: p.bps, amount: p.amount, token: p.token, to: fee.state.to } : { kind: 'off', text: fee.state.kind === 'asked' ? 'The demo fee was not taken on this route.' : fee.state.text },
    network: null, fair: q.fairPrice ? { verdict: q.fairPrice.verdict, code: q.fairPrice.code, text: q.fairPrice.text, deviationBps: q.fairPrice.deviationBps ?? null } : null,
    safety: q.safety ? { summary: q.safety.summary, text: q.safety.summaryText ?? '', risks: q.safety.risks ?? [], notChecked: q.safety.notChecked ?? [] } : null,
    stock: null, tradable: q.tradable !== false, reason: q.tradableReason ?? null, notes: q.notes ?? [], contract: null, expiresAt: null,
    approvals: null, transaction: q.transaction ?? null, next: null, raw: q, ms, at: Date.now(), params,
  };
}

let recP;
/** recorded.json: one real answer per default pair, shown only while the API is unreachable (labelled Recorded). */
export const loadRecorded = () => (recP ??= fetch(`${KIT}recorded.json`).then((r) => r.json()).catch(() => null));

/** USD value of the output when one side is a dollar stablecoin (the only prices these pages state). */
export function usdOf(q) {
  if (isStable(q.tout)) return Number(fromUnits(q.outAmount, q.tout.decimals));
  if (isStable(q.tin)) return Number(fromUnits(q.inAmount, q.tin.decimals));
  return null;
}
/** { pay, get } in US dollars when one side is a dollar stablecoin (the other side is valued through it); else null. */
export function usdSides(q) { const v = usdOf(q); return v === null ? null : { pay: v, get: v }; }
/** Output per one input token. */
export const priceOf = (q) => Number(fromUnits(q.outAmount, q.tout.decimals)) / Number(fromUnits(q.inAmount, q.tin.decimals));

/** The share card of a coin (a page chat apps unfurl). EVM tokens only; null for a native coin or Solana. */
export function shareLink(q) {
  if (q.chain.family !== 'evm' || q.tout.native) return null;
  return `${rh.baseUrl}/s/swap?chain=${q.chain.id}&buy=${q.tout.id}&lock=buy`;
}

/** Is the API up? Resolves with the live chain list, or null when it cannot be reached. */
let liveP;
export function liveChains(force = false) {
  if (force) liveP = null;
  return (liveP ??= rh.chains().then((list) => {
    for (const c of list) { const mine = chainOf(c.chainId); if (mine) { mine.live = c.status === 'live'; mine.routerFeeBps = c.routerFeeBps ?? null; mine.venues = c.venues ?? null; mine.ordersOpen = c.ordersOpen ?? null; if (c.explorer) mine.explorer = c.explorer.replace(/\/$/, ''); } }
    return list;
  }).catch((e) => {
    // "not reachable" only when the API does not answer (network, timeout, 502+). An answer such as 429 (the keyless per-IP
    // limit) means it is up: no banner, ask again on the next call.
    liveP = null;
    return toDemoError(e).offline ? null : [];
  }));
}

// ---------- live price points kept in this browser ----------
/**
 * The price of each live quote, kept in this browser for 24 hours, so a returning visitor sees a line at once.
 * Only live quotes are kept (never a recorded one); nothing leaves the browser.
 *   const px = pricePoints('8453:ETH>USDC'); px.all(); px.add(price);
 */
export function pricePoints(key, { keepMs = 24 * 3600e3, max = 400 } = {}) {
  const k = `rh-demo-px:${key}`;
  const read = () => { try { const a = JSON.parse(localStorage.getItem(k) ?? '[]'); const t0 = Date.now() - keepMs; return Array.isArray(a) ? a.filter((p) => Array.isArray(p) && p[0] > t0 && Number.isFinite(p[1])) : []; } catch { return []; } };
  let pts = read();
  return {
    all: () => pts.slice(),
    add(v) { if (!Number.isFinite(v) || v <= 0) return; pts.push([Date.now(), v]); if (pts.length > max) pts = pts.slice(-max); try { localStorage.setItem(k, JSON.stringify(pts)); } catch { /* storage full or off: the line still draws for this visit */ } },
  };
}

// ---------- price history ----------
/**
 * A token's price history in US dollars: the API's own candles (GET /v1/launchpad/tokens/<chain>/<address>/candles,
 * built from the trades it reads). A native coin is read through its wrapped token. null when the API has none: the
 * chart then shows live quotes only, and says so. Nothing is filled in.
 */
export async function candlesOf(chainId, token, signal) {
  const chain = chainOf(chainId); if (!chain || !token) return null;
  const t = !token.native || chain.family === 'solana' ? token : tokensOf(chain.id).find((x) => x.symbol === 'W' + token.symbol);
  if (!t) return null;
  const c = await api(`/v1/launchpad/tokens/${chain.id}/${t.id}/candles?interval=15m&limit=100`, signal);
  if (c?.priceIn !== 'usd' || !Array.isArray(c.candles) || !c.candles.length) return null;
  return { interval: c.interval ?? '15m', candles: c.candles, source: c.source ?? null, symbol: t.symbol };
}
/**
 * The market price a quote implies, output per input, with the router fee put back: the fee is a cost of the swap and
 * has its own line; drawn into the price it would show as a drop of 0.15 % where the live points join the history.
 */
export function marketPrice(q) {
  let i = BigInt(q.inAmount), o = BigInt(q.outAmount); const f = q.routerFee;
  if (f?.amount) { if (f.token === q.tout) o += BigInt(f.amount); else i -= BigInt(f.amount); }
  return i > 0n ? Number(fromUnits(o, q.tout.decimals)) / Number(fromUnits(i, q.tin.decimals)) : NaN;
}

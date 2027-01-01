/**
 * The RouterHouse MCP tools. Every tool reads; none signs, sends or holds a key of the user's wallet.
 *
 * Hard rules, enforced in code and tests:
 *  - RouterHouse's router picks the route with fixed rules. No tool asks a model to choose, rank or change a route.
 *  - build_order returns UNSIGNED transactions for the user's own wallet. Before it hands one back it checks every call:
 *    only the chain's own router contracts (Gully Core pools, the fill router), Permit2, or the input token's approve()
 *    toward them. Anything else is refused, whatever the API answered.
 *  - Everything under `data` is untrusted data: token names and symbols are third-party text.
 */
import { z } from 'zod';
import {
  RouterHouse, isRouterHouseError, resolveToken, resolveSolanaToken, parseUnits, formatUnits, chainName,
  type Chain, type Quote, type Order, type SolanaQuote, type SolanaOrder, type VenueList, type Hex, type Address,
} from '@routerhouse/sdk';
import { explainQuote, fmt, type TokenLabel } from './explain.js';
import { parseOrder, MAX_SLIPPAGE_BPS } from './parse.js';

export const PERMIT2: Record<number, string> = { 6714: '0xFB8D25F84898b6Cd01468c6cc8692cf950784838' };
export const PERMIT2_CANONICAL = '0x000000000022D473030F116dDEE9F6B43aC78BA3';
const NATIVE = '0x0000000000000000000000000000000000000000';
const SEL_APPROVE = '0x095ea7b3';
const SEL_PERMIT2_APPROVE = '0x87517c45';

export interface Ctx {
  client: RouterHouse;
  /** fetch for token reads (decimals/symbol over JSON-RPC) and the public venue listing. */
  fetch: typeof fetch;
  rpcTemplate: string;
  listingUrl: string | null;
  timeoutMs: number;
}

export class ToolError extends Error {
  constructor(readonly code: string, message: string, readonly extra: Record<string, unknown> = {}) { super(message); }
}

export interface ToolResult { data: unknown; notes?: string[] }
export interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodRawShape;
  run(ctx: Ctx, args: any): Promise<ToolResult>;
}

// ---------- inputs ----------

const chainS = z.union([z.number().int().positive(), z.string().min(1).max(40)])
  .describe('Chain: an id (8453), a name ("base", "bnb", "robinhood", "elysium", "anubis") or "solana". The live list: tool chains.');
const tokenS = (side: string) => z.string().min(2).max(64)
  .describe(`Token you ${side}: a symbol RouterHouse knows on that chain (ETH, USDC, BNB, USDT, USDG, HYPE ...), "native", or an address (EVM 0x, Solana base58 mint).`);
const amountS = z.string().regex(/^(\d+(\.\d+)?|\.\d+)$/).optional().describe('Amount you send, as a decimal ("0.5"). Decimals are read from the token.');
const amountRawS = z.string().regex(/^\d{1,78}$/).optional().describe('Amount you send in the smallest unit (wei, lamports). Give this OR amount.');
const slippageS = z.union([z.literal('auto'), z.number().int().min(0).max(MAX_SLIPPAGE_BPS)]).optional()
  .describe('Max slippage in basis points (50 = 0.5 %), or "auto" (default: 2 x price impact + 30 bps, 30..300).');
const venuesS = z.array(z.string().min(1).max(40)).max(20).optional().describe('Only these venue ids (EVM) or names (Solana). From tool venues.');
const excludeS = z.array(z.string().min(1).max(40)).max(20).optional().describe('Leave these venues out.');

const quoteShape = {
  chain: chainS,
  inputToken: tokenS('send'),
  outputToken: tokenS('receive'),
  amount: amountS,
  amountRaw: amountRawS,
  slippageBps: slippageS,
  venues: venuesS,
  excludeVenues: excludeS,
};

// ---------- helpers ----------

async function withTimeout<T>(ms: number, f: (s: AbortSignal) => Promise<T>): Promise<T> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await f(ac.signal); } finally { clearTimeout(t); }
}

async function resolveChain(ctx: Ctx, v: number | string): Promise<{ id: number | 'solana'; name: string; chain: Chain | null; chains: Chain[] }> {
  const chains = await ctx.client.getChains();
  const x = String(v).trim().toLowerCase();
  if (x === 'solana' || x === 'sol') return { id: 'solana', name: 'Solana', chain: chains.find((c) => c.chainId === 'solana') ?? null, chains };
  const evm = chains.filter((c): c is Chain & { chainId: number } => typeof c.chainId === 'number');
  const extra: Record<string, number> = { bsc: 56, binance: 56, kinetiq: 99901 };
  const hit = /^\d+$/.test(x) ? evm.find((c) => c.chainId === Number(x))
    : evm.find((c) => { const n = c.name.toLowerCase(); return n === x || n.split(/\s+/)[0] === x || (n.startsWith('kinetiq ') && n.split(/\s+/)[1] === x); })
      ?? evm.find((c) => c.chainId === extra[x]);
  if (!hit) throw new ToolError('bad_input', `RouterHouse does not serve chain "${v}".`, { served: chains.map((c) => ({ chainId: c.chainId, name: c.name })) });
  if (hit.status && hit.status !== 'live') throw new ToolError('not_available', `${hit.name} is not answering on RouterHouse right now.`);
  return { id: hit.chainId, name: hit.name, chain: hit, chains };
}

const decCache = new Map<string, { decimals: number; symbol: string }>();
async function rpcCall(ctx: Ctx, chainId: number, to: string, data: string): Promise<string | null> {
  const url = ctx.rpcTemplate.replace('{chainId}', String(chainId));
  try {
    const r = await withTimeout(Math.min(ctx.timeoutMs, 8000), (signal) => ctx.fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }),
    }));
    const j = (await r.json()) as { result?: string };
    return typeof j.result === 'string' && j.result !== '0x' ? j.result : null;
  } catch { return null; }
}

/** Symbol + decimals of an EVM token: the SDK's table, else read on chain (cached). Unreadable decimals = null. */
async function evmToken(ctx: Ctx, chainId: number, s: string, chains: Chain[]): Promise<{ address: Address; symbol: string; decimals: number | null }> {
  const t = resolveToken(chainId, s, chains as never);
  if (t) return { address: t.address, symbol: t.symbol, decimals: t.decimals };
  if (!/^0x[0-9a-fA-F]{40}$/.test(s)) {
    throw new ToolError('bad_input', `"${s}" is not a token RouterHouse knows by symbol on ${chainName(chainId, chains as never)}. Symbols are not unique on chain, so it is not guessed: give its 0x address.`);
  }
  const key = `${chainId}:${s.toLowerCase()}`;
  const hit = decCache.get(key);
  if (hit) return { address: s as Address, ...hit };
  const [d, sym] = await Promise.all([rpcCall(ctx, chainId, s, '0x313ce567'), rpcCall(ctx, chainId, s, '0x95d89b41')]);
  const short = `${s.slice(0, 6)}…${s.slice(-4)}`;
  if (!d) return { address: s as Address, symbol: short, decimals: null };
  const decimals = Number(BigInt(d.slice(0, 66)));
  let symbol = short;
  if (sym && sym.length >= 130) {
    try {
      const len = Number(BigInt('0x' + sym.slice(66, 130)));
      const txt = Buffer.from(sym.slice(130, 130 + len * 2), 'hex').toString('utf8');
      if (/^[\x20-\x7E]{1,16}$/.test(txt)) symbol = txt; // untrusted text: short and plain only
    } catch { /* keep the short address */ }
  }
  if (decCache.size > 5000) decCache.clear();
  if (decimals <= 77) decCache.set(key, { decimals, symbol });
  return { address: s as Address, symbol, decimals: decimals <= 77 ? decimals : null };
}

function solToken(s: string): { mint: string; symbol: string; decimals: number | null } {
  const t = resolveSolanaToken(s);
  if (t) return { mint: t.mint, symbol: t.symbol, decimals: t.decimals };
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) throw new ToolError('bad_input', `"${s}" is not a Solana mint (base58) or a symbol RouterHouse knows on Solana (SOL, USDC, DEEP).`);
  return { mint: s, symbol: `${s.slice(0, 4)}…${s.slice(-4)}`, decimals: null };
}

function rawAmount(a: { amount?: string; amountRaw?: string }, t: { symbol: string; decimals: number | null }): string {
  if ((a.amount === undefined) === (a.amountRaw === undefined)) throw new ToolError('bad_input', 'Give exactly one of amount (decimal) or amountRaw (smallest unit).');
  if (a.amountRaw !== undefined) {
    if (BigInt(a.amountRaw) === 0n) throw new ToolError('bad_input', 'The amount must be more than zero.');
    return a.amountRaw;
  }
  if (t.decimals === null) throw new ToolError('bad_input', `The decimals of ${t.symbol} could not be read: give amountRaw (smallest unit) instead.`);
  let v: bigint;
  try { v = parseUnits(a.amount!, t.decimals); } catch { throw new ToolError('bad_input', `Amount "${a.amount}" does not fit ${t.symbol} (${t.decimals} decimals).`); }
  if (v === 0n) throw new ToolError('bad_input', 'The amount must be more than zero.');
  return v.toString();
}

function apiError(e: unknown): ToolError {
  if (e instanceof ToolError) return e;
  if (isRouterHouseError(e)) {
    const extra: Record<string, unknown> = { apiCode: e.code, status: e.status };
    if (e.retryAfter !== undefined) extra.retryAfterSec = e.retryAfter;
    if (e.details) extra.details = e.details;
    if (e.status === 429) extra.hint = 'The per-IP limit without a key was reached. Add your Railhaus key (https://app.railhaus.xyz/dashboard/keys) as the X-API-Key header of this MCP connection, or ROUTERHOUSE_API_KEY for the local server.';
    const code = e.status === 429 ? 'rate_limited' : e.status === 503 || e.code === 'NETWORK' || e.code === 'TIMEOUT' ? 'unavailable' : e.status >= 400 && e.status < 500 ? 'refused' : 'upstream_error';
    return new ToolError(code, `RouterHouse answered ${e.code}: ${String(e.message).slice(0, 400)}`, extra);
  }
  return new ToolError('upstream_error', 'Unexpected error while asking RouterHouse.');
}

interface Prepared {
  chain: { id: number | 'solana'; name: string; chain: Chain | null; chains: Chain[] };
  tin: TokenLabel & { address: string };
  tout: TokenLabel & { address: string };
  amount: string;
}

async function prepare(ctx: Ctx, a: z.infer<z.ZodObject<typeof quoteShape>>): Promise<Prepared> {
  const chain = await resolveChain(ctx, a.chain);
  if (chain.id === 'solana') {
    const i = solToken(a.inputToken); const o = solToken(a.outputToken);
    if (i.mint === o.mint) throw new ToolError('bad_input', 'inputToken and outputToken are the same.');
    return { chain, tin: { address: i.mint, symbol: i.symbol, decimals: i.decimals }, tout: { address: o.mint, symbol: o.symbol, decimals: o.decimals }, amount: rawAmount(a, i) };
  }
  const [i, o] = await Promise.all([evmToken(ctx, chain.id, a.inputToken, chain.chains), evmToken(ctx, chain.id, a.outputToken, chain.chains)]);
  if (i.address.toLowerCase() === o.address.toLowerCase()) throw new ToolError('bad_input', 'inputToken and outputToken are the same.');
  return { chain, tin: i, tout: o, amount: rawAmount(a, i) };
}

function evmParams(p: Prepared, a: { slippageBps?: number | 'auto'; venues?: string[]; excludeVenues?: string[] }) {
  return {
    chainId: p.chain.id as number, inputToken: p.tin.address as Address, outputToken: p.tout.address as Address, amount: p.amount,
    slippageBps: a.slippageBps ?? 'auto', ...(a.venues ? { venues: a.venues } : {}), ...(a.excludeVenues ? { excludeVenues: a.excludeVenues } : {}),
  } as const;
}
function solParams(p: Prepared, a: { slippageBps?: number | 'auto'; venues?: string[]; excludeVenues?: string[] }) {
  return {
    chainId: 'solana' as const, inputMint: p.tin.address, outputMint: p.tout.address, amount: p.amount,
    slippageBps: a.slippageBps ?? 'auto', ...(a.venues ? { dexes: a.venues } : {}), ...(a.excludeVenues ? { excludeDexes: a.excludeVenues } : {}),
  };
}

export function quoteView(q: Quote, p: Prepared) {
  const venues = [...q.venues].sort((x, y) => (BigInt(y.netOutAmount) > BigInt(x.netOutAmount) ? 1 : BigInt(y.netOutAmount) < BigInt(x.netOutAmount) ? -1 : 0));
  return {
    chain: { chainId: q.chainId, name: p.chain.name },
    input: { token: q.inputToken, symbol: p.tin.symbol, decimals: p.tin.decimals, amountRaw: q.inAmount, amount: fmt(q.inAmount, p.tin) },
    output: {
      token: q.outputToken, symbol: p.tout.symbol, decimals: p.tout.decimals,
      amountRaw: q.outAmount, amount: fmt(q.outAmount, p.tout), minimumRaw: q.minOutAmount, minimum: fmt(q.minOutAmount, p.tout),
    },
    route: { venue: q.route.venue, name: venues.find((v) => v.chosen)?.name ?? q.route.venue, via: q.route.via, contract: q.route.contract, legs: q.route.legs?.length ?? 1 },
    ranking: { basis: q.ranking?.basis ?? 'netOutAmount', text: q.ranking?.text ?? 'Routes are ranked on netOutAmount: the amount out minus that route\'s network fee, in the output token.' },
    venues: venues.map((v) => ({
      venue: v.venue, name: v.name, via: v.via, chosen: v.chosen,
      outAmount: v.outAmount, networkFeeInOutputToken: v.gasCostInOutputToken,
      netOutAmount: v.netOutAmount, netOut: `${fmt(v.netOutAmount, p.tout)} after network fee`, vsChosenBps: v.vsChosenBps,
    })),
    priceImpactBps: q.priceImpactBps, slippageBps: q.slippageBps, slippageMode: q.slippageMode,
    routerFee: q.routerFee, gas: q.gas,
    fairPrice: q.fairPrice ?? null, safety: q.safety ?? null,
    tradable: q.tradable ?? true, tradableReason: q.tradableReason ?? null,
    quotedAt: q.quotedAt, expiresAt: q.expiresAt, requestId: q.requestId,
    apiNotes: q.notes,
  };
}

const pct2 = (n: number) => `${(n / 100).toFixed(2)} %`;
const impactWords = (n: number | null | undefined) => (n === null || n === undefined ? 'Not measured: compare the amount before signing.'
  : n >= 1500 ? `This trade moves the price by ${pct2(n)}: the person loses about that much and has to agree first.` : `This trade moves the price by ${pct2(n)}.`);
/** An agent never says yes for the person: no transaction, and the loss in words. */
const needsYes = (n: number) => new ToolError('needs_user_confirmation', `${impactWords(n)} Show this to the person. Only if they agree, call build_order again with acceptPriceImpactBps=${Math.min(10000, Math.ceil(n) + 100)}. Otherwise try a smaller amount.`, { priceImpactBps: n });

function solanaView(q: SolanaQuote, p: Prepared) {
  const leg0 = q.routePlan?.[0] as { inputMintDecimals?: number } | undefined;
  const legN = q.routePlan?.[q.routePlan.length - 1] as { outputMintDecimals?: number } | undefined;
  const tin = { ...p.tin, decimals: p.tin.decimals ?? (typeof leg0?.inputMintDecimals === 'number' ? leg0.inputMintDecimals : null) };
  const tout = { ...p.tout, decimals: p.tout.decimals ?? (typeof legN?.outputMintDecimals === 'number' ? legN.outputMintDecimals : null) };
  return {
    chain: { chainId: 'solana', name: 'Solana' },
    input: { mint: q.inputMint, symbol: tin.symbol, decimals: tin.decimals, amountRaw: q.inAmount, amount: fmt(q.inAmount, tin) },
    output: { mint: q.outputMint, symbol: tout.symbol, decimals: tout.decimals, amountRaw: q.outAmount, amount: fmt(q.outAmount, tout), minimumRaw: q.otherAmountThreshold, minimum: fmt(q.otherAmountThreshold, tout) },
    route: (q.routePlan ?? []).map((l) => ({ venue: l.venue ?? l.swapInfo?.label ?? null, inAmount: l.inAmount ?? null, outAmount: l.outAmount ?? null })),
    priceImpactBps: q.priceImpactBps ?? null, priceImpact: impactWords(q.priceImpactBps), slippageBps: q.slippageBps,
    routerFee: q.gullyFee, platformFee: q.platformFee, requestId: q.requestId ?? null, apiNotes: q.notes,
  };
}

// ---------- the order check: only the chain's own router contracts, Permit2, or approve() toward them ----------

const lc = (s: string | null | undefined) => (s ?? '').toLowerCase();
const word = (data: string, i: number) => '0x' + data.slice(10 + i * 64 + 24, 10 + (i + 1) * 64);

/** `inAmount`: the order's input amount (base units). Approvals must be for exactly that amount; a Permit2 allowance may run
 * at most one day (the Oriden Wallet rule). `nowSec` is the clock (tests). */
export function checkOrderCalls(chainId: number, inputToken: string, routers: { gullyCorePools: string | null; fillRouter: string | null }, calls: { to: string; data: string }[], inAmount: string, nowSec = Date.now() / 1000): string | null {
  const permit2 = lc(PERMIT2[chainId] ?? PERMIT2_CANONICAL);
  const amount = BigInt(inAmount);
  const num = (data: string, i: number) => BigInt('0x' + (data.slice(10 + i * 64, 10 + (i + 1) * 64) || '0'));
  const swapTargets = new Set([lc(routers.gullyCorePools), lc(routers.fillRouter)].filter(Boolean));
  for (const c of calls) {
    const to = lc(c.to); const sel = lc(c.data).slice(0, 10);
    if (swapTargets.has(to)) continue;
    if (to === lc(inputToken) && sel === SEL_APPROVE) {
      const spender = lc(word(c.data, 0));
      if (spender !== permit2 && !swapTargets.has(spender)) return `an approval of the input token toward ${spender}, which is not a RouterHouse router or Permit2`;
      if (c.data.length !== 10 + 128 || num(c.data, 1) !== amount) return 'an approval that is not for the exact input amount';
      continue;
    }
    if (to === permit2 && sel === SEL_PERMIT2_APPROVE) {
      const token = lc(word(c.data, 0)); const spender = lc(word(c.data, 1));
      if (token !== lc(inputToken) || !swapTargets.has(spender)) return 'a Permit2 approval for another token or another spender';
      if (c.data.length !== 10 + 256 || num(c.data, 2) !== amount) return 'a Permit2 approval that is not for the exact input amount';
      if (num(c.data, 3) > BigInt(Math.floor(nowSec) + 86400)) return 'a Permit2 approval that runs longer than one day';
      continue;
    }
    return `a call to ${to}, which is not one of this chain's RouterHouse router contracts`;
  }
  return null;
}

// ---------- tools ----------

const UNSIGNED = 'Nothing was signed or sent. Show these transactions to the user; they sign them in their own wallet.';

export const TOOLS: Tool[] = [
  {
    name: 'chains',
    title: 'RouterHouse chains',
    description: 'Chains RouterHouse routes swaps on right now (live from api.routerhouse.xyz): venue counts, the router fee, the fill router address, and the tokens it knows by symbol.',
    inputSchema: {},
    async run(ctx) {
      let chains: Chain[];
      try { chains = await ctx.client.getChains(); } catch (e) { throw apiError(e); }
      return {
        data: {
          chains: chains.map((c) => ({
            chainId: c.chainId, name: c.name, family: c.family, nativeToken: c.nativeToken, status: c.status,
            venues: c.venues, outsideVenues: c.outsideVenues, routerFeeBps: c.routerFeeBps, gullyCorePoolFeeBps: c.gullyCorePoolFeeBps,
            fillRouter: c.fillRouter?.address ?? null, ...(c.fallback ? { fromBuiltInList: true } : {}),
          })),
        },
        notes: ['The router fee is taken only on routes through outside venues; Gully Core pools pay none.'],
      };
    },
  },
  {
    name: 'venues',
    title: 'RouterHouse venues on a chain',
    description: 'Every venue (DEX or launchpad) RouterHouse can route through on one chain, how each is reached, whether it is switched on, its router fee, and, where the public venue listing has it, its checks and routed volume.',
    inputSchema: { chain: chainS },
    async run(ctx, a: { chain: number | string }) {
      const c = await resolveChain(ctx, a.chain);
      let v: VenueList;
      try { v = await ctx.client.venues(c.id); } catch (e) { throw apiError(e); }
      let listing: Record<string, Record<string, unknown>> = {};
      if (ctx.listingUrl && c.id !== 'solana') {
        try {
          const r = await withTimeout(4000, (signal) => ctx.fetch(`${ctx.listingUrl}/v1/venues`, { headers: { accept: 'application/json' }, signal }));
          const j = (await r.json()) as { venues?: Array<Record<string, unknown>> };
          for (const x of j.venues ?? []) if (x.chainId === c.id && typeof x.contract === 'string') listing[x.contract.toLowerCase()] = x;
        } catch { listing = {}; }
      }
      return {
        data: {
          chain: { chainId: v.chainId, name: c.name },
          routers: v.routers ?? null, routerFeeBps: v.routerFeeBps, routerFee: v.routerFee ?? null,
          venues: v.venues.map((x) => {
            const l = listing[lc(x.contract)];
            return {
              id: x.id, name: x.name, ...(x.label ? { label: x.label } : {}), kind: x.kind, via: x.via, contract: x.contract,
              enabled: x.enabled, routerFeeBps: x.routerFeeBps, ...(x.status ? { status: x.status } : {}), ...(x.default !== undefined ? { default: x.default } : {}),
              ...(l ? { listing: { state: l.state ?? null, checks: l.checks ?? null, profile: l.profile ?? null, routed7d: l.routed7d ?? null } } : {}),
            };
          }),
          registrySha256: v.registrySha256 ?? null,
          apiNotes: v.notes,
        },
        notes: ['A label (e.g. "Official DEX") is display only: it never changes which route is picked.'],
      };
    },
  },
  {
    name: 'quote',
    title: 'Quote a swap (venue comparison)',
    description: 'An exact-input swap quote with every route RouterHouse compared, ranked on netOutAmount (the amount out after that route\'s network fee), the fair-price check against an independent price, and the pre-sign safety checks. No transaction.',
    inputSchema: quoteShape,
    async run(ctx, a) {
      const p = await prepare(ctx, a);
      try {
        if (p.chain.id === 'solana') return { data: solanaView(await ctx.client.quote(solParams(p, a)), p) };
        const q = await ctx.client.quote(evmParams(p, a));
        return { data: quoteView(q, p), notes: ["The route was picked by the router's fixed rules, not by AI. A quote is information, not advice."] };
      } catch (e) { throw apiError(e); }
    },
  },
  {
    name: 'explain_route',
    title: 'Explain a route in plain words',
    description: 'Quotes the swap and explains the chosen route in plain words with fixed templates: which venue, why it beat the others after network fees, the minimum you get, the fair-price verdict and the safety checks. No model, no advice.',
    inputSchema: quoteShape,
    async run(ctx, a) {
      const p = await prepare(ctx, a);
      if (p.chain.id === 'solana') throw new ToolError('not_available', 'explain_route covers EVM chains; on Solana, call quote (it lists each leg and both fees).');
      let q: Quote;
      try { q = await ctx.client.quote(evmParams(p, a)); } catch (e) { throw apiError(e); }
      return { data: { explanation: explainQuote(q, p.chain.name, p.tin, p.tout), quote: quoteView(q, p) } };
    },
  },
  {
    name: 'build_order',
    title: 'Build an UNSIGNED swap order',
    description: 'A quote plus the unsigned transaction(s) for the taker\'s own wallet, simulated from the taker. When the taker must approve first, the approval transactions come back and the swap comes after them (ask again once approved), or, with batch=true for smart accounts (EIP-5792), all calls come back as one batch. Never signs or sends. Every call is checked: only RouterHouse router contracts, Permit2 or the input token\'s approve.',
    inputSchema: {
      ...quoteShape,
      taker: z.string().min(32).max(64).describe('The wallet that will sign and send (EVM 0x address or Solana base58).'),
      recipient: z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional().describe('EVM only: who receives the output (default: the taker).'),
      acceptPriceImpactBps: z.number().int().min(0).max(10000).optional().describe('Solana only: the highest price impact the PERSON agreed to, in basis points. Needed from 1500 (15 %). Never set it without asking them.'),
      batch: z.boolean().optional().describe('EVM only: true when the taker is a smart account that confirms several calls at once (approvals + swap in one batch).'),
    },
    async run(ctx, a) {
      const p = await prepare(ctx, a);
      if (p.chain.id === 'solana') {
        if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a.taker)) throw new ToolError('bad_input', 'On Solana the taker is a base58 wallet address.');
        let o: SolanaOrder;
        const yes = a.acceptPriceImpactBps ?? 0;
        try { o = await ctx.client.order({ ...solParams(p, a), taker: a.taker, ...(yes ? { acceptPriceImpactBps: yes } : {}) }); }
        catch (e) { throw isRouterHouseError(e) && e.code === 'PRICE_IMPACT_CONFIRM' ? needsYes(Number(e.details?.priceImpactBps)) : apiError(e); }
        if ((o.priceImpactBps ?? 0) >= 1500 && o.priceImpactBps! > yes) throw needsYes(o.priceImpactBps!);
        return {
          data: { ...solanaView(o, p), taker: a.taker, transaction: o.transaction, transactionEncoding: 'base64 versioned transaction', lastValidBlockHeight: o.lastValidBlockHeight ?? null },
          notes: [UNSIGNED, 'The Solana transaction was built and simulated by the RouterHouse Solana router; both fees are inside it and shown above.'],
        };
      }
      if (!/^0x[0-9a-fA-F]{40}$/.test(a.taker)) throw new ToolError('bad_input', 'On an EVM chain the taker is a 0x address.');
      const chainId = p.chain.id as number;
      let o: Order; let v: VenueList;
      try {
        [o, v] = await Promise.all([
          ctx.client.order({ ...evmParams(p, a), taker: a.taker as Address, ...(a.recipient ? { recipient: a.recipient as Address } : {}), ...(a.batch ? { batch: true } : {}) }),
          ctx.client.venues(chainId),
        ]);
      } catch (e) { throw apiError(e); }
      const routers = { gullyCorePools: v.routers?.gullyCorePools ?? null, fillRouter: v.routers?.fillRouter ?? p.chain.chain?.fillRouter?.address ?? null };
      const calls = [
        ...(o.approvals ?? []).map((x) => x.transaction),
        ...(o.transaction ? [o.transaction] : []),
        ...(o.batch?.calls ?? []),
      ];
      const bad = checkOrderCalls(chainId, p.tin.address, routers, calls, o.inAmount);
      if (bad) throw new ToolError('refused', `Not handed back: the order contained ${bad}.`, { hint: 'Nothing was signed. Report this to RouterHouse.' });
      const tx = (t: { to: string; data: string; value: string; gas?: string | null; chainId?: number }) => ({ chainId, to: t.to, data: t.data, value: t.value, ...(t.gas ? { gas: t.gas } : {}) });
      return {
        data: {
          ...quoteView(o, p),
          taker: o.taker, recipient: o.recipient, deadline: o.deadline, simulated: o.simulated,
          approvals: (o.approvals ?? []).map((x) => ({ kind: x.kind, token: x.token, spender: x.spender, amount: x.amount, transaction: tx(x.transaction) })),
          transaction: o.transaction ? tx(o.transaction) : null,
          batch: o.batch?.calls ? { calls: o.batch.calls.map((c) => ({ to: c.to, data: c.data, value: c.value })) } : null,
          orderId: o.orderId ?? null,
          next: o.next,
        },
        notes: [UNSIGNED, ...(o.transaction === null && !o.batch ? ['Send the approvals first, then call build_order again for the swap.'] : [])],
      };
    },
  },
  {
    name: 'order_status',
    title: 'Status of a sent swap',
    description: 'Whether a sent transaction is pending, succeeded or reverted, and whether it went through RouterHouse. With your API key and an orderId (from build_order), also the order state (open, filled, failed, expired).',
    inputSchema: {
      chain: chainS,
      tx: z.string().regex(/^0x[0-9a-fA-F]{64}$/).describe('Transaction hash.'),
      orderId: z.string().min(4).max(80).optional().describe('Optional: the orderId build_order returned (needs your API key on the connection).'),
    },
    async run(ctx, a: { chain: number | string; tx: string; orderId?: string }) {
      const c = await resolveChain(ctx, a.chain);
      if (c.id === 'solana') throw new ToolError('not_available', 'order_status covers EVM chains; look a Solana signature up on a Solana explorer.');
      try { return { data: await ctx.client.status(a.tx as Hex, c.id, undefined, a.orderId) }; } catch (e) { throw apiError(e); }
    },
  },
  {
    name: 'parse_order',
    title: 'Read a plain-language swap order',
    description: 'Turns one short sentence ("swap 0.5 ETH to USDC on Base, max 1% slippage") into a structured order with fixed rules (no model). Anything that can be read in more than one way is refused with the reason. Returns the sentence for the user to confirm and the arguments for quote / build_order. Never quotes, picks a route or signs.',
    inputSchema: { text: z.string().min(1).max(300).describe('One swap order in plain English.') },
    async run(_ctx, a: { text: string }) {
      const r = parseOrder(a.text);
      if (!r.ok) throw new ToolError('bad_input', r.reason, { refusal: r.code, ...(r.hint ? { hint: r.hint } : {}) });
      const o = r.order;
      const tokenArg = (t: typeof o.tokenIn) => (t.kind === 'known' ? (t.native ? 'native' : t.address) : t.address);
      let amount: string | null = null;
      if (o.amount.kind === 'token') amount = o.amount.value;
      else if (o.tokenIn.kind === 'known' && o.tokenIn.usdStable) amount = o.amount.value;
      return {
        data: {
          order: o,
          confirm: o.confirm,
          quoteArgs: amount === null ? null : { chain: o.chainId, inputToken: tokenArg(o.tokenIn), outputToken: tokenArg(o.tokenOut), amount, slippageBps: o.slippageBps },
          ...(amount === null ? { needs: 'The amount in the token you spend: a dollar amount is only taken for a dollar stablecoin.' } : {}),
        },
        notes: ['Show `confirm` to the user and wait for a yes before quoting or building anything.'],
      };
    },
  },
];

export { formatUnits };

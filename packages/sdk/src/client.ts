import { RouterHouseError, routerHouseError, rethrowNotOpenYet } from './errors.js';
import { FALLBACK_CHAINS } from './chains.generated.js';
import { xchainQuery, xchainBody } from './xchain.js';
import { openOrderStream } from './stream.js';
import type { OrderStream, OrderStreamOptions, WebSocketCtor } from './stream.js';
import type { XchainPairs, XchainQuote, XchainQuoteParams, XchainOrder, XchainOrderParams, XchainStatus, XchainChainId } from './xchain.js';
import type { SolanaOrder, SolanaOrderParams, SolanaQuote, SolanaQuoteParams, Chain, Order, OrderParams, Quote, QuoteParams, StockList, StockQuote, StockQuoteParams, StockPerpImplied, TokenFacts, TokenChecks, Price, Portfolio, PriceAlert, PriceAlertInput, RateLimitInfo, TxStatus, VenueList, Hex, Transaction, Address, ApprovalStep, OrderState, OrderIssue, TokenSearchResult, SolanaTokenFacts, LaunchpadChain, LaunchpadCoverage, LaunchpadToken, LaunchpadTrades, LaunchpadCandles, LaunchpadInterval, LaunchpadCheck, LaunchpadRequestBody, LaunchpadRequestReceipt, BridgeParams, BridgeAnswer, DeepMarkets, DocsSearch, SolanaOrder as SolanaOrderT, WebhookEndpoint, WebhookEndpointWithSecret, WebhookDelivery, WebhookEventType } from './types.js';

export const DEFAULT_BASE_URL = 'https://api.routerhouse.xyz';

export interface RouterHouseOptions {
  /** A Railhaus key (https://app.railhaus.xyz/dashboard/keys). Optional: without one a small per-IP limit applies. */
  apiKey?: string;
  baseUrl?: string;
  /** Per-request timeout, ms (default 20000). */
  timeoutMs?: number;
  /**
   * How many times a read is retried after a 429, a 503, a network error or a timeout (default 2). The wait follows the
   * API's Retry-After when it sends one, else 0.5 s, 1 s, 2 s... with jitter. 0 turns retries off.
   */
  retries?: number;
  /** The longest single wait between retries, ms (default 10000). A longer Retry-After is not waited for. */
  maxRetryDelayMs?: number;
  /** Called before each retry wait (logging, metrics). */
  onRetry?(info: { attempt: number; waitMs: number; error: RouterHouseError; path: string; method: string }): void;
  fetch?: typeof fetch;
}

function query(p: QuoteParams & Partial<OrderParams>): string {
  const q = new URLSearchParams();
  q.set('chainId', String(p.chainId));
  q.set('inputToken', p.inputToken);
  q.set('outputToken', p.outputToken);
  const big = (v: bigint | string) => (typeof v === 'bigint' ? v.toString() : String(v));
  if (p.amount !== undefined && p.amountOut !== undefined) throw new Error('RouterHouse: set amount OR amountOut, not both');
  if (p.amount === undefined && p.amountOut === undefined) throw new Error('RouterHouse: amount (exact input) or amountOut (exact output) is required');
  if (p.amount !== undefined) q.set('amount', big(p.amount));
  if (p.amountOut !== undefined) q.set('amountOut', big(p.amountOut));
  if (p.swapMode) q.set('swapMode', p.swapMode);
  if (p.slippageBps !== undefined) q.set('slippageBps', String(p.slippageBps));
  if (p.venues?.length) q.set('venues', p.venues.join(','));
  if (p.excludeVenues?.length) q.set('excludeVenues', p.excludeVenues.join(','));
  // Integrator fee: open where chains() says integratorFees.open (today 8453, 56, 4663). Always passed through: on a
  // chain where it is not open yet the API answers NOT_SUPPORTED_YET (422) and the client turns it into NOT_OPEN_YET,
  // so an integrator sees the refusal, never a silently dropped fee.
  const feeBps = p.integratorFeeBps ?? p.platformFeeBps;
  if (feeBps !== undefined) q.set('platformFeeBps', String(feeBps)); // the API's parameter name (spec)
  // ?integrator is the API's name for the fee recipient; ?feeRecipient is its alias (both in the spec)
  if (p.integrator) q.set('integrator', p.integrator);
  else if (p.feeRecipient) q.set('feeRecipient', p.feeRecipient);
  if (p.taker) q.set('taker', p.taker);
  if (p.recipient && p.recipients?.length) throw new Error('RouterHouse: set recipient OR recipients, not both');
  if (p.recipient) q.set('recipient', p.recipient);
  if (p.recipients?.length) q.set('recipients', JSON.stringify(p.recipients.map((r) => (r.amount !== undefined ? { address: r.address, amount: typeof r.amount === 'bigint' ? r.amount.toString() : String(r.amount) } : { address: r.address, bps: r.bps }))));
  if (p.checkFunds === false) q.set('checkFunds', 'false');
  if (p.private) q.set('private', '1');
  if (p.batch || p.recipients?.length) q.set('batch', 'true');
  return q.toString();
}

function bridgeQuery(p: BridgeParams): string {
  const q = new URLSearchParams();
  q.set('originChainId', String(p.originChainId));
  q.set('destinationChainId', String(p.destinationChainId));
  q.set('amount', String(p.amount));
  if (p.inputToken) q.set('inputToken', p.inputToken);
  if (p.outputToken) q.set('outputToken', p.outputToken);
  if (p.user) q.set('user', p.user);
  if (p.recipient) q.set('recipient', p.recipient);
  if (p.integrator) q.set('integrator', p.integrator);
  if (p.slippageBps !== undefined) q.set('slippageBps', String(p.slippageBps));
  return q.toString();
}

function solanaQuery(p: SolanaQuoteParams & Partial<SolanaOrderParams>): string {
  const q = new URLSearchParams();
  q.set('chainId', 'solana');
  q.set('inputMint', p.inputMint);
  q.set('outputMint', p.outputMint);
  q.set('amount', typeof p.amount === 'bigint' ? p.amount.toString() : String(p.amount));
  if (p.slippageBps !== undefined) q.set('slippageBps', String(p.slippageBps));
  if (p.dexes?.length) q.set('dexes', p.dexes.join(','));
  if (p.excludeDexes?.length) q.set('excludeDexes', p.excludeDexes.join(','));
  if (p.platformFeeBps !== undefined) q.set('platformFeeBps', String(p.platformFeeBps));
  if (p.feeAccount) q.set('feeAccount', p.feeAccount);
  if (p.platformFeeMode) q.set('platformFeeMode', p.platformFeeMode);
  if (p.taker) q.set('taker', p.taker);
  if (p.taker && p.closeInputAccount) q.set('closeInputAccount', String(p.closeInputAccount));
  if (p.private) q.set('private', '1');
  return q.toString();
}
const isSolana = (p: { chainId: unknown }): p is SolanaQuoteParams => p.chainId === 'solana';
const hasEvmFee = (p: QuoteParams): boolean => (p.integratorFeeBps ?? p.platformFeeBps) !== undefined || !!(p.integrator ?? p.feeRecipient);

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) return reject(signal.reason ?? new Error('aborted'));
  const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
  const onAbort = () => { clearTimeout(t); reject(signal?.reason ?? new Error('aborted')); };
  signal?.addEventListener('abort', onAbort, { once: true });
});

/** The RouterHouse Order API client. Works in browsers, Node 18+, Bun, Deno, edge runtimes and React Native. */
export class RouterHouse {
  readonly baseUrl: string;
  /** Limits read from the last answer. */
  lastRateLimit: RateLimitInfo = { limit: null, remaining: null, tier: null };
  private readonly apiKey?: string;
  private readonly timeoutMs: number;
  private readonly retries: number;
  private readonly maxRetryDelayMs: number;
  private readonly onRetry?: RouterHouseOptions['onRetry'];
  private readonly fetchFn: typeof fetch;
  private chainCache: { at: number; chains: Chain[]; fallback: boolean } | null = null;

  constructor(opts: RouterHouseOptions = {}) {
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, '');
    this.apiKey = opts.apiKey;
    // A key is only ever sent over https (plain http is allowed for a local mock on this machine).
    if (this.apiKey && !/^https:\/\//i.test(this.baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(this.baseUrl)) {
      throw new Error('RouterHouse: a key is only sent over https; fix baseUrl or drop the key');
    }
    this.timeoutMs = opts.timeoutMs ?? 20000;
    this.retries = Math.max(0, Math.floor(opts.retries ?? 2));
    this.maxRetryDelayMs = opts.maxRetryDelayMs ?? 10000;
    this.onRetry = opts.onRetry;
    const f = opts.fetch ?? (globalThis as { fetch?: typeof fetch }).fetch;
    if (!f) throw new Error('RouterHouse: no fetch available; pass options.fetch');
    this.fetchFn = f.bind(globalThis);
  }

  /** Chains served right now (always from the API), with venue counts, the router fee and the fill router. */
  async chains(signal?: AbortSignal): Promise<Chain[]> {
    const body = await this.get<{ chains?: Chain[] } | null>('/v1/chains', signal);
    if (!body || !Array.isArray(body.chains)) throw routerHouseError('RouterHouse answered /v1/chains without a chain list', 'INTERNAL', 200);
    const chains = body.chains;
    this.chainCache = { at: Date.now(), chains, fallback: false };
    return chains;
  }

  /**
   * The chain list for pickers and name lookups: the API's answer, cached for `maxAgeMs` (default 60 s). When the API
   * cannot be reached it returns the list generated into this package (each entry marked `fallback: true`) instead of
   * failing, unless `fallback: false`. A chain the API adds appears here without an SDK update.
   */
  async getChains(opts: { signal?: AbortSignal; maxAgeMs?: number; fallback?: boolean } = {}): Promise<Chain[]> {
    const maxAge = opts.maxAgeMs ?? 60000;
    if (this.chainCache && !this.chainCache.fallback && Date.now() - this.chainCache.at < maxAge) return this.chainCache.chains;
    try {
      return await this.chains(opts.signal);
    } catch (e) {
      if (opts.fallback === false || opts.signal?.aborted) throw e;
      if (this.chainCache && !this.chainCache.fallback) return this.chainCache.chains;
      const chains: Chain[] = FALLBACK_CHAINS.map((c) => ({
        ...c, status: 'live', venues: null, outsideVenues: null, routerFeeBps: null, gullyCorePoolFeeBps: 0, fillRouter: null, fallback: true,
      }));
      this.chainCache = { at: Date.now(), chains, fallback: true };
      return chains;
    }
  }

  /** Venues on one chain and how each is reached. */
  venues(chainId: number | 'solana', signal?: AbortSignal): Promise<VenueList> {
    return this.get(`/v1/chains/${encodeURIComponent(String(chainId))}/venues`, signal);
  }

  /** An exact-input quote with the venue comparison. No transaction. */
  quote(params: SolanaQuoteParams, signal?: AbortSignal): Promise<SolanaQuote>;
  quote(params: QuoteParams, signal?: AbortSignal): Promise<Quote>;
  quote(params: QuoteParams | SolanaQuoteParams, signal?: AbortSignal): Promise<Quote | SolanaQuote> {
    const p = this.get<Quote | SolanaQuote>(`/v1/quote?${isSolana(params) ? solanaQuery(params) : query(params as QuoteParams)}`, signal);
    return isSolana(params) || !hasEvmFee(params as QuoteParams) ? p : p.catch((e) => rethrowNotOpenYet('evmIntegratorFee', e));
  }

  /**
   * A quote plus the ready-to-sign transaction for `taker` (simulated from it). When the taker must approve first,
   * `approvals` holds the approval transactions and `transaction` is null: send them, then call order() again.
   * RouterHouse never signs anything.
   */
  order(params: SolanaOrderParams, signal?: AbortSignal): Promise<SolanaOrder>;
  order(params: OrderParams, signal?: AbortSignal): Promise<Order>;
  async order(params: OrderParams | SolanaOrderParams, signal?: AbortSignal): Promise<Order | SolanaOrder> {
    if (isSolana(params)) {
      // closeInputAccount: the answer's closeAccount says whether the account is closed, or why not (never refused for it)
      return this.get<SolanaOrder>(`/v1/order?${solanaQuery(params as SolanaOrderParams)}`, signal);
    }
    const p = this.get<Order>(`/v1/order?${query(params as OrderParams)}`, signal);
    return hasEvmFee(params as OrderParams) ? p.catch((e) => rethrowNotOpenYet('evmIntegratorFee', e)) : p;
  }

  /** Tokenised stocks on a chain, with the issuer's rules. `tradable` says whether stock orders are open there; orders go through order(). */
  stocks(chainId: number | 'solana', signal?: AbortSignal): Promise<StockList> {
    return this.get(`/v1/stocks?chainId=${encodeURIComponent(String(chainId))}`, signal);
  }

  /** A quote for buying or selling a stock token for a dollar amount, judged against a reference price. A comparison only: build the order with order(). */
  stockQuote(p: StockQuoteParams, signal?: AbortSignal): Promise<StockQuote> {
    const q = new URLSearchParams();
    q.set('chainId', String(p.chainId));
    q.set('token', p.token);
    if (p.side) q.set('side', p.side);
    if (p.amountUsd !== undefined) q.set('amountUsd', String(p.amountUsd));
    return this.get(`/v1/stocks/quote?${q.toString()}`, signal);
  }

  /** Cairn's perp-implied price of a stock ticker over the last 24 h, oldest first, as [unix ms, usd] points. Perp-implied: not the official exchange price. Beta; a ticker Cairn has no feed for gives NotFoundError. */
  stockPerpImplied(ticker: string, signal?: AbortSignal): Promise<StockPerpImplied> {
    return this.get(`/v1/stocks/${encodeURIComponent(ticker)}/perp-implied`, signal);
  }

  /**
   * Tokens on one chain whose name, symbol or address matches `text`, best match first (then pool depth where read, then
   * how many token lists name it). Being listed is not a check of the token. A query with no match gives `results: []`.
   */
  searchTokens(chainId: number | 'solana', text: string, opts: { limit?: number; depth?: boolean; signal?: AbortSignal } = {}): Promise<TokenSearchResult> {
    const q = new URLSearchParams();
    q.set('chainId', String(chainId));
    q.set('q', text.trim());
    if (opts.limit !== undefined) q.set('limit', String(opts.limit));
    if (opts.depth === false) q.set('depth', 'false');
    return this.get<TokenSearchResult>(`/v1/tokens/search?${q.toString()}`, opts.signal);
  }

  /** Tokens newly launched through Gully Core on a chain, newest first. Being listed is not a check of the token. */
  newTokens(chainId: number | 'solana', opts: { limit?: number; signal?: AbortSignal } = {}): Promise<TokenSearchResult> {
    const q = new URLSearchParams();
    q.set('chainId', String(chainId));
    if (opts.limit !== undefined) q.set('limit', String(opts.limit));
    return this.get(`/v1/tokens/new?${q.toString()}`, opts.signal);
  }

  /** Where token search reads from on each chain, and how each source is doing. */
  tokenSources(signal?: AbortSignal): Promise<Record<string, unknown>> {
    return this.get('/v1/tokens/sources', signal);
  }

  /** The bridge venue, RouterHouse's fee, the chains served and the integrator ids. */
  bridge(signal?: AbortSignal): Promise<BridgeAnswer> {
    return this.get('/v1/bridge', signal);
  }

  /** Quote moving a token to another chain. */
  bridgeQuote(p: BridgeParams, signal?: AbortSignal): Promise<BridgeAnswer> {
    return this.get(`/v1/bridge/quote?${bridgeQuery(p)}`, signal);
  }

  /** The unsigned transactions of a bridge, in order, all on the origin chain and signed by `user`. Nothing is signed here. */
  bridgeOrder(p: BridgeParams & { user: string }, signal?: AbortSignal): Promise<BridgeAnswer> {
    return this.get(`/v1/bridge/order?${bridgeQuery(p)}`, signal);
  }

  /** Status of a bridge order: pending, filled, failed or refunded. */
  bridgeOrderStatus(id: string, signal?: AbortSignal): Promise<BridgeAnswer> {
    return this.get(`/v1/bridge/orders/${encodeURIComponent(id)}`, signal);
  }

  /**
   * Whether the API serves a feature right now (read once from its OpenAPI document, cached 10 min). Use it to show or
   * hide UI for features that open later.
   */
  async supports(feature: 'tokenSearch' | 'orderIssues' | 'orderStream' | 'exactOut', signal?: AbortSignal): Promise<boolean> {
    if (!this.specCache || Date.now() - this.specCache.at > 600000) {
      const spec = await this.get<{ paths?: Record<string, unknown>; components?: { schemas?: Record<string, { properties?: Record<string, unknown> }> } }>('/openapi.json', signal);
      this.specCache = { at: Date.now(), spec: spec ?? {} };
    }
    const spec = this.specCache.spec;
    if (feature === 'tokenSearch') return !!spec.paths?.['/v1/tokens/search'];
    if (feature === 'orderStream') return !!spec.paths?.['/v1/stream'];
    if (feature === 'exactOut') return !!spec.components?.schemas?.ExactOut;
    return !!spec.components?.schemas?.Order && 'issues' in ((spec.components.schemas.Order as { allOf?: Array<{ properties?: object }>; properties?: object }).properties ?? (spec.components.schemas.Order as { allOf?: Array<{ properties?: object }> }).allOf?.at(-1)?.properties ?? {});
  }
  private specCache: { at: number; spec: { paths?: Record<string, unknown>; components?: { schemas?: Record<string, { properties?: Record<string, unknown> }> } } } | null = null;

  /** Facts of a Solana token read from chain: decimals, supply, authorities, program, Token-2022 fee, USD price. */
  solanaTokenFacts(mint: string, signal?: AbortSignal): Promise<SolanaTokenFacts> {
    return this.get(`/v1/tokens/solana/${encodeURIComponent(mint)}`, signal);
  }

  /** Launchpad kit data: what is read on each chain, and what is not. */
  launchpadCoverage(signal?: AbortSignal): Promise<LaunchpadCoverage> {
    return this.get('/v1/launchpad/coverage', signal);
  }

  /** Whether a launchpad (or the launchpad of a token) is read on a chain, and if not, why and how to ask for it. */
  checkLaunchpad(chain: LaunchpadChain, address: string, signal?: AbortSignal): Promise<LaunchpadCheck> {
    return this.get(`/v1/launchpad/check/${encodeURIComponent(String(chain))}/${encodeURIComponent(address)}`, signal);
  }

  /** Ask for a launchpad to be read (name, chain, contract or program, contact). */
  requestLaunchpad(body: LaunchpadRequestBody, signal?: AbortSignal): Promise<LaunchpadRequestReceipt> {
    return this.get('/v1/launchpad/requests', signal, 'POST', body);
  }

  /** Launchpad kit data: a token page (price, market cap, liquidity, 24h volume, curve, holders) read from chain. */
  launchpadToken(chain: LaunchpadChain, address: string, signal?: AbortSignal): Promise<LaunchpadToken> {
    return this.get(`/v1/launchpad/tokens/${encodeURIComponent(String(chain))}/${encodeURIComponent(address)}`, signal);
  }

  /** Launchpad kit data: trades of a token, newest first. Pass the answer's `next` as `before` for the page before. */
  launchpadTrades(chain: LaunchpadChain, address: string, opts: { limit?: number; before?: string; signal?: AbortSignal } = {}): Promise<LaunchpadTrades> {
    const q = new URLSearchParams();
    if (opts.limit !== undefined) q.set('limit', String(opts.limit));
    if (opts.before) q.set('before', opts.before);
    const s = q.toString();
    return this.get(`/v1/launchpad/tokens/${encodeURIComponent(String(chain))}/${encodeURIComponent(address)}/trades${s ? `?${s}` : ''}`, opts.signal);
  }

  /** Launchpad kit data: USD price candles of a token. */
  launchpadCandles(chain: LaunchpadChain, address: string, opts: { interval?: LaunchpadInterval; limit?: number; signal?: AbortSignal } = {}): Promise<LaunchpadCandles> {
    const q = new URLSearchParams();
    if (opts.interval) q.set('interval', opts.interval);
    if (opts.limit !== undefined) q.set('limit', String(opts.limit));
    const s = q.toString();
    return this.get(`/v1/launchpad/tokens/${encodeURIComponent(String(chain))}/${encodeURIComponent(address)}/candles${s ? `?${s}` : ''}`, opts.signal);
  }

  /**
   * Open the order stream (WebSocket, wss://api.routerhouse.xyz/v1/stream): your key's order events pushed live
   * (order.submitted, order.filled, order.failed, order.expired, quote.expired; the webhook payload unchanged). Needs
   * an API key. The key is sent as the first message, never in the URL. Nothing is stored for the stream: after a gap,
   * read orderState() or the webhook delivery log. Uses the global WebSocket (browsers, Node 22+, Deno, Bun); pass
   * `WebSocket` for older Node (e.g. the `ws` package).
   */
  orderStream(opts: OrderStreamOptions): OrderStream {
    if (!this.apiKey) throw routerHouseError('The order stream needs an API key', 'KEY_REQUIRED', 401);
    const WS = opts.WebSocket ?? (globalThis as { WebSocket?: WebSocketCtor }).WebSocket;
    if (!WS) throw new Error('RouterHouse: no WebSocket; pass options.WebSocket (e.g. from the ws package)');
    return openOrderStream(WS, this.baseUrl.replace(/^http/i, 'ws') + '/v1/stream', this.apiKey, opts);
  }

  /**
   * Every DeepSwap pool and every open DEEP Curve on Solana, read live (cached up to two minutes by the API). One row
   * per token; rows with no tokens sold are in `noTradesYet`. A field the API could not read is null.
   */
  deepMarkets(signal?: AbortSignal): Promise<DeepMarkets> {
    return this.get('/v1/chains/solana/venues/deep/markets', signal);
  }

  /** The URL of a DEEP token's logo (the image named in its on-chain metadata, byte for byte; 404 when there is none). */
  solanaTokenMark(mint: string): string {
    return `${this.baseUrl}/v1/marks/solana/${encodeURIComponent(mint)}`;
  }

  /** Keyword search over the RouterHouse docs (no model): passages with the page URL to cite, best match first. */
  searchDocs(text: string, opts: { limit?: number; signal?: AbortSignal } = {}): Promise<DocsSearch> {
    const q = new URLSearchParams();
    q.set('q', text);
    if (opts.limit !== undefined) q.set('limit', String(opts.limit));
    return this.get(`/v1/docs/search?${q.toString()}`, opts.signal);
  }

  /** Coin facts for a token: name, symbol, logo, USD price, market cap, pool depth (thin under $500), a 24 h series. */
  tokenFacts(chainId: number | 'solana', address: string, signal?: AbortSignal): Promise<TokenFacts> {
    return this.get(`/v1/tokens/${encodeURIComponent(String(chainId))}/${encodeURIComponent(address)}`, signal);
  }

  /** USD prices from RouterHouse's references for up to a few tokens on one chain. */
  prices(chainId: number | 'solana', tokens: string[], signal?: AbortSignal): Promise<{ prices: Price[]; [k: string]: unknown }> {
    const q = new URLSearchParams();
    q.set('chainId', String(chainId));
    q.set('tokens', tokens.join(','));
    return this.get(`/v1/prices?${q.toString()}`, signal);
  }

  /** Balances in USD and RouterHouse trade history for one wallet (read only). */
  portfolio(address: string, opts: { chainId?: number | 'solana'; tokens?: string[] } = {}, signal?: AbortSignal): Promise<Portfolio> {
    const q = new URLSearchParams();
    if (opts.chainId !== undefined) q.set('chainId', String(opts.chainId));
    if (opts.tokens?.length) q.set('tokens', opts.tokens.join(','));
    const s = q.toString();
    return this.get(`/v1/portfolio/${encodeURIComponent(address)}${s ? `?${s}` : ''}`, signal);
  }

  /** Automatic checks of one token (transfer, sell-back, pool depth, ...). "No red flags found" is the most it says. */
  tokenChecks(chainId: number | 'solana', token: string, signal?: AbortSignal): Promise<TokenChecks> {
    return this.get(`/v1/safety/${encodeURIComponent(String(chainId))}/${encodeURIComponent(token)}`, signal);
  }

  /** A wallet's recent swaps on any venue, read from chain data. */
  walletSwaps(address: string, opts: { chainId?: number | 'solana'; hours?: number } = {}, signal?: AbortSignal): Promise<Record<string, unknown>> {
    const q = new URLSearchParams();
    if (opts.chainId !== undefined) q.set('chainId', String(opts.chainId));
    if (opts.hours !== undefined) q.set('hours', String(opts.hours));
    const s = q.toString();
    return this.get(`/v1/wallets/${encodeURIComponent(address)}/swaps${s ? `?${s}` : ''}`, signal);
  }

  /** Wallets by realised results on swaps routed through RouterHouse. */
  leaderboard(opts: { days?: number } = {}, signal?: AbortSignal): Promise<Record<string, unknown>> {
    const q = new URLSearchParams();
    if (opts.days !== undefined) q.set('days', String(opts.days));
    const s = q.toString();
    return this.get(`/v1/leaderboard${s ? `?${s}` : ''}`, signal);
  }

  /** Price alerts of your API key (server to server: they need your key). Firings arrive on your webhook. */
  readonly alerts = {
    list: (signal?: AbortSignal): Promise<{ alerts: PriceAlert[]; [k: string]: unknown }> => this.get('/v1/alerts', signal),
    create: (body: PriceAlertInput, signal?: AbortSignal): Promise<PriceAlert> => this.get('/v1/alerts', signal, 'POST', body),
    get: (id: string, signal?: AbortSignal): Promise<PriceAlert & { firings?: unknown[] }> => this.get(`/v1/alerts/${encodeURIComponent(id)}`, signal),
    update: (id: string, body: { state?: 'active' | 'paused'; note?: string | null }, signal?: AbortSignal): Promise<PriceAlert> => this.get(`/v1/alerts/${encodeURIComponent(id)}`, signal, 'PATCH', body),
    delete: (id: string, signal?: AbortSignal): Promise<{ deleted: boolean }> => this.get(`/v1/alerts/${encodeURIComponent(id)}`, signal, 'DELETE'),
  };

  /** Wallets your API key follows (server to server). Their swaps arrive on your webhook. */
  readonly follows = {
    list: (signal?: AbortSignal): Promise<{ follows: Array<Record<string, unknown>>; [k: string]: unknown }> => this.get('/v1/follows', signal),
    create: (body: { chainId: number | 'solana'; address: string; [k: string]: unknown }, signal?: AbortSignal): Promise<Record<string, unknown>> => this.get('/v1/follows', signal, 'POST', body),
    delete: (id: string, signal?: AbortSignal): Promise<{ deleted: boolean }> => this.get(`/v1/follows/${encodeURIComponent(id)}`, signal, 'DELETE'),
  };

  /** Status of a sent transaction: an EVM hash with its chainId, or a Solana signature with 'solana'. With your orderId (and API key) the answer also carries the order's state. */
  status(tx: Hex | string, chainId: number | 'solana', signal?: AbortSignal, orderId?: string): Promise<TxStatus> {
    const o = orderId ? `&orderId=${encodeURIComponent(orderId)}` : '';
    return this.get(`/v1/status/${encodeURIComponent(tx)}?chainId=${encodeURIComponent(String(chainId))}${o}`, signal);
  }

  /**
   * Public figures behind routerhouse.xyz (no key; aggregates only, never per caller): improvement, routes, venues,
   * pairs, proof. `days` (7 or 30) applies to improvement and venues.
   */
  publicFigure(figure: 'improvement' | 'routes' | 'venues' | 'pairs' | 'proof', opts: { days?: 7 | 30 } = {}, signal?: AbortSignal): Promise<Record<string, unknown>> {
    const d = opts.days ? `?days=${opts.days}` : '';
    return this.get(`/v1/public/${encodeURIComponent(figure)}${d}`, signal);
  }

  /** An order you made with your API key: open, filled, failed or expired. Pass the tx hash once you sent it. */
  orderState(orderId: string, tx?: Hex, signal?: AbortSignal): Promise<OrderState> {
    const q = tx ? `?tx=${encodeURIComponent(tx)}` : '';
    return this.get(`/v1/orders/${encodeURIComponent(orderId)}${q}`, signal);
  }

  /**
   * Webhook endpoints for your API key (server to server only: never call these from a browser, they need your key).
   * RouterHouse POSTs order.filled / order.failed / order.expired; check each request with verifyWebhookSignature().
   */
  readonly webhooks = {
    list: (signal?: AbortSignal): Promise<{ endpoints: WebhookEndpoint[]; events: string[] }> => this.get('/v1/webhooks', signal),
    create: (body: { url: string; events?: WebhookEventType[]; description?: string }, signal?: AbortSignal): Promise<WebhookEndpointWithSecret> => this.get('/v1/webhooks', signal, 'POST', body),
    get: (id: string, signal?: AbortSignal): Promise<WebhookEndpoint> => this.get(`/v1/webhooks/${encodeURIComponent(id)}`, signal),
    update: (id: string, body: { events?: WebhookEventType[]; active?: boolean }, signal?: AbortSignal): Promise<WebhookEndpoint> => this.get(`/v1/webhooks/${encodeURIComponent(id)}`, signal, 'PATCH', body),
    delete: (id: string, signal?: AbortSignal): Promise<{ deleted: boolean }> => this.get(`/v1/webhooks/${encodeURIComponent(id)}`, signal, 'DELETE'),
    rotateSecret: (id: string, signal?: AbortSignal): Promise<WebhookEndpointWithSecret> => this.get(`/v1/webhooks/${encodeURIComponent(id)}/rotate-secret`, signal, 'POST'),
    test: (id: string, signal?: AbortSignal): Promise<{ deliveryId?: string; eventId?: string }> => this.get(`/v1/webhooks/${encodeURIComponent(id)}/test`, signal, 'POST'),
    deliveries: (opts: { endpointId?: string; limit?: number } = {}, signal?: AbortSignal): Promise<{ deliveries: WebhookDelivery[] }> => {
      const q = new URLSearchParams();
      if (opts.limit !== undefined) q.set('limit', String(opts.limit));
      if (opts.endpointId) { const s = q.toString(); return this.get(`/v1/webhooks/${encodeURIComponent(opts.endpointId)}/deliveries${s ? `?${s}` : ''}`, signal); }
      const s = q.toString();
      return this.get(`/v1/webhooks/deliveries${s ? `?${s}` : ''}`, signal);
    },
    resend: (deliveryId: string, signal?: AbortSignal): Promise<{ queued: boolean }> => this.get(`/v1/webhooks/deliveries/${encodeURIComponent(deliveryId)}/resend`, signal, 'POST'),
  };

  /**
   * NOT OPEN YET. Cross-chain orders between Base, BNB Chain, Robinhood Chain and Kinetiq Elysium. RouterHouse has not
   * switched cross-chain on: every call ends in a RouterHouseError with code 'NOT_OPEN_YET'. Nothing here works today.
   * When it opens, order() returns UNSIGNED steps; run them with executeXchainOrder() in the user's own wallet.
   * @experimental
   */
  readonly xchain = {
    /** Built but not open yet on RouterHouse. */
    notOpenYet: true as const,
    pairs: (signal?: AbortSignal): Promise<XchainPairs> => this.get<XchainPairs>('/v1/xchain/pairs', signal).catch((e) => rethrowNotOpenYet('crossChain', e)),
    quote: (params: XchainQuoteParams, signal?: AbortSignal): Promise<XchainQuote> => this.get<XchainQuote>(`/v1/xchain/quote?${xchainQuery(params)}`, signal).catch((e) => rethrowNotOpenYet('crossChain', e)),
    order: (params: XchainOrderParams, signal?: AbortSignal): Promise<XchainOrder> => this.get<XchainOrder>('/v1/xchain/order', signal, 'POST', xchainBody(params)).catch((e) => rethrowNotOpenYet('crossChain', e)),
    status: (orderId: string, from: XchainChainId, to: XchainChainId, signal?: AbortSignal): Promise<XchainStatus> =>
      this.get<XchainStatus>(`/v1/xchain/orders/${encodeURIComponent(orderId)}?from=${encodeURIComponent(String(from))}&to=${encodeURIComponent(String(to))}`, signal).catch((e) => rethrowNotOpenYet('crossChain', e)),
  };

  /** Polls status() until the transaction is mined (success or reverted) or the timeout passes. */
  async waitForStatus(tx: Hex, chainId: number, { intervalMs = 2000, timeoutMs = 120000, signal }: { intervalMs?: number; timeoutMs?: number; signal?: AbortSignal } = {}): Promise<TxStatus> {
    const end = Date.now() + timeoutMs;
    for (;;) {
      const s = await this.status(tx, chainId, signal).catch((e) => { if (e instanceof RouterHouseError && e.retryable) return null; throw e; });
      if (s && (s.status === 'success' || s.status === 'reverted')) return s;
      if (Date.now() > end) throw routerHouseError('The transaction was not mined in time', 'TIMEOUT', 0, { tx });
      await sleep(intervalMs, signal);
    }
  }

  private async get<T>(path: string, signal?: AbortSignal, method = 'GET', body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.once<T>(path, signal, method, body);
      } catch (e) {
        // Reads are retried on 429 / 503 / network / timeout. A POST/PATCH/DELETE is retried only after 429
        // RATE_LIMITED (refused at the limiter, so it cannot have taken effect); a 503 or a lost answer may have.
        if (!(e instanceof RouterHouseError) || !e.retryable || attempt >= this.retries || signal?.aborted) throw e;
        if (method !== 'GET' && !(e.status === 429 && e.code === 'RATE_LIMITED')) throw e;
        const wait = e.retryAfter !== undefined ? e.retryAfter * 1000 : 500 * 2 ** attempt * (0.75 + Math.random() * 0.5);
        if (wait > this.maxRetryDelayMs) throw e;
        this.onRetry?.({ attempt: attempt + 1, waitMs: wait, error: e, path, method });
        await sleep(wait, signal);
      }
    }
  }

  private async once<T>(path: string, signal?: AbortSignal, method = 'GET', payload?: unknown): Promise<T> {
    if (signal?.aborted) throw signal.reason ?? new Error('aborted');
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), this.timeoutMs);
    const onAbort = () => ac.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    let res: Response;
    try {
      res = await this.fetchFn(this.baseUrl + path, {
        method,
        headers: { accept: 'application/json', ...(payload !== undefined ? { 'content-type': 'application/json' } : {}), ...(this.apiKey ? { 'x-api-key': this.apiKey } : {}) },
        ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
        signal: ac.signal,
      });
    } catch (e) {
      clearTimeout(t);
      signal?.removeEventListener('abort', onAbort);
      if (signal?.aborted) throw e;
      throw routerHouseError(ac.signal.aborted ? 'RouterHouse did not answer in time' : 'Could not reach RouterHouse', ac.signal.aborted ? 'TIMEOUT' : 'NETWORK', 0);
    }
    const num = (h: string) => { const v = res.headers.get(h); return v === null ? null : Number(v); };
    this.lastRateLimit = { limit: num('x-ratelimit-limit'), remaining: num('x-ratelimit-remaining'), tier: res.headers.get('x-ratelimit-tier') };
    // the timeout and the caller's signal also cover reading the body (a stalled body used to hang forever)
    let body: unknown = null;
    try { body = await res.json(); } catch {
      if (signal?.aborted) throw signal.reason ?? new Error('aborted');
      if (ac.signal.aborted) throw routerHouseError('RouterHouse did not answer in time', 'TIMEOUT', 0);
      /* not json */
    } finally {
      clearTimeout(t);
      signal?.removeEventListener('abort', onAbort);
    }
    if (res.ok) return body as T;
    const err = (body as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)?.error;
    const ra = res.headers.get('retry-after');
    let raNum = ra !== null && /^\d+(\.\d+)?$/.test(ra.trim()) ? Number(ra) : undefined;
    if (raNum === undefined && ra) { const at = Date.parse(ra); if (!Number.isNaN(at)) raNum = Math.max(0, Math.ceil((at - Date.now()) / 1000)); }
    throw routerHouseError(err?.message ?? `HTTP ${res.status}`, err?.code ?? (res.status === 429 ? 'RATE_LIMITED' : 'INTERNAL'), res.status, err?.details, raNum);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Running an order in the user's own wallet
// ---------------------------------------------------------------------------------------------------------------------

/**
 * The shortfalls of an order (EVM or Solana) as a list: not enough of the input token, or of the native coin for the
 * network fee. [] when RouterHouse found none (or did not check: older answers carry no `issues`).
 */
export function orderIssues(order: Pick<Order, 'issues'> | Pick<SolanaOrderT, 'issues'> | null | undefined): Array<OrderIssue & { kind: 'balance' | 'gas' }> {
  const out: Array<OrderIssue & { kind: 'balance' | 'gas' }> = [];
  const i = order?.issues;
  if (i?.balance) out.push({ ...i.balance, kind: 'balance' });
  if (i?.gas) out.push({ ...i.gas, kind: 'gas' });
  return out;
}

/** Throws InsufficientBalanceError / InsufficientGasError when the order carries a shortfall. Nothing is signed. */
export function assertNoIssues(order: Pick<Order, 'issues'> | Pick<SolanaOrderT, 'issues'> | null | undefined): void {
  for (const x of orderIssues(order)) {
    const what = x.kind === 'gas' ? 'the network fee' : 'this swap';
    throw routerHouseError(x.message || `Not enough ${x.token} for ${what}: the wallet holds ${x.have}, it needs ${x.need} (base units).`, x.kind === 'gas' ? 'INSUFFICIENT_GAS' : 'INSUFFICIENT_BALANCE', 0, { token: x.token, have: x.have, need: x.need, kind: x.kind });
  }
}

export interface WalletCall { to: Address; data: Hex; value: bigint }

/** The smallest wallet RouterHouse needs: viem's WalletClient fits, so does a thin EIP-1193 adapter (see eip1193Sender). */
export interface TransactionSender {
  sendTransaction(tx: { to: Address; data: Hex; value: bigint; chainId: number; account: Address }): Promise<Hex>;
  /**
   * Optional: send several calls as one wallet request (EIP-5792 wallet_sendCalls) and resolve with their transaction
   * hashes once they are included. Resolve with `null` when the wallet does not support it; executeOrder then sends the
   * calls one by one.
   */
  sendCalls?(calls: WalletCall[], ctx: { chainId: number; account: Address }): Promise<Hex[] | null>;
}

/** Any EIP-1193 provider (window.ethereum, the Gully Wallet, WalletConnect). */
export type Eip1193 = { request(a: { method: string; params?: unknown[] }): Promise<unknown> };

const UNSUPPORTED = new Set([4200, -32601, -32602]);
function unsupported(e: unknown): boolean {
  const code = (e as { code?: number })?.code;
  const msg = String((e as { message?: string })?.message ?? '');
  return (code !== undefined && UNSUPPORTED.has(code)) || /not (supported|implemented)|unsupported method|does not exist/i.test(msg);
}

/** Wrap any EIP-1193 provider (window.ethereum, the Gully Wallet, WalletConnect) as a TransactionSender. */
export function eip1193Sender(provider: Eip1193, { callsTimeoutMs = 180000, pollMs = 1500 } = {}): TransactionSender {
  const ensureChain = async (chainId: number) => {
    const current = Number(await provider.request({ method: 'eth_chainId' }));
    if (current === chainId) return;
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x' + chainId.toString(16) }] });
    // some wallets resolve the switch request without switching: never send to another chain
    const after = Number(await provider.request({ method: 'eth_chainId' }));
    if (after !== chainId) throw routerHouseError(`The wallet did not switch to chain ${chainId}`, 'UNSAFE_ORDER', 0, { walletChainId: after, orderChainId: chainId });
  };
  return {
    async sendTransaction(tx) {
      await ensureChain(tx.chainId);
      return (await provider.request({ method: 'eth_sendTransaction', params: [{ from: tx.account, to: tx.to, data: tx.data, value: '0x' + tx.value.toString(16), chainId: '0x' + tx.chainId.toString(16) }] })) as Hex;
    },
    async sendCalls(calls, { chainId, account }) {
      await ensureChain(chainId);
      let res: unknown;
      try {
        res = await provider.request({
          method: 'wallet_sendCalls',
          params: [{ version: '2.0.0', chainId: '0x' + chainId.toString(16), from: account, atomicRequired: false, calls: calls.map((c) => ({ to: c.to, data: c.data, value: '0x' + c.value.toString(16) })) }],
        });
      } catch (e) {
        if (unsupported(e)) return null;
        throw e;
      }
      const id = typeof res === 'string' ? res : (res as { id?: string })?.id;
      if (!id) return null;
      const end = Date.now() + callsTimeoutMs;
      for (;;) {
        const st = (await provider.request({ method: 'wallet_getCallsStatus', params: [id] })) as { status?: number | string; receipts?: Array<{ transactionHash: Hex; status?: string }> };
        const done = st?.status === 200 || st?.status === 'CONFIRMED' || st?.status === 'success';
        const failed = typeof st?.status === 'number' && st.status >= 400;
        if (failed) throw routerHouseError('The wallet could not complete the approval calls', 'SIMULATION_FAILED', 0, { id, status: st.status });
        if (done && st.receipts?.length) {
          if (st.receipts.some((r) => r.status !== undefined && r.status !== '0x1' && r.status !== 'success')) throw routerHouseError('An approval call reverted', 'SIMULATION_FAILED', 0, { id });
          return st.receipts.map((r) => r.transactionHash);
        }
        if (Date.now() > end) throw routerHouseError('The wallet did not finish the approval calls in time', 'TIMEOUT', 0, { id });
        await sleep(pollMs);
      }
    },
  };
}

export interface ExecuteHooks {
  /** Called before each wallet prompt. */
  onStep?(step: { kind: 'approval' | 'swap'; index: number; transaction: Transaction }): void;
  /** Called after each transaction is sent. */
  onSent?(step: { kind: 'approval' | 'swap'; hash: Hex }): void;
}

export interface ExecuteOptions extends ExecuteHooks {
  /** Let the output go to an address other than the taker. Off by default (the Gully Wallet rule: taker = recipient). */
  allowOtherRecipient?: boolean;
  /** Most price protection accepted, in bps of a fresh quote's output (default 500 = the minimum may be at most 5 % under). */
  maxMinOutGapBps?: number;
  /** Longest Permit2 allowance written, seconds (default 3600 = 1 hour: an approval ends with the swap, never a standing one). Longer proposals are shortened before signing. The Gully Wallet refuses more than 1 day. */
  maxPermit2Seconds?: number;
  /** Clock, seconds (tests). */
  now?: () => number;
  signal?: AbortSignal;
}

const ERC20_APPROVE = '0x095ea7b3';
const PERMIT2_APPROVE = '0x87517c45';
const MAX_UINT160 = (1n << 160n) - 1n;
const word = (data: Hex, i: number) => BigInt('0x' + data.slice(10 + i * 64, 10 + (i + 1) * 64));
const addrWord = (data: Hex, i: number) => ('0x' + data.slice(10 + i * 64 + 24, 10 + (i + 1) * 64)).toLowerCase();
const pad = (v: bigint) => v.toString(16).padStart(64, '0');

/**
 * Checks one approval step against the order and returns the call to sign. ERC-20 approvals must be for exactly the
 * input amount to the stated spender; Permit2 approvals must be for exactly the input amount, and their expiry is cut
 * to at most `maxSeconds` from now (default 1 hour; the Gully Wallet refuses more than 1 day).
 */
export function checkApproval(a: ApprovalStep, order: Pick<Order, 'inAmount' | 'inputToken'>, nowSec: number, maxSeconds = 3600): WalletCall {
  const data = a.transaction.data.toLowerCase() as Hex;
  const amount = BigInt(order.inAmount);
  const bad = (why: string) => routerHouseError(`RouterHouse returned an approval this SDK will not send: ${why}`, 'UNSAFE_APPROVAL', 0, { approval: a });
  if (BigInt(a.transaction.value || '0') !== 0n) throw bad('it carries value');
  if (a.token.toLowerCase() !== order.inputToken.toLowerCase()) throw bad('it is for another token');
  if (data.startsWith(ERC20_APPROVE) && data.length === 10 + 128) {
    if (a.transaction.to.toLowerCase() !== a.token.toLowerCase()) throw bad('it is not sent to the token');
    if (addrWord(data, 0) !== a.spender.toLowerCase()) throw bad('the spender differs from the stated one');
    if (word(data, 1) !== amount) throw bad('it is not for the exact input amount');
    return { to: a.transaction.to, data: a.transaction.data, value: 0n };
  }
  if (data.startsWith(PERMIT2_APPROVE) && data.length === 10 + 256) {
    if (addrWord(data, 0) !== a.token.toLowerCase()) throw bad('the Permit2 token differs');
    if (addrWord(data, 1) !== a.spender.toLowerCase()) throw bad('the spender differs from the stated one');
    if (word(data, 2) !== amount || amount > MAX_UINT160) throw bad('it is not for the exact input amount');
    const exp = word(data, 3);
    const cap = BigInt(Math.floor(nowSec) + maxSeconds - 60);
    if (exp <= BigInt(Math.floor(nowSec))) throw bad('its expiry is already past');
    const use = exp > cap ? cap : exp;
    const out = (PERMIT2_APPROVE + data.slice(10, 10 + 192) + pad(use)) as Hex;
    return { to: a.transaction.to, data: out, value: 0n };
  }
  throw bad('it is neither an exact ERC-20 approve nor a Permit2 approve');
}

/**
 * Runs an order end to end in the user's own wallet, following the Gully Wallet rules: the output goes to the taker,
 * approvals are for the exact input amount (Permit2 allowances live at most 1 hour), approvals are sent as one batch
 * (wallet_sendCalls) where the wallet supports it and one by one otherwise, and the swap is sent only when its minimum
 * is within 5 % of a fresh quote. The wallet signs every step; RouterHouse never holds a key.
 */
export async function executeOrder(client: RouterHouse, sender: TransactionSender, params: OrderParams, opts: ExecuteOptions = {}): Promise<{ order: Order; hash: Hex }> {
  const now = opts.now ?? (() => Date.now() / 1000);
  const chainId = Number(params.chainId);
  const taker = params.taker;
  if (!opts.allowOtherRecipient && params.recipient && params.recipient.toLowerCase() !== taker.toLowerCase()) {
    throw routerHouseError('The output must go to the signer (taker = recipient); pass allowOtherRecipient to send it elsewhere.', 'BAD_REQUEST', 0);
  }
  const checkOrder = (o: Order) => {
    if (o.taker && o.taker.toLowerCase() !== taker.toLowerCase()) throw routerHouseError('The order was built for another account', 'UNSAFE_ORDER', 0);
    if (!opts.allowOtherRecipient && o.recipient && o.recipient.toLowerCase() !== taker.toLowerCase()) throw routerHouseError('The order sends the output to another account', 'UNSAFE_ORDER', 0);
    if (o.transaction && o.transaction.chainId !== chainId) throw routerHouseError('The order is for another chain', 'UNSAFE_ORDER', 0);
    // The swap goes to the contract the route names, and allowances go only to that contract (through Permit2 when the
    // order uses it). An answer that points an approval or the swap anywhere else is not sent.
    const target = o.route?.contract?.toLowerCase();
    if (target) {
      if (o.transaction && o.transaction.to.toLowerCase() !== target) throw routerHouseError('The swap transaction is not for the contract the route names', 'UNSAFE_ORDER', 0);
      const permit2 = new Set(o.approvals.filter((a) => a.transaction.data.toLowerCase().startsWith(PERMIT2_APPROVE)).map((a) => a.transaction.to.toLowerCase()));
      for (const a of o.approvals) {
        const sp = a.spender.toLowerCase();
        const viaPermit2 = a.transaction.data.toLowerCase().startsWith(PERMIT2_APPROVE);
        if (viaPermit2 ? sp !== target : sp !== target && !permit2.has(sp)) throw routerHouseError('An approval is for a contract the route does not use', 'UNSAFE_APPROVAL', 0, { approval: a });
      }
    }
    // Nothing is approved or sent for a route the fair-price rule refuses or a stock token the API marks not tradable (closed market, missing reference).
    if (o.tradable === false || o.fairPrice?.verdict === 'refuse') {
      const stock = o.safety?.outputToken?.stock || o.safety?.inputToken?.stock;
      throw routerHouseError(o.tradableReason || o.fairPrice?.text || 'This route is not tradable', stock ? 'STOCK_TRADING_CLOSED' : 'FAIR_PRICE_REFUSED', 0, { fairPrice: o.fairPrice });
    }
  };

  let order = await client.order(params, opts.signal);
  assertNoIssues(order);
  checkOrder(order);
  // Two rounds at most: the route can move to another contract while the first approvals are being mined. An approval
  // already sent is never asked for twice (the API may simply not have seen it yet: APPROVAL_PENDING below).
  const sentApprovals = new Set<string>();
  const keyOf = (a: ApprovalStep) => `${a.transaction.to}|${a.spender}|${a.transaction.data}`.toLowerCase();
  for (let round = 0; round < 2 && order.approvals.length && !order.transaction; round++) {
    if (order.approvals.every((a) => sentApprovals.has(keyOf(a)))) break;
    const calls = order.approvals.map((a) => checkApproval(a, order, now(), opts.maxPermit2Seconds ?? 3600));
    for (const a of order.approvals) sentApprovals.add(keyOf(a));
    order.approvals.forEach((a, i) => opts.onStep?.({ kind: 'approval', index: i, transaction: { ...a.transaction, data: calls[i].data } }));
    let hashes = sender.sendCalls ? await sender.sendCalls(calls, { chainId, account: taker }) : null;
    if (hashes) {
      for (const hash of hashes) opts.onSent?.({ kind: 'approval', hash });
    } else {
      hashes = [];
      for (const c of calls) {
        const hash = await sender.sendTransaction({ ...c, chainId, account: taker });
        opts.onSent?.({ kind: 'approval', hash });
        const s = await client.waitForStatus(hash, chainId, { signal: opts.signal });
        if (s.status !== 'success') throw routerHouseError('The approval transaction failed', 'SIMULATION_FAILED', 0, { hash });
        hashes.push(hash);
      }
    }
    order = await client.order(params, opts.signal);
    assertNoIssues(order);
    checkOrder(order);
  }
  if (!order.transaction) throw routerHouseError(order.next || 'No transaction was built', order.approvals.length ? 'APPROVAL_PENDING' : 'NO_ROUTE', 0);

  // Price protection check against a fresh quote (the order's own output when a quote cannot be had).
  const maxGap = BigInt(opts.maxMinOutGapBps ?? 500);
  let ref = BigInt(order.outAmount);
  try { ref = BigInt((await client.quote(params, opts.signal)).outAmount); } catch (e) { if (opts.signal?.aborted) throw e; }
  if (BigInt(order.minOutAmount) * 10000n < ref * (10000n - maxGap)) {
    throw routerHouseError(`The minimum output is over ${Number(maxGap) / 100}% under a fresh quote; ask again or lower slippageBps`, 'PRICE_MOVED', 0, { minOutAmount: order.minOutAmount, freshOutAmount: ref.toString() });
  }

  const tx = order.transaction;
  opts.onStep?.({ kind: 'swap', index: 0, transaction: tx });
  const hash = await sender.sendTransaction({ to: tx.to, data: tx.data, value: BigInt(tx.value || '0'), chainId: tx.chainId, account: taker });
  opts.onSent?.({ kind: 'swap', hash });
  return { order, hash };
}

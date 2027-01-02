// Types for the RouterHouse Order API v1 (https://api.routerhouse.xyz/openapi.json). Amounts are decimal strings in the
// token's smallest unit, never JS numbers.
export type Address = `0x${string}`;
export type Hex = `0x${string}`;

/**
 * Chain ids RouterHouse served when this SDK was built, for autocomplete only. The live list is `client.getChains()`:
 * any chain the API serves works by its id, with or without an entry here.
 */
export const CHAIN_IDS = { base: 8453, bnb: 56, robinhood: 4663, elysium: 99901, anubis: 6714 } as const;
export type ChainId = (typeof CHAIN_IDS)[keyof typeof CHAIN_IDS] | number;

/** Solana on RouterHouse: pass chainId "solana" with base58 mints (see SolanaQuoteParams). */
export const SOLANA = 'solana' as const;
export type SolanaChainId = typeof SOLANA;
/** Wrapped SOL mint: the native coin on Solana as RouterHouse writes it. */
export const SOL_MINT = 'So11111111111111111111111111111111111111112';

/** The native coin, as RouterHouse writes it. 0xEeee...EEeE is accepted too. */
export const NATIVE: Address = '0x0000000000000000000000000000000000000000';

export interface QuoteParams {
  chainId: ChainId;
  inputToken: Address;
  outputToken: Address;
  /** Exact input, smallest unit (bigint or decimal string). Leave it out when you set amountOut. */
  amount?: bigint | string;
  /**
   * Exact output (EVM chains): the amount the taker must receive, in the output token's smallest unit. RouterHouse
   * finds the input for it; the order is an exact-input swap whose minOutAmount is at least amountOut, enforced on
   * chain, and any output above it stays with the taker. Not with `amount`. 422 EXACT_OUT_NOT_REACHED when the routes
   * cannot deliver it. The answer carries `exactOut`.
   */
  amountOut?: bigint | string;
  /** 'ExactOut' = `amount` is the output amount (the same as amountOut). Default 'ExactIn'. */
  swapMode?: 'ExactIn' | 'ExactOut';
  /** Basis points, or "auto" (default: 2 x price impact + 30 bps, 30..300). */
  slippageBps?: number | 'auto';
  /** Venue ids to allow (see venues()). */
  venues?: string[];
  /** Venue ids to leave out. */
  excludeVenues?: string[];
  /**
   * Your app's fee, 1..100 basis points, taken from the input together with the router fee and paid to `integrator`
   * in the same transaction (the quote's `platformFee` shows bps, amount, token and recipient). Open on the chains
   * where chains() says `integratorFees.open` (cap =
   * `integratorFees.maxBps`). On another EVM chain the API refuses it and the SDK throws a RouterHouseError with code
   * 'NOT_OPEN_YET' (never a silently dropped fee). Sent as the API's `platformFeeBps`; needs `integrator`. Solana
   * integrator fees: SolanaQuoteParams.platformFeeBps + feeAccount.
   */
  integratorFeeBps?: number;
  /** Who receives your fee (a 0x address; required with integratorFeeBps). Sent as the API's `integrator`. */
  integrator?: Address;
  /** The API's name for integratorFeeBps. */
  platformFeeBps?: number;
  /** The API's alias for integrator; sent as `feeRecipient`. */
  feeRecipient?: Address;
  /** Private mode: the call is counted with no chain and no dollar figure, and the answer is never cached. */
  private?: boolean;
}

export interface OrderParams extends QuoteParams {
  /** The wallet that signs and sends; the transaction is simulated from it. */
  taker: Address;
  /** Who receives the output (default: the taker). */
  recipient?: Address;
  /** The taker is a smart account that confirms several calls at once (EIP-5792): approvals and the swap come back together. */
  batch?: boolean;
  /**
   * EVM chains: pay up to 50 recipients from the output in the same wallet batch. The swap pays the taker first, then
   * one plain transfer per recipient from the taker's own account; all calls come back as `batch.calls` (send them with
   * wallet_sendCalls). RouterHouse never holds the output. Not with `recipient`. 422 RECIPIENTS_EXCEED_MIN_OUT when the
   * payouts are above the minimum out.
   */
  recipients?: OrderRecipient[];
  /**
   * Default true: RouterHouse reads the taker's balance of the token sold and of the native coin first; when short the
   * answer has `issues` and `transaction: null`. false skips it (e.g. a smart account whose gas is sponsored).
   */
  checkFunds?: boolean;
  /**
   * Your wallet (0x) for the referral share: 10 % of RouterHouse's own router fee on this order. It is booked to that wallet
   * and paid with the developer payouts once they open (not open yet); it is not a transfer inside the swap. Nobody pays more: the quote, the fee, the
   * transaction and the amounts are the same without it. No share on Gully Core pools (no router fee) or on your own swaps.
   */
  referral?: Address;
}

/** chain "solana": base58 mints, answered by the RouterHouse Solana router. */
export interface SolanaQuoteParams {
  chainId: SolanaChainId;
  /** Base58 mint you sell (SOL_MINT for SOL). */
  inputMint: string;
  /** Base58 mint you buy. */
  outputMint: string;
  /** Exact input, smallest unit (lamports for SOL). */
  amount: bigint | string;
  slippageBps?: number | 'auto';
  /** Venue names to allow, e.g. ['DeepSwap', 'DEEP Curve'] (see venues('solana')). */
  dexes?: string[];
  excludeDexes?: string[];
  /** Integrator fee, 0..1000 bps, paid in the same transaction to feeAccount. Open on Solana today. */
  platformFeeBps?: number;
  /** Token account of the fee mint, or a wallet when the fee mint is SOL. */
  feeAccount?: string;
  platformFeeMode?: 'inputMint' | 'outputMint';
  private?: boolean;
}

export interface SolanaOrderParams extends SolanaQuoteParams {
  /** The base58 wallet that signs and sends. */
  taker: string;
  /**
   * Sell all and reclaim the deposit. When the order sells the WHOLE balance of the taker's input token account,
   * that account is closed in the same transaction and its rent deposit returns to the taker as SOL. Free: no fee on
   * the deposit. 'auto' adds the close only when it is safe and fits (the route never changes); true prefers the close
   * (a simpler route may be picked so it fits). The order is never refused because of it: see SolanaOrder.closeAccount.
   */
  closeInputAccount?: boolean | 'auto';
  /** Your Solana wallet (base58) for the referral share; same terms as OrderParams.referral. A 0x address earns nothing on Solana. */
  referral?: string;
  /** true: the built transaction is run on the newest state without sending it; see SolanaOrder.simulation. EVM orders are always simulated. */
  simulate?: boolean;
}

/** A side of a Solana trade that is still on a launch curve: show `risk` next to the buttons and hide the side that is false. */
export interface SolanaLaunchCoin {
  mint: string;
  /** The curve it trades on, for example "DEEP Curve". */
  venue?: string;
  canBuy?: boolean;
  canSell?: boolean;
  /** The words to show people. */
  risk?: string;
}

/** The test run of a Solana order (only with simulate: true). When it failed, `transaction` is null. */
export interface SolanaSimulation {
  status: 'passed' | 'failed' | 'not-run';
  /** What the taker would receive, in base units; null = could not be read. */
  outAmount?: string | null;
  /** Lamports put into a new token account of the taker for the coin bought; "0" = none is opened, null = not read. */
  depositLamports?: string | null;
  reason?: string | null;
  text?: string;
}

/** Accounts a Solana order opens for the taker at a venue. The taker pays the deposit once; it is not in outAmount. */
export interface SolanaVenueAccounts {
  venues: string[];
  accounts: string[];
  /** null = it could not be read. */
  depositLamports: string | null;
}

/** Why an input token account was not closed (SolanaOrder.closeAccount.reason). */
export type SolanaCloseSkipReason =
  | 'not_full_balance' | 'wrapped_sol_account' | 'account_not_found' | 'not_a_token_account' | 'not_associated_token_account'
  | 'not_account_owner' | 'account_frozen' | 'close_authority_not_owner' | 'withheld_transfer_fees' | 'confidential_balance'
  | 'route_leaves_dust' | 'transaction_too_large' | 'compute_budget_exceeded' | 'simulation_failed'
  | 'balance_not_zero_after_swap' | 'route_not_supported' | (string & {});

/** Present on a Solana order only when closeInputAccount was asked for. */
export interface SolanaCloseAccount {
  requested: true | 'auto';
  /** true: the transaction ends by closing the taker's input token account (destination and authority = the taker). */
  applied: boolean;
  reason?: SolanaCloseSkipReason;
  account?: string;
  tokenProgram?: string;
  /** Lamports that return to the taker when the account is closed; 0 when not applied. */
  rentReclaimLamports: number;
  /** RouterHouse's fee on the returned deposit: always 0. */
  feeLamports: 0;
}

/**
 * Present on a Solana order only when the route opens new token accounts of the taker for a hop (a connector token the
 * taker holds no account for). Each new account takes a refundable SOL deposit, paid in the same transaction; the taker
 * gets it back by closing the account once it is empty (it may keep a few units left over from the swap).
 */
export interface SolanaHopAccounts {
  /** Connector token mints whose taker account this order opens. */
  mints: string[];
  /** The taker token accounts opened, same order as mints. */
  accounts: string[];
  /** Lamports the taker pays into those accounts (a decimal string; refundable by closing them once empty). */
  depositLamports: string;
}

export interface SolanaFee {
  amount: string;
  feeBps: number;
  mode: 'inputMint' | 'outputMint';
  mint: string;
  /** charged; none (Gully Core pool leg); not_configured; no_fee_account (skipped, the swap is unaffected). */
  status: 'charged' | 'none' | 'not_configured' | 'no_fee_account' | (string & {});
  paidAs: 'lamports' | 'token';
}

/**
 * The router fee of a Solana quote or order. mode 'hopMint': the fee is taken in a coin the route passes through (`mint` names it).
 * recipient, only when status is 'charged': the RouterHouse fee vault that receives the fee.
 */
export interface SolanaRouterFee extends Omit<SolanaFee, 'mode'> {
  mode: 'inputMint' | 'outputMint' | 'hopMint';
  recipient?: { owner: string; note?: string; [k: string]: unknown };
}

/**
 * A scheduled $10 quote check from real quotes, refreshed four times a day. ok: a route answers within limitBps of price impact.
 * no-liquidity: no route for $10, or the impact is over limitBps: show "No liquidity", do not offer the token as tradable.
 * not-checked: no judged result in the last day (neither ok nor dry).
 */
export interface LiquidityCheck {
  state: 'ok' | 'no-liquidity' | 'not-checked';
  /** ISO time of the last judged result. */
  at: string | null;
  quoteUsd: number | null;
  impactBps?: number | null;
  limitBps?: number | null;
  /** On a chain row: the pair that was quoted. */
  pair?: { sellSymbol: string | null; buySymbol: string | null } | null;
}

/**
 * How a search hit trades. canSell has three states for a coin on a bonding curve with its own sell check (DEEP Curve):
 * true = the last check, within a day, passed; false = it failed, or selling is not routed; null = not checked in the last day.
 * Treat null as "may not work" and show `warning`.
 */
export interface TokenMarket {
  type: 'pool' | 'curve' | 'launch' | (string & {});
  onCurve: boolean;
  venue: string | null;
  launchpad: { id: string; name: string; mark: string | null; site: string | null } | null;
  canBuy: boolean;
  canSell: boolean | null;
  /** Only for a curve coin with its own sell check: a real sell order simulated on mainnet, twice a day. */
  sellCheck?: { state: 'passed' | 'failed' | 'not-checked'; at: string | null };
  /** Plain words to show whenever canBuy or canSell is not true. */
  warning: string | null;
}

export interface SolanaQuote {
  chain: SolanaChainId;
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  slippageBps: number;
  priceImpactPct?: string;
  /** Price impact in basis points (null when the router could not say). */
  priceImpactBps?: number | null;
  /** Every venue the router asked, each on its own for the full amount, best first. */
  venues?: SolanaVenueRow[];
  /** How the venues were ranked (net output after fees), in words. */
  ranking?: { basis?: string; text?: string; [k: string]: unknown };
  /** The independent price check, same shape as on EVM. */
  fairPrice?: FairPrice;
  /** The token checks of each side, in the EVM safety shape (a check still running is under notChecked). */
  safety?: Safety;
  routePlan: Array<{ venue?: string; marketKey?: string; inAmount?: string; outAmount?: string; swapInfo?: { label?: string; ammKey?: string; [k: string]: unknown }; [k: string]: unknown }>;
  /** The router fee (0.15 % on legs outside Gully Core pools). */
  gullyFee: SolanaRouterFee | null;
  platformFee: SolanaFee | null;
  /** Only when a side of the trade is a coin still on a launch curve. */
  launchCoins?: SolanaLaunchCoin[];
  /** false when an order would be refused for this quote. Read it before showing the amount as a price to trade at. */
  tradable?: boolean;
  tradableReason?: string | null;
  /** The error code an order answers for this quote, or null. */
  tradableCode?: TradableCode | null;
  /** Only with tradableCode MARKET_CLOSED. */
  market?: MarketClosed;
  /** Only when it could not be read whether these tokens are tokenised stocks: the quote is not tradable, ask again in a few seconds. */
  stockUnread?: string[];
  requestId?: string | null;
  notes: string[];
}

export interface SolanaOrder extends SolanaQuote {
  /** Base64 versioned transaction for the taker to sign. RouterHouse never signs. */
  transaction: string | null;
  /** Only with simulate: true. */
  simulation?: SolanaSimulation;
  /** Only when the order opens an account for the taker at a venue. */
  venueAccounts?: SolanaVenueAccounts;
  /** The last block that can hold this transaction. Compare it with solanaHeight() (@routerhouse/sdk/solana) just before signing. */
  lastValidBlockHeight?: number | null;
  /** Sign and send before this time (ISO). null = not known. */
  expiresAt?: string | null;
  /** The same as whole seconds from when the answer left: use it for a countdown, a wrong clock on the device does not matter. */
  signWithinSeconds?: number | null;
  /** Only when closeInputAccount was asked for: whether the input token account is closed, the deposit returned, or why not. */
  closeAccount?: SolanaCloseAccount;
  /** Only when the route opens new token accounts for a hop: which, and the SOL deposit put into them (see notes). */
  hopAccounts?: SolanaHopAccounts;
  /** Shortfalls found for this taker (not enough of the input token, or of SOL for fees), when RouterHouse checked. */
  issues?: OrderIssues | null;
  /** 'INSUFFICIENT_BALANCE' only when the taker is short. */
  code?: 'INSUFFICIENT_BALANCE';
  /** Whether the taker's funds were checked before building. */
  funds?: { checked: boolean; text?: string };
}

export interface VenueQuote {
  venue: string;
  name: string;
  /** Display only (e.g. "Official DEX of Base"). Never used to pick a route. */
  label?: string;
  via: 'gully-core-pools' | 'fill-router' | string;
  outAmount: string;
  gasCostInOutputToken: string;
  netOutAmount: string;
  chosen: boolean;
  vsChosenBps: number | null;
}

export interface Quote {
  chainId: number;
  inputToken: Address;
  outputToken: Address;
  /** 'ExactOut' only on an exact-output answer (amountOut). */
  swapMode?: 'ExactOut';
  /** Only on an exact-output answer: what was asked and how the input was found. */
  exactOut?: ExactOut;
  inAmount: string;
  outAmount: string;
  minOutAmount: string;
  slippageBps: number;
  slippageMode: 'auto' | 'fixed';
  slippageRule?: string;
  priceImpactBps: number | null;
  route: { venue: string; via: string; contract: Address; legs: Array<{ venue: string; shareBps: number; inAmount: string; outAmount: string; hops: unknown[] }> };
  /** Every route the router compared, best net output first. Always present. */
  venues: VenueQuote[];
  /** What the chosen route is ranked on: a venue can list a higher outAmount and still be worse on netOutAmount (its network fee is higher). */
  ranking?: { basis?: 'netOutAmount'; text?: string };
  routerFee: { bps: number | null; amount: string; token: Address; readFrom: Address | null; note: string };
  /** Your app's fee on this quote: `supported: true` with the numbers when you asked for one on a chain where it is open. */
  platformFee:
    | { supported: false; note: string }
    | { supported: true; bps: number; amount: string; token: Address; recipient: Address; note: string };
  gas: { estimate: string; priceWei: string; costNative: string };
  blockNumber: string | null;
  quotedAt: string | null;
  expiresAt: string | null;
  requestId: string | null;
  filtered?: string;
  notes: string[];
  /** The route judged against an independent price. A `refuse` verdict means /v1/order builds no transaction. */
  fairPrice: FairPrice;
  /** Pre-sign checks in plain words. A clean result is "no red flags found", never "safe". */
  safety: Safety;
  /** false when the fair-price rule refuses the route or a token is a tokenised stock: no transaction is built. */
  tradable: boolean;
  tradableReason: string | null;
  /** Only when it could not be read whether these tokens are tokenised stocks: the quote is not tradable, ask again in a few seconds. */
  stockUnread?: string[];
  /** null when tradable; else the error code /v1/order answers for this quote (MARKET_CLOSED: market gives the next open). */
  tradableCode?: TradableCode | null;
  /** Only with tradableCode MARKET_CLOSED. */
  market?: MarketClosed;
  /** Present when a token is stock-linked without a verified wrapper record (found by address list or by its own symbol and name). */
  stockLinked?: Record<string, unknown>;
}

export interface ReferenceSide {
  token: Address;
  symbol: string;
  source: 'cairn' | 'chainlink' | 'reference-chainlink' | 'coingecko' | 'stable' | (string & {});
  /** The source's name: Cairn, Chainlink, CoinGecko, $1 stablecoin peg. */
  sourceName?: string;
  /** Cairn only: the feed id, the round used and its age in seconds when the quote was judged. */
  feedId?: string | null;
  roundId?: number | null;
  ageSec?: number | null;
  label: string;
  /** null when read from a Chainlink feed (used in the check, not republished). */
  usd: number | null;
  uncertaintyBps: number;
  updatedAt: number | null;
}

/** One reference the fair-price check used, under its own true name. Show "Fair price by Cairn" only when id is cairn. */
export interface ReferenceSource {
  /** cairn, chainlink, coingecko, stable, or the price service's own source id. */
  id: string;
  /** Cairn, Chainlink, CoinGecko, $1 stablecoin peg. */
  name: string;
  /** Cairn only: the feed id, for example hype-usd. */
  feedId?: string | null;
  /** Cairn only: the feed contract. */
  feedAddress?: string | null;
  pair?: string | null;
  /** Cairn only: the round used. */
  roundId?: number | null;
  /** Cairn only: unix seconds of that round. */
  roundTime?: number | null;
  /** Cairn only: the round's age in seconds when this quote was judged. */
  ageSec?: number | null;
  /** Cairn only: the feed's page. */
  url?: string | null;
}

/** Only with tradableCode MARKET_CLOSED: Cairn's own market state of the stock's feed. */
export interface MarketClosed {
  state?: 'closed';
  /** Unix seconds of the next regular US session open (9:30 am New York time). */
  nextOpen?: number | null;
  /** For example: Mon 9:30 AM ET. */
  nextOpenText?: string | null;
  /** Plain words, from Cairn. */
  reason?: string | null;
  feedId?: string | null;
}

/** null when tradable; else the error code /v1/order answers for this quote. */
export type TradableCode = 'MARKET_CLOSED' | 'FAIR_PRICE_REFUSED' | 'STOCK_TRADING_CLOSED' | 'STOCK_CHECK_UNAVAILABLE' | 'STOCK_EXCLUDED' | 'NOT_SUPPORTED_YET' | 'ROUTER_PAUSED';

export interface FairPrice {
  verdict: 'ok' | 'warn' | 'refuse' | 'none';
  /** Only with code reference-stale: the feed that has no fresh round. */
  stale?: { feed: string; pair: string; reason: 'stale' | 'paused' | 'missing' | 'unreachable'; updatedAt: number | null; ageSec: number | null };
  /** Only with code reference-depeg: the stablecoin that is more than 1 % off its $1 peg. */
  depeg?: { token: string; symbol: string; usd: number; offBps: number };
  code: 'within-band' | 'reference-stale' | 'reference-depeg' | 'gap-warn' | 'gap-refuse' | 'reference-mismatch' | 'no-reference' | 'no-effective-price' | (string & {});
  /** > 0: the route gives you less than the reference (fees and price impact included); < 0: more. */
  deviationBps: number | null;
  thresholds?: { warnBps: number; refuseBps: number; sanityBps: number };
  reference?: { price: string | null; priceUnit: string; priceWithheld?: string; uncertaintyBps: number; input: ReferenceSide; output: ReferenceSide } | null;
  /** Who the reference was: each source used, once. Empty when no reference was used. */
  referenceSources?: ReferenceSource[];
  /** Only with code market-closed (stock tokens): the next open. */
  market?: MarketClosed;
  text: string;
}

export interface SafetyRisk {
  level: 'info' | 'caution' | 'risk';
  code: 'test-token' | 'stock-token' | 'thin' | 'transfer-tax' | 'sell-blocked' | 'transfer-tax-input' | 'sell-blocked-input' | 'no-sell-route' | 'round-trip-loss' | (string & {});
  text: string;
}

export interface SafetyTokenFacts {
  address: Address;
  testToken: string | null;
  stock: boolean;
  transfer: { status: 'ok' | 'tax' | 'sell-blocked' | 'not-simulated' | 'not-checked' | 'skipped' | (string & {}); buyTaxBps?: number | null; sellTaxBps?: number | null; text: string; [k: string]: unknown } | null;
}

export interface Safety {
  summary: 'risk' | 'caution' | 'no-red-flags' | 'reference-token' | 'not-checked';
  summaryText: string;
  risks: SafetyRisk[];
  /** Checks that applied to this trade but did not run for this quote (timed out, could not be simulated, router busy). */
  notChecked?: { check: 'transfer-out' | 'sell-back' | 'transfer-in' | 'liquidity'; text: string }[];
  outputToken: SafetyTokenFacts & {
    sellBack: { status: 'ok' | 'high-loss' | 'no-route' | 'not-checked' | 'skipped' | (string & {}); roundTripLossBps: number | null; text: string; [k: string]: unknown } | null;
    liquidity: { pool: Address; usd: number | null; thin: boolean | null; text: string; [k: string]: unknown } | null;
  };
  inputToken: SafetyTokenFacts;
}

/** The issuer's rules for a tokenised stock (from the Gully Core SDK's verified stock record). */
export interface WrapperFacts {
  issuer: string;
  ticker: string;
  proxy: string;
  verifiedAt: string;
  rebasing: boolean;
  holderRestrictions: { allowlist: boolean; blocklist: boolean; pause: boolean; issuerBurn: boolean };
  upgradeable: boolean;
  uiMultiplier: boolean;
  wrapper: Record<string, unknown> | null;
  lines: string[];
  source: string;
}

export interface StockListItem {
  /** A 0x address, or a Solana mint on chainId 'solana'. */
  address: Address | string;
  symbol: string;
  ticker: string;
  decimals: number;
  issuer: string;
  rebasing: boolean;
  quoted: boolean;
  excludedReason: string | null;
  wrapper: WrapperFacts | null;
  /** true when Cairn carries a perp-implied feed for the ticker (stockPerpImplied answers); null when Cairn's list could not be read. Not sent for Solana. */
  perpImplied?: boolean | null;
  /** Solana: the stock's name, its reference feed, and whether an order can be built for it now. */
  name?: string;
  reference?: Record<string, unknown> | null;
  status?: string;
  tradable?: boolean;
  /** The $10 quote check of this stock token; null when the last run did not cover it. */
  liquidityCheck?: LiquidityCheck | null;
}

/** Tokenised stocks on a chain. `tradable` says whether stock orders are open there right now; orders go through order(). */
export interface StockList {
  chainId: number | 'solana';
  tradable: boolean;
  tradableReason: string | null;
  /** When this list was last read; null on Solana, where it is part of the service. */
  listReadAt?: string | null;
  /** Age of the list when this was answered. */
  listAgeSeconds?: number;
  /** Plain-words risk line for tokenised stocks; show it next to any stock trade. */
  risk?: string;
  /** The last run of the liquidity check: its quote size, its price-impact limit and when it ran. */
  liquidityChecked?: { quoteUsd: number | null; limitBps: number | null; checkedAt: string | null } | null;
  stocks: StockListItem[];
  notes: string[];
}

/** Cairn perp-implied price series of a stock ticker (last 24 h). Not the official exchange price. */
export interface StockPerpImplied {
  ticker: string;
  feed: string;
  address: string | null;
  chainId: number;
  source: 'cairn-perp-implied';
  label: string;
  session: string | null;
  /** [unix ms, usd], oldest first. */
  points: [number, number][];
  readAt: string;
}

export interface StockQuoteParams {
  /** Robinhood 4663, BNB 56, Base 8453, or 'solana' (Sunrise tokenized stocks). */
  chainId: ChainId | 'solana';
  /** The stock token (see stocks()): a 0x address, or a Solana mint on 'solana'. */
  token: Address | string;
  side?: 'buy' | 'sell';
  /** Trade size in dollars (default 100). */
  amountUsd?: number;
}

export interface StockQuote {
  chainId: number | 'solana';
  token: { address: Address; symbol?: string; decimals?: number; [k: string]: unknown };
  wrapper: WrapperFacts | null;
  side: 'buy' | 'sell';
  amountUsd: number;
  inputToken: Address;
  outputToken: Address;
  inAmount: string;
  outAmount: string;
  quotedWith: Record<string, unknown> | null;
  route: Record<string, unknown> | null;
  venues: Array<{ venue: string; name: string; gullyCore: boolean; routerFeeBps: number | null; outAmount: string; effectiveUsd: number | null; deviationBps: number | null; best: boolean }>;
  routerFee: Record<string, unknown> | null;
  /** Dollars per share-token the route trades at, router fee included. */
  effectiveUsd: number | null;
  reference: { basis: 'official' | 'last-close' | 'perp-implied' | 'none'; usd: number | null; usdWithheld?: string; uncertaintyBps: number | null; updatedAt: number | null; feed?: string; label?: string };
  deviationBps: number | null;
  fairPrice: { verdict: 'ok' | 'warn' | 'refuse' | 'none'; code: string; text: string; thresholds?: Record<string, number>; referenceSources?: ReferenceSource[] };
  /** Who the reference was (Cairn for a perp-implied price, with its feed, round and age). */
  referenceSources?: ReferenceSource[];
  market: { state: 'open' | 'closed' | 'unknown'; session: string | null };
  priceImpactBps: number | null;
  blockNumber: string | null;
  /** Whether a stock order can be built for this quote right now (the API's live answer; the spec copy says false). */
  tradable: boolean;
  tradableReason: string | null;
  /** Plain-words risk line for tokenised stocks; show it next to any stock trade. */
  risk?: string;
  notes: string[];
  readAt: number;
}

export interface Transaction {
  chainId: number;
  from?: Address;
  to: Address;
  data: Hex;
  value: string;
  gas?: string | null;
}

export interface ApprovalStep {
  kind: 'erc20-approve' | 'permit2-approve' | (string & {});
  token: Address;
  spender: Address;
  amount: string | null;
  transaction: Transaction;
}

export interface Order extends Quote {
  taker: Address;
  recipient: Address;
  deadline: number | null;
  /** Send these first when present; then ask order() again. transaction is null until then. */
  approvals: ApprovalStep[];
  transaction: Transaction | null;
  simulated: boolean;
  next: string;
  /** Your order id (with an API key): webhooks and orderState() use it. */
  orderId?: string;
  /**
   * With batch=true when the swap needs approvals, and always with recipients: the calls to send from the taker as ONE
   * atomic batch, in order (approvals, the swap, the payouts). Never send them one by one.
   */
  batch?: { atomicRequired?: boolean; simulated?: boolean; calls: { chainId?: number; to: Address; data: Hex; value: string }[] } | null;
  /** Only with recipients: the payouts, each from the taker's own account after the swap. */
  recipients?: Array<{ address: Address; bps?: number; amount?: string }>;
  /** Only with recipients: the sum of the payouts, base units. */
  payoutTotal?: string;
  /** Only with recipients: minOutAmount minus the payouts, what the taker keeps at the least. */
  takerKeepsAtLeast?: string;
  /** Whether the taker's funds were checked before building (checkFunds). */
  funds?: { checked: boolean; text?: string };
  /**
   * What stops this order from running for this taker, when RouterHouse checked it: not enough of the input token
   * (`balance`) or not enough native coin for the network fee (`gas`). When set, `transaction` is null.
   * Older API answers carry no `issues`; executeOrder() then relies on the wallet's own check.
   */
  issues?: OrderIssues | null;
  /** 'INSUFFICIENT_BALANCE' only when the taker is short (then `issues` says by how much). */
  code?: 'INSUFFICIENT_BALANCE';
}

/** One shortfall: the token, what the taker holds and what the order needs (base units, as strings). */
export interface OrderIssue {
  token: string;
  have: string;
  need: string;
  /** A plain sentence from the API, when it sends one. */
  message?: string;
  [k: string]: unknown;
}

/** Shortfalls RouterHouse found for this taker before building the transaction. */
export interface OrderIssues {
  balance?: OrderIssue | null;
  gas?: OrderIssue | null;
  [k: string]: unknown;
}

/** One hit of searchTokens(). Being listed is not a check of the token: read tokenChecks() before buying. */
export interface TokenSearchHit {
  chainId: number | SolanaChainId;
  address: string;
  symbol: string | null;
  name: string | null;
  decimals: number | null;
  logo?: string | null;
  /** token, a tokenised stock, or a DEEP market on Solana. */
  kind?: 'token' | 'stock' | 'deep';
  /** Ids of the token lists that name it (see TokenSearchResult.sources). */
  sources?: string[];
  /** What matched: address, symbol, name... */
  match?: string;
  /** USD in the pools RouterHouse read for this search (top 5, EVM), else null. */
  liquidityUsd?: number | null;
  /** Pool depth under $500 (null when not read). */
  thin?: boolean | null;
  /** Whether pool depth was read for this hit. */
  depthRead?: boolean;
  /** How it trades: pool, curve or launch, and whether RouterHouse can buy and sell it. */
  market?: TokenMarket | null;
  /** The $10 quote check, for a listed stock token; null for a token the check does not cover. */
  liquidityCheck?: LiquidityCheck | null;
  [k: string]: unknown;
}

/** GET /v1/tokens/search: tokens on one chain whose name, symbol or address matches the query, best match first. */
export interface TokenSearchResult {
  chainId: number | SolanaChainId;
  query: string;
  results: TokenSearchHit[];
  /** The token lists searched, with how many tokens each holds. */
  sources: Array<{ id: string; name: string; tokens: number; [k: string]: unknown }>;
  indexedAt: string;
  tokensIndexed: number;
  /** The ranking rule, in words. */
  rankedBy: string;
  note: string;
  [k: string]: unknown;
}

/** A chain the launchpad data API reads: an EVM chain id or 'solana'. */
export type LaunchpadChain = 8453 | 56 | 4663 | 99901 | 6714 | 1 | 'solana';

/** GET /v1/launchpad/coverage: what the launchpad data API reads on each chain, and what it does not. */
export interface LaunchpadCoverage {
  chains?: Array<Record<string, unknown>>;
  intervals?: string[];
  /** One row per launchpad adapter: covered or blocked, contracts with their source and date checked, fixtures, how graduation is read. */
  adapters?: Array<Record<string, unknown>>;
  history?: Record<string, unknown>;
  limits?: Record<string, unknown>;
  notes?: string[];
}

/**
 * One part of a token answer (price, liquidity, supply, route, chart; also curve, markets, name where they are late).
 * read; not-read-yet = still on its way (ask again after a second); not-read = could not be read just now; none = there is none.
 */
export interface AnswerPart {
  state?: 'read' | 'not-read-yet' | 'not-read' | 'none' | (string & {});
  readAt?: string | null;
}

/** The parts of a token answer by name. With `partial`, a part that is still being read is `not-read-yet` and its field is null. */
export type AnswerParts = Record<string, AnswerPart>;

/** Market cap = price x supplyWithoutBurned: coins in the burn addresses are taken off, locked coins are not. */
export interface MarketCap {
  usd?: number;
  basis?: 'supply-without-burned' | (string & {});
  text?: string;
  [k: string]: unknown;
}

/** Price x totalSupply, burned coins included. Not the market cap. */
export interface FullyDiluted {
  usd?: number;
  text?: string;
  [k: string]: unknown;
}

/** GET /v1/launchpad/tokens/{chain}/{address}: token page data read from chain. A field that could not be read is null. */
export interface LaunchpadToken {
  /** One entry per part of the answer. */
  parts?: AnswerParts;
  /** true = a part is still being read: ask again after a second. Absent once everything is in. */
  pending?: boolean;
  /** 2 = prices from trades follow the price rule; left out while the stored prices of the coin are not checked yet. */
  priceRule?: number;
  /** true = the price comes only from thin pools, or from pools whose depth cannot be read. Present together with priceRule. */
  priceThin?: boolean;
  chainId?: number | string;
  address?: string;
  symbol?: string | null;
  name?: string | null;
  decimals?: number | null;
  logo?: string | null;
  price?: LaunchpadPrice | null;
  /** null when the price or the burned coins could not be read; notes says which. */
  marketCap?: MarketCap | null;
  fullyDiluted?: FullyDiluted | null;
  /** The total supply in whole coins, burned coins included. */
  totalSupply?: number | null;
  /** totalSupply minus the coins held by the burn addresses, read at the same block. null = the burn addresses could not be read. */
  supplyWithoutBurned?: number | null;
  /** The block (Solana: slot) both supplies were read at. */
  supplyBlock?: number | null;
  /** One pool, for safety limits. null = no pool was read in the last hour, never 0. */
  liquidity?: LaunchpadLiquidity | null;
  /** All pools that were read, added up: the figure to show, not a safety limit. */
  liquidityAllPools?: LaunchpadLiquidityAllPools | null;
  /** usd is the whole volume, or null (never 0) while the last 24 hours are not fully known; atLeastUsd is shown with the words "at least". */
  volume24h?: Record<string, unknown> | null;
  /** What change24hPct compares: trades of the last 24 hours, or prices RouterHouse sampled 20 to 30 hours ago and now. */
  change24hBasis?: 'trades' | 'quote-samples' | null;
  change24hPct?: number | null;
  market?: Record<string, unknown> | null;
  curve?: Record<string, unknown>;
  holders?: Record<string, unknown> | null;
  coverage?: LaunchpadCoverageState;
  swap?: Record<string, unknown>;
  links?: Record<string, unknown>;
  updatedAt?: string;
  notes?: string[];
}

/** The price of a token answer. */
export interface LaunchpadPrice {
  usd?: number;
  source?: string;
  text?: string;
  /** The time of the trade, when the price is the last trade. */
  at?: string | null;
  /** true = the newest trades are not read yet: this is the price of an old trade (`at`), not the price now. */
  old?: boolean;
  [k: string]: unknown;
}

/** One named pool of a token answer: the pool the trade uses when it was read, else the deepest pool read. Compare two reads only when `pool` is the same. */
export interface LaunchpadLiquidity {
  /** Twice what the pool holds of the coin it is traded against (on a curve: what the curve holds). */
  usd?: number;
  /** true = under $500 there, or in the pool most trades go through. */
  thin?: boolean;
  text?: string | null;
  pool?: string | null;
  venue?: string | null;
  basis?: 'trade-pool' | 'deepest-pool' | 'curve';
  [k: string]: unknown;
}

/** Every pool of a token that was read, added up. */
export interface LaunchpadLiquidityAllPools {
  usd?: number;
  /** true = some pools are not in it: show it with the words "at least". */
  partial?: boolean;
  /** How many pools are in the sum. */
  pools?: number;
  /** How many pools are known. */
  poolsListed?: number;
  /** The oldest of the reads (ISO time). */
  readAt?: string;
  text?: string;
}

/** A time in which the trades of at least one pool are not read yet (ISO times). */
export interface LaunchpadGap {
  from?: string;
  to?: string;
}

/** One trade of a token (GET /v1/launchpad/tokens/{chain}/{address}/trades). */
export interface LaunchpadTrade {
  id?: string;
  /** Milliseconds. */
  time?: number;
  side?: 'buy' | 'sell';
  /** false = counts for the volume only. */
  setsPrice?: boolean;
  priceUsd?: number | null;
  amountToken?: string;
  amountQuote?: string;
  quoteSymbol?: string | null;
  usd?: number | null;
  maker?: string | null;
  tx?: string;
  explorerUrl?: string | null;
  /** How usd was priced: stable, at-trade (hourly or daily price series), quote-trades (the quote coin's own trades in the hour before) or now (today's reference). */
  usdBasis?: string | null;
  makerKind?: string | null;
  /** The venue or launchpad the trade came from. */
  venue?: string | null;
  /** The pool, pool manager or curve contract. */
  pool?: string | null;
}

/** GET /v1/launchpad/tokens/{chain}/{address}/trades: newest first; pass `next` as `before` for the page before. */
export interface LaunchpadTrades {
  /** true = the markets are still being looked for: ask again in a few seconds. */
  pending?: boolean;
  /** 2 = prices from trades follow the price rule; left out while the stored prices of the coin are not checked yet. */
  priceRule?: number;
  /** true = the price comes only from thin pools, or from pools whose depth cannot be read. */
  priceThin?: boolean;
  /** Time of the newest trade read. */
  newestTradeAt?: string | null;
  /** true = the newest trades of this token are not read yet. */
  behind?: boolean;
  chainId?: number | string;
  address?: string;
  trades?: LaunchpadTrade[];
  next?: string | null;
  source?: string;
  market?: Record<string, unknown> | null;
  historyFrom?: string | null;
  /** Solana only: times whose trades are not all read yet, oldest first. Empty = no gap in this answer. */
  gaps?: LaunchpadGap[];
  notes?: string[];
}

/** The coverage object of a token answer: how well the token is read, and what to do when it is not. */
export interface LaunchpadCoverageState {
  /** behind = the newest trades are not read yet. */
  trades?: 'live' | 'behind' | 'none';
  candles?: 'live' | 'behind' | 'samples' | 'none';
  /** true = the history of this token is being read again from the chain; absent otherwise. */
  rereading?: boolean;
  /** Time of the newest trade read. */
  newestTradeAt?: string | null;
  holders?: string;
  historyFrom?: string | null;
  backfill?: string | null;
  markets?: number;
  text?: string;
  /** read, reading (the markets are being looked for now: ask again in a few seconds), curve-not-read (a launchpad curve that is not read), read-failed (ask again in a minute) or no-market. */
  state?: 'read' | 'reading' | 'curve-not-read' | 'read-failed' | 'no-market';
  launchpad?: string | null;
  /** lpq_<12 hex>; null when state is read or reading. */
  requestId?: string | null;
  requestUrl?: string | null;
  checkUrl?: string | null;
}

/** GET /v1/launchpad/check/{chain}/{address}: whether a launchpad (or the launchpad of a token) is read, and why not. */
export interface LaunchpadCheck {
  chainId?: number | string;
  address?: string;
  covered?: boolean;
  subject?: 'launchpad-contract' | 'token' | 'unknown';
  launchpad?: string | null;
  /** The adapter or reader id that reads it. */
  source?: string | null;
  sources?: Array<Record<string, unknown>>;
  adapter?: Record<string, unknown>;
  reason?: string | null;
  needs?: string[];
  /** lpq_<12 hex>; null when covered. */
  requestId?: string | null;
  requestUrl?: string;
  checkUrl?: string;
  requestApi?: string;
  checkedAt?: string;
}

/** POST /v1/launchpad/requests body: ask for a launchpad to be read. contact = an email, an https link or an @handle. */
export interface LaunchpadRequestBody {
  launchpad: string;
  chain: number | 'solana';
  /** The launchpad contract (EVM) or program (Solana) address. */
  contract: string;
  contact: string;
  note?: string;
}

/** POST /v1/launchpad/requests answer. */
export interface LaunchpadRequestReceipt {
  requestId?: string;
  state?: 'new' | 'reading' | 'building' | 'done' | 'declined';
  duplicate?: boolean;
  asks?: number;
  checkUrl?: string;
  text?: string;
}

/** Chains of the bridge endpoints (Relay is a watched venue until RouterHouse's own cross-chain routes open). */
export type BridgeChainId = 1 | 8453 | 56 | 4663 | 42161 | 99901;

/** GET /v1/bridge/quote and /v1/bridge/order parameters. amount in the input token's smallest units; user is required for an order. */
export interface BridgeParams {
  originChainId: BridgeChainId;
  destinationChainId: BridgeChainId;
  inputToken?: string;
  outputToken?: string;
  amount: bigint | string;
  user?: string;
  recipient?: string;
  integrator?: string;
  slippageBps?: number;
}

/** GET /v1/bridge, /v1/bridge/quote, /v1/bridge/order and /v1/bridge/orders/{id} answers, as the API sends them. */
export type BridgeAnswer = Record<string, unknown>;

export type LaunchpadInterval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

/** GET /v1/launchpad/tokens/{chain}/{address}/candles: USD candles as [time, open, high, low, close, volume] rows. */
export interface LaunchpadCandles {
  /** true = the markets are still being looked for: ask again in a few seconds. */
  pending?: boolean;
  /** 2 = prices from trades follow the price rule; left out while the stored prices of the coin are not checked yet. */
  priceRule?: number;
  /** true = the price comes only from thin pools, or from pools whose depth cannot be read. */
  priceThin?: boolean;
  /** true = every trade of the last 24 hours is read, and the last close is near the price now. */
  complete?: boolean;
  /** Why complete is false. */
  incompleteWhy?: string;
  /** Time of the newest trade read. */
  newestTradeAt?: string | null;
  /** true = the newest trades of this token are not read yet. */
  behind?: boolean;
  chainId?: number | string;
  address?: string;
  interval?: string;
  priceIn?: 'usd';
  candles?: Array<Array<number | null>>;
  source?: 'trades' | 'samples' | 'none';
  historyFrom?: string | null;
  /** Solana only: times whose trades are not all read yet, oldest first. Empty = no gap in this answer. */
  gaps?: LaunchpadGap[];
  /** Solana only: stored times left out because no trade set a price in them while the trades of a pool were not read. */
  leftOutUnread?: number;
  notes?: string[];
}

/** GET /v1/tokens/solana/{mint}: facts of a Solana token read from chain. A field that could not be read is null. */
export interface SolanaTokenFacts {
  chainId: SolanaChainId;
  address: string;
  symbol: string | null;
  name: string | null;
  decimals: number | null;
  logo: string | null;
  /** Total supply, base units as a decimal string. */
  supply: string | null;
  program: 'spl-token' | 'token-2022' | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  /** Token-2022 transfer fee, basis points. */
  transferFeeBps: number | null;
  extensions: string[];
  priceUsd: number | null;
  price: Record<string, unknown> | null;
  unpriced: boolean;
  /** The $10 quote check of a listed stock token; null when the check does not cover this token. */
  liquidityCheck?: LiquidityCheck | null;
  marketCapUsd: number | null;
  /** Price x supplyWithoutBurned (the incinerator's coins taken off). null when the price or the burned coins could not be read. */
  marketCap?: MarketCap | null;
  fullyDiluted?: FullyDiluted | null;
  /** The total supply in whole coins, burned coins included. */
  totalSupply?: number | null;
  supplyWithoutBurned?: number | null;
  /** The slot both supplies were read at. */
  supplyBlock?: number | null;
  /** Pool depth in dollars is not measured on Solana yet: always null. */
  liquidity: null;
  checks: Record<string, unknown> | null;
  readAt: string;
  notes: string[];
  [k: string]: unknown;
}

/** One shortfall (spec FundsIssue): base units as decimal strings, with the same numbers in words. */
export interface FundsIssue {
  token: string;
  symbol: string | null;
  have: string;
  need: string;
  short: string;
  haveText: string;
  needText: string;
  /** Gas shortfall only. */
  gasUnits: string;
  gasPriceWei: string;
  parts: string[];
  text: string;
}

/** One row of a Solana quote's venue comparison. */
export interface SolanaVenueRow {
  /** Venue id from venues('solana'); a split route is ids joined by +. */
  venue: string;
  name: string;
  via: 'solana-router';
  /** That venue alone, after the router fee; null = no pool of it fills the pair. */
  outAmount: string | null;
  netOutAmount: string | null;
  hops: number | null;
  chosen: boolean;
  split: boolean;
  vsChosenBps: number | null;
}

/** Only on an exact-output answer (amountOut). */
export interface ExactOut {
  /** The output asked for, base units. */
  amountOut: string;
  method: 'solved-exact-in';
  /** amountOut grossed up by the price protection: the quoted output had to reach this. */
  targetOutAmount: string;
  quotesUsed: number;
  text: string;
}

/** One payout of OrderParams.recipients: a share of the order's minimum out (bps) or a fixed amount (base units). */
export type OrderRecipient = { address: Address; bps: number; amount?: never } | { address: Address; amount: bigint | string; bps?: never };

export interface Chain {
  /** A number for EVM chains; "solana" for Solana. */
  chainId: number | SolanaChainId;
  explorer?: string;
  name: string;
  family: string;
  nativeToken: string;
  status: 'live' | 'unavailable';
  /** Only while liquidityCheck.state is 'no-liquidity': the sentence to show next to the chain (the pair and the time of the check). */
  liquidityText?: string;
  /** The chain's own $10 quote check; null when the last run did not cover it. 'no-liquidity': do not present the chain as one to swap on. status and ordersOpen do not change with it. */
  liquidityCheck?: LiquidityCheck | null;
  venues: number | null;
  outsideVenues: number | null;
  /** Venues set aside because a buy or a sell failed the venue-roundtrip check. Not counted in venues. */
  pausedVenues?: number | null;
  /** Venues with no pool on this chain yet. Not counted in venues. */
  venuesWithoutPools?: number | null;
  routerFeeBps: number | null;
  gullyCorePoolFeeBps: number;
  fillRouter: { address: Address | null } | null;
  /** EVM chains: whether integrator fees are open there and their cap in bps (today open on 8453, 56, 4663; absent on Solana, where platformFeeBps + feeAccount work). */
  integratorFees?: { open: boolean; maxBps: number };
  /** False on a chain served for quotes whose swaps are not open yet: POST /v1/order answers 422 NOT_OPEN_YET. */
  ordersOpen?: boolean;
  /** Set while swaps through outside venues are paused on this chain: order() answers 422 ROUTER_PAUSED, quotes stay on. Clears by itself. */
  ordersPaused?: { code: 'ROUTER_PAUSED'; text: string } | null;
  /** Set when the entry comes from the list built into the SDK because the API could not be reached. */
  fallback?: true;
}

export interface Venue {
  id: string;
  name: string;
  /** Display only. Never used to pick a route. */
  label?: string;
  kind: string;
  via: 'gully-core-pools' | 'fill-router' | 'solana-router' | (string & {});
  /** EVM: the contract swaps go through. Solana: the venue's program id (base58). */
  contract: string;
  /** Solana: the venue's program ids. */
  programs?: Record<string, string>;
  /** Solana: used when the caller names no dexes. */
  default?: boolean;
  /** Solana: the venue registry status. testing = routed, with an open point in its written review; off = not routed. */
  status?: 'on' | 'testing' | 'off' | 'paused' | 'no-pools';
  /** Plain words for status, e.g. Paused or No pool found. */
  statusWords?: string;
  /** true when the venue is paused: no quote or order goes through it. */
  paused?: boolean;
  pauseReason?: string;
  pausedSince?: string;
  type?: string;
  graduatesTo?: string;
  enabled: boolean;
  routerFeeBps: number | null;
}

export interface VenueList {
  chainId: number | SolanaChainId;
  routers?: { gullyCorePools: Address | null; fillRouter: Address | null };
  /** Solana: the router fee and whether it is collected. */
  routerFee?: { bps: number; onGullyCorePools: number; collecting: boolean | null };
  routerFeeBps: number | null;
  venues: Venue[];
  notes: string[];
  /** SHA-256 of the venue registry bundle the list was read from. */
  registrySha256?: string;
  /** Solana: the closed list of programs an order may call (the router refuses to build an order that calls any other). null = not read right now. */
  orderPrograms?: { standard?: Array<{ name?: string; program?: string; use?: string }>; venues?: Array<{ venue?: string; program?: string }> } | null;
}

export interface TxStatus {
  chainId: number | 'solana';
  /** An EVM hash, or a Solana signature. */
  tx: Hex | string;
  /** 'failed' is Solana (see error); 'reverted' is EVM. */
  /** 'expired' is Solana, with lastValidBlockHeight: the swap can no longer land, so a new order is safe. 'not_found' can still land. */
  status: 'pending' | 'success' | 'reverted' | 'failed' | 'expired' | 'not_found';
  /** Solana, with taker and outputMint, once the swap landed: what that wallet received, in base units; null = could not be read yet. */
  received?: string | null;
  /** Solana, with lastValidBlockHeight, while the signature is unknown: the newest final block height; null = could not be read. */
  finalizedBlockHeight?: number | null;
  blockNumber: number | null;
  confirmations: number;
  from: Address | null;
  to: Address | null;
  via: string | null;
  routedByRouterHouse?: boolean;
  gasUsed?: string;
  effectiveGasPriceWei?: string | null;
  explorerUrl: string | null;
  /** Solana only: slot, confirmation status and the program error of a failed transaction. */
  slot?: number | null;
  confirmationStatus?: string | null;
  error?: unknown;
  /** Only with ?orderId= and your key. */
  order?: OrderState | null;
}

/** An order RouterHouse watches for you (with an API key). */
export interface OrderState {
  orderId: string;
  chainId: number;
  state: 'open' | 'filled' | 'failed' | 'expired';
  inputToken: Address;
  outputToken: Address;
  amountIn: string;
  minOutAmount: string;
  /** What the recipient got; null when not readable. */
  outAmount: string | null;
  taker: Address;
  recipient: Address;
  router: Address;
  via: string | null;
  tx: Hex | null;
  blockNumber: number | null;
  /** ms since 1970 */
  deadline: number;
  createdAt: string;
  closedAt: string | null;
}

export type WebhookEventType = 'order.filled' | 'order.failed' | 'order.expired';
export interface WebhookEndpoint {
  id: string;
  url: string;
  events: WebhookEventType[];
  description: string | null;
  active: boolean;
  secretHint: string;
  createdAt: string;
}
export interface WebhookEndpointWithSecret extends WebhookEndpoint {
  /** whsec_... shown once: store it in your server's secrets. */
  secret: string;
  secretNote?: string;
}
export interface WebhookDelivery {
  id: string;
  eventId: string;
  endpointId: string;
  type: string | null;
  orderId: string | null;
  state: 'pending' | 'sending' | 'delivered' | 'failed' | 'cancelled';
  attempts: number;
  nextAttemptAt: string | null;
  lastStatus: number | null;
  lastError: string | null;
  lastAttemptAt: string | null;
  lastMs: number | null;
  createdAt: string;
}
/** The JSON body RouterHouse POSTs to your endpoint. The same id on every retry and resend. */
export interface WebhookEvent {
  id: string;
  type: WebhookEventType | 'webhook.test';
  createdAt: string;
  data: OrderState & { reason?: 'reverted' | 'deadline-passed' | null; explorerUrl?: string | null };
}

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  tier: string | null;
}

/** An EVM chain from /v1/chains (numeric chain id). */
export type EvmChain = Chain & { chainId: number };
/** True for EVM chains; false for Solana. Use it before code that needs a numeric chain id. */
export function isEvmChain<T extends { chainId: number | string }>(c: T): c is T & { chainId: number } {
  return typeof c.chainId === 'number';
}

// ---- coin facts, prices, wallet views, checks, alerts, follows (read the API reference for every field) -------------

/** Coin facts for a token: what a coin card shows. Money is in USD; `unpriced` means no price could be read. */
export interface TokenFacts {
  chainId: number;
  address: string;
  symbol: string | null;
  name: string | null;
  decimals: number;
  /** https only */
  logo: string | null;
  testToken: string | null;
  priceUsd: number | null;
  price: { usd: number; source: string; text: string } | null;
  /** true only when every price read is in and none has a price. A price still being read or not readable is false, with parts.price.state. */
  unpriced: boolean;
  /** The $10 quote check of a listed stock token; null when the check does not cover this token. */
  liquidityCheck?: LiquidityCheck | null;
  marketCapUsd: number | null;
  /** Price x supplyWithoutBurned. null when the price or the burned coins could not be read; notes says which. */
  marketCap: MarketCap | null;
  fullyDiluted?: FullyDiluted | null;
  /** The total supply in whole coins, burned coins included. */
  totalSupply?: number | null;
  /** totalSupply minus the coins held by the burn addresses, read at the same block. null = the burn addresses could not be read. */
  supplyWithoutBurned?: number | null;
  /** The block both supplies were read at. */
  supplyBlock?: number | null;
  /** One entry per part of the answer: price, liquidity, supply, route, chart; also curve, markets, name where they are late. */
  parts?: AnswerParts;
  /** true = a part is still being read (asked with `partial`): ask again after a second. Absent once everything is in. */
  pending?: boolean;
  /** Depth of the pool the route delivers the token from. thin = under $500. */
  liquidity: { usd: number; thin: boolean; pool: string | null; text: string } | null;
  change24hPct: number | null;
  chart: { range: string; points: number[][]; source: string; text: string };
  curve: { onCurve: boolean; venue: string | null; graduatesTo: string | null; routing: 'live' | 'not-listed' | (string & {}); text: string | null };
  route: Record<string, unknown> | null;
  readAt: string;
  notes: string[];
}

export interface Price {
  token: string;
  symbol: string | null;
  decimals: number | null;
  usd: number | null;
  fresh: boolean;
  source: string | null;
  label: string | null;
  reason: string | null;
  thin: boolean | null;
  liquidityUsd: number | null;
}

export interface PortfolioNotRead {
  chainId?: number | string;
  chain?: string;
  /** null = not one coin but the whole chain, its coin list, or a group of coins. */
  token?: string | null;
  symbol?: string | null;
  /** 'price' = the coin is held and listed, but has no price now. */
  reason?: 'balance' | 'decimals' | 'price' | 'too-many' | 'coin-list' | 'chain';
  text?: string;
}

export interface Portfolio {
  address: string;
  family: 'evm' | 'solana';
  totalUsd: number;
  unpricedTokens: number;
  chains: Array<Record<string, unknown>>;
  chainsNotRead: unknown[];
  /** true = something the wallet holds or may hold was not read or has no price: never show totalUsd as the whole wallet. */
  partial?: boolean;
  /** What was not read or not priced. Empty = every coin looked for was read and priced. */
  notRead?: PortfolioNotRead[];
  fills: Array<Record<string, unknown>>;
  fillsAvailable: boolean;
  notes: string[];
}

/** Automatic checks of one token. A clean result means "no red flags found", never more than that. */
export interface TokenChecks {
  chainId: number | 'solana';
  chainName: string;
  token: string;
  symbol: string | null;
  summary: { passed: number; found: number; notChecked: number; text: string };
  checks: Array<Record<string, unknown>>;
  price: Record<string, unknown>;
  facts: Record<string, unknown>;
  wording: string;
  url: string;
}

export interface PriceAlertInput {
  chainId: number | 'solana';
  token: string;
  type: 'above' | 'below' | 'move';
  usd?: number;
  pct?: number;
  windowMin?: 15 | 60 | 240 | 1440;
  direction?: 'up' | 'down' | 'either';
  repeat?: boolean;
  note?: string;
}

export interface PriceAlert {
  id: string;
  chainId: number | 'solana';
  token: string;
  symbol: string | null;
  condition: Record<string, unknown>;
  text: string;
  note: string | null;
  repeat: boolean;
  state: 'active' | 'paused' | 'done';
  lastCheck: Record<string, unknown> | null;
  fired: number;
  lastFiredAt: string | null;
  createdAt: string;
}

/** GET /v1/chains/solana/venues/deep/markets: DEEP pools and open curves, read live. */
export interface DeepMarkets {
  chainId: 'solana';
  /** One row per token: an open curve (progress, quote raised, quote at completion), else its DeepSwap pools added up. */
  markets: Record<string, unknown>[];
  /** Tokens with no tokens sold yet. */
  noTradesYet: Record<string, unknown>[];
  /** How many test launches were left out of the lists (DEEP test tokens are never listed). */
  hidden?: number;
  /** SOL in USD used for the USD figures; null when it could not be read. */
  solUsd: number | null;
  solUsdSource: string | null;
  readAt: string;
  notes: string[];
}

/** GET /v1/docs/search: passages of the RouterHouse docs, best match first. */
export interface DocsSearch {
  query: string;
  results: Array<{ title: string; section: string; url: string; markdown: string | null; snippet: string; score: number }>;
  index: Record<string, unknown>;
  method: string;
}

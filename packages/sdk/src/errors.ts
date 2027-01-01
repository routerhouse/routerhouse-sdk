/** Every non-2xx answer becomes a RouterHouseError with the API's own code. */
export type RouterHouseErrorCode =
  | 'BAD_REQUEST' | 'INVALID_KEY' | 'UNSUPPORTED_CHAIN' | 'NOT_FOUND' | 'NO_ROUTE' | 'RATE_LIMITED' | 'BUSY'
  | 'NOT_SUPPORTED_YET' | 'VENUE_FILTER_NOT_BUILDABLE' | 'INSUFFICIENT_BALANCE' | 'SIMULATION_FAILED' | 'STATE_UNREADABLE'
  | 'UPSTREAM_UNAVAILABLE' | 'VENUE_UNAVAILABLE' | 'KEYCHECK_DOWN' | 'RPC_UNAVAILABLE' | 'METHOD_NOT_ALLOWED' | 'FAIR_PRICE_REFUSED' | 'STOCK_TRADING_CLOSED' | 'NO_STOCKS' | 'ORIGIN_NOT_ALLOWED'
  | 'STOCK_EXCLUDED' | 'MARKET_CLOSED' | 'STOCK_CHECK_UNAVAILABLE' | 'VENUE_NOT_AVAILABLE' | 'PRICE_IMPACT_TOO_HIGH' | 'PRICE_IMPACT_CONFIRM' | 'PAYMENT' | 'NO_PRICE' | 'TOKEN_NOT_FOUND'
  | 'STREAM_OFF' | 'ROUTER_PAUSED' | 'TOO_MANY_ALERTS' | 'TOO_MANY_FOLLOWS' | 'TOO_MANY_WALLETS' | 'ALERTS_OFF' | 'FOLLOWS_OFF' | 'UPSTREAM_ERROR'
  | 'SOLANA_UNAVAILABLE' | 'SOLANA_TOO_FAST' | 'ROUTE_NOT_FOUND' | 'NO_ROUTE_NOW'
  | 'APPROVAL_REQUIRED' | 'SLIPPAGE_TOO_HIGH' | 'KEY_REQUIRED' | 'SERVER_ONLY' | 'TOO_MANY_ENDPOINTS' | 'DUPLICATE_ENDPOINT' | 'TOO_MANY_STREAMS' | 'EXACT_OUT_NOT_REACHED' | 'ORDER_EXPIRED' | 'RECIPIENTS_EXCEED_MIN_OUT' | 'NOT_SUPPORTED' | 'NETWORK' | 'TIMEOUT' | 'INTERNAL'
  | 'XCHAIN_NOT_DEPLOYED' | 'XCHAIN_PRICE_STALE' | 'XCHAIN_PRICE_UNAVAILABLE' | 'XCHAIN_FEE_UNKNOWN' | 'XCHAIN_OVER_LIMIT' | 'XCHAIN_HYPE_ONLY' | 'XCHAIN_ASSET_NOT_ACCEPTED' | 'XCHAIN_AMOUNT_TOO_SMALL' | 'AMOUNT_TOO_SMALL' | 'XCHAIN_LEG_REFUSED'
  // raised by this SDK before anything is signed
  | 'NOT_OPEN_YET' | 'UNSAFE_APPROVAL' | 'UNSAFE_ORDER' | 'PRICE_MOVED' | 'APPROVAL_PENDING' | 'INSUFFICIENT_GAS' | (string & {});

export class RouterHouseError extends Error {
  override readonly name: string = 'RouterHouseError';
  /** Set on every error this SDK raises (also on its subclasses), so the check works across bundles and realms. */
  readonly isRouterHouseError = true as const;
  constructor(
    message: string,
    readonly code: RouterHouseErrorCode,
    readonly status: number,
    readonly details?: Record<string, unknown>,
    /** Seconds to wait before retrying, when the API said so (429 / 503). */
    readonly retryAfter?: number,
  ) {
    super(message);
  }
  /** True for answers worth retrying later (rate limit, busy, upstream down, network). */
  get retryable(): boolean {
    return this.status === 429 || this.status === 503 || this.code === 'NETWORK' || this.code === 'TIMEOUT';
  }
}

// One class per kind of answer. Each is a RouterHouseError (same fields), so `instanceof RouterHouseError` and `.code`
// keep working; the class lets you catch a whole kind at once. ERROR_CLASSES maps every code the API names to its class.

/** 429 RATE_LIMITED: wait `retryAfter` seconds (the client already retried reads that many times). */
export class RateLimitedError extends RouterHouseError { override readonly name: string = 'RateLimitedError'; }
/** 503 BUSY: RouterHouse is at capacity, or a chain did not answer in time. Wait `retryAfter` seconds and ask again: it never means "no route". */
export class BusyError extends RouterHouseError { override readonly name: string = 'BusyError'; }
/** The key is missing, wrong, not allowed from this site, or the call is server-to-server only. */
export class AuthError extends RouterHouseError { override readonly name: string = 'AuthError'; }
/** A parameter the API refuses (bad address, slippage too high, too many alerts...). Fix the request. */
export class BadRequestError extends RouterHouseError { override readonly name: string = 'BadRequestError'; }
/** The search finished and no route could be built for this pair and amount (or the venues you named cannot take it). */
export class NoRouteError extends RouterHouseError { override readonly name: string = 'NoRouteError'; }
/** The price is too far from the independent reference (FAIR_PRICE_REFUSED) or the impact is too high. */
export class PriceRefusedError extends RouterHouseError { override readonly name: string = 'PriceRefusedError'; }
/** A tokenised-stock order RouterHouse will not build now (market closed, excluded token, check unavailable). */
export class StockClosedError extends RouterHouseError { override readonly name: string = 'StockClosedError'; }
/** The taker does not hold enough of the input token (INSUFFICIENT_BALANCE). `details` has token, have, need. */
export class InsufficientBalanceError extends RouterHouseError { override readonly name: string = 'InsufficientBalanceError'; }
/** The taker does not hold enough native coin for the network fee (INSUFFICIENT_GAS). `details` has token, have, need. */
export class InsufficientGasError extends RouterHouseError { override readonly name: string = 'InsufficientGasError'; }
/** A chain, token, order or endpoint that does not exist. */
export class NotFoundError extends RouterHouseError { override readonly name: string = 'NotFoundError'; }
/** A RouterHouse dependency (chain RPC, price source, key check) did not answer; worth retrying later. */
export class UpstreamError extends RouterHouseError { override readonly name: string = 'UpstreamError'; }
/** The API could not be reached or did not answer in time (NETWORK / TIMEOUT). */
export class NetworkError extends RouterHouseError { override readonly name: string = 'NetworkError'; }
/** Built but not open on RouterHouse yet (NOT_OPEN_YET; the API's NOT_SUPPORTED_YET too). */
export class NotOpenYetError extends RouterHouseError { override readonly name: string = 'NotOpenYetError'; }
/** This SDK refused to send something (unsafe approval or order, price moved, approval still pending). Nothing was signed. */
export class RefusedBySdkError extends RouterHouseError { override readonly name: string = 'RefusedBySdkError'; }
/** x402: the call needs a payment (PAYMENT). */
export class PaymentRequiredError extends RouterHouseError { override readonly name: string = 'PaymentRequiredError'; }

/** The constructor of an error class in ERROR_CLASSES. */
export type ErrorClass = new (message: string, code: RouterHouseErrorCode, status: number, details?: Record<string, unknown>, retryAfter?: number) => RouterHouseError;

/** Every code the API (and this SDK) uses, and the class its errors carry. A code not listed here gets the base class. */
export const ERROR_CLASSES: Readonly<Record<string, ErrorClass>> = {
  RATE_LIMITED: RateLimitedError, TOO_MANY_STREAMS: RateLimitedError,
  BUSY: BusyError,
  INVALID_KEY: AuthError, KEY_REQUIRED: AuthError, ORIGIN_NOT_ALLOWED: AuthError, SERVER_ONLY: AuthError,
  BAD_REQUEST: BadRequestError, AMOUNT_TOO_SMALL: BadRequestError, METHOD_NOT_ALLOWED: BadRequestError, SLIPPAGE_TOO_HIGH: BadRequestError, APPROVAL_REQUIRED: BadRequestError,
  TOO_MANY_ALERTS: BadRequestError, TOO_MANY_FOLLOWS: BadRequestError, TOO_MANY_WALLETS: BadRequestError, TOO_MANY_ENDPOINTS: BadRequestError,
  DUPLICATE_ENDPOINT: BadRequestError, RECIPIENTS_EXCEED_MIN_OUT: BadRequestError, NOT_SUPPORTED: BadRequestError, ALERTS_OFF: BadRequestError, FOLLOWS_OFF: BadRequestError, STREAM_OFF: BadRequestError,
  XCHAIN_OVER_LIMIT: BadRequestError, XCHAIN_HYPE_ONLY: BadRequestError, XCHAIN_ASSET_NOT_ACCEPTED: BadRequestError, XCHAIN_AMOUNT_TOO_SMALL: BadRequestError, XCHAIN_LEG_REFUSED: BadRequestError,
  NO_ROUTE: NoRouteError, ROUTE_NOT_FOUND: NoRouteError, EXACT_OUT_NOT_REACHED: NoRouteError, VENUE_NOT_AVAILABLE: NoRouteError, VENUE_FILTER_NOT_BUILDABLE: NoRouteError, NO_STOCKS: NoRouteError, NO_PRICE: NoRouteError,
  FAIR_PRICE_REFUSED: PriceRefusedError, PRICE_IMPACT_TOO_HIGH: PriceRefusedError, PRICE_IMPACT_CONFIRM: PriceRefusedError, XCHAIN_PRICE_STALE: PriceRefusedError, XCHAIN_PRICE_UNAVAILABLE: PriceRefusedError,
  STOCK_TRADING_CLOSED: StockClosedError, MARKET_CLOSED: StockClosedError, STOCK_EXCLUDED: StockClosedError, STOCK_CHECK_UNAVAILABLE: StockClosedError,
  INSUFFICIENT_BALANCE: InsufficientBalanceError,
  INSUFFICIENT_GAS: InsufficientGasError,
  NOT_FOUND: NotFoundError, TOKEN_NOT_FOUND: NotFoundError, UNSUPPORTED_CHAIN: NotFoundError,
  UPSTREAM_UNAVAILABLE: UpstreamError, VENUE_UNAVAILABLE: UpstreamError, UPSTREAM_ERROR: UpstreamError, RPC_UNAVAILABLE: UpstreamError, KEYCHECK_DOWN: UpstreamError,
  SOLANA_UNAVAILABLE: UpstreamError, SOLANA_TOO_FAST: UpstreamError, NO_ROUTE_NOW: UpstreamError,
  STATE_UNREADABLE: UpstreamError, ROUTER_PAUSED: UpstreamError, SIMULATION_FAILED: UpstreamError, XCHAIN_FEE_UNKNOWN: UpstreamError, INTERNAL: UpstreamError,
  NETWORK: NetworkError, TIMEOUT: NetworkError,
  NOT_OPEN_YET: NotOpenYetError, NOT_SUPPORTED_YET: NotOpenYetError, XCHAIN_NOT_DEPLOYED: NotOpenYetError,
  UNSAFE_APPROVAL: RefusedBySdkError, UNSAFE_ORDER: RefusedBySdkError, PRICE_MOVED: RefusedBySdkError, APPROVAL_PENDING: RefusedBySdkError,
  PAYMENT: PaymentRequiredError,
};

/** Builds the error for a code: an instance of its class in ERROR_CLASSES (RouterHouseError when the code is new). */
export function routerHouseError(message: string, code: RouterHouseErrorCode, status: number, details?: Record<string, unknown>, retryAfter?: number): RouterHouseError {
  const C = (Object.prototype.hasOwnProperty.call(ERROR_CLASSES, code) ? ERROR_CLASSES[code] : undefined) ?? RouterHouseError;
  return new C(message, code, status, details, retryAfter);
}

export function isRouterHouseError(e: unknown): e is RouterHouseError {
  if (e instanceof RouterHouseError) return true;
  if (typeof e !== 'object' || e === null) return false;
  const x = e as { isRouterHouseError?: unknown; name?: string; code?: unknown };
  return x.isRouterHouseError === true || (x.name === 'RouterHouseError' && typeof x.code === 'string');
}

/**
 * Built but NOT OPEN YET on RouterHouse (or not yet on every chain). These features ship in the SDK so their types are
 * ready, and a call the live API does not serve yet ends in a RouterHouseError with code 'NOT_OPEN_YET' (never a
 * silent failure). Check `chains()` / the docs before relying on any of them. EVM integrator fees are open on the
 * chains where `Chain.integratorFees.open` is true; the
 * `evmIntegratorFee` entry is the error on the other EVM chains.
 */
export const NOT_OPEN_YET = {
  signedOrders: 'Signed limit orders and DCA are not open yet.',
  crossChain: 'Cross-chain orders are not open yet.',
  evmIntegratorFee: 'Integrator fees are not open on this chain yet.',
  stealth: 'Stealth addresses are off.',
} as const;
export type NotOpenYetFeature = keyof typeof NOT_OPEN_YET;

/** The clear error for a feature that is not open yet. `cause` = the API's own answer, when there was one. */
export function notOpenYet(feature: NotOpenYetFeature, cause?: RouterHouseError): RouterHouseError {
  const api = cause ? ` The API answered: ${cause.code} (${cause.message})` : '';
  return new NotOpenYetError(`${NOT_OPEN_YET[feature]}${api}`, 'NOT_OPEN_YET', cause?.status ?? 0, { feature, notOpenYet: true, apiCode: cause?.code });
}

/** Answers that mean "the API does not serve this yet". Anything else (bad key, rate limit, ...) passes through. */
export function rethrowNotOpenYet(feature: NotOpenYetFeature, e: unknown): never {
  if (isRouterHouseError(e) && (e.status === 404 || ['NOT_FOUND', 'NOT_OPEN', 'NOT_OPEN_YET', 'NOT_SUPPORTED_YET', 'XCHAIN_NOT_DEPLOYED', 'ORDERS_NOT_OPEN'].includes(e.code))) throw notOpenYet(feature, e);
  throw e;
}

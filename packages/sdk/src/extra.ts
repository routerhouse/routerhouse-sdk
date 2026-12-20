/**
 * Reads that most apps do not need, kept out of the core bundle: new tokens, token sources, launchpad check and request,
 * and the bridge (Relay is a watched venue until RouterHouse's own cross-chain routes open).
 * @packageDocumentation
 * @module @routerhouse/sdk/extra
 */
// Each function takes the RouterHouse client you already have, so keys, base URL, retries and errors are the same.
import type { RouterHouse } from './client.js';
import type { TokenSearchResult, LaunchpadChain, LaunchpadCheck, LaunchpadRequestBody, LaunchpadRequestReceipt, BridgeParams, BridgeAnswer } from './types.js';

type Call = { get<T>(path: string, signal?: AbortSignal, method?: string, body?: unknown): Promise<T> };
const call = <T>(rh: RouterHouse, path: string, signal?: AbortSignal, method?: string, body?: unknown): Promise<T> => (rh as unknown as Call).get<T>(path, signal, method, body);

/** Tokens newly launched through Gully Core on a chain, newest first. Being listed is not a check of the token. */
export function newTokens(rh: RouterHouse, chainId: number | 'solana', opts: { limit?: number; signal?: AbortSignal } = {}): Promise<TokenSearchResult> {
  const q = new URLSearchParams();
  q.set('chainId', String(chainId));
  if (opts.limit !== undefined) q.set('limit', String(opts.limit));
  return call(rh, `/v1/tokens/new?${q.toString()}`, opts.signal);
}

/** Where token search reads from on each chain, and how each source is doing. */
export function tokenSources(rh: RouterHouse, signal?: AbortSignal): Promise<Record<string, unknown>> {
  return call(rh, '/v1/tokens/sources', signal);
}

/** Whether a launchpad (or the launchpad of a token) is read on a chain, and if not, why and how to ask for it. */
export function checkLaunchpad(rh: RouterHouse, chain: LaunchpadChain, address: string, signal?: AbortSignal): Promise<LaunchpadCheck> {
  return call(rh, `/v1/launchpad/check/${encodeURIComponent(String(chain))}/${encodeURIComponent(address)}`, signal);
}

/** Ask for a launchpad to be read (name, chain, contract or program, contact). */
export function requestLaunchpad(rh: RouterHouse, body: LaunchpadRequestBody, signal?: AbortSignal): Promise<LaunchpadRequestReceipt> {
  return call(rh, '/v1/launchpad/requests', signal, 'POST', body);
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

/** The bridge venue, RouterHouse's fee, the chains served and the integrator ids. */
export function bridge(rh: RouterHouse, signal?: AbortSignal): Promise<BridgeAnswer> {
  return call(rh, '/v1/bridge', signal);
}

/** Quote moving a token to another chain. */
export function bridgeQuote(rh: RouterHouse, p: BridgeParams, signal?: AbortSignal): Promise<BridgeAnswer> {
  return call(rh, `/v1/bridge/quote?${bridgeQuery(p)}`, signal);
}

/** The unsigned transactions of a bridge, in order, all on the origin chain and signed by `user`. Nothing is signed here. */
export function bridgeOrder(rh: RouterHouse, p: BridgeParams & { user: string }, signal?: AbortSignal): Promise<BridgeAnswer> {
  return call(rh, `/v1/bridge/order?${bridgeQuery(p)}`, signal);
}

/** Status of a bridge order: pending, filled, failed or refunded. */
export function bridgeOrderStatus(rh: RouterHouse, id: string, signal?: AbortSignal): Promise<BridgeAnswer> {
  return call(rh, `/v1/bridge/orders/${encodeURIComponent(id)}`, signal);
}

// Signed limit orders and DCA (RouterHouse /v1/orders/limit and /v1/orders/dca).
//
// The maker approves Permit2 for the exact total, then signs one EIP-712 message per order (or per DCA slice): Permit2's
// PermitWitnessTransferFrom with the order as its witness. A RouterHouse keeper fills it once at least `minOut` can arrive,
// never below. The maker pays no gas for the fill. This module only BUILDS the typed data and talks to the API: the
// maker's own wallet signs (viem `signTypedData`, or EIP-1193 `eth_signTypedData_v4` with `typedDataJson`).
import { RouterHouseError, routerHouseError, rethrowNotOpenYet } from './errors.js';
import type { Address, Hex } from './types.js';

export const PERMIT2_ADDRESS = '0x000000000022D473030F116dDEE9F6B43aC78BA3' as const;
/** The RouterHouse fee ceiling the app asks the maker to sign by default: 0.085 % (850 pips of 1,000,000). */
export const DEFAULT_MAX_FEE_PIPS = 850;
export const MAX_FEE_PIPS = 3000;

export interface GullyOrder {
  maker: Address;
  recipient: Address;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  /** The least of tokenOut that must arrive at the recipient (the limit). Must be above 0. */
  minOut: bigint;
  notBefore: bigint;
  deadline: bigint;
  nonce: bigint;
  maxFeePips: number;
  dcaSlices: number;
  dcaIndex: number;
  dcaInterval: number;
  dcaStart: bigint;
}

const FIELDS: [keyof GullyOrder, string][] = [
  ['maker', 'address'], ['recipient', 'address'], ['tokenIn', 'address'], ['tokenOut', 'address'],
  ['amountIn', 'uint256'], ['minOut', 'uint256'], ['notBefore', 'uint256'], ['deadline', 'uint256'], ['nonce', 'uint256'],
  ['maxFeePips', 'uint32'], ['dcaSlices', 'uint32'], ['dcaIndex', 'uint32'], ['dcaInterval', 'uint32'], ['dcaStart', 'uint64'],
];

/** A random Permit2 nonce (unordered: any unused value works; 248 random bits avoid clashes). */
export function randomNonce(): bigint {
  const b = new Uint8Array(31);
  // Web Crypto is a global in browsers and Node 19+; on Node 18 pass `nonce` yourself (or set globalThis.crypto).
  if (!globalThis.crypto?.getRandomValues) throw new Error('randomNonce needs Web Crypto (globalThis.crypto): on Node 18 pass `nonce` or set globalThis.crypto = require("node:crypto").webcrypto');
  globalThis.crypto.getRandomValues(b);
  return BigInt('0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''));
}

export interface LimitOrderInput {
  maker: Address;
  recipient?: Address;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  minOut: bigint;
  /** Seconds the order stays open (default 7 days, at most 30). */
  lifetimeSec?: number;
  nonce?: bigint;
  maxFeePips?: number;
  now?: number;
}

export function buildLimitOrder(p: LimitOrderInput): GullyOrder {
  const now = BigInt(p.now ?? Math.floor(Date.now() / 1000));
  const life = BigInt(p.lifetimeSec ?? 7 * 86400);
  if (life <= 0n || life > 30n * 86400n) throw routerHouseError('A limit order lives between 1 second and 30 days', 'BAD_REQUEST' as any, 0);
  // Required floor (RouterHouse rule): 0 or 1 is refused here and by the API (FLOOR_REQUIRED); the order book also refuses
  // a floor more than 20 % below the fair output at creation (FLOOR_TOO_LOW, the error states the numbers).
  if (typeof p.minOut !== 'bigint' || p.minOut <= 1n) throw routerHouseError('minOut (the least you accept) is required and cannot be 0 or 1: set a real minimum price', 'FLOOR_REQUIRED' as any, 0);
  return {
    maker: p.maker, recipient: p.recipient ?? p.maker, tokenIn: p.tokenIn, tokenOut: p.tokenOut,
    amountIn: p.amountIn, minOut: p.minOut, notBefore: now, deadline: now + life, nonce: p.nonce ?? randomNonce(),
    maxFeePips: p.maxFeePips ?? DEFAULT_MAX_FEE_PIPS, dcaSlices: 0, dcaIndex: 0, dcaInterval: 0, dcaStart: 0n,
  };
}

export interface DcaInput {
  maker: Address;
  recipient?: Address;
  tokenIn: Address;
  tokenOut: Address;
  /** Input per slice. The approval to Permit2 is amountPerSlice x slices. */
  amountPerSlice: bigint;
  /** The least output each slice accepts. Must be above 0. */
  minOutPerSlice: bigint;
  slices: number;
  intervalSec: number;
  /** First slot opens here (default now). */
  start?: number;
  maxFeePips?: number;
}

/** Every slice of a schedule; sign each one (one signature per slice; no multi-day approval). */
export function buildDcaSlices(p: DcaInput): GullyOrder[] {
  if (!Number.isInteger(p.slices) || p.slices < 2 || p.slices > 256) throw routerHouseError('slices: 2 to 256', 'BAD_REQUEST' as any, 0);
  if (!Number.isInteger(p.intervalSec) || p.intervalSec < 300 || p.intervalSec > 30 * 86400) throw routerHouseError('intervalSec: 5 minutes to 30 days', 'BAD_REQUEST' as any, 0);
  if (p.slices * p.intervalSec > 365 * 86400) throw routerHouseError('A schedule spans at most 365 days', 'BAD_REQUEST' as any, 0);
  if (typeof p.minOutPerSlice !== 'bigint' || p.minOutPerSlice <= 1n) throw routerHouseError('minOutPerSlice (the least you accept per slice) is required and cannot be 0 or 1: set a real minimum price', 'FLOOR_REQUIRED' as any, 0);
  const start = BigInt(p.start ?? Math.floor(Date.now() / 1000));
  const iv = BigInt(p.intervalSec);
  return Array.from({ length: p.slices }, (_, i) => ({
    maker: p.maker, recipient: p.recipient ?? p.maker, tokenIn: p.tokenIn, tokenOut: p.tokenOut,
    amountIn: p.amountPerSlice, minOut: p.minOutPerSlice, notBefore: start + BigInt(i) * iv, deadline: start + BigInt(i + 1) * iv,
    nonce: randomNonce(), maxFeePips: p.maxFeePips ?? DEFAULT_MAX_FEE_PIPS, dcaSlices: p.slices, dcaIndex: i, dcaInterval: p.intervalSec, dcaStart: start,
  }));
}

/** The exact ERC-20 approval of Permit2 an order (or a whole schedule) needs. */
export function approvalTotal(orders: GullyOrder | GullyOrder[]): bigint {
  return (Array.isArray(orders) ? orders : [orders]).reduce((s, o) => s + o.amountIn, 0n);
}

/** EIP-712 typed data for viem `signTypedData` (bigint values). `settler` = the chain's GullyCoreSignedOrders. */
export function signedOrderTypedData(chainId: number, settler: Address, o: GullyOrder) {
  return {
    domain: { name: 'Permit2', chainId, verifyingContract: PERMIT2_ADDRESS },
    primaryType: 'PermitWitnessTransferFrom' as const,
    types: {
      PermitWitnessTransferFrom: [
        { name: 'permitted', type: 'TokenPermissions' }, { name: 'spender', type: 'address' },
        { name: 'nonce', type: 'uint256' }, { name: 'deadline', type: 'uint256' }, { name: 'witness', type: 'GullyOrder' },
      ],
      TokenPermissions: [{ name: 'token', type: 'address' }, { name: 'amount', type: 'uint256' }],
      GullyOrder: FIELDS.map(([name, type]) => ({ name, type })),
    },
    message: { permitted: { token: o.tokenIn, amount: o.amountIn }, spender: settler, nonce: o.nonce, deadline: o.deadline, witness: { ...o } },
  };
}

/** The same typed data as a JSON string for EIP-1193 `eth_signTypedData_v4` (numbers as decimal strings). */
export function typedDataJson(chainId: number, settler: Address, o: GullyOrder): string {
  const td = signedOrderTypedData(chainId, settler, o);
  const types = { EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' }], ...td.types };
  return JSON.stringify({ ...td, types }, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
}

/** The order as the API takes it (integers as strings). */
export function orderJson(o: GullyOrder): Record<string, string> {
  return Object.fromEntries(FIELDS.map(([k]) => [k, String(o[k])]));
}

export const cancelMessage = (id: string) => `Cancel RouterHouse order ${id}`;

export interface SignedOrdersOptions { apiKey?: string; baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number }

/**
 * NOT OPEN YET. Signed limit orders and DCA: the RouterHouse order book is not live, so every call ends in a
 * RouterHouseError with code 'NOT_OPEN_YET' (or KEY_REQUIRED without a key). Nothing here works today.
 * @experimental
 */
/** API calls for signed orders. A key narrows listing to the key's own orders; a single order is readable by its id. */
export class SignedOrders {
  /** This feature is built but not open yet on RouterHouse. */
  readonly notOpenYet = true as const;
  private base: string; private key?: string; private f: typeof fetch; private t: number;
  constructor(o: SignedOrdersOptions = {}) {
    this.base = (o.baseUrl ?? 'https://api.routerhouse.xyz').replace(/\/$/, '');
    this.key = o.apiKey; this.f = o.fetch ?? globalThis.fetch; this.t = o.timeoutMs ?? 20000;
  }
  private async req<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.key) headers['x-api-key'] = this.key;
    const r = await this.f(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(this.t) });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) rethrowNotOpenYet('signedOrders', routerHouseError(j?.error?.message ?? `HTTP ${r.status}`, (j?.error?.code ?? 'HTTP_ERROR') as any, r.status));
    return j as T;
  }
  typedDataInfo(chainId: number) { return this.req<{ settler: Address; feePips: number | null; suggestedMaxFeePips: number }>('GET', `/v1/orders/typed-data?chainId=${chainId}`); }
  placeLimit(chainId: number, order: GullyOrder, signature: Hex) { return this.req<any>('POST', '/v1/orders/limit', { chainId, order: orderJson(order), signature }); }
  placeDca(chainId: number, slices: { order: GullyOrder; signature: Hex }[]) { return this.req<any>('POST', '/v1/orders/dca', { chainId, slices: slices.map((s) => ({ order: orderJson(s.order), signature: s.signature })) }); }
  getLimit(id: string) { return this.req<any>('GET', `/v1/orders/limit/${encodeURIComponent(id)}`); }
  getDca(id: string) { return this.req<any>('GET', `/v1/orders/dca/${encodeURIComponent(id)}`); }
  listLimit(chainId: number, maker: Address) { return this.req<any>('GET', `/v1/orders/limit?chainId=${chainId}&maker=${maker}`); }
  listDca(chainId: number, maker: Address) { return this.req<any>('GET', `/v1/orders/dca?chainId=${chainId}&maker=${maker}`); }
  /** `signature` = the maker's EIP-191 signature of cancelMessage(id). The answer carries the on-chain cancel tx. */
  cancelLimit(id: string, signature: Hex) { return this.req<any>('POST', `/v1/orders/limit/${encodeURIComponent(id)}/cancel`, { signature }); }
  cancelDca(id: string, signature: Hex) { return this.req<any>('POST', `/v1/orders/dca/${encodeURIComponent(id)}/cancel`, { signature }); }
}

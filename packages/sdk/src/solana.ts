/**
 * Run a Solana order in a Wallet Standard wallet (Phantom, Solflare, Backpack...).
 * @packageDocumentation
 * @module @routerhouse/sdk/solana
 */
// @routerhouse/sdk/solana: run a RouterHouse Solana order in a Wallet Standard wallet (Phantom, Solflare, Backpack...,
// as listed by @wallet-standard/app's getWallets()). No Solana library is imported: the transaction RouterHouse built
// (base64) goes to the wallet as bytes, the wallet signs and sends it. RouterHouse never holds a key.
import { routerHouseError } from './errors.js';
import { assertNoIssues } from './client.js';
import type { RouterHouse } from './client.js';
import type { SolanaOrder, SolanaOrderParams, TxStatus } from './types.js';

export const SOLANA_MAINNET = 'solana:mainnet' as const;

/** The parts of a Wallet Standard account and wallet this module uses. */
export interface StandardSolanaAccount { address: string; chains?: readonly string[]; features?: readonly string[] }
export interface StandardSolanaWallet {
  name?: string;
  accounts: readonly StandardSolanaAccount[];
  features: {
    'standard:connect'?: { connect(input?: { silent?: boolean }): Promise<{ accounts: readonly StandardSolanaAccount[] }> };
    'solana:signAndSendTransaction'?: {
      signAndSendTransaction(...inputs: Array<{ account: StandardSolanaAccount; transaction: Uint8Array; chain: string; options?: { skipPreflight?: boolean; maxRetries?: number; minContextSlot?: number } }>): Promise<ReadonlyArray<{ signature: Uint8Array }>>;
    };
    [k: string]: unknown;
  };
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
/** Base58 (Bitcoin alphabet), for the signature the wallet returns. */
export function base58(bytes: Uint8Array): string {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits: number[] = [];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) { carry += digits[j] << 8; digits[j] = carry % 58; carry = (carry / 58) | 0; }
    while (carry > 0) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  return '1'.repeat(zeros) + digits.reverse().map((d) => B58[d]).join('');
}

/**
 * The fee payer of a serialized Solana transaction (legacy or versioned): the first account key of its message, in
 * base58. The fee payer is also the first signer, so it is the account the wallet is asked to sign as. Null when the
 * bytes cannot be read.
 */
export function feePayerOf(tx: Uint8Array): string | null {
  let i = 0;
  // past the end a byte reads as 0; the length check below then answers null
  const shortvec = (): number => { let v = 0; for (let s = 0; s <= 14; s += 7) { const b = tx[i++]; v |= (b & 0x7f) << s; if (!(b & 0x80)) return v; } return -1; };
  const sigs = shortvec();
  if (sigs < 1) return null;
  i += 64 * sigs;
  if (tx[i] & 0x80) i++; // versioned message prefix
  i += 3; // header
  if (shortvec() < 1 || i + 32 > tx.length) return null;
  return base58(tx.subarray(i, i + 32));
}

function fromBase64(s: string): Uint8Array {
  const bin = (globalThis as { atob?: (x: string) => string }).atob;
  if (bin) return Uint8Array.from(bin(s), (c) => c.charCodeAt(0));
  const B = (globalThis as { Buffer?: { from(x: string, enc: string): Uint8Array } }).Buffer;
  if (B) return new Uint8Array(B.from(s, 'base64'));
  throw routerHouseError('No base64 decoder', 'INTERNAL', 0);
}

type Get = { get<T>(path: string, signal?: AbortSignal): Promise<T> };

/**
 * The block height Solana is at now (confirmed, at most a second old). At or past an order's `lastValidBlockHeight` that order
 * is dead. When the height cannot be read this rejects, never an old number: then ask for a new order instead of signing.
 */
export function solanaHeight(client: RouterHouse, signal?: AbortSignal): Promise<{ chainId: 'solana'; blockHeight: number; slot: number }> {
  return (client as unknown as Get).get('/v1/chains/solana/height', signal);
}

/**
 * Status of a sent Solana swap. With the order's `lastValidBlockHeight`, a swap that can no longer land answers 'expired', so a
 * new order is safe; before that, 'not_found' can still land: do not order again. With `taker` and `outputMint`, a landed swap
 * carries `received`. `orderId` (with your key) adds the order's state.
 */
export function solanaStatus(client: RouterHouse, signature: string, opts: { taker?: string; outputMint?: string; lastValidBlockHeight?: number | null; orderId?: string } = {}, signal?: AbortSignal): Promise<TxStatus> {
  const q = new URLSearchParams({ chainId: 'solana' });
  if (opts.taker) q.set('taker', opts.taker);
  if (opts.outputMint) q.set('outputMint', opts.outputMint);
  if (opts.lastValidBlockHeight != null) q.set('lastValidBlockHeight', String(opts.lastValidBlockHeight));
  if (opts.orderId) q.set('orderId', opts.orderId);
  return (client as unknown as Get).get(`/v1/status/${encodeURIComponent(signature)}?${q}`, signal);
}

export interface ExecuteSolanaOptions {
  signal?: AbortSignal;
  /**
   * Called before the wallet prompt, with the order RouterHouse built. Return a promise to show the order first: the wallet
   * opens when it resolves, and stays closed when it rejects. Any other return value is ignored. A Solana order can be signed
   * for `order.signWithinSeconds` only (about 28).
   */
  onStep?(step: { kind: 'swap'; order: SolanaOrder }): unknown;
  /** Ask the wallet to connect when it lists no account (default true). */
  connect?: boolean;
  options?: { skipPreflight?: boolean; maxRetries?: number };
}

/** ms gone by, by the clock that moved more: one can stop while a phone sleeps, the other can be set back. */
const timer = () => {
  const p = globalThis.performance ?? Date, d = Date.now(), t = p.now();
  return () => Math.max(Date.now() - d, p.now() - t);
};

/**
 * Throws ORDER_EXPIRED when the order's time is over or fewer than 10 blocks (about 2 s) are left. Each limit the order carries
 * is checked, whether or not the other is there. An order with neither is refused (UNSAFE_ORDER): nobody can say if it still lands.
 */
async function assertAlive(client: RouterHouse, { signWithinSeconds: s, lastValidBlockHeight: last }: SolanaOrder, gone: () => number, signal?: AbortSignal): Promise<void> {
  if (s == null && last == null) throw routerHouseError('This order has no end time', 'UNSAFE_ORDER', 0);
  const alive = () => s == null || gone() < s * 1000;
  // not read, or no number: not alive
  if (!alive() || (last != null && !((await solanaHeight(client, signal)).blockHeight <= last - 10)) || !alive())
    throw routerHouseError('This order is over. Ask for a new one', 'ORDER_EXPIRED', 0, { lastValidBlockHeight: last });
}

/**
 * Builds a Solana order for the wallet's account (or `params.taker`), checks it, and hands the transaction to the
 * wallet to sign and send on Solana mainnet. Resolves with the order and the transaction signature (base58).
 *
 * Rejects with code ORDER_EXPIRED, without opening the wallet, when the order can no longer be signed. Call it again and
 * show the new amounts. An order that says neither how long nor up to which block it is good rejects with UNSAFE_ORDER. When the block height cannot be read, it rejects with the API's own error and does not open the
 * wallet either. When the wallet itself fails without a clear "no", the swap may still have been sent: do not order
 * again before the chain is past `order.lastValidBlockHeight`.
 */
export async function executeSolanaOrder(client: RouterHouse, wallet: StandardSolanaWallet, params: Omit<SolanaOrderParams, 'chainId' | 'taker'> & { taker?: string }, opts: ExecuteSolanaOptions = {}): Promise<{ order: SolanaOrder; signature: string }> {
  const feature = wallet.features['solana:signAndSendTransaction'];
  if (!feature) throw routerHouseError(`${wallet.name ?? 'This wallet'} cannot send Solana transactions`, 'BAD_REQUEST', 0);
  let accounts = wallet.accounts;
  const connector = wallet.features['standard:connect'];
  if (!accounts.length && opts.connect !== false && connector) accounts = (await connector.connect()).accounts;
  const account = params.taker ? accounts.find((a) => a.address === params.taker) : accounts[0];
  if (!account) throw routerHouseError(params.taker ? 'The wallet has no such account' : 'The wallet has no account', 'UNSAFE_ORDER', 0);
  if (account.chains?.length && !account.chains.includes(SOLANA_MAINNET)) throw routerHouseError('The account is not on Solana mainnet', 'UNSAFE_ORDER', 0);

  const order = await client.order({ ...params, chainId: 'solana', taker: account.address } as SolanaOrderParams, opts.signal);
  const gone = timer();
  assertNoIssues(order);
  if (!order.transaction) throw routerHouseError('RouterHouse built no transaction', 'NO_ROUTE', 0);
  const bytes = fromBase64(order.transaction);
  // The transaction must be paid and signed by the account the order was asked for, never by another one.
  if (feePayerOf(bytes) !== account.address) throw routerHouseError('Another account pays for this', 'UNSAFE_ORDER', 0);
  await opts.onStep?.({ kind: 'swap', order });
  await assertAlive(client, order, gone, opts.signal);
  if (opts.signal?.aborted) throw opts.signal.reason ?? new Error('aborted');
  const [res] = await feature.signAndSendTransaction({ account, transaction: bytes, chain: SOLANA_MAINNET, ...(opts.options ? { options: opts.options } : {}) });
  if (!res?.signature) throw routerHouseError('No signature', 'SIMULATION_FAILED', 0);
  return { order, signature: base58(res.signature) };
}

export * from './solana-check.js';

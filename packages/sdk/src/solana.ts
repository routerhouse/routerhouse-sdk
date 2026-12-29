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
import type { SolanaOrder, SolanaOrderParams } from './types.js';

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
  const shortvec = (): number => { let v = 0; for (let s = 0; s <= 14; s += 7) { const b = tx[i++]; if (b === undefined) return -1; v |= (b & 0x7f) << s; if (!(b & 0x80)) return v; } return -1; };
  const sigs = shortvec();
  if (sigs < 1) return null;
  i += 64 * sigs;
  if (i >= tx.length) return null;
  if (tx[i] & 0x80) i++; // versioned message prefix
  i += 3; // header
  if (shortvec() < 1 || i + 32 > tx.length) return null;
  return base58(tx.subarray(i, i + 32));
}

function fromBase64(s: string): Uint8Array {
  const bin = (globalThis as { atob?: (x: string) => string }).atob;
  if (bin) { const x = bin(s); const out = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) out[i] = x.charCodeAt(i); return out; }
  const B = (globalThis as { Buffer?: { from(x: string, enc: string): Uint8Array } }).Buffer;
  if (B) return new Uint8Array(B.from(s, 'base64'));
  throw routerHouseError('No base64 decoder in this runtime', 'INTERNAL', 0);
}

export interface ExecuteSolanaOptions {
  signal?: AbortSignal;
  /**
   * Called before the wallet prompt, with the order RouterHouse built. Return a promise to show the order first; the wallet
   * opens when it resolves. A Solana order can be signed for `order.signWithinSeconds` only (about 28).
   */
  onStep?(step: { kind: 'swap'; order: SolanaOrder }): void | Promise<void>;
  /** Ask the wallet to connect when it lists no account (default true). */
  connect?: boolean;
  options?: { skipPreflight?: boolean; maxRetries?: number };
}

/** ms since `t0`, by the clock that moved more: one can stop while a phone sleeps, the other can be set back. */
const clocks = (): [number, number] => [Date.now(), (globalThis as { performance?: { now(): number } }).performance?.now() ?? 0];
const since = (t0: [number, number]): number => { const t = clocks(); return Math.max(t[0] - t0[0], t[1] - t0[1]); };

/** Throws ORDER_EXPIRED when the order's time is over or the chain is past its last block. An API without the seconds: no check. */
async function assertAlive(client: RouterHouse, order: SolanaOrder, answered: [number, number], signal?: AbortSignal): Promise<void> {
  const s = order.signWithinSeconds; const last = order.lastValidBlockHeight;
  if (typeof s !== 'number') return;
  const over = () => routerHouseError('The time to sign this order is over. Ask for a new one.', 'ORDER_EXPIRED', 0, { lastValidBlockHeight: last ?? null });
  if (since(answered) >= s * 1000) throw over();
  if (typeof last === 'number') {
    const h = await (client as unknown as { get(path: string, signal?: AbortSignal): Promise<{ blockHeight?: unknown }> }).get('/v1/chains/solana/height', signal);
    if (typeof h?.blockHeight !== 'number' || h.blockHeight >= last || since(answered) >= s * 1000) throw over();
  }
}

/**
 * Builds a Solana order for the wallet's account (or `params.taker`), checks it, and hands the transaction to the
 * wallet to sign and send on Solana mainnet. Resolves with the order and the transaction signature (base58).
 *
 * Rejects with code ORDER_EXPIRED, without opening the wallet, when the order can no longer be signed. Call it again and
 * show the new amounts. When the wallet itself fails without a clear "no", the swap may still have been sent: do not order
 * again before the chain is past `order.lastValidBlockHeight`.
 */
export async function executeSolanaOrder(client: RouterHouse, wallet: StandardSolanaWallet, params: Omit<SolanaOrderParams, 'chainId' | 'taker'> & { taker?: string }, opts: ExecuteSolanaOptions = {}): Promise<{ order: SolanaOrder; signature: string }> {
  const feature = wallet.features['solana:signAndSendTransaction'];
  if (!feature) throw routerHouseError(`${wallet.name ?? 'This wallet'} cannot sign and send Solana transactions (no solana:signAndSendTransaction)`, 'BAD_REQUEST', 0);
  let accounts = wallet.accounts;
  if (!accounts.length && opts.connect !== false && wallet.features['standard:connect']) accounts = (await wallet.features['standard:connect'].connect()).accounts;
  const account = params.taker ? accounts.find((a) => a.address === params.taker) : accounts[0];
  if (!account) throw routerHouseError(params.taker ? 'The wallet does not hold the taker account' : 'The wallet has no account connected', 'UNSAFE_ORDER', 0);
  if (account.chains && account.chains.length && !account.chains.includes(SOLANA_MAINNET)) throw routerHouseError('The wallet account is not on Solana mainnet', 'UNSAFE_ORDER', 0);

  const order = await client.order({ ...params, chainId: 'solana', taker: account.address } as SolanaOrderParams, opts.signal);
  const answered = clocks();
  assertNoIssues(order);
  if (!order.transaction) throw routerHouseError('RouterHouse built no transaction for this order', 'NO_ROUTE', 0);
  const bytes = fromBase64(order.transaction);
  // The transaction must be paid and signed by the account the order was asked for, never by another one.
  if (feePayerOf(bytes) !== account.address) throw routerHouseError('The transaction is paid by another account', 'UNSAFE_ORDER', 0);
  await opts.onStep?.({ kind: 'swap', order });
  await assertAlive(client, order, answered, opts.signal);
  if (opts.signal?.aborted) throw opts.signal.reason ?? new Error('aborted');
  const [res] = await feature.signAndSendTransaction({ account, transaction: bytes, chain: SOLANA_MAINNET, ...(opts.options ? { options: opts.options } : {}) });
  if (!res?.signature) throw routerHouseError('The wallet returned no signature', 'SIMULATION_FAILED', 0);
  return { order, signature: base58(res.signature) };
}

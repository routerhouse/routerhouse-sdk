// Cross-chain orders (RouterHouse /v1/xchain/*): opens when RouterHouse switches cross-chain on. Until then every
// /v1/xchain path answers 404 and these helpers reject with that error. The user locks funds on one chain, a solver pays
// the exact fill on the other, a Hyperlane proof repays the solver, and a lock with no fill can be refunded after its
// deadline by anyone, to the refund address only. RouterHouse never signs; executeXchainOrder asks the user's own wallet
// to sign each step after checking it.
import { RouterHouseError, routerHouseError } from './errors.js';
import type { RouterHouse, TransactionSender, WalletCall } from './client.js';
import type { Address, Hex, Quote, Transaction } from './types.js';

/** Chains cross-chain orders serve: Base, BNB Chain, Robinhood Chain, Kinetiq Elysium. */
export type XchainChainId = 8453 | 56 | 4663 | 99901 | (number & {});

export interface XchainAsset { address: Address; symbol: string; decimals: number; native: boolean; note?: string }

export interface XchainDirection {
  from: number; to: number; fromName: string; toName: string;
  lockAssets: XchainAsset[]; fillAssets: XchainAsset[];
  swapLegs: { origin: boolean; destination: boolean };
  deployed: boolean; orderSettler: Address | null; fillSettler: Address | null;
  proofFeeMeasured: boolean;
}
export interface XchainPairs {
  directions: XchainDirection[];
  solver: { state: string; text: string };
  spreadBps: number;
  limits: { proposed?: boolean; perOrder: Record<string, string>; rolling24h: Record<string, string>; note?: string };
  windows: { fillWindowSec: number; proofGraceSec: number; claimDelaySec: number };
  notes: string[];
}

export interface XchainQuoteParams {
  from: XchainChainId;
  to: XchainChainId;
  /** What the user pays with on `from` (0x0000...0000 = the native coin). Not a lock asset there = an origin swap first. */
  tokenIn: Address;
  amountIn: bigint | string;
  /** What the user wants on `to`. Not a fill asset there = a destination swap after arrival. */
  tokenOut: Address;
  lockToken?: Address;
  fillToken?: Address;
  /** For the swap legs only; the fill amount itself is exact. */
  slippageBps?: number | 'auto';
  recipient?: Address;
}
export interface XchainOrderParams extends XchainQuoteParams {
  /** The wallet that signs every step on `from`. */
  sender: Address;
  /** Who is paid on `to` (default: the sender). */
  recipient?: Address;
  /** Where a refund goes on `from` (default: the sender). */
  refundTo?: Address;
}

export interface XchainFees {
  router: { origin: Quote['routerFee'] | null; destination: Quote['routerFee'] | null };
  solver: { bps: number; amount: string; token: Address; symbol?: string };
  messaging: { amount: string; token: Address; symbol?: string; proofFeeNative: string; paidOn: number; source?: string };
  grossFill?: string;
}
export interface XchainRefund { refundTo: Address | null; fillDeadline: string; refundableFrom: string; text: string }
export interface XchainEta { fillSeconds: { min: number; max: number }; text: string }

export interface XchainQuote {
  from: { chainId: number; name: string };
  to: { chainId: number; name: string };
  tokenIn: Address; amountIn: string; tokenOut: Address;
  originSwap: Quote | null;
  lock: XchainAsset & { amount: string; amountHuman: string; usd: string | null; note: string | null };
  fill: XchainAsset & { amount: string; amountHuman: string; exact: true; eta: XchainEta };
  destinationSwap: Quote | null;
  youGetAtLeast: { token: Address; amount: string; note: string };
  fees: XchainFees;
  priceSources: Array<{ chainId: number; token: Address; symbol: string; source: string; usd?: string; label: string }>;
  pricing: string;
  refund: XchainRefund;
  fillDeadline: string;
  expiresAt: string;
  limits: { perOrder: Record<string, string>; rolling24h: Record<string, string>; proposed: boolean };
  deployed: boolean;
}

export interface GullyOrderData {
  inputToken: Address; inputAmount: string; destinationChainId: number; outputToken: Address; outputAmount: string;
  recipient: Address; refundTo: Address; nonce: Hex;
}
export type XchainStepKind = 'origin-approval' | 'origin-swap' | 'approve-lock' | 'open';
export interface XchainStep { step: XchainStepKind; chainId: number; transaction: Transaction; note?: string }
export interface XchainOrder {
  state: 'ready' | 'approve-first';
  orderId?: Hex;
  order?: { originChainId: number; originSettler: Address; user: Address; fillDeadline: number; orderDataType: Hex; orderData: GullyOrderData };
  steps: XchainStep[];
  fill?: XchainAsset & { amount: string; amountHuman: string; chainId: number; recipient: Address; fillSettler: Address; eta: XchainEta };
  destinationSwap?: { quote: Quote; after: string; note: string } | null;
  fees?: XchainFees;
  refund?: XchainRefund;
  status?: string;
  next: string;
}
export type XchainState = 'not-found' | 'open' | 'filled' | 'proven' | 'claimed' | 'refunded';
export interface XchainStatus {
  orderId: Hex; from: number; to: number; state: XchainState;
  origin: { status: string; token: Address; amount: string; refundTo: Address | null; refundableFrom: string | null; provenAt: string | null; settler: Address };
  destination: { filled: boolean; settler: Address };
  text: string;
}

const s = (v: bigint | string | number) => (typeof v === 'bigint' ? v.toString() : String(v));
export function xchainQuery(p: XchainQuoteParams): string {
  const q = new URLSearchParams();
  q.set('from', s(p.from));
  q.set('to', s(p.to));
  q.set('tokenIn', p.tokenIn);
  q.set('amountIn', s(p.amountIn));
  q.set('tokenOut', p.tokenOut);
  if (p.lockToken) q.set('lockToken', p.lockToken);
  if (p.fillToken) q.set('fillToken', p.fillToken);
  if (p.slippageBps !== undefined) q.set('slippageBps', String(p.slippageBps));
  if (p.recipient) q.set('recipient', p.recipient);
  return q.toString();
}
export function xchainBody(p: XchainOrderParams): Record<string, string | number> {
  const b: Record<string, string | number> = { from: Number(p.from), to: Number(p.to), tokenIn: p.tokenIn, amountIn: s(p.amountIn), tokenOut: p.tokenOut, sender: p.sender };
  if (p.recipient) b.recipient = p.recipient;
  if (p.refundTo) b.refundTo = p.refundTo;
  if (p.lockToken) b.lockToken = p.lockToken;
  if (p.fillToken) b.fillToken = p.fillToken;
  if (p.slippageBps !== undefined) b.slippageBps = String(p.slippageBps);
  return b;
}

// ---- checks before anything is signed -----------------------------------------------------------------------------------
/** GullyOrderSettler.open((uint32,bytes32,bytes)) and ERC-20 approve(address,uint256). */
export const XCHAIN_SELECTORS = Object.freeze({ open: '0xe917a962', approve: '0x095ea7b3' });
/** keccak256 of the GullyOrderData type string: the settler's orderDataType. */
export const GULLY_ORDER_DATA_TYPEHASH = '0xc1375e426624cf80d0f49f7aeeffb9f66d5720f05c71ef9c751012921838184e';
const ZERO = '0x0000000000000000000000000000000000000000';
const lc = (a: string) => a.toLowerCase();
const words = (data: string) => { const h = data.slice(10); const out: string[] = []; for (let i = 0; i + 64 <= h.length; i += 64) out.push(h.slice(i, i + 64)); return out; };
const wAddr = (w: string) => '0x' + w.slice(24);
const wNum = (w: string) => BigInt('0x' + w);

/**
 * Reads the GullyOrderData out of open() calldata, so the terms the wallet signs can be compared with the terms the API
 * says it built (recipient, refund address, amounts, destination).
 */
export function decodeOpenCalldata(data: Hex): { fillDeadline: number; orderDataType: Hex; orderData: GullyOrderData } {
  const d = lc(data);
  if (!d.startsWith(XCHAIN_SELECTORS.open)) throw routerHouseError('Not an open() call', 'UNSAFE_ORDER', 0);
  const w = words(d);
  if (w.length !== 13 || wNum(w[0]) !== 32n || wNum(w[3]) !== 96n || wNum(w[4]) !== 256n) throw routerHouseError('open() calldata has an unexpected shape', 'UNSAFE_ORDER', 0);
  return {
    fillDeadline: Number(wNum(w[1])),
    orderDataType: ('0x' + w[2]) as Hex,
    orderData: {
      inputToken: wAddr(w[5]) as Address, inputAmount: wNum(w[6]).toString(), destinationChainId: Number(wNum(w[7])), outputToken: wAddr(w[8]) as Address,
      outputAmount: wNum(w[9]).toString(), recipient: wAddr(w[10]) as Address, refundTo: wAddr(w[11]) as Address, nonce: ('0x' + w[12]) as Hex,
    },
  };
}

/** Checks a built cross-chain order against what the caller asked for. Throws UNSAFE_ORDER / UNSAFE_APPROVAL. */
export function checkXchainOrder(o: XchainOrder, p: XchainOrderParams, opts: { allowOtherRecipient?: boolean } = {}): void {
  const bad = (why: string, code = 'UNSAFE_ORDER') => routerHouseError(`RouterHouse returned a cross-chain order this SDK will not send: ${why}`, code, 0);
  const from = Number(p.from);
  const sender = lc(p.sender);
  for (const st of o.steps) {
    if (st.chainId !== from || st.transaction.chainId !== from) throw bad(`step ${st.step} is not on chain ${from}`);
    if (st.transaction.from && lc(st.transaction.from) !== sender) throw bad(`step ${st.step} is for another account`);
  }
  if (o.state !== 'ready') return;
  if (!o.order || !o.orderId) throw bad('it has no order');
  const od = o.order.orderData;
  const recipient = lc(p.recipient ?? p.sender);
  if (o.order.originChainId !== from) throw bad('the order is for another origin chain');
  if (lc(o.order.user) !== sender) throw bad('the order is for another user');
  if (od.destinationChainId !== Number(p.to)) throw bad('the order pays out on another chain');
  if (!opts.allowOtherRecipient && lc(od.recipient) !== recipient) throw bad('the order pays another recipient');
  if (lc(od.refundTo) !== lc(p.refundTo ?? p.sender)) throw bad('refunds would go to another address');
  const open = o.steps.filter((x) => x.step === 'open');
  if (open.length !== 1 || o.steps[o.steps.length - 1].step !== 'open') throw bad('open() must be the last step, once');
  const tx = open[0].transaction;
  if (lc(tx.to) !== lc(o.order.originSettler)) throw bad('open() is not sent to the order settler');
  const dec = decodeOpenCalldata(tx.data);
  if (lc(dec.orderDataType) !== GULLY_ORDER_DATA_TYPEHASH) throw bad('open() carries another order type');
  if (dec.fillDeadline !== o.order.fillDeadline) throw bad('open() carries another deadline');
  for (const k of ['inputToken', 'outputToken', 'recipient', 'refundTo', 'nonce'] as const) if (lc(dec.orderData[k]) !== lc(od[k])) throw bad(`open() carries another ${k}`);
  for (const k of ['inputAmount', 'outputAmount'] as const) if (dec.orderData[k] !== od[k]) throw bad(`open() carries another ${k}`);
  if (dec.orderData.destinationChainId !== od.destinationChainId) throw bad('open() carries another destination');
  const native = lc(od.inputToken) === ZERO;
  if (BigInt(tx.value || '0') !== (native ? BigInt(od.inputAmount) : 0n)) throw bad('open() carries the wrong value');
  const approvals = o.steps.filter((x) => x.step === 'approve-lock');
  if (native && approvals.length) throw bad('a native lock needs no approval', 'UNSAFE_APPROVAL');
  if (!native) {
    if (approvals.length !== 1) throw bad('a token lock needs exactly one approval', 'UNSAFE_APPROVAL');
    const a = approvals[0].transaction;
    const w = words(lc(a.data));
    if (!lc(a.data).startsWith(XCHAIN_SELECTORS.approve) || w.length !== 2) throw bad('the lock approval is not an ERC-20 approve', 'UNSAFE_APPROVAL');
    if (lc(a.to) !== lc(od.inputToken)) throw bad('the lock approval is not sent to the locked token', 'UNSAFE_APPROVAL');
    if (lc(wAddr(w[0])) !== lc(o.order.originSettler)) throw bad('the lock approval is for another spender', 'UNSAFE_APPROVAL');
    if (wNum(w[1]) !== BigInt(od.inputAmount)) throw bad('the lock approval is not for the exact amount', 'UNSAFE_APPROVAL');
    if (BigInt(a.value || '0') !== 0n) throw bad('the lock approval carries value', 'UNSAFE_APPROVAL');
  }
}

export interface ExecuteXchainOptions {
  allowOtherRecipient?: boolean;
  onStep?(step: { kind: XchainStepKind; index: number; transaction: Transaction }): void;
  onSent?(step: { kind: XchainStepKind; hash: Hex }): void;
  signal?: AbortSignal;
}

/**
 * Runs a cross-chain order in the user's own wallet: the origin swap (if any), the exact lock approval, then open() on
 * the order settler. Every step is checked first (checkXchainOrder) and signed by the wallet; with a wallet that batches
 * (wallet_sendCalls) they go as one request, else one by one, each mined before the next. The destination swap (if any)
 * is NOT sent here: after the fill arrives, the recipient runs it with executeOrder on the `to` chain
 * (order.destinationSwap.after names the request). Watch the order with waitForXchain().
 */
export async function executeXchainOrder(client: RouterHouse, sender: TransactionSender, params: XchainOrderParams, opts: ExecuteXchainOptions = {}): Promise<{ order: XchainOrder; orderId: Hex; hashes: Hex[] }> {
  const from = Number(params.from);
  const send = async (steps: XchainStep[]) => {
    steps.forEach((st, i) => opts.onStep?.({ kind: st.step, index: i, transaction: st.transaction }));
    const calls: WalletCall[] = steps.map((st) => ({ to: st.transaction.to, data: st.transaction.data, value: BigInt(st.transaction.value || '0') }));
    const batched = sender.sendCalls ? await sender.sendCalls(calls, { chainId: from, account: params.sender }) : null;
    if (batched) { batched.forEach((h, i) => opts.onSent?.({ kind: steps[Math.min(i, steps.length - 1)].step, hash: h })); return batched; }
    const out: Hex[] = [];
    for (const [i, c] of calls.entries()) {
      const hash = await sender.sendTransaction({ ...c, chainId: from, account: params.sender });
      opts.onSent?.({ kind: steps[i].step, hash });
      const st = await client.waitForStatus(hash, from, { signal: opts.signal });
      if (st.status !== 'success') throw routerHouseError(`The ${steps[i].step} transaction failed`, 'SIMULATION_FAILED', 0, { hash });
      out.push(hash);
    }
    return out;
  };
  let order = await client.xchain.order(params, opts.signal);
  checkXchainOrder(order, params, opts);
  const hashes: Hex[] = [];
  if (order.state === 'approve-first') {
    if (!order.steps.length || order.steps.some((x) => x.step !== 'origin-approval')) throw routerHouseError('The order asked for approvals but sent other steps', 'UNSAFE_ORDER', 0);
    hashes.push(...await send(order.steps));
    order = await client.xchain.order(params, opts.signal);
    checkXchainOrder(order, params, opts);
    if (order.state !== 'ready') throw routerHouseError(order.next || 'The origin swap still needs an approval', 'APPROVAL_PENDING', 0);
  }
  hashes.push(...await send(order.steps));
  return { order, orderId: order.orderId as Hex, hashes };
}

/** Polls the order until it is filled, proven, claimed or refunded (or the timeout passes). */
export async function waitForXchain(client: RouterHouse, orderId: Hex, from: XchainChainId, to: XchainChainId, { intervalMs = 5000, timeoutMs = 45 * 60_000, until = ['filled', 'proven', 'claimed', 'refunded'] as XchainState[], signal }: { intervalMs?: number; timeoutMs?: number; until?: XchainState[]; signal?: AbortSignal } = {}): Promise<XchainStatus> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const st = await client.xchain.status(orderId, from, to, signal).catch((e) => { if (e instanceof RouterHouseError && e.retryable && e.code !== 'XCHAIN_NOT_DEPLOYED') return null; throw e; });
    if (st && until.includes(st.state)) return st;
    if (Date.now() > end) throw routerHouseError('The cross-chain order did not reach the expected state in time', 'TIMEOUT', 0, { orderId });
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

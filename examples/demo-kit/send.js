// The rules between "Sign" and the wallet, for every demo. No page code and no import, so tools/demo-send.test.mjs runs it as it is.
//   - the order is built again right before signing; when it gives less than the page showed, confirm() shows it first;
//   - a Solana order is handed over only while it can still go through: its signing time and its last block are both checked;
//   - a wallet error that is not a clear "no" may hide a swap that was sent: MAYBE_SENT, with check() to find out more.
export class SendError extends Error {
  constructor(message, code, more = {}) { super(message); this.name = 'SendError'; this.code = code; Object.assign(this, more); }
}
/** True only when the wallet says the person refused. "Transaction rejected" can also be the network, after sending. */
export const saidNo = (e) => e?.code === 4001 || e?.code === 'ACTION_REJECTED'
  || /\buser (has )?(reject|den|declin|cancel)|(reject|deni|declin|cancel)\w* by (the )?user/i.test(String(e?.message ?? ''));
/** Nothing left the browser: the person refused, the SDK stopped it, or the wallet does not know the method or the chain. */
const notSent = (e) => saidNo(e) || e?.name === 'RouterHouseError' || [4100, 4200, 4902, -32601, -32602].includes(e?.code);
const maybeSent = (cause, check) => new SendError('Your wallet did not say whether the swap was sent.', 'MAYBE_SENT', { cause, check });
const minOf = (o) => BigInt(o.minOutAmount ?? o.otherAmountThreshold);
/** ms gone by, by the clock that moved more: one can stop while a phone sleeps, the other can be set back. */
const timer = () => { const p = globalThis.performance ?? Date; const d = Date.now(); const t = p.now(); return () => Math.max(Date.now() - d, p.now() - t); };

async function sameOrShown(order, shown, confirm) {
  const min = minOf(order);
  if (min >= shown) return shown;
  if (!(await confirm?.({ outAmount: order.outAmount, minOut: String(min) }))) throw new SendError('The price moved. Nothing was signed.', 'PRICE_MOVED');
  return min;
}

/** sign(transactionBytes) opens the wallet and resolves with the signature bytes. Resolves with { signature, order }. */
export async function sendSolana({ rh, q, address, sign, confirm, onStep }) {
  onStep?.({ kind: 'build' });
  const order = await rh.order({ ...q.params, taker: address });
  const gone = timer();
  if (order.tradable === false) throw new SendError(order.tradableReason || 'This route is not open for swaps now.', 'NOT_TRADABLE');
  if (!order.transaction) throw new SendError('RouterHouse built no transaction for this route.', 'NO_ROUTE');
  await sameOrShown(order, BigInt(q.minOut), confirm);
  const { signWithinSeconds: seconds, lastValidBlockHeight: last } = order;
  const over = () => new SendError('The time to sign this order is over. Ask for a new price.', 'ORDER_EXPIRED');
  if (seconds == null && last == null) throw new SendError('This order does not say when it ends, so it was not signed.', 'UNSAFE_ORDER');
  const inTime = () => seconds == null || gone() < seconds * 1000;
  const height = async () => (await rh.get('/v1/chains/solana/height')).blockHeight;
  if (!inTime() || (last != null && !((await height()) <= last - 10)) || !inTime()) throw over();
  onStep?.({ kind: 'swap' });
  const bytes = Uint8Array.from(atob(order.transaction), (c) => c.charCodeAt(0));
  // past its last block the order can no longer go through; before that, a second one could mean two swaps
  const check = async () => (last == null ? (gone() > 120_000 ? 'over' : 'wait') : (await height()) > last ? 'over' : 'wait');
  let signature;
  try { signature = await sign(bytes); } catch (e) { throw notSent(e) ? e : maybeSent(e, check); }
  if (!signature?.length) throw maybeSent(null, check);
  return { signature, order };
}

/** executeOrder and sender come from the SDK. nonce() reads how many transactions the account has sent, or null. */
export async function sendEvm({ rh, q, address, sender, executeOrder, nonce, confirm, onStep, onSent }) {
  let shown = BigInt(q.minOut); let kind = null;
  // executeOrder asks this client for the order (again after an approval), so nothing below what was shown is signed
  const client = Object.create(rh);
  client.order = async (...a) => { const o = await rh.order(...a); if (o.transaction) shown = await sameOrShown(o, shown, confirm); return o; };
  const guarded = { ...sender, sendTransaction: async (tx) => {
    if (kind !== 'swap') return sender.sendTransaction(tx);
    const before = await nonce?.();
    const check = async () => { const now = await nonce?.(); return before != null && now != null && now > before ? 'moved' : 'over'; };
    try { const hash = await sender.sendTransaction(tx); if (!hash) throw new Error('no hash'); return hash; } catch (e) { throw notSent(e) ? e : maybeSent(e, check); }
  } };
  return executeOrder(client, guarded, { ...q.params, taker: address }, { onStep: (s) => { kind = s.kind; onStep?.(s); }, onSent });
}

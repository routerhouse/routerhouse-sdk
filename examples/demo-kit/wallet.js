// Wallets for the demos, with no wallet library:
//   EVM     EIP-6963 (every installed wallet announces itself; no window.ethereum guessing)
//   Solana  Wallet Standard (Phantom, Solflare, Backpack and others register themselves)
// The wallet signs and sends. This file never sees a key and never signs anything itself.
import { executeOrder, eip1193Sender } from './sdk.js';
import { rh } from './core.js';

const evm = new Map(); // rdns -> { name, icon, provider }
const sol = new Map(); // name -> wallet (Wallet Standard)
const subs = new Set();
const conn = { evm: null, solana: null };
const emit = () => subs.forEach((f) => { try { f(); } catch { /* a listener must not break the others */ } });
export const onWallets = (f) => { subs.add(f); return () => subs.delete(f); };

let started = false;
/** Start listening for wallets. Safe to call more than once. */
export function discover() {
  if (started) return; started = true;
  window.addEventListener('eip6963:announceProvider', (e) => {
    const d = e.detail; if (!d?.info?.rdns || !d.provider) return;
    evm.set(d.info.rdns, { id: d.info.rdns, name: String(d.info.name).slice(0, 40), icon: safeIcon(d.info.icon), provider: d.provider }); emit();
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  // Wallet Standard: wallets call register(); wallets loaded before us answer the app-ready event.
  const api = Object.freeze({ register: (...ws) => { for (const w of ws) addSol(w); return () => {}; } });
  window.addEventListener('wallet-standard:register-wallet', (e) => { try { e.detail(api); } catch { /* a broken wallet is skipped */ } });
  try { window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api })); } catch { /* old browser */ }
}
function addSol(w) {
  if (!w?.name || !w.features?.['standard:connect'] || !w.features?.['solana:signAndSendTransaction']) return;
  if (!(w.chains ?? []).some((c) => c === 'solana:mainnet')) return;
  sol.set(w.name, w); emit();
}
// Only data: image URLs are drawn (a wallet's icon never becomes a network request).
const safeIcon = (s) => (typeof s === 'string' && /^data:image\/(svg\+xml|png|webp|jpeg|gif)[;,]/i.test(s) ? s : null);

export const listWallets = (family) => (family === 'solana'
  ? [...sol.values()].map((w) => ({ id: w.name, name: w.name, icon: safeIcon(w.icon) }))
  : [...evm.values()].map((w) => ({ id: w.id, name: w.name, icon: w.icon })));
export const connection = (family) => conn[family === 'solana' ? 'solana' : 'evm'];

export async function connect(family, id) {
  if (family === 'solana') {
    const w = sol.get(id); if (!w) throw new Error('That wallet is not available.');
    const { accounts } = await w.features['standard:connect'].connect();
    const account = (accounts ?? w.accounts ?? []).find((a) => (a.chains ?? []).some((c) => c.startsWith('solana:'))) ?? (accounts ?? w.accounts)?.[0];
    if (!account) throw new Error('The wallet shared no Solana account.');
    conn.solana = { family: 'solana', name: w.name, icon: safeIcon(w.icon), address: account.address, wallet: w, account };
    w.features['standard:events']?.on?.('change', ({ accounts: next }) => {
      if (!next || conn.solana?.wallet !== w) return;
      if (!next.length) conn.solana = null; else conn.solana = { ...conn.solana, account: next[0], address: next[0].address };
      emit();
    });
  } else {
    const w = evm.get(id); if (!w) throw new Error('That wallet is not available.');
    const accounts = await w.provider.request({ method: 'eth_requestAccounts' });
    if (!accounts?.[0]) throw new Error('The wallet shared no account.');
    conn.evm = { family: 'evm', name: w.name, icon: w.icon, address: accounts[0], provider: w.provider };
    w.provider.on?.('accountsChanged', (next) => {
      if (conn.evm?.provider !== w.provider) return;
      conn.evm = next?.[0] ? { ...conn.evm, address: next[0] } : null; emit();
    });
  }
  emit();
  return connection(family);
}
export function disconnect(family) {
  const k = family === 'solana' ? 'solana' : 'evm';
  try { conn[k]?.wallet?.features?.['standard:disconnect']?.disconnect?.(); } catch { /* not every wallet has it */ }
  conn[k] = null; emit();
}

/**
 * Send one swap from the connected wallet. `q` is a quote from core.quote(); the order is built again for this wallet
 * right before signing (core builds it through the SDK, which checks every approval and the swap target first).
 * Resolves with { hash, explorerHash } once the wallet has sent the swap.
 */
export async function send(q, { onStep } = {}) {
  const c = connection(q.chain.family);
  if (!c) throw new Error('Connect a wallet first.');
  if (q.chain.family === 'solana') {
    onStep?.({ kind: 'build' });
    const o = await rh.order({ ...q.params, taker: c.address });
    if (!o.transaction) throw new Error('RouterHouse built no transaction for this route.');
    onStep?.({ kind: 'swap' });
    // A Solana order can be signed for about 28 s. With fewer than 10 blocks left, or a height that cannot be read, the wallet is not opened.
    const { blockHeight } = await rh.get('/v1/chains/solana/height');
    if (!(blockHeight <= o.lastValidBlockHeight - 10)) throw new Error('The time to sign this order is over. Ask for a new price.');
    const bytes = Uint8Array.from(atob(o.transaction), (ch) => ch.charCodeAt(0));
    const [res] = await c.wallet.features['solana:signAndSendTransaction'].signAndSendTransaction({ account: c.account, transaction: bytes, chain: 'solana:mainnet' });
    return { hash: base58(res.signature), order: o };
  }
  const sender = eip1193Sender(c.provider);
  const { order, hash } = await executeOrder(rh, sender, { ...q.params, taker: c.address }, {
    onStep: (s) => onStep?.({ kind: s.kind, index: s.index }),
    onSent: (s) => onStep?.({ kind: s.kind + '-sent', hash: s.hash }),
  });
  return { hash, order };
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function base58(bytes) {
  let n = 0n; for (const b of bytes) n = (n << 8n) | BigInt(b);
  let s = ''; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b !== 0) break; s = '1' + s; }
  return s;
}

/**
 * The connected wallet's balance of one token, in the token's smallest unit, or null when it cannot be read here.
 * EVM: asked through the wallet itself (eth_getBalance / balanceOf), so it only answers while the wallet is on that
 * chain. Solana wallets expose no balance read through the Wallet Standard: null (the wallet shows it).
 */
export async function balanceOf(chain, token) {
  const c = connection(chain.family);
  if (!c || chain.family !== 'evm') return null;
  try {
    if (Number(await c.provider.request({ method: 'eth_chainId' })) !== chain.id) return null;
    const hex = token.native
      ? await c.provider.request({ method: 'eth_getBalance', params: [c.address, 'latest'] })
      : await c.provider.request({ method: 'eth_call', params: [{ to: token.id, data: '0x70a08231' + c.address.slice(2).toLowerCase().padStart(64, '0') }, 'latest'] });
    return typeof hex === 'string' && /^0x[0-9a-f]*$/i.test(hex) ? BigInt(hex === '0x' ? '0x0' : hex) : null;
  } catch { return null; }
}

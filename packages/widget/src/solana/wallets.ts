// Wallets that speak the Wallet Standard (Phantom, Solflare, Backpack and any other): they announce themselves, with their
// own official mark. No provider is forced and no wallet library is loaded.
import type { StandardSolanaWallet, StandardSolanaAccount } from '@routerhouse/sdk/solana';

export interface SolWallet extends StandardSolanaWallet { name: string; icon?: string; chains?: readonly string[] }
const CHAIN = 'solana:mainnet';
const found = new Set<SolWallet>(); const heard = new Set<() => void>(); let on = false;

/** A wallet this box can use: on Solana mainnet, able to connect, sign and send a v0 transaction. */
export function usable(w: SolWallet): boolean {
  const f = w.features as Record<string, { supportedTransactionVersions?: readonly unknown[] } | undefined>; const s = f['solana:signAndSendTransaction'];
  return !!f['standard:connect'] && !!s && (w.chains ?? []).includes(CHAIN) && (!s.supportedTransactionVersions || s.supportedTransactionVersions.includes(0));
}
export function walletIcon(w: SolWallet): string | null { return /^data:image\/(png|svg\+xml|webp|jpeg|gif);/.test(String(w.icon ?? '')) ? String(w.icon) : null; }
export function wallets(): SolWallet[] {
  if (!on && typeof window !== 'undefined') {
    on = true;
    const api = { register: (...ws: SolWallet[]) => { for (const w of ws) found.add(w); heard.forEach((f) => f()); return () => { for (const w of ws) found.delete(w); heard.forEach((f) => f()); }; } };
    window.addEventListener('wallet-standard:register-wallet', (e) => { try { (e as CustomEvent<(a: typeof api) => void>).detail(api); } catch { /* a broken wallet is left out */ } });
    window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }));
  }
  const names = new Set<string>();
  return [...found].filter((w) => usable(w) && !names.has(w.name) && names.add(w.name));
}
/** Called when a wallet appears late or goes away. */
export function onWallets(f: () => void): () => void { heard.add(f); return () => heard.delete(f); }
export async function connectWallet(w: SolWallet): Promise<StandardSolanaAccount> {
  const r = await w.features['standard:connect']!.connect(); const list = r?.accounts?.length ? r.accounts : w.accounts;
  const a = list.find((x) => !x.chains?.length || x.chains.includes(CHAIN)); if (!a) throw new Error('The wallet gave no Solana account.');
  return a;
}
/** Tells when the person changes or removes the account in the wallet. */
export function watchWallet(w: SolWallet, f: (a: StandardSolanaAccount | null) => void): () => void {
  const ev = w.features['standard:events'] as { on?(n: 'change', cb: (p: { accounts?: readonly StandardSolanaAccount[] }) => void): () => void } | undefined;
  return ev?.on?.('change', (p) => { if (p.accounts) f(p.accounts.find((x) => !x.chains?.length || x.chains.includes(CHAIN)) ?? null); }) ?? (() => {});
}

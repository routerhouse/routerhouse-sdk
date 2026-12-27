// Phone wallets (parity audit 2026-12-11, gap 1): open the page the widget sits on in a wallet app's own browser, through
// the link each wallet documents (read 2026-12-11, assets/wallets/SOURCES.md). No WalletConnect: Reown AppKit is excluded
// (custom licence). Rabby documents no link, so it gets "copy link" with the steps. Phantom only on the EVM chains its docs list
// (Ethereum, Base, Robinhood Chain; docs.phantom.com EVM getting-started, read 2026-12-12). Marks: the wallets' own files, unchanged (src/wallet-marks.ts).
import { WALLET_MARKS } from './wallet-marks.js';

export interface PhoneWallet { id: string; name: string; mark: string; href: string | null }

const DEFS: Array<{ id: string; name: string; chains?: number[]; link: ((u: string) => string) | null }> = [
  { id: 'metamask', name: 'MetaMask', link: (u) => `https://metamask.app.link/dapp/${u.replace(/^https?:\/\//, '')}` },
  { id: 'trust', name: 'Trust Wallet', link: (u) => `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(u)}` },
  { id: 'phantom', name: 'Phantom', chains: [1, 8453, 4663], link: (u) => `https://phantom.com/ul/browse/${encodeURIComponent(u)}?ref=${encodeURIComponent(new URL(u).origin)}` },
  { id: 'coinbase', name: 'Coinbase Wallet', link: (u) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(u)}` },
  { id: 'rabby', name: 'Rabby', link: null },
];

/** the phone wallets for an EVM chain id or Solana, each with its link to `url` (null = copy the link instead) */
export function phoneWallets(chainId: number | 'solana', url: string): PhoneWallet[] {
  // Solana: the two whose own docs give a link for it (Phantom's browser; Trust's coin_id 501)
  if (chainId === 'solana') return DEFS.filter((d) => d.id === 'phantom' || d.id === 'trust').map((d) => ({ id: d.id, name: d.name, mark: WALLET_MARKS[d.id] ?? '', href: d.link!(url).replace('coin_id=60&', 'coin_id=501&') }));
  return DEFS.filter((d) => !d.chains || d.chains.includes(chainId)).map((d) => ({ id: d.id, name: d.name, mark: WALLET_MARKS[d.id] ?? '', href: d.link ? d.link(url) : null }));
}

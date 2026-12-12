# Wallet marks (demo kit)

Each wallet's own file, byte-identical (SHA256SUMS). Used only to name a wallet and link to it ("Open in <wallet>" on a
phone). Never redrawn, recoloured or cropped.

| File | Source | Read | Terms |
|---|---|---|---|
| metamask.svg, phantom.svg, rabby.svg, trust.svg, coinbase-wallet.svg | Copies of `packages/widget/assets/wallets/` (sources, links and terms in its SOURCES.md) | 2026-12-11 | see that file |
| solflare.svg | https://solflare.com/solflare-brand-kit.zip (zip sha256 5ea30a2a…2c80), entry `solflare-brand-kit/SVG/Solflare_INSIGNIA_Obsidian_Noir_BACKGROUND_Yellow.svg`, extracted unchanged; linked as "Brand kit" in the footer of https://solflare.com/ | 2026-12-12 | No usage text on the site or in the kit |
| backpack.svg | https://backpack.exchange/marketing/brand/assets/symbol/backpack-symbol-color.svg, from https://backpack.exchange/brand ("Use the supplied square symbol assets for avatars and app icons") | 2026-12-12 | "Backpack's name, logos and symbols are trademarks of Backpack. Use of these assets does not imply a partnership or endorsement without authorization." |

## "Open in your wallet app" links (phones)

Each wallet's own documented link that opens a page in its in-app browser. The page's own URL (with its query) is passed
unchanged, so the same chain, pair and amount open there.

| Wallet | Link | Source (read) |
|---|---|---|
| MetaMask (EVM) | `https://metamask.app.link/dapp/<host+path, no scheme>` | MetaMask/metamask-mobile docs/readme/deeplinking.md (2026-12-11) |
| Coinbase Wallet / Base app (EVM) | `https://go.cb-w.com/dapp?cb_url=<encoded url>` | Coinbase mobile dapp integration doc (Wayback copy 2025-11-07, read 2026-12-11). Legacy link |
| Trust Wallet | `https://link.trustwallet.com/open_url?coin_id=<60 EVM, 501 Solana>&url=<encoded url>` | trustwallet/tw-agent-skills trust-developer.md (2026-12-11) |
| Phantom | `https://phantom.com/ul/browse/<encoded url>?ref=<encoded origin>`; EVM only on Ethereum, Base, Robinhood Chain (the chains its EVM guide lists) | https://docs.phantom.com/phantom-deeplinks/other-methods/browse, https://docs.phantom.com/ethereum-monad-testnet-base-and-polygon/getting-started (2026-12-12) |
| Solflare (Solana) | `https://solflare.com/ul/v1/browse/<encoded url>?ref=<encoded origin>` | https://docs.solflare.com/solflare/technical/deeplinks/other-methods/browse (2026-12-12) |
| Backpack (Solana) | `https://backpack.app/ul/v1/browse/<encoded url>?ref=<encoded origin>` | https://docs.backpack.app/deeplinks/other-methods/browse (2026-12-12) |
| Rabby | none documented: "copy link", then open Rabby's browser and paste | RabbyHub/Rabby issue #3504 (2026-12-11) |

No WalletConnect / Reown: Reown AppKit is under a custom licence (not open source) and needs a projectId, so phones get
these links instead.

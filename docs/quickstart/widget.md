# Quickstart: swap widget

One script tag, one element. The widget never signs: the visitor picks a wallet (EIP-6963 wallets, the Gully Wallet
first, or `window.ethereum`) and confirms each step there.

```html
<script src="https://unpkg.com/@routerhouse/widget@0.4.6/dist/routerhouse-widget.js"></script>
<routerhouse-swap chain="8453" sell="ETH" buy="USDC" theme="dark"></routerhouse-swap>
```

Solana is not available in the swap box or the Buy button before 0.5.0. Use 0.4.6 or later: older versions show Base when
`chain` is `solana` or misspelt.

React:

```tsx
import { RouterHouseSwap } from '@routerhouse/widget/react';
<RouterHouseSwap chain={8453} sell="ETH" buy="USDC" theme="light" accent="ember" onSent={(e) => console.log(e.detail.hash)} />
```

| attribute | values |
|---|---|
| `chain` | a chain id; the menu lists every chain `GET /v1/chains` serves (today 8453 Base, 56 BNB Chain, 4663 Robinhood Chain, 99901 Kinetiq Elysium, 6714 Anubis) |
| `sell`, `buy` | a symbol from the chain's list (ETH, USDC, …) or its address |
| `amount` | a starting amount, in whole units |
| `api-key` | your Gully RPC key (optional) |
| `theme` | `dark` (default), `light` |
| `accent` | `ember` (default), `lime`, `rail` |

Theme further by setting any `--rh-*` custom property on the element (for example `--rh-accent`, `--rh-surface`).
Events: `routerhouse:quote`, `routerhouse:sent` (`detail.hash`), `routerhouse:error`.

**Configurator:** `widget-configurator.html` (pick chain, tokens, theme and accent, see the live widget and copy the
snippet). The sites lane hosts it at `docs.routerhouse.xyz/widget/`.

Your page's Content-Security-Policy needs `connect-src https://api.routerhouse.xyz` (and `script-src` for wherever you
load the script from). On a site Gully has not reviewed, the Gully Wallet signs only a RouterHouse swap to the user's own account plus its exact approval; see `../gully-wallet.md` (taker = recipient = the wallet account, approvals before the swap, Permit2 expiry at most 1 day).

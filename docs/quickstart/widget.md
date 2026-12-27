# Quickstart: swap widget

One script tag, one element. The widget never signs: the visitor picks a wallet (EIP-6963 wallets, the Gully Wallet
first, or `window.ethereum`; on Solana every wallet of the Wallet Standard) and confirms each step there.

```html
<script src="https://routerhouse.xyz/w.js" defer></script>
<routerhouse-swap chain="8453" sell="ETH" buy="USDC" theme="dark"></routerhouse-swap>
```

`/w.js` follows the newest version. For a fixed file with its hash, copy the lines from
https://docs.routerhouse.xyz/hosted-builds/ or from the builder in https://app.routerhouse.xyz/dashboard/#widget.

React:

```tsx
import { RouterHouseSwap } from '@routerhouse/widget/react';
<RouterHouseSwap chain={8453} sell="ETH" buy="USDC" theme="light" accent="ember" onSent={(e) => console.log(e.detail.hash)} />
```

| attribute | values |
|---|---|
| `chain` | a chain id, or `solana`; the menu lists every chain `GET /v1/chains` serves (8453 Base, 56 BNB Chain, 4663 Robinhood Chain, 99901 Kinetiq Elysium, 6714 Anubis, Solana) |
| `sell`, `buy` | a symbol from the chain's list (ETH, USDC, ...) or an address |
| `amount` | a starting amount, in whole units |
| `lock` | `buy` fixes the coin bought, `pair` fixes both |
| `fee-bps`, `fee-recipient` | your own fee in hundredths of a percent, and the 0x address it is paid to |
| `api-key` | your Railhaus key (optional) |
| `theme` | `dark` (default), `light` |
| `accent` | `ember` (default), `lime`, `rail` |

Theme further by setting any `--rh-*` custom property on the element (for example `--rh-accent`, `--rh-surface`).
Events: `routerhouse:quote`, `routerhouse:connected`, `routerhouse:sent` (`detail.hash`), `routerhouse:error`.

## Solana (from 0.5.0)

```html
<routerhouse-swap chain="solana" sell="SOL" buy="COIN_ADDRESS" lock="buy"
  fee-bps="50" fee-recipient-solana="YOUR_FEE_WALLET"></routerhouse-swap>
```

Before 0.5.0 a box on Solana shows a card that opens the swap in the RouterHouse app.

| attribute | values |
|---|---|
| `sell`, `buy` | a coin address, or `SOL`, `USDC`, `DEEP`, `USDT` |
| `fee-recipient-solana` | the Solana wallet your fee is paid to, in the swap itself |
| `referral-solana` | the Solana wallet of your referral share |
| `solana-rpc` | your own node for the test run before signing |
| `require-test-run` | stops a swap that could not be test-run |

The fee is paid in SOL when SOL is on one side: to the wallet itself, which must already hold some SOL. For a pair without SOL it
is paid in the coin sold, to the wallet's token account of that coin. That account must exist. While it does not, the swap goes on
without your fee and the box sends `routerhouse:fee-skipped` with the account to open.

`routerhouse:done` ends a Solana swap: `detail.status` is `success`, `failed` or `unknown` (not seen within two minutes).

The script loads its Solana part from the same folder, checked by its hash. If you host the script yourself, copy every
`routerhouse-widget*.js` file of that version.

More for coin pages: https://docs.routerhouse.xyz/solana-screeners/

**Configurator:** `widget-configurator.html` beside `routerhouse-widget.js` (pick chain, tokens, theme and accent, see the live
widget and copy the snippet). The hosted one is the builder in the dashboard, linked above.

Your page's Content-Security-Policy needs `connect-src https://api.routerhouse.xyz` (and `script-src` for wherever you
load the script from). On a site Gully has not reviewed, the Gully Wallet signs only a RouterHouse swap to the user's own account plus its exact approval; see `../gully-wallet.md` (taker = recipient = the wallet account, approvals before the swap, Permit2 expiry at most 1 day).

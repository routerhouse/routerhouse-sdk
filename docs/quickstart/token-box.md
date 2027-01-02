# Token box: a chart and the swap box in one tag

```html
<script type="module" src="https://routerhouse.xyz/sdk/0.4.0/routerhouse-token.js"></script>
<routerhouse-token chain="base" token="0x940181a94A35A4569E4529A3CDfB74e38FD98631"></routerhouse-token>
```

Only `chain` and `token` are required. No build step. The script is an ES module; the chart (TradingView Lightweight
Charts, Apache-2.0) loads from the same folder when the box is on screen.

## Attributes

| Attribute | Default | |
|---|---|---|
| `chain` | `base` | `base`, `bnb`, `robinhood`, `elysium`, `anubis`, `solana` or the chain id |
| `token` | | Token address (0x...) or Solana mint |
| `layout` | `card` | `auto` (the box's own width decides: two columns from 1100 px, the card under it), `card`, `terminal`, `chart` (no swap), `swap` (no chart) |
| `fit` | off | The box fills the height its parent gives it, so chart and buy box are in one screen; the tables scroll inside it |
| `logos` | on | `off` draws the RouterHouse mark instead of token pictures from other hosts (for a page whose `img-src` allows only your own origin) |
| `price-chart` | | On routerhouse.xyz the price chart is Zayden's. `classic` keeps the box's own charts there. On every other site the own charts are the only ones |
| `theme` | `dark` | `dark`, `light`, `auto` (follows the visitor's setting) |
| `accent` | `ember` | `ember`, `lime`, `rail`; or set `--rh-accent` |
| `range` | `24h` | `6h`, `12h`, `24h` |
| `trades`, `markers` | on | `off` hides the trades list / the venue marks |
| `sell`, `amount` | `ETH`, empty | Pay token and amount the swap box starts with |
| `fee-bps`, `fee-recipient` | | Your fee. Sent only where `GET /v1/chains` says `integratorFees.open` (Base, BNB Chain, Robinhood Chain, Solana today) and the value is within `maxBps`; otherwise the box says why and sends nothing |
| `referral` | | Your 0x wallet. 10 % of RouterHouse's own router fee on swaps in the box, and on the "Open in the RouterHouse app" link, is booked to it and paid with the developer payouts once they open (not open yet). The visitor pays nothing extra |
| `referral-solana` | | The same for a Solana token: your Solana wallet, carried on the app link (Solana swaps are signed in the app). Without it nothing is sent for Solana and no share is booked there |
| `swap` | closed (card) | `open` starts the Card with the swap box expanded |
| `api-key`, `base-url` | | As the swap widget |

CSS variables on the tag: `--rh-accent`, `--rh-radius`, `--rh-font`, and the kit colours (`--rh-bg`, `--rh-surface`, `--rh-ink`, ...).

## Events (bubble, composed)

`routerhouse:token` (the token answer), `routerhouse:trade` (a new trade, detail = the trade row), `routerhouse:chart` (`{ sparse }`),
plus the swap box's own `routerhouse:quote`, `routerhouse:sent`, `routerhouse:error`.

## What it shows, and what it does not

Everything is read from the launchpad routes (`/v1/launchpad/tokens/{chain}/{address}`, `.../candles`, `.../trades`) and
`/v1/safety/...`: nothing is invented. A value the API answers null is hidden or shown as a dash ("unpriced" for the price).
Trades refresh every 8 s, candles and the token every 30 s. A token whose launchpad curve is not read yet shows
"<launchpad> curve is not read yet" with a link to request it, and the swap box stays usable. A token with few trades is drawn
as a stepped line, not as dots. Unknown token, no market and API down each have their own state.

The box never signs. The swap box is `<routerhouse-swap>`: the wallet the visitor picks signs, after a simulation and the fair-price check.

## Launchpad kit: add it to your token pages

1. Put the script tag once in the page head and `<routerhouse-token chain="..." token="...">` where the token page goes.
2. Add `fee-bps` and `fee-recipient` for your fee, `referral` (0x) and `referral-solana` for the wallets that get your referral share.
3. React: `import '@routerhouse/widget/token'` and render `<routerhouse-token ... />` (Vue: mark it as a custom element in the compiler options). WordPress: a "Custom HTML" block with the two lines above. No script allowed on the page: use the token link page (`https://app.routerhouse.xyz/t/<chain>/<address>/`).
4. Strict Content-Security-Policy: `script-src` the host of the script, `connect-src https://api.routerhouse.xyz`, `img-src https://routerhouse.xyz https:`. No inline script, no inline style, no third-party CDN.

Size: the script is 32.3 kB gzip (it includes the swap box); the chart chunk is 60.4 kB gzip and loads only when the box is on screen.
Budgets are tested (`packages/widget/test/token-coverage.test.mjs`).

Not built yet (see `packages/widget/TOKEN-BOX-COVERAGE.md`): the Pro chart (indicators, drawing tools), languages, the USD fee breakdown, price alerts, and the 3D liquidity view, which needs liquidity-by-price from the API.

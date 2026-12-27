# Changelog: @routerhouse/widget

## 0.4.6

- Fix: WHYPE on Kinetiq Elysium (99901) pointed at `0xceeb06009b870430ac2872e3ba875ab6a9ab6699` in every version from 0.1.0 to 0.4.5: in the SDK, the swap box and the other packages built on the SDK. That is another wrapper of HYPE, with the symbol WETH and the name "Wrapped Ether". It holds 0.01 HYPE and gives HYPE back 1:1 (`withdraw`), but it is not the WHYPE that pools, wallets and other apps use. That one is `0xba876237b0f021a6c6d852d6c26e107997cc5e81`, now in the list. If your code took WHYPE from `DEFAULT_TOKENS` or `resolveToken`, or stored the old address, update it. USDC on Elysium is now in the list too.
- Safety fix: a chain or token the box does not know never becomes another one. Before, `chain="solana"`, a misspelt chain or a chain RouterHouse does not serve showed Base with ETH and USDC, and a misspelt token symbol became the chain's default token. Now the swap box, the Buy button and the kit's token picker show one line ("This chain is not available in this box yet") and write the wrong value to the browser console: no form, no quote, no order. Not setting `chain` still means Base.
- `chain` also takes the names `base`, `bnb`, `robinhood`, `elysium` and `anubis` in the swap box, as it did in the token box.
- Solana is not available in the swap box or the Buy button before 0.5.0. The token box (`<routerhouse-token>`) shows Solana coins; those swaps are signed in the RouterHouse app.
- Token box: says when a coin's history is being read again, and shows "Trades behind" when the newest trades are not read yet. In both cases it works out no 24 h change of its own and announces no "New high".
- Fix: when the API was too busy to answer the lookup of a coin (429, 503) or could not be reached, the swap box said "That token address was not found on this chain" and stayed without a price, a fee row and a way to trade. Now only a real "no such token" answer says that. Any other answer says that RouterHouse is busy, asks again by itself (not before the wait the API names) and offers "Try again". `readFacts()` answers null as before; the new `readToken()` tells the cases apart.

## 0.4.5

- Fix: a site's `referral` is now sent with the swaps made in the box. Until 0.4.4 only the link to the RouterHouse app carried it, so swaps in the box earned the site nothing. `referral="0x..."` works on `<routerhouse-swap>`, `<routerhouse-buy>` and `<routerhouse-token>` and in the React wrappers; `referral-solana` names the Solana wallet for the app link of a Solana token. Without it nothing changes.

## 0.4.4

- Version in step with the other RouterHouse packages (0.4.4). No API change.

## 0.4.3

- Types and the SDK follow the live API (openapi.json = the live API), Ethereum fallback, the /extra entry; widget bundle 23,995 B. 0.4.2 was never published: this release carries its fixes (Railhaus key in the shipped skill, rpc.railhaus.xyz, domain gate).

## 0.4.2

- Links and names checked by the domain gate before every pack: the MCP default RPC template is rpc.railhaus.xyz (the same Railhaus service), the shipped agent skill says Railhaus key, no old product names. No API change.

## 0.4.1

- The Kit's testnet list no longer names the retired chain 485590 (Morion relaunch). The hosted 0.4.0 files stay byte-identical; this change ships as 0.4.1 with new hosted paths and hashes.
- Docs: keys are Railhaus keys (app.railhaus.xyz).
- Uses @routerhouse/sdk 0.4.1.

## 0.4.0

- New `<routerhouse-token chain token>` (`@routerhouse/widget/token`, script `dist/token/routerhouse-token.js`): live candle chart (TradingView Lightweight Charts for the Card chart and KLineChart 10.1.1 for the pro chart, both Apache-2.0, lazy chunks), each trade drops on the chart as the official mark of the venue it filled at, token header, pressure bar, newest-fill route strip, trades list with filters and toasts, safety checklist, and the swap box preset to the token. Layouts `card`, `terminal`, `chart`, `swap`. States for unknown token, API down and a launchpad curve that is not read yet. Reads `coverage.state` when the API sends it. See docs/quickstart/token-box.md and TOKEN-BOX-COVERAGE.md.
- `<routerhouse-swap>` `fee-bps` / `fee-recipient`: the fee is now sent (quote and order) where `GET /v1/chains` says `integratorFees.open` and the value is within `maxBps`; otherwise the box says why and sends nothing. The old "coming soon, not charged" label is gone. New `compact` attribute hides the footer note and docs link. Exported `siteFee()`.
- Uses @routerhouse/sdk 0.3.0.

## 0.3.0

- `<routerhouse-fee>` / `RouterHouseFee`: integrator fees are open on Base, BNB Chain and Robinhood Chain, so the element
  previews the fee there by default (`INTEGRATOR_FEE_CHAINS` = 8453, 56, 4663; cap `INTEGRATOR_FEE_MAX_BPS` = 100, was
  1000). Other chains (Kinetiq Elysium, Anubis) still say "Integrator fees: coming". `v2-chains` replaces the built-in
  list (for example with the chains where `GET /v1/chains` says `integratorFees.open`). `feeState(bps, chainId,
  openChains?, amountUsd?, maxBps?)`: `openChains` now defaults to that list.
- `<routerhouse-swap>` `fee-bps` / `fee-recipient`: unchanged, still shown as "coming soon" and not charged by the swap
  box; the README now says integrator fees are open in the API and the SDK on those three chains.
- Uses @routerhouse/sdk 0.3.0.
- No layout shift when a quote lands: the status line ("Finding a route…") keeps its one line, empty or not; the quote
  details reserve 240 px (was 208) and the venues list 128 px (was 118, now a header plus four rows).

## 0.2.1

- README text only: the install and MCP lines say the packages are on npm (no "soon"); the npm button shows the published version.

## 0.2.0 (first upload to npm)

- `lock="buy"` / `lock="pair"` on `<routerhouse-swap>`: the visitor cannot change the locked token(s) or the chain; the
  locked side shows as a fixed label with a lock mark.
- `<routerhouse-buy chain buy theme accent>`: a compact "Buy $SYMBOL" button that opens the swap sheet (a `<dialog>`)
  with the pair locked. React: `RouterHouseBuy`.
- Coin facts card (on with a lock, or `facts="on"`): USD price, 24 h change, a mini price line, market cap (fully
  diluted), liquidity with a Thin chip under $500, "On curve" when the route is a launchpad bonding curve, and a Share
  button (`share="off"` hides it). Read from `GET /v1/tokens/{chainId}/{address}`; a number the API cannot read shows as
  "unpriced" / "not read", never zero or sample data.
- `sell` / `buy` take any token address; its symbol, decimals and logo are read from the same endpoint.
- `fee-bps` / `fee-recipient` (site fee): accepted and shown as "coming soon"; nothing is charged or sent until
  RouterHouse supports integrator fees (router v2).
- Venue rows show the amount after network fee (`netOutAmount`), the basis the API ranks on.
- Events: `routerhouse:facts`, `routerhouse:open` (buy button).

- The chain and token pickers are buttons that open a list over the card (with a search box for long lists), not native `<select>` elements: the same look in every browser and 44 px rows on a phone.
- The flip button and the docs link use small line icons; the note says the user's own wallet signs every step.
- The quote lines and the venue list keep their room from the first paint, so the card does not grow when a quote arrives (no layout shift).
- `@routerhouse/widget/kit`: `<routerhouse-token-picker>`, `<routerhouse-chain-picker>`, `<routerhouse-route>`, `<routerhouse-order-status>`, `<routerhouse-fee>` + React wrappers (`/kit/react`) and the script `routerhouse-kit.js`.
- `@routerhouse/widget/token-icons`: the one logo lookup every Kit part uses (`configureIcons`, glyph fallback).
- `@routerhouse/widget/theme`: presets, `checkTheme` (WCAG AA), `themeStyle`, `snippet` (HTML + React).

## 0.1.0 (unreleased)

First release. See the package README and https://docs.routerhouse.xyz.

- Talks to the RouterHouse Order API v1 (https://api.routerhouse.xyz/openapi.json).
- The chain list comes from the API at runtime (`GET /v1/chains`); a built-in list is used only when the API cannot be reached.
- Never signs: every transaction goes to the user's own wallet.
- Shows the fair-price verdict and safety checks of every quote; nothing is signed for a route marked not tradable.
- Integrator fees were not open at this release (the API answered NOT_SUPPORTED_YET); they opened on Base, BNB Chain and Robinhood Chain on 2026-12-13.

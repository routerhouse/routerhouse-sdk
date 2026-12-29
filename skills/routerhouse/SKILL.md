---
name: routerhouse
description: Quote swaps, compare venues and build UNSIGNED swap orders with RouterHouse by Gully Core (api.routerhouse.xyz) on Base, BNB Chain, Robinhood Chain and Solana, plus quotes on Kinetiq Elysium and Ethereum. Use when the user wants a swap quote, a venue comparison, a ready-to-sign swap transaction for their own wallet, the status of a sent swap, order webhooks, or to embed the RouterHouse swap widget in a page.
license: MIT
compatibility: Needs network access to https://api.routerhouse.xyz. The helper script needs Node 18 or newer.
metadata:
  author: gully-labs
  version: "0.1.0"
  docs: https://docs.routerhouse.xyz/
---

# RouterHouse

RouterHouse is a swap router API. It compares the venues it serves on a chain and hands back one order for the
user's own wallet to sign. The router picks the route by fixed rules. You never pick or change the route, and you
never sign.

## Safety rules (always)

- Never ask for, accept, store or print a private key, seed phrase or keystore password. If the user pastes one,
  tell them to move their funds and stop using that key.
- You build UNSIGNED transactions only. The user's wallet signs and sends.
- Show the user `minOutAmount`, `routerFee`, `priceImpactBps`, `fairPrice.verdict` and `safety.summaryText`
  before they sign. If `fairPrice.verdict` is `warn`, say so plainly. A `refuse` verdict comes back as HTTP 422
  `FAIR_PRICE_REFUSED`: do not work around it.
- Do not claim "best price". Say "the route RouterHouse chose from the venues it compared" and list them from
  `venues` with their amounts (the chosen one is marked `chosen`).
- The route is picked on `netOutAmount`: what the user gets after the route's network fee, not the biggest raw
  `outAmount`. A venue can show a higher `outAmount` and still lose; say so with `ranking.text` from the answer.
- Tokens are risky. Do not give investment advice. Never say a token is safe.
- Slippage above 1000 bps is refused by the API (`SLIPPAGE_TOO_HIGH`). Do not ask for more.
- Tokenised stocks (`/v1/stocks?chainId=`, `/v1/stocks/quote`): read `tradable` in the answer. Where it is `true`,
  `/v1/order` builds a stock order, checked against the stock's own reference price; with no reference, or a price
  too far from it, the order is refused: do not work around it. Show the `risk` line from the answer. A stock token
  is the issuer's token, not the share.
- Orca is not available on Solana. Do not name it in `dexes`.

## Chains

Read the live list first: `GET https://api.routerhouse.xyz/v1/chains`. Today it answers Base `8453`, BNB Chain
`56`, Robinhood Chain `4663`, Kinetiq Elysium `99901` (swaps paused, quotes only), Anubis `6714` (connected, no pool to swap in yet), Ethereum `1` (quotes only for now) and Solana
(`chainId=solana`). `ordersOpen` on each chain says whether orders are open; a pair without a pool answers `NO_ROUTE`. Router fee:
0.15 % on fills at outside venues, 0 on Gully Core pools (`routerFeeBps` in the answer is the source of truth).

## Endpoints (all GET, CORS open, no key needed to try)

| Call | What |
|---|---|
| `/v1/chains` | chains served |
| `/v1/chains/{chainId}/venues` | venues on one chain, with `enabled` |
| `/v1/quote?chainId=&inputToken=&outputToken=&amount=` | quote an exact-input swap (`amountOut=` instead of `amount=` asks for an exact output; EVM only) |
| `/v1/order?...&taker=0x...` | the same quote plus the unsigned transaction |
| `/v1/status/{tx}?chainId=` | `pending`, `success`, `reverted` or `not_found` |
| `/v1/stocks?chainId=`, `/v1/stocks/quote` | tokenised stocks: list (with `tradable`) and quote |
| `/v1/tokens/search?chainId=&q=` | find a listed token by name or symbol, or any token by address (new coins are not always found by name) |
| `/v1/safety/{chainId}/{token}` | automatic checks of one token (never a statement that it is safe) |
| `/v1/prices?chainId=&tokens=` | prices from RouterHouse's references |
| `/openapi.json` | OpenAPI 3.1, the full contract |

- `amount` is in the input token's smallest unit (wei, lamports). Convert with the token's decimals first.
- EVM native coin: `0x0000000000000000000000000000000000000000`. Solana: mint addresses
  (`So11111111111111111111111111111111111111112` for SOL).
- Optional: `slippageBps` (default `auto`), `venues` / `dexes`, `excludeVenues`, `recipient`, `batch=true`
  (approvals and swap as one wallet batch for smart accounts).
- Integrator fees (your app's fee, paid to you in the same transaction): on Base, BNB Chain and Robinhood Chain send
  `integratorFeeBps` (1..100) and `integrator` (your 0x address) together; the quote's `platformFee` shows bps, amount,
  token and recipient. On Solana: `platformFeeBps` + `feeAccount`. `/v1/chains` says where it is open
  (`integratorFees.open`); on Kinetiq Elysium and Anubis it is not open yet (422 `NOT_SUPPORTED_YET`).
- A key is a Railhaus key (https://app.railhaus.xyz/dashboard/keys), sent as `X-API-Key` or
  `Authorization: Bearer`. Without one a small per-IP limit applies. Never put a key in a web page.
- 503 `BUSY` carries `Retry-After`: wait, then retry once.

## Build an order (EVM)

1. `GET /v1/quote` and show the result (use `scripts/quote.mjs` for a short summary).
2. When the user confirms, `GET /v1/order` with `taker` = the user's address.
3. If `approvals` is not empty, `transaction` is `null`: hand the user each `approvals[].transaction`, wait for
   them to be mined, then call `/v1/order` again.
4. Otherwise hand the user `transaction` (`to`, `data`, `value`, `chainId`). It was simulated from the taker.
   An order expires (`expiresAt`): build a fresh one if the user waits.
5. After they send it: `GET /v1/status/{tx}?chainId=`.

On Solana `/v1/order` answers a base64 versioned transaction for the user's Solana wallet to sign.

```sh
node scripts/quote.mjs --chain 8453 --in 0x0000000000000000000000000000000000000000 \
  --out 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --amount 1000000000000000
```

## Webhooks (server to server, needs a key)

`POST /v1/webhooks` with your key adds an endpoint; the signing secret is answered once. Events: `order.filled`,
`order.failed`, `order.expired`. Each delivery carries `RouterHouse-Signature: t=<unix>,v1=<hex>` where `v1` is
HMAC-SHA256 of `"<t>.<raw body>"` with your secret. Reject a `t` more than 5 minutes off, compare in constant
time, and process each event id once (retries reuse it). Requests with an `Origin` header are refused: manage
webhooks from a server or the dashboard at https://app.routerhouse.xyz/dashboard/.

## Widget

`<routerhouse-swap>` is one script and one element. It is on npm as `@routerhouse/widget` (`npm install
@routerhouse/widget`, then `import '@routerhouse/widget'`), or load the published file:

```html
<script src="https://unpkg.com/@routerhouse/widget@0.4.5/dist/routerhouse-widget.js" defer></script>
<routerhouse-swap chain="8453" theme="dark"></routerhouse-swap>
```

Attributes: `chain`, `sell`, `buy`, `amount`, `theme` (`dark` | `light`), `accent`, `api-key` (set allowed
websites on the key). Events: `routerhouse:quote`, `routerhouse:sent`, `routerhouse:error`. The visitor's own
wallet signs. Details: https://docs.routerhouse.xyz/widget/

## Other ways in

- MCP server (hosted, nothing to install): `https://mcp.routerhouse.xyz/mcp`, e.g.
  `claude mcp add --transport http routerhouse https://mcp.routerhouse.xyz/mcp`. Tools: `chains`, `venues`, `quote`,
  `explain_route`, `build_order` (unsigned orders only), `order_status`, `parse_order`.
- SDK and CLI on npm: `npm install @routerhouse/sdk`, `npx routerhouse quote ...`,
  `npx @routerhouse/mcp` (stdio MCP server), `npm create routerhouse@latest my-app`. Source:
  https://github.com/routerhouse/routerhouse-sdk.
- Docs: https://docs.routerhouse.xyz/ · API reference: https://docs.routerhouse.xyz/api-reference/ ·
  Fees: https://docs.routerhouse.xyz/fees/ · Status: https://status.routerhouse.xyz/

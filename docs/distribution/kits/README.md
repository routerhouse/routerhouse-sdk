# Integration kits

One page per kind of product that builds on a router. Each says what to call, what the user signs, and what to check
before you ship. Facts that change (chains, venues, fees, limits, uptime) are read from the API and the status page,
not copied here.

| You are building | Kit |
|---|---|
| A wallet (extension, mobile, embedded) | [wallets.md](./wallets.md) |
| A meta-aggregator or a price comparer | [meta-aggregators.md](./meta-aggregators.md) |
| A trading bot (Telegram, Discord, keeper) | [trading-bots.md](./trading-bots.md) |
| A launchpad or a token page | [launchpads.md](./launchpads.md) |
| A portfolio or dashboard app | [portfolio-apps.md](./portfolio-apps.md) |

## The same for everyone

- **API:** `https://api.routerhouse.xyz` (OpenAPI 3.1 at `/openapi.json`). `GET /v1/quote`, `GET /v1/order`,
  `GET /v1/status/{tx}`, webhooks. CORS is open; errors are `{ error: { code, message } }`.
- **Chains and venues:** `GET /v1/chains` and `GET /v1/chains/{chainId}/venues` are the list. Do not hard-code it.
- **Fees:** `routerFeeBps` on `/v1/chains` (taken from the input on routes at outside venues); `gullyCorePoolFeeBps`
  for routes in Gully Core pools. The router keeps none of the price improvement: the venue's output goes to the
  recipient. Every quote states the fee it applied (`routerFee`).
- **Who signs:** always the user's own wallet. `/v1/order` returns an unsigned transaction that was simulated from
  the taker, plus the exact approval steps when one is needed. RouterHouse never holds keys or funds.
- **Limits:** no key needed to start (2 requests a second per address). A Railhaus key (`X-API-Key`, server side
  only) raises the limit by plan. `429` and `503` carry `Retry-After`.
- **Per-order limits and guards:** each chain has an order-size and a price-impact limit; a route far from an
  independent price is refused (`fairPrice`); `safety` lists pre-sign findings in plain words. Show them.
- **Uptime and incidents:** <https://status.routerhouse.xyz>.
- **Contract addresses, review status and terms:** <https://docs.routerhouse.xyz>.
- **Hosted builds, SDK, starters:** [hosted-builds](../hosted-builds.md), [starters](../starters.md).

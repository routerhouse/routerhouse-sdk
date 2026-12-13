# Moving an Odos integration to RouterHouse

Odos ended its app and its APIs on 30 July 2026. If your product called the Odos API for swaps, this page maps that
flow onto RouterHouse. It describes API shapes only; it contains no Odos code, and RouterHouse is not affiliated with
Odos. Odos's own docs are offline, so treat your existing code as the authority for what you sent and received.

## Before you start: what is different

| | Odos (as integrations used it) | RouterHouse |
|---|---|---|
| Calls | two: a quote, then "assemble" with the quote's path id | two: `GET /v1/quote`, then `GET /v1/order` with the same parameters and the `taker` |
| Inputs and outputs | several input tokens to several output tokens in one path | one input token to one output token per order |
| Chains | many EVM chains | Base 8453, BNB Chain 56, Robinhood Chain 4663, Kinetiq Elysium 99901, Anubis 6714, Solana (see `GET /v1/chains`) |
| Slippage | a percent | basis points (`slippageBps`, 50 = 0.5 %), or `auto` |
| Approvals | approve the router yourself | the order answer lists the exact approval steps (`approvals[]`); send them, then ask again |
| Simulation | optional flag on assemble | every returned transaction was simulated from the taker first |
| Partner fee | referral code | `integratorFeeBps` (1..100) + `integrator` on Base, BNB Chain and Robinhood Chain, paid to you in the same transaction; not yet on Kinetiq Elysium and Anubis (`NOT_SUPPORTED_YET`) |
| Key | optional / enterprise key | none needed to start; a Gully RPC key (`X-API-Key`) raises the limits |

If you relied on multi-token paths ("swap these five tokens into one"), send one order per input token.
If you relied on a chain RouterHouse does not serve, RouterHouse cannot replace that part.

## Field map

| What you sent to the Odos quote | RouterHouse `/v1/quote` and `/v1/order` |
|---|---|
| chain id | `chainId` |
| input token address and amount (smallest unit) | `inputToken`, `amount` |
| output token address | `outputToken` |
| the user's address | `taker` (on `/v1/order` only; `recipient` if the output goes elsewhere) |
| slippage limit percent `p` | `slippageBps = p * 100` (at most 1000) |
| source allow / deny lists | `venues`, `excludeVenues` (names from `GET /v1/chains/{chainId}/venues`) |
| native coin placeholder | `0x0000000000000000000000000000000000000000` (the `0xEeee…EEeE` form is accepted too) |

| What you read from Odos | RouterHouse |
|---|---|
| output amount | `outAmount`; the least the user receives is `minOutAmount` |
| price impact | `priceImpactBps` |
| gas estimate | `gas.estimate` |
| the path id you passed to assemble | none: call `/v1/order` with the same parameters within the quote's life (`expiresAt`) |
| assembled transaction `to`, `data`, `value` | `transaction.to`, `transaction.data`, `transaction.value` (null while `approvals[]` is not empty) |
| path visualisation | `route` (the chosen venue and legs) and `venues[]` (every route that was compared) |

## The flow

1. `GET /v1/quote?chainId=…&inputToken=…&outputToken=…&amount=…` and show `outAmount`, `minOutAmount` and `venues[]`.
2. `GET /v1/order?…same…&taker=0xUser`. If `approvals[]` is not empty, have the user's wallet send them, then ask again.
3. Have the user's wallet sign and send `transaction`. RouterHouse never signs or sends.
4. `GET /v1/status/{tx}?chainId=…`, or register a webhook (`order.filled`, `order.failed`, `order.expired`).

Check `fairPrice.verdict` and `tradable` on the answer: when the route is far from an independent price, no
transaction is built (`422 FAIR_PRICE_REFUSED`). Errors are JSON `{ error: { code, message } }`; honour `Retry-After`
on `429` and `503`.

## Try it

```bash
curl 'https://api.routerhouse.xyz/v1/quote?chainId=8453&inputToken=0x0000000000000000000000000000000000000000&outputToken=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&amount=1000000000000000'
```

Starters for HTML, Next.js, Vite, Node, Python and Go: see [starters](./starters.md). Compare prices on your own pairs
before you switch traffic.

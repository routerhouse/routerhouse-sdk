# Quickstart: plain HTTP

No package needed. Every endpoint is a GET with CORS open to every origin.

1. A quote (no key needed to try; your Gully RPC key raises the limit to your plan):

```sh
curl -s "https://api.routerhouse.xyz/v1/quote?chainId=8453&inputToken=0x0000000000000000000000000000000000000000&outputToken=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&amount=10000000000000000"
```

The answer has `outAmount`, `minOutAmount` (from `slippageBps`, `auto` by default), the `route`, the `routerFee`, and
`venues`: every route the router compared, best net output first, with the chosen one marked.

2. An order for a wallet:

```sh
curl -s "https://api.routerhouse.xyz/v1/order?chainId=8453&inputToken=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&outputToken=0x0000000000000000000000000000000000000000&amount=5000000&taker=0xYourWallet"
```

- If `approvals` is not empty, `transaction` is `null`: send each `approvals[].transaction` from the taker, wait for it,
  then ask `/v1/order` again.
- Otherwise sign and send `transaction` (`to`, `data`, `value`, `chainId`) from the taker. RouterHouse never signs.

3. Follow it: `GET /v1/status/<tx hash>?chainId=8453` answers `pending`, `success`, `reverted` or `not_found`.

Chains: Base 8453, BNB Chain 56, Robinhood Chain 4663, Kinetiq Elysium 99901, Anubis 6714 (Gully Core pools only) and Solana (`chainId=solana`, mints instead of addresses).
Routes at outside venues pass through the GullyCoreFillRouter contract (see [Fees](https://docs.routerhouse.xyz/fees/)).
Integrator fees (your app's fee, paid to you in the same transaction): on Base, BNB Chain and Robinhood Chain add
`integratorFeeBps` (1..100) and `integrator` (your 0x address) to `/v1/quote` and `/v1/order`; the answer's `platformFee`
shows `bps`, `amount`, `token` and `recipient`. On Solana: `platformFeeBps` + `feeAccount`. `GET /v1/chains` says where
it is open (`integratorFees.open`); on Kinetiq Elysium and Anubis it is not open yet (422 `NOT_SUPPORTED_YET`).

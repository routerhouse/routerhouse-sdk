# Changelog: @routerhouse/sdk

## Unreleased (next version)

- `src/contracts.generated.ts`: RouterHouse's own contracts per chain (router v2, executor, Rewards; deployed 2026-12-11 on
  Robinhood, Kinetiq Elysium, Base, BNB Chain, Arbitrum One, Ethereum), generated from the deploy index by
  `tools/gen-contracts.mjs`. Exported (`ROUTERHOUSE_CONTRACTS`, `routerHouseContracts(chainId)`) with the next version bump:
  exporting it now would change the 0.2.0 hosted bytes that are already pinned.

## 0.2.0 (first upload to npm; 0.1.0 was never published)

- A client method for every path of the live API (34 operations): `tokenFacts`, `prices`, `portfolio`,
  `tokenChecks`, `walletSwaps`, `leaderboard`, `alerts.*`, `follows.*` join quotes, orders, stocks, status,
  public figures, order tracking and webhooks. `tools/spec.test.mjs` fails when the live spec has a path, parameter,
  field or error code the SDK lacks.
- Stocks: `tradable` and `risk` as the live API answers them (stock orders open where the API says so).
- **Not open yet** (built, typed, each call ends in `RouterHouseError` code `NOT_OPEN_YET`): signed limit orders and DCA
  (`SignedOrders`), cross-chain orders (`rh.xchain`), the EVM integrator fee (`integratorFeeBps`), Solana
  `closeInputAccount`. See the README section "Not open yet".

## 0.1.0 (never published)

First release. See the package README and https://docs.routerhouse.xyz.

- Talks to the RouterHouse Order API v1 (https://api.routerhouse.xyz/openapi.json).
- The chain list comes from the API at runtime (`GET /v1/chains`); a built-in list is used only when the API cannot be reached.
- Stocks: `stocks()` and `stockQuote()` (quotes only).
- Never signs: every transaction goes to the user's own wallet.
- Cross-chain orders (`rh.xchain`, `executeXchainOrder`, `waitForXchain`, `checkXchainOrder`): opens when RouterHouse switches cross-chain on; until then the API answers 404.
- Shows the fair-price verdict and safety checks of every quote; nothing is signed for a route marked not tradable.
- `executeOrder`: approvals are for the exact input amount, a Permit2 allowance ends within 1 hour, and the swap and every
  approval must be for the contract the route names; anything else is refused before the wallet is asked.
- Integrator fees are not supported yet (the API answers NOT_SUPPORTED_YET).

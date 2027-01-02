# Changelog: @routerhouse/sdk

## 0.4.7

The first version after 0.4.5 on npm: 0.4.6 was only hosted on routerhouse.xyz, so this release also brings everything under 0.4.6.

- A Solana order can be signed for about 28 seconds. `executeSolanaOrder()` now checks that just before the wallet opens, by the time and by the block height, and rejects with `ORDER_EXPIRED` instead of handing over an order that can no longer land. It never asks for a new order on its own: show the new amounts first. When the height cannot be read it rejects with the API's own error and the wallet stays closed. An order that carries neither limit is refused with `UNSAFE_ORDER`.
- `executeSolanaOrder()` waits for what `onStep` returns. The wallet opens when that promise resolves. **A promise that rejects stops the swap, and the call rejects with the same error**; before, it was not waited for. Any other return value is ignored.
- `@routerhouse/sdk/solana`: `solanaHeight()` reads the block height Solana is at now (compare it with an order's `lastValidBlockHeight` before signing), and `solanaStatus()` tells when a sent swap can no longer land (`expired`) and what the wallet received.
- `SolanaOrderParams.simulate`: the order is run on the newest state without sending it; `SolanaOrder.simulation` has the result.
- `ROUTE_NOT_FOUND` (Solana) is a `NoRouteError`; `SOLANA_UNAVAILABLE`, `SOLANA_TOO_FAST` and `NO_ROUTE_NOW` are `UpstreamError` and retryable. They used to be plain `RouterHouseError`.
- `BUSY` now also comes for Solana when a search could not be finished. It carries `retryAfter`; `NoRouteError` is only raised when the search finished.
- Solana quotes and orders, types: `launchCoins` (a coin still on a launch curve, with the risk words to show), `simulation`, `venueAccounts`, `expiresAt`, `signWithinSeconds`. `TxStatus.status` can be `'expired'`; `received` and `finalizedBlockHeight`.
- `SolanaRouterFee` is the type of `gullyFee` on a Solana quote and order: `mode` can be `'hopMint'` (the fee is taken in a coin the route passes through, `mint` names it), and `recipient.owner` is the RouterHouse fee vault when the fee is charged. A variable typed `SolanaFee` that takes `quote.gullyFee` needs the new type. `platformFee` keeps `SolanaFee`.
- `Portfolio.partial` and `Portfolio.notRead`: when `partial` is true, `totalUsd` is not the whole wallet. Say so.
- Token data: `liquidity` is one named pool (`pool`, `venue`, `basis`), for safety limits; `liquidityAllPools` is the sum to show. `price` is typed, with `old` and `at` when it is the price of an old trade.
- `TokenMarket` on a search hit (`TokenSearchHit.market`): `canSell` is `boolean | null`. For a DEEP Curve coin, null means its own sell check has no result from the last day: treat it as "may not work" and show `warning`. `sellCheck { state, at }` carries the check.
- `LiquidityCheck`: `StockListItem.liquidityCheck`, `TokenSearchHit.liquidityCheck`, `StockList.liquidityChecked`. `state: 'no-liquidity'` means a $10 quote found no route or moved the price past the limit: show "No liquidity" and do not offer the token to buy.
- `Chain.liquidityCheck` and `Chain.liquidityText`: when the state is `'no-liquidity'`, no $10 pair routed on that chain at the last check. Show the sentence and do not present the chain as one to swap on. `status` and `ordersOpen` are unchanged.
- `SolanaQuote.tradable`, `tradableReason`, `tradableCode`, `market`: a Solana quote now says when an order would be refused, and why. Read `tradable` before showing the amount as a price to trade at. `stockUnread` on both quotes, `liquidityCheck` on token facts, `listReadAt` and `listAgeSeconds` on the stock list, `leftOutUnread` on candles.
- `KEY_STOPPED` is an `AuthError`: RouterHouse stopped this key.
- openapi.json and the Go and Python clients regenerated from the live API. Python arguments keep their place from now on: new ones go last. In `get_order`, `batch` is again before `ref`, as it was before 0.4.6.

## 0.4.6

- `quoteStream()` in its own entry `@routerhouse/sdk/quote-stream`: live quotes over `GET /v1/quote/stream`. The main bundle does not grow. `quoteQuery()` builds the same request for your own client.
- Two API error codes with their own classes: `ROUTER_PAUSED` and `STREAM_OFF`. Types: `Chain.ordersPaused`, `StockListItem.perpImplied`.
- openapi.json and the Go and Python clients regenerated from the live API.
- `tokenFacts(chainId, address, signal, true)` sends the API's `?partial=1` (EVM chains): the answer comes within about a second with the parts read so far, `pending` is true and `parts.<name>.state` says `not-read-yet` for a part still on its way.
- Types for what the API now sends: `parts`, `pending`, `fullyDiluted`, `totalSupply`, `supplyWithoutBurned`, `supplyBlock` and a typed `marketCap` on coin facts; `priceRule`, `priceThin`, `behind`, `newestTradeAt`, `complete` on the launchpad reads; `VenueList.orderPrograms`.
- New fields on Solana launchpad reads: `gaps` on trades and candles (times whose trades are not all read yet), and a typed `liquidity` on the token answer with `pools`, `poolsRead` and `readAt`.
- README and description: swaps on Kinetiq Elysium are paused, so it is not in the list of chains to swap on. Only quotes are on there. Ethereum is quotes only. Anubis is connected and has no pool yet, so it is off the list too.

## 0.4.5

- `referral` on `order()` and `executeOrder()`: your wallet (0x, or base58 on Solana) gets the referral share, 10 % of RouterHouse's own router fee. Sent on the order only: the quote, the fee and the transaction are the same without it. A value that is not a wallet of that chain is an error.
- README example reads `process.env.RAILHAUS_KEY` (it named the old `GULLY_RPC_KEY`). The SDK itself reads no environment variable.

## 0.4.4

- Types follow the live API: `Quote.tradableCode` (MARKET_CLOSED and the other order refusal codes) and `Quote.market`, `FairPrice.referenceSources` and `FairPrice.market`, `StockQuote.referenceSources`, `ReferenceSide.sourceName`, `feedId`, `roundId` and `ageSec`, and the new `ReferenceSource`, `MarketClosed` and `TradableCode` types ("Fair price by Cairn"). Additive only.
- openapi.json and the Go and Python clients regenerated from the live spec.

## 0.4.3

- Types and the SDK follow the live API (openapi.json = the live API), Ethereum fallback, the /extra entry; widget bundle 23,995 B. 0.4.2 was never published: this release carries its fixes (Railhaus key in the shipped skill, rpc.railhaus.xyz, domain gate).

## 0.4.2

- Follows the live API (openapi.json refreshed). New entry point `@routerhouse/sdk/extra` (kept out of the core bundle; each function takes your `RouterHouse` client): `newTokens()`, `tokenSources()`, `checkLaunchpad()`, `requestLaunchpad()`, and the bridge reads `bridge()`, `bridgeQuote()`, `bridgeOrder()` (unsigned), `bridgeOrderStatus()`; types `LaunchpadCheck`, `LaunchpadRequestBody`, `LaunchpadRequestReceipt`, `LaunchpadCoverageState`, `BridgeParams`, `Chain.ordersOpen`; error code `VENUE_UNAVAILABLE` (UpstreamError). Ethereum (1) in the fallback chain list. Python and Go clients and the collections are regenerated.
- Links and names checked by the domain gate before every pack: the MCP default RPC template is rpc.railhaus.xyz (the same Railhaus service), the shipped agent skill says Railhaus key, no old product names.

## 0.4.1

- Version in step with @routerhouse/widget 0.4.1. Docs and comments: keys are Railhaus keys (https://app.railhaus.xyz/dashboard/keys), formerly Gully RPC keys; no retired-chain examples. No API change.

## 0.4.0

- Version in step with @routerhouse/widget 0.4.0 (the token box).
- Types follow the live API (additive, nothing removed): `Chain.pausedVenues` and `Chain.venuesWithoutPools` (counts not included in `venues`); `Venue.status` also `paused` and `no-pools`, with `statusWords`, `paused`, `pauseReason`, `pausedSince`. A paused venue takes no quote or order. The Python and Go clients and the OpenAPI copy are regenerated; new `stockPerpImplied(ticker)` for `GET /v1/stocks/{ticker}/perp-implied` (Cairn perp-implied price, last 24 h, beta).

## 0.3.0

- **EVM integrator fees are open** on Base (8453), BNB Chain (56) and Robinhood Chain (4663): `integratorFeeBps`
  (1..100) + `integrator` (your 0x address) on `quote()` and `order()`. The fee is taken from the input with the router
  fee and paid to you in the same transaction; the quote's `platformFee` shows `bps`, `amount`, `token` and `recipient`.
  `chains()` says where it is open (`Chain.integratorFees.open`, cap `integratorFees.maxBps`). The fee fields are no
  longer marked `@experimental`.
- On a chain where it is not open yet (Kinetiq Elysium 99901, Anubis 6714) the API's 422 `NOT_SUPPORTED_YET` still
  becomes `NOT_OPEN_YET` (feature `evmIntegratorFee`), now worded "Integrator fees are not open on this chain
  yet (open: Base, BNB Chain, Robinhood Chain)", with the API's own message (it names the chain) after it.
- Shorter texts, same meaning, so the widget script keeps its 24 kB budget: `NOT_OPEN_YET` for signed orders and
  cross-chain, the missing-WebSocket and https-only key errors, the taker = recipient refusal and `PRICE_MOVED`.
- README, agent skill (gully-agent-skills a5efd7e) and `features.json`: the EVM integrator fee moves to works today for
  the three chains; Kinetiq Elysium and Anubis stay under "Not open yet".

## 0.2.1

- README: install and MCP lines say the packages are on npm (no "soon"); the npm button shows the published version. The `SolanaOrder.hopAccounts` type (live API since 2026-12-13).

## 0.2.0 (first upload to npm; 0.1.0 was never published)

- **Typed errors**: every answer is an instance of its kind (`RateLimitedError`, `BusyError`, `AuthError`,
  `BadRequestError`, `NoRouteError`, `PriceRefusedError`, `StockClosedError`, `InsufficientBalanceError`,
  `InsufficientGasError`, `NotFoundError`, `UpstreamError`, `NetworkError`, `NotOpenYetError`, `RefusedBySdkError`,
  `PaymentRequiredError`), all still `RouterHouseError` with the API's `code`. `ERROR_CLASSES` maps every code the live
  spec names; a test fails when the spec names a code without a class.
- **Retries**: reads retry on 429 / 503 / network errors / timeouts, waiting the API's `Retry-After` (seconds or an
  HTTP date), else 0.5 s, 1 s, 2 s... with jitter; a POST / PATCH / DELETE only after 429 `RATE_LIMITED` (refused at the
  limiter, so it cannot have taken effect). `onRetry` option; every call takes an `AbortSignal` that also stops the wait.
- **`verifyWebhook(rawBody, header, secret, { toleranceSec })`**: same check as `verifyWebhookSignature`, takes the raw
  bytes or text, accepts several `v1=` values (secret rotation), constant-time compare. Shared test vectors in
  `tools/fixtures/webhook-vectors.json` (also used by the Python and Go clients).
- **Wallet adapters** on their own subpaths (nothing imported unless used; optional peer dependencies):
  `@routerhouse/sdk/viem` (`viemSender`, `executeOrderWithViem`: a viem WalletClient, also the one wagmi's
  `getWalletClient` returns), `@routerhouse/sdk/ethers` (`ethersSender`, `executeOrderWithEthers`: an ethers v6 Signer),
  `@routerhouse/sdk/solana` (`executeSolanaOrder`: a Wallet Standard wallet signs and sends the Solana transaction).
- **Order issues**: `Order.issues` / `SolanaOrder.issues` (`balance`, `gas`: token, have, need), `orderIssues()`,
  `assertNoIssues()`; `executeOrder` and `executeSolanaOrder` stop with `InsufficientBalanceError` /
  `InsufficientGasError` before any wallet prompt. `checkFunds: false` skips the API's check.
- **Token search**: `searchTokens(chainId, q, { limit, depth })` (GET /v1/tokens/search, every chain incl. Solana) and
  `solanaTokenFacts(mint)` (GET /v1/tokens/solana/{mint}).
- **Exact output** (EVM): `amountOut` / `swapMode: 'ExactOut'` on quote() and order(); `Quote.exactOut`.
- **Recipients** (EVM): `recipients` on order(): up to 50 payouts in one wallet batch (`Order.recipients`,
  `payoutTotal`, `takerKeepsAtLeast`).
- **Order stream**: `orderStream({ subscribe, onEvent, onError, onClose })` over wss://api.routerhouse.xyz/v1/stream
  (API key, sent as the first message). New error codes `TOO_MANY_STREAMS`, `EXACT_OUT_NOT_REACHED`,
  `RECIPIENTS_EXCEED_MIN_OUT`, `NOT_SUPPORTED`.
- **Contracts table**: `ROUTERHOUSE_CONTRACTS`, `routerHouseContracts(chainId)` (router v2, executor, Rewards on Robinhood,
  Kinetiq Elysium, Base, BNB Chain, Arbitrum One, Ethereum). Deployed does not mean routed: `chains()` says which fill
  router a chain uses today.
- `supports('tokenSearch' | 'orderIssues' | 'orderStream' | 'exactOut')` reads the live spec.
- Size budgets (`.size-limit.cjs`), tree-shaking and ESM / CommonJS checks of every export path in CI; API reference
  generated with TypeDoc (`npm run docs:api`).
- `deepMarkets()` (DEEP pools and open curves on Solana), `solanaTokenMark(mint)` (a DEEP token's logo URL) and
  `searchDocs(q)` (keyword search over the docs). `Chain.integratorFees` (`open`, `maxBps`). The EVM fee recipient is
  sent as the API's `?integrator` (`feeRecipient` still works).
- **Solana `closeInputAccount`** (sell all and reclaim the deposit) is open: sent as asked, the answer's `closeAccount`
  says whether the account was closed, or why not.
- A client method for every path of the live API (43 operations): `tokenFacts`, `prices`, `portfolio`,
  `tokenChecks`, `walletSwaps`, `leaderboard`, `alerts.*`, `follows.*`, `launchpadToken`, `launchpadTrades`, `launchpadCandles`, `launchpadCoverage` join quotes, orders, stocks, status,
  public figures, order tracking and webhooks. `tools/spec.test.mjs` fails when the live spec has a path, parameter,
  field or error code the SDK lacks.
- Stocks: `tradable` and `risk` as the live API answers them (stock orders open where the API says so).
- **Not open yet** (built, typed, each call ends in `RouterHouseError` code `NOT_OPEN_YET`): signed limit orders and DCA
  (`SignedOrders`), cross-chain orders (`rh.xchain`), the EVM integrator fee (`integratorFeeBps`). See the README
  section "Not open yet".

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
- Integrator fees were not open at this release (the API answered NOT_SUPPORTED_YET); they opened on Base, BNB Chain and Robinhood Chain on 2026-12-13.

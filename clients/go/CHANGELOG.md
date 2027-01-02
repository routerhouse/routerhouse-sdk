# Changelog: routerhouse (Go)

## Since SDK 0.4.5 (not tagged yet)

- **Breaking:** `GetTokenFacts` and `GetLaunchpadToken` take one more argument, because the API gained query parameters there:
  `GetTokenFacts(ctx, chainId, address, TokenFactsParams{})` and `GetLaunchpadToken(ctx, chain, address, LaunchpadTokenParams{})`.
  The empty struct asks for what the call asked for before.
- `ROUTE_NOT_FOUND` (Solana) is `ErrNoRoute`; `SOLANA_UNAVAILABLE`, `SOLANA_TOO_FAST` and `NO_ROUTE_NOW` are `ErrUpstream`.

## 0.2.0 (tag clients/go/v0.2.0 not pushed yet)

- `VerifyWebhook(rawBody, header, secret, WebhookOptions{Tolerance, Now})` and `ParseWebhook`: the RouterHouse-Signature
  check (HMAC-SHA256 of `"<t>.<raw body>"`, `hmac.Equal`, timestamp window). Shared test vectors with the TypeScript and
  Python clients.
- Error kinds for `errors.Is`: `ErrRateLimited`, `ErrBusy`, `ErrAuth`, `ErrBadRequest`, `ErrNoRoute`, `ErrPriceRefused`,
  `ErrStockClosed`, `ErrInsufficientBalance`, `ErrInsufficientGas`, `ErrNotFound`, `ErrUpstream`, `ErrNetwork`,
  `ErrNotOpenYet`, `ErrPaymentRequired` (`ErrorKinds` maps every code the API names).
- Retries: `Client.Retries` (2 with `New`), `MaxRetryDelay`, `OnRetry`. Reads retry after 429 / 503 / network errors /
  timeouts, waiting `Retry-After`; writes only after 429 `RATE_LIMITED`. The context cancels the request and every wait.
- `OrderIssues(raw)` / `CheckOrderIssues(raw)` for the `issues` an order may carry (balance, gas).
- `SearchTokens(ctx, chainID, q, limit)`: NOT OPEN YET, returns an `*Error` with code `NOT_OPEN_YET` until the API serves
  GET /v1/tokens/search.

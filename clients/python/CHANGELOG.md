# Changelog: routerhouse (Python)

## 0.2.0 (not on PyPI yet)

- README: integrator fees are open on Solana and on Base, BNB Chain and Robinhood Chain (`platformFeeBps` 1..100 +
  `integrator`); Kinetiq Elysium and Anubis are not open yet (2026-12-13).
- `verify_webhook(raw_body, header, secret, tolerance_sec=300)` and `parse_webhook(...)`: the RouterHouse-Signature
  check (HMAC-SHA256 of `"<t>.<raw body>"`, `hmac.compare_digest`, timestamp window). Shared test vectors with the
  TypeScript and Go clients.
- Typed errors: `RateLimitedError`, `BusyError`, `AuthError`, `BadRequestError`, `NoRouteError`, `PriceRefusedError`,
  `StockClosedError`, `InsufficientBalanceError`, `InsufficientGasError`, `NotFoundError`, `UpstreamError`,
  `NetworkError`, `NotOpenYetError`, `PaymentRequiredError`, all `RouterHouseError` (`ERROR_CLASSES`, `error_for`).
- Retries: `RouterHouse(retries=2, max_retry_delay=10.0, on_retry=None)`. Reads retry after 429 / 503 / network errors,
  waiting `Retry-After`; writes only after 429 `RATE_LIMITED`. Timeouts raise `NetworkError` code `TIMEOUT`.
- `order_issues(order)` / `assert_no_issues(order)` for the `issues` an order may carry (balance, gas).
- `search_tokens(chain_id, q, limit=None)`: NOT OPEN YET, raises `NotOpenYetError` until the API serves
  GET /v1/tokens/search.

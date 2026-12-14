# <routerhouse-token> WIP notes (2026-12-13, lane stopped to save tokens; no code yet, research only)

Findings
- Extend packages/widget (src/element.ts = swap box, src/kit/*, theme.ts tokens, token-icons.ts, marks.ts). SDK client has launchpadCandles/Trades, executeOrder, eip1193Sender, getChains.
- Candles: GET /v1/launchpad/tokens/{chain}/{address}/candles -> rows [unixSeconds, o, h, l, c, volUsd]; token header from /v1/launchpad/tokens/... or /v1/tokens/{chainId}/{address} (testToken, priceUsd/unpriced, logo, holders).
- EVM integrator fees are NOT open (SDK throws NOT_OPEN_YET). Send platformFeeBps+integrator only when chain.integratorFees.open === true (cap maxBps); otherwise show "not charged yet" and omit params.
- Referral code is app-level (dashboard, rh-...), no per-quote API param: carry it on the "open in RouterHouse app" link (?ref=) and in event detail only.
- Lightweight Charts (Apache-2.0, keep attribution) lazy via dynamic import; ship an ESM script with splitting (iife cannot lazy-load). Check API with Context7 first (v5: addSeries(CandlestickSeries)).
- Tests: pattern in packages/widget/test/browser.test.mjs (mock http server + fake EIP-6963 wallet; playwright-core resolves from C:/Users/Admin/node_modules). Size budgets in .size-limit.cjs. Home network blocks api.routerhouse.xyz: use tools/fixtures/demos-api.json.
- Wording "Coming soon: token component" lives in gully-ops (sites/routerhouse); search origin/main in a worktree (a git grep was still running). Keep "Soon" until owner publishes.
Next step: write src/token/{logic,element,chart,css}.ts, build entries, tests, docs/demo, shots to gully-protocol/design/routerhouse-token-component-2026-12-14/.

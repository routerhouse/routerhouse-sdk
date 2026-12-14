# Token box coverage

One row per feature. `built` rows must have a matching `data-feature` in `src/token/element.ts` (test: `test/token-coverage.test.mjs`). The number of Soon rows may only shrink.

Chart engine: TradingView Lightweight Charts 5.4.0, Apache-2.0 (LICENSE read in the package; attribution kept in the bundle). The Pro chart (KLineChart vs Lightweight Charts plugins) is Soon: not started.

| Id | Feature | Source | Terminal | Card | State |
|---|---|---|---|---|---|
| header-marks | Token header: token logo + chain mark | launchpad token: logo; kit chains | yes | yes | built |
| price-roll | Price in USD with roll animation, or "unpriced" | launchpad token: price.usd | yes | yes | built |
| change24h | 24 h change | launchpad token: change24hPct | yes | yes | built |
| mcap | Market cap | launchpad token: marketCap | yes | yes | built |
| liquidity | Liquidity and thin flag | launchpad token: liquidity | yes | yes | built |
| volume24h | 24 h volume and trade count | launchpad token: volume24h | yes | yes | built |
| holders | Holders | launchpad token: holders (API answers null today) | yes | yes | built: Hidden when the API answers null (large tokens); shown when it answers a count |
| top-holders | Top holders mini-list | (not in the API) | yes | - | Soon / API work: API work: no holders list route or field (needs holders.top[]: address, share) |
| test-token | "Test token" label | launchpad token: notes[] "Test token ..." / tokens facts testToken | yes | yes | built |
| candles | Candle chart | candles route | yes | yes | built |
| area | Area chart | candles route | yes | yes | built |
| ranges | Ranges 6 h / 12 h / 24 h (interval 15m); 1d and 7d use the 1h and 4h intervals | candles route: interval | yes | yes | built |
| volume-bars | Volume bars | candles route: volumeUsd | yes | - | built: Card: compact, no volume bars |
| crosshair | Crosshair tooltip (open, high, low, close, volume) | candles route | yes | yes | Soon / API work: Built in the design preview, not in the component yet |
| fullscreen | Fullscreen chart | - | yes | yes | Soon / API work: Built in the design preview, not in the component yet |
| venue-markers | Each trade lands on the chart as the official mark of the venue it filled at | trades route: venue, pool | yes | yes | built |
| route-strip | Route strip: path of the newest fill (quote token, venue pool, token) | trades route: venue, pool, quoteSymbol, side | yes | yes | built |
| pressure | Buy / sell pressure bar (by USD of recent trades) | trades route: side, usd | yes | yes | built |
| trades-tape | Live trades tape with tx links | trades route: explorerUrl, tx | yes | - | built: Card: collapsible strip of 5 |
| trades-strip | Collapsible trades strip | trades route | - | yes | Soon / API work: Built in the design preview, not in the component yet |
| trade-filters | Tape filters: all, buys, sells, over $100 | trades route | yes | - | built |
| toasts | Toasts for live trades | trades route | yes | yes | built |
| milestones | Milestone toasts: new range high, big buy | trades + candles | yes | yes | built |
| milestone-liq | Milestone toast: liquidity added | (not in the API) | yes | yes | Soon / API work: API work: no liquidity events feed (needs liquidity history or events) |
| live-poll | Live: trades every 8 s, candles and token every 30 s; replay only as labelled fallback | all three routes | yes | yes | built |
| curve-progress | Launch-curve progress bar and graduation state | launchpad token: curve (onCurve, progressPct, graduatesTo, text) | yes | yes | built: Shown only when curve.onCurve is true |
| markets | Markets list (pool, venue, quote, trades24h)  | launchpad token: markets[] | yes | - | Soon / API work: Built in the design preview, not in the component yet |
| safety | Safety checklist (compact, expands) | GET /v1/safety/{chain}/{token} | yes | yes | built |
| safety-solana | Safety checklist on Solana | safety route (EVM answers recorded; Solana answer not recorded) | yes | yes | Soon / API work: Shown when /v1/safety answers; the Solana answer was not recorded here |
| swap-box | Swap box (our swap widget, preset to the token) | @routerhouse/widget <routerhouse-swap> | yes | yes | built |
| fees-breakdown | Fees in plain words and USD: router fee, launchpad fee, referral | chains: routerFeeBps, gullyCorePoolFeeBps, integratorFees | yes | yes | Soon / API work: The swap box shows its own fee line; the USD breakdown is not in the component yet |
| integrator-fee | fee-bps + fee-recipient only where integratorFees.open; refused with a message elsewhere | chains: integratorFees | yes | yes | built |
| referral | Referral code carried on the app link and event detail | swap widget | yes | yes | built |
| slippage | Slippage (auto, price protection shown) | quote: slippageBps, slippageMode | yes | yes | built |
| exact-out | Exact output | (swap widget has none) | - | - | n/a: The 0.3.0 swap widget has no exact-output mode; not added here |
| wallet-connect | Wallet connect: EIP-6963, Gully Wallet first, phone wallets | swap widget | yes | yes | built |
| wallet-solana | Solana wallets | swap widget: opens the app on Solana | yes | yes | Soon / API work: The widget signs EVM only; Solana opens the RouterHouse app (same as the swap widget) |
| simulate | Simulation before the wallet prompt; plain review | quote: safety, fairPrice, tradable | yes | yes | built |
| approvals | Exact-amount approvals | executeOrder | yes | yes | built |
| fair-price | Fair-price guard (refuse blocks the button) | quote: fairPrice | yes | yes | built |
| stock-rules | Stock-token rules (tradable flag and reason) | quote: tradable, tradableReason | yes | yes | built |
| xchain | Cross-chain | features.json xchain (per route) | - | - | Soon / API work: Soon: 0 of 12 routes open until solver float is funded |
| errors | Error states: unknown token, no pool, API down, no price | routes: TOKEN_NOT_FOUND | yes | yes | built |
| loading | Loading skeletons | - | yes | yes | built |
| empty-anim | Animated empty states | - | yes | yes | built |
| share | Share: copies the token link page URL (X card) | app /t/{chain}/{address}/ | yes | yes | built: Link page ships in the gully-ops PR |
| copy-address | Copy address | - | yes | yes | built |
| alert | Price alert entry (opens app Alerts) | features.json alerts-portfolio-follow (app Alerts page not live yet) | yes | yes | Soon / API work: Soon: the app Alerts page is not live |
| language | Language switch (en, es, de) | - | yes | yes | Soon / API work: Built in the design preview, not in the component yet |
| theme | Light and dark, accent, radius, font, auto theme from host page | CSS variables | yes | yes | built |
| attribution | "Routed by RouterHouse" visible | - | yes | yes | built |
| creator | Creator | (not in the API) | yes | - | Soon / API work: API work: no creator field on the launchpad token |
| socials | Socials | (not in the API) | yes | - | Soon / API work: API work: no socials field |
| supply | Total supply | (not in the API; market cap only) | yes | - | Soon / API work: API work: supply is not returned (marketCap = price x supply, basis text only) |
| age | Token age | (launchBlock only) | yes | - | Soon / API work: API work: market.backfill.launchBlock is a block, not a date; needs launchedAt |
| pool-venue | Pool and venue of the main market | launchpad token: market | yes | yes | built |
| limit-dca | Limit orders and DCA from the box | features.json limit-orders-dca (soon) | - | - | Soon / API work: Soon: feature is not live |
| pro-engine | Pro chart engine: KLineChart (Apache-2.0) or Lightweight Charts (Apache-2.0); choice recorded in TOKEN-BOX-COVERAGE.md | licence files | yes | yes | Soon / API work: Not built in this pass: engine choice and licence check still to run |
| pro-fullscreen | Pro mode fullscreen overlay with left tool rail and top bar | - | yes | yes | Soon / API work: Not built yet |
| pro-intervals | Intervals from the smallest the candles route serves (1m) to 1d; larger ones aggregated from real smaller candles | candles route: interval 1m,5m,15m,1h,4h,1d (OpenAPI enum) | yes | yes | Soon / API work: Not built yet. The route serves all six intervals, so no API work |
| pro-types | Chart types: candles, hollow, Heikin Ashi, bars, line, area, baseline | - | yes | yes | Soon / API work: Not built yet |
| pro-scale | Log and percent scale; market cap / price toggle; USD / quote toggle | - | yes | yes | Soon / API work: Not built yet. Market cap = price x supply needs supply from the API (API work: supply) |
| pro-indicators | Indicators: MA, EMA, VWAP, Bollinger, RSI, MACD in stacked panes | computed from the candles | yes | yes | Soon / API work: Not built yet |
| pro-drawing | Drawing tools: trend line, horizontal line, ray, rectangle, Fibonacci, measure, text; undo; local save per token | - | yes | yes | Soon / API work: Not built yet |
| pro-fills | Own fills as markers when a wallet is connected | wallet swaps route /v1/wallets/{addr}/swaps | yes | yes | Soon / API work: Not built yet |
| pro-alert-line | Price alert line handing off to app Alerts | app Alerts (not live) | yes | yes | Soon / API work: Soon: app Alerts page is not live |
| pro-compare | Compare with another token or the chain coin | candles route for a second token | yes | - | Soon / API work: Not built yet |
| pro-shortcuts | Keyboard shortcuts, screenshot, layout saved locally | - | yes | yes | Soon / API work: Not built yet |
| liquidity-landscape | Three.js Liquidity landscape (3D surface of pool liquidity by price) | (not in the API) | yes | - | Soon / API work: API work: no liquidity-by-price (tick / bin depth) route; no surface is drawn without it. 2D depth chart fallback also needs it |
| unread-state | Honest state for a token on an unread launchpad curve ("not read yet" + Request it); swap stays usable | launchpad coverage route; coverage state field from the adapters lane (pending) | yes | yes | built: Detected from no markets + no candles until the API field exists (one function: marketState) |
| check-launchpad | Builder: "Check my launchpad" input | GET /v1/launchpad/check/{chain}/{address} (not live) | - | - | Soon / API work: Soon: shown disabled until the route is live |

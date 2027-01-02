# Token box coverage

One row per feature. `built` rows must have a matching `data-feature` in `src/token/{element,dom,pro}.ts` (test: `test/token-coverage.test.mjs`). The number of Soon rows may only shrink (now 20; 56 of 76 are built).

Chart engines
- Card, chart and swap layouts: TradingView Lightweight Charts 5.4.0, Apache-2.0 (LICENSE read in the package; attribution kept in the bundle), lazy chunk 60.5 kB gz (budget 64).
- Pro chart (Terminal by default, Card via "Open pro chart"): KLineChart 10.1.1, Apache-2.0 (package LICENSE and NOTICE read 2026-12-14; its NOTICE keeps the Lightweight Charts attribution, shipped in the chunk legal file), lazy chunk 71.9 kB gz (budget 76). Chosen over staying on Lightweight Charts 5 with our own plugins because: licence is the same Apache-2.0; Lightweight Charts has no drawing tools or indicators, so five drawing tools with touch editing, magnet and six indicators would be our own code (more than the 11 kB gz our wrapper costs); KLineChart ships segment, ray, horizontal line, rectangle and Fibonacci overlays with touch, MA / EMA / Bollinger / RSI / MACD / volume in panes, log and percent axes and a full style API for the kit tokens. We add VWAP, Heikin Ashi, baseline, measure, text and compare ourselves. Cost: +61 kB gz, paid only when the pro chart opens.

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
| crosshair | Crosshair with an open / high / low / close / volume / change legend | candles route | yes | yes | built: Pro chart: legend row follows the crosshair, long-press on a phone |
| fullscreen | Fullscreen chart | - | yes | yes | built: Pro chart: full screen button (native full screen; in place on browsers without it) |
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
| markets | Markets list (pool, venue, quote, trades24h)  | launchpad token: markets[] | yes | - | built: Pools read for this token with venue marks, quote, 24 h volume and trades; Card: folded |
| safety | Safety checklist (compact, expands) | GET /v1/safety/{chain}/{token} | yes | yes | built |
| safety-solana | Safety checklist on Solana | safety route (EVM answers recorded; Solana answer not recorded) | yes | yes | Soon / API work: Shown when /v1/safety answers; the Solana answer was not recorded here |
| swap-box | Swap box (our swap widget, preset to the token) | @routerhouse/widget <routerhouse-swap> | yes | yes | built |
| fees-breakdown | Fees in plain words and USD: router fee, launchpad fee, referral | chains: routerFeeBps, gullyCorePoolFeeBps, integratorFees | yes | yes | built: USD from the bought amount at the live token price (about), basis points from the quote amounts; router fee, app fee, referral code |
| integrator-fee | fee-bps + fee-recipient only where integratorFees.open; refused with a message elsewhere | chains: integratorFees | yes | yes | built |
| referral | Referral code carried on the app link and event detail | swap widget | yes | yes | built |
| slippage | Slippage (auto, price protection shown) | quote: slippageBps, slippageMode | yes | yes | built |
| exact-out | Exact output | (swap widget has none) | - | - | Soon / API work: The 0.3.0 swap widget has no exact-output mode; not added here |
| wallet-connect | Wallet connect: EIP-6963, Oriden Wallet first, phone wallets | swap widget | yes | yes | built |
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
| pro-engine | Pro chart engine: KLineChart 10.1.1 (Apache-2.0, NOTICE kept in the bundle), a lazy chunk | licence files | yes | yes | built: Chosen over Lightweight Charts 5 plus our own plugins: licence Apache-2.0 read in the package LICENSE and NOTICE; 71.8 kB gz chunk (limit 76); built-in drawing overlays (segment, ray, horizontal, rectangle, Fibonacci) with touch and magnet; built-in MA, EMA, BOLL, RSI, MACD, VOL in panes; log and percent axes; styles take the kit tokens. Our code adds VWAP, Heikin Ashi, baseline, measure, text, compare. Lightweight Charts stays for the Card chart (60 kB gz) |
| pro-fullscreen | Pro mode fullscreen overlay with left tool rail and top bar | - | yes | yes | built: Pro mode: left tool rail and top bar in the Blueprint kit; on a phone the rail is a bottom row |
| pro-intervals | Intervals 1m 5m 15m 1h 4h 1d (the six the candles route serves) | candles route: interval 1m,5m,15m,1h,4h,1d (OpenAPI enum) | yes | yes | built |
| pro-types | Chart types: candles, hollow, Heikin Ashi, bars, line, area, baseline | - | yes | yes | built: Heikin Ashi is computed from the real candles; baseline fills around the first visible close |
| pro-scale | Log and percent scale; market cap / price toggle | - | yes | yes | built: Market cap = price x today's supply (marketCap / price from the token answer); supply history is not in the API |
| pro-indicators | Indicators: MA, EMA, VWAP, Bollinger, RSI, MACD in stacked panes | computed from the candles | yes | yes | built: MA 20/50, EMA 12/26, VWAP (restarts each UTC day), Bollinger, volume, RSI 14, MACD in stacked panes |
| pro-drawing | Drawing tools: trend line, horizontal line, ray, rectangle, Fibonacci, measure, text; undo; local save per token | - | yes | yes | built: Saved in the browser per chain and token (localStorage); undo with Ctrl+Z; snap (magnet) toggle |
| pro-fills | Own fills as markers when a wallet is connected | wallet swaps route /v1/wallets/{addr}/swaps | yes | yes | Soon / API work: Not built yet |
| pro-alert-line | Price alert line handing off to app Alerts | app Alerts (not live) | yes | yes | Soon / API work: Soon: app Alerts page is not live |
| pro-compare | Compare with another token of the same chain (rebased to the same start) | candles route for a second token | yes | - | built: Chain-coin compare is API work: no coin price candles route |
| pro-shortcuts | Keyboard shortcuts; settings kept in the browser | - | yes | yes | built: Intervals 1-6, tools by letter, c chart type, l log, p percent, e full screen, Ctrl+Z undo |
| liquidity-landscape | Three.js Liquidity landscape (3D surface of pool liquidity by price) | (not in the API) | yes | - | Soon / API work: API work: no liquidity-by-price (tick / bin depth) route; no surface is drawn without it. 2D depth chart fallback also needs it |
| unread-state | Honest state for a token on an unread launchpad curve ("not read yet" + Request it); swap stays usable | launchpad coverage route; coverage state field from the adapters lane (pending) | yes | yes | built: Detected from no markets + no candles until the API field exists (one function: marketState) |
| check-launchpad | Builder: "Check my launchpad" input | GET /v1/launchpad/check/{chain}/{address} (not live) | - | - | Soon / API work: Soon: shown disabled until the route is live |
| info-popovers | Info popovers: the API's own explanation of each figure behind a small i button (no sentences in the layout) | launchpad token: price/marketCap/liquidity/volume24h text | yes | yes | built |
| screenshot | Save a picture of the chart (JPEG) | chart canvas | yes | yes | built |
| pro-undo | Undo and remove all drawings | local | yes | yes | built |
| pro-open | Open pro chart button on the Card (loads the pro chunk only then) | local | - | yes | built: Terminal mounts the pro chart by default |
| pro-quote | Price in the quote token (WETH, SOL) instead of USD | (not in the API) | yes | yes | Soon / API work: API work: the candles route answers priceIn usd only (needs a priceIn=quote option) |

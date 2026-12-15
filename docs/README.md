# RouterHouse developer docs (source for docs.routerhouse.xyz)

Markdown pages for the docs site. Sites lane: render each page as-is; the code blocks are tested shapes (see
`examples/live.mjs`). Facts every page keeps: free to integrate; keys are Gully RPC keys; every quote returns the venue
comparison; the fill router contract is described once, on the Fees page (docs.routerhouse.xyz/fees/); integrator fees are open on Solana, Base, BNB Chain and Robinhood Chain (Kinetiq Elysium and Anubis: not open yet); no test network; no "best price",
"cheapest" or "only router".

| Page | File |
|---|---|
| Quickstart: TypeScript SDK | `quickstart/sdk.md` |
| Quickstart: React hooks | `quickstart/react.md` |
| Quickstart: swap widget (+ configurator) | `quickstart/widget.md`, `widget-configurator.html` |
| Token box (chart + swap in one tag; Launchpad kit) | `quickstart/token-box.md` |
| Quickstart: CLI | `quickstart/cli.md` |
| Quickstart: React Native | `quickstart/react-native.md` |
| Quickstart: Python | `quickstart/python.md` |
| Quickstart: Go | `quickstart/go.md` |
| Quickstart: plain HTTP | `quickstart/http.md` |
| Swapping with the Gully Wallet (rules for sites) | `gully-wallet.md` |
| API reference (generated from the OpenAPI spec) | `api-reference.md` |
| Webhooks (design, not live) | `webhooks-design.md` |
| Hosted builds (no npm) | `distribution/hosted-builds.md` |
| Starters | `distribution/starters.md` |
| WordPress plugin | `distribution/wordpress.md` |
| Postman and Bruno collections | `distribution/collections.md` |
| Integration kits (wallets, comparers, bots, launchpads, portfolio apps) | `distribution/kits/` |
| MCP registry listing drafts | `distribution/mcp/` |
| Moving from Odos | `distribution/migrating-from-odos.md` |

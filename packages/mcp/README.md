<!-- rh:head (shared: edit tools/readmes.mjs, then node tools/readmes.mjs) -->
<p align="center">
  <a href="https://routerhouse.xyz"><img src="https://routerhouse.xyz/brand/npm/mcp.gif" width="960" alt="RouterHouse by Gully Core: @routerhouse/mcp. Quotes and unsigned orders for AI agents."></a>
</p>
<p align="center">
  <a href="https://www.npmjs.com/package/@routerhouse/mcp"><img alt="npm" src="https://img.shields.io/npm/v/%40routerhouse%2Fmcp?label=npm&color=FD7716"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-0F0E0B"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/gully-labs/routerhouse-sdk/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://status.routerhouse.xyz"><img alt="Status page" src="https://img.shields.io/badge/status-status.routerhouse.xyz-0F0E0B"></a>
</p>
<!-- /rh:head -->

# @routerhouse/mcp

The RouterHouse MCP server: swap quotes with the venue comparison, venues, transaction status and **unsigned** orders
for AI agents, on Base, BNB Chain, Robinhood Chain, Kinetiq Elysium, Anubis and Solana. It runs on your own computer.
It never signs, never sends and never takes a private key: every transaction it builds is for the user's own wallet.

<!-- rh:whats-new -->
**New in 0.2.0** (the first release on npm): released together with @routerhouse/sdk 0.2.0. Runs on your own
computer (`routerhouse mcp`); no hosted address is live. See the [changelog](CHANGELOG.md).
<!-- /rh:whats-new -->

## Quickstart (30 seconds)

Claude Code:

```sh
claude mcp add routerhouse -- npx -y routerhouse mcp
```

Other clients (Claude Desktop, Cursor, VS Code):

```json
{ "mcpServers": { "routerhouse": { "command": "npx", "args": ["-y", "routerhouse", "mcp"], "env": { "ROUTERHOUSE_API_KEY": "<optional>" } } } }
```

Or run it straight: `npx @routerhouse/mcp`. For a local HTTP endpoint: `npx routerhouse mcp --http` (Streamable HTTP at
`/mcp` on 127.0.0.1). Without a key the API's small per-IP limit applies; a Gully RPC key
(https://app.gullyrpc.xyz/dashboard/keys) in `ROUTERHOUSE_API_KEY` gives your plan's limits. No hosted address is live
yet.

## Tools

| Tool | What it does |
|---|---|
| `chains` | Chains served right now, venue counts, the router fee, the fill router |
| `venues` | Venues on a chain, how each is reached, and its public listing checks |
| `quote` | Exact-input quote: every route compared, ranked on `netOutAmount` (after that route's network fee), fair price, safety checks |
| `explain_route` | The chosen route in plain words (fixed templates, no model) |
| `build_order` | UNSIGNED transaction(s) for the taker's wallet, simulated from it; `batch: true` for smart accounts. Every call is checked: only RouterHouse router contracts, Permit2, or the input token's approve |
| `order_status` | Pending / success / reverted, and the order state with your key |
| `parse_order` | One plain-English swap order to a structured order with fixed rules; anything unclear is refused |

The route is always picked by the router's fixed rules, never by AI. Tool output is untrusted data. Nothing here is
financial advice. Docs for agents: https://docs.routerhouse.xyz/ai-agents/

<!-- rh:foot (shared: edit tools/readmes.mjs, then node tools/readmes.mjs) -->
## For AI agents

- Build **unsigned** orders only. The user's own wallet signs and sends. RouterHouse never signs, and nothing here holds a key.
- Never ask for, store or print a private key, seed phrase or wallet password.
- Before the user signs, show the minimum out, the router fee, the fair-price verdict and the safety checks. Never
  claim a route gives the top price: say it is the route RouterHouse chose from the venues it compared.
- A feature that is not open yet answers `NOT_OPEN_YET`. Report it; do not work around it.
- Agent skill: `npx skills add docs.routerhouse.xyz` (the same file is in the repo: [`skills/routerhouse`](https://github.com/routerhouse/routerhouse-sdk/tree/main/skills/routerhouse)).
- Rules for agents in this repo: [AGENTS.md](https://github.com/routerhouse/routerhouse-sdk/blob/main/AGENTS.md). Plain-text docs for models: https://docs.routerhouse.xyz/llms.txt
- MCP server on your own computer (stdio): `npx routerhouse mcp` ([`@routerhouse/mcp`](https://www.npmjs.com/package/@routerhouse/mcp)).

## Links

<p>
  <a href="https://routerhouse.xyz"><img src="https://routerhouse.xyz/kit/mark/mark-roofline-on-light.svg" height="16" alt=""> Website</a> ·
  <a href="https://docs.routerhouse.xyz/sdks/">Docs</a> ·
  <a href="https://docs.routerhouse.xyz/api-reference/">API reference</a> ·
  <a href="https://status.routerhouse.xyz">Status</a> ·
  <a href="https://x.com/RouterHouse"><img src="https://routerhouse.xyz/marks/social/x-black.png" height="14" alt=""> X</a> ·
  <a href="https://t.me/Router_House"><img src="https://routerhouse.xyz/marks/social/telegram.svg" height="14" alt=""> Telegram</a> ·
  <a href="https://t.me/routerhousebot"><img src="https://routerhouse.xyz/marks/social/telegram.svg" height="14" alt=""> Bot</a> ·
  <a href="https://github.com/routerhouse"><img src="https://routerhouse.xyz/marks/social/github-black.svg" height="14" alt=""> GitHub</a>
</p>

## Support and security

Questions: the [Telegram channel](https://t.me/Router_House) or a [GitHub issue](https://github.com/routerhouse/routerhouse-sdk/issues). Security problems:
write to team@gullylabs.xyz, not a public issue. Service health: https://status.routerhouse.xyz.

MIT. RouterHouse by Gully Core.
<!-- /rh:foot -->

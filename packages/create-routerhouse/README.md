<!-- rh:head (shared: edit tools/readmes.mjs, then node tools/readmes.mjs) -->
<p align="center">
  <a href="https://routerhouse.xyz"><img src="https://routerhouse.xyz/brand/npm/create-routerhouse.gif" width="960" alt="RouterHouse by Gully Core: create-routerhouse. Start a RouterHouse app in one command."></a>
</p>
<p align="center">
  <a href="https://www.npmjs.com/package/create-routerhouse"><img alt="npm" src="https://img.shields.io/npm/v/create-routerhouse?label=npm&color=FD7716"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-0F0E0B"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/gully-labs/routerhouse-sdk/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://status.routerhouse.xyz"><img alt="Status page" src="https://img.shields.io/badge/status-status.routerhouse.xyz-0F0E0B"></a>
</p>
<!-- /rh:head -->

# create-routerhouse

Start a RouterHouse app in one command: a quote script, a swap page, a backend, a bot or a Next.js app.

<!-- rh:whats-new -->
**New in 0.2.0** (the first release on npm): new projects ask `@routerhouse/sdk ^0.2.0` and widget `0.2`.
See the [changelog](CHANGELOG.md).
<!-- /rh:whats-new -->

## Quickstart (30 seconds)

```sh
npm create routerhouse@latest my-app
cd my-app
BUY=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 npm run quote   # USDC on Base
```

The default template quotes 0.001 ETH for the token in `BUY` on Base against the live API and prints every venue it
compared (`CHAIN`, `SELL`, `AMOUNT` in the smallest unit; see `.env.example`).

## Templates

```sh
npm create routerhouse@latest my-app                          # Node script that quotes a swap (no dependencies)
npm create routerhouse@latest my-app -- --template web        # a page with the <routerhouse-swap> widget
npm create routerhouse@latest my-app -- --template backend    # Node server: quote, order for your user's wallet, webhooks
npm create routerhouse@latest my-app -- --template nextjs     # Next.js page: widget + server quote route + webhook route
npm create routerhouse@latest my-app -- --template vite       # Vite page: widget + the routes compared (hosted builds, hash-checked)
npm create routerhouse@latest my-app -- --template bot        # Node price-watch bot (quotes only)
npm create routerhouse@latest my-app -- --template telegram   # Telegram bot: menu, chain picker, quotes, unsigned orders (never signs)
npm create routerhouse@latest my-app -- --template discord    # Discord bot: /quote and /venues with signed interactions (never signs)
npm create routerhouse@latest my-app -- --template python     # quote + webhook check, standard library
npm create routerhouse@latest my-app -- --template go         # quote + webhook check, standard library
```

`--chain <short name or id>` sets the chain of the node and web templates (any chain RouterHouse serves, read from the
API). A new project installs only published packages: until `@routerhouse/sdk` / `@routerhouse/widget` are on npm, the
node template uses plain fetch and the web and nextjs templates copy the widget file from app.routerhouse.xyz. The
backend, nextjs, vite, bot, telegram, discord, python and go templates are the repo's `examples/`. It never asks for a key: put a Gully RPC
key in `ROUTERHOUSE_API_KEY` if you have one. RouterHouse never signs.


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

<!-- rh:head (shared: edit tools/readmes.mjs, then node tools/readmes.mjs) -->
<p align="center">
  <a href="https://routerhouse.xyz"><img src="https://routerhouse.xyz/brand/npm/cli.gif" width="960" alt="RouterHouse by Gully Core: routerhouse. Quotes, venues and unsigned orders from your terminal."></a>
</p>
<p align="center">
  <a href="https://www.npmjs.com/package/routerhouse"><img alt="npm" src="https://img.shields.io/npm/v/routerhouse?label=npm&color=FD7716"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-0F0E0B"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/gully-labs/routerhouse-sdk/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://status.routerhouse.xyz"><img alt="Status page" src="https://img.shields.io/badge/status-status.routerhouse.xyz-0F0E0B"></a>
</p>
<!-- /rh:head -->

# routerhouse

The RouterHouse command line (commands `routerhouse` and `rh`): quotes with every venue compared, venues, status and
unsigned orders, from your terminal. It reads only: it never signs, sends or holds a private key.

<!-- rh:whats-new -->
**New in 0.2.0** (the first release on npm): a welcome screen with links on `routerhouse`, `init` and `doctor`,
every live API path through @routerhouse/sdk 0.2.0. See the [changelog](CHANGELOG.md).
<!-- /rh:whats-new -->

## Quickstart (30 seconds)

```sh
npx routerhouse quote --chain base --in ETH --out USDC --amount 0.01
```

No key is needed to try it. Run `npx routerhouse` with no command for the welcome screen and first steps.

## What you get

- `quote`: every venue compared, the chosen route, the fair-price verdict and the safety checks.
- `order --dry-run`: the unsigned transaction for your wallet to sign (approvals first when needed).
- `chains`, `venues`, `status`, `stocks`, `doctor`, `init`, `keys`.
- `--json` on every command (plain, no colour), exit codes for scripts.
- `mcp`: the RouterHouse MCP server for AI agents, on your computer (stdio).

## Commands

```sh
npm install -g routerhouse      # or npx routerhouse ...
npx routerhouse                 # mark, commands, docs link
npx routerhouse doctor
npx routerhouse chains
npx routerhouse venues --chain elysium
npx routerhouse quote --chain base --in ETH --out USDC --amount 0.01
npx routerhouse order --chain base --in USDC --out ETH --amount 5 --taker 0xYou --dry-run
npx routerhouse status --chain base --tx 0x...
npx routerhouse stocks list --chain robinhood          # tokenised stocks; whether stock orders are open
npx routerhouse stocks quote --chain robinhood --token NVDA --usd 100
npx routerhouse init --chain elysium
npx routerhouse keys set < key.txt   # Gully RPC key from stdin, never printed
```


Chains come from the API (`routerhouse chains`); `--chain` takes a short name (`base`, `bnb`, `robinhood`, `elysium`,
`anubis`, ...), a full name or an id, so a new chain works without a CLI update. `quote` prints the fair-price verdict and the safety checks under the venue comparison. `--json` on every command (plain, no colour, no hints). Key: `--api-key`, `ROUTERHOUSE_API_KEY`, `GULLY_RPC_KEY` or the
settings file. The CLI never signs, sends or holds a private key: `order` needs `--dry-run` and prints the unsigned
transaction. To sign from a terminal, use `gullycore router swap` (@gullylabs/core-cli). Outside venues pass through the
fill router contract (https://docs.routerhouse.xyz/fees/). Exit codes: 0 ok, 1 error, 2 usage, 75 try again later.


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

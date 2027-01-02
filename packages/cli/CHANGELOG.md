# Changelog: routerhouse

## 0.4.7

- Version follows `@routerhouse/sdk` 0.4.7. 0.4.6 was not published on npm: its changes below are part of this version.
- Solana: the price impact is printed. An order that loses 15 % or more needs `--accept-impact <percent>`.

## 0.4.6

- Version follows `@routerhouse/sdk` 0.4.6.
- `routerhouse chains` says `orders paused, quotes on` or `quotes only` where a chain takes no orders.
- README and help text name `@gullycore/cli` (it was `@gullylabs/core-cli`).

## 0.4.5

- The key from the environment: `ROUTERHOUSE_API_KEY`, then `RAILHAUS_KEY` (new). `GULLY_RPC_KEY`, the name from before Railhaus, is still read after it, so older setups keep working. Help and docs name `RAILHAUS_KEY`.

## 0.4.4

- `routerhouse --help` and `--version` open with the RouterHouse mark, the name, the version, the site and the docs on a colour terminal. On a pipe, with `NO_COLOR`, `--no-color` or `TERM=dumb` there is no mark and no colour code: `--version` prints the bare version as before, `--json` is unchanged. `--help` lists the site next to the docs.

## 0.4.3

- Types and the SDK follow the live API (openapi.json = the live API), Ethereum fallback, the /extra entry; widget bundle 23,995 B. 0.4.2 was never published: this release carries its fixes (Railhaus key in the shipped skill, rpc.railhaus.xyz, domain gate).

## 0.4.2

- Links and names checked by the domain gate before every pack: the MCP default RPC template is rpc.railhaus.xyz (the same Railhaus service), the shipped agent skill says Railhaus key, no old product names. No API change.

## 0.4.1

- Version in step with @routerhouse/sdk 0.4.1. Messages and docs: keys are Railhaus keys (https://app.railhaus.xyz/dashboard/keys), formerly Gully RPC keys.

## 0.4.0

- Version in step with @routerhouse/sdk 0.4.0 (token box release); no change in this package besides the dependency.

## 0.3.0

- Version in step with @routerhouse/sdk 0.3.0 (EVM integrator fees open on Base, BNB Chain and Robinhood Chain);
  no change in this package besides the dependency.

## 0.2.1

- README text only: the install and MCP lines say the packages are on npm (no "soon"); the npm button shows the published version.

## 0.2.0 (first upload to npm; 0.1.0 was never published)

- Released together with @routerhouse/sdk 0.2.0 (every live API path).
- `routerhouse orders ...` and `venue check` print "not open yet"; stock wording follows `tradable`.
- `routerhouse` with no command, `init` and `doctor` open with a welcome screen: the Roofline mark in kit colours (plain
  on NO_COLOR, pipes and `--no-color`; never with `--json`), what RouterHouse does, and links (website, docs, status, X,
  Telegram channel, bot, GitHub). `--help` stays a compact command list. The help no longer names a hosted MCP address
  (none is live).

## 0.1.0 (never published)

First release. See the package README and https://docs.routerhouse.xyz.

- Talks to the RouterHouse Order API v1 (https://api.routerhouse.xyz/openapi.json).
- The chain list comes from the API at runtime (`GET /v1/chains`); a built-in list is used only when the API cannot be reached.
- Never signs: every transaction goes to the user's own wallet.
- Shows the fair-price verdict and safety checks of every quote; nothing is signed for a route marked not tradable.
- Integrator fees were not open at this release (the API answered NOT_SUPPORTED_YET); they opened on Base, BNB Chain and Robinhood Chain on 2026-12-13.

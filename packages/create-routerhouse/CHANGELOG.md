# Changelog: create-routerhouse

## 0.4.8

- Version follows `@routerhouse/sdk` 0.4.8. No other change.

## 0.4.7

- Version follows `@routerhouse/sdk` 0.4.7. 0.4.6 was not published on npm: its changes below are part of this version.

## 0.4.6

- Version follows `@routerhouse/sdk` 0.4.6.
- README: the quickstart names `npm install`; the first template uses @routerhouse/sdk.

## 0.4.5

- Version in step with the other RouterHouse packages (0.4.5). No API change.

## 0.4.4

- `create-routerhouse --version` (new) prints `create-routerhouse <version> · <docs>`. `--help` and `--version` open with the RouterHouse mark, the name, the site and the docs on a colour terminal; no mark and no colour code on a pipe, with `NO_COLOR` or `TERM=dumb`.

## 0.4.3

- Types and the SDK follow the live API (openapi.json = the live API), Ethereum fallback, the /extra entry; widget bundle 23,995 B. 0.4.2 was never published: this release carries its fixes (Railhaus key in the shipped skill, rpc.railhaus.xyz, domain gate).

## 0.4.2

- Links and names checked by the domain gate before every pack: the MCP default RPC template is rpc.railhaus.xyz (the same Railhaus service), the shipped agent skill says Railhaus key, no old product names. No API change.

## 0.4.1

- Version in step with @routerhouse/sdk 0.4.1. Messages and docs: keys are Railhaus keys (https://app.railhaus.xyz/dashboard/keys), formerly Gully RPC keys.

## 0.4.0

- New projects depend on @routerhouse/sdk `^0.4.0` and load @routerhouse/widget `0.4` (the token box release); the vite template pins the 0.4.0 hosted files.

## 0.3.0

- New projects depend on @routerhouse/sdk `^0.3.0` and load @routerhouse/widget `0.3` (EVM integrator fees open on
  Base, BNB Chain and Robinhood Chain); the vite template pins the 0.3.0 hosted files.

## 0.2.1

- New projects install the published packages from npm: the node template depends on `@routerhouse/sdk ^0.2.0`, the web template loads `@routerhouse/widget@0.2` from unpkg (no copied widget file). README text follows npm (no "soon").

## 0.2.0 (first upload to npm; 0.1.0 was never published)

- Released together with @routerhouse/sdk 0.2.0 (every live API path).
- New projects ask `@routerhouse/sdk ^0.2.0` and widget `0.2` once those are on npm (`PUBLISHED`).

## 0.1.0 (never published)

First release. See the package README and https://docs.routerhouse.xyz.

- Templates: node, web, backend (quote, order, webhooks), nextjs, vite (hosted builds, hash-checked), bot (price watch), telegram, discord, python, go. New projects install only
  published packages (`PUBLISHED` in bin/create.mjs; the widget file is copied from app.routerhouse.xyz until it is on npm).

- Talks to the RouterHouse Order API v1 (https://api.routerhouse.xyz/openapi.json).
- The chain list comes from the API at runtime (`GET /v1/chains`); a built-in list is used only when the API cannot be reached.
- Never signs: every transaction goes to the user's own wallet.
- Shows the fair-price verdict and safety checks of every quote; nothing is signed for a route marked not tradable.
- Integrator fees were not open at this release (the API answered NOT_SUPPORTED_YET); they opened on Base, BNB Chain and Robinhood Chain on 2026-12-13.

# Changelog: @routerhouse/mcp

## 0.4.8

- `quote`, `explain_route` and `build_order`: when a token is a tokenised stock, its issuer and the countries where it is not offered are the first note, for the agent to tell the user. Solana quotes carry `tradable` and `tradableReason`.

## 0.4.7

- Version follows `@routerhouse/sdk` 0.4.7. 0.4.6 was not published on npm: its changes below are part of this version.

## 0.4.6

- Version follows `@routerhouse/sdk` 0.4.6. The README says where orders are open.

## 0.4.5

- The key from the environment: `ROUTERHOUSE_API_KEY`, then `RAILHAUS_KEY` (new). `GULLY_RPC_KEY`, the name from before Railhaus, is still read after it, so older setups keep working. Help names `RAILHAUS_KEY`.

## 0.4.4

- `routerhouse-mcp --version` (new) prints `routerhouse-mcp <version> · <docs>` and exits; before, it started the server. `--help` and `--version` open with the RouterHouse mark, the name, the site and the docs on a colour terminal; no mark and no colour code on a pipe, with `NO_COLOR` or `TERM=dumb`. Help stays on stderr.

## 0.4.3

- Types and the SDK follow the live API (openapi.json = the live API), Ethereum fallback, the /extra entry; widget bundle 23,995 B. 0.4.2 was never published: this release carries its fixes (Railhaus key in the shipped skill, rpc.railhaus.xyz, domain gate).

## 0.4.2

- Links and names checked by the domain gate before every pack: the MCP default RPC template is rpc.railhaus.xyz (the same Railhaus service), the shipped agent skill says Railhaus key, no old product names. No API change.

## 0.4.1

- Version in step with @routerhouse/sdk 0.4.1. Messages and docs: keys are Railhaus keys (https://app.railhaus.xyz/dashboard/keys), formerly Gully RPC keys.

## 0.4.0

- Version in step with @routerhouse/sdk 0.4.0 (token box release); no change in this package besides the dependency.
- For the official MCP Registry: `mcpName` (`xyz.routerhouse/mcp`) in package.json and a `server.json` that lists the
  npm package and the hosted server at `https://mcp.routerhouse.xyz/mcp`. No change to the tools.

## 0.3.0

- Version in step with @routerhouse/sdk 0.3.0 (EVM integrator fees open on Base, BNB Chain and Robinhood Chain);
  no change in this package besides the dependency.

## 0.2.1

- README text only: the install and MCP lines say the packages are on npm (no "soon"); the npm button shows the published version.

## 0.2.0 (first upload to npm; 0.1.0 was never published)

- Released together with @routerhouse/sdk 0.2.0 (every live API path).

## 0.1.0 (never published)

First release: tools chains, venues, quote, explain_route, build_order (unsigned), order_status, parse_order over
stdio (`routerhouse mcp`) and Streamable HTTP (`routerhouse mcp --http` on your own computer; the same server is hosted at https://mcp.routerhouse.xyz/mcp). The order parser moved
here from gully-mcp's RouterHouse tools.

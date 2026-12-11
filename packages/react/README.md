<!-- rh:head (shared: edit tools/readmes.mjs, then node tools/readmes.mjs) -->
<p align="center">
  <a href="https://routerhouse.xyz"><img src="https://routerhouse.xyz/brand/npm/react.gif" width="960" alt="RouterHouse by Gully Core: @routerhouse/react. React hooks for quotes and orders."></a>
</p>
<p align="center">
  <a href="https://www.npmjs.com/package/@routerhouse/react"><img alt="npm" src="https://img.shields.io/npm/v/%40routerhouse%2Freact?label=npm&color=FD7716"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-0F0E0B"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/gully-labs/routerhouse-sdk/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://status.routerhouse.xyz"><img alt="Status page" src="https://img.shields.io/badge/status-status.routerhouse.xyz-0F0E0B"></a>
</p>
<!-- /rh:head -->

# @routerhouse/react

React hooks for RouterHouse: live swap quotes with every venue compared, and orders for the user's own wallet.

<!-- rh:whats-new -->
**New in 0.2.0** (the first release on npm): built on @routerhouse/sdk 0.2.0, with its typed errors and retries.
See the [changelog](CHANGELOG.md).
<!-- /rh:whats-new -->

## Quickstart (30 seconds)

```sh
npm install @routerhouse/react @routerhouse/sdk react
```

```tsx
import { RouterHouseProvider, useQuote } from '@routerhouse/react';

const ETH = '0x0000000000000000000000000000000000000000';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'; // USDC on Base

function Price() {
  const { data: q, loading, error } = useQuote({ chainId: 8453, inputToken: ETH, outputToken: USDC, amount: 10n ** 16n });
  if (error) return <p>{error.message}</p>;
  if (loading || !q) return <p>Quoting…</p>;
  return <p>0.01 ETH ≈ {(Number(q.outAmount) / 1e6).toFixed(2)} USDC, {q.venues.length} venues compared</p>;
}

export default function App() {
  return <RouterHouseProvider><Price /></RouterHouseProvider>;
}
```

## What you get

- `useQuote`: a live quote (refreshes every 15 s, debounced input), with the venue comparison, fair price and checks.
- `useOrder`: approvals and the swap for the user's wallet to sign.
- `useChains`: every chain RouterHouse serves, from the API.
- ESM and CommonJS, with types. React 18 and 19.

## Guide

```tsx
import { RouterHouseProvider, useChains, useQuote, useOrder } from '@routerhouse/react';

<RouterHouseProvider options={{ apiKey: GULLY_RPC_KEY }}><Swap /></RouterHouseProvider>

function Swap() {
  const { data: chains } = useChains(); // every chain RouterHouse serves, from the API
  const { data: quote, loading, error } = useQuote({ chainId, inputToken, outputToken, amount });
  const { data: order } = useOrder(account ? { chainId, inputToken, outputToken, amount, taker: account } : null);
  // order.approvals first, then order.transaction: hand them to the user's wallet (or use executeOrder from the SDK)
}
```

`useQuote` refreshes every 15 s and debounces input (350 ms); pass `null` to pause. `useOrder` does not refresh by
itself. `useChains` reads `/v1/chains` (the SDK's built-in list only while the API cannot be reached).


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

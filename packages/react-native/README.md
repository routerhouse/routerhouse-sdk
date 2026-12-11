<!-- rh:head (shared: edit tools/readmes.mjs, then node tools/readmes.mjs) -->
<p align="center">
  <a href="https://routerhouse.xyz"><img src="https://routerhouse.xyz/brand/npm/react-native.gif" width="960" alt="RouterHouse by Gully Core: @routerhouse/react-native. The SDK plus a native swap sheet."></a>
</p>
<p align="center">
  <a href="https://www.npmjs.com/package/@routerhouse/react-native"><img alt="npm" src="https://img.shields.io/npm/v/%40routerhouse%2Freact-native?label=npm&color=FD7716"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-0F0E0B"></a>
  <a href="https://github.com/routerhouse/routerhouse-sdk/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/gully-labs/routerhouse-sdk/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://status.routerhouse.xyz"><img alt="Status page" src="https://img.shields.io/badge/status-status.routerhouse.xyz-0F0E0B"></a>
</p>
<!-- /rh:head -->

# @routerhouse/react-native

The RouterHouse SDK plus a native swap sheet for React Native apps (Modal, View, TextInput: no web view).

<!-- rh:whats-new -->
**New in 0.2.0** (the first release on npm): built on @routerhouse/sdk 0.2.0, with its typed errors and retries.
See the [changelog](CHANGELOG.md).
<!-- /rh:whats-new -->

## Quickstart

```sh
npm install @routerhouse/react-native
```

```tsx
import { SwapSheet } from '@routerhouse/react-native';
<SwapSheet visible={open} onClose={() => setOpen(false)} chainId={8453} taker={account} sender={walletSender} theme="dark" />
```

`sender` is a `TransactionSender` (`sendTransaction({ to, data, value, chainId, account })`) backed by the user's wallet
(WalletConnect, a wallet SDK, the Gully Wallet); the sheet never signs. Chain names come from the API (`/v1/chains`), so a
chain RouterHouse adds works without an app update. Type-checked and unit-tested; not yet run inside a React Native app.


## What you get

- `SwapSheet`: pick tokens, see the quote with every venue compared, confirm in the user's wallet.
- Everything in `@routerhouse/sdk` (quotes, orders, status, typed errors), re-exported.
- Chains read from the API at runtime.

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

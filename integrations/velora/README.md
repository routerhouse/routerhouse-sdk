# Velora (ex ParaSwap): Gully Core as a liquidity source (prepared, NOT submitted)

| | |
|---|---|
| What we gain | Velora's router, and wallets that use it, can route into Gully Core pools on Base and BNB Chain |
| Intake | A pull request to `master` of https://github.com/VeloraDEX/paraswap-dex-lib (README: `pnpm init-integration <dex-name>`, fill `src/dex/<name>`, add it to `Dexes` in `src/dex/index.ts`, `pnpm test-integration`, PR that explains pricing and addresses) |
| They need | A TypeScript DEX module with event-based pricing and passing tests. Their repo has `src/dex/pancakeswap-infinity` (CL pools), so Gully Core is one more key in that module's config |
| Licence of their repo | GPL-3.0 (read from the GitHub licence API 2026-12-12). Gully Core is GPL-2.0-or-later, so a contribution is compatible |
| Our chains | Their `Network` enum has Base 8453 and BSC 56. It has **no Robinhood Chain and no Kinetiq Elysium** |
| Stated minimum | None in the README. In code: the PancakeSwap Infinity module only lists pools with `totalValueLockedUSD` of `POOL_MIN_TVL_USD = 10_000` or more |
| Do we qualify today | **No.** 0 pools ([fact sheet](../gully-core-source/README.md)), and their module finds pools through a subgraph on The Graph, which Gully Core does not have |
| Read | 2026-12-12 |

## What is ready

[`config.gully-core.ts`](config.gully-core.ts): the config entry in the shape of their `PancakeSwapInfinityConfig`
(`clPoolManager`, `router`, `subgraphURL`). `subgraphURL` is empty: see the gap below.

## Gaps to close before a PR can pass their tests

1. **Liquidity:** a pool of $10,000 or more on Base or BNB Chain (their integration and e2e tests swap through a real pool).
2. **Pool discovery:** their module asks a subgraph for the top pools of a token. Either publish a Gully Core subgraph
   with the PancakeSwap Infinity schema (`pools`, `totalValueLockedUSD`, `token0`, `token1`), or propose a small change
   that reads pools from `Initialize` logs. The first is less work for them.
3. Bin pools are not in their module; CL only.

## PR text (use when the gaps are closed)

> **Add Gully Core (PancakeSwap Infinity fork) on Base and BSC**
>
> Gully Core uses PancakeSwap Infinity's core contracts with unchanged CL pool math, at its own addresses. This PR adds
> a `GullyCore` key to `PancakeSwapInfinityConfig`; no pricing logic changes.
> - CLPoolManager `0x6D0721230b6beD4bc9eeb65E200B6f90c2C9aEE6` (Base and BSC), source verified on Sourcify
> - Universal Router: Base `0xf3Db66192Eb693E7Aa579B318FA7629fd258c81D`, BSC `0x142aEaf5f2c7Fd0A1d562a75A977d15a06523673`
> - Subgraph: <id>
> - Differences from PancakeSwap's deployment: protocol fee of 0.30% on outside builders' pools (read from the pool
>   like any Infinity pool); launch pools carry a launch-guard hook and are left out by the existing hook filter.
> - Tests: `pnpm test-integration GullyCore` output pasted below.

## Owner checklist

1. Decide whether to publish a Gully Core subgraph (new work; goes on the "next" list).
2. Seed or wait for a $10,000 pool on Base or BNB Chain.
3. Then the SDK lane opens the PR from the routerhouse GitHub org; you review the PR text first.

# KyberSwap: Gully Core as a liquidity source (prepared, NOT submitted)

| | |
|---|---|
| What we gain | KyberSwap's router (and every app and wallet that uses it) can route into Gully Core pools |
| Intake | A pull request to https://github.com/KyberNetwork/kyberswap-dex-lib ("creating pull requests to this repository"), or a proposal in `#business-outreach` on their Discord (discord.gg/kyberswap, FAQ https://docs.kyberswap.com/getting-started/quickstart/faq) |
| They need | Go code: a pools-list updater, a pool tracker and a pool simulator. Their repo already has `pkg/liquidity-source/pancake/infinity/cl` and `.../bin`, so a fork is a config entry, not new math |
| Our chains | Base 8453, BNB 56 and Robinhood 4663 are on their list; "Elysium (99901, provisional)" (https://docs.kyberswap.com/getting-started/supported-exchanges-and-networks.md) |
| Stated minimum | None |
| Do we qualify today | **No: Gully Core has 0 pools** ([fact sheet](../gully-core-source/README.md)) |
| Read | 2026-12-12 |

## Licence warning

`kyberswap-dex-lib` has **no licence file** (GitHub reports `license: null`, read 2026-12-12). Do not copy code out of
it, and ask Kyber under which terms a contribution sits before any code of ours goes in. A config entry carries no
code of ours, which is why this package holds config only.

## What is ready

[`config.gully-core.json`](config.gully-core.json): the values their PancakeSwap Infinity CL config struct takes
(`ChainID`, `DexID`, `UniversalRouterAddress`, `Permit2Address`, `Multicall3Address`, `VaultAddress`,
`CLPoolManagerAddress`; field names read from `pkg/liquidity-source/pancake/infinity/cl/config.go` on 2026-12-12).
Their config can read pools through a lens contract instead of a subgraph (`UseLens`); Gully Core has no subgraph, so
ask for that mode.

## Message to send (Discord `#business-outreach`), once a pool exists

> Hi, we run Gully Core, a DEX built from PancakeSwap Infinity's core contracts (Vault, CLPoolManager,
> BinPoolManager, unchanged pool math), live on Base, BNB Chain, Robinhood Chain and Kinetiq Elysium. You already
> support PancakeSwap Infinity CL and Bin in kyberswap-dex-lib, so adding Gully Core should be a config entry: the
> addresses are at https://github.com/routerhouse/routerhouse-sdk/blob/main/integrations/kyberswap/config.gully-core.json
> and every contract is source-verified on Sourcify. We have no subgraph; your lens mode would fit. Two things differ
> from PancakeSwap's deployment: a 0.30% protocol fee on outside builders' pools, and a launch-guard hook on launch
> pools. Current pools and liquidity: <paste the output of facts/collect.mjs>. Would you take a config PR from us, and
> under which licence terms do contributions to kyberswap-dex-lib sit?

## Owner checklist

1. Wait until at least one Gully Core pool per chain holds real liquidity (see the fact sheet).
2. Run `node integrations/facts/collect.mjs`, paste the numbers into the message, send it from the Gully Core account.
3. If Kyber says yes and names the licence, tell the SDK lane to open the config PR.

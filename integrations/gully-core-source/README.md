# Gully Core as a liquidity source: the shared fact sheet

Every "list our DEX" package in this folder (KyberSwap, Velora, 0x, LI.FI, GeckoTerminal, CoinGecko, DEX Screener)
quotes this page. Numbers that change are not written here: run `node integrations/facts/collect.mjs` on the day you
submit and paste its output.

## What it is

Gully Core is a DEX built from PancakeSwap Infinity's core contracts (a fork, GPL-2.0-or-later): one `Vault` that holds
the tokens, a `CLPoolManager` (concentrated liquidity) and a `BinPoolManager` (liquidity bins). Pools are keyed by a
`PoolKey` and may carry a hook, as in PancakeSwap Infinity. Source: https://github.com/gully-labs/gully-core.
Every contract is source-verified on Sourcify (links in https://gullycore.xyz/manifest.json).

An integration that already reads PancakeSwap Infinity CL or Bin pools needs new addresses, not new pool math.
What differs from PancakeSwap's own deployment:

- The addresses (below), and no PancakeSwap subgraph: Gully Core has its own indexer API
  (`https://app.gullycore.xyz/v1/chains/<chainId>/pools`), not a subgraph on The Graph.
- The protocol fee: outside builders' pools pay Gully 0.30% of every trade through the protocol fee controller
  (cap 0.40%). It is read from the pool's `protocolFee` like any Infinity pool.
- Launch pools carry Gully Core's launch-guard hook (a time-limited, decaying extra fee after a coin opens). A pool
  simulator must read the hook's fee or skip hooked pools.

## Addresses (the same core addresses on every chain)

| Contract | Address |
|---|---|
| Vault | `0x90c882D9C307c2bF7E961bC279b0929f92997dD4` |
| CLPoolManager | `0x6D0721230b6beD4bc9eeb65E200B6f90c2C9aEE6` |
| BinPoolManager | `0x4255B0B14F3dd4e2350954Da78707E3fA6c94E2B` |
| CLQuoter | `0xAFFd2FcE14990C624aDf076C479a098Fa37b35eb` |
| BinQuoter | `0x4206Bb61C793027EcfB2d56e91Be78a5ba3b0BDB` |

| Chain | Chain id | Universal Router | Explorer |
|---|---|---|---|
| Base | 8453 | `0xf3Db66192Eb693E7Aa579B318FA7629fd258c81D` | https://basescan.org |
| BNB Chain | 56 | `0x142aEaf5f2c7Fd0A1d562a75A977d15a06523673` | https://bscscan.com |
| Robinhood Chain | 4663 | `0xFaa8dde77A6EE0c654078f5490aFA19e86e2712b` | https://robinhoodchain.blockscout.com |
| Kinetiq Elysium | 99901 | `0x202965D0Bd6735050bE2A6EfDB9b9F04f4Df2B90` | https://elysium.kinetiq.xyz/explorer |

Permit2 is the canonical `0x000000000022D473030F116dDEE9F6B43aC78BA3`. Position managers and the mixed quoter are in
[`../facts/gully-core.json`](../facts/gully-core.json). Deployed 2026-11-08; owner of every contract = the chain's
2-of-3 Safe.

## Do we qualify today? No.

Read 2026-12-12 02:52 UTC from the Gully Core indexer: **0 pools on Base, BNB Chain, Robinhood Chain and Kinetiq
Elysium.** The contracts are deployed and wired (checked on chain by `facts/facts.test.mjs` with `LIVE=1`), but there
is nothing for another router to route into, so:

- do not send a liquidity-source request yet; every target either says low-liquidity DEXes are not listed or ranks
  requests on liquidity;
- first target: at least one pool per chain holding **$10,000 or more** (Velora's PancakeSwap Infinity module skips
  pools under `POOL_MIN_TVL_USD = 10_000`; other targets publish no number) and daily trades for two weeks;
- Gully's own additions to the fork (launch kit, hooks, fee controller) have had no outside audit. Answer audit
  questions with exactly that, and with "the core is PancakeSwap Infinity's audited core" only for the unchanged core.

## Solana

Gully Core's Solana pool program (a Raydium CP-Swap fork) is on devnet only. Nothing on Solana mainnet can be listed.
DEEP (DeepSwap, DEEP Curve), which RouterHouse routes on Solana, is another team's venue: it is theirs to list.

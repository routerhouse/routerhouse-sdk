# GeckoTerminal: list Gully Core as a DEX (prepared, NOT submitted)

| | |
|---|---|
| What we gain | Gully Core pools, prices and charts on GeckoTerminal and through it on CoinGecko token pages |
| Intake | The Google Form linked from https://about.geckoterminal.com/dex-chain-listing : https://docs.google.com/forms/d/e/1FAIpQLSeOAlwKZKTj6LFJfukUWSYS9XUIwtvITX9W5C5ZgUIC4NgX0Q/viewform (email, Telegram handle, then "DEX Addition") |
| Aggregators | Refused. The form says: "GeckoTerminal does not currently support the listing of aggregators." So RouterHouse itself cannot be listed here |
| They need | For a fork they already support: factory and router addresses. Otherwise an API adapter to their spec (https://support.coingecko.com/articles/1851457136-how-to-integrate-non-evm-chain-dex-on-geckoterminal) |
| Cost | "Listing on GeckoTerminal is FREE." Express listing is "priced from $10,000", non-refundable, and "does not influence or guarantee the outcome"; the standard queue "may take up to 3 months" |
| Our chains | Base, BNB Chain, Robinhood Chain and Kinetiq Elysium are all GeckoTerminal networks already (https://api.geckoterminal.com/api/v2/networks) |
| Stated minimum | Criteria not published |
| Do we qualify today | **Not yet: 0 pools.** Apply as soon as pools exist; the queue is long, and there is no stated liquidity floor |
| Read | 2026-12-12 |

## The useful detail

PancakeSwap Infinity is not on their published list of supported forks
(https://support.coingecko.com/articles/7376867784-dex-forks-supported-by-geckoterminal), but their API already lists
`pancakeswap-infinity-clmm-robinhood`. So ask for Gully Core to be added **as a PancakeSwap Infinity CL fork**, by pool
manager address. Ask whether Bin pools are supported; we could not confirm it.

## Form answers

- **Request type:** DEX Addition (one request per chain if the form asks per chain)
- **DEX name:** Gully Core
- **Website / docs / X:** https://gullycore.xyz , https://docs.gullycore.xyz , https://x.com/gullycore
- **Type:** PancakeSwap Infinity fork (CL and Bin pools, singleton Vault). Same events and ABI as PancakeSwap Infinity
- **"Factory" (pool manager):** CLPoolManager `0x6D0721230b6beD4bc9eeb65E200B6f90c2C9aEE6`, BinPoolManager `0x4255B0B14F3dd4e2350954Da78707E3fA6c94E2B`, Vault `0x90c882D9C307c2bF7E961bC279b0929f92997dD4` (the same on all four chains)
- **Router:** the Universal Router per chain, in the [fact sheet](../gully-core-source/README.md)
- **Source code:** https://github.com/gully-labs/gully-core (GPL-2.0-or-later), verified on Sourcify
- **Logo:** the Gully Core kit mark (owner attaches the official file)
- **Pools and volume:** paste `node integrations/facts/collect.mjs`

## Owner checklist

1. Wait for the first pools. 2. Fill the form with your email and Telegram handle. 3. Do not pay for Express.

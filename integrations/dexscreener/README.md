# DEX Screener: list Gully Core as a DEX; ask about trade links (prepared, NOT submitted)

| | |
|---|---|
| What we gain | Gully Core pairs on DEX Screener (where most traders look first). A "trade on RouterHouse" link there is not something they document |
| Intake (DEX) | Their Discord: "Please use our Discord channel to submit a DEX listing request, but keep in mind that DEXes with low liquidity and volume may not be listed at all." (https://docs.dexscreener.com/dex-listing , Discord https://discord.gg/wpV9vZsbR4) |
| What they look at | "DEX has a significant amount of liquidity and daily volume", "DEX has open-sourced and audited smart contracts", "DEX has an active community and user base" |
| They need technically | Nothing from us: they index from the chain; there is no adapter to write |
| Our chains | Base, BNB Chain, Solana, Robinhood Chain and Kinetiq Elysium are all indexed by them already |
| Aggregators / trade buttons | No documented path and no partner page. The only business contact is https://docs.dexscreener.com/contact-us/advertise.md (not read) |
| Token info | "Enhanced Token Info" is a paid product per token, "from $299" (https://marketplace.dexscreener.com/product/token-info) |
| Do we qualify today | **No.** 0 pools; the source is open, but Gully's additions have had no outside audit; so we miss two of their three factors |
| Read | 2026-12-12 |

## Message for their Discord (send only when pools trade daily)

> DEX listing request: **Gully Core** (https://gullycore.xyz), a PancakeSwap Infinity fork with CL and Bin pools, on
> Base, BNB Chain, Robinhood Chain and Kinetiq Elysium. Vault `0x90c882D9C307c2bF7E961bC279b0929f92997dD4`,
> CLPoolManager `0x6D0721230b6beD4bc9eeb65E200B6f90c2C9aEE6`, BinPoolManager `0x4255B0B14F3dd4e2350954Da78707E3fA6c94E2B`
> (the same on every chain, source verified on Sourcify, code at https://github.com/gully-labs/gully-core). Events are
> PancakeSwap Infinity's. Pools, liquidity and 24 h volume today: <paste facts/collect.mjs>.

## Trade link, if they ever ask for one

`https://app.routerhouse.xyz/?chain=<base|bnb|robinhood|elysium|solana>&out=<token address>` (built by
[`../trade-links/trade-link.mjs`](../trade-links/trade-link.mjs)).

## Owner checklist

1. Wait for pools with daily volume. 2. Post the message in their Discord yourself. 3. Ask in the same thread whether an outside swap app can be shown as a trade link; record the answer here.

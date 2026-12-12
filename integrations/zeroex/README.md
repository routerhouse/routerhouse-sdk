# 0x (and Matcha): Gully Core as a liquidity source (prepared, NOT submitted)

| | |
|---|---|
| What we gain | 0x's API, Matcha and the wallets that quote through 0x can route into Gully Core pools |
| Intake | Form "DEX Integration Request": https://portal.usepylon.com/0x/forms/dex-integration-request (from https://docs.0x.org/liquidity-integration/liquidity-integrations.md) |
| They need | The form; their engineers write the integration. "Submitting a form does not guarantee integration"; requests are "prioritized based on factors such as liquidity quality, technical readiness, and ecosystem fit" |
| Our chains | Not confirmed (their chain page returned 404 when read) |
| Stated minimum | None, but liquidity quality is the first ranking factor |
| Do we qualify today | **No: 0 pools** ([fact sheet](../gully-core-source/README.md)) |
| Not read | The form's fields (it needs a browser); Matcha's help article (403) |
| Read | 2026-12-12 |

This form is for a DEX. It is not a way to list RouterHouse (a router) as a source, and RouterHouse never routes
through 0x.

## Answers to have ready (the form's exact fields were not read; adjust to what it asks)

- **Project:** Gully Core, https://gullycore.xyz, docs https://docs.gullycore.xyz, X https://x.com/gullycore
- **Type:** AMM, concentrated liquidity and liquidity bins, built from PancakeSwap Infinity's core contracts (singleton Vault)
- **Chains:** Base, BNB Chain, Robinhood Chain, Kinetiq Elysium
- **Contracts:** [fact sheet](../gully-core-source/README.md) (all source-verified on Sourcify); source https://github.com/gully-labs/gully-core
- **How to quote:** on-chain CLQuoter / BinQuoter (PancakeSwap Infinity ABI) or pool state from the pool managers
- **Liquidity and volume:** paste `node integrations/facts/collect.mjs`
- **Audit:** the unchanged core is PancakeSwap Infinity's audited core; Gully's own additions have had no outside audit
- **Contact:** <owner's email>, Telegram <handle>

## Owner checklist

1. Wait for real liquidity (first-come queue, so apply as soon as one chain has a pool worth routing into).
2. Open the form in a browser, fill it with the answers above, submit it yourself.

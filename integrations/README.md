# Integrations: listing and distribution packages

Each folder is one target: what they require (read from their own docs, with the link and the date), whether we
qualify today, the text to send, and the owner's steps. **Nothing here has been submitted except the DefiLlama pull
request.** RouterHouse staff and agents prepare; the owner submits.

Two different things get listed:

- **RouterHouse** (the router): in directories, explorers and meta-aggregators.
- **Gully Core** (the DEX whose pools RouterHouse routes at no router fee): as a liquidity source in other routers
  and on trackers. Shared fact sheet: [`gully-core-source/`](gully-core-source/README.md).

| Target | For | State on 2026-12-12 | Qualify today |
|---|---|---|---|
| [DefiLlama](defillama/) aggregator volume | RouterHouse | PR open: DefiLlama/dimension-adapters#11871 | Waiting on real fills |
| [Base ecosystem](base-ecosystem/) | RouterHouse | Ready to submit | Yes |
| [BNB DappBay](bnb-dappbay/) | RouterHouse | Ready to submit | Yes |
| [Blockscout marketplace](blockscout/) | RouterHouse | Ready to submit (external link) | Yes |
| [Robinhood Chain ecosystem table](robinhood-chain/) | RouterHouse | Email ready | Yes, no published rule |
| [Rango](rango/) | RouterHouse | Message ready | Unknown, no published bar |
| [LI.FI / Jumper](lifi/) | RouterHouse | Form text + live check ready | If the response-time check passes |
| [Binance Wallet](binance-wallet/) | RouterHouse | Needs a wallet test first | No |
| [Relay](relay/) | RouterHouse | Recorded; no action | Not as things stand |
| [KyberSwap](kyberswap/) | Gully Core | Config + message ready | No: 0 pools |
| [Velora](velora/) | Gully Core | Config + PR text ready | No: 0 pools, no subgraph |
| [0x](zeroex/) | Gully Core | Form answers ready | No: 0 pools |
| [GeckoTerminal](geckoterminal/) | Gully Core | Form answers ready | No: 0 pools |
| [CoinGecko](coingecko/) | Gully Core | After GeckoTerminal | No |
| [DEX Screener](dexscreener/) | Gully Core | Discord message ready | No: 0 pools |
| [Jupiter](jupiter/) | Gully Core on Solana | Recorded; devnet only | No |
| [No public path](no-public-path/) | both | 1inch, OKX, OpenOcean, LlamaSwap, DEXTools, Birdeye, wallet swap tabs, Telegram bots | n/a |
| [WordPress plugin](wordpress/) | RouterHouse | Built; not in the plugin directory | n/a |

## Tools

- `node integrations/facts/collect.mjs`: the live numbers to paste into a submission (Gully Core contracts and pool
  counts per chain, RouterHouse chains and routed volume). Read-only.
- `node --test integrations/facts/facts.test.mjs`: every address a package quotes is in `facts/gully-core.json`;
  wording rules. `LIVE=1` also reads the four chains and compares with https://gullycore.xyz/manifest.json.
- `integrations/trade-links/trade-link.mjs`: builds "Trade on RouterHouse" links for explorers, trackers and bots.
- `LIVE=1 node --test integrations/lifi/api-bar.test.mjs`: RouterHouse's API against LI.FI's published bar.

## Rules

- Every sentence true on the day it is sent: paste fresh numbers, say that RouterHouse is new, and answer audit
  questions with "no outside audit".
- RouterHouse never routes through another aggregator's API. Being called by one is fine.
- Check a repository's licence before contributing to it or reading its code for ideas. KyberSwap's dex-lib and
  Rabby's swap repo have none.

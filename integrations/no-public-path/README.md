# Targets with no public way in (recorded so nobody repeats the search)

Read 2026-12-12 from each target's own docs or repositories. "No path found" means their public pages do not describe
one; it is not proof that a private one does not exist. The only route is a direct business message from the owner.

## Liquidity-source listings (for Gully Core pools)

| Target | What we found |
|---|---|
| 1inch | No help-centre article on becoming a source (https://help.1inch.com/en/). Only the business portal https://business.1inch.com/ |
| OKX DEX | No intake page; the two docs pages we tried returned 404 (web3.okx.com/build/dev-docs/wallet-api/dex-supported-chain, .../dex-get-liquidity) |
| OpenOcean | No listing page or form in https://docs.openocean.finance/ |
| Odos | Shut down on 2026-07-30 (press reports; docs.odos.xyz now errors) |

## Comparison tools and trackers (for RouterHouse)

| Target | What we found |
|---|---|
| LlamaSwap (swap.defillama.com) | Closed source, no way for a new source to apply (researched 2026-12-10). The DefiLlama **volume** listing is separate and already open: DefiLlama/dimension-adapters#11871 |
| GeckoTerminal | "GeckoTerminal does not currently support the listing of aggregators." |
| DEX Screener | No documented way to add an aggregator or a trade link; advertising contact only |
| DEXTools | No DEX, chain or router intake found. Its swap "seamlessly integrates with KyberSwap" (https://info.dextools.io/faq/how-can-i-trade-through-dextools/) |
| Birdeye | No intake page. It indexes Solana, BNB Chain, Base and Robinhood Chain; Kinetiq Elysium is not on its network list |
| Etherscan family | Trade buttons cover "SushiSwap, Uniswap V2 and Uniswap V3" only (https://info.etherscan.com/dex-trading-pair/); no intake |
| Matcha | It is 0x's own app; sources come through 0x's DEX form, which is for DEXes, not routers |
| Bungee / Socket | A fixed provider list (https://docs.socket.tech/about/supported-providers.md); no "become a provider" page |
| Squid | Only "become a solver" (own liquidity and RFQ endpoints): not our shape |
| deBridge, Across | No swap-source page in their docs indexes |

## Wallet swap tabs

| Wallet | What we found |
|---|---|
| Rabby | Sources are hard-coded in https://github.com/RabbyHub/rabby-swap (1inch, ParaSwap, 0x, OpenOcean, KyberSwap, Magpie and DEX routers). The repo has **no licence**: copy nothing; no contribution policy is stated |
| MetaMask Swaps | No public intake |
| Phantom | No partner page |
| Rainbow | Its swaps SDK uses 0x and 1inch; no partner path |
| OKX Wallet | No Discover listing form found (the docs page returned 404) |
| Trust Wallet | A dApp listing guide exists, but developer.trustwallet.com redirected and could not be read: open it in a browser before deciding |
| Safe Apps | "We've paused new Safe App listings for now while we rework the submission process." |

How wallets reach RouterHouse without a deal: the [wallet kit](../../docs/distribution/kits/wallets.md) (any wallet
team can call the API), and indirectly through KyberSwap, Velora or 0x once Gully Core pools are listed there.

## Telegram trading bots

Maestro, Banana Gun, Trojan, BonkBot, Sigma, Unibot, Based Bot: no official page describing an outside router API was
found (one search; each bot's own docs were not opened). They run their own routers. The
[trading-bot kit](../../docs/distribution/kits/trading-bots.md) and the Telegram bot starter are what we offer bot
builders instead.

# BNB Chain DappBay: RouterHouse (prepared, NOT submitted)

| | |
|---|---|
| What we gain | A listing on DappBay, BNB Chain's dApp directory, with their risk scan |
| Intake | Connect a wallet, then https://dappbay.bnbchain.org/submit-dapp (https://docs.bnbchain.org/join-ecosystem/platforms/dappbay) |
| They need | Logo, description, GitHub repository, contract address (per the docs page; the form itself needs a wallet connection and was not opened) |
| Cost / minimum | Free; no formal criteria published |
| Do we qualify today | **Yes**: live on BNB Chain with 5 venues (3 outside Gully Core) |
| Read | 2026-12-12 |

## Answers

- **Name:** RouterHouse · **Category:** DeFi / DEX aggregator
- **Website:** https://routerhouse.xyz · **App:** https://app.routerhouse.xyz/?chain=bnb
- **Description:** A swap router for BNB Chain. One quote compares PancakeSwap v3, Uniswap v3 and PancakeSwap v2; you sign in your own wallet. Router fee 0.15% on outside venues.
- **GitHub:** https://github.com/routerhouse/routerhouse-sdk
- **Contract (BNB Chain):** router `0xCAdD4bCB372a721f71244908c0a1DB9F490C5263` (verified on BscScan) (RouterHouse's own router, deployed 2026-12-11; until routing moves to it, routes at outside venues go through the Gully Core fill router `0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6`, the address `GET /v1/chains` reports)
- **Socials:** https://x.com/RouterHouse , https://t.me/Router_House

## Owner checklist

1. Connect a **RouterHouse** wallet (a RouterHouse Safe owner), never a Gully Labs wallet: the listing is tied to it.
2. Submit; note the risk-scan result here. The contract has had no outside audit, so expect the scan to say so.

# Blockscout: RouterHouse in the explorer's app marketplace (prepared, NOT submitted)

| | |
|---|---|
| What we gain | RouterHouse listed in the Apps (marketplace) of Blockscout-run explorers; on Base that page exists today |
| Intake | Blockscout's submission form: https://airtable.com/appiy5yijZpMMSKjT/paggtimMHyz0AsOCC/form (from https://docs.blockscout.com/using-blockscout/blockscout-apps). Blockscout's team decides for the explorers it hosts |
| To be embedded inside the explorer | The app must allow framing by `*.blockscout.com` and support the Safe Apps SDK (https://docs.blockscout.com/using-blockscout/blockscout-apps/dapp-integration). Apps without these "can be added as external links" |
| Cost / minimum | Free; none stated |
| Our chains | Base (base.blockscout.com has a marketplace). **Robinhood Chain's explorer is Blockscout-hosted but has the marketplace and the DeFi dropdown switched off today** (`robinhoodchain.blockscout.com/apps` is 404; no `NEXT_PUBLIC_MARKETPLACE_*` or `NEXT_PUBLIC_DEFI_DROPDOWN_ITEMS` in its config) |
| Do we qualify today | **Yes, as an external link.** Not as an embedded app: app.routerhouse.xyz sends `frame-ancestors 'none'` and `X-Frame-Options: DENY` (read 2026-12-12), on purpose |
| Read | 2026-12-12 |

A "Swap" button in an explorer's top bar is a per-explorer setting (`NEXT_PUBLIC_DEFI_DROPDOWN_ITEMS`, a list of
`{ text, icon, dappId | url }` in https://github.com/blockscout/frontend/blob/main/docs/ENVS.md). Whoever runs the
explorer sets it: Blockscout for hosted ones, so on Robinhood Chain the ask goes to Blockscout and the Robinhood Chain
team together.

## Form answers

- **App name:** RouterHouse
- **Short description (under 100 characters):** Swap on Base, BNB Chain, Robinhood Chain and Kinetiq Elysium. One quote, every venue compared.
- **Description:** RouterHouse compares the venues it routes on each chain and shows each one's amount after network fee. You sign in your own wallet. The router fee is 0.15% on outside venues.
- **URL:** https://app.routerhouse.xyz/
- **Category:** DEX / Swap (pick the closest)
- **Chains:** Base (8453); Robinhood Chain (4663) when its marketplace is on
- **Integration type:** external link (the app does not allow framing)
- **Logo:** the Roofline mark, `brand/mark-roofline-on-dark.svg` in this repo (owner attaches the PNG from the kit)
- **Site / docs / X / Telegram:** https://routerhouse.xyz , https://docs.routerhouse.xyz , https://x.com/RouterHouse , https://t.me/Router_House
- **Contact:** <owner's email>

## Second ask (email or the form's notes field)

> Robinhood Chain's explorer (robinhoodchain.blockscout.com) has no Apps page or DeFi menu yet. If you switch one on,
> RouterHouse routes Uniswap v3, Uniswap v2 and Ramses CL there; a token-page link would be
> `https://app.routerhouse.xyz/?chain=robinhood&out={tokenAddress}`.

## If embedding is wanted later (a build item, not done)

Serve a framing-allowed swap page (for example `/embed/blockscout`) with `frame-ancestors https://*.blockscout.com`,
keep `frame-ancestors 'none'` on every other page, and add the Safe Apps SDK handshake. It needs a security review:
a framed swap page is a click-jacking surface.

## Kinetiq Elysium explorer

It is Kinetiq's own explorer (https://elysium.kinetiq.xyz/explorer), not checked for a marketplace. Ask Kinetiq
directly; the link template is `https://app.routerhouse.xyz/?chain=elysium&out={tokenAddress}`.

## Owner checklist

1. Submit the Airtable form yourself with the answers above.
2. Send the second ask to Blockscout and to chain-developers-group@robinhood.com (see [robinhood-chain](../robinhood-chain/README.md)).

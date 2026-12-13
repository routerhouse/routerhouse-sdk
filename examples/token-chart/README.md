# Token chart + swap

One token's live chart with a Trade / Route / Orders drawer beside it. The chart is a "Route tape": every trade the API reports for the token, drawn at the venue it filled at, with new trades read every 15 seconds. The drawer quotes, compares every venue after its network fee, shows the fees and opens the swap in the visitor's own wallet. `?chain=<id>&token=<address>` picks the token (default: AERO on Base). No sample data.

Live: https://demo.routerhouse.xyz/ (see `../demos/README.md` for the address of each demo).

## Run it

The page is static files that import `../demo-kit/`, so serve the `examples` folder:

    git clone https://github.com/routerhouse/routerhouse-sdk.git
    cd routerhouse-sdk/examples
    npx serve .        # then open /token-chart/

`../demo-kit/sdk.js` loads the RouterHouse SDK from the hosted, version-pinned build (nothing to install). In the repo, `node tools/serve-demos.mjs` serves every demo with the SDK of the checkout and live reload.

## Keep these

- The visitor signs in their own wallet. Never ask for a key or a seed phrase.
- Show the fair-price verdict, the token checks and the fees before the wallet opens (`review()` in `demo-kit/ui.js` does).
- No made-up numbers: when the API cannot be reached, say so; a token with no reported trades shows an empty chart with that said.
- Your own fee: `demo-kit/fees.json` (Solana today. Integrator fees are open on Base, BNB Chain and Robinhood Chain; the
  demos do not charge one on EVM yet).

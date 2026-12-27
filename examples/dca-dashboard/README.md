# DCA dashboard

Recurring buy plans, each priced now with a real quote. Scheduled buying is not open yet (it comes with RouterHouse signed orders), so a plan is a preview kept in the browser's localStorage and never buys on its own; "Buy now" is one real swap the visitor signs.

Live: https://demo.routerhouse.xyz/ (see `../demos/README.md` for the address of each demo).

## Run it

The page is static files that import `../demo-kit/`, so serve the `examples` folder:

    git clone https://github.com/routerhouse/routerhouse-sdk.git
    cd routerhouse-sdk/examples
    npx serve .        # then open /dca-dashboard/

`../demo-kit/sdk.js` loads the RouterHouse SDK from the hosted, version-pinned build (nothing to install). In the repo, `node tools/serve-demos.mjs` serves every demo with the SDK of the checkout and live reload.

## Keep these

- The visitor signs in their own wallet. Never ask for a key or a seed phrase.
- Show the fair-price verdict, the token checks and the fees before the wallet opens (`review()` in `demo-kit/ui.js` does).
- No made-up numbers: when the API cannot be reached, say so.
- Your own fee: `demo-kit/fees.json` (Solana today; the demos charge none on EVM
  chains). `GET /v1/chains` says where an app can add its own (`integratorFees.open`).

# Swap app

A whole swap page on the Order API: a quote while you type, every venue compared after its network fee, the fair-price verdict and token checks, a review sheet, then the visitor's own wallet signs. EVM chains (EIP-6963 wallets) and Solana (Wallet Standard wallets). Any EVM token by address.

Live: https://demo.routerhouse.xyz/ (see `../demos/README.md` for the address of each demo).

## Run it

The page is static files that import `../demo-kit/`, so serve the `examples` folder:

    git clone https://github.com/routerhouse/routerhouse-sdk.git
    cd routerhouse-sdk/examples
    npx serve .        # then open /swap-app/

`../demo-kit/sdk.js` loads the RouterHouse SDK from the hosted, version-pinned build (nothing to install). In the repo, `node tools/serve-demos.mjs` serves every demo with the SDK of the checkout and live reload.

## Keep these

- The visitor signs in their own wallet. Never ask for a key or a seed phrase.
- Show the fair-price verdict, the token checks and the fees before the wallet opens (`review()` in `demo-kit/ui.js` does).
- No made-up numbers: when the API cannot be reached, say so.
- Your own fee: `demo-kit/fees.json` (Solana today; the demos charge none on EVM
  chains). `GET /v1/chains` says where an app can add its own (`integratorFees.open`).

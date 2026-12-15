# Token box

A live chart and the RouterHouse swap box in one tag: `<routerhouse-token chain="base" token="0x...">`. Each trade lands on the chart as the official mark of the venue it filled at. `?chain=<id or name>&token=<address>&layout=card|terminal` picks the token and the layout. No sample data.

Live: https://demo.routerhouse.xyz/token-box/ (see `../demos/README.md` for the address of each demo).

## Run it

The page is static files that import `../demo-kit/`, so serve the `examples` folder:

    git clone https://github.com/routerhouse/routerhouse-sdk.git
    cd routerhouse-sdk/examples
    npx serve .        # then open /token-box/

In the repo, `node tools/serve-demos.mjs` serves every demo with the widget of the checkout.

## Keep these

- The visitor signs in their own wallet. Never ask for a key or a seed phrase.
- Your own fee: `fee-bps` and `fee-recipient` on the tag, sent only where the chain has integrator fees open.

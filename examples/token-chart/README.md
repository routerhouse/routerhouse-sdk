# Token chart + swap (the Token box, embedded)

The smallest page that embeds the [Token box](../token-box): a live chart and the RouterHouse swap box for one token, in one tag. This page is also the reference for a launchpad's coin page.

    <script type="module" src="https://cdn.jsdelivr.net/npm/@routerhouse/widget@0.4.6/dist/token/routerhouse-token.js"></script>
    <routerhouse-token chain="base" token="0x940181a94A35A4569E4529A3CDfB74e38FD98631" layout="auto" fit></routerhouse-token>

| Attribute | What it does |
|---|---|
| `chain`, `token` | The chain (`base`, `bnb`, `robinhood`, `elysium`, `anubis`, `solana` or the id) and the token address (mint on Solana). Required. |
| `layout` | `auto` (the box's own width decides: two columns from 1100 px, the card under it), `card`, `terminal`, `chart`, `swap`. |
| `fit` | The box fills the height its parent gives it (chart and trade box in one screen); the tables scroll inside. Give the parent a height. |
| `theme` | `dark`, `light`, `auto`. |
| `range`, `trades="off"`, `referral`, `sell`, `amount` | Start range, hide the trades table, referral wallet (0x), the coin and amount the buy box starts with. |
| `fee-bps` + `fee-recipient` | Your own fee, sent only where the chain has integrator fees open (`GET /v1/chains`, `integratorFees.open`). |
| `logos="off"` | Draw the RouterHouse mark instead of a token picture from another host (for a page whose `img-src` allows only your own origin). |

`?chain=<name or id>&token=<address>` on this page choose the token. The coin page of a launchpad sets the two attributes from its own route. A token that is still on a launch curve shows an "On curve" badge with the launchpad, the progress to graduation and, where the API sends them, whether buying and selling are open.

No sample data: every figure is read from the RouterHouse API.

Live: https://demo.routerhouse.xyz/chart/ (the full demo with the token picker is https://demo.routerhouse.xyz/token-box/).

## Run it

    git clone https://github.com/routerhouse/routerhouse-sdk.git
    cd routerhouse-sdk/examples
    npx serve .        # then open /token-chart/

`node tools/serve-demos.mjs` serves every demo with the widget of the checkout.

## Keep these

- The visitor signs in their own wallet. Never ask for a key or a seed phrase.
- Your own fee goes on the tag only where integrator fees are open.

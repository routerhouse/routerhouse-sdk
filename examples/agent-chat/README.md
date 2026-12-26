# AI agent chat

One sentence in plain English becomes an order. There is no model: `parse.js` is the RouterHouse MCP server's deterministic parser (generated from `packages/mcp/src/parse.ts` by `node tools/build-demos.mjs --gen`), and it refuses anything it could read two ways. The page then follows the path an agent takes with the MCP tools: parse, confirm, quote, unsigned order, the user signs.

Live: https://demo.routerhouse.xyz/ (see `../demos/README.md` for the address of each demo).

## Run it

The page is static files that import `../demo-kit/`, so serve the `examples` folder:

    git clone https://github.com/routerhouse/routerhouse-sdk.git
    cd routerhouse-sdk/examples
    npx serve .        # then open /agent-chat/

`../demo-kit/sdk.js` loads the RouterHouse SDK from the hosted, version-pinned build (nothing to install). In the repo, `node tools/serve-demos.mjs` serves every demo with the SDK of the checkout and live reload.

## Keep these

- The visitor signs in their own wallet. Never ask for a key or a seed phrase.
- Show the fair-price verdict, the token checks and the fees before the wallet opens (`review()` in `demo-kit/ui.js` does).
- No made-up numbers: when the API cannot be reached, say so.
- Your own fee: `demo-kit/fees.json` (Solana today; the demos charge none on EVM
  chains). `GET /v1/chains` says where an app can add its own (`integratorFees.open`).

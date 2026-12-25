# Postman and Bruno collections

Generated from the live OpenAPI spec (`https://api.routerhouse.xyz/openapi.json`) by `tools/gen-collections.mjs`; a
test keeps them equal to the spec.

- **Postman:** import `collections/postman/RouterHouse.postman_collection.json` (Insomnia and Hoppscotch import the
  same file).
- **Bruno:** Open Collection > `collections/bruno`, then pick the "RouterHouse" environment.

Send "Quote an exact-input swap" first: it works with no key (0.001 ETH to USDC on Base). Variables: `baseUrl`,
`apiKey` (a Railhaus key; only webhooks need one), `taker` (the wallet that will sign an order). An order is an
unsigned transaction: nothing is sent for you.

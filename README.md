<p align="center">
  <a href="https://routerhouse.xyz"><img src="brand/npm/repo.gif" width="960" alt="RouterHouse by Gully Core: routerhouse-sdk. SDKs, CLI, widget and starters for the RouterHouse swap API."></a>
</p>

# RouterHouse SDK

Developer kit for **RouterHouse by Gully Core**: one swap API for Base, BNB Chain, Robinhood Chain, Kinetiq Elysium, Solana
and Anubis. Free to integrate. Every quote lists the venues it compared. RouterHouse never signs: transactions go to your
user's own wallet.

| Package | What |
|---|---|
| [`@routerhouse/sdk`](packages/sdk) | TypeScript client (browser, Node 18+, Bun, Deno, React Native): `quote`, `order`, `venues`, `chains`, `status`, `executeOrder`, typed errors |
| [`@routerhouse/react`](packages/react) | `useQuote`, `useOrder`, `RouterHouseProvider` |
| [`@routerhouse/widget`](packages/widget) | `<routerhouse-swap>` for any page (one script tag) and a React component |
| [`routerhouse`](packages/cli) | CLI, commands `routerhouse` and `rh`: `quote`, `order --dry-run`, `venues`, `status`, `chains`, `init`, `keys`, `doctor`, `--json` |
| [`create-routerhouse`](packages/create-routerhouse) | `npm create routerhouse@latest my-app` (node or web starter) |
| [`@routerhouse/react-native`](packages/react-native) | the SDK plus a native swap sheet |
| [`clients/python`](clients/python) | Python client generated from the OpenAPI spec (standard library only) |
| [`clients/go`](clients/go) | Go client generated from the OpenAPI spec (standard library only) |

API: `https://api.routerhouse.xyz` ([OpenAPI 3.1](openapi/openapi.json)). Keys are Gully RPC keys
(https://app.gullyrpc.xyz/dashboard/keys); without a key a small per-IP limit applies.

```ts
import { RouterHouse, NATIVE } from '@routerhouse/sdk';
const rh = new RouterHouse();
const q = await rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', amount: 10n ** 16n });
console.log(q.outAmount, q.venues.map((v) => v.name));
```

No npm needed: the widget and the SDK are also hosted, version-pinned, with hashes (`https://routerhouse.xyz/sdk/manifest.json`,
[docs/distribution/hosted-builds.md](docs/distribution/hosted-builds.md)):

```html
<script src="https://routerhouse.xyz/sdk/0.2.0/routerhouse-widget.js"
        integrity="sha384-XC9k2iC+xJaggBp0QeVnb+S/guyGOGrM7HAO3stk5ehXdgi0fR7+XSDJvRhWo6Qi"
        crossorigin="anonymous" defer></script>
<routerhouse-swap chain="8453" sell="ETH" buy="USDC"></routerhouse-swap>
```

Build on it anywhere:

| | |
|---|---|
| Starters | [`examples/`](examples): plain HTML, Next.js, Vite, Node backend, Node bot, Telegram bot, Discord bot, Python, Go |
| WordPress | [`integrations/wordpress`](integrations/wordpress): a swap block and a shortcode |
| Postman, Bruno | [`collections/`](collections), generated from the live OpenAPI spec |
| Integration kits | [`docs/distribution/kits`](docs/distribution/kits): wallets, price comparers, trading bots, launchpads, portfolio apps |
| AI agents | [`AGENTS.md`](AGENTS.md), the agent skill [`skills/routerhouse`](skills/routerhouse) (`npx skills add docs.routerhouse.xyz`), and [`packages/mcp`](packages/mcp): the RouterHouse MCP server on your own computer (`npx routerhouse mcp`, stdio) |
| Moving from Odos | [`docs/distribution/migrating-from-odos.md`](docs/distribution/migrating-from-odos.md) |
| DefiLlama | [`integrations/defillama`](integrations/defillama): aggregator adapter, prepared |

Plain facts:
- Routes at outside venues pass through the GullyCoreFillRouter contract (see https://docs.routerhouse.xyz/fees/). Gully
  Core pool routes do not use it and pay no router fee.
- The router fee is 0.15 % on routes at outside venues, 0 on Gully Core pools. Integrator fees work on Solana today; on
  EVM chains they are **not open yet** (they need RouterHouse FillRouter v2): the SDK throws `NOT_OPEN_YET` rather than
  dropping the fee.
- Solana "sell all and reclaim the deposit" works: `closeInputAccount` on a Solana order closes the input token account
  when the order sells all of it, and the answer's `closeAccount` says whether it did, or why not.
- Built but **not open yet** (each call ends in `NOT_OPEN_YET`): signed limit orders and DCA, cross-chain orders, the EVM
  integrator fee, stealth addresses (experimental). See [packages/sdk](packages/sdk#not-open-yet).
- Kinetiq Elysium routes through Gully Core pools and five outside venues (Uniswap v3, Ramses CL, BOXA V3, ElysPump V3,
  Uniswap v2); Anubis through Gully Core pools only. Solana quotes and orders use mints (`chainId=solana`) and route
  through DEEP and the Solana venues listed by `GET /v1/chains/solana/venues`; Orca is not offered there.

npm organization: [`routerhouse`](https://www.npmjs.com/org/routerhouse). Nothing is published yet.

## Follow RouterHouse

| | |
|---|---|
| Website | https://routerhouse.xyz |
| Docs | https://docs.routerhouse.xyz |
| Status | https://status.routerhouse.xyz |
| X | https://x.com/RouterHouse |
| Telegram channel | https://t.me/Router_House |
| Telegram bot | https://t.me/routerhousebot |
| GitHub | https://github.com/routerhouse |
| npm | https://www.npmjs.com/org/routerhouse |

Develop: `npm ci && npm run build && npm test`. Regenerate the Python and Go clients after a spec change:
`npm run gen:clients`. Live example (quotes only): `node examples/live.mjs`.

MIT licence.

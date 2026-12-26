# Live demos (demo.routerhouse.xyz)

Every browser example in this repo runs as a working page on https://demo.routerhouse.xyz/ : real quotes from the
Order API, real swaps signed in the visitor's own wallet. The page a visitor uses is the example folder, unchanged.

| Address | Folder | What it is |
|---|---|---|
| `/` | `demos` | The gallery (this folder) |
| `/swap/` | `swap-app` | A whole swap page: quote while you type, venues compared, review, sign |
| `/terminal/` | `terminal` | Price chart with a Trade / Route / Orders drawer |
| `/dca/` | `dca-dashboard` | Recurring buy plans, priced now (scheduled buys are not open yet: a plan is a preview) |
| `/agent/` | `agent-chat` | Plain-English orders read by the MCP server's fixed parser (no model) |
| `/telegram/` | `telegram-web` | A chat that runs `telegram-bot/bot.mjs` in the browser |
| `/discord/` | `discord-web` | Slash commands (`commands.js`) drawn as Discord would |
| `/html/` | `html-hosted` | The widget from the hosted, version-pinned build |
| `/html-widget/` | `html-widget` | The widget served from the site itself |
| `/vite/` | `vite-swap` | `vite build` of the example |
| `/nextjs/` | `nextjs-swap` | Static export of the example (its two server routes need a server and are left out) |

`demo-kit/` is the code the first six share: chains and tokens, one `quote()` for every chain, wallets (EIP-6963 and
the Solana Wallet Standard, no wallet library), the review sheet and the styles (RouterHouse tokens, direction B).

## Rules the demos keep

- Quotes and orders come only from the live Order API. When it cannot be reached the page says "API not reachable"
  and shows no number.
- The visitor's wallet signs. No page sees a key. The order is built again for the wallet right before signing and the
  SDK refuses it when an approval or the swap points anywhere but the route's contract.
- The fair-price verdict, the token checks and the fees show before anything is signed. A route the fair-price rule
  refuses, or a stock token that is closed, gets no Sign button.
- Scheduled buys are not open: the DCA page labels its plans as a preview. The agent page says it uses no model.

## Fees

Every swap pays the RouterHouse router fee as on any integration (0.15 % on venues outside Gully Core pools).
On top, the demos set RouterHouse's own integrator fee where the chain takes one (`demo-kit/fees.json`):

- **Solana: 10 bps ("Demo fee 0.10 %")** to the RouterHouse Squads vault `6hbgMtJxFruCv7nRm14qQeqsLirTs9Tat5QujYVYrc4r`.
  SOL is paid as lamports to the vault. USDC, USDT and DEEP go to the vault's token account of that mint once those
  accounts exist (none yet); until then a pair with no SOL side is quoted without the demo fee and the page says so.
- **EVM: off.** Integrator fees are open on Base, BNB Chain and Robinhood Chain (Kinetiq Elysium and Anubis answer
  `422 NOT_SUPPORTED_YET`), but the demos do not charge one on EVM yet (owner decision). `fees.json` has the switch
  (`evm.enabled` and one recipient per chain); a test keeps it off until the owner-approved PR that names the
  RouterHouse Safe. If the switch is on and a chain still refuses, the quote is asked
  again without the fee and the page says the fee was not charged.

Proof by simulation (nothing signed, nothing sent) that a demo order pays the Squad exactly the quoted fees:

    node examples/demos/prove-solana-fee.mjs            # against https://api.routerhouse.xyz
    node examples/demos/prove-solana-fee.mjs --api <a RouterHouse Solana router>

## Build, preview, check

    node tools/build-demos.mjs                     # static site into demos-dist/ (add --with vite,nextjs for those two)
    node tools/serve-demos.mjs                     # http://127.0.0.1:4890/ with live reload and the production CSP
    node tools/demos-check.mjs                     # every page at 390 and 1440, dark and light, in a real browser
    node --test tools/demos.test.mjs examples/discord-web/*.test.mjs

`demos-dist/csp.json` holds the Content-Security-Policy per route (the edge sends it): our own pages allow no inline
script and no inline style, and talk only to their own origin and `api.routerhouse.xyz`.

## The home page's layout

- **No row ends on an empty cell.** `gridOf()` in `tools/build-demos.mjs` picks, per group, the column steps its card
  count divides (three cards: 1 then 3 columns; four: 1, 2, then 4). A count no step divides keeps the 1/2/4 steps and
  its last card spans the cells left in its row.
- **One header, one footer, both from the site.** `demo-kit/chrome/` is written by gully-ops
  `sites/routerhouse/export-chrome.mjs` (menu: Swap, Venues, Explorer, Build, More, and the one action "Open app"; the
  compact footer with every other link under "All RouterHouse links"). Never edit it here: run the export again when the
  site's menu or footer changes. The footer's social marks are served from `/marks/social/` (the build copies
  `demo-kit/marks/social` there).

# demo-kit

What the browser demos share. No framework, no build step, no wallet library.

| File | What |
|---|---|
| `core.js` | Chains, tokens, amounts, `quote()` (one shape for EVM chains and Solana), the demo fee, plain error words |
| `wallet.js` | EIP-6963 and Solana Wallet Standard discovery, connect, `send()` (the SDK's `executeOrder` on EVM; `solana:signAndSendTransaction` on Solana) |
| `ui.js` | Top bar, pickers, venue table, checks, fee lines, the review sheet |
| `chart.js` | A small live line chart (SVG) |
| `fees.json` | RouterHouse's own integrator fee on the demos (see `../demos/README.md`). Replace it with yours |
| `sdk.js` | One line: the RouterHouse SDK (hosted build; your bundler's import once you use npm) |
| `demo.css`, `chat.css`, `tokens.css`, `fonts/`, `marks/` | RouterHouse tokens and the Blueprint layer (direction A), Sora / Geist (SIL OFL; latin subsets made by `tools/subset-fonts.py`), official Roofline mark, chain, token and venue marks (unchanged files) |
| `bar.js` | The small bar the demo host adds under the widget-only examples |

Icons are Lucide paths (ISC licence). Venue, token and chain marks are each owner's own file, used unchanged.

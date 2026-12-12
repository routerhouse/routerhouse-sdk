# Marks embedded in the README art (brand/github)

Byte-identical copies, never redrawn or recoloured. `SHA256SUMS` here is checked by `tools/github-art.test.mjs`.
`tools/brand/github.mjs` embeds each file as a `data:` URL, so the bytes inside the SVGs are these files.

| Folder | Files | Source |
|---|---|---|
| `kit/` | Roofline mark and wordmark, on dark and on light | RouterHouse brand kit (`kit/mark`, `kit/lockup`, 2026-12-08) |
| `chains/` | Base, BNB Chain, Robinhood Chain, Kinetiq Elysium, Solana, Anubis | the chain marks used on routerhouse.xyz (gully-ops `sites/routerhouse/src/chains`); the first five equal `examples/demo-kit/marks/chains` |
| `social/` | X (black, white), Telegram, GitHub Invertocat (black, white), Discord | the Gully sign-in icon kit (gully-ops `sites/_shared/signin-icons`; its SOURCES.md names each network's official brand file) |
| `tokens/eth.svg` | ETH | same file as `examples/demo-kit/marks/tokens/eth.svg` (see its SOURCES.md) |

Icons drawn in the art are Lucide 0.468.0 (ISC licence), path data in `tools/brand/icons.json`.

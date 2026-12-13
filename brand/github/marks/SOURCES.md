# Marks embedded in the README art (brand/github)

Byte-identical copies, never redrawn or recoloured. `SHA256SUMS` here is checked by `tools/github-art.test.mjs`.
`tools/brand/github.mjs` embeds each file as a `data:` URL, so the bytes inside the SVGs are these files.

| Folder | Files | Source |
|---|---|---|
| `kit/` | Roofline mark and wordmark, on dark and on light | RouterHouse brand kit (`kit/mark`, `kit/lockup`, 2026-12-08) |
| `chains/` | Base, BNB Chain, Robinhood Chain, Kinetiq Elysium, Solana, Anubis | the chain marks used on routerhouse.xyz (gully-ops `sites/routerhouse/src/chains`); the first five equal `examples/demo-kit/marks/chains` |
| `social/` | X (black, white), Telegram, GitHub Invertocat (black, white), Discord, Facebook | the Gully sign-in icon kit (gully-ops `sites/_shared/signin-icons`; its SOURCES.md names each network's official brand file) |
| `social/medium-black.svg`, `social/medium-white.svg` | Medium icon | Medium's own press kit: "Logo and Usage Guidelines" (https://medium.design/logos-and-brand-guidelines-f1a01a733592) > logo assets folder > `Icon/SVG/Medium-Icon-Black.svg`, `Medium-Icon-White.svg`, fetched 2026-12-12; only the file name changed. Black on light, white on dark, never altered |
| `social/youtube.png` | YouTube | the Gully sign-in icon kit, as above (YouTube's branding icon; same file on both grounds) |
| `social/instagram-black.svg`, `social/instagram-white.svg`, `social/tiktok.png`, `social/bluesky.svg`, `social/mastodon.svg`, `social/tumblr-black.png`, `social/tumblr-white.png`, `social/substack.png`, `social/devto.svg`, `social/hashnode.svg` | Instagram, TikTok, Bluesky, Mastodon, Tumblr, Substack, DEV, Hashnode (owner's community list, 2026-12-13) | byte-identical copies of gully-ops `sites/routerhouse/src/marks/social` (its SOURCES.md names each network's official file and the rule followed: Instagram and TikTok from the sign-in icon kit, Meta and TikTok brand packs; Bluesky media kit; joinmastodon.org/branding; tumblr.com/logo zip; substack.com/brand; dev.to/brand; hashnode.com/brand). Instagram and Tumblr: black on light, white on dark. Tumblr's "t" is 189x333, drawn contained in the square slot. Hashnode ships one monochrome file (`currentColor`, black in an image): on dark buttons it is drawn through an invert filter (near-white on dark, as its brand page asks); the file's bytes are unchanged |
| Linktree ("All links") | no file | no official Linktree file is reachable (its press images sit behind a Dropbox sign-in, 2026-12-13): the button shows the Lucide `link` icon until the owner gets the official file |
| `tokens/eth.svg` | ETH | same file as `examples/demo-kit/marks/tokens/eth.svg` (see its SOURCES.md) |

Icons drawn in the art are Lucide 0.468.0 (ISC licence), path data in `tools/brand/icons.json`.

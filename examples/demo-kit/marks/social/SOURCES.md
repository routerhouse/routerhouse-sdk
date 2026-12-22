# Social marks (venue pages: a venue's X, Telegram, Discord and GitHub links)

Byte-identical copies of the gully-ops sign-in icon kit (`sites/_shared/signin-icons`, its SOURCES.md names each
network's official file). Drawn at 16 px beside the link; X and GitHub come in a black and a white file, the page
shows the one for its theme (`.on-light` / `.on-dark`). Never redrawn or recoloured.

| File | Network | Kit file |
|---|---|---|
| x-black.png, x-white.png | X | signin-icons x-black.png, x-white.png |
| telegram.svg | Telegram | signin-icons telegram.svg |
| discord.svg | Discord | signin-icons discord.svg |
| github-black.svg, github-white.svg | GitHub | signin-icons github-black.svg, github-white.svg |
| youtube.png | YouTube | signin-icons youtube.png (YouTube's branding icon; the same file on light and dark grounds; added 2026-12-12, RouterHouse official links) |
| facebook.png | Facebook | signin-icons facebook.png (Meta's primary logo; the same file on light and dark grounds) |
| medium-black.svg, medium-white.svg | Medium | NOT in the sign-in kit: Medium's own press kit, see below |

## Medium (added 2026-12-12, RouterHouse official links)

Source: Medium's "Logo and Usage Guidelines" (https://medium.design/logos-and-brand-guidelines-f1a01a733592, last updated
2024-10-30, read in a browser 2026-12-12) > "Download Medium's logo assets here" > the press-kit Drive folder
https://drive.google.com/drive/folders/1PWJtQtgSsyGbEQ7-7MzQaZpWrqlW5SJ9 > `Icon/SVG/Medium-Icon-Black.svg` and
`Medium-Icon-White.svg` (fetched 2026-12-12). Saved here as `medium-black.svg` and `medium-white.svg`: only the file name
changed, the bytes are Medium's (SHA256SUMS). Rules followed from that page: the icon is used where the space is a 1:1
box; never altered, modified or redrawn; black or white only; clear space kept. The black icon shows on light grounds,
the white icon on dark grounds.

Also used by the footer's social row and the Community page (`links.mjs`), drawn at 20 px and 32 px.

## The rest of the footer's links (added 2026-12-21)

The site footer (`demo-kit/chrome/footer.html`, written by gully-ops `export-chrome.mjs`) names every official RouterHouse
link by its mark at `/marks/social/<file>`. The demo build copies this folder there, so the folder holds every file the
footer names: `bluesky.svg`, `devto.svg`, `hashnode.svg`, `instagram-black.svg`, `instagram-white.svg`, `mastodon.svg`,
`substack.png`, `tiktok.png`, `tumblr-black.png` and `tumblr-white.png` are byte-identical copies of gully-ops
`sites/routerhouse/src/marks/social` (its SOURCES.md names each network's official file; SHA256SUMS here match it).

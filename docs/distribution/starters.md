# Starters

Every starter runs against the live API (`https://api.routerhouse.xyz`) with no key, and uses only hosted or published
builds. None of them signs anything: orders are unsigned and the user's own wallet signs.

| Starter | Folder | Start |
|---|---|---|
| Plain HTML, hosted build | `examples/html-hosted` | open `index.html` from any web server |
| Plain HTML, file copied to your site | `examples/html-widget` | `npm create routerhouse@latest my-app -- --template web` |
| Next.js | `examples/nextjs-swap` | `npm create routerhouse@latest my-app -- --template nextjs` |
| Vite | `examples/vite-swap` | `npm create routerhouse@latest my-app -- --template vite` |
| Node backend with webhooks | `examples/node-backend` | `npm create routerhouse@latest my-app -- --template backend` |
| Node bot (price watch) | `examples/node-bot` | `npm create routerhouse@latest my-app -- --template bot` |
| Telegram bot (menu, chain picker, quotes, unsigned orders) | `examples/telegram-bot` | `npm create routerhouse@latest my-app -- --template telegram` |
| Discord bot (`/quote`, `/venues`, signed interactions) | `examples/discord-bot` | `npm create routerhouse@latest my-app -- --template discord` |
| Python | `examples/python` | `npm create routerhouse@latest my-app -- --template python` |
| Go | `examples/go` | `npm create routerhouse@latest my-app -- --template go` |

<!-- rh:npm starters (generated from npm-state.json: node tools/npm-state.mjs --write) -->
`npm create routerhouse@latest` installs `create-routerhouse` from npm. You can also copy a folder from
<https://github.com/routerhouse/routerhouse-sdk/tree/main/examples>.
<!-- /rh:npm -->

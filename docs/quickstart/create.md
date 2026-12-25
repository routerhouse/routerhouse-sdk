# Quickstart: new project

```sh
npm create routerhouse@latest my-app                          # Node script that quotes a swap
npm create routerhouse@latest my-app -- --template web        # a page with the <routerhouse-swap> widget
npm create routerhouse@latest my-app -- --template backend    # quote, order for your user's wallet, webhooks
npm create routerhouse@latest my-app -- --template nextjs     # Next.js: widget + server quote route + webhook route
npm create routerhouse@latest my-app -- --template python     # or go: quote + webhook check
```

Then follow the line it prints (`npm run quote`, `npm start`, `npm run dev`, `python quote.py`, `go run .`). The starter
never asks for a key: put a Railhaus key in `ROUTERHOUSE_API_KEY` if you have one. Each template is one of the repo's
`examples/`, runs against the live API and installs only published packages.

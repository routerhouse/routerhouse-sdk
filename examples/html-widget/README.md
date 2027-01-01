# One-script swap widget

```sh
curl -fsSLO https://app.routerhouse.xyz/vendor/routerhouse-widget/routerhouse-widget-0.1.0.js
npx --yes serve .        # or any static server; open the printed address
```

- The widget never signs: the visitor's wallet (EIP-6963 wallets, the Oriden Wallet first) confirms each step.
- Optional `api-key="..."` attribute: a Railhaus key with an allowed-websites list set to your site
  (https://app.routerhouse.xyz/dashboard/#keys). Without a key a small per-visitor limit applies.
- Your Content-Security-Policy needs `connect-src https://api.routerhouse.xyz`.
- Free to integrate. Routes at outside venues pass through the fill router contract (https://docs.routerhouse.xyz/fees/).

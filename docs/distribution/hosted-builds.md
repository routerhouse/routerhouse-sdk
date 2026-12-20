# Hosted builds (no npm)

Every release of the SDK and the widget is also served from `routerhouse.xyz` as plain files. A versioned path never
changes, so you can pin it with a hash.

| File | What | Hash (sha384) |
|---|---|---|
| `https://routerhouse.xyz/sdk/0.4.1/routerhouse-widget.js` | `<routerhouse-swap>` swap box, classic script | `sha384-79uAv3WDQQwV2VBnz2KRcLJzGXzwyKij6F5eRhsGaHdhp0dllJA5mYMyeUhLy08C` |
| `https://routerhouse.xyz/sdk/0.4.1/routerhouse-kit.js` | Kit parts (token picker, route viewer, order status), classic script | `sha384-77Y9ihGO1anZlvOG+AquWlZBgbTbCu9DlYodjMTTOIgVFG7ZjuVuvRj37vUEI5+C` |
| `https://routerhouse.xyz/sdk/0.4.1/routerhouse-sdk.mjs` | The SDK as one ES module | `sha384-jsyATJ6eMzu6HZeDt77fz3vT5ZwuCBxb6+l7kcZ0HRb641CIFQNRJ1CFugDOOFQg` |
| `https://routerhouse.xyz/sdk/0.4.1/routerhouse-sdk.js` | The SDK as a classic script (`window.RouterHouseSDK`) | `sha384-T/tE8EGikkEWVO0bCkkZny2His7AJyo8q0Thh9T8WchWWbYf+YrOA7w6+CN4keor` |
| `https://routerhouse.xyz/sdk/manifest.json` | Every file, size and hash; which version is the latest | changes with releases |
| `https://routerhouse.xyz/w.js` | The latest widget | changes with releases |

## Swap box in one line

```html
<script src="https://routerhouse.xyz/sdk/0.4.1/routerhouse-widget.js"
        integrity="sha384-79uAv3WDQQwV2VBnz2KRcLJzGXzwyKij6F5eRhsGaHdhp0dllJA5mYMyeUhLy08C"
        crossorigin="anonymous" defer></script>
<routerhouse-swap chain="8453" sell="ETH" buy="USDC"></routerhouse-swap>
```

## SDK without a build step

```html
<script type="module">
  import { RouterHouse } from 'https://routerhouse.xyz/sdk/0.4.1/routerhouse-sdk.mjs';
  const rh = new RouterHouse();
  const q = await rh.quote({ chainId: 8453, inputToken: '0x0000000000000000000000000000000000000000',
    outputToken: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', amount: '1000000000000000' });
  console.log(q.route.venue, q.minOutAmount, q.venues.length);
</script>
```

## Rules

- **Pin the version and keep `integrity`.** The browser refuses the file if a single byte differs.
- `w.js` moves with releases and has no fixed hash. Use it only if you accept that.
- Files are served with `Access-Control-Allow-Origin: *` and `Cross-Origin-Resource-Policy: cross-origin`, cached for a
  year (`immutable`). `manifest.json` and `w.js` are cached for a few minutes.
- If your site sends a Content-Security-Policy, allow `script-src https://routerhouse.xyz` and
  `connect-src https://api.routerhouse.xyz`.
- The widget and the SDK never sign. The visitor's own wallet signs every transaction. Never put an API key in a page.
- You can also copy the files to your own server: the hashes in `manifest.json` let you check them.

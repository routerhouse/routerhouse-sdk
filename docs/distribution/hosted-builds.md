# Hosted builds (no npm)

Every release of the SDK and the widget is also served from `routerhouse.xyz` as plain files. A versioned path never
changes, so you can pin it with a hash.

| File | What | Hash (sha384) |
|---|---|---|
| `https://routerhouse.xyz/sdk/0.4.6/routerhouse-widget.js` | `<routerhouse-swap>` swap box, classic script | `sha384-X0ey7WTXaBsMvQ1lNypWS7g9HibXDPaUa4VjG9pxfRWy3a2uA+sLP9iHpziG8tgV` |
| `https://routerhouse.xyz/sdk/0.4.6/routerhouse-kit.js` | Kit parts (token picker, route viewer, order status), classic script | `sha384-b6wX0qJnEkpaq2zZYS1oKEpHWoKmgoyfRo00zKkBEG+lqE4zcV3/hxG1z0g2UQHd` |
| `https://routerhouse.xyz/sdk/0.4.6/routerhouse-sdk.mjs` | The SDK as one ES module | `sha384-jgwLKlF5QgZECU56Z+gBsEHSUdqUu+JR3pg+TZe5/o5w3gZ4W78W8mFXih1SSQYT` |
| `https://routerhouse.xyz/sdk/0.4.6/routerhouse-sdk.js` | The SDK as a classic script (`window.RouterHouseSDK`) | `sha384-qQ1xL9XTsksL2H6BKI7X7pkEfzUnkaOXYRCXtw/ZK/BUUcMZ5lOfFXVK6pZXWGV/` |
| `https://routerhouse.xyz/sdk/manifest.json` | Every file, size and hash; which version is the latest | changes with releases |
| `https://routerhouse.xyz/w.js` | The latest widget | changes with releases |

## Swap box in one line

```html
<script src="https://routerhouse.xyz/sdk/0.4.6/routerhouse-widget.js"
        integrity="sha384-X0ey7WTXaBsMvQ1lNypWS7g9HibXDPaUa4VjG9pxfRWy3a2uA+sLP9iHpziG8tgV"
        crossorigin="anonymous" defer></script>
<routerhouse-swap chain="8453" sell="ETH" buy="USDC"></routerhouse-swap>
```

## SDK without a build step

```html
<script type="module">
  import { RouterHouse } from 'https://routerhouse.xyz/sdk/0.4.6/routerhouse-sdk.mjs';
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

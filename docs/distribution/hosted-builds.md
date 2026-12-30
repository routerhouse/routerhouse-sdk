# Hosted builds (no npm)

Every npm release of the SDK and the widget is also served by jsDelivr as plain files. A versioned path never changes, so
you can pin it with a hash. `routerhouse.xyz/sdk/` hosts builds too; `manifest.json` there lists the versions it has.

| File | What | Hash (sha384) |
|---|---|---|
| `https://cdn.jsdelivr.net/npm/@routerhouse/widget@0.4.7/dist/routerhouse-widget.js` | `<routerhouse-swap>` swap box, classic script | `sha384-X7RkHVmBXAQELEBRwpYpAgmZmYJJZsiD37JlVQIEb8mBwdyWD4aerwlEQPD3dIKE` |
| `https://cdn.jsdelivr.net/npm/@routerhouse/widget@0.4.7/dist/routerhouse-kit.js` | Kit parts (token picker, route viewer, order status), classic script | `sha384-IQ7FtcAVu6rhclUaIp8LJEv0+V0Y32nJ32aVK1Hn8aO64FQfA167beKXpM/T1C0v` |
| `https://cdn.jsdelivr.net/npm/@routerhouse/sdk@0.4.7/dist/index.js` | The SDK as an ES module | loads a second file, so pin the version |
| `https://routerhouse.xyz/sdk/manifest.json` | The builds on routerhouse.xyz, with size and hash | changes with releases |
| `https://routerhouse.xyz/w.js` | The newest widget hosted on routerhouse.xyz | changes with releases |

## Swap box in one line

```html
<script src="https://cdn.jsdelivr.net/npm/@routerhouse/widget@0.4.7/dist/routerhouse-widget.js"
        integrity="sha384-X7RkHVmBXAQELEBRwpYpAgmZmYJJZsiD37JlVQIEb8mBwdyWD4aerwlEQPD3dIKE"
        crossorigin="anonymous" defer></script>
<routerhouse-swap chain="8453" sell="ETH" buy="USDC"></routerhouse-swap>
```

## SDK without a build step

```html
<script type="module">
  import { RouterHouse } from 'https://cdn.jsdelivr.net/npm/@routerhouse/sdk@0.4.7/dist/index.js';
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
- If your site sends a Content-Security-Policy, allow `script-src https://cdn.jsdelivr.net` and
  `connect-src https://api.routerhouse.xyz`.
- The widget and the SDK never sign. The visitor's own wallet signs every transaction. Never put an API key in a page.
- You can also copy the files to your own server: the hashes in `manifest.json` let you check them.

# Hosted builds (no npm)

Every release of the SDK and the widget is also served from `routerhouse.xyz` as plain files. A versioned path never
changes, so you can pin it with a hash.

| File | What | Hash (sha384) |
|---|---|---|
| `https://routerhouse.xyz/sdk/0.3.0/routerhouse-widget.js` | `<routerhouse-swap>` swap box, classic script | `sha384-9hRcD7WKSMMZzj7idZFuN4w5CJix8elxcl90kVIVD+HqOuxsoAh+2380mEYOkbkV` |
| `https://routerhouse.xyz/sdk/0.3.0/routerhouse-kit.js` | Kit parts (token picker, route viewer, order status), classic script | `sha384-YoQUi1SpfkOd/pSZkeuUKDCJw/iolbUeaQ+2ZGgZ6d4WhPROaciyGqyUAEngzlA+` |
| `https://routerhouse.xyz/sdk/0.3.0/routerhouse-sdk.mjs` | The SDK as one ES module | `sha384-QGowkS9ytVqZckZ5az+ZtByrcxRYWhny6pBfr5NpCn7zSANQ5CRaeipeu0HHbNqN` |
| `https://routerhouse.xyz/sdk/0.3.0/routerhouse-sdk.js` | The SDK as a classic script (`window.RouterHouseSDK`) | `sha384-hFPPxBYwBHrIeWbovElvVvUdGIn/SgXSbouVTD9sOBmQlpWk9F0aqLvAjPVsxyuS` |
| `https://routerhouse.xyz/sdk/manifest.json` | Every file, size and hash; which version is the latest | changes with releases |
| `https://routerhouse.xyz/w.js` | The latest widget | changes with releases |

## Swap box in one line

```html
<script src="https://routerhouse.xyz/sdk/0.3.0/routerhouse-widget.js"
        integrity="sha384-9hRcD7WKSMMZzj7idZFuN4w5CJix8elxcl90kVIVD+HqOuxsoAh+2380mEYOkbkV"
        crossorigin="anonymous" defer></script>
<routerhouse-swap chain="8453" sell="ETH" buy="USDC"></routerhouse-swap>
```

## SDK without a build step

```html
<script type="module">
  import { RouterHouse } from 'https://routerhouse.xyz/sdk/0.3.0/routerhouse-sdk.mjs';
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

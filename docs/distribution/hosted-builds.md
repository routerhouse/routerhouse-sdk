# Hosted builds (no npm)

Every release of the SDK and the widget is also served from `routerhouse.xyz` as plain files. A versioned path never
changes, so you can pin it with a hash.

| File | What | Hash (sha384) |
|---|---|---|
| `https://routerhouse.xyz/sdk/0.2.0/routerhouse-widget.js` | `<routerhouse-swap>` swap box, classic script | `sha384-XC9k2iC+xJaggBp0QeVnb+S/guyGOGrM7HAO3stk5ehXdgi0fR7+XSDJvRhWo6Qi` |
| `https://routerhouse.xyz/sdk/0.2.0/routerhouse-kit.js` | Kit parts (token picker, route viewer, order status), classic script | `sha384-EJ9ROBsgonoV2f4CaYC4IrPdKAbGy+NZwDJEROPHp9B+2TDOi1vHJfwFktSmOoP0` |
| `https://routerhouse.xyz/sdk/0.2.0/routerhouse-sdk.mjs` | The SDK as one ES module | `sha384-twq/ng49z+wa1fv2ioSj6nhWasN8F+NBjBmdljg0mLsm2044b27ocBzmT/6DiLje` |
| `https://routerhouse.xyz/sdk/0.2.0/routerhouse-sdk.js` | The SDK as a classic script (`window.RouterHouseSDK`) | `sha384-AgXI7BIG8ngOXbg5JryU/5betay5sDgEfP3L5RHfX35Zx5L24JDrjoZ1cuIovZ0a` |
| `https://routerhouse.xyz/sdk/manifest.json` | Every file, size and hash; which version is the latest | changes with releases |
| `https://routerhouse.xyz/w.js` | The latest widget | changes with releases |

## Swap box in one line

```html
<script src="https://routerhouse.xyz/sdk/0.2.0/routerhouse-widget.js"
        integrity="sha384-XC9k2iC+xJaggBp0QeVnb+S/guyGOGrM7HAO3stk5ehXdgi0fR7+XSDJvRhWo6Qi"
        crossorigin="anonymous" defer></script>
<routerhouse-swap chain="8453" sell="ETH" buy="USDC"></routerhouse-swap>
```

## SDK without a build step

```html
<script type="module">
  import { RouterHouse } from 'https://routerhouse.xyz/sdk/0.2.0/routerhouse-sdk.mjs';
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

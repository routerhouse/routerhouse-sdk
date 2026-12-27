# Kit: launchpads and token pages

Put a swap box on every token page, opened on your token.

```html
<script src="https://cdn.jsdelivr.net/npm/@routerhouse/widget@0.4.5/dist/routerhouse-widget.js"
        integrity="sha384-vLyuV51oMNnKF9WQzfjKE9YbbpvP95rHU6db80SfPGl60Ps3dF/cd/Geja6I/LVe"
        crossorigin="anonymous" defer></script>
<routerhouse-swap chain="8453" sell="ETH" buy="0xYourToken" theme="dark" accent="#FD7716"></routerhouse-swap>
```

- `buy` / `sell` take a symbol the widget knows or any token address on the chain.
- Listen for `routerhouse:sent` (detail: `hash`) and `routerhouse:error` on `document` to update your page.
- A token is routable when a venue RouterHouse routes has a pool for it. New venues: <https://app.routerhouse.xyz/list/>.
- Tokens launched on Gully Core pools pay no router fee on RouterHouse routes.
- Server side, `GET /v1/quote` gives you the price line for cards and feeds; cache it for a few seconds.
- WordPress site: use the [plugin](../wordpress.md).

Show the risk line your users need next to the box. The widget shows what was checked before signing; it never says a
token is safe.

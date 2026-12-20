# Plain HTML, hosted build (no install)

`index.html` loads the swap widget and the SDK straight from `routerhouse.xyz/sdk/<version>/…`. Nothing to download,
no npm, no build step: open the file from any web server (`npx serve .`, `python -m http.server`).

- The paths are version-pinned and never change. Keep the `integrity` value: the browser then refuses any other bytes.
- Every hosted file with its size and hash: <https://routerhouse.xyz/sdk/manifest.json>.
- `https://routerhouse.xyz/w.js` always follows the latest widget (no fixed hash). Use it only if you accept moving
  with releases.
- The widget never signs: the visitor's own wallet does. No key is needed to start (2 requests a second per address);
  add a Railhaus key on your server, never in a page, for more.

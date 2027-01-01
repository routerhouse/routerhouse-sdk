# Kit: trading bots

Telegram, Discord and keeper bots that quote and build orders.

- **Start from:** `examples/telegram-bot` (quotes + unsigned orders for the user's own address),
  `examples/discord-bot` (slash commands, quotes only) and `examples/node-bot` (price watch).
- **Quote loop:** at most one quote per pair every 10 s without a key; honour `Retry-After`. Identical quotes within a
  few seconds share one answer on our side, so polling faster gains nothing.
- **Orders:** `GET /v1/order?…&taker=<user's address>` returns an unsigned transaction. Hand it to the user's wallet
  (a deep link, WalletConnect in your own app, or the Oriden Wallet). RouterHouse never signs.
- **Webhooks:** with a key, `orderId` on the order + `order.filled` / `order.failed` / `order.expired` events tell
  your bot what happened without polling. Check `RouterHouse-Signature` on the raw body.

## Rules we ask you to keep

- Do not ask users for private keys or seed phrases. A bot that holds user keys is your product and your
  responsibility; RouterHouse's templates never do it.
- Show `minOutAmount`, the router fee and `safety.findings` before the user confirms.
- No promises about price or profit in bot copy. Token prices can fall to zero.

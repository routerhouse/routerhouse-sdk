# Telegram trading bot (starter template)

A small Telegram bot on RouterHouse that you can copy and change. It **quotes** and it **builds an unsigned order for the
user's own wallet address**. It never holds a key, never signs, never sends and never moves funds: the user checks and signs
in their own wallet. Keep that rule when you build on it.

```
/start                                    a menu: Quote, Chains, Open RouterHouse, Help
/quote                                    pick a chain, then a pair, with buttons
/quote 0.1 ETH USDC base                  the route, every route compared after its network fee, the least you get
/order 0.1 ETH USDC base 0xYourAddress    the approval step(s) first, or the transaction to sign (private chat only)
/chains                                   the chains RouterHouse serves now
```

A quote message carries two link buttons: **Swap in app** (opens the swap for the bought coin on app.routerhouse.xyz,
where the user's own wallet signs) and **Share card** (`api.routerhouse.xyz/s/swap?...`, which unfurls as a card in the
chat), plus Refresh. Chains: Base, BNB Chain, Robinhood Chain, Kinetiq Elysium and Solana.

## Run it

```bash
node index.mjs                                              # dry run: type /start, /quote, c:base, p:base:0 ...
TELEGRAM_BOT_TOKEN=... ROUTERHOUSE_API_KEY=... node index.mjs
node --test                                                 # the logic + the real wire against a stand-in Bot API
```

- No dependencies and no build step (Node 18+).
- Make the bot with @BotFather (`/newbot`); keep the token in your environment, never in the repo or a chat.
- `ROUTERHOUSE_API_KEY` is optional (a Railhaus key gives your plan's limits; without one a small per-IP limit applies).
- `bot.mjs` is the logic with no network: one Telegram update in, a list of Bot API calls out. `index.mjs` is the wire
  (long polling, no server). `rh.mjs` is the RouterHouse client (plain fetch). Add tokens in `TOKENS`, pairs in `PRESETS`.
- When the router is busy (`503 BUSY`, `429 RATE_LIMITED`) the bot says so with the wait from `Retry-After` and offers
  Try again; every button press is answered.
- `live.test.mjs` runs against the real Bot API only when `ROUTERHOUSE_TEST_TG_TOKEN` is set (a throwaway test bot).

## Ideas that keep the rule

- Price alerts: poll `rh.quote()` and message the user when the output crosses their number.
- Groups: the bot answers `/quote` there and refuses `/order` (an order shows a wallet address).

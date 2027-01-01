# Kit: wallets

Add an in-wallet swap that compares venues on Base, BNB Chain, Robinhood Chain, Kinetiq Elysium and Solana.

## Flow

1. **Quote** as the user types (debounce 400 ms or more): `GET /v1/quote?chainId&inputToken&outputToken&amount`.
   Show `outAmount`, `minOutAmount`, `routerFee`, `priceImpactBps` and the `venues[]` comparison.
2. **Order** when the user presses Swap: `GET /v1/order?…&taker=<the wallet's address>`.
   - `approvals[]` not empty: sign and send each one, then ask for the order again.
   - Smart accounts: add `batch=true` and send `batch.calls` as one atomic batch (approval + swap, one confirmation).
3. **Sign** `transaction` with the user's key in your own signing screen. Decode it for the user: router, token in,
   least amount out, recipient = the user.
4. **Track** with `GET /v1/status/{tx}?chainId=` or webhooks.

## What your signing screen should check

- `transaction.to` is the chain's router from `GET /v1/chains` (`fillRouter.address`) or the Gully Core router.
- The recipient in the call is the user (or the `recipient` you asked for).
- An approval is for the exact input amount and lapses with the swap (at most one hour). Refuse anything wider.
- `fairPrice.verdict`: show `warn`; `refuse` never returns a transaction.
- `safety.findings`: show them as they are. An empty list means no red flags were found, not that a token is safe.

## Solana

`chainId=solana` with base58 mints; the order answer is a base64 transaction for the user's wallet to sign
(`userPublicKey` is the taker). Venues: `GET /v1/chains/solana/venues`.

## Oriden Wallet

The Oriden Wallet already signs RouterHouse swaps on any site, after decoding them exactly, on Base, BNB Chain,
Robinhood Chain and Kinetiq Elysium. Nothing to integrate: EIP-6963 discovery finds it.

## Checklist before launch

- [ ] Token list and decimals are yours; amounts are sent in the smallest unit as strings.
- [ ] A stale quote is re-asked before the order (`expiresAt`).
- [ ] `Retry-After` honoured; no key in the app binary (proxy through your server if you use one).
- [ ] The risk line your jurisdiction needs is on the swap screen.

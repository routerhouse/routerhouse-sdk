# Quickstart: TypeScript SDK

```sh
npm install @routerhouse/sdk
```

```ts
import { RouterHouse, executeOrder, eip1193Sender, NATIVE, formatUnits } from '@routerhouse/sdk';

const rh = new RouterHouse({ apiKey: GULLY_RPC_KEY }); // the key is optional
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

// 1. quote: no wallet needed
const q = await rh.quote({ chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: 10n ** 16n });
console.log(formatUnits(q.outAmount, 6), 'USDC via', q.route.venue);
for (const v of q.venues) console.log(v.chosen ? '>' : ' ', v.name, v.outAmount);

// 2. swap: the user's wallet signs each step (an approval first when needed, then the swap)
const { hash } = await executeOrder(rh, eip1193Sender(window.ethereum), {
  chainId: 8453, inputToken: NATIVE, outputToken: USDC, amount: 10n ** 16n, taker: account,
});
const status = await rh.waitForStatus(hash, 8453);
```

- `slippageBps`: a number, or `'auto'` (default: 2 x price impact + 30 bps, between 30 and 300).
- `venues` / `excludeVenues`: venue ids from `rh.venues(chainId)`. A filtered route that is not the router's own pick
  is quoted but `order()` answers `VENUE_FILTER_NOT_BUILDABLE` for now.
- Errors: `RouterHouseError` with `code`, `status`, `retryAfter`, `retryable`.
- viem: a `WalletClient` works as the sender directly (`executeOrder(rh, walletClient, ...)`).
- Integrator fees: `integratorFeeBps` (1..100) + `integrator` on Base, BNB Chain and Robinhood Chain, paid to you in the
  same transaction (read it back in `q.platformFee`); on Solana `platformFeeBps` + `feeAccount`. On Kinetiq Elysium and
  Anubis it is not open yet: the SDK throws `RouterHouseError` with code `NOT_OPEN_YET`. `rh.chains()` says where it is
  open (`integratorFees.open`).

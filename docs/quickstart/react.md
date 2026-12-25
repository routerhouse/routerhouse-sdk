# Quickstart: React hooks

```sh
npm install @routerhouse/sdk @routerhouse/react
```

```tsx
import { RouterHouseProvider, useQuote, useOrder } from '@routerhouse/react';
import { NATIVE } from '@routerhouse/sdk';

export function App() {
  return <RouterHouseProvider options={{ apiKey: RAILHAUS_KEY }}><Swap /></RouterHouseProvider>;
}

function Swap({ account }: { account?: `0x${string}` }) {
  const params = { chainId: 8453, inputToken: NATIVE, outputToken: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const, amount: 10n ** 16n };
  const quote = useQuote(params);                                  // refreshes every 15 s, debounced 350 ms
  const order = useOrder(account ? { ...params, taker: account } : null); // null = paused
  if (quote.loading && !quote.data) return <p>Finding a route…</p>;
  if (quote.error) return <p>{quote.error.message}</p>;
  return <ul>{quote.data?.venues.map((v) => <li key={v.venue}>{v.name}: {v.outAmount}{v.chosen ? ' (route)' : ''}</li>)}</ul>;
}
```

`order.data.approvals` come first (each a transaction for the wallet), then `order.data.transaction`. Call
`order.refresh()` after an approval lands.

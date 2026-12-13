Adds `aggregators/routerhouse/index.ts`: DEX aggregator volume, fees and revenue for RouterHouse.

**Status (2026-12-13): not ready to merge yet. No outside user has swapped through these contracts so far.** Every fill on chain is our own live check, and the adapter leaves those out, so it reads 0 today. We will ping once real fills exist, as asked.

##### Name (to be shown on DefiLlama):
RouterHouse

##### Twitter Link:
https://x.com/RouterHouse

##### List of audit links if any:
None.

##### Website Link:
https://routerhouse.xyz

##### Logo (High resolution, will be shown with rounded borders):
https://routerhouse.xyz/kit/mark/mark-roofline-on-dark.svg (a 1024 px PNG can be attached on request)

##### Current TVL:
None. RouterHouse holds no user funds between transactions.

##### Treasury Addresses (if the protocol has treasury):
RouterHouse Safe (router fee recipient, fixed in the contract): 0x779E12e4140FC07888Dc5A460f6a59b09AE2eed9 on Base, BNB Chain and Robinhood; 0x6d12777f61567F9B828F114A88556A19Eb312a4A on Kinetiq Elysium.

##### Chain:
Robinhood, Kinetiq Elysium, Base, BSC. These are the chains where the router and the cross-chain settlers are deployed and RouterHouse routes today. Arbitrum and Ethereum are removed because RouterHouse does not route there yet. Before merge, any chain still without fills will be removed too.

##### Coingecko ID / Coinmarketcap ID:
None.

##### Short Description (to be shown on DefiLlama):
RouterHouse is a swap router and API for apps: each quote compares the venues it routes on a chain and fills the swap at the route that returns the most after network fee.

##### Token address and ticker if any:
None.

##### Category:
DEX Aggregator

##### Oracle Provider(s):
None.

##### forkedFrom:
None.

##### methodology:
- **Volume, same-chain swaps:** for every `Filled` event of the RouterHouse fill router `0xCAdD4bCB372a721f71244908c0a1DB9F490C5263`, `amountIn` minus `refund`, counted on the input token. The router has the same address on every chain, was deployed on 2026-12-11 and is source-verified on Sourcify.
- **Volume, cross-chain swaps:** for every `OrderFilled` event of the fill settler `0xf296c2e3a8A7F79923438c6F809109153D8487CD`, the output the solver delivered. Each order is counted once, on the destination chain.
- **Fees:**
  - The RouterHouse router fee: `feeAmount` in `Filled`. It is 15 bps on outside venues and 0 on Gully Core pools. The contract caps it at 50 bps, and a raise waits 7 days on chain.
  - Plus the optional fee an integrating app adds: `IntegratorFeeCharged`, at most 1 %.
  - The settlers take no fee on chain.
- **Revenue = ProtocolRevenue:** the router fee, paid to the RouterHouse Safe.
- **SupplySideRevenue:** integrator fees, paid or credited to the apps.
- **Left out:** RouterHouse's own wallets (test user, deployer, solver). Their swaps are live checks, not user activity. Our own volume counter leaves out the same three wallets.

##### Github org/user:
https://github.com/routerhouse

##### Does this project have a referral program?
Integrating apps can add their own fee, up to 1 % per order, on Base, BNB Chain and Robinhood. It is counted as SupplySideRevenue. A referral share of the router fee is planned but pays nothing yet, so nothing is subtracted today.

Docs: https://docs.routerhouse.xyz · Status: https://status.routerhouse.xyz · Telegram: https://t.me/Router_House

### Changes in this update (2026-12-13)
- Uses one `chains` array and a single `start`, per the review comment.
- Removed Arbitrum and Ethereum.
- Added cross-chain fills from the fill settler.
- Left out RouterHouse's own wallets.

### Test (`npm test aggregators routerhouse 2026-12-13`, `@defillama/sdk` 5.0.255)
All four chains ran without errors. The result is 0, because every fill on 2026-12-12 came from our own test wallet:
```
chain     | Daily volume | Daily fees | Daily revenue | Daily protocol revenue | Daily supply side revenue
robinhood | 0.00         | 0.00       | 0.00          | 0.00                   | 0.00
elysium   | 0.00         | 0.00       | 0.00          | 0.00                   | 0.00
base      | 0.00         | 0.00       | 0.00          | 0.00                   | 0.00
bsc       | 0.00         | 0.00       | 0.00          | 0.00                   | 0.00
```

**Decode check:** we ran the same code with the own-wallet filter turned off, for the same day. It counted our test fills: 3 cross-chain orders per chain.
```
robinhood 12.95 | elysium 13.11 | base 12.60 | bsc 12.86 | Aggregate 51.52
```
This matches the settler logs read independently: 12.95 USDG on Robinhood, 12.60 USDC on Base, 12.87 USDT on BNB and 0.2148 HYPE on Elysium.

**Elysium:** the SDK's default Elysium RPC refused from our side. Setting `ELYSIUM_RPC=https://rpc.gullyrpc.xyz/gullychain/evm/99901` worked; it answers chain id 99901.

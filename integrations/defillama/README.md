# DefiLlama aggregator adapter (submitted as DefiLlama/dimension-adapters#11871, not merged)

`routerhouse.ts` is a byte copy of the submitted adapter: DefiLlama's `dimension-adapters` file
`aggregators/routerhouse/index.ts`, PR https://github.com/DefiLlama/dimension-adapters/pull/11871 (from
`routerhouse/dimension-adapters`, branch `routerhouse`). Change it there first, then copy it here; `PR-TEXT.md` is the PR body as posted.

It reads RouterHouse's own fill router, FillRouter v2 `0xCAdD4bCB372a721f71244908c0a1DB9F490C5263`, on Robinhood,
Kinetiq Elysium, Base and BNB Chain (deployed 2026-12-11, deploy blocks in the file; Arbitrum and Ethereum are left out
because RouterHouse does not route there yet):

- Volume = `amountIn - refund` of every `Filled` event, on the input token, plus the output delivered for RouterHouse
  cross-chain orders, counted once on the destination chain (`OrderFilled` on the fill settler
  `0xf296c2e3a8A7F79923438c6F809109153D8487CD`).
- Fees = router fee (`feeAmount`) + integrator fees (`IntegratorFeeCharged`); Revenue = ProtocolRevenue = router fee
  (to the RouterHouse Safe); SupplySideRevenue = integrator fees (to the apps). The settlers take no fee on chain.
- RouterHouse's own wallets (live-check user, deployer, solver) are left out, as in RouterHouse's own volume counter.
- The Gully Core fill router v1 (`0x7577…D9c6`) is not counted: its fills cannot be tied to RouterHouse on chain (the
  Gully Core app and Gully ID wallet build the same call) and its fee goes to the Gully Core Safe.
- Solana routes are not counted (no RouterHouse program on Solana).

The listing package (logo, form answers, checklist with live fill counts) is in the private gully-marketing repo,
`listings/defillama-routerhouse/`.

Test: `node --test integrations/defillama/routerhouse.test.mjs` (`LIVE=1` also checks the router code on every chain).

## Status (2026-12-13)

The PR is open and says it is not ready to merge: no outside user has swapped through these contracts yet, every fill on
chain is a RouterHouse live check and the adapter leaves those out, so it reads 0 today. DefiLlama asks for real
activity ("List only chains with real activity", dimension-adapters `AGENTS.md`); we ping the PR once real fills exist,
and drop any chain still without fills before merge.

# Jupiter (Solana): what is possible (nothing to submit today)

| | |
|---|---|
| What Jupiter lists | Solana AMM programs, as routing venues. Not routers: there is no path for RouterHouse itself |
| Intake | https://support.jup.ag/requests/new/amm-integrators with an SDK repo, an audit and traction numbers (https://developers.jup.ag/docs/swap/routing/dex-integration.md) |
| They need | A Rust SDK that implements the `Amm` trait of `jupiter-amm-interface` (Apache-2.0 per its Cargo.toml) with **no network calls**, which they may fork; a quote-parity run with `jupiter-amm-test-kit` (the quote must equal the program's real swap); they weigh code health, "Security audit", "Traction", team |
| Per market, to stay routed | "the price difference between buying $500 worth and selling it back on the same market must be less than 30%" (https://developers.jup.ag/docs/swap/routing/amm/market-listing.md) |
| Do we qualify today | **No** |
| Read | 2026-12-12 |

## Why not today

- **Gully Core on Solana** (a Raydium CP-Swap fork with a launch program) is on **devnet only**. Jupiter lists mainnet
  programs. It also has no outside audit, and no traction to show.
- **DEEP** (DeepSwap and DEEP Curve), which RouterHouse routes on Solana, belongs to another team. Listing it on
  Jupiter is theirs to apply for; we cannot apply for them. If they ask, the rules above are what they will meet.
- **RouterHouse's Solana router** composes venue instructions in one transaction; it has no on-chain program and
  holds no liquidity, so it is not something Jupiter can route into.

## When Gully Core's Solana programs are on mainnet

1. Outside audit of the CP-Swap changes (Jupiter asks for one).
2. Write `gully-cp-swap-jupiter` (Rust, `Amm` trait): constant-product quote with the pool's fee tiers and the launch
   window's extra fee; no network calls; run `jupiter-amm-test-kit` until quote and swap match exactly.
3. Pools that pass the $500 round-trip rule.
4. The owner submits the form with the repo, the audit report and volume.

Raydium's own SDK is not a base for step 2 unless its licence allows it: check before reading it.

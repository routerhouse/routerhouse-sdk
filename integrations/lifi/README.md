# LI.FI (Jumper): RouterHouse as an exchange in LI.FI's routing (prepared, NOT submitted)

| | |
|---|---|
| What we gain | LI.FI compares RouterHouse with its other exchanges for same-chain swap legs; Jumper and every LI.FI integrator would then show RouterHouse routes when ours pays more |
| Intake | "Fill out our integration form" at https://li.fi/contact-us/ (https://docs.li.fi/introduction/learn-more/getting-integrated-by-lifi, https://docs.li.fi/introduction/learn-more/for-dexs) |
| They need (API sources) | At least 1 request per second; legible errors; "Your avg. API response time is < 1 second"; "Stable API without breaking changes, with at least 3 weeks' notice"; a support channel |
| They refuse | "limit orders, order books, RFQ, or intent execution"; and a source already in their routing through 1inch, 0x, Paraswap, DODO or OpenOcean ("we are unlikely to integrate") |
| Priority | "Our prioritization strategy is driven by customer demand." |
| Our chains | Not confirmed which of Robinhood Chain and Kinetiq Elysium LI.FI serves; ask in the form |
| Stated minimum | No volume, TVL or audit rule on the pages read |
| Do we qualify today | **Depends on the day's response times**: see the measurement below. No published rule excludes a new router |
| Read | 2026-12-12 |

RouterHouse being a source for LI.FI is allowed by our own rule (we never route *through* another aggregator's API;
they would call ours).

## Check before sending

`LIVE=1 node --test integrations/lifi/api-bar.test.mjs` sends 10 quotes per chain, one per second, without a key and
reports the average and the slowest. It fails a chain whose average is 1 second or more. Paste the output in the
form. Send only the chains that pass.

## Measured so far

2026-12-12 about 03:02 UTC, from a server in Europe, keyless: **Kinetiq Elysium averaged 1,627 ms (slowest 2,020 ms) and 1 of 10
quotes was not answered**, so Elysium does not meet the bar today. Base, BNB Chain and Robinhood Chain were not
captured in that run; measure them on the day (the day before, single quotes took about 0.2 to 0.5 s on those three).
So: lead with Robinhood Chain, and name Elysium only after its quotes are under 1 second.

## What to tell them honestly

- RouterHouse is new: about $1.51 of routed volume so far (one fill, 2026-12-09). Their priority is customer demand,
  so lead with a chain where they have few sources: Robinhood Chain.
- The router contract has had no outside audit.
- Rate limit without a key: 2 requests per second (burst 6) per address; a partner key lifts it.

## Form text

> RouterHouse is a swap router API for Base, BNB Chain, Robinhood Chain and Kinetiq Elysium (and Solana). One GET
> returns a quote with every venue it compared; a second returns an unsigned transaction for the user's wallet.
> OpenAPI: https://api.routerhouse.xyz/openapi.json. Docs: https://docs.routerhouse.xyz. Status:
> https://status.routerhouse.xyz. We would like to be added as an exchange for same-chain swaps, starting with
> Robinhood Chain, where we route Uniswap v3, Uniswap v2 and Ramses CL (Kinetiq Elysium to follow).
> Measured today, keyless, 1 request per second: <paste api-bar output>. API changes get 3 weeks' notice in the
> changelog; breaking changes only under a new version path. Support: https://t.me/Router_House, X @RouterHouse,
> <owner's email>. We are new (little routed volume so far) and the router contract has had no outside audit; the fee
> is 0.15% on outside venues, taken on the input, and no surplus is kept.

## Owner checklist

1. Run the check; keep the chains that pass.
2. Put a contact email in the text. Submit the form at https://li.fi/contact-us/ yourself.
3. If they answer, forward their adapter questions to the SDK lane (the [meta-aggregator kit](../../docs/distribution/kits/meta-aggregators.md) is the adapter contract).

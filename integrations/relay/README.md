# Relay: what their "quote source" model is (nothing to send this week)

| | |
|---|---|
| What the page offers | "If you run your own router or have preferred liquidity, Relay can onboard it as a quote source": "your router constructs its candidate route, and Relay compares it against the other providers and selects the winner for each trade." (https://docs.relay.link/features/routing-integration-models.md) |
| The catch | "Partners run this in production today ... their router participates as a restricted quote source **in their own trades** while Relay retains route selection." It is for a partner that puts Relay inside its own app. It is not a seat in every Relay user's quotes |
| Terms | "This is a bespoke integration, not a self-serve option"; "onboarding, scope, and requirements are agreed per partner." Contact: https://docs.relay.link/resources/support.md |
| Do we qualify today | Only if RouterHouse adopts Relay for cross-chain swaps in its own app, which is a product decision the owner has not made (our cross-chain design uses our own solver) |
| Read | 2026-12-12 |

The RouterHouse app already links to relay.link for bridging. If the owner later wants Relay cross-chain swaps inside
the app, this model lets RouterHouse quotes compete for the same-chain legs of those trades. Until then: no action.

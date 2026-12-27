// Price impact in basis points, in its own file so that a test can read it without a browser.
/** Of a Solana quote. priceImpactPct is a FRACTION in spite of its name: "0.9954" = 99.54 %. */
export const solanaImpactBps = (q) => q.priceImpactBps ?? (q.priceImpactPct === undefined || q.priceImpactPct === null ? null : Math.round(Number(q.priceImpactPct) * 10000));
/** From here on the review says in red what the trade costs (5 %). */
export const HIGH_IMPACT_BPS = 500;

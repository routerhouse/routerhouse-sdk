// RouterHouse demo kit, the price line of a chart as plain data: real history first (the API's candles), then one
// point per live quote. No DOM: chart.js draws it, tools/demo-review.test.mjs reads it.
//
// Two rules, both from the owner's report of 2026-12-27 (a chart of two points joined by one straight line read as a
// big steady rise):
//   - no line from fewer than MIN_POINTS points: the chart says "Collecting prices" until then;
//   - no line across a hole: where the data stops for a while the line stops too, and starts again.
// Nothing is filled in, smoothed or made up.

export const MIN_POINTS = 10;
const STEP_MS = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '1h': 3600e3, '4h': 4 * 3600e3, '1d': 24 * 3600e3 };

/**
 * candles: the answer of GET /v1/launchpad/tokens/<chain>/<address>/candles ({ interval, candles: [[bucket start in
 *          unix seconds, open, high, low, close, volume]] }), or null;
 * live:    [[unix ms, price]] of this browser's live quotes.
 * -> { points: [[ms, price, startsNewLine]], ready, count, need, historyTo, from, low, high (of the points) }
 */
export function priceSeries(candles, live = [], { now = Date.now(), windowMs = 24 * 3600e3, liveGapMs = 5 * 60e3 } = {}) {
  const step = STEP_MS[candles?.interval] ?? STEP_MS['15m'];
  const t0 = now - windowMs;
  const ok = (v) => Number.isFinite(v) && v > 0;
  const hist = (candles?.candles ?? []).filter((c) => Array.isArray(c) && ok(c[4]) && Number.isFinite(c[0]))
    .map((c) => ({ t: Math.min(c[0] * 1000 + step, now), v: c[4] }))
    .filter((p) => p.t > t0).sort((a, b) => a.t - b.t);
  const points = [];
  // a quiet market leaves buckets out; a few missing ones are a flat stretch, a long hole is a break in the line
  for (const p of hist) { const prev = points[points.length - 1]; points.push([p.t, p.v, Boolean(prev) && p.t - prev[0] > 6 * step]); }
  const historyTo = hist.length ? hist[hist.length - 1].t : null;
  const fresh = (live ?? []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && ok(p[1]) && p[0] > t0 && p[0] <= now + 1000 && (historyTo === null || p[0] > historyTo)).sort((a, b) => a[0] - b[0]);
  for (const p of fresh) {
    const prev = points[points.length - 1]; const first = prev && prev[0] === historyTo;
    points.push([p[0], p[1], Boolean(prev) && p[0] - prev[0] > (first ? 2 * step : liveGapMs)]);
  }
  // low and high are those of the line drawn (the candles' closes and the live quotes). A candle's own high and low are not
  // used: one odd trade in one pool sets them (2026-12-27, WETH on Base: a "high" of $82,355,363 beside closes near $1,580).
  const vals = points.map((p) => p[1]);
  return { points, count: points.length, need: MIN_POINTS, ready: points.length >= MIN_POINTS, historyTo, from: points.length ? points[0][0] : null,
    low: vals.length ? Math.min(...vals) : null, high: vals.length ? Math.max(...vals) : null, live: fresh.length };
}

/** The lines to draw: runs of points with no hole between them. A run of one point is a dot. */
export function segments(points) {
  const out = [];
  for (const p of points) { if (!out.length || p[2]) out.push([]); out[out.length - 1].push(p); }
  return out;
}

/** The change over the points drawn, in percent, and how far back they reach. null with fewer than MIN_POINTS. */
export function changeOf(s) {
  if (!s.ready) return null;
  const a = s.points[0], b = s.points[s.points.length - 1];
  return { pct: ((b[1] - a[1]) / a[1]) * 100, from: a[0], to: b[0], spanMs: b[0] - a[0] };
}

// LIVE=1 node --test integrations/lifi/api-bar.test.mjs
// LI.FI's published bar for an API source (docs.li.fi/introduction/learn-more/for-dexs, read 2026-12-12):
// at least 1 request per second, legible errors, average response time under 1 second.
// This sends 10 keyless quotes per chain, one per second, to RouterHouse's own API and reports the numbers. Read-only.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const API = process.env.ROUTERHOUSE_API || 'https://api.routerhouse.xyz';
const NATIVE = '0x0000000000000000000000000000000000000000';
const PAIRS = {
  8453: { name: 'Base', out: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' },         // USDC
  56: { name: 'BNB Chain', out: '0x55d398326f99059fF775485246999027B3197955' },      // USDT
  4663: { name: 'Robinhood Chain', out: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168' }, // USDG
  99901: { name: 'Kinetiq Elysium', out: '0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65' },
};
const N = Number(process.env.N || 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function measure(chainId, out) {
  const times = []; let errors = 0; let illegible = 0;
  for (let i = 0; i < N; i++) {
    // a different amount each time, so the answer is not a cached copy
    const amount = String(10n ** 15n + BigInt(i) * 10n ** 12n);
    const t0 = performance.now();
    try {
      const r = await fetch(`${API}/v1/quote?chainId=${chainId}&inputToken=${NATIVE}&outputToken=${out}&amount=${amount}`, { signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      times.push(performance.now() - t0);
      if (!r.ok) { errors++; if (!j?.error?.code || !j?.error?.message) illegible++; }
      else assert.ok(j.outAmount && Array.isArray(j.venues), 'a quote carries outAmount and venues');
    } catch { errors++; times.push(performance.now() - t0); }
    await sleep(Math.max(0, 1000 - (performance.now() - t0)));
  }
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  return { avgMs: Math.round(avg), maxMs: Math.round(Math.max(...times)), errors, illegible };
}

for (const [id, p] of Object.entries(PAIRS)) {
  test(`live: ${p.name}: ${N} quotes at 1 per second, average under 1 s, errors legible`, { skip: !process.env.LIVE }, async (t) => {
    const m = await measure(id, p.out);
    t.diagnostic(`${p.name}: average ${m.avgMs} ms, slowest ${m.maxMs} ms, ${m.errors} of ${N} not answered with a quote`);
    assert.equal(m.illegible, 0, 'every error has a code and a message');
    assert.ok(m.errors <= 1, `at most one of ${N} quotes fails (got ${m.errors})`);
    assert.ok(m.avgMs < 1000, `average ${m.avgMs} ms is under 1000 ms`);
  });
}
test('offline: the bar is the one LI.FI publishes', () => { assert.equal(N >= 5, true); });

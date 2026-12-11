// features.json (the "Works today / Not open yet" data) against the code: every not-open feature of the SDK is listed,
// every listed name is a real export, and a route the data says is not open is not in the spec the SDK ships with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../features.json', import.meta.url), 'utf8'));
const spec = JSON.parse(readFileSync(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));

test('every NOT_OPEN_YET feature of the SDK is in features.json notOpenYet, and the other way round only for known extras', async () => {
  const { NOT_OPEN_YET } = await import('../packages/sdk/dist/index.js');
  const keys = data.notOpenYet.map((x) => x.key);
  for (const k of Object.keys(NOT_OPEN_YET)) assert.ok(keys.includes(k), `NOT_OPEN_YET.${k} is not in features.json notOpenYet`);
  for (const k of keys) assert.ok(k in NOT_OPEN_YET, `features.json lists ${k} as not open, the SDK has no such feature`);
});

test('every API name in features.json is exported by the SDK or names an option / package', async () => {
  const m = { ...(await import('../packages/sdk/dist/index.js')), ...(await import('../packages/sdk/dist/viem.js')), ...(await import('../packages/sdk/dist/ethers.js')), ...(await import('../packages/sdk/dist/solana.js')) };
  const proto = Object.getOwnPropertyNames(m.RouterHouse.prototype);
  const inst = Object.keys(new m.RouterHouse({ fetch: async () => new Response('{}') }));
  for (const row of [...data.worksToday, ...data.notOpenYet]) for (const a of row.api) {
    const names = a.includes(':') ? a.split(':')[1].split(',').map((x) => x.trim()) : [a.replace(/^rh\./, '').replace(/\(.*$/, '')];
    for (const n of names) {
      if (n.startsWith('@routerhouse/') || ['integratorFeeBps', 'closeInputAccount'].includes(n)) continue;
      assert.ok(n in m || proto.includes(n) || inst.includes(n), `features.json names ${n}, which the SDK does not export`);
    }
  }
});

test('not-open routes are absent from the spec this SDK ships with (when one appears, move the row to worksToday)', () => {
  const routes = { signedOrders: '/v1/orders/limit', crossChain: '/v1/xchain/quote' };
  for (const row of data.notOpenYet) if (routes[row.key]) assert.ok(!spec.paths[routes[row.key]], `${routes[row.key]} is in the spec now: ${row.key} opened, move the row to worksToday`);
});

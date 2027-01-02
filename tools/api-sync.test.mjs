// The scheduled sync (tools/api-sync.mjs, .github/workflows/api-sync.yml): what it writes is what the checks read.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { apiFacts, assertSpec } from './api-sync.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

test('the API part of the snapshot is what the sync writes from openapi.json', () => {
  const was = json('.stack/snapshot.json').routerhouse.api;
  assert.deepEqual(apiFacts(was, json('openapi/openapi.json')), was);
});

test('an error page or a cut answer never replaces the spec', () => {
  for (const bad of [null, {}, { error: { code: 'BUSY' } }, { openapi: '3.1.0', info: { version: '1' }, paths: {} }]) assert.throws(() => assertSpec(bad), /did not answer with its OpenAPI/);
  assert.ok(assertSpec(json('openapi/openapi.json')));
});

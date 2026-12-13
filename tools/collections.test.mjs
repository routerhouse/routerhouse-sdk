// node --test: the Postman and Bruno collections carry EVERY operation of openapi/openapi.json (the live spec), and the
// committed files are what tools/gen-collections.mjs writes. An operation the generator skipped (for example one without
// an operationId) fails here instead of going missing from the collections.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expected, actual } from './gen-collections.mjs';

const spec = JSON.parse(readFileSync(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const specOps = Object.entries(spec.paths).flatMap(([p, item]) => METHODS.filter((m) => item[m]).map((m) => `${m.toUpperCase()} ${p}`)).sort();

test('every operation in the spec is a request in the Postman collection', () => {
  const col = JSON.parse(readFileSync(new URL('../collections/postman/RouterHouse.postman_collection.json', import.meta.url), 'utf8'));
  const reqs = [];
  const walk = (items) => items.forEach((x) => (x.item ? walk(x.item) : reqs.push(x.request)));
  walk(col.item);
  const got = reqs.map((r) => `${r.method} /${r.url.path.join('/')}`.replace(/\/:([A-Za-z]+)/g, '/{$1}')).sort();
  assert.deepEqual(got, specOps);
});

test('every operation in the spec is a request in the Bruno collection', () => {
  const bru = Object.entries(actual()).filter(([k]) => k.startsWith('bruno/') && k.endsWith('.bru') && !k.includes('/environments/'));
  const got = bru.map(([, v]) => {
    const m = v.match(/^(get|post|put|patch|delete) \{\s*\n\s*url: \{\{baseUrl\}\}([^\s?]+)/m);
    return m ? `${m[1].toUpperCase()} ${m[2].replace(/\/:([A-Za-z]+)/g, '/{$1}')}` : null;
  }).filter(Boolean).sort();
  assert.deepEqual(got, specOps);
});

test('the committed collections are what gen-collections.mjs writes', () => {
  assert.deepEqual(actual(), expected());
});

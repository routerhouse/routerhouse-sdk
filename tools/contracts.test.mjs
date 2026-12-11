import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIXTURE, OUT, render, rows } from './gen-contracts.mjs';

test('contracts.generated.ts = the deploy index copy; the vendored snapshot, when it carries the index, agrees', () => {
  const index = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  assert.equal(readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'), render(rows(index)));
  for (const c of index.contracts) assert.match(c.address, /^0x[0-9a-fA-F]{40}$/);
  const snap = JSON.parse(readFileSync(new URL('../.stack/snapshot.json', import.meta.url), 'utf8'));
  if (snap.routerhouseContracts) assert.deepEqual(snap.routerhouseContracts, index.contracts, 'the index copy differs from .stack/snapshot.json routerhouseContracts: node tools/gen-contracts.mjs --from <gully-ops index.json>');
});

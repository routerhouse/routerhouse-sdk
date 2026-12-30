import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const src = read('../src/routed-by.ts');

test('the link back shows the official mark, byte for byte', () => {
  const uri = src.match(/ROOFLINE_MARK = '([^']+)'/)[1];
  assert.equal(decodeURIComponent(uri.slice('data:image/svg+xml,'.length)), read('../../../brand/github/marks/kit/mark-roofline-on-dark.svg'));
});

test('it goes to routerhouse.xyz in a new tab and carries nothing that measures', () => {
  assert.match(src, /ROUTERHOUSE_HOME = 'https:\/\/routerhouse\.xyz\/'/);
  assert.match(src, /a\.target = '_blank'/); assert.match(src, /a\.rel = 'nofollow noopener noreferrer'/);
  assert.doesNotMatch(src, /utm_|\?ref=|\bping\b|sendBeacon|fetch\(/);
});

test('the swap box and the token box both draw it', () => {
  for (const f of ['../src/element.ts', '../src/token/element.ts']) assert.match(read(f), /routedBy\(\)/, f);
});

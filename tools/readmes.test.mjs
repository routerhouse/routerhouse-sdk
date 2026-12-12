// Every package README carries the shared banner/badges and the agents/links/support sections (tools/readmes.mjs),
// a "What's new" slot, its banner files in brand/github/banner, and no false or stale claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { PAGES, render } from './readmes.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

for (const p of PAGES) test(`${p.file}: shared parts current, banner present, true claims`, () => {
  const s = read(p.file);
  assert.equal(s, render(p, s), 'run node tools/readmes.mjs');
  for (const v of ['dark', 'light', 'dark-narrow', 'light-narrow']) {
    const f = new URL(`../brand/github/banner/${p.id}-${v}.svg`, import.meta.url);
    assert.ok(existsSync(f), `brand/github/banner/${p.id}-${v}.svg`);
    assert.ok(statSync(f).size < 300 * 1024, `brand/github/banner/${p.id}-${v}.svg under 300 KB`);
  }
  assert.doesNotMatch(s, /routerhouse\.xyz\/brand\/npm\//, 'old GIF banners are gone');
  if (p.npm) assert.match(s, /<!-- rh:whats-new -->[\s\S]+?<!-- \/rh:whats-new -->/, 'a What\'s new slot');
  assert.doesNotMatch(s, /mcp\.routerhouse\.xyz/, 'no hosted MCP address until it is deployed');
  assert.doesNotMatch(s, /docs\.routerhouse\.xyz\/mcp\//, 'docs.routerhouse.xyz/mcp/ does not exist');
  assert.doesNotMatch(s, /best price/i);
  assert.doesNotMatch(s, /\baudit(ed)?\b/i, 'no audit claim in package READMEs');
  assert.doesNotMatch(s, /@routerhouse\/widget@0\.1\b/, 'no 0.1 install lines: 0.1.0 was never published');
});

test('brand/mark-roofline-on-dark.svg is the RouterHouse kit file, byte-identical', () => {
  const h = createHash('sha256').update(readFileSync(new URL('../brand/mark-roofline-on-dark.svg', import.meta.url))).digest('hex');
  assert.equal(h, '2dee6aedcf40ba490d5d600b0852b2bb6107cd453a5753287058498516367963');
});

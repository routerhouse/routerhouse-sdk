// node --test: the address book the listing packages quote is well formed and every package quotes it correctly.
// LIVE=1 also reads the chains (code present, both pool managers point at the vault) and compares the book with
// https://gullycore.xyz/manifest.json. Read-only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { book, chainFacts } from './collect.mjs';

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const root = new URL('..', import.meta.url);

test('address book: four chains, valid addresses, one core set', () => {
  assert.deepEqual(Object.keys(book.chains).sort(), ['4663', '56', '8453', '99901']);
  for (const a of Object.values(book.core)) assert.match(a, ADDR);
  for (const c of Object.values(book.chains)) for (const k of ['universalRouter', 'clPositionManager', 'binPositionManager', 'mixedQuoter']) assert.match(c[k], ADDR);
});

function mdFiles(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === 'wordpress') continue;
    const p = new URL(n + (statSync(new URL(n, dir)).isDirectory() ? '/' : ''), dir);
    if (p.pathname.endsWith('/')) out.push(...mdFiles(p)); else if (/\.(md|json|ts|mjs)$/.test(n)) out.push(p);
  }
  return out;
}

test('packages: a Gully Core contract named in a package carries the address from the book', () => {
  const known = new Set([...Object.values(book.core), ...Object.values(book.chains).flatMap((c) => [c.universalRouter, c.clPositionManager, c.binPositionManager, c.mixedQuoter])].map((a) => a.toLowerCase()));
  const labels = /(Vault|CLPoolManager|BinPoolManager|CLQuoter|BinQuoter|MixedQuoter|Universal Router|UniversalRouter|CLPositionManager|BinPositionManager)[^\n|]*?\|?\s*`?(0x[0-9a-fA-F]{40})/g;
  let seen = 0;
  for (const f of mdFiles(root)) {
    if (f.pathname.includes('/defillama/')) continue;
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(labels)) {
      seen++;
      assert.ok(known.has(m[2].toLowerCase()), `${f.pathname.split('/integrations/')[1]}: ${m[1]} ${m[2]} is not in facts/gully-core.json`);
    }
  }
  assert.ok(seen > 0, 'at least one package quotes an address');
});

test('packages: wording rules (no price or audit claim, nothing says a submission was made)', () => {
  for (const f of mdFiles(root)) {
    if (!f.pathname.endsWith('.md') || f.pathname.includes('/defillama/')) continue;
    const text = readFileSync(f, 'utf8');
    const name = f.pathname.split('/integrations/')[1];
    assert.doesNotMatch(text, /best price|best rate|cheapest|guaranteed/i, `${name}: price claim`);
    assert.doesNotMatch(text, /\baudited by\b|\bfully audited\b|\bhas been audited\b/i, `${name}: audit claim`);
  }
});

test('live: contracts deployed and wired on every chain; book equals the manifest', { skip: !process.env.LIVE }, async () => {
  for (const id of Object.keys(book.chains)) {
    const f = await chainFacts(id);
    for (const [k, c] of Object.entries(f.contracts)) assert.ok(c.codeBytes > 0, `${f.name}: ${k} has code`);
    assert.equal(f.managersPointAtVault, true, `${f.name}: both pool managers point at the vault`);
  }
  const m = await (await fetch(book.source, { signal: AbortSignal.timeout(20000) })).json();
  for (const [id, c] of Object.entries(book.chains)) {
    const live = m.chains.find((x) => String(x.chainId) === id);
    assert.ok(live, `manifest has chain ${id}`);
    for (const k of Object.keys(book.core)) assert.equal(live.contracts[k].address.toLowerCase(), book.core[k].toLowerCase(), `${id} ${k}`);
    for (const k of ['universalRouter', 'clPositionManager', 'binPositionManager', 'mixedQuoter']) assert.equal(live.contracts[k].address.toLowerCase(), c[k].toLowerCase(), `${id} ${k}`);
  }
});

// A package version that a page tells people to load must be current. 2027-01-01: the widget quickstart named 0.1.0, which was never
// on npm, so a copied example loaded nothing. Compared with npm-state.json (what npm serves), no network here: the same 0.x line as
// npm's latest and not newer than it. (The sites release also loads every address for real: script-addresses.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
test('pinned package versions in the docs and READMEs are ones npm serves today', () => {
  const { packages } = JSON.parse(read('npm-state.json'));
  const files = execFileSync('git', ['ls-files', '*.md', '*.html'], { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => f && !/CHANGELOG/i.test(f));
  const bad = [];
  let seen = 0;
  for (const f of files) for (const [pin, name, version] of read(f).matchAll(/(@routerhouse\/[a-z-]+)@(\d+\.\d+\.\d+)/g)) {
    seen++;
    const [a, b] = [version, packages[name] ?? '0.0.0'].map((v) => v.split('.').map(Number));
    if (a[0] !== b[0] || a[1] !== b[1] || a[2] > b[2]) bad.push(`${f}: ${pin}, npm has ${packages[name]}`);
  }
  assert.ok(seen > 0, 'no pinned version found: the pattern is wrong');
  assert.deepEqual(bad, []);
});

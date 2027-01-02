// A workflow without `shell: bash` runs its steps without pipefail: `node --test ... | tee log` is then green while a test fails
// (the browser job, found 2027-01-01). Every workflow says it once at the top, and no step takes it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../.github/workflows/', import.meta.url);
test('a failing command in a pipe fails its step, in every workflow', () => {
  const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)); assert.ok(files.length >= 4);
  for (const f of files) {
    const s = readFileSync(new URL(f, dir), 'utf8').replace(/^\s*#.*$/gm, '');
    assert.match(s, /^defaults: \{ run: \{ shell: bash \} \}$/m, `${f}: needs "defaults: { run: { shell: bash } }"`);
    assert.deepEqual([...s.matchAll(/^.*(?:\bshell: (?!bash \})|set \+o pipefail|continue-on-error: true).*$/gm)].map((m) => m[0]), [], f);
  }
});

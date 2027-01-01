// A package version that a page tells people to load must be current. 2027-01-01: the widget quickstart named 0.1.0, which was never
// on npm, so a copied example loaded nothing. Compared with npm-state.json (what npm serves), no network here: the same 0.x line as
// npm's latest and not newer than it. (The sites release also loads every address for real: script-addresses.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
// every file people copy or install from; an address is written out in full there, so this test can read it
const PUBLIC = (f) => f && !/CHANGELOG|^hosted\/|^tools\/|\.test\.[a-z]+$|^package-lock\.json$/.test(f);
test('pinned package versions in public files are ones npm serves today', () => {
  const { packages } = JSON.parse(read('npm-state.json'));
  const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(PUBLIC);
  const bad = [];
  let seen = 0;
  for (const f of files) for (const [pin, name, version] of read(f).matchAll(/(@routerhouse\/[a-z-]+)@(\d+\.\d+\.\d+)/g)) {
    seen++;
    const [a, b] = [version, packages[name] ?? '0.0.0'].map((v) => v.split('.').map(Number));
    if (a[0] !== b[0] || a[1] !== b[1] || a[2] > b[2]) bad.push(`${f}: ${pin}, npm has ${packages[name]}`);
  }
  assert.ok(seen > 0, 'no pinned version found: the pattern is wrong');
  for (const f of files) assert.doesNotMatch(read(f), /(unpkg\.com|jsdelivr\.net\/npm)\/@routerhouse\/[a-z-]+@['"]/, `${f}: write the version in the address, not in a variable`);
  assert.deepEqual(bad, []);
});

// 2027-01-01: the WordPress plugin named routerhouse.xyz/sdk/0.4.7/ before that version was hosted: a 404 for who installed it.
const newer = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) > 0; };
test('no address in a public file names a hosted version newer than the one routerhouse.xyz serves, and its hash is the released one', () => {
  const { version } = JSON.parse(read('hosted/served.json'));
  const lock = JSON.parse(read('hosted/lock.json')).files;
  const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(PUBLIC);
  const bad = [];
  const seen = new Set();
  for (const f of files) {
    const text = read(f);
    for (const m of text.matchAll(/\bsdk\/(\d+\.\d+\.\d+)\/([A-Za-z0-9.-]+\.m?js)((?:(?!\bsdk\/\d)[\s\S]){0,400}?(sha384-[A-Za-z0-9+/=]{64}))?/g)) {
      seen.add(f);
      const path = `sdk/${m[1]}/${m[2]}`;
      if (newer(m[1], version)) bad.push(`${f}: ${path}, routerhouse.xyz serves ${version}`);
      else if (m[4] && lock[path] && m[4] !== lock[path]) bad.push(`${f}: ${path} with another hash than hosted/lock.json`);
    }
  }
  for (const f of ['README.md', 'integrations/wordpress/routerhouse-swap/routerhouse-swap.php', 'packages/create-routerhouse/templates/vite/scripts/get-sdk.mjs', 'examples/html-hosted/index.html']) assert.ok(seen.has(f), `${f}: no address found, the pattern is wrong`);
  assert.deepEqual(bad, []);
});

// 2027-01-01: the Python quickstart said `pip install routerhouse`. That name is free on PyPI, so anyone could have put code there.
test('no public file tells people to install a Python package of ours from PyPI, where we have none', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => PUBLIC(f) && !f.startsWith('.stack/'));
  for (const f of files) assert.doesNotMatch(read(f), /(pip3? install|uv add|uv pip install|poetry add|pipx install)\s+(-\S+\s+)*["'`]?(routerhouse|gullycore|gully)/i, f);
});

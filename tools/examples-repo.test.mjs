// tools/examples-repo.mjs: every example folder is listed (or deliberately left out), and the tree builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXAMPLES, tree, readme } from './examples-repo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEFT_OUT = ['demos', 'demo-kit', 'fixtures']; // demos = the demo site; the other two are copied as shared folders

test('every example folder is in the examples repo', () => {
  const dirs = readdirSync(join(root, 'examples')).filter((d) => statSync(join(root, 'examples', d)).isDirectory() && !LEFT_OUT.includes(d));
  assert.deepEqual(dirs.sort(), EXAMPLES.map((e) => e.dir).sort());
});

test('the tree builds and points only at routerhouse repos', () => {
  const t = tree();
  for (const e of EXAMPLES) assert.ok(t[`${e.dir}/README.md`], e.dir);
  for (const [f, s] of Object.entries(t)) if (f.endsWith('.md')) assert.doesNotMatch(String(s), /gully-labs\/routerhouse/, f);
});

test('"Live demo" is a link only when the page answered', () => {
  const e = EXAMPLES.find((x) => x.demo);
  assert.match(readme(e, new Set()), /Live demo:\*\* soon/);
  assert.match(readme(e, new Set([e.demo])), new RegExp(`Live demo:\\*\\* https://demo\\.routerhouse\\.xyz${e.demo.replace(/\//g, '\\/')}`));
});

test('install lines name only packages npm serves, and no "soon" for a published one (npm-state.json)', async () => {
  const { scan } = await import('./npm-state.mjs');
  const t = tree(); const md = Object.keys(t).filter((f) => f.endsWith('README.md'));
  assert.deepEqual(scan(undefined, md, (f) => String(t[f])), []);
});

test('"Live today and soon" in the root README is the feature manifest (one row per feature, its own state)', async () => {
  const { readFileSync } = await import('node:fs');
  const snap = JSON.parse(readFileSync(join(root, '.stack/snapshot.json'), 'utf8'));
  const md = tree(new Set())['README.md'];
  const rows = [...md.matchAll(/^\| (\*\*Live\*\*|Soon) \| (.+) \|$/gm)].map((m) => [m[1] === 'Soon' ? 'soon' : 'live', m[2].replace(/\\\|/g, '|')]);
  const want = snap.routerhouse.features.map((f) => [f.state === 'live' ? 'live' : 'soon', f.title]);
  assert.deepEqual([...rows].sort(), [...want].sort());
  assert.ok(want.length > 10);
});

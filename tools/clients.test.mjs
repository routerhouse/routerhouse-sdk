import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, pythonClient, stableOrder, spec } from './gen-clients.mjs';

test('generated Python and Go clients are current with openapi/openapi.json', () => {
  for (const [p, s] of Object.entries(generate())) assert.equal(readFileSync(new URL('../' + p, import.meta.url), 'utf8'), s, `${p} is stale: run npm run gen:clients`);
});

test('public wording rules: no "best price", "cheapest" or "only router" anywhere shipped', () => {
  const files = ['openapi/openapi.json', 'packages/widget/src/element.ts', 'packages/cli/src/cli.ts', 'packages/react-native/src/SwapSheet.tsx', 'clients/python/README.md', 'README.md', 'docs/gully-wallet.md',
    ...['sdk', 'react', 'widget', 'react-native', 'cli', 'create-routerhouse'].map((d) => `packages/${d}/README.md`)];
  for (const f of files) assert.doesNotMatch(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /best price|cheapest|only router/i, f);
});

// Owner rule 2026-12-08: the audit status of the fill router is said in ONE place, docs.routerhouse.xyz/fees/. Nothing
// this repo ships (packages, clients, docs, spec, examples) repeats it. The API's `audited` / `fillRouterAudited`
// fields are data, not wording, and stay typed.
test('audit wording appears nowhere in this repo (it lives on docs.routerhouse.xyz/fees/)', async () => {
  const { readdirSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  // Built files (dist/) are read too: what npm ships is what counts.
  // .stack/ is the vendored gully-ops registry snapshot (every product's own text, read by stack-check only; never shipped).
  const SKIP = new Set(['node_modules', '.git', 'package-lock.json', '.stack']);
  const files = [];
  const walk = (dir) => {
    for (const e of readdirSync(new URL(dir || './', root), { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const p = dir + e.name;
      if (e.isDirectory()) walk(p + '/');
      else if (p !== 'tools/clients.test.mjs' && !/[.](png|jpg|webp|ico|woff2?|tgz|pyc)$/.test(e.name)) files.push(p);
    }
  };
  walk('');
  assert.ok(files.length > 50, 'the walk listed the repo');
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /not audited|unaudited|not been audited|no external audit/i, f);
});

test('generated clients: every operation uses its own HTTP method, sends its JSON body, and names no undefined type', async () => {
  const { readFileSync } = await import('node:fs');
  const spec = JSON.parse(readFileSync(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));
  const go = readFileSync(new URL('../clients/go/routerhouse.go', import.meta.url), 'utf8');
  const py = readFileSync(new URL('../clients/python/routerhouse/__init__.py', import.meta.url), 'utf8');
  const assert = (await import('node:assert/strict')).default;
  assert.ok(!/\bnull\b/.test(go.replace(/\/\/.*$/gm, '').replace(/"[^"\n]*"/g, '').replace(/`[^`]*`/g, '')), 'the Go client uses an undefined type null');
  for (const [path, item] of Object.entries(spec.paths)) for (const [m, op] of Object.entries(item)) {
    const M = m.toUpperCase();
    const goName = op.operationId[0].toUpperCase() + op.operationId.slice(1);
    const fn = go.slice(go.indexOf(`func (c *Client) ${goName}(`)); const body = fn.slice(0, fn.indexOf('\n}\n'));
    assert.ok(body.includes(`http.Method${M[0] + M.slice(1).toLowerCase()}`), `Go ${goName} does not send ${M}`);
    if (op.requestBody) assert.ok(body.includes('body any') && body.includes(', body, &out'), `Go ${goName} does not send its body`);
    const snake = op.operationId.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
    const pfn = py.slice(py.indexOf(`    def ${snake}(`)); const pbody = pfn.slice(0, pfn.indexOf('\n\n'));
    if (M !== 'GET') assert.ok(pbody.includes(`"${M}"`), `Python ${snake} does not send ${M}`);
    if (op.requestBody) assert.ok(pbody.includes(', body)'), `Python ${snake} does not send its body`);
  }
});

test('Python arguments keep their published place: what the API adds goes last (a positional order id is never sent as the taker)', () => {
  const sig = (src, m) => [...src.match(new RegExp(`^    def ${m}\\(self(.*)\\) ->`, 'm'))[1].matchAll(/, (\w+): /g)].map((x) => x[1]);
  const now = pythonClient();
  assert.deepEqual(sig(now.source, 'get_status').slice(0, 3), ['tx', 'chain_id', 'order_id']);
  assert.deepEqual(sig(now.source, 'get_order').slice(-3), ['batch', 'ref', 'simulate']);
  // the API puts a new parameter first: every call written today still means the same
  const next = structuredClone(spec);
  for (const o of Object.values(next.paths)) for (const op of Object.values(o)) op.parameters = [{ name: 'brandNew', in: 'query', required: false, schema: { type: 'string' }, description: 'x' }, ...(op.parameters ?? [])];
  const then = pythonClient(next, now.order);
  for (const [m, was] of Object.entries(now.order)) assert.deepEqual(sig(then.source, m), [...was, 'brand_new'], m);
  // what cannot be added without breaking a caller stops the generator
  assert.throws(() => stableOrder('m', [{ name: 'a', required: false }, { name: 'b', required: true }], ['a']), /became required/);
  assert.throws(() => stableOrder('m', [{ name: 'a', required: false }], ['a', 'b']), /b left the spec/);
});

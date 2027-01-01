// Brings everything that is made from the live API up to date, in one go:
//   node tools/api-sync.mjs            write; exit 2 when the API cannot be read
//   node tools/api-sync.mjs --check    exit 1 when the repo is behind, 2 when the API cannot be read; writes nothing
// openapi.json, the chain list, the Go and Python clients, the collections, the API reference, the pins of the hosted files
// people copy, and the API part of .stack/snapshot.json. Run on a schedule by .github/workflows/api-sync.yml.
// What it cannot write is what a person has to: a client method for a new path, a type for a new field. npm test names those.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSpec } from './api-safe.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.ROUTERHOUSE_BASE_URL || 'https://api.routerhouse.xyz';
const METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);
const sortKeys = (o) => (Array.isArray(o) ? o.map(sortKeys) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortKeys(o[k])])) : o);

/** An error page or a cut answer must never replace the spec. */
export function assertSpec(spec) {
  const n = Object.keys(spec?.paths ?? {}).length;
  if (!/^3\./.test(spec?.openapi ?? '') || !spec.info?.version || n < 10) throw new Error(`the API did not answer with its OpenAPI document (${n} paths)`);
  return checkSpec(spec);
}
/** The API part of .stack/snapshot.json, as .stack/stack-check.mjs reads it. */
export function apiFacts(was, spec) {
  const operations = Object.entries(spec.paths)
    .flatMap(([path, item]) => Object.entries(item).filter(([m]) => METHODS.has(m)).map(([m, op]) => ({ op: `${m.toUpperCase()} ${path}`, operationId: op.operationId })))
    .sort((a, b) => a.op.localeCompare(b.op));
  return {
    ...was, title: spec.info.title, version: spec.info.version,
    openapiSha256: createHash('sha256').update(JSON.stringify(sortKeys(spec))).digest('hex'), operations,
    schemas: Object.keys(spec.components.schemas).sort(),
    quoteFields: Object.keys(spec.components.schemas.Quote.properties).sort(),
    orderParams: spec.paths['/v1/order'].get.parameters.map((p) => p.name).sort(),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const run = (...a) => execFileSync(process.execPath, a, { cwd: root, stdio: 'inherit' });
  if (process.argv.includes('--check')) {
    try { run('tools/live-check.mjs'); } catch (e) { process.exit(e.status === 2 ? 2 : 1); }
    process.exit(0);
  }
  let body;
  try {
    const r = await fetch(`${BASE}/openapi.json`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`openapi.json answered ${r.status}`);
    body = await r.text();
  } catch (e) { console.error('could not read the API:', e.message); process.exit(2); }
  const spec = assertSpec(JSON.parse(body));
  const specFile = join(root, 'openapi/openapi.json');
  const was = readFileSync(specFile, 'utf8');
  if (JSON.stringify(JSON.parse(was)) !== JSON.stringify(spec)) writeFileSync(specFile, body);
  const snapFile = join(root, '.stack/snapshot.json');
  const snapText = readFileSync(snapFile, 'utf8');
  const snap = JSON.parse(snapText);
  snap.routerhouse.api = apiFacts(snap.routerhouse.api, spec);
  const next = JSON.stringify(snap, null, 1) + '\n';
  if (next !== snapText.replace(/\r\n/g, '\n')) writeFileSync(snapFile, next);
  run('tools/gen-chains.mjs');
  run('tools/gen-clients.mjs');
  run('tools/gen-collections.mjs');
  run('tools/gen-docs.mjs');
  run('tools/live-check.mjs');
}

// The coverage ratchet: every `built` row of TOKEN-BOX-COVERAGE has a matching data-feature in the component, a row id is
// never dropped, and the number of Soon / API-work rows may only shrink (lower MAX_SOON when you build one; never raise it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { readdirSync } from 'node:fs';

const MAX_SOON = 17;
const rows = JSON.parse(readFileSync(new URL('../token-box-coverage.json', import.meta.url), 'utf8'));
const src = ['element', 'dom', 'pro'].map((f) => readFileSync(new URL(`../src/token/${f}.ts`, import.meta.url), 'utf8')).join('\n');
const feats = new Set([...src.matchAll(/(?:'data-feature': |STAT_FEATURES = |PRO_FEATURES = )'([^']+)'/g)].flatMap((m) => m[1].split(/\s+/)));

test('every built feature has an element carrying its id', () => {
  const missing = rows.filter((r) => r.state === 'built' && !feats.has(r.id)).map((r) => r.id);
  assert.deepEqual(missing, []);
});
test('every feature id in the component is a row of the coverage file', () => {
  const ids = new Set(rows.map((r) => r.id));
  assert.deepEqual([...feats].filter((f) => !ids.has(f)), []);
});
test('Soon and API-work rows may only shrink; every Soon row says why', () => {
  const soon = rows.filter((r) => r.state === 'soon');
  assert.ok(soon.length <= MAX_SOON, `${soon.length} Soon rows, limit ${MAX_SOON}`);
  assert.ok(soon.every((r) => r.note && r.note.length > 5), 'a Soon row has no reason');
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, 'duplicate ids');
});
test('size budget: script <= 34 kB gzip, Card chart chunk <= 64 kB gzip (Lightweight Charts), pro chunk <= 76 kB gzip (KLineChart, Apache-2.0)', () => {
  const dir = new URL('../dist/token/', import.meta.url);
  const gz = (f) => gzipSync(readFileSync(new URL(f, dir)), { level: 9 }).length;
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  const main = files.find((f) => f === 'routerhouse-token.js');
  const text = (f) => readFileSync(new URL(f, dir), 'utf8');
  const pro = files.find((f) => text(f).includes('rhMeasure'));
  const chart = files.filter((f) => f !== main && f !== pro).map((f) => ({ f, n: gz(f) })).sort((a, b) => b.n - a.n)[0];
  assert.ok(pro, 'a chunk holds the pro chart');
  assert.ok(gz(main) <= 34 * 1024, `script ${gz(main)} B`);
  const sol = files.find((f) => f === 'routerhouse-token-solana.js'); assert.ok(sol, 'the Solana part is a file of its own'); assert.ok(gz(sol) <= 20.5 * 1000, `Solana part ${gz(sol)} B`);
  assert.ok(chart.n <= 64 * 1024, `chart chunk ${chart.n} B`);
  assert.ok(gz(pro) <= 76 * 1024, `pro chunk ${gz(pro)} B`);
  assert.ok(!/https?:\/\/(cdn|unpkg|cdnjs|jsdelivr)/i.test(text(main)), 'no third-party CDN');
});

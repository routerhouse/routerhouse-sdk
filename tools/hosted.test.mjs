// The hosted builds (tools/build-hosted.mjs): files, manifest, the release lock, the pins in examples and docs, and
// that the bundles really work (ESM import, classic-script global). Needs `npm run build` first, like the other tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hostedFiles, manifest, lockProblems, sri, LOCK, ORIGIN } from './build-hosted.mjs';
import { repin, lockedFiles, servedProblems } from './hosted-pins.mjs';

const files = await hostedFiles();
const tool = (n) => fileURLToPath(new URL(n, import.meta.url));

test('the scripts, their lazy parts and the token box (entry + chunks) under versioned paths, with sizes and sha384 hashes in the manifest', () => {
  const m = manifest(files);
  const names = m.files.map((f) => f.path.split('/').pop());
  assert.deepEqual(names.filter((n) => !/^(chunk-[A-Z0-9]+\.js(\.LEGAL\.txt)?|routerhouse-token\.js)$/.test(n)).sort(), ['routerhouse-kit.js', 'routerhouse-sdk.js', 'routerhouse-sdk.mjs', 'routerhouse-token-solana.js', 'routerhouse-widget-marks.js', 'routerhouse-widget-solana.js', 'routerhouse-widget.js']);
  assert.ok(names.includes('routerhouse-token.js'), 'the token box entry is hosted');
  for (const f of m.files) {
    assert.match(f.path, /^\/sdk\/\d+\.\d+\.\d+[0-9A-Za-z.-]*\/(routerhouse-[a-z-]+\.m?js|chunk-[A-Z0-9]+\.js(\.LEGAL\.txt)?)$/);
    assert.match(f.integrity, /^sha384-[A-Za-z0-9+/]{64}$/);
    assert.ok(f.bytes > 50 && f.url === ORIGIN + f.path);
  }
  assert.equal(m.alias['/w.js'], m.files.find((f) => f.path.endsWith('routerhouse-widget.js')).path);
  assert.ok(m.snippets.widget.includes(m.files.find((f) => f.path.endsWith('routerhouse-widget.js')).integrity));
});

test('the classic-script SDK defines window.RouterHouseSDK; the widget script defines <routerhouse-swap>', () => {
  const sdk = files.find((f) => f.path.endsWith('routerhouse-sdk.js'));
  const ctx = vm.createContext({ fetch: () => {}, URLSearchParams, AbortSignal, setTimeout, clearTimeout, TextEncoder, console });
  vm.runInContext(sdk.bytes.toString('utf8'), ctx);
  assert.equal(typeof ctx.RouterHouseSDK.RouterHouse, 'function');
  assert.equal(new ctx.RouterHouseSDK.RouterHouse().baseUrl, 'https://api.routerhouse.xyz');
  const w = files.find((f) => f.path.endsWith('routerhouse-widget.js')).bytes.toString('utf8');
  assert.ok(w.includes('routerhouse-swap') && !/\bimport\s*[({'"]|\bexport\s/.test(w.slice(0, 2000)), 'a classic script, no module syntax');
});

test('no file carries a key, a source map or a private path', () => {
  for (const f of files) {
    const s = f.bytes.toString('utf8');
    assert.doesNotMatch(s, /sourceMappingURL|\/srv\/|C:\\\\Users|x-api-key["']?\s*:\s*["'][A-Za-z0-9]{16,}/, f.path);
  }
});

test('a released path cannot change: lockProblems names the file', () => {
  const f = files[0];
  assert.deepEqual(lockProblems(files, { [f.path]: sri(f.bytes) }), []);
  assert.match(lockProblems(files, { [f.path]: 'sha384-' + 'A'.repeat(64) })[0], /bump the @routerhouse\/sdk version/);
});

test('hosted/lock.json: every released file of the current versions has the hash this build gives (Linux, Node 22 or newer)', { skip: (process.platform !== 'linux' || Number(process.versions.node.split('.')[0]) < 22) && 'the lock is written and checked on Linux with Node 22+' }, () => {
  assert.ok(existsSync(LOCK), 'hosted/lock.json exists');
  const lock = JSON.parse(readFileSync(LOCK, 'utf8')).files;
  assert.deepEqual(lockProblems(files, lock), []);
  for (const f of files) assert.ok(lock[f.path], `${f.path} is in the lock (run node tools/build-hosted.mjs --release)`);
});

test('pins: repin rewrites a version and its hash; examples, the WordPress plugin and docs are current', () => {
  const w = files.find((f) => f.path.endsWith('routerhouse-widget.js'));
  const old = `<script src="${ORIGIN}/sdk/0.0.9/routerhouse-widget.js" integrity="sha384-${'B'.repeat(64)}"></script>`;
  const now = repin(old, files);
  assert.ok(now.includes(w.path) && now.includes(sri(w.bytes)) && !now.includes('0.0.9'));
  if (process.platform === 'linux') execFileSync(process.execPath, [tool('./hosted-pins.mjs'), '--check'], { stdio: 'pipe' });
});

test('pins name a version that is served: a file that is missing or other than the lock is a problem, a newer version is told', () => {
  const locked = lockedFiles('0.4.5');
  const live = (v, drop) => ({ latest: { sdk: v }, files: locked.filter((_f, i) => i !== drop).map((f) => ({ path: '/' + f.path, integrity: f.integrity })) });
  assert.deepEqual(servedProblems('0.4.5', locked, live('0.4.5')), { bad: [], newer: null });
  assert.equal(servedProblems('0.4.5', locked, live('0.4.10')).newer, '0.4.10');
  assert.equal(servedProblems('0.4.5', locked, live('0.4.5', 0)).bad.length, 1);
  assert.throws(() => lockedFiles('0.0.9'), /no file of 0\.0\.9/);
  assert.throws(() => servedProblems('0.4.5', locked, null), /lists no file/);
});

test('collections equal the OpenAPI spec (tools/gen-collections.mjs --check)', () => {
  execFileSync(process.execPath, [tool('./gen-collections.mjs'), '--check'], { stdio: 'pipe' });
});

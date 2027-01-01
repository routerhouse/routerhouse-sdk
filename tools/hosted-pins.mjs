// Keeps the hosted-build pins (path + SRI hash) in examples, the WordPress plugin and docs right.
//   node tools/hosted-pins.mjs           rewrite the pins
//   node tools/hosted-pins.mjs --check   exit 1 when a pin is stale (also a test)
//   node tools/hosted-pins.mjs --live    exit 1 when routerhouse.xyz does not serve a pinned file with its hash; says when it serves a newer one
//   node tools/hosted-pins.mjs --follow  set hosted/served.json to the newest version routerhouse.xyz serves, then rewrite the pins
// A pin is a hosted path ("sdk/<version>/routerhouse-widget.js") and, within 400 characters after it, a sha384 value.
// What people copy names the version routerhouse.xyz serves today (hosted/served.json), never the one still being built:
// a new version is merged here first and hosted by a later sites release, and until then its files are a 404.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostedFiles, sri, LOCK, ORIGIN } from './build-hosted.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SERVED = join(root, 'hosted/served.json');
/** pinned to the served version */
export const PINNED = [
  'examples/html-hosted/index.html',
  'examples/vite-swap/scripts/get-sdk.mjs',
  'packages/create-routerhouse/templates/vite/scripts/get-sdk.mjs',
  'docs/distribution/hosted-builds.md',
  'docs/distribution/kits/launchpads.md',
  'README.md',
  'packages/widget/README.md',
];
/** pinned to this build: the plugin zip carries the same bytes, and is released after they are hosted */
export const PINNED_TO_BUILD = ['integrations/wordpress/routerhouse-swap/routerhouse-swap.php'];
/** the files of a released version as the lock has them: [{ path, integrity }] */
export function lockedFiles(version, lock = JSON.parse(readFileSync(LOCK, 'utf8')).files) {
  const out = Object.entries(lock).filter(([p]) => p.startsWith(`sdk/${version}/`)).map(([path, integrity]) => ({ path, integrity }));
  if (!out.length) throw new Error(`hosted/lock.json has no file of ${version}`);
  return out;
}
export function repin(text, files) {
  const hash = (f) => f.integrity ?? sri(f.bytes);
  for (const f of files) {
    const name = f.path.split('/').pop().replace(/\./g, '\\.');
    const re = new RegExp(`sdk/[0-9][0-9A-Za-z.\\-]*/${name}((?:(?!sdk/[0-9])[\\s\\S]){0,400}?)sha384-[A-Za-z0-9+/=]{64}`, 'g');
    text = text.replace(re, (_m, mid) => `${f.path}${mid}${hash(f)}`);
    text = text.replace(new RegExp(`sdk/[0-9][0-9A-Za-z.\\-]*/${name}`, 'g'), f.path);
  }
  return text;
}
const newest = (a, b) => a.split('.').map(Number).reduce((d, x, i) => d || x - Number(b.split('.')[i]), 0);
/** What is wrong with the pinned version against the live manifest.json, and whether a newer one is served. */
export function servedProblems(version, locked, live) {
  const have = new Map((live?.files ?? []).map((f) => [f.path.replace(/^\//, ''), f.integrity]));
  if (!have.size) throw new Error('manifest.json lists no file');
  const bad = locked.filter((f) => have.get(f.path) !== f.integrity).map((f) => `routerhouse.xyz does not serve ${f.path} with ${f.integrity}`);
  return { bad, newer: newest(live.latest.sdk, version) > 0 ? live.latest.sdk : null };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const has = (x) => process.argv.includes(x);
  let { version } = JSON.parse(readFileSync(SERVED, 'utf8'));
  if (has('--live') || has('--follow')) {
    const r = await fetch(`${ORIGIN}/sdk/manifest.json`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`manifest.json answered ${r.status}`);
    const live = await r.json();
    const { bad, newer } = servedProblems(version, lockedFiles(version), live);
    if (has('--live')) {
      if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
      console.log(newer ? `the pins name ${version}, which is served; ${newer} is served too: run node tools/hosted-pins.mjs --follow` : `the pinned version ${version} is the newest routerhouse.xyz serves`);
      process.exit(0);
    }
    if (newer) {
      const wrong = servedProblems(newer, lockedFiles(newer), live).bad;
      if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
      version = newer;
      writeFileSync(SERVED, JSON.stringify({ ...JSON.parse(readFileSync(SERVED, 'utf8')), version }, null, 2) + '\n');
    }
  }
  const check = has('--check');
  const stale = [];
  for (const [list, files] of [[PINNED, lockedFiles(version)], [PINNED_TO_BUILD, await hostedFiles()]]) for (const p of list) {
    const was = readFileSync(join(root, p), 'utf8'); const now = repin(was, files);
    if (was !== now) { stale.push(p); if (!check) writeFileSync(join(root, p), now); }
  }
  if (check && stale.length) { console.error(`stale hosted pins in: ${stale.join(', ')} (run node tools/hosted-pins.mjs)`); process.exit(1); }
  console.log(stale.length ? `repinned ${stale.join(', ')}` : `hosted pins are current (${PINNED.length + PINNED_TO_BUILD.length} files, served version ${version})`);
}

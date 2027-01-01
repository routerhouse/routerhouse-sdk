// Builds the hosted, version-pinned files that routerhouse.xyz serves, so a site can use RouterHouse with no npm:
//
//   /sdk/<version>/routerhouse-sdk.mjs      @routerhouse/sdk as one ES module        import { RouterHouse } from '…'
//   /sdk/<version>/routerhouse-sdk.js       the same as a classic script             window.RouterHouseSDK
//   /sdk/<version>/routerhouse-widget.js    <routerhouse-swap> (classic script)
//   /sdk/<version>/routerhouse-widget-solana.js   its Solana part, loaded by the widget itself (never by hand)
//   /sdk/<version>/routerhouse-widget-marks.js    the wallet marks of its phone list, loaded the same way
//   /sdk/<version>/routerhouse-kit.js       the Kit parts (classic script)
//   /sdk/manifest.json                      every file with its size and SRI hash (sha384), and which version is latest
//   /w.js                                   the latest widget (short cache; for pages that accept moving with releases)
//
// A versioned path never changes once it is released: hosted/lock.json holds the hash of every released file, and
// this build fails when a released version would get different bytes (bump the package version instead).
//
//   node tools/build-hosted.mjs              build into hosted-dist/ and check it against the lock
//   node tools/build-hosted.mjs --release    also write the hashes of this build into hosted/lock.json
//   node tools/build-hosted.mjs --out <dir>
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ORIGIN = 'https://routerhouse.xyz';
export const LOCK = join(root, 'hosted/lock.json');
const pkg = (p) => JSON.parse(readFileSync(join(root, 'packages', p, 'package.json'), 'utf8'));
export const sri = (buf) => 'sha384-' + createHash('sha384').update(buf).digest('base64');
const lf = (buf) => Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');

/** The hosted files as { path, package, version, format, global?, bytes(Buffer) }. Needs `npm run build` first. */
export async function hostedFiles() {
  const sdk = pkg('sdk'); const widget = pkg('widget');
  const banner = (name, v) => `/*! ${name} ${v} | MIT | RouterHouse by Gully Core | ${ORIGIN}/sdk/manifest.json */`;
  const bundle = async (format, globalName) => {
    const r = await build({
      entryPoints: [join(root, 'packages/sdk/dist/index.js')], bundle: true, format, globalName, minify: true, write: false,
      target: 'es2020', platform: 'browser', legalComments: 'none', charset: 'utf8', banner: { js: banner('@routerhouse/sdk', sdk.version) },
    });
    return Buffer.from(r.outputFiles[0].contents);
  };
  const widgetFile = (f) => { const p = join(root, 'packages/widget/dist', f); if (!existsSync(p)) throw new Error(`${p} is missing: run npm run build first`); return lf(readFileSync(p)); };
  // The token box: an ES module entry plus its lazy chunks (the chart engines); the chunks are imported by relative path, so they sit beside it.
  const tdir = join(root, 'packages/widget/dist/token');
  if (!existsSync(tdir)) throw new Error(`${tdir} is missing: run npm run build first`);
  const tokenFiles = readdirSync(tdir).filter((n) => /^(routerhouse-token|routerhouse-token-solana|chunk-[A-Z0-9]+)\.js(\.LEGAL\.txt)?$/.test(n)).sort()
    .map((n) => ({ path: `sdk/${widget.version}/${n}`, package: '@routerhouse/widget', version: widget.version, format: n.endsWith('.txt') ? 'text' : 'esm', ...(n === 'routerhouse-token.js' ? { element: 'routerhouse-token' } : {}), bytes: lf(readFileSync(join(tdir, n))) }));
  return [
    { path: `sdk/${sdk.version}/routerhouse-sdk.mjs`, package: '@routerhouse/sdk', version: sdk.version, format: 'esm', bytes: await bundle('esm') },
    { path: `sdk/${sdk.version}/routerhouse-sdk.js`, package: '@routerhouse/sdk', version: sdk.version, format: 'script', global: 'RouterHouseSDK', bytes: await bundle('iife', 'RouterHouseSDK') },
    { path: `sdk/${widget.version}/routerhouse-widget.js`, package: '@routerhouse/widget', version: widget.version, format: 'script', element: 'routerhouse-swap', bytes: widgetFile('routerhouse-widget.js') },
    // loaded by routerhouse-widget.js on Solana only, by the hash written into it
    { path: `sdk/${widget.version}/routerhouse-widget-solana.js`, package: '@routerhouse/widget', version: widget.version, format: 'script', global: 'RouterHouse_solana', bytes: widgetFile('routerhouse-widget-solana.js') },
    { path: `sdk/${widget.version}/routerhouse-widget-marks.js`, package: '@routerhouse/widget', version: widget.version, format: 'script', global: 'RouterHouse_marks', bytes: widgetFile('routerhouse-widget-marks.js') },
    { path: `sdk/${widget.version}/routerhouse-kit.js`, package: '@routerhouse/widget', version: widget.version, format: 'script', bytes: widgetFile('routerhouse-kit.js') },
    ...tokenFiles,
  ];
}

export function manifest(files) {
  const entry = (f) => ({ path: '/' + f.path, url: `${ORIGIN}/${f.path}`, package: f.package, version: f.version, format: f.format, ...(f.global ? { global: f.global } : {}), ...(f.element ? { element: f.element } : {}), bytes: f.bytes.length, integrity: sri(f.bytes) });
  const w = files.find((f) => f.path.endsWith('/routerhouse-widget.js'));
  const s = files.find((f) => f.path.endsWith('/routerhouse-sdk.mjs'));
  return {
    name: 'RouterHouse hosted builds',
    note: 'Versioned paths never change. Pin them with the integrity value. /w.js follows the latest widget and has no fixed hash.',
    license: 'MIT',
    latest: { sdk: s.version, widget: w.version },
    alias: { '/w.js': '/' + w.path },
    files: files.map(entry),
    snippets: {
      widget: `<script src="${ORIGIN}/${w.path}" integrity="${sri(w.bytes)}" crossorigin="anonymous" defer></script>\n<routerhouse-swap chain="8453" sell="ETH" buy="USDC"></routerhouse-swap>`,
      coin: `<script src="${ORIGIN}/${w.path}" integrity="${sri(w.bytes)}" crossorigin="anonymous" defer></script>\n<routerhouse-swap chain="8453" buy="0xYourToken" lock="buy"></routerhouse-swap>`,
      buy: `<script src="${ORIGIN}/${w.path}" integrity="${sri(w.bytes)}" crossorigin="anonymous" defer></script>\n<routerhouse-buy chain="8453" buy="0xYourToken"></routerhouse-buy>`,
      token: `<script type="module" src="${ORIGIN}/sdk/${w.version}/routerhouse-token.js"></script>\n<routerhouse-token chain="base" token="0xYourToken"></routerhouse-token>`,
      sdk: `<script type="module">\n  import { RouterHouse } from '${ORIGIN}/${s.path}';\n  const rh = new RouterHouse();\n</script>`,
    },
  };
}

/** Problems when a released version would change. lock = { "<path>": "<sha384>" } */
export function lockProblems(files, lock) {
  return files.filter((f) => lock[f.path] && lock[f.path] !== sri(f.bytes)).map((f) => `${f.path} is released with ${lock[f.path]} but this build gives ${sri(f.bytes)}: bump the ${f.package} version instead of changing a released file`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const oi = args.indexOf('--out');
  const out = oi >= 0 ? args[oi + 1] : join(root, 'hosted-dist');
  const files = await hostedFiles();
  const lock = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, 'utf8')).files : {};
  const bad = lockProblems(files, lock);
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  rmSync(out, { recursive: true, force: true });
  for (const f of files) { mkdirSync(dirname(join(out, f.path)), { recursive: true }); writeFileSync(join(out, f.path), f.bytes); }
  const m = manifest(files);
  writeFileSync(join(out, 'sdk/manifest.json'), JSON.stringify(m, null, 2) + '\n');
  writeFileSync(join(out, 'w.js'), files.find((f) => f.path.endsWith('/routerhouse-widget.js')).bytes);
  if (args.includes('--release')) {
    mkdirSync(dirname(LOCK), { recursive: true });
    const next = { ...lock }; for (const f of files) next[f.path] = sri(f.bytes);
    writeFileSync(LOCK, JSON.stringify({ note: 'Hashes of released hosted files. A released path never changes: tools/build-hosted.mjs fails if it would.', files: Object.fromEntries(Object.entries(next).sort()) }, null, 2) + '\n');
    console.log(`lock written: ${Object.keys(next).length} files`);
  }
  for (const f of m.files) console.log(`${f.path}  ${f.bytes} B  ${f.integrity}`);
  console.log(`wrote ${out}`);
}

// Keeps the hosted-build pins (path + SRI hash) in examples, the WordPress plugin and docs equal to the build.
//   node tools/hosted-pins.mjs           rewrite the pins
//   node tools/hosted-pins.mjs --check   exit 1 when a pin is stale (also a test)
// A pin is a hosted path ("sdk/<version>/routerhouse-widget.js") and, within 400 characters after it, a sha384 value.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostedFiles, sri } from './build-hosted.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PINNED = [
  'examples/html-hosted/index.html',
  'examples/vite-swap/scripts/get-sdk.mjs',
  'integrations/wordpress/routerhouse-swap/routerhouse-swap.php',
  'docs/distribution/hosted-builds.md',
  'docs/distribution/kits/launchpads.md',
  'README.md',
  'packages/widget/README.md',
  'docs/quickstart/token-box.md',
  'examples/token-chart/README.md',
];
export function repin(text, files) {
  for (const f of files) {
    const name = f.path.split('/').pop().replace(/\./g, '\\.');
    const re = new RegExp(`sdk/[0-9][0-9A-Za-z.\\-]*/${name}((?:(?!sdk/[0-9])[\\s\\S]){0,400}?)sha384-[A-Za-z0-9+/=]{64}`, 'g');
    text = text.replace(re, (_m, mid) => `${f.path}${mid}${sri(f.bytes)}`);
    text = text.replace(new RegExp(`sdk/[0-9][0-9A-Za-z.\\-]*/${name}`, 'g'), f.path);
    // the same file on jsDelivr, served from the npm package
    const npm = f.path.match(/^sdk\/([^/]+)\/(routerhouse-(?:widget|kit|token)\.js)$/); if (!npm) continue;
    const dir = npm[2] === 'routerhouse-token.js' ? 'dist/token/' : 'dist/';
    const at = `@routerhouse/widget@${npm[1]}/${dir}${npm[2]}`;
    const old = `@routerhouse/widget@[0-9][0-9A-Za-z.\\-]*/${dir}${name}`;
    text = text.replace(new RegExp(`${old}((?:(?!@routerhouse/)[\\s\\S]){0,400}?)sha384-[A-Za-z0-9+/=]{64}`, 'g'), (_m, mid) => `${at}${mid}${sri(f.bytes)}`);
    text = text.replace(new RegExp(old, 'g'), at);
  }
  const v = files.find((f) => /^sdk\/[0-9]/.test(f.path))?.path.split('/')[1];
  if (v) text = text.replace(/@routerhouse\/sdk@[0-9][0-9A-Za-z.\-]*\/dist\/index\.js/g, `@routerhouse/sdk@${v}/dist/index.js`);
  return text;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = await hostedFiles();
  const stale = [];
  for (const p of PINNED) {
    const was = readFileSync(join(root, p), 'utf8'); const now = repin(was, files);
    if (was !== now) { stale.push(p); if (!process.argv.includes('--check')) writeFileSync(join(root, p), now); }
  }
  if (process.argv.includes('--check') && stale.length) { console.error(`stale hosted pins in: ${stale.join(', ')} (run node tools/hosted-pins.mjs)`); process.exit(1); }
  console.log(stale.length ? `repinned ${stale.join(', ')}` : `hosted pins are current (${PINNED.length} files)`);
}

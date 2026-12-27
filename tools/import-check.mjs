// Installs the packed @routerhouse/sdk tarball into an empty project and imports every export path by its package name,
// in ESM and in CommonJS, as a user would after `npm install @routerhouse/sdk`. Also checks `npm pack --dry-run` of every
// published package lists each file its package.json points at. Run after npm run build: node tools/import-check.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../', import.meta.url);
const win = process.platform === 'win32';
const npm = win ? 'npm.cmd' : 'npm';
const sh = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', shell: win, stdio: ['ignore', 'pipe', 'pipe'] });
const fails = [];

// 1) npm pack --dry-run: every path main/module/types/exports/bin names is in the tarball
const PKGS = ['packages/sdk', 'packages/react', 'packages/widget', 'packages/react-native', 'packages/cli', 'packages/create-routerhouse'];
const targets = (x, out = []) => { if (typeof x === 'string') out.push(x); else if (x && typeof x === 'object') for (const v of Object.values(x)) targets(v, out); return out; };
for (const dir of PKGS) {
  const pkg = JSON.parse(readFileSync(new URL(`${dir}/package.json`, ROOT), 'utf8'));
  const files = new Set(JSON.parse(sh(npm, ['pack', '--dry-run', '--json', '-w', pkg.name], ROOT))[0].files.map((f) => f.path));
  const want = [pkg.main, pkg.module, pkg.types, ...targets(pkg.exports), ...targets(pkg.bin)].filter((p) => p && p !== './package.json').map((p) => p.replace(/^\.\//, ''));
  for (const w of new Set(want)) if (!files.has(w)) fails.push(`${pkg.name}: npm pack does not ship ${w}`);
  console.log(`${pkg.name}: npm pack --dry-run lists ${files.size} files, ${new Set(want).size} entry points present`);
}

// 2) the SDK tarball installed by name: ESM import + CommonJS require of every export path
const tmp = mkdtempSync(join(tmpdir(), 'rh-import-'));
try {
  const packed = JSON.parse(sh(npm, ['pack', '--json', '--pack-destination', tmp, '-w', '@routerhouse/sdk'], ROOT))[0];
  writeFileSync(join(tmp, 'package.json'), JSON.stringify({ name: 'import-check', private: true, version: '0.0.0' }));
  sh(npm, ['install', '--no-audit', '--no-fund', '--ignore-scripts', join(tmp, packed.filename)], tmp);
  const subs = ['', '/viem', '/ethers', '/solana', '/extra', '/quote-stream'];
  const esm = `${subs.map((s, i) => `import * as m${i} from '@routerhouse/sdk${s}';`).join('\n')}
const all = [${subs.map((_s, i) => `m${i}`).join(', ')}];
if (typeof m0.RouterHouse !== 'function' || typeof m0.verifyWebhook !== 'function') throw new Error('ESM: core exports missing');
if (typeof m1.viemSender !== 'function' || typeof m2.ethersSender !== 'function' || typeof m3.executeSolanaOrder !== 'function' || typeof m4.bridgeQuote !== 'function') throw new Error('ESM: adapter exports missing');
console.log('ESM ok:', all.map((m) => Object.keys(m).length).join(','));`;
  writeFileSync(join(tmp, 'esm.mjs'), esm);
  const cjs = `const subs = ${JSON.stringify(subs)};
const m = subs.map((s) => require('@routerhouse/sdk' + s));
if (typeof m[0].RouterHouse !== 'function' || typeof m[1].viemSender !== 'function' || typeof m[3].executeSolanaOrder !== 'function' || typeof m[4].bridgeQuote !== 'function') throw new Error('CJS: exports missing');
console.log('CJS ok:', m.map((x) => Object.keys(x).length).join(','));`;
  writeFileSync(join(tmp, 'cjs.cjs'), cjs);
  console.log(sh(process.execPath, ['esm.mjs'], tmp).trim());
  console.log(sh(process.execPath, ['cjs.cjs'], tmp).trim());
} catch (e) {
  fails.push(`import check: ${(e.stderr || e.stdout || e.message).toString().trim()}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
console.log('import check: all export paths load by package name in ESM and CommonJS');

// Pre-publish package checks, run on built packages (npm run build first): `npm run check:pkg`.
// For each package: packs it, checks the file list (only dist/bin, README, CHANGELOG, LICENSE, package.json; no tests,
// sources, maps, env files or keys), no workspace:/file:/link: dependencies, no install scripts, then publint and, for
// importable libraries, attw ("are the types wrong") on the tarball. Exit 1 on any finding.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../', import.meta.url);
const PKGS = [
  { dir: 'packages/sdk', attw: true },
  { dir: 'packages/react', attw: true },
  // ./script, ./kit-script and ./token-script are IIFE/lazy-chunk files for <script> tags (unpkg/jsdelivr), not modules to import: attw skips them.
  { dir: 'packages/widget', attw: true, attwArgs: ['--exclude-entrypoints', './script', './kit-script', './token-script'], allow: /^(THIRD-PARTY-NOTICES\.txt|dist\/token\/[A-Za-z0-9._-]+)$/ },
  { dir: 'packages/react-native', attw: true },
  { dir: 'packages/mcp', attw: false, allow: /^server\.json$/ },
  { dir: 'packages/cli', attw: false },
  { dir: 'packages/create-routerhouse', attw: false },
  // experimental, published on the npm dist-tag `experimental` only; plain JS sources (no build)
  { dir: 'packages/stealth', attw: false, allow: /^src\/[a-z]+\.js$/ },
];
// create-routerhouse also ships templates/<name>/... (copies of examples/, no dot files, no tests: tools/sync-templates.mjs)
const ALLOWED = /^(package\.json|README\.md|CHANGELOG\.md|LICENSE|skills\/routerhouse\/(scripts\/)?[A-Za-z]+\.(md|mjs)|dist\/[^/]+\.(js|cjs|d\.ts|d\.cts)|bin\/[^/]+\.mjs|templates\/[a-z]+\/([a-z0-9_-]+\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*)$/;
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

const out = mkdtempSync(join(tmpdir(), 'rh-pack-'));
const findings = [];
const report = [];
for (const p of PKGS) {
  const pkg = JSON.parse(readFileSync(new URL(`${p.dir}/package.json`, ROOT), 'utf8'));
  const row = { name: pkg.name, files: 'ok', deps: 'ok', scripts: 'ok', publint: 'ok', attw: p.attw ? 'ok' : 'n/a (bin only)' };
  const bad = (k, msg) => { row[k] = 'FAIL'; findings.push(`${pkg.name}: ${msg}`); };
  for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [d, v] of Object.entries(pkg[field] ?? {})) if (/^(workspace|file|link|git|github):|^\.|\//.test(String(v))) bad('deps', `${field}.${d} = ${v} (not a registry range)`);
  }
  for (const s of ['preinstall', 'install', 'postinstall', 'prepare']) if (pkg.scripts?.[s]) bad('scripts', `has a ${s} script`);
  for (const k of ['license', 'repository', 'homepage', 'bugs', 'author', 'engines', 'description', 'keywords']) if (!pkg[k]) bad('files', `package.json lacks ${k}`);
  const packed = JSON.parse(sh(npm, ['pack', '--json', '--pack-destination', out, '-w', pkg.name]))[0];
  for (const f of packed.files) if (!ALLOWED.test(f.path) && !p.allow?.test(f.path)) bad('files', `ships ${f.path}`);
  for (const need of ['README.md', 'LICENSE', 'CHANGELOG.md']) if (!packed.files.some((f) => f.path === need)) bad('files', `does not ship ${need}`);
  const tgz = join(out, packed.filename);
  try { sh(npx, ['publint', '--strict', tgz]); } catch (e) { bad('publint', `publint: ${(e.stdout || e.message).trim()}`); }
  if (p.attw) {
    try { sh(npx, ['attw', tgz, '--format', 'table-flipped', '--profile', 'node16', ...(p.attwArgs ?? [])]); } catch (e) { bad('attw', `attw: ${(e.stdout || e.message).trim()}`); }
  }
  row.size = `${(packed.size / 1024).toFixed(1)} kB packed, ${packed.files.length} files`;
  report.push(row);
}
rmSync(out, { recursive: true, force: true });
console.table(report);
if (findings.length) { console.error(findings.join('\n')); process.exit(1); }
console.log('all packages pass');

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { create, parse, RANGES, FALLBACK_CHAINS, findChain, loadChains, PUBLISHED, TEMPLATES, FOLDER_TEMPLATES, WIDGET_FILE } from '../bin/create.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'crh-'));
const ver = (p) => JSON.parse(readFileSync(new URL(`../../${p}/package.json`, import.meta.url), 'utf8')).version;

test('ranges follow the packages in this repo', () => {
  const [ma, mi] = ver('sdk').split('.');
  assert.equal(RANGES.sdk, `^${ma}.${mi}.0`);
  assert.equal(RANGES.widget, ver('widget').split('.').slice(0, 2).join('.'));
});

test('node template', () => {
  const d = tmp();
  const r = create(parse(['My App']), d);
  assert.equal(r.name, 'my-app');
  const pkg = JSON.parse(readFileSync(join(r.dir, 'package.json'), 'utf8'));
  if (PUBLISHED.sdk) assert.equal(pkg.dependencies['@routerhouse/sdk'], RANGES.sdk);
  else assert.equal(pkg.dependencies, undefined, 'only published packages: no @routerhouse dependency before the SDK is on npm');
  assert.match(readFileSync(join(r.dir, 'quote.mjs'), 'utf8'), /process\.env\.CHAIN \?\? 8453/);
  assert.ok(existsSync(join(r.dir, '.env.example')));
  assert.match(readFileSync(join(r.dir, '.gitignore'), 'utf8'), /\.env/);
});

test('web template on elysium', () => {
  const r = create(parse(['w', '--template', 'web', '--chain', 'elysium']), tmp());
  const html = readFileSync(join(r.dir, 'index.html'), 'utf8');
  assert.match(html, /chain="99901"/);
  if (PUBLISHED.widget) assert.ok(html.includes(`@routerhouse/widget@${RANGES.widget}/dist/routerhouse-widget.js`), "the published widget from npm (unpkg)");
  else { assert.ok(html.includes(`src="./${WIDGET_FILE}"`), 'the widget file copied from app.routerhouse.xyz'); assert.ok(existsSync(join(r.dir, 'get-widget.mjs'))); }
});

test('refuses a non-empty folder, unknown template and chain', () => {
  const d = tmp(); mkdirSync(join(d, 'x')); writeFileSync(join(d, 'x', 'a'), '1');
  assert.throws(() => create(parse(['x']), d), /not empty/);
  assert.throws(() => create(parse(['y', '--template', 'vue']), d), /unknown template/);
  assert.throws(() => create(parse(['y', '--chain', 'mars']), d), /unknown chain/);
});

test('runs through a bin symlink (npm create path)', (t) => {
  const d = tmp();
  const link = join(d, 'create-routerhouse');
  try { symlinkSync(new URL('../bin/create.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), link); } catch { t.skip('no symlinks here'); return; }
  execFileSync(process.execPath, [link, 'app'], { cwd: d, stdio: 'pipe' });
  assert.ok(existsSync(join(d, 'app', 'quote.mjs')));
});

test('built-in chain list equals the SDK generated fallback (drift)', () => {
  const src = readFileSync(new URL('../../sdk/src/chains.generated.ts', import.meta.url), 'utf8');
  const ids = [...src.matchAll(/chainId: (\d+), name: "([^"]+)", family: "(\w+)", nativeToken: "([^"]+)"/g)].map((m) => ({ chainId: Number(m[1]), name: m[2], family: m[3], nativeToken: m[4] }));
  assert.ok(ids.length >= 5);
  assert.deepEqual(FALLBACK_CHAINS, ids);
});

test('every served chain makes a node starter (Anubis and Elysium included), by name or id', () => {
  for (const c of FALLBACK_CHAINS) {
    const r = create(parse([`a${c.chainId}`, '--chain', String(c.chainId)]), tmp());
    assert.match(readFileSync(join(r.dir, 'quote.mjs'), 'utf8'), new RegExp(`CHAIN \\?\\? ${c.chainId}`));
  }
  assert.equal(findChain('anubis').chainId, 6714);
  assert.equal(findChain('elysium').chainId, 99901);
  assert.equal(findChain('kinetiq-elysium').chainId, 99901);
});

test('a chain only the live API serves is accepted without a code change', async () => {
  const chains = await loadChains(async () => new Response(JSON.stringify({ chains: [...FALLBACK_CHAINS, { chainId: 42161, name: 'Arbitrum One', family: 'evm', nativeToken: 'ETH', status: 'live' }] })));
  const r = create(parse(['arb', '--chain', 'arbitrum']), tmp(), chains);
  assert.equal(r.chain.chainId, 42161);
  const off = await loadChains(async () => { throw new TypeError('offline'); });
  assert.deepEqual(off, FALLBACK_CHAINS);
});

test('folder templates: copies of the examples, named, with .gitignore restored, no test files', () => {
  for (const t of FOLDER_TEMPLATES) {
    const r = create(parse([`f-${t}`, '--template', t]), tmp());
    assert.ok(r.files.length >= 3, t);
    assert.ok(!r.files.some((f) => /test|fixtures/.test(f)), `${t}: no test files`);
    assert.ok(r.files.includes('.gitignore') && !r.files.includes('_gitignore'), `${t}: .gitignore`);
    if (existsSync(join(r.dir, 'package.json'))) {
      const pkg = JSON.parse(readFileSync(join(r.dir, 'package.json'), 'utf8'));
      assert.equal(pkg.name, `f-${t}`);
      for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) assert.ok(!dep.startsWith('@routerhouse/') || PUBLISHED.sdk, `${t}: ${dep} is not on npm yet`);
    }
  }
  assert.deepEqual(TEMPLATES.slice(0, 2), ['node', 'web']);
});

test('templates are equal to the examples (tools/sync-templates.mjs --check)', () => {
  execFileSync(process.execPath, [new URL('../../../tools/sync-templates.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), '--check'], { stdio: 'pipe' });
});

test('--version and --help: plain on a pipe and with NO_COLOR; the mark, name and links on a colour terminal', async () => {
  const { VERSION, MARK, LINKS, banner, bannerOn, versionLine } = await import('../bin/create.mjs');
  const bin = new URL('../bin/create.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
  const run = (args, env = {}) => execFileSync(process.execPath, [bin, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
  assert.equal(VERSION, ver('create-routerhouse'));
  assert.equal(run(['--version']), `create-routerhouse ${VERSION} · https://docs.routerhouse.xyz\n`);
  assert.equal(run(['-v']), `${versionLine()}\n`);
  const help = run(['--help']);
  assert.doesNotMatch(help, /\x1b\[/);
  assert.ok(help.startsWith('create-routerhouse: start a RouterHouse by Gully Core project'));
  assert.ok(help.includes(`Site: ${LINKS.site}`) && help.includes(`Docs: ${LINKS.docs}`));
  assert.equal(bannerOn({ isTTY: true }, {}), true);
  assert.equal(bannerOn({ isTTY: false }, {}), false);
  assert.equal(bannerOn({ isTTY: true }, { NO_COLOR: '1' }), false);
  assert.equal(bannerOn({ isTTY: true }, { TERM: 'dumb' }), false);
  assert.equal(banner(false), '');
  const plain = banner(true).replace(/\x1b\[[0-9;]*m/g, '').split('\n');
  assert.equal(MARK.length, 6);
  MARK.forEach((row, i) => assert.ok(plain[i].startsWith(`  ${row}`), row));
  for (const x of ['RouterHouse create-routerhouse', `v${VERSION}`, LINKS.site, LINKS.docs]) assert.ok(plain.join('\n').includes(x), x);
  assert.match(run(['--version'], { FORCE_COLOR: '1' }), /\x1b\[1;38;2;253;119;22m/);
  assert.doesNotMatch(run(['--help'], { FORCE_COLOR: '1', NO_COLOR: '1' }), /\x1b\[/);
});

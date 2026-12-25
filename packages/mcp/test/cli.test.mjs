// The command line: --help and --version answer and exit; no banner on a pipe or with NO_COLOR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../dist/server.js';
import { MARK, LINKS, banner, bannerOn, versionLine } from '../dist/brand.js';
import { keyFromEnv } from '../dist/cli-main.js';

const bin = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (args, env = {}) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', timeout: 20_000, env: { PATH: process.env.PATH, ...env } });

test('--version: one line on stdout, then exit (it does not start the server)', () => {
  const r = run(['--version']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, `routerhouse-mcp ${VERSION} · https://docs.routerhouse.xyz/ai-agents/\n`);
  assert.equal(r.stderr, '');
  assert.equal(run(['-v']).stdout, `${versionLine(VERSION)}\n`);
});

test('--help: on stderr, plain on a pipe, with the site and the docs', () => {
  const r = run(['--help']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.doesNotMatch(r.stderr, /\x1b\[/);
  assert.ok(r.stderr.startsWith(`routerhouse mcp ${VERSION}: `));
  assert.ok(r.stderr.includes(`Site: ${LINKS.site}`) && r.stderr.includes(`Docs: ${LINKS.docs}`));
});

test('banner: the six mark lines in kit colours, only on a colour terminal', () => {
  assert.equal(bannerOn({ isTTY: true }, {}), true);
  assert.equal(bannerOn({ isTTY: false }, {}), false);
  assert.equal(bannerOn({ isTTY: true }, { NO_COLOR: '1' }), false);
  assert.equal(bannerOn({ isTTY: true }, { TERM: 'dumb' }), false);
  assert.equal(bannerOn(undefined, { FORCE_COLOR: '1' }), true);
  assert.equal(banner(false, VERSION), '');
  const b = banner(true, VERSION);
  const plain = b.replace(/\x1b\[[0-9;]*m/g, '').split('\n');
  assert.equal(MARK.length, 6);
  MARK.forEach((row, i) => assert.ok(plain[i].startsWith(`  ${row}`), row));
  assert.match(b, /\x1b\[1;38;2;253;119;22m/);
  for (const x of ['RouterHouse MCP server', `v${VERSION}`, LINKS.site, LINKS.docs]) assert.ok(plain.join('\n').includes(x), x);
  assert.match(run(['--version'], { FORCE_COLOR: '1' }).stdout, /\x1b\[/);
  assert.doesNotMatch(run(['--version'], { FORCE_COLOR: '1', NO_COLOR: '1' }).stdout, /\x1b\[/);
});

test('key from the environment: ROUTERHOUSE_API_KEY, then RAILHAUS_KEY, then the old GULLY_RPC_KEY; the help names the Railhaus one', () => {
  assert.equal(keyFromEnv({}), undefined);
  assert.equal(keyFromEnv({ RAILHAUS_KEY: 'h' }), 'h');
  assert.equal(keyFromEnv({ GULLY_RPC_KEY: 'g' }), 'g', 'the old name is still read');
  assert.equal(keyFromEnv({ GULLY_RPC_KEY: 'g', RAILHAUS_KEY: 'h' }), 'h');
  assert.equal(keyFromEnv({ RAILHAUS_KEY: 'h', ROUTERHOUSE_API_KEY: 'r' }), 'r');
  const help = run(['--help']).stderr;
  assert.ok(help.includes('RAILHAUS_KEY') && !help.includes('GULLY_RPC_KEY'));
});

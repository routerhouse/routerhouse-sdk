import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, parseArgs, isMainModule, VERSION } from '../dist/cli.js';
import { styleFor, banner } from '../dist/brand.js';
import { RouterHouse } from '@routerhouse/sdk';

const KEY = 'gk_live_abcdefghijklmnop1234';
const cfg = () => join(mkdtempSync(join(tmpdir(), 'rhcli-')), 'config.json');
const client = (opts = {}) => new RouterHouse({ apiKey: opts.key, fetch: async (url, init) => {
  if (opts.fail) return new Response(JSON.stringify({ error: { code: 'INVALID_KEY', message: `key ${KEY} refused` } }), { status: 401 });
  return new Response(JSON.stringify({ chains: [{ name: 'Base', chainId: 8453, status: 'live', venues: 8, routerFeeBps: 15 }] }), { status: 200, headers: { 'x-ratelimit-tier': 'developer', 'x-ratelimit-limit': '20', 'x-ratelimit-remaining': '19' } });
} });
const capture = () => { const l = []; return { l, out: (x) => l.push(x), text: () => l.join('\n') }; };

test('version comes from package.json', () => {
  assert.equal(VERSION, JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
});

test('bare routerhouse shows the welcome screen (mark, what it does, every link); --help stays compact', async () => {
  const a = capture();
  assert.equal(await run([], { out: a.out, env: { ROUTERHOUSE_CONFIG: cfg() }, isTTY: false }), 0);
  assert.match(a.text(), /RouterHouse by Gully Core/);
  assert.match(a.text(), /every venue we route on a chain/); // never "every venue on a chain": venues we do not route are not compared
  for (const u of ['https://routerhouse.xyz', 'https://docs.routerhouse.xyz/', 'https://blog.routerhouse.xyz/', 'https://status.routerhouse.xyz', 'https://x.com/RouterHouse', 'https://discord.gg/nN5ZBJpZVm', 'https://t.me/Router_House', 'https://t.me/routerhousebot', 'https://github.com/routerhouse', 'https://www.youtube.com/@Router_House', 'https://linktr.ee/routerhouse']) assert.ok(a.text().includes(u), u);
  assert.doesNotMatch(a.text(), /\x1b\[/); // plain without a TTY
  const h = capture();
  assert.equal(await run(['--help'], { out: h.out, env: { ROUTERHOUSE_CONFIG: cfg() }, isTTY: false }), 0);
  assert.match(h.text(), /^╱╲ RouterHouse v/);
  assert.doesNotMatch(h.text(), /t\.me\/routerhousebot/); // the welcome links are not in --help
  const b = capture();
  await run([], { out: b.out, env: { ROUTERHOUSE_CONFIG: cfg(), FORCE_COLOR: '1' }, isTTY: false });
  assert.match(b.text(), /\x1b\[1;38;2;253;119;22m/); // ember #FD7716 from the kit tokens
  const j = capture();
  await run(['--json'], { out: j.out, env: { ROUTERHOUSE_CONFIG: cfg() } });
  assert.doesNotThrow(() => JSON.parse(j.text())); // --json: no welcome screen
});

test('no hosted MCP address is named while mcp.routerhouse.xyz is not deployed', async () => {
  const h = capture();
  await run(['--help'], { out: h.out, env: { ROUTERHOUSE_CONFIG: cfg() }, isTTY: false });
  assert.doesNotMatch(h.text(), /mcp\.routerhouse\.xyz/);
});

test('NO_COLOR and --json win over a TTY', () => {
  assert.equal(styleFor({ isTTY: true, env: { NO_COLOR: '1' } }).color, false);
  assert.equal(styleFor({ isTTY: true, json: true, env: {} }).color, false);
  assert.equal(styleFor({ isTTY: true, env: { TERM: 'dumb' } }).color, false);
  assert.equal(styleFor({ isTTY: true, env: {} }).color, true);
  assert.doesNotMatch(banner({ color: false }, '1.0.0'), /\x1b/);
});

test('json output has no hints and no colour', async () => {
  const a = capture();
  assert.equal(await run(['chains', '--json'], { out: a.out, env: { ROUTERHOUSE_CONFIG: cfg(), FORCE_COLOR: '1' }, client: client() }), 0);
  assert.equal(a.l.length, 1);
  assert.equal(JSON.parse(a.l[0])[0].chainId, 8453);
});

test('human output ends with one next-step hint', async () => {
  const a = capture();
  await run(['chains'], { out: a.out, env: { ROUTERHOUSE_CONFIG: cfg() }, client: client(), isTTY: false });
  assert.match(a.l.at(-1), /^next: routerhouse venues/);
});

test('keys set reads stdin, stores 0600, never prints the key; status and check do not print it', async () => {
  const path = cfg(); const env = { ROUTERHOUSE_CONFIG: path };
  const a = capture();
  assert.equal(await run(['keys', 'set'], { out: a.out, env, readSecret: async () => KEY + '\n' }), 0);
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).apiKey, KEY);
  if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o777, 0o600);
  const b = capture();
  await run(['keys', 'status'], { out: b.out, env });
  await run(['keys', 'check'], { out: b.out, env, client: client({ key: KEY }) });
  await run(['doctor'], { out: b.out, env, client: client({ key: KEY }), nodeVersion: '22.1.0' });
  for (const t of [a.text(), b.text()]) assert.ok(!t.includes(KEY), 'key printed');
  assert.match(b.text(), /key set/);
  assert.match(b.text(), /tier developer/);
});

test('keys set refuses the key on the command line', async () => {
  const a = capture();
  assert.equal(await run(['keys', 'set', '--api-key', KEY], { out: a.out, env: { ROUTERHOUSE_CONFIG: cfg() } }), 2);
  assert.ok(!a.text().includes(KEY));
});

test('a refused key: doctor fails, the key is scrubbed from the error', async () => {
  const a = capture();
  const c = await run(['doctor', '--json'], { out: a.out, env: { ROUTERHOUSE_CONFIG: cfg(), ROUTERHOUSE_API_KEY: KEY }, client: client({ key: KEY, fail: true }), nodeVersion: '22.0.0' });
  assert.equal(c, 1);
  assert.ok(!a.text().includes(KEY));
  const j = JSON.parse(a.l[0]);
  assert.equal(j.checks.find((x) => x.name === 'key accepted').ok, false);
});

test('key order: flag, ROUTERHOUSE_API_KEY, RAILHAUS_KEY, the old GULLY_RPC_KEY, settings', async () => {
  const path = cfg();
  await run(['keys', 'set'], { out: () => {}, env: { ROUTERHOUSE_CONFIG: path }, readSecret: async () => KEY });
  const src = async (env) => { const a = capture(); await run(['keys', 'status', '--json'], { out: a.out, env: { ROUTERHOUSE_CONFIG: path, ...env } }); return JSON.parse(a.l[0]).source; };
  assert.equal(await src({}), 'settings');
  assert.equal(await src({ RAILHAUS_KEY: 'h'.repeat(20) }), 'RAILHAUS_KEY');
  assert.equal(await src({ GULLY_RPC_KEY: 'g'.repeat(20) }), 'GULLY_RPC_KEY', 'the old name is still read');
  assert.equal(await src({ GULLY_RPC_KEY: 'g'.repeat(20), RAILHAUS_KEY: 'h'.repeat(20) }), 'RAILHAUS_KEY');
  assert.equal(await src({ RAILHAUS_KEY: 'h'.repeat(20), ROUTERHOUSE_API_KEY: 'r'.repeat(20) }), 'ROUTERHOUSE_API_KEY');
  assert.equal(await src({ GULLY_RPC_KEY: 'g'.repeat(20), ROUTERHOUSE_API_KEY: 'r'.repeat(20) }), 'ROUTERHOUSE_API_KEY');
  await run(['keys', 'remove'], { out: () => {}, env: { ROUTERHOUSE_CONFIG: path } });
  assert.equal(existsSync(path), false);
});

test('init saves a default chain used by later commands', async () => {
  const path = cfg(); const seen = [];
  assert.equal(await run(['init', '--chain', '99901'], { out: () => {}, env: { ROUTERHOUSE_CONFIG: path } }), 0);
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).chain, 'elysium');
  const c = new RouterHouse({ fetch: async (u) => { seen.push(String(u)); return new Response(JSON.stringify({ chainId: 99901, venues: [] }), { status: 200 }); } });
  assert.equal(await run(['venues'], { out: () => {}, env: { ROUTERHOUSE_CONFIG: path }, client: c }), 0);
  assert.ok(seen.some((u) => /\/v1\/chains\/99901\/venues/.test(u)), seen.join(' '));
  assert.equal(await run(['init', '--base-url', 'http://evil.example'], { out: () => {}, env: { ROUTERHOUSE_CONFIG: path } }), 2);
});

test('doctor: old Node fails', async () => {
  const a = capture();
  assert.equal(await run(['doctor', '--json'], { out: a.out, env: { ROUTERHOUSE_CONFIG: cfg() }, client: client(), nodeVersion: '16.20.0' }), 1);
});

test('venue check is a placeholder until the registry checker ships (exit 75)', async () => {
  const a = capture();
  assert.equal(await run(['venue', 'check', '--chain', 'elysium', '--address', '0x' + '2'.repeat(40), '--json'], { out: a.out, env: { ROUTERHOUSE_CONFIG: cfg() } }), 75);
  assert.equal(JSON.parse(a.l[0]).status, 'not_open');
});

test('parseArgs keeps positionals and boolean flags', () => {
  assert.deepEqual(parseArgs(['keys', 'set', '--json']), { cmd: 'keys', pos: ['set'], f: { json: true } });
  assert.deepEqual(parseArgs(['order', '--dry-run', '--taker', '0x1']).f, { 'dry-run': true, taker: '0x1' });
});

test('isMainModule matches bin names', () => {
  assert.equal(isMainModule('/usr/lib/node_modules/.bin/routerhouse', 'file:///nowhere/cli.js'), true);
  assert.equal(isMainModule('/x/.bin/rh', 'file:///nowhere/cli.js'), true);
  assert.equal(isMainModule('/x/other.js', 'file:///nowhere/cli.js'), false);
});

test('quote --chain solana: base58 mints, SOL amount in lamports, router fee line, no EVM chain lookup', async () => {
  const seen = [];
  const rh = new RouterHouse({ fetch: async (url) => {
    seen.push(String(url));
    return new Response(JSON.stringify({ chain: 'solana', inputMint: 'So11111111111111111111111111111111111111112', outputMint: 'DpyVL7crxmDAgKuCZ6heGVkPzGAWyx7fkRDRrASadeep', inAmount: '10000000', outAmount: '695592572', otherAmountThreshold: '688636646', slippageBps: 100, routePlan: [{ venue: 'DeepSwap', marketKey: 'F3fSrURu58o7n5iNqGRyPgzZPo5VfMtVrWggMD2TeFdp' }], gullyFee: { amount: '15000', feeBps: 15, mode: 'inputMint', mint: 'So11111111111111111111111111111111111111112', status: 'charged', paidAs: 'lamports' }, platformFee: null, notes: [] }), { status: 200 });
  } });
  const a = capture();
  assert.equal(await run(['quote', '--chain', 'solana', '--in', 'SOL', '--out', 'DEEP', '--amount', '0.01'], { out: a.out, env: { ROUTERHOUSE_CONFIG: cfg() }, isTTY: false, client: rh }), 0);
  assert.equal(seen.length, 1);
  const u = new URL(seen[0]);
  assert.equal(u.searchParams.get('chainId'), 'solana');
  assert.equal(u.searchParams.get('amount'), '10000000');
  assert.match(a.text(), /0\.01 SOL -> about 695\.592572 DEEP on Solana/);
  assert.match(a.text(), /router fee 0\.15% \(15000 lamports\)/);
  assert.match(a.text(), /route: DeepSwap/);
  const b = capture();
  assert.equal(await run(['quote', '--chain', 'solana', '--in', 'SOL', '--out', 'NOPE', '--amount', '1'], { out: b.out, env: { ROUTERHOUSE_CONFIG: cfg() }, isTTY: false, client: rh }), 2);
});

test('--version: the bare version on a pipe and with NO_COLOR; mark, name, site and docs first on a colour terminal', async () => {
  const env = { ROUTERHOUSE_CONFIG: cfg() };
  const p = capture();
  assert.equal(await run(['--version'], { out: p.out, env, isTTY: false }), 0);
  assert.equal(p.text().trim(), VERSION);
  const n = capture();
  await run(['--version'], { out: n.out, env: { ...env, NO_COLOR: '1' }, isTTY: true });
  assert.equal(n.text().trim(), VERSION);
  const j = capture();
  await run(['--version', '--json'], { out: j.out, env, isTTY: true });
  assert.deepEqual(JSON.parse(j.text()), { version: VERSION });
  const t = capture();
  await run(['--version'], { out: t.out, env, isTTY: true });
  const plain = t.text().replace(/\x1b\[[0-9;]*m/g, '');
  assert.match(t.text(), /\x1b\[1;38;2;253;119;22m/);
  for (const row of ['    .+@@+.', '  -#@+..+@#-', ' %#- =@@= -#%', '    .#@@#.', '  :=#:**:#=:', ' :@@ .@@. @@:']) assert.ok(plain.includes(`  ${row}`), row);
  for (const x of ['RouterHouse', `v${VERSION}`, 'https://routerhouse.xyz', 'https://docs.routerhouse.xyz']) assert.ok(plain.includes(x), x);
  assert.equal(plain.trim().split('\n').at(-1), VERSION);
});

test('--help: site and docs always; the mark only on a colour terminal', async () => {
  const env = { ROUTERHOUSE_CONFIG: cfg() };
  const p = capture();
  await run(['--help'], { out: p.out, env, isTTY: false });
  assert.doesNotMatch(p.text(), /\x1b\[/);
  assert.doesNotMatch(p.text(), /\.\+@@\+\./);
  assert.match(p.text(), /Site: https:\/\/routerhouse\.xyz\n\s+Docs: https:\/\/docs\.routerhouse\.xyz\n/);
  const t = capture();
  await run(['--help'], { out: t.out, env, isTTY: true });
  const plain = t.text().replace(/\x1b\[[0-9;]*m/g, '');
  assert.ok(plain.includes('    .+@@+.') && plain.includes(`by Gully Core · v${VERSION}`) && plain.includes('quote   --chain base'));
});

test('order --chain solana: 15 % impact or more is not printed until --accept-impact covers it (2026-12-27)', async () => {
  const seen = []; const rh = new RouterHouse({ fetch: async (u) => { seen.push(new URL(u).searchParams.get('acceptPriceImpactBps')); return new Response(JSON.stringify({ chain: 'solana', inAmount: '800000000000', outAmount: '100', otherAmountThreshold: '99', slippageBps: 50, priceImpactBps: 8977.97, gullyFee: null, platformFee: null, routePlan: [], notes: [], transaction: 'QUJD' }), { status: 200, headers: { 'content-type': 'application/json' } }); } });
  const go = async (...x) => { const lines = []; const code = await run(['order', '--chain', 'solana', '--in', 'SOL', '--out', 'DEEP', '--amount', '800', '--taker', 'US517G5965aydkZ46HS38QLi7UQiSojurfbQfKCELFx', '--dry-run', ...x], { out: (l) => lines.push(l), env: { ROUTERHOUSE_CONFIG: cfg() }, isTTY: false, client: rh }); return { code, text: lines.join('\n') }; };
  const no = await go(); assert.notEqual(no.code, 0); assert.match(no.text, /89\.78/); assert.doesNotMatch(no.text, /QUJD/);
  const json = await go('--json'); assert.notEqual(json.code, 0); assert.doesNotMatch(json.text, /QUJD/);
  const low = await go('--accept-impact', '50'); assert.notEqual(low.code, 0); assert.doesNotMatch(low.text, /QUJD/);
  const yes = await go('--accept-impact', '90'); assert.equal(yes.code, 0); assert.match(yes.text, /QUJD/); assert.equal(seen.at(-1), '9000');
});

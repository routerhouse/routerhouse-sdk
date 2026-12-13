// The live demos (demo.routerhouse.xyz): what must stay true of the example folders it is built from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES, parserBundle } from './build-demos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ex = (...p) => join(root, 'examples', ...p);
const OWN = ['swap-app', 'terminal', 'token-chart', 'dca-dashboard', 'agent-chat', 'telegram-web', 'discord-web', 'demos'];
const SQUAD = '7S9b5c2vEYhiVzqijW2SehGzJ5DAio1X2KdN2fEXgykX';

test('every route has its example folder and page', () => {
  for (const folder of Object.values(ROUTES)) assert.ok(existsSync(ex(folder, 'index.html')), `examples/${folder}/index.html`);
  assert.ok(existsSync(ex('demos/index.html')));
});
test('agent-chat/parse.js is the MCP parser of this commit', async () => {
  assert.equal(readFileSync(ex('agent-chat/parse.js'), 'utf8').replace(/\r\n/g, '\n'), await parserBundle(), 'run: node tools/build-demos.mjs --gen');
});
test('the demo fee: 10 bps to the RouterHouse Squad on Solana, EVM off (owner decision)', () => {
  const f = JSON.parse(readFileSync(ex('demo-kit/fees.json'), 'utf8'));
  assert.equal(f.bps, 10); assert.equal(f.solana.enabled, true); assert.equal(f.solana.wallet, SQUAD);
  for (const [mint, acct] of Object.entries(f.solana.tokenAccounts)) { assert.match(mint, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/); assert.match(acct, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/); assert.notEqual(acct, SQUAD); }
  assert.equal(f.evm.enabled, false, 'EVM integrator fees are open on Base, BNB Chain and Robinhood Chain, but the demo fee on EVM charges real users: switch it on only in an owner-approved PR that names the RouterHouse Safe per chain');
  for (const to of Object.values(f.evm.recipients)) assert.match(to, /^0x[0-9a-fA-F]{40}$/);
});
test('our own pages carry no inline script and no inline style (the host sends script-src and style-src self)', () => {
  for (const folder of OWN) for (const f of readdirSync(ex(folder)).filter((x) => x.endsWith('.html'))) {
    const html = readFileSync(ex(folder, f), 'utf8');
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/, `${folder}/${f}: inline script`);
    assert.doesNotMatch(html, /<style|\sstyle=/, `${folder}/${f}: inline style`);
    assert.doesNotMatch(html, /\son[a-z]+=/, `${folder}/${f}: inline handler`);
  }
});
test('the pages never build markup from API or wallet strings', () => {
  for (const folder of [...OWN, 'demo-kit']) for (const f of readdirSync(ex(folder)).filter((x) => x.endsWith('.js') && x !== 'parse.js' && x !== 'sdk.js')) {
    assert.doesNotMatch(readFileSync(ex(folder, f), 'utf8'), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/, `${folder}/${f}`);
  }
});
test('no demo asks for a key, and install lines name only what is published', () => {
  for (const folder of [...OWN, 'demo-kit']) for (const f of readdirSync(ex(folder)).filter((x) => /\.(js|html|md)$/.test(x) && x !== 'parse.js')) {
    const s = readFileSync(ex(folder, f), 'utf8');
    assert.doesNotMatch(s, /npm (i|install|create) (-\w+ )*@?routerhouse|npx (-y )?(create-)?routerhouse/, `${folder}/${f}: demos load the hosted, version-pinned build; no install line`);
    assert.doesNotMatch(s, /(enter|paste|type|give)[^.\n]{0,40}(private key|seed phrase)/i, `${folder}/${f}`);
  }
});
test('nothing the pages say is a made-up figure: the only quote source is the Order API', () => {
  for (const folder of OWN) for (const f of readdirSync(ex(folder)).filter((x) => x.endsWith('.js') && x !== 'parse.js' && !x.endsWith('.test.mjs'))) {
    const s = readFileSync(ex(folder, f), 'utf8');
    assert.doesNotMatch(s, /\bSample\b|Math\.random/i, `${folder}/${f}`);
  }
});

test('the recorded quotes are real API answers, shown only as "Recorded" and never signable', () => {
  const rec = JSON.parse(readFileSync(ex('demo-kit/recorded.json'), 'utf8'));
  const fx = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures/demos-api.json'), 'utf8'));
  for (const [k, v] of Object.entries(rec.quotes)) {
    assert.ok(!Number.isNaN(Date.parse(v.at)), `${k}: a date`);
    const src = k.startsWith('solana') ? fx.solana : fx.quotes[k.split(':')[0]];
    assert.deepEqual(v.raw, src, `${k}: equals the recorded live answer`);
  }
  const core = readFileSync(ex('demo-kit/core.js'), 'utf8');
  assert.match(core, /recorded: \{ at: rec\.at \}, tradable: false/);
  assert.match(core, /if \(!order && toDemoError\(e\)\.offline\)/, 'never for an order');
});

test('a 429 (the keyless per-IP limit) is waited out, never shown as "API not reachable"', () => {
  const core = readFileSync(ex('demo-kit/core.js'), 'utf8');
  assert.match(core, /new RouterHouse\(\{[^}]*retries: 3/, 'SDK reads retried (Retry-After honoured)');
  assert.match(core, /res\.status === 429 && \(tries \?\? 0\) < 3/, 'the kit GET helper retries a 429 too');
  assert.match(core, /toDemoError\(e\)\.offline \? null : \[\]/, 'the banner only when the API does not answer');
  assert.match(core, /onRetry: \(\{ error \}\) => \{ if \(toDemoError\(error\)\.offline\)/, 'an unreachable API is shown at once, not after the retries');
  const chk = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'demos-check.mjs'), 'utf8');
  assert.match(chk, /'fixtures,down,busy'/, 'the browser check runs the 429 pass by default');
});

test('the live browser check paces like a visitor: under the keyless limit, live mode only, nothing else changed', () => {
  const chk = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'demos-check.mjs'), 'utf8');
  const m = chk.match(/const PACE = \{ rps: ([\d.]+), burst: (\d+) \}/);
  assert.ok(m, 'pacer present');
  assert.ok(Number(m[1]) < 2 && Number(m[2]) <= 6, 'refill under KEYLESS_RPS=2, burst within KEYLESS_BURST=6');
  assert.match(chk, /if \(mode === 'live'\) await pace\(\);/, 'pages wait for a full bucket, live only');
  assert.match(chk, /if \(mode === 'live'\) ctx\.on\('request', \(q\) => apiCall\(q\.url\(\)\)\);/, 'every live API request is counted');
  assert.match(chk, /timeout: 15000/, 'the 15 s flow timeouts stay');
});

test('the build preloads the kit fonts every page paints first (the page is shown once they are in)', () => {
  const b = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'build-demos.mjs'), 'utf8');
  const m = b.match(/const PRELOAD = \[([^\]]+)\]/); assert.ok(m, 'preload list');
  const names = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.ok(names.length >= 2 && names.length <= 3, 'two or three files, not every weight');
  for (const n of names) assert.ok(existsSync(ex('demo-kit/fonts', `${n}.woff2`)), `${n}.woff2 is in the kit`);
  assert.match(b, /as="font" type="font\/woff2" crossorigin/);
});

test('boot.js sets the theme and asks for the preloaded fonts; the page shows after the shell and the fonts, a same-size header waits for ui.js', () => {
  const b = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'build-demos.mjs'), 'utf8');
  const boot = readFileSync(ex('demo-kit/boot.js'), 'utf8');
  const pre = [...b.match(/const PRELOAD = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  // every preloaded font is one boot.js waits for (and nothing else), max 2.5 s
  const want = [...boot.match(/const want = \[([^\]]+)\]/)[1].matchAll(/'(\d+) 16px ([^']+)'/g)].map((x) => `${x[2] === 'Geist' ? 'geist-sans' : x[2].toLowerCase()}-latin-${x[1]}-normal`);
  assert.deepEqual(want.sort(), [...pre].sort());
  // the page shows in ui.js, after the shell is drawn, once those fonts are in (max 2.5 s); boot.js never shows it
  assert.doesNotMatch(boot, /rh-ready/);
  assert.match(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /Promise\.race\(\[window\.rhFonts[^\n]*setTimeout\(r, 2500\)[^\n]*rh-ready/);
  assert.match(boot, /'rh-demo-theme'/, 'the same theme key as ui.js');
  assert.match(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /const THEME_KEY = 'rh-demo-theme'/);
  assert.match(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /querySelector\('body>header\.top\[data-ph\]'\)/, 'ui.js replaces the empty header');
  assert.match(b, /<header class="top" data-ph aria-hidden="true"><\/header>/);
  // no inline script: the CSP of our own pages is script-src 'self'
  assert.match(b, /<script src="\$\{m\[1\]\}demo-kit\/boot\.js"><\/script>/);
});

test('the build lists every module a page imports as modulepreload (one round trip for the graph, dynamic imports stay lazy)', () => {
  const b = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'build-demos.mjs'), 'utf8');
  assert.match(b, /rel="modulepreload"/);
  assert.match(b, /const moduleGraph = /);
  assert.doesNotMatch(b.match(/const moduleGraph = [^\n]*\n[^\n]*\n[^\n]*/)[0], /import\\\(/, 'static imports only');
});

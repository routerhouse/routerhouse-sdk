import { headerCuts } from './header-cuts.mjs';
import { createHash } from 'node:crypto';
// The live demos (demo.routerhouse.xyz): what must stay true of the example folders it is built from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES, parserBundle } from './build-demos.mjs';
import { feeClaims, isSolanaQuote, liveCount } from './demos-gate.mjs';
import { solanaImpactBps } from '../examples/demo-kit/impact.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ex = (...p) => join(root, 'examples', ...p);
const OWN = ['swap-app', 'terminal', 'token-chart', 'token-box', 'dca-dashboard', 'agent-chat', 'telegram-web', 'discord-web', 'demos'];
const SQUAD = '6hbgMtJxFruCv7nRm14qQeqsLirTs9Tat5QujYVYrc4r'; // RouterHouse Squads vault (owner 2026-12-20)
const OLD_FEE_WALLET = '7S9b5c2vEYhiVzqijW2SehGzJ5DAio1X2KdN2fEXgykX';

const CHROME = Object.fromEntries(['header', 'footer'].map((n) => [n, readFileSync(ex(`demo-kit/chrome/${n}.html`), 'utf8')]));
test('every route has its example folder and page', () => {
  for (const folder of Object.values(ROUTES)) assert.ok(existsSync(ex(folder, 'index.html')), `examples/${folder}/index.html`);
  assert.ok(existsSync(ex('demos/index.html')));
});
test('agent-chat/parse.js is the MCP parser of this commit', async () => {
  assert.equal(readFileSync(ex('agent-chat/parse.js'), 'utf8').replace(/\r\n/g, '\n'), await parserBundle(), 'run: node tools/build-demos.mjs --gen');
});
test('demo-kit files carry no internal wording (they are served publicly)', () => {
  const dir = ex('demo-kit');
  const bad = /owner decision|needs the owner|owner's OK|owner OK|owner-approved|owner-only/i;
  for (const f of readdirSync(dir)) {
    if (!/\.(json|js|css|md|html|svg)$/.test(f)) continue;
    assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), bad, `examples/demo-kit/${f} has internal wording`);
  }
});
test('the demo fee: 10 bps to the RouterHouse Squad on Solana, EVM off (owner decision)', () => {
  const f = JSON.parse(readFileSync(ex('demo-kit/fees.json'), 'utf8'));
  assert.equal(f.bps, 10); assert.equal(f.solana.enabled, true); assert.equal(f.solana.wallet, SQUAD);
  for (const [mint, acct] of Object.entries(f.solana.tokenAccounts)) { assert.match(mint, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/); assert.match(acct, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/); assert.notEqual(acct, SQUAD); }
  assert.doesNotMatch(JSON.stringify(f), new RegExp(OLD_FEE_WALLET), 'no fee goes to the old Solana fee wallet');
  assert.equal(f.evm.enabled, false, 'the demo fee on EVM charges real users: switch it on only in an owner-approved PR that names the RouterHouse Safe per chain');
  for (const to of Object.values(f.evm.recipients)) assert.match(to, /^0x[0-9a-fA-F]{40}$/);
});
test('no demo names the chains with integrator fees open: only GET /v1/chains knows (owner report 2026-12-26, a closed-fee line on chains where fees were open)', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (['node_modules', 'marks', 'chrome', 'fonts'].includes(e.name) ? [] : walk(join(d, e.name))) : [join(d, e.name)]));
  for (const f of walk(ex('')).filter((x) => /\.(js|mjs|html|md|json|tsx?)$/.test(x))) {
    const t = readFileSync(f, 'utf8').replace(/\s+/g, ' ');
    assert.doesNotMatch(t, /integrator fees (are )?(open|closed|not open) on (Base|BNB|Robinhood|Kinetiq|Anubis|Ethereum|Solana)/i, f);
    assert.doesNotMatch(t, /router v2/i, `${f}: "router v2" is our word, not the visitor's`);
  }
});

test('the gate compares what a page says about integrator fees with the live chain list', () => {
  const open = { name: 'BNB Chain', integratorFees: { open: true } }; const closed = { name: 'Ethereum', integratorFees: { open: false } };
  assert.equal(feeClaims('No demo fee on this chain yet: integrator fees open with RouterHouse router v2.', open).length, 1);
  assert.equal(feeClaims('No demo fee: integrator fees are not open on BNB Chain yet.', open).length, 1);
  assert.equal(feeClaims('Integrator fees are open here.', closed).length, 1);
  assert.deepEqual(feeClaims('No demo fee on this swap: these demos charge none on EVM chains.', open), []);
  assert.deepEqual(feeClaims('Integrator fees are open here.', open), []);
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
  // boot.js waits for exactly the fonts the page preloads (read from its own <link rel="preload">), max 1.5 s for the head
  assert.match(boot, /querySelectorAll\('link\[rel="preload"\]\[as="font"\]'\)/);
  // the page shows in ui.js, after the shell is drawn, once those fonts are in (max 2.5 s); boot.js never shows it
  assert.doesNotMatch(boot, /rh-ready/);
  assert.match(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /Promise\.race\(\[window\.rhFonts[^\n]*setTimeout\(r, 2500\)[^\n]*rh-ready/);
  assert.match(boot, /'rh-demo-theme'/, 'the same theme key as ui.js');
  assert.match(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /const THEME_KEY = 'rh-demo-theme'/);
  assert.match(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /querySelector\('\.dbar\[data-ph\]'\)/, 'ui.js replaces the empty demo bar');
  assert.match(readFileSync(ex('demo-kit/demo.css'), 'utf8'), /\[data-chrome="header"\]:not\(:has\(\+ \*\)\) :is\(\.rh-nav,\.rh-top-act\)\{visibility:hidden\}/, 'a half-arrived header does not show its buttons');
});

// The built site (2026-12-14, speed + Blueprint): built once into a temp folder and read as served
let built;
async function site() {
  if (built) return built;
  const { mkdtempSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { execFileSync } = await import('node:child_process');
  const out = mkdtempSync(join(tmpdir(), 'rhdemos-'));
  execFileSync(process.execPath, [join(root, 'tools/build-demos.mjs'), '--out', out], { stdio: 'pipe' });
  return (built = out);
}
const ownPages = (out) => ['index.html', ...Object.keys(ROUTES).map((r) => `${r}/index.html`), 'html/index.html', 'html-widget/index.html', '404.html'].filter((f) => existsSync(join(out, f)));

test('every own page is Blueprint, loads hashed CSS and scripts from /_b/, preloads the subset fonts, and has no inline script', async () => {
  const out = await site();
  for (const f of ownPages(out)) {
    const t = readFileSync(join(out, f), 'utf8');
    assert.match(t, /<html data-design="blueprint" lang="en"/, f);
    assert.doesNotMatch(t, /href="[^"]*demo-kit\/demo\.css"/, `${f}: the kit CSS comes from /_b/`);
    assert.match(t, /<link rel="stylesheet" href="\/_b\/demo-[A-Z0-9]+\.css">/, f);
    const pre = [...t.matchAll(/<link rel="preload" href="\/_b\/([a-z0-9-]+)-[A-Z0-9]+\.woff2" as="font" type="font\/woff2" crossorigin>/g)].map((m) => m[1]);
    const base = ['geist-sans-latin-400-normal', 'geist-sans-latin-600-normal', 'sora-latin-600-normal'];
    assert.deepEqual(pre.sort(), (/pghead|<main[^>]*data-tool/.test(t) ? base : [...base, 'sora-latin-700-normal']).sort(), `${f}: the first-paint fonts (the gallery and 404 titles are Sora 700)`);
    assert.match(t, /<script src="\/_b\/boot-[0-9a-f]+\.js"><\/script>/, f);
    for (const m of t.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) assert.equal(m[1].trim(), '', `${f}: no inline script (CSP script-src 'self')`);
    for (const m of t.matchAll(/(?:href|src)="(\/_b\/[^"]+)"/g)) assert.ok(existsSync(join(out, m[1])), `${f}: ${m[1]} is built`);
  }
});

test('the module graph of a page is one bundle + its chunks, all listed as modulepreload; the kit finds its marks', async () => {
  const out = await site();
  for (const r of Object.keys(ROUTES)) {
    const t = readFileSync(join(out, r, 'index.html'), 'utf8');
    const e = t.match(/<script type="module" src="(\/_b\/[^"]+\.js)"><\/script>/); assert.ok(e, r);
    const chunks = [...readFileSync(join(out, e[1]), 'utf8').matchAll(/from"\.\/(c-[A-Z0-9]+\.js)"/g)].map((m) => '/_b/' + m[1]);
    for (const c of chunks) assert.match(t, new RegExp(`<link rel="modulepreload" href="${c.replace(/[.]/g, '\\.')}">`), `${r}: ${c}`);
    assert.ok(t.includes(CHROME.header.trim()), `${r}: the header of every RouterHouse site`); if (r) assert.match(t, /<div class="dbar" data-ph aria-hidden="true"><\/div>/, `${r}: the same-size empty demo bar`);
    if (!/<main[^>]*data-tool/.test(t)) assert.ok(t.includes(CHROME.footer.trim()), `${r}: the footer of every RouterHouse site`);
    if (/<main[^>]*data-tool/.test(t)) continue; // a tool page (the Token box) gives the screen to the tool: no title block
    assert.match(t, /<div class="wrap pghead"><div class="pg-h"><h1><svg[^>]*class="ic"/, `${r}: the page head with its icon, in the HTML`);
  }
  const all = readdirSync(join(out, '_b')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(out, '_b', f), 'utf8')).join('\n');
  assert.doesNotMatch(all, /import\.meta\.url/, 'no bundled file asks where it is (the kit names /demo-kit/ itself)');
  assert.match(all, /"\/demo-kit\/core\.js"/);
});

test('fonts: subset files, swap with metric-matched fallbacks, the page head waits for them at most 1.5 s', () => {
  const tok = readFileSync(ex('demo-kit/tokens.css'), 'utf8');
  assert.doesNotMatch(tok, /font-display: block/);
  for (const f of ['Geist', 'Sora', 'Geist Mono']) assert.match(tok, new RegExp(`font-family: "${f} Fallback";[^}]*size-adjust: [\\d.]+%; ascent-override: [\\d.]+%; descent-override: [\\d.]+%`), f);
  assert.match(tok, /--rh-text: "Geist", "Geist Fallback"/);
  for (const f of readdirSync(ex('demo-kit/fonts')).filter((x) => x.endsWith('.woff2'))) assert.ok(readFileSync(ex('demo-kit/fonts', f)).length < 16000, `${f} is the subset (tools/subset-fonts.py)`);
  const boot = readFileSync(ex('demo-kit/boot.js'), 'utf8');
  assert.match(boot, /setTimeout\(r, 1500\)/); assert.match(boot, /classList\.add\('rh-fonts'\)/);
  assert.match(readFileSync(ex('demo-kit/demo.css'), 'utf8'), /html:not\(\.rh-fonts\) \.pghead\{visibility:hidden/);
});

test('demos-check finds where to cut the header in the header itself, whatever its menu; a header it cannot read is an error', () => {
  const c = headerCuts(CHROME.header), body = CHROME.header; assert.ok(c.length >= 7); assert.equal(new Set(c.map((x) => x.at)).size, c.length, 'no place twice');
  for (const x of c.filter((y) => !y.name.startsWith('inside'))) assert.equal(body[x.at], '<', x.name);
  assert.ok(body.slice(0, c.find((x) => x.name.startsWith('after button 1')).at).trimEnd().endsWith('</a>'), 'Open app has arrived, the next button has not');
  const page = headerCuts(`<!doctype html><body><p>before</p>${body}<main></main>`); assert.deepEqual(page, c, 'the same places in a whole page');
  for (const bad of ['<p>no header</p>', body.replace('rh-top-act', 'x'), body.replace('id="rh-sheet"', '')]) assert.throws(() => headerCuts(bad));
});
test('the header and footer are the ones of every RouterHouse site: the generated files, unchanged, and no second copy in ui.js', () => {
  const dir = ex('demo-kit/chrome'); const sums = readFileSync(join(dir, 'SHA256SUMS'), 'utf8').trim().split('\n').map((l) => l.split('  '));
  assert.ok(sums.length >= 10);
  for (const [sha, f] of sums) assert.equal(createHash('sha256').update(readFileSync(join(dir, f))).digest('hex'), sha, `${f}: written by gully-ops sites/routerhouse/export-chrome.mjs, never edited here`);
  const ui = readFileSync(ex('demo-kit/ui.js'), 'utf8'); assert.doesNotMatch(ui, /h\('(header|footer)'/, 'ui.js draws no header or footer of its own');
  for (const w of ['Swap', 'Venues', 'Explorer', 'Build', 'About and partners', 'Open app', 'Theme: ']) assert.ok(CHROME.header.includes(w), w);
});

test('the featured quote box reserves the venue line before the quote arrives (no layout shift on load)', () => {
  const src = readFileSync(join(root, 'tools', 'build-demos.mjs'), 'utf8');
  const box = src.split('\n').find((l) => l.includes('id="live"'));
  assert.ok(box && box.includes('class="vline"'), 'the skeleton of #live has the vline row that liveQuote() fills');
});

// 2026-12-27: the fraction was read as a percent, so a trade that loses 99.54 % showed "Price impact 1.00 %"
test('Solana price impact: the API sends a fraction, the page shows the real percent', () => {
  assert.equal(solanaImpactBps({ priceImpactPct: '0.995431084139', priceImpactBps: 9954.31 }), 9954.31);
  assert.equal(solanaImpactBps({ priceImpactPct: '0.995431084139' }), 9954); assert.equal(solanaImpactBps({ priceImpactPct: '0.0012' }), 12);
  assert.equal(solanaImpactBps({}), null);
  const core = readFileSync(ex('demo-kit/core.js'), 'utf8'); assert.match(core, /impactBps: solanaImpactBps\(q\)/); assert.doesNotMatch(core, /priceImpactPct\) \* 100\b/);
  assert.match(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /q\.impactBps >= HIGH_IMPACT_BPS/);
});
test('a check on live data counts its Solana quotes and stops at the cap', () => {
  assert.ok(isSolanaQuote('https://api.routerhouse.xyz/v1/quote?chain=solana&tokenIn=a')); assert.ok(isSolanaQuote('https://api.routerhouse.xyz/v1/order?chainId=solana'));
  assert.ok(!isSolanaQuote('https://api.routerhouse.xyz/v1/quote?chainId=8453')); assert.ok(!isSolanaQuote('https://api.routerhouse.xyz/v1/chains/solana/venues'));
  let said = ''; const l = liveCount(2, (w) => { said = w; });
  l.seen('https://routerhouse.xyz/v1/quote?chain=solana'); l.seen('https://api.routerhouse.xyz/v1/chains'); l.seen('https://api.routerhouse.xyz/v1/quote?chain=solana');
  assert.equal(said, ''); assert.deepEqual(l.c, { calls: 2, solana: 1 });
  l.seen('https://api.routerhouse.xyz/v1/quote?chain=solana'); assert.match(said, /Solana quotes: 2 \(cap 2\): stopped/);
});

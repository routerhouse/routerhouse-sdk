// Regression tests, in a real browser, for the owner's report of 2026-12-27 on the phone screens of the demo site
// ("bad ux, suggest a fix"): the review sheet every demo opens before a swap, and the trading terminal. Each test names
// the fault it guards, and each failed on the release branch before the fix.
//   faults 1-7: the review sheet (main button out of sight, no summary, small print, two "You get" amounts, inside
//               venue names on two lines, a demo-fee line that explains a fee nobody charges, a bright header over the scrim)
//   faults 8-9: the terminal (a "chart" of two points; Live / History buttons with no chart under them; tiles nobody needs)
// Then every demo that opens the same sheet, at 360..1920 px and a short phone on its side, dark and light, and every
// state of the sheet. The Order API is answered from recorded live answers (tools/demo-api-fixtures.mjs): nothing is
// signed, no key, no real swap. The wallet is a stub that declines (or, for the "done" state, returns a made-up hash to
// the page only).
//   Run: node --test tools/demo-phone-review.test.mjs      needs playwright-core (PLAYWRIGHT_PATH) and a built site
//   DEMOS_DIST=<dir>  test a finished build (else tools/build-demos.mjs runs)   REQUIRE_BROWSER=1  fail, never skip
//   SHOTS=<dir> SHOTS_TAG=before|after [SHOTS_LIVE=1]  also write the pictures of the report (live = the real API, 8 page loads)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync } from 'node:fs';
import { launchBrowser, loadChromium } from './demos-gate.mjs';
import { api, marks } from './demo-api-fixtures.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4700 + Math.floor(Math.random() * 90); const BASE = `http://127.0.0.1:${PORT}`;
const DIST = process.env.DEMOS_DIST || join(root, 'demos-dist');
const fx = JSON.parse(readFileSync(join(root, 'tools/fixtures/demos-api.json'), 'utf8'));
let server; let browser; let skip = false;

// A wallet that announces itself (EIP-6963), shares one address and declines every signature; mode "accept" answers
// eth_sendTransaction with a hash that exists nowhere (the page's "sent" state; nothing leaves the browser).
const wallet = (mode) => `(() => { const p = { request: async ({ method }) => { if (method === 'eth_requestAccounts' || method === 'eth_accounts') return ['0x00000000000000000000000000000000000000aa']; if (method === 'eth_chainId') return '0x2105'; if (method === 'wallet_switchEthereumChain') return null; if (${mode === 'accept'} && method === 'eth_sendTransaction') return '0x' + 'ab'.repeat(32); throw Object.assign(new Error('User rejected the request'), { code: 4001 }); }, on() {} };
  const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info: { uuid: '1', name: 'Test Wallet', icon: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E', rdns: 'test.wallet' }, provider: p }) }));
  window.addEventListener('eip6963:requestProvider', announce); announce(); })();`;

before(async () => {
  const chromium = loadChromium(); if (!chromium) { skip = 'playwright-core is not installed'; if (process.env.REQUIRE_BROWSER) throw new Error(skip); return; }
  if (!process.env.DEMOS_DIST && !process.env.DEMOS_NO_BUILD) execFileSync(process.execPath, [join(root, 'tools/build-demos.mjs')], { cwd: root, stdio: 'ignore' });
  server = spawn(process.execPath, [join(root, 'tools/serve-demos.mjs'), String(PORT), '--static', DIST], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE + '/robots.txt')).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }
  browser = await launchBrowser(chromium);
});
after(async () => { await browser?.close(); server?.kill(); });

const PHONES = [[360, 640], [390, 800], [430, 932]];
const SIDEWAYS = [740, 360]; // a short phone held on its side
const ALL = [...PHONES, [768, 1024], [1024, 768], [1440, 900], [1920, 1080], SIDEWAYS];
const isPhone = (w, h) => w < 700 || h < 500;

/** A page of the built site. answer(route, url) may answer an API call itself (return true), else the recorded answers do. */
async function open(w, h, path, { theme = 'dark', stub = 'decline', answer = null, motion = 'reduce', live = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: motion, hasTouch: isPhone(w, h), isMobile: isPhone(w, h), deviceScaleFactor: isPhone(w, h) ? 2 : 1 });
  if (stub) await ctx.addInitScript(wallet(stub));
  await ctx.route('**/__events', (r) => r.abort());
  if (!live) {
    await ctx.route('https://api.routerhouse.xyz/**', async (r) => { if (answer && (await answer(r, new URL(r.request().url())))) return; return api(r, 'fixtures'); });
    await ctx.route('https://routerhouse.xyz/**', (r) => marks(r));
  }
  const page = await ctx.newPage();
  await page.goto(`${BASE}${path}${path.includes('?') ? '&' : '?'}theme=${theme}`, { waitUntil: 'load' });
  return { page, ctx };
}
const T = (name, fn) => test(name, async (t) => { if (skip) return t.skip(skip); await fn(t); });
const json = (r, status, body, headers = {}) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After', ...headers }, body: JSON.stringify(body) });
const SHEET = 'dialog.sheet[open]';

// how each demo gets to its review sheet (the same steps a visitor takes)
const TO_REVIEW = {
  swap: async (p) => { await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 20000 }); await p.click('#go'); },
  terminal: async (p) => { await p.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 20000 }); await p.click('#go'); },
  dca: async (p) => { await p.waitForFunction(() => document.querySelectorAll('#plans .btn.p:not([disabled])').length > 0, null, { timeout: 20000 }); await p.locator('#plans .btn.p:not([disabled])').first().click(); },
  agent: async (p) => { await p.fill('#in', 'swap 0.01 ETH to USDC on Base'); await p.click('#f button'); await p.waitForSelector('#side .btn.big:not([disabled])', { timeout: 20000 }); await p.click('#side .btn.big'); },
  telegram: async (p) => { await p.fill('#in', '/quote 0.1 ETH USDC base'); await p.click('#f button'); await p.waitForSelector('.msg.b .kb .btn', { timeout: 20000 }); await p.locator('.msg.b .kb .btn').last().click(); },
  discord: async (p) => { await p.click('#f button[type=submit]'); await p.waitForSelector('.msg.b .kb .btn', { timeout: 20000 }); await p.locator('.msg.b .kb button.btn').last().click(); },
};
async function review(w, h, demo = 'discord', o = {}) {
  const x = await open(w, h, `/${demo}/${o.query ?? ''}`, o);
  await TO_REVIEW[demo](x.page);
  await x.page.waitForSelector(`${SHEET} .btn.big`, { timeout: 20000 });
  await x.page.waitForTimeout(250);
  return x;
}
// the main button: is it on screen, and is it what a finger at its middle would hit?
const mainButton = (page) => page.evaluate((S) => { const d = document.querySelector(S); const b = d.querySelector('.btn.big') ?? d.querySelector('.rv-f .btn, .rv-done .btn'); if (!b) return { inView: false, why: 'no button' }; const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { inView: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 0.5 && (hit === b || b.contains(hit)), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), vh: innerHeight, text: b.textContent.trim() }; }, SHEET);
const openFold = async (page, id) => { const s = page.locator(`${SHEET} details[data-fold="${id}"]`); if (!(await s.evaluate((d) => d.open))) await s.locator('summary').click(); await page.waitForTimeout(80); };

// ---------- the pictures of the report (never a check) ----------
if (process.env.SHOTS) T('0 pictures for the report', async () => {
  const dir = process.env.SHOTS; const tag = process.env.SHOTS_TAG || 'after'; const live = Boolean(process.env.SHOTS_LIVE); mkdirSync(dir, { recursive: true });
  for (const [w, h, theme] of [[390, 800, 'dark'], [390, 800, 'light'], [1440, 900, 'dark']]) {
    const a = await review(w, h, 'discord', { theme, live, stub: null }).catch(() => null);
    if (a) { await a.page.screenshot({ path: join(dir, `${tag}-review-${w}-${theme}.png`) });
      if (w === 390) { await a.page.evaluate((S) => { const b = document.querySelector(S + ' .sheet-b'); b.scrollTop = b.scrollHeight; }, SHEET); await a.page.waitForTimeout(150); await a.page.screenshot({ path: join(dir, `${tag}-review-${w}-${theme}-scrolled.png`) }); }
      await a.ctx.close(); }
    if (live) await new Promise((r) => setTimeout(r, 4000)); // a visitor's pace on the public API
    const b = await open(w, h, '/terminal/', { theme, live, stub: null });
    await b.page.waitForFunction(() => /\$\d/.test(document.querySelector('#price')?.textContent ?? ''), null, { timeout: 20000 }).catch(() => {});
    await b.page.waitForTimeout(live ? 5000 : 4500); await b.page.screenshot({ path: join(dir, `${tag}-terminal-${w}-${theme}.png`) }); await b.ctx.close();
    if (live) await new Promise((r) => setTimeout(r, 4000));
  }
});

// ---------- the review sheet ----------
for (const [w, h] of [...PHONES, SIDEWAYS]) T(`fault 1 · ${w}x${h}: Connect / Sign is in view the moment the sheet opens, and stays there while the sheet scrolls`, async () => {
  const { page, ctx } = await review(w, h);
  const at = await mainButton(page); assert.ok(at.inView, `main button at ${at.top}..${at.bottom} of a ${at.vh}px screen (${at.why ?? at.text})`);
  assert.ok(at.h >= 44, `main button ${at.h}px tall`);
  await page.evaluate((S) => { const b = document.querySelector(S + ' .sheet-b'); b.scrollTop = b.scrollHeight; }, SHEET); await page.waitForTimeout(120);
  const after = await mainButton(page); assert.ok(after.inView, 'the button left the screen when the sheet scrolled'); assert.equal(after.top, at.top, 'the button moved when the sheet scrolled');
  const foot = await page.evaluate((S) => { const f = document.querySelector(S + ' .sheet-f'); const s = getComputedStyle(f); return { pad: parseFloat(s.paddingBottom), bottom: Math.round(f.getBoundingClientRect().bottom), vh: innerHeight }; }, SHEET);
  assert.ok(foot.pad >= 8 && foot.bottom <= foot.vh + 1, 'the foot keeps clear of the bottom edge (safe area)');
  await ctx.close();
});

T('fault 2 · 390: the first view is the swap: chain, pay and get with token marks and dollars, "at least", the fees in one line, the state of the checks, the button', async () => {
  const { page, ctx } = await review(390, 800);
  const m = await page.evaluate((S) => { const d = document.querySelector(S); const footTop = d.querySelector('.sheet-f').getBoundingClientRect().top; const body = d.querySelector('.sheet-b');
    const seen = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= footTop + 0.5; };
    const side = (c) => { const e = d.querySelector('.am.' + c); const i = e?.querySelector('img'); return { seen: seen(e), mark: Boolean(i && i.complete && i.naturalWidth > 0), text: e?.innerText.replace(/\s+/g, ' ') ?? '' }; };
    const fold = (id) => { const e = d.querySelector(`details[data-fold="${id}"]`); return { seen: seen(e?.querySelector('summary')), open: e?.open, text: e?.querySelector('summary').innerText.replace(/\s+/g, ' ') ?? '', cls: e?.className ?? '' }; };
    return { chain: seen(d.querySelector('.rv-h')) && d.querySelector('.rv-h').innerText, pay: side('pay'), get: side('get'), min: seen(d.querySelector('[data-min]')) && d.querySelector('[data-min]').closest('dl').innerText.replace(/\s+/g, ' '), cost: fold('cost'), checks: fold('checks'), routes: fold('routes'), scrolls: body.scrollHeight - body.clientHeight }; }, SHEET);
  assert.match(String(m.chain), /Base/);
  assert.ok(m.pay.seen && m.pay.mark, 'You pay with its token mark'); assert.match(m.pay.text, /You pay ETH [\d.,]+ about \$[\d.,]+/);
  assert.ok(m.get.seen && m.get.mark, 'You get with its token mark'); assert.match(m.get.text, /You get USDC [\d.,]+ \$[\d.,]+/);
  assert.match(String(m.min), /At least [\d.,]+ USDC/);
  assert.ok(m.cost.seen); assert.match(m.cost.text, /^Cost about \$\d+\.\d\d in fees$/);
  assert.ok(m.checks.seen); assert.match(m.checks.text, /^Checks 2 of 2 checks passed$/); assert.match(m.checks.cls, /\bok\b/);
  assert.ok(m.routes.seen); assert.match(m.routes.text, /^Routes compared 5 · PancakeSwap v3 picked$/);
  assert.deepEqual([m.cost.open, m.checks.open, m.routes.open], [false, false, false], 'the details are closed on a phone until asked for');
  assert.ok(m.scrolls <= 0, `the first view needs ${m.scrolls}px of scrolling`);
  assert.ok((await mainButton(page)).inView);
  await ctx.close();
});

for (const [verdict, kind, words] of [['refuse', 'bad', /failed/], ['warn', 'warn', /1 to read/]]) T(`fault 2 · a check that is "${verdict}" opens the checks by itself, in ${kind === 'bad' ? 'red' : 'amber'}, with the API's reason`, async () => {
  const answer = async (r, u) => { if (u.pathname !== '/v1/quote' && u.pathname !== '/v1/order') return false; const rec = fx.quotes['8453'];
    await json(r, 200, { ...rec, inputToken: u.searchParams.get('inputToken'), outputToken: u.searchParams.get('outputToken'), inAmount: u.searchParams.get('amount'), fairPrice: { ...rec.fairPrice, verdict, code: 'test', text: 'REASON FROM THE API: 9.1 % worse than the reference.' } }); return true; };
  const { page, ctx } = await open(390, 800, '/swap/', { answer });
  // a refused quote cannot be reviewed from the page (its button is off): the sheet is opened on the quote a moment before
  if (verdict === 'refuse') { assert.equal(await page.waitForFunction(() => /[1-9]/.test(document.querySelector('#out').textContent), null, { timeout: 20000 }).then(() => page.evaluate(() => document.querySelector('#go').disabled)), true, 'a refused quote must not be reviewable'); await page.evaluate(() => { document.querySelector('#go').disabled = false; }); await page.click('#go'); }
  else await TO_REVIEW.swap(page);
  await page.waitForSelector(`${SHEET} .btn.big`, { timeout: 20000 }); await page.waitForTimeout(200);
  const m = await page.evaluate((S) => { const d = document.querySelector(S); const f = d.querySelector('details[data-fold="checks"]'); const cs = getComputedStyle(document.documentElement); const li = f.querySelector('[data-check="fair"]'); const r = li.getBoundingClientRect();
    return { open: f.open, cls: f.className, sum: f.querySelector('.fold-s').textContent, color: getComputedStyle(f.querySelector('.fold-s')).color, down: cs.getPropertyValue('--rh-down').trim(), warn: cs.getPropertyValue('--rh-warn').trim(), reason: li.innerText, shown: r.height > 0 }; }, SHEET);
  assert.equal(m.open, true, 'the checks did not open by themselves'); assert.match(m.cls, new RegExp(`\\b${kind}\\b`)); assert.match(m.sum, words);
  assert.match(m.reason, /REASON FROM THE API: 9\.1 % worse than the reference\./); assert.ok(m.shown);
  const want = await page.evaluate((c) => { const i = document.createElement('i'); i.style.color = c; document.body.append(i); const v = getComputedStyle(i).color; i.remove(); return v; }, kind === 'bad' ? m.down : m.warn);
  assert.equal(m.color, want, 'the state line is in the kit\'s own colour for it');
  const b = await page.locator(`${SHEET} .btn.big`).evaluate((x) => ({ off: x.disabled, text: x.textContent }));
  if (verdict === 'refuse') { assert.equal(b.off, true, 'a refused swap offers a wallet step'); assert.match(b.text, /Cannot be signed now/); } // no wallet step at all
  else { assert.equal(b.off, false); assert.match(b.text, /Connect a wallet/); } // a warning is the visitor's to weigh: it is open, in amber, above the button
  await ctx.close();
});

T('fault 3 · 390: short words first; the long small print is gone, "Swaps can lose money." stays in view', async () => {
  const { page, ctx } = await review(390, 800);
  const text = (await page.locator(SHEET).innerText()).replace(/\s+/g, ' ');
  for (const gone of ['on venues outside Gully Core pools', 'Paid to the chain from your wallet', 'The order is built again', 'the SDK refuses it if', 'so a venue with a higher raw amount']) assert.equal(text.includes(gone), false, `"${gone}" is on the phone's first view`);
  assert.ok(text.split(' ').length <= 75, `${text.split(' ').length} words in the first view: ${text}`);
  const risk = await page.evaluate((S) => { const e = [...document.querySelectorAll(S + ' .risk')].find((x) => /Swaps can lose money\./.test(x.textContent)); const r = e?.getBoundingClientRect(); return Boolean(r && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight); }, SHEET);
  assert.ok(risk, '"Swaps can lose money." is not in view');
  // the details are one tap away and still say whom each fee goes to and what the checks found
  for (const id of ['cost', 'checks', 'routes']) await openFold(page, id);
  const full = (await page.locator(SHEET).innerText()).replace(/\s+/g, ' ');
  for (const need of ['Router fee', 'To RouterHouse', 'Network fee', 'To the chain, from your wallet', 'Price protection', 'Fair price: within the limit', 'Token checks: well-known token', 'ranked after network fee']) assert.ok(full.includes(need), `the opened details lack "${need}"`);
  await ctx.close();
});

T('fault 4 · the amount you get is one figure: the picked route in "Routes compared" shows the same number as the summary', async () => {
  const { page, ctx } = await review(390, 800); await openFold(page, 'routes');
  const m = await page.evaluate((S) => { const d = document.querySelector(S); return { sum: d.querySelector('.am.get .am-v b').textContent.trim(), row: d.querySelector('details[data-fold="routes"] tr.on td:nth-child(2)').textContent.trim(), head: [...d.querySelectorAll('details[data-fold="routes"] th')].map((x) => x.textContent), note: d.querySelector('details[data-fold="routes"] .vt-h').textContent }; }, SHEET);
  assert.equal(m.row, m.sum, `the summary says ${m.sum}, the picked route says ${m.row}`);
  assert.match(m.head[1], /^You get, USDC$/); assert.match(m.note, /ranked after network fee/);
  await ctx.close();
});

for (const [w, h] of PHONES) T(`fault 5 · ${w}: a venue row is one line with a plain name; the exact name is kept on the row`, async () => {
  const { page, ctx } = await review(w, h); await openFold(page, 'routes');
  const rows = await page.evaluate((S) => [...document.querySelectorAll(S + ' details[data-fold="routes"] tbody tr')].map((tr) => ({ h: Math.round(tr.getBoundingClientRect().height), name: tr.querySelector('td').innerText.trim(), exact: tr.querySelector('.vn')?.title ?? '', mark: (() => { const i = tr.querySelector('img'); return Boolean(i && i.complete && i.naturalWidth > 0); })(), wide: tr.closest('.tw').scrollWidth - tr.closest('.tw').clientWidth })), SHEET);
  assert.equal(rows.length, 5);
  for (const r of rows) { assert.ok(r.h <= 44, `"${r.name}" row is ${r.h}px: two lines`); assert.doesNotMatch(r.name, /[()\n]/, `inside name on the row: ${r.name}`); assert.ok(r.mark, `${r.name}: no venue mark`); assert.ok(r.wide <= 0, 'the table scrolls sideways'); }
  assert.ok(rows.some((r) => r.exact === 'Aerodrome Slipstream (Initial)' && r.name === 'Aerodrome Slipstream'), 'the exact name is not kept');
  await ctx.close();
});

T('fault 6 · no demo-fee line where no demo fee is charged (EVM), neither on the page nor in the sheet, opened or closed', async () => {
  const { page, ctx } = await review(390, 800, 'swap');
  const all = await page.locator(SHEET).evaluate((d) => d.textContent); const sum = await page.locator('#sum').evaluate((e) => e.textContent);
  for (const t of [all, sum]) assert.doesNotMatch(t, /Demo fee|Not charged|integrator fees?|router v2|charge none/i);
  assert.match(sum, /Router fee/); assert.match(sum, /Network fee/);
  await ctx.close();
});
T('fault 6 · where the demo fee is charged (Solana) the line names its rate and who gets it, before anything is signed', async () => {
  const { page, ctx } = await review(390, 800, 'swap', { query: '?chain=solana', stub: null });
  await openFold(page, 'cost');
  const cost = (await page.locator(`${SHEET} details[data-fold="cost"]`).innerText()).replace(/\s+/g, ' ');
  assert.match(cost, /Demo fee 0\.10 %/); assert.match(cost, /6hbgMt…rc4r/);
  const checks = await page.locator(`${SHEET} details[data-fold="checks"]`).evaluate((d) => ({ open: d.open, sum: d.querySelector('.fold-s').textContent }));
  assert.equal(checks.open, true, 'checks that did not run must open by themselves'); assert.match(checks.sum, /not run/);
  await ctx.close();
});

for (const theme of ['dark', 'light']) T(`fault 7 · ${theme}: the scrim covers the whole page, header included; a tap on the header still closes the sheet`, async () => {
  const { page, ctx } = await review(390, 800, 'swap', { theme });
  const b = await page.evaluate((S) => { const s = getComputedStyle(document.querySelector(S), '::backdrop'); return { image: s.backgroundImage, color: s.backgroundColor }; }, SHEET);
  assert.equal(b.image, 'none', `the scrim is ${b.image}`);
  const alpha = Number((b.color.match(/rgba?\([^)]*?[,/]\s*([\d.]+)\)$/) ?? [])[1] ?? 1); assert.ok(alpha >= 0.4 && alpha < 1, `scrim ${b.color}`);
  await page.mouse.click(195, 8); await page.waitForTimeout(300);
  assert.equal(await page.locator(SHEET).count(), 0, 'a tap above the sheet did not close it');
  await ctx.close();
});

// ---------- every state of the sheet (390 px, the swap app) ----------
T('states · loading: the sheet opens at its full size with the button\'s place kept, and says it is reading', async () => {
  let slow = false;
  const { page, ctx } = await open(390, 800, '/swap/', { answer: async (_r, u) => { if (slow && u.pathname === '/v1/quote') await new Promise((r) => setTimeout(r, 2500)); return false; } });
  await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 20000 }); slow = true; await page.click('#go');
  await page.waitForSelector(`${SHEET} .rv-wait`, { timeout: 3000 });
  const a = await page.evaluate((S) => { const d = document.querySelector(S); const w = d.querySelector('.rv-wait').getBoundingClientRect(); return { h: Math.round(d.getBoundingClientRect().height), top: Math.round(w.top), bottom: w.bottom <= innerHeight, text: d.querySelector('.rv-wait').textContent }; }, SHEET);
  assert.match(a.text, /Reading the quote/); assert.ok(a.bottom);
  await page.waitForSelector(`${SHEET} .btn.big`, { timeout: 20000 });
  const b = await page.evaluate((S) => { const d = document.querySelector(S); return { h: Math.round(d.getBoundingClientRect().height), top: Math.round(d.querySelector('.btn.big').getBoundingClientRect().top) }; }, SHEET);
  assert.equal(b.h, a.h, 'the sheet changed size when the quote arrived'); assert.equal(b.top, a.top, 'the button is not where its place was kept');
  await ctx.close();
});
for (const [name, status, body, headers, title] of [['no route', 422, { error: { code: 'NO_ROUTE', message: 'No route for this pair and amount.' } }, {}, /No route/], ['API busy', 429, { error: { code: 'RATE_LIMITED', message: 'Rate limit reached (2/s).' } }, { 'retry-after': '1' }, /Busy right now/]]) T(`states · ${name}: plain words, a "Try again" button in view, no numbers`, async () => {
  let on = false;
  const { page, ctx } = await open(390, 800, '/swap/', { answer: async (r, u) => { if (!on || !/^\/v1\/(quote|order)$/.test(u.pathname)) return false; await json(r, status, body, headers); return true; } });
  await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 20000 }); on = true; await page.click('#go');
  await page.waitForSelector(`${SHEET} .empty`, { timeout: 40000 });
  const m = await page.evaluate((S) => { const d = document.querySelector(S); const b = d.querySelector('.rv-f .btn'); const r = b.getBoundingClientRect(); return { title: d.querySelector('.empty b').textContent, text: d.querySelector('.sheet-b').innerText, btn: b.textContent.trim(), inView: r.top >= 0 && r.bottom <= innerHeight, h: r.height, risk: /Swaps can lose money\./.test(d.querySelector('.sheet-f').textContent) }; }, SHEET);
  assert.match(m.title, title); assert.equal(m.btn, 'Try again'); assert.ok(m.inView && m.h >= 44); assert.ok(m.risk);
  assert.doesNotMatch(m.text, /\d+\.\d+/, 'a figure shows with no quote behind it');
  on = false; await page.locator(`${SHEET} .rv-f .btn`).click(); await page.waitForSelector(`${SHEET} .btn.big`, { timeout: 20000 }); // and it recovers
  await ctx.close();
});
for (const [demo, recorded] of [['swap', true], ['terminal', false]]) T(`states · API not reachable, ${recorded ? 'a recorded quote for the pair: shown as Recorded with its date, and it cannot be signed' : 'no recorded quote for the pair: plain words and "Try again", no numbers'}`, async () => {
  let down = false;
  const { page, ctx } = await open(390, 800, `/${demo}/`, { answer: async (r) => { if (!down) return false; await r.abort('connectionrefused'); return true; } });
  await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 20000 }); down = true; await page.click('#go');
  await page.waitForSelector(recorded ? `${SHEET} .btn.big` : `${SHEET} .empty`, { timeout: 60000 });
  const m = await page.evaluate((S) => { const d = document.querySelector(S); const b = d.querySelector('.rv-f .btn'); const r = b.getBoundingClientRect(); const c = d.querySelector('details[data-fold="checks"]');
    return { btn: b.textContent.trim(), off: b.disabled, inView: r.top >= 0 && r.bottom <= innerHeight, title: d.querySelector('.empty b')?.textContent ?? '', body: d.querySelector('.sheet-b').innerText, tag: d.querySelector('.rv-h .tag')?.textContent ?? '', checks: c ? { open: c.open, cls: c.className, text: c.innerText } : null }; }, SHEET);
  assert.ok(m.inView, 'the button is out of view');
  if (recorded) { assert.match(m.tag, /^Recorded \d+ \w+ \d{4}$/); assert.equal(m.off, true, 'a recorded quote can be signed'); assert.equal(m.btn, 'Cannot be signed now'); assert.equal(m.checks.open, true); assert.match(m.checks.cls, /\bbad\b/); assert.match(m.checks.text, /This is a recorded quote\. Signing opens again when the API answers\./); assert.match(m.body, /not a live price/); }
  else { assert.match(m.title, /API not reachable/); assert.equal(m.btn, 'Try again'); assert.doesNotMatch(m.body, /\d+\.\d+/, 'a figure shows with no quote behind it'); }
  await ctx.close();
});
T('states · wallet not connected, connected, sending, failed: one button at the bottom through all of them, the outcome in plain words at the top', async () => {
  const { page, ctx } = await review(390, 800, 'swap');
  assert.match((await mainButton(page)).text, /^Connect a wallet$/);
  await page.locator(`${SHEET} .btn.big`).click(); assert.equal(await page.locator(SHEET).count(), 1, 'two sheets at once');
  await page.locator(`${SHEET} .pick.wl button`).last().click(); await page.waitForSelector(`${SHEET} .btn.big`, { timeout: 20000 });
  const c = await mainButton(page); assert.match(c.text, /^Sign in my wallet$/); assert.ok(c.inView);
  assert.match(await page.locator(`${SHEET} .sheet-f`).innerText(), /You sign with 0x0000…00aa/);
  await page.locator(`${SHEET} .btn.big`).click();
  await page.waitForFunction((S) => /closed the wallet without signing/.test(document.querySelector(S)?.textContent ?? ''), SHEET, { timeout: 20000 });
  const f = await page.evaluate((S) => { const d = document.querySelector(S); const st = d.querySelector('.steps'); const r = st.getBoundingClientRect(); const footTop = d.querySelector('.sheet-f').getBoundingClientRect().top; return { seen: r.top >= d.getBoundingClientRect().top && r.bottom <= footTop + 1, bad: st.querySelectorAll('li.bad').length, text: st.innerText }; }, SHEET);
  assert.ok(f.seen, 'the outcome is out of sight'); assert.ok(f.bad >= 1); assert.match(f.text, /Nothing was sent\./);
  const again = await mainButton(page); assert.ok(again.inView); assert.match(again.text, /^Sign in my wallet$/);
  await ctx.close();
});
T('states · done: "sent" with the explorer link at the bottom, in view', async () => {
  const { page, ctx } = await review(390, 800, 'swap', { stub: 'accept' });
  await page.locator(`${SHEET} .btn.big`).click(); await page.locator(`${SHEET} .pick.wl button`).last().click(); await page.waitForSelector(`${SHEET} .btn.big`, { timeout: 20000 });
  await page.locator(`${SHEET} .btn.big`).click();
  await page.waitForSelector(`${SHEET} .rv-done a.btn.p`, { timeout: 20000 });
  const m = await page.evaluate((S) => { const d = document.querySelector(S); const a = d.querySelector('.rv-done a.btn.p'); const r = a.getBoundingClientRect(); return { href: a.href, inView: r.top >= 0 && r.bottom <= innerHeight, steps: d.querySelector('.steps').innerText, done: [...d.querySelectorAll('.rv-done .btn')].map((b) => b.textContent.trim()) }; }, SHEET);
  assert.match(m.href, /\/tx\/0x(ab){32}$/); assert.ok(m.inView); assert.match(m.steps, /Sent\./); assert.ok(m.done.includes('Done'));
  await ctx.close();
});

// ---------- the terminal ----------
for (const theme of ['dark', 'light']) T(`fault 8 · terminal 390 ${theme}: a real chart of at least 120 px sits with the price, above the trade box, and the main button is still in the first view`, async () => {
  const { page, ctx } = await open(390, 800, '/terminal/', { theme, stub: null });
  await page.waitForFunction(() => document.querySelector('#chart')?.dataset.state === 'line', null, { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 20000 });
  const m = await page.evaluate(() => { const c = document.querySelector('#chart').getBoundingClientRect(); const g = document.querySelector('#go').getBoundingClientRect(); const lines = [...document.querySelectorAll('#chart path.cl')].map((p) => (p.getAttribute('d').match(/[ML]/g) ?? []).length);
    return { h: c.height, top: c.top, bottom: c.bottom, goTop: g.top, goBottom: g.bottom, vh: innerHeight, points: lines.reduce((a, b) => a + b, 0), buttons: document.querySelectorAll('#r-live, #r-hist, .ranges').length, note: document.querySelector('#cnote').textContent.trim(), times: [...document.querySelectorAll('#chart .cxl span')].map((s) => s.textContent), y: [...document.querySelectorAll('#chart .cy')].map((s) => s.textContent) }; });
  assert.ok(m.h >= 120, `the chart is ${m.h}px tall`); assert.ok(m.bottom <= m.goTop, 'the chart is not above the trade box'); assert.ok(m.goBottom <= m.vh, `the main button ends at ${Math.round(m.goBottom)} of ${m.vh}`);
  assert.ok(m.points >= 10, `a line of ${m.points} points`); assert.equal(m.buttons, 0, 'Live / History buttons are back');
  assert.match(m.note, /^Last 24 h\. Trades to \d\d:\d\d, then live quotes\.$/); assert.equal(m.times.length, 2); for (const t of m.times) assert.match(t, /\d\d:\d\d/);
  assert.equal(m.y.length, 2); for (const v of m.y) assert.match(v, /^\$[\d,]+(\.\d+)?$/);
  await ctx.close();
});
T('fault 8 · terminal: with no history and two live quotes there is no line, only "Collecting prices"', async () => {
  const { page, ctx } = await open(390, 800, '/terminal/', { stub: null, answer: async (r, u) => { if (!/\/candles$/.test(u.pathname)) return false; await json(r, 200, { chainId: 8453, interval: '15m', priceIn: 'usd', candles: [], source: 'none' }); return true; } });
  await page.waitForFunction(() => /\$\d/.test(document.querySelector('#price').textContent), null, { timeout: 20000 }); await page.waitForTimeout(4500); // the second quote comes 3 s after the first
  const m = await page.evaluate(() => { const c = document.querySelector('#chart'); return { state: c.dataset.state, paths: c.querySelectorAll('path').length, text: c.innerText.replace(/\s+/g, ' '), h: c.getBoundingClientRect().height, note: document.querySelector('#cnote').textContent, chip: document.querySelector('#chg').textContent, lo: document.querySelector('#s-lo').textContent }; });
  assert.equal(m.state, 'collecting'); assert.equal(m.paths, 0, 'a line is drawn from two points'); assert.match(m.text, /^Collecting prices 2 of 10 points$/); assert.ok(m.h >= 120);
  assert.doesNotMatch(m.chip, /%/, 'a change in percent from two points'); assert.match(m.lo, /No history yet/); assert.ok(m.note.length <= 60);
  await ctx.close();
});
T('fault 9 · terminal: the tiles help to decide (best venue, routes compared, the day\'s low and high); no "Price impact 0.00 %", no quote speed', async () => {
  const { page, ctx } = await open(1440, 900, '/terminal/', { stub: null });
  await page.waitForFunction(() => /\$\d/.test(document.querySelector('#s-lo')?.textContent ?? '') && /\d/.test(document.querySelector('#s-n')?.textContent ?? ''), null, { timeout: 20000 });
  const t = (await page.locator('.strip').innerText()).replace(/\s+/g, ' ');
  assert.doesNotMatch(t, /Price impact|\d ms\b|Quote/); assert.match(t, /Best venue now PancakeSwap v3 Routes compared 5 24 h low \$[\d,.]+ 24 h high \$[\d,.]+/);
  // the day's low and high are those of the line: the real candles carry a "high" of $82,355,363 from one odd trade (2026-12-27)
  const range = await page.evaluate(() => ({ lo: document.querySelector('#s-lo').textContent, hi: document.querySelector('#s-hi').textContent, y: [...document.querySelectorAll('#chart .cy')].map((s) => s.textContent) }));
  assert.deepEqual([range.hi, range.lo], range.y, 'the tiles and the chart\'s own scale say different things');
  const chart = await page.evaluate(() => document.querySelector('#chart').getBoundingClientRect().height); assert.ok(chart >= 280, `desktop chart ${chart}px`);
  await ctx.close();
});

// ---------- every demo with the sheet, every size, dark and light ----------
const CONTRAST = () => { // WCAG AA for every text in the open sheet: 4.5, or 3 for large text
  const parse = (c) => { let m = c.match(/^rgba?\(([^)]+)\)$/); if (m) { const p = m[1].split(/[,/ ]+/).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; } m = c.match(/^color\(srgb ([^)]+)\)$/); if (m) { const p = m[1].split(/[/ ]+/).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; } return [0, 0, 0, 0]; };
  const over = (a, b) => { const k = a[3]; return [a[0] * k + b[0] * (1 - k), a[1] * k + b[1] * (1 - k), a[2] * k + b[2] * (1 - k), 1]; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const d = document.querySelector('dialog.sheet[open]'); const bad = [];
  const bgOf = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); const c = parse(s.backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] >= 1) break; } if (n === d) break; } let b = [0, 0, 0, 1]; for (const c of layers.reverse()) b = over(c, b); return b; };
  for (const e of d.querySelectorAll('*')) {
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own) continue;
    if (e.checkVisibility && !e.checkVisibility()) continue; const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (e.closest('[disabled]')) continue; // an off button is exempt (WCAG 1.4.3)
    const s = getComputedStyle(e); const bg = bgOf(e); const fg = over(parse(s.color), bg); const a = lum(fg), b = lum(bg); const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const px = parseFloat(s.fontSize); const large = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5) - 0.01) bad.push(`"${e.textContent.trim().slice(0, 28)}" ${ratio.toFixed(2)} (${s.color} on rgb(${bg.slice(0, 3).map(Math.round).join(',')}))`);
  }
  return bad;
};
for (const demo of Object.keys(TO_REVIEW)) for (const theme of ['dark', 'light']) T(`every size · /${demo}/ ${theme}: 360, 390, 430, 768, 1024, 1440, 1920 and a phone on its side`, async () => {
  const fails = [];
  for (const [w, h] of ALL) {
    const where = `${w}x${h}`; const { page, ctx } = await review(w, h, demo, { theme });
    const b = await mainButton(page); if (!b.inView) fails.push(`${where}: the main button is at ${b.top}..${b.bottom} of ${b.vh}`);
    const m = await page.evaluate((S) => { const d = document.querySelector(S); const r = d.getBoundingClientRect(); const body = d.querySelector('.sheet-b');
      return { out: r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5, sx: document.documentElement.scrollWidth - innerWidth, bx: body.scrollWidth - body.clientWidth, folds: [...d.querySelectorAll('details.fold')].map((f) => f.open),
        small: [...d.querySelectorAll('button, a.btn, summary')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && (q.height < 43.5 || q.width < 43.5); }).map((e) => `${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 16)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`),
        clipped: [...d.querySelectorAll('.am-v b, .fold summary b, .rv-h b, .btn')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim().slice(0, 20)), text: d.innerText }; }, SHEET);
    if (m.out) fails.push(`${where}: the sheet leaves the screen`); if (m.sx > 1) fails.push(`${where}: the page scrolls sideways by ${m.sx}px`); if (m.bx > 1) fails.push(`${where}: the sheet scrolls sideways by ${m.bx}px`);
    if (w < 1100 && m.small.length) fails.push(`${where}: targets under 44 px: ${m.small.join(', ')}`);
    if (m.clipped.length) fails.push(`${where}: clipped: ${m.clipped.join(', ')}`);
    if (m.folds.length !== 3) fails.push(`${where}: ${m.folds.length} parts, not Cost, Checks, Routes`);
    if (w >= 760 && h >= 500 && !m.folds.every(Boolean)) fails.push(`${where}: a wide screen has the room, the details must be open`);
    for (const need of ['You pay', 'You get', 'At least', 'Cost', 'Checks', 'Swaps can lose money.']) if (!m.text.includes(need)) fails.push(`${where}: no "${need}" in view`);
    for (const c of await page.evaluate(CONTRAST)) fails.push(`${where}: contrast ${c}`);
    // opened, every part still fits the width and keeps its contrast
    for (const id of ['cost', 'checks', 'routes']) await openFold(page, id);
    const o = await page.evaluate((S) => { const body = document.querySelector(S + ' .sheet-b'); return { bx: body.scrollWidth - body.clientWidth, rows: [...document.querySelectorAll(S + ' details[data-fold="routes"] tbody tr')].map((t) => Math.round(t.getBoundingClientRect().height)) }; }, SHEET);
    if (o.bx > 1) fails.push(`${where}: opened, the sheet scrolls sideways by ${o.bx}px`); if (o.rows.some((x) => x > 44)) fails.push(`${where}: a venue row on two lines (${o.rows.join(', ')})`);
    for (const c of await page.evaluate(CONTRAST)) fails.push(`${where}: opened, contrast ${c}`);
    if (!(await mainButton(page)).inView) fails.push(`${where}: opened, the main button left the screen`);
    await ctx.close();
  }
  assert.deepEqual(fails, []);
});

// ---------- keyboard and reduced motion ----------
T('keyboard · the parts open with Enter, the button is reached with Tab, Escape closes the sheet (390 and 1440)', async () => {
  for (const [w, h] of [[390, 800], [1440, 900]]) {
    const { page, ctx } = await review(w, h, 'swap');
    const seen = []; for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => { const a = document.activeElement; return a.closest('dialog.sheet[open]') ? (a.tagName === 'SUMMARY' ? 'fold:' + a.parentElement.dataset.fold : a.classList.contains('big') ? 'main' : a.getAttribute('aria-label') ?? a.textContent.trim().slice(0, 12)) : 'OUTSIDE'; })); if (seen.at(-1) === 'main') break; } // after the last control Tab goes to the browser's own bar, as in any modal dialog
    assert.equal(seen.includes('OUTSIDE'), false, `focus left the sheet: ${seen.join(' > ')}`);
    for (const need of ['fold:cost', 'fold:checks', 'fold:routes', 'main']) assert.ok(seen.includes(need), `${w}: Tab never reaches ${need} (${seen.join(' > ')})`);
    await page.locator(`${SHEET} details[data-fold="cost"] summary`).focus();
    const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; }); assert.ok(ring, 'no focus ring on the part');
    const was = await page.locator(`${SHEET} details[data-fold="cost"]`).evaluate((d) => d.open); await page.keyboard.press('Enter');
    assert.equal(await page.locator(`${SHEET} details[data-fold="cost"]`).evaluate((d) => d.open), !was, 'Enter does not open the part');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200); assert.equal(await page.locator(SHEET).count(), 0, 'Escape does not close the sheet');
    await ctx.close();
  }
});
T('reduced motion · the waiting dots and the chevron do not move when the visitor asks for less motion, and do otherwise', async () => {
  const none = async (r, u) => { if (!/\/candles$/.test(u.pathname)) return false; await json(r, 200, { chainId: 8453, interval: '15m', priceIn: 'usd', candles: [], source: 'none' }); return true; };
  for (const [motion, moves] of [['reduce', false], ['no-preference', true]]) {
    const { page, ctx } = await open(390, 800, '/terminal/', { stub: null, motion, answer: none });
    await page.waitForSelector('#chart .cdots i', { timeout: 20000 });
    const dots = await page.evaluate(() => getComputedStyle(document.querySelector('#chart .cdots i')).animationName);
    assert.equal(dots !== 'none', moves, `${motion}: dots animation ${dots}`);
    await TO_REVIEW.terminal(page); await page.waitForSelector(`${SHEET} .btn.big`, { timeout: 20000 });
    const chev = await page.evaluate((S) => parseFloat(getComputedStyle(document.querySelector(S + ' details.fold summary .ic:last-child')).transitionDuration), SHEET);
    assert.equal(chev > 0, moves, `${motion}: chevron transition ${chev}s`);
    await ctx.close();
  }
});

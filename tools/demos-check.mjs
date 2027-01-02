// Real-browser check of the demos build:  node tools/demos-check.mjs [--base http://127.0.0.1:4890] [--live] [--shots <dir>]
// Every route on phones (360, 390, 412 px) and at 1440 px, dark and light: no console error, no refused request (CSP), no
// sideways scroll, layout shift <= 0.01 after first paint, never two sheets open at once, tap targets >= 44 px on the phone, and each demo's main flow clicked through
// to the review sheet with a stub wallet that declines to sign (nothing is ever sent).
// Default: the Order API is answered from tools/fixtures/demos-api.json (recorded live answers, test only), plus one
// pass with the API unreachable (the page must say so and show no number). --live lets the pages reach the real API.
// And a "busy" pass (390 + 1440): every path's first call answers 429 + Retry-After, as the keyless per-IP limit does; the
// page must wait it out, show no "not reachable" banner, and still show the live data (venues, route).
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { headerCuts } from './header-cuts.mjs';
import http from 'node:http';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const BASE = opt('base', 'http://127.0.0.1:4890'); const LIVE = args.includes('--live'); const SHOTS = opt('shots', null);
let chromium;
for (const p of [process.env.PLAYWRIGHT_PATH, root, process.env.USERPROFILE, process.env.HOME].filter(Boolean)) { try { ({ chromium } = createRequire(pathToFileURL(join(p, 'x.js')))('playwright-core')); break; } catch { /* next */ } }
if (!chromium) { console.error('playwright-core not found (npm i -D playwright-core, or set PLAYWRIGHT_PATH)'); process.exit(2); }
import { api, marks } from './demo-api-fixtures.mjs';
import { liveCount } from './demos-gate.mjs';
// A wallet that announces itself (EIP-6963), shares one address and declines every signature.
const STUB = `(() => { const p = { request: async ({ method }) => { if (method === 'eth_requestAccounts' || method === 'eth_accounts') return ['0x00000000000000000000000000000000000000aa']; if (method === 'eth_chainId') return '0x2105'; if (method === 'wallet_switchEthereumChain') return null; if (/^(eth_sendTransaction|eth_signTransaction|wallet_sendCalls|eth_signTypedData.*|personal_sign|eth_sign)$/.test(method)) window.__asked = (window.__asked ?? 0) + 1; throw Object.assign(new Error('User rejected the request'), { code: 4001 }); }, on() {} };
  const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info: { uuid: '1', name: 'Test Wallet', icon: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E', rdns: 'test.wallet' }, provider: p }) }));
  window.addEventListener('eip6963:requestProvider', announce); announce();
  // a Solana wallet (Wallet Standard) that shares one account and declines to sign
  const acct = { address: '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9', publicKey: new Uint8Array(32), chains: ['solana:mainnet'], features: ['solana:signAndSendTransaction'] };
  const sw = { version: '1.0.0', name: 'Test Solana Wallet', icon: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E', chains: ['solana:mainnet'], accounts: [acct], features: { 'standard:connect': { version: '1.0.0', connect: async () => ({ accounts: [acct] }) }, 'standard:events': { version: '1.0.0', on: () => () => {} }, 'solana:signAndSendTransaction': { version: '1.0.0', supportedTransactionVersions: ['legacy', 0], signAndSendTransaction: async () => { window.__asked = (window.__asked ?? 0) + 1; if (window.__unclear) throw new Error('Timed out'); throw Object.assign(new Error('User rejected the request.'), { code: 4001 }); } } } };
  const reg = (api) => api.register(sw);
  window.addEventListener('wallet-standard:app-ready', (e) => reg(e.detail));
  try { window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: reg })); } catch {}
  window.__cls = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__cls += e.value; (window.__clsSrc ??= []).push(e.value.toFixed(3) + ' t' + Math.round(e.startTime) + ' ' + e.sources.map((x) => (x.node?.id ? '#' + x.node.id : (x.node?.nodeName ?? '?').toLowerCase() + (typeof x.node?.className === 'string' && x.node.className ? '.' + x.node.className.split(' ')[0] : '')) + ' y' + Math.round(x.previousRect.y) + '>' + Math.round(x.currentRect.y)).join(', ')); } }).observe({ type: 'layout-shift', buffered: true }); } catch {} })();`;

const counted = liveCount();
const built = await fetch(BASE + '/build.json').then((r) => r.json());
const fails = []; const fail = (where, what) => { fails.push(`${where}: ${what}`); console.log(`FAIL ${where}: ${what}`); };
const sheetOpen = (page) => page.locator('dialog.sheet[open]').first();
const FLOWS = {
  async swap(page, w) { await page.fill('#amt', '0.02'); await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 15000 }); if (!(await page.locator('#venues table.t tbody tr').count())) fail(w, 'no venue rows'); if (!/Demo fee/.test(await page.locator('#sum').innerText())) fail(w, 'no demo fee line'); await page.click('#go'); await review(page, w); },
  // Solana on the swap app: the demo fee line must name 0.10 % and the RouterHouse Squad before anything is signed
  async 'swap-solana'(page, w) { await page.fill('#amt', '0.1'); await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 15000 }); const sum = await page.locator('#sum').innerText(); if (!/Demo fee 0\.10 %/.test(sum) || !/6hbgMt…rc4r/.test(sum)) fail(w, `the Solana fee lines do not show the 0.10 % demo fee to the Squad: ${sum.replace(/\n/g, ' | ').slice(0, 200)}`); await page.click('#go'); await review(page, w, ['Router fee', 'Demo fee 0.10 %', 'You get', 'At least']); },
  async terminal(page, w) { await page.waitForFunction(() => /\$/.test(document.querySelector('#price').textContent), null, { timeout: 15000 }); await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 15000 }); await page.click('#t-route'); if (!(await page.locator('#p-route table.t tbody tr').count())) fail(w, 'route tab has no venues'); await page.click('#t-orders'); await page.click('#t-trade'); await page.click('#go'); await review(page, w); },
  async dca(page, w) { await page.waitForFunction(() => document.querySelectorAll('#plans .btn.p:not([disabled])').length > 0, null, { timeout: 20000 }); if (!/Soon/.test(await page.locator('.note').innerText())) fail(w, 'no Soon label'); await page.locator('#plans .btn.p:not([disabled])').first().click(); await review(page, w); },
  async agent(page, w) { await page.fill('#in', 'swap all my ETH to USDC on Base'); await page.click('#f button'); await page.waitForFunction(() => /refused/.test(document.querySelector('#log').textContent), null, { timeout: 5000 }); await page.fill('#in', 'swap 0.01 ETH to USDC on Base'); await page.click('#f button'); await page.waitForSelector('#side .btn.big:not([disabled])', { timeout: 15000 }); await page.click('#side .btn.big'); await review(page, w); },
  async telegram(page, w) { await page.fill('#in', '/quote 0.1 ETH USDC base'); await page.click('#f button'); await page.waitForSelector('.msg.b .kb .btn', { timeout: 15000 }); if (!/routes? compared/i.test(await page.locator('#log').innerText())) fail(w, 'the bot reply has no route count'); await page.locator('.msg.b .kb .btn').last().click(); await review(page, w); },
  async discord(page, w) { await page.click('#f button[type=submit]'); await page.waitForSelector('.msg.b .kb .btn', { timeout: 15000 }); if (!(await page.locator('.embed .fields div').count())) fail(w, 'no embed fields'); await page.locator('.msg.b .kb button.btn').last().click(); await review(page, w); },
};
// the widget's chain sheet: official chain marks (no grey placeholder), Solana listed, a bottom sheet as tall as its rows
async function widgetChainSheet(page, w) {
  await page.locator('routerhouse-swap').evaluate((e) => e.shadowRoot.querySelector('.top .pick').click());
  await page.waitForTimeout(600);
  const st = await page.locator('routerhouse-swap').evaluate((e) => { const s = e.shadowRoot.querySelector('.sheet'); const rows = [...s.querySelectorAll('.rows > *')]; const card = e.shadowRoot.querySelector('.card').getBoundingClientRect();
    return { open: !s.hidden, rows: rows.length, imgs: [...s.querySelectorAll('.rows img.mk')].filter((i) => i.complete && i.naturalWidth > 0).length, dots: s.querySelectorAll('.rows .dot').length,
      solana: rows.some((r) => /Solana/.test(r.textContent) && r.tagName === 'A' && /app\.routerhouse\.xyz/.test(r.href)), gap: s.getBoundingClientRect().bottom - (rows.at(-1)?.getBoundingClientRect().bottom ?? 0), h: s.getBoundingClientRect().height, cardH: card.height }; });
  if (!st.open) { fail(w, 'the widget chain picker did not open'); return; }
  if (st.dots) fail(w, `widget chain picker: ${st.dots} row(s) with a grey placeholder instead of the chain's mark`);
  if (st.imgs < st.rows) fail(w, `widget chain picker: ${st.imgs} of ${st.rows} chain marks loaded`);
  if (!st.solana) fail(w, 'widget chain picker: no Solana row (to the RouterHouse app)');
  if (st.gap > 24) fail(w, `widget chain sheet: ${Math.round(st.gap)}px of empty space under the last row (the sheet must be as tall as its rows)`);
  await page.locator('routerhouse-swap').evaluate((e) => e.shadowRoot.querySelector('.sheet .x').click());
}
const widgetFlow = async (page, w) => { await page.waitForSelector('#venues table.t tbody tr', { timeout: 15000 }).catch(() => fail(w, 'no venue rows beside the widget')); if (!(await page.locator('#route .route').count())) fail(w, 'no route picture'); if (await page.locator('routerhouse-swap').evaluate((e) => e.shadowRoot.querySelectorAll('select').length)) fail(w, 'the widget draws a native select'); await page.locator('routerhouse-swap').evaluate((e) => e.shadowRoot.querySelector('.pick.tok').click()); if (!(await page.locator('routerhouse-swap').evaluate((e) => !e.shadowRoot.querySelector('.sheet').hidden && e.shadowRoot.querySelectorAll('.sheet .rows button').length > 1))) fail(w, 'the widget token picker did not open'); await page.locator('routerhouse-swap').evaluate((e) => e.shadowRoot.querySelector('.sheet .x').click());
  // the venue comparison beside the widget carries each venue's mark (the shared demo-kit table)
  const vm = await page.evaluate(() => ({ rows: document.querySelectorAll('#venues table.t tbody tr').length, marks: [...document.querySelectorAll('#venues table.t tbody tr img')].filter((i) => i.complete && i.naturalWidth > 0).length }));
  if (vm.rows && vm.marks < vm.rows) fail(w, `the venue comparison shows ${vm.marks} venue marks for ${vm.rows} venues`);
  await widgetChainSheet(page, w); };
for (const r of ['html', 'html-widget', 'vite', 'nextjs']) FLOWS[r] = widgetFlow;
async function review(page, w, needs = ['Router fee', 'Demo fee', 'Network fee', 'Fair price', 'You get', 'At least']) {
  const d = sheetOpen(page); await d.waitFor({ timeout: 10000 });
  await d.locator('.btn.big').waitFor({ timeout: 15000 });
  const text = await d.innerText();
  for (const need of needs) if (!text.includes(need)) fail(w, `review sheet lacks "${need}"`);
  let b = d.locator('.btn.big'); if (/Connect/.test(await b.innerText())) { await b.click(); if ((await page.locator('dialog.sheet[open]').count()) !== 1) fail(w, 'the review and the wallet sheet are open at the same time'); await page.locator('dialog.sheet[open] .pick.wl button').last().click(); b = sheetOpen(page).locator('.btn.big'); await page.waitForFunction(() => /Sign in my wallet|does not hold enough/.test(document.querySelector('dialog.sheet[open]')?.textContent ?? ''), null, { timeout: 15000 }); }
  // against the live API the test wallet holds nothing: the order is refused before signing, in plain words. That is the end state.
  if (LIVE && /does not hold enough/.test(await sheetOpen(page).innerText())) { await sheetOpen(page).locator('.sheet-h .ib').click(); return; }
  await sheetOpen(page).locator('.btn.big').click();
  // live: since the API's funds check (2026-12-11) the empty test wallet is refused when the order is built (after the
  // click), with the same plain "does not hold enough" sentence; that is the same end state, nothing can be signed.
  const END = LIVE ? 'closed the wallet without signing|does not hold enough' : 'closed the wallet without signing';
  const shows = (re) => page.waitForFunction((x) => new RegExp(x).test(document.querySelector('dialog.sheet[open]')?.textContent ?? ''), re, { timeout: 15000 });
  // The order is built again after the click. When the price fell since the review, the page shows the lower amount and asks
  // once more, before any wallet opens (seen live 2027-01-02 at 412 and 768). That is right: accept it, then decline in the wallet.
  const asked = () => page.evaluate(() => window.__asked ?? 0); const before = await asked();
  await shows(`${END}|Sign at the new amounts`).catch(() => {});
  const again = sheetOpen(page).getByText('Sign at the new amounts');
  if (await again.count()) {
    if ((await asked()) !== before) fail(w, 'the wallet was asked before the lower amount was accepted');
    await again.click();
  }
  await shows(END).catch(() => fail(w, 'declining in the wallet did not end in the plain "nothing was sent" state'));
  if ((await asked()) - before > 1) fail(w, 'the wallet was asked more than once');
  await sheetOpen(page).locator('.sheet-h .ib').click();
}

const browser = await chromium.launch();
const ONLY = opt('only', null); const WIDTHS = opt('widths', '360,390,412,768,1440').split(',').map(Number); const PHONE = (x) => x < 700; const TAPS = (x) => x < 1100; const MODES = LIVE ? ['live'] : opt('modes', 'fixtures,down,busy').split(',');
// --live: pace like a visitor (2026-12-13 diagnostic, rhdemos-diag): back to back from one IP the check sent ~1 API call/s
// with 5/s peaks over 13 pages and drew 429s from the keyless limit (2/s, burst 6), which no single visitor does. A copy of
// that limit's bucket, refilled at 1.5/s (under the 2/s), counts every API request; each page opens only when the bucket
// is full again, as for a visitor arriving fresh. Checks and timeouts are unchanged.
const PACE = { rps: 1.5, burst: 6 };
const bucket = { tokens: PACE.burst, at: Date.now() };
const refill = () => { const now = Date.now(); bucket.tokens = Math.min(PACE.burst, bucket.tokens + ((now - bucket.at) / 1000) * PACE.rps); bucket.at = now; };
const apiCall = (u) => { if (u.startsWith('https://api.routerhouse.xyz')) { refill(); bucket.tokens -= 1; } };
async function pace() { for (;;) { refill(); if (bucket.tokens >= PACE.burst - 0.01) return; await new Promise((r) => setTimeout(r, Math.ceil(((PACE.burst - bucket.tokens) / PACE.rps) * 1000))); } }
const routes = ['', ...built.routes, 'swap-solana'].filter((r) => !ONLY || ONLY.split(',').includes(r || 'gallery'));
for (const mode of MODES) for (const width of WIDTHS) for (const theme of mode === 'down' ? ['dark'] : ['dark', 'light']) {
  if (mode === 'busy' && width !== 390 && width !== 1440) continue; // the 429 pass: one phone and one desktop width
  const ctx = await browser.newContext({ viewport: { width, height: PHONE(width) ? (width === 412 ? 915 : 800) : 900 }, hasTouch: PHONE(width), isMobile: PHONE(width), reducedMotion: 'reduce' });
  await ctx.addInitScript(STUB);
  await ctx.route('**/__events', (r) => r.abort()); // the preview server's live reload must not reload a page under test
  if (mode !== 'live') await ctx.route('https://api.routerhouse.xyz/**', (r) => api(r, mode));
  if (mode === 'live') ctx.on('request', (q) => apiCall(q.url()));
  if (mode === 'live') ctx.on('request', (q) => counted.seen(q.url()));
  if (mode !== 'live') await ctx.route('https://routerhouse.xyz/**', (r) => marks(r)); // chain + venue marks from the repo; hosted builds: not part of this check
  for (const route of routes) {
    const w = `/${route}${route ? '/' : ''} ${width} ${theme} ${mode}`;
    const hosted = route === 'html' || route === 'html-widget' || route === 'vite' || route === 'nextjs';
    if (mode === 'live') await pace();
    const page = await ctx.newPage(); const errs = [];
    page.on('console', (m) => { if (m.type() === 'error' && !(mode !== 'live' && /ERR_CONNECTION_REFUSED/.test(m.text())) && !(mode === 'live' && /status of (409|429|503) /.test(m.text())) && !(mode === 'busy' && /status of 429 /.test(m.text()))) errs.push(m.text().slice(0, 200)); }); // live: the empty test wallet gets 409 INSUFFICIENT_BALANCE, a burst of checks can get 429 or 503 BUSY (the API's capacity guard, Retry-After); the pages answer all three in plain words
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) errs.push(`${r.status()} ${r.url().slice(BASE.length)}`); });
    // the first coin is asked for once: a second round cancels the first and costs a visitor seconds (2026-12-27, /token-box/ over 3 s)
    const coin = []; if (mode !== 'live') page.on('request', (q) => { const u = new URL(q.url()); if (/^\/v1\/launchpad\/tokens\/[^/]+\/[^/]+$/.test(u.pathname)) coin.push(u.pathname); });
    page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
    try {
      await page.goto(route === 'swap-solana' ? `${BASE}/swap/?chain=solana&theme=${theme}` : `${BASE}/${route}${route ? '/' : ''}?theme=${theme}`, { waitUntil: 'load' });
      await page.waitForTimeout(mode === 'down' ? 2500 : 1500);
      if (route === 'token-box' && mode === 'fixtures' && coin.length !== 1) fail(w, `the first coin was asked for ${coin.length} times, not once`);
      if (mode === 'down') {
        if (!(await page.locator('.apidown:not([hidden])').count())) fail(w, 'API down but no "not reachable" banner');
        // a figure may show only as the recorded quote, labelled Recorded, and nothing can be signed from it
        const st = await page.evaluate(() => ({ nums: [...document.querySelectorAll('#out,#price,.livebox b,#plans td.r:nth-child(4)')].map((e) => e.textContent.trim()).filter((t) => /\d/.test(t) && t !== '0'), rec: [...document.querySelectorAll('.tag')].some((t) => /^Recorded /.test(t.textContent.trim())), go: [...document.querySelectorAll('#go')].some((b) => !b.disabled) }));
        if (st.nums.length && !st.rec) fail(w, `a number is shown while the API is down, with no "Recorded" label: ${st.nums.join(' | ')}`);
        if (st.go) fail(w, 'the review button is enabled while the API is down');
      } else {
        if (await page.locator('.apidown:not([hidden])').count()) fail(w, 'the "API not reachable" banner shows while the API answers');
        if (FLOWS[route] && theme === 'dark') await FLOWS[route](page, w);
      }
      await page.waitForTimeout(400);
      const m = await page.evaluate((phone) => ({ sx: document.documentElement.scrollWidth - window.innerWidth, cls: window.__cls ?? 0, clsSrc: (window.__clsSrc ?? []).join(' ~ '),
        sheets: document.querySelectorAll('dialog.sheet[open]').length, small: phone ? [...document.querySelectorAll('button,a.btn,a.fl,select,input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 43.5 && !e.closest('dialog:not([open])'); }).map((e) => `${e.tagName.toLowerCase()}.${e.className || e.id} ${Math.round(e.getBoundingClientRect().height)}px`).slice(0, 6) : [] }), TAPS(width));
      if (m.sx > 1) fail(w, `sideways scroll ${m.sx}px`);
      if (m.cls > 0.01) fail(w, `layout shift ${m.cls.toFixed(3)} (${m.clsSrc.split(' ~ ').slice(0, process.env.CLS_ALL ? 40 : 4).join(' | ')})`);
      if (m.sheets > 1) fail(w, `${m.sheets} sheets open at once`);
      if (m.small.length) fail(w, `tap targets under 44px: ${m.small.join(', ')}`);
      for (const e of errs) fail(w, `console: ${e}`);
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${route || 'gallery'}-${width}-${theme}-${mode}.png`), fullPage: false }); }
    } catch (e) { fail(w, String(e).split('\n').slice(0, 3).join(' ').slice(0, 400)); for (const x of errs) fail(w, `console: ${x}`); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `FAIL-${route || 'gallery'}-${width}-${theme}-${mode}.png`) }).catch(() => {}); } }
    await page.close();
  }
  await ctx.close();
}
// ---- the price falls between the review and the order: the same review() as in the live check must come to the same end ----
if (!LIVE && MODES.includes('fixtures') && (!ONLY || ONLY.split(',').includes('swap-solana'))) for (const width of [412, 768]) {
  const w = `/swap-solana/ price fell ${width}`; let quote = null; let orders = 0;
  const ctx = await browser.newContext({ viewport: { width, height: 915 }, hasTouch: PHONE(width), isMobile: PHONE(width), reducedMotion: 'reduce' });
  await ctx.addInitScript(STUB); await ctx.route('**/__events', (r) => r.abort());
  await ctx.route('https://routerhouse.xyz/**', (r) => marks(r)); await ctx.route('https://api.routerhouse.xyz/**', (r) => api(r, 'fixtures'));
  const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await ctx.route('https://api.routerhouse.xyz/v1/chains/solana/height*', (r) => json(r, { chainId: 'solana', blockHeight: 900, slot: 1 }));
  await ctx.route('https://api.routerhouse.xyz/v1/order*', (r) => { orders++; const min = String(BigInt(quote.otherAmountThreshold) - 1n); return json(r, { ...quote, otherAmountThreshold: min, minOutAmount: min, transaction: 'AQID', lastValidBlockHeight: 1000, signWithinSeconds: 28 }); });
  const page = await ctx.newPage(); page.on('response', async (r) => { if (/\/v1\/quote\?.*solana/.test(r.url())) quote = await r.json().catch(() => quote); });
  try {
    await page.goto(`${BASE}/swap/?chain=solana&theme=dark`, { waitUntil: 'load' }); await FLOWS['swap-solana'](page, w);
    if (orders !== 1) fail(w, `${orders} orders were built, not one`);
    if ((await page.evaluate(() => window.__asked ?? 0)) !== 1) fail(w, 'the wallet was not asked exactly once');
  } catch (e) { fail(w, String(e).split('\n').slice(0, 3).join(' ').slice(0, 300)); }
  await ctx.close();
}
// ---- signing on Solana: a lower amount is shown before it is signed; a wallet that gives no clear answer never leads to a second swap ----
if (!LIVE && MODES.includes('fixtures') && (!ONLY || ONLY.split(',').includes('swap-solana'))) for (const width of [390, 1440]) for (const theme of ['dark', 'light']) {
  const w = `/swap/ signing ${width} ${theme}`; let height = 900; let lower = false;
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: PHONE(width), isMobile: PHONE(width), reducedMotion: 'reduce' });
  await ctx.addInitScript(STUB); await ctx.route('**/__events', (r) => r.abort());
  await ctx.route('https://routerhouse.xyz/**', (r) => marks(r)); await ctx.route('https://api.routerhouse.xyz/**', (r) => api(r, 'fixtures'));
  await ctx.route('https://api.routerhouse.xyz/v1/chains/solana/height*', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ chainId: 'solana', blockHeight: height, slot: 1 }) }));
  await ctx.route('https://api.routerhouse.xyz/v1/order*', async (r) => { if (!lower) return r.fallback(); const u = new URL(r.request().url()); const q = u.searchParams; const { order } = lower; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ...order, inAmount: q.get('amount'), transaction: 'AQID', lastValidBlockHeight: 1000, signWithinSeconds: 28 }) }); });
  const page = await ctx.newPage(); const quotes = [];
  page.on('response', async (r) => { if (/\/v1\/quote\?.*solana/.test(r.url())) quotes.push(await r.json().catch(() => null)); });
  const sheet = () => sheetOpen(page); const shot = async (n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `sign-${n}-${width}-${theme}.png`) }); } };
  const until = (re) => page.waitForFunction((x) => new RegExp(x).test(document.querySelector('dialog.sheet[open]')?.textContent ?? ''), re, { timeout: 15000 });
  try {
    await page.goto(`${BASE}/swap/?chain=solana&theme=${theme}`, { waitUntil: 'load' }); await page.fill('#amt', '0.1'); await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 15000 });
    await page.click('#go'); await sheet().locator('.btn.big').waitFor({ timeout: 15000 });
    await sheet().locator('.btn.big').click(); await page.locator('dialog.sheet[open] .pick.wl button').last().click(); await until('Sign in my wallet');
    const was = quotes.at(-1); const min = String(BigInt(was.otherAmountThreshold) * 9n / 10n);
    lower = { order: { ...was, otherAmountThreshold: min, minOutAmount: min } };
    await sheet().locator('.btn.big').click(); await until('Sign at the new amounts'); await page.waitForTimeout(300); await shot('lower');
    if (await page.evaluate(() => window.__asked)) fail(w, 'the wallet was asked before the lower amount was accepted');
    await page.evaluate(() => { window.__unclear = true; }); await sheet().locator('.btn.big').click();
    await until('may have been sent'); await page.waitForTimeout(300); await shot('unclear');
    if (!(await sheet().getByText('Your swap may have been sent').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }))) fail(w, 'the warning is not in view');
    if ((await page.evaluate(() => window.__asked)) !== 1) fail(w, 'the wallet was not asked exactly once');
    if (await sheet().getByText(/Sign in my wallet|start again/).count()) fail(w, 'a second swap is offered while the first can still go through');
    // closing the sheet does not bring "Sign" back
    await sheet().locator('.sheet-h .ib').click(); await page.click('#go'); await until('may have been sent');
    if (await sheet().getByText(/Sign in my wallet|start again/).count()) fail(w, 'closing the review brings "Sign" back while the first swap can still go through');
    height = 1001; await until('start again'); await shot('over');
    const m = await page.evaluate((phone) => ({ sx: document.documentElement.scrollWidth - window.innerWidth, small: phone ? [...document.querySelectorAll('dialog.sheet[open] button, dialog.sheet[open] a.btn')].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.height < 43.5; }).length : 0 }), PHONE(width));
    if (m.sx > 1) fail(w, `sideways scroll ${m.sx}px`); if (m.small) fail(w, `${m.small} tap targets under 44px`);
    await sheet().getByText('start again').click(); await until('Sign in my wallet');
  } catch (e) { fail(w, String(e).split('\n').slice(0, 3).join(' ').slice(0, 300)); await shot('FAIL'); }
  await ctx.close();
}
// ---- the home page links every built demo (Demo + Code), the demo switcher is real links ----
if (!ONLY || ONLY.split(',').includes('gallery')) {
  const page = await browser.newPage();
  await page.route('https://api.routerhouse.xyz/**', (r) => (LIVE ? r.continue() : api(r, 'fixtures'))); await page.route('**/__events', (r) => r.abort());
  await page.goto(`${BASE}/`, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const links = await page.evaluate(() => ({ demo: [...document.querySelectorAll('a[data-demo]')].map((a) => new URL(a.href).pathname), code: [...document.querySelectorAll('a[data-code]')].map((a) => a.href) }));
  for (const r of built.routes.filter((x) => !(built.aliases || []).includes(x))) { // an alias (/chart/ = the Token box) is served, not listed
    if (!links.demo.includes(`/${r}/`)) fail('/ home', `demo /${r}/ is built but the home page does not link it (Demo)`);
    if (!links.code.some((u) => u.includes('/tree/main/examples/'))) fail('/ home', 'no Code links on the home page');
  }
  await page.goto(`${BASE}/swap/`, { waitUntil: 'load' }); await page.waitForTimeout(800); // the switcher is on every demo page; the home page lists the demos itself
  await page.locator('.dbar .hb.sw').click(); await page.waitForTimeout(300);
  const sw = await page.evaluate(() => [...document.querySelectorAll('dialog.sheet[open] .pick.demos a[href]')].map((a) => new URL(a.href).pathname));
  for (const r of built.routes.filter((x) => !(built.aliases || []).includes(x))) if (!sw.includes(`/${r}/`)) fail('/ switcher', `the demo switcher has no link to /${r}/`);
  await page.close();
}
// ---- phones with no wallet in the browser: "Open in <wallet>" links that open THIS page (same query) in the wallet ----
if (!LIVE && (!ONLY || ONLY.split(',').includes('swap'))) for (const fam of ['evm', 'solana']) for (const width of [360, 390, 412]) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  await ctx.route('https://api.routerhouse.xyz/**', (r) => api(r, 'fixtures')); await ctx.route('https://routerhouse.xyz/**', (r) => marks(r)); await ctx.route('**/__events', (r) => r.abort());
  const page = await ctx.newPage(); const w = `/swap/ ${width} phone, no wallet, ${fam}`;
  const url = `${BASE}/swap/?chain=${fam === 'solana' ? 'solana' : 'base'}`;
  await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(800);
  await page.locator('.dbar .hb:not(.sw):not(.chainb)').click(); await page.waitForTimeout(400);
  const got = await page.evaluate(() => ({ links: [...document.querySelectorAll('dialog.sheet[open] .pick.pw a')].map((a) => ({ w: a.dataset.wallet, href: a.href, img: a.querySelector('img')?.naturalWidth ?? 0 })), dead: /No wallet found/.test(document.querySelector('dialog.sheet[open]')?.textContent ?? '') }));
  const want = fam === 'solana' ? ['phantom', 'solflare', 'backpack'] : ['metamask', 'coinbase', 'trust'];
  for (const id of want) { const l = got.links.find((x) => x.w === id); if (!l) fail(w, `no "Open in ${id}" link`); else { if (!l.img) fail(w, `${id}: the wallet's mark did not load`); const inner = decodeURIComponent(l.href); if (!inner.includes(new URL(url).host + '/swap/?chain=')) fail(w, `${id}: the link does not carry this page's URL: ${l.href.slice(0, 120)}`); } }
  if (got.dead) fail(w, 'the old dead-end "No wallet found" text is back');
  // the header stays live over the scrim: a tap on the Menu button closes the sheet and opens the menu, whose Theme row changes the
  // theme (the sites' phone header keeps the theme in the menu since 2026-12-19)
  const before = await page.evaluate(() => document.documentElement.dataset.themePref);
  const mb = await page.locator('header .rh-menubtn').boundingBox();
  if (!mb) fail(w, 'the phone header has no Menu button');
  else {
    await page.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2); await page.waitForTimeout(400);
    const opened = await page.evaluate(() => ({ sheets: document.querySelectorAll('dialog.sheet[open]').length, menu: document.querySelector('header .rh-menubtn').getAttribute('aria-expanded') }));
    if (opened.sheets) fail(w, 'a tap on the header left the sheet open');
    if (opened.menu !== 'true') fail(w, 'a tap on the header Menu button under an open sheet did not open the menu');
    else {
      await page.locator('#rh-sheet [data-rh-theme]').click({ timeout: 5000 }).catch(() => fail(w, 'the Theme row of the menu cannot be tapped')); await page.waitForTimeout(200);
      if (await page.evaluate(() => document.documentElement.dataset.themePref) === before) fail(w, 'the Theme row of the menu did nothing');
    }
  }
  await ctx.close();
}
// the page's HTML arriving in two parts, cut inside the header (a slow connection, a busy phone): the parts already painted stay where
// they are when the rest comes in. By chance this moved "Open app" by 245 px in one run of three; here it is forced every time.
if (!LIVE && (!ONLY || ONLY.split(',').includes('vite'))) {
  // the places come from the header itself (header-cuts.mjs). `steady` off = the rule that holds a half-arrived header back is taken out:
  // the header must then be seen to move, or this check would pass on a header that jumps
  const STEADY = /:not\(:has\(\+\s*\*\)\)[^{}]*\{\s*visibility:\s*hidden;?\s*\}/g; let cut = null, steady = true, taken = 0;
  const srv = http.createServer(async (q, s) => {
    const u = new URL(q.url, 'http://x'); const up = await fetch(BASE + u.pathname, { headers: { accept: q.headers.accept ?? '*/*' } }); let b = Buffer.from(await up.arrayBuffer()); const type = up.headers.get('content-type') ?? '';
    if (!steady && /html|css/.test(type)) b = Buffer.from(b.toString('utf8').replace(STEADY, () => { taken += 1; return '{}'; }));
    s.writeHead(up.status, { 'content-type': type }); if (!type.includes('html') || !cut) return s.end(b);
    const t = b.toString('utf8'), at = t.lastIndexOf('<', t.indexOf('data-chrome="header"')) + cut.at;
    s.write(t.slice(0, at)); setTimeout(() => s.end(t.slice(at)), 900);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const arrive = async (width) => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await ctx.addInitScript(() => { window.__head = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput && e.sources.some((x) => x.node?.closest?.('[data-chrome="header"]') ?? x.node?.parentElement?.closest('[data-chrome="header"]'))) window.__head.push(e.value); }).observe({ type: 'layout-shift', buffered: true }); });
    const page = await ctx.newPage(); await page.goto(`http://127.0.0.1:${srv.address().port}/vite/?theme=light`, { waitUntil: 'load' }); await page.waitForTimeout(500);
    const m = await page.evaluate(() => ({ moved: window.__head.reduce((a, b) => a + b, 0), shown: getComputedStyle(document.querySelector('header .rh-top-act')).visibility }));
    await ctx.close(); return m;
  };
  let cuts = []; try { cuts = headerCuts(await (await fetch(`${BASE}/vite/`)).text()); } catch (e) { fail('/vite/ header in two parts', e.message); }
  for (const width of [390, 768, 1440]) for (cut of cuts) {
    const w = `/vite/ ${width} header in two parts, cut ${cut.name}`; const m = await arrive(width);
    if (m.moved > 0.001) fail(w, `the header moved by ${m.moved.toFixed(4)} when its second part arrived`);
    if (m.shown !== 'visible') fail(w, 'the header buttons stay hidden after the page has loaded');
  }
  if (cuts.length) {
    steady = false; let seen = 0; for (cut of cuts.filter((c) => c.name.startsWith('after button'))) seen = Math.max(seen, (await arrive(1440)).moved);
    if (!taken || seen <= 0.001) fail('/vite/ header in two parts, the check itself', taken ? 'a header that jumps was not seen to move' : 'the rule that holds a half-arrived header back was not found, so the check could not be tried on a header that jumps');
    else console.log(`header in two parts: ${cuts.length} places at 3 widths; without the rule it is seen to move by ${seen.toFixed(4)}`);
  }
  srv.close();
}
await browser.close();
console.log(fails.length ? `DEMOS CHECK: FAIL (${fails.length})` : `DEMOS CHECK: PASS (${routes.length} routes, ${WIDTHS.join(' + ')} px, dark + light, API ${LIVE ? 'live' : MODES.join(' + ').replace('fixtures', 'recorded answers').replace('down', 'unreachable')})`);
if (LIVE) console.log(counted.say());
process.exit(fails.length ? 1 : 0);

// Real-browser check of the demos build:  node tools/demos-check.mjs [--base http://127.0.0.1:4890] [--live] [--shots <dir>]
// Every route at 390 and 1440 px, dark and light: no console error, no refused request (CSP), no sideways scroll,
// layout shift <= 0.02 after first paint, tap targets >= 44 px on the phone, and each demo's main flow clicked through
// to the review sheet with a stub wallet that declines to sign (nothing is ever sent).
// Default: the Order API is answered from tools/fixtures/demos-api.json (recorded live answers, test only), plus one
// pass with the API unreachable (the page must say so and show no number). --live lets the pages reach the real API.
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const BASE = opt('base', 'http://127.0.0.1:4890'); const LIVE = args.includes('--live'); const SHOTS = opt('shots', null);
let chromium;
for (const p of [process.env.PLAYWRIGHT_PATH, root, process.env.USERPROFILE, process.env.HOME].filter(Boolean)) { try { ({ chromium } = createRequire(pathToFileURL(join(p, 'x.js')))('playwright-core')); break; } catch { /* next */ } }
if (!chromium) { console.error('playwright-core not found (npm i -D playwright-core, or set PLAYWRIGHT_PATH)'); process.exit(2); }
const fx = JSON.parse(readFileSync(join(root, 'tools/fixtures/demos-api.json'), 'utf8'));
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
async function api(route, mode) {
  if (mode === 'down') return route.abort('connectionrefused');
  const u = new URL(route.request().url()); const p = u.pathname; const q = u.searchParams;
  if (p === '/v1/chains') return json(route, 200, { chains: fx.chains });
  if (p === '/v1/quote' || p === '/v1/order') {
    const chain = q.get('chainId');
    if (chain === 'solana') return json(route, 200, { ...fx.solana, inputMint: q.get('inputMint'), outputMint: q.get('outputMint'), inAmount: q.get('amount'), ...(q.get('platformFeeBps') ? {} : { platformFee: null }), ...(p === '/v1/order' ? { transaction: 'AQID', lastValidBlockHeight: 1 } : {}) });
    const rec = fx.quotes[chain]; if (!rec) return json(route, 422, { error: { code: 'NO_ROUTE', message: 'No route for this pair and amount.' } });
    if (Number(q.get('platformFeeBps')) > 0) return json(route, 422, { error: { code: 'NOT_SUPPORTED_YET', message: 'Integrator fees are not supported yet.' } });
    const body = { ...rec, inputToken: q.get('inputToken'), outputToken: q.get('outputToken'), inAmount: q.get('amount') };
    return json(route, 200, p === '/v1/order' ? { ...body, taker: q.get('taker'), recipient: q.get('taker'), approvals: [], transaction: { chainId: Number(chain), to: rec.route.contract, data: '0x', value: '0' }, simulated: true, next: 'sign' } : body);
  }
  const tk = p.match(/^\/v1\/tokens\/([^/]+)\/([^/]+)$/); if (tk) { const rec = fx.tokens?.[`${tk[1]}:${tk[2].toLowerCase()}`]; return json(route, 200, rec ?? { chainId: Number(tk[1]), address: tk[2], symbol: 'TOKEN', decimals: 18, chart: { range: '24h', points: [], source: 'none', text: 'No price history yet.' } }); }
  const v = p.match(/^\/v1\/chains\/([^/]+)\/venues$/); if (v) return json(route, 200, fx.venues[v[1]] ?? { venues: [] });
  return json(route, 404, { error: { code: 'NOT_FOUND', message: 'Not recorded in the test fixtures.' } });
}
// A wallet that announces itself (EIP-6963), shares one address and declines every signature.
const STUB = `(() => { const p = { request: async ({ method }) => { if (method === 'eth_requestAccounts' || method === 'eth_accounts') return ['0x00000000000000000000000000000000000000aa']; if (method === 'eth_chainId') return '0x2105'; if (method === 'wallet_switchEthereumChain') return null; throw Object.assign(new Error('User rejected the request'), { code: 4001 }); }, on() {} };
  const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info: { uuid: '1', name: 'Test Wallet', icon: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E', rdns: 'test.wallet' }, provider: p }) }));
  window.addEventListener('eip6963:requestProvider', announce); announce();
  // a Solana wallet (Wallet Standard) that shares one account and declines to sign
  const acct = { address: '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9', publicKey: new Uint8Array(32), chains: ['solana:mainnet'], features: ['solana:signAndSendTransaction'] };
  const sw = { version: '1.0.0', name: 'Test Solana Wallet', icon: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E', chains: ['solana:mainnet'], accounts: [acct], features: { 'standard:connect': { version: '1.0.0', connect: async () => ({ accounts: [acct] }) }, 'standard:events': { version: '1.0.0', on: () => () => {} }, 'solana:signAndSendTransaction': { version: '1.0.0', supportedTransactionVersions: ['legacy', 0], signAndSendTransaction: async () => { throw Object.assign(new Error('User rejected the request.'), { code: 4001 }); } } } };
  const reg = (api) => api.register(sw);
  window.addEventListener('wallet-standard:app-ready', (e) => reg(e.detail));
  try { window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: reg })); } catch {}
  window.__cls = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch {} })();`;

const built = await fetch(BASE + '/build.json').then((r) => r.json());
const fails = []; const fail = (where, what) => { fails.push(`${where}: ${what}`); console.log(`FAIL ${where}: ${what}`); };
const sheetOpen = (page) => page.locator('dialog.sheet[open]').first();
const FLOWS = {
  async swap(page, w) { await page.fill('#amt', '0.02'); await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 15000 }); if (!(await page.locator('#venues table.t tbody tr').count())) fail(w, 'no venue rows'); if (!/Demo fee/.test(await page.locator('#sum').innerText())) fail(w, 'no demo fee line'); await page.click('#go'); await review(page, w); },
  // Solana on the swap app: the demo fee line must name 0.10 % and the RouterHouse Squad before anything is signed
  async 'swap-solana'(page, w) { await page.fill('#amt', '0.1'); await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 15000 }); const sum = await page.locator('#sum').innerText(); if (!/Demo fee 0\.10 %/.test(sum) || !/7S9b5c…gykX/.test(sum)) fail(w, `the Solana fee lines do not show the 0.10 % demo fee to the Squad: ${sum.replace(/\n/g, ' | ').slice(0, 200)}`); await page.click('#go'); await review(page, w, ['Router fee', 'Demo fee 0.10 %', 'You get', 'At least']); },
  async terminal(page, w) { await page.waitForFunction(() => /\$/.test(document.querySelector('#price').textContent), null, { timeout: 15000 }); await page.waitForFunction(() => !document.querySelector('#go').disabled, null, { timeout: 15000 }); await page.click('#t-route'); if (!(await page.locator('#p-route table.t tbody tr').count())) fail(w, 'route tab has no venues'); await page.click('#t-orders'); await page.click('#t-trade'); await page.click('#go'); await review(page, w); },
  async dca(page, w) { await page.waitForFunction(() => document.querySelectorAll('#plans .btn.p:not([disabled])').length > 0, null, { timeout: 20000 }); if (!/Soon/.test(await page.locator('.note').innerText())) fail(w, 'no Soon label'); await page.locator('#plans .btn.p:not([disabled])').first().click(); await review(page, w); },
  async agent(page, w) { await page.fill('#in', 'swap all my ETH to USDC on Base'); await page.click('#f button'); await page.waitForFunction(() => /refused/.test(document.querySelector('#log').textContent), null, { timeout: 5000 }); await page.fill('#in', 'swap 0.01 ETH to USDC on Base'); await page.click('#f button'); await page.waitForSelector('#side .btn.big:not([disabled])', { timeout: 15000 }); await page.click('#side .btn.big'); await review(page, w); },
  async telegram(page, w) { await page.fill('#in', '/quote 0.1 ETH USDC base'); await page.click('#f button'); await page.waitForSelector('.msg.b .kb .btn', { timeout: 15000 }); if (!/routes? compared/i.test(await page.locator('#log').innerText())) fail(w, 'the bot reply has no route count'); await page.locator('.msg.b .kb .btn').last().click(); await review(page, w); },
  async discord(page, w) { await page.click('#f button[type=submit]'); await page.waitForSelector('.msg.b .kb .btn', { timeout: 15000 }); if (!(await page.locator('.embed .fields div').count())) fail(w, 'no embed fields'); await page.locator('.msg.b .kb button.btn').last().click(); await review(page, w); },
};
const widgetFlow = async (page, w) => { await page.waitForSelector('#venues table.t tbody tr', { timeout: 15000 }).catch(() => fail(w, 'no venue rows beside the widget')); if (!(await page.locator('#route .route').count())) fail(w, 'no route picture'); if (await page.locator('routerhouse-swap').evaluate((e) => e.shadowRoot.querySelectorAll('select').length)) fail(w, 'the widget draws a native select'); await page.locator('routerhouse-swap').evaluate((e) => e.shadowRoot.querySelector('.pick.tok').click()); if (!(await page.locator('routerhouse-swap').evaluate((e) => !e.shadowRoot.querySelector('.sheet').hidden && e.shadowRoot.querySelectorAll('.sheet .rows button').length > 1))) fail(w, 'the widget token picker did not open'); await page.locator('routerhouse-swap').evaluate((e) => e.shadowRoot.querySelector('.sheet .x').click()); };
for (const r of ['html', 'html-widget', 'vite', 'nextjs']) FLOWS[r] = widgetFlow;
async function review(page, w, needs = ['Router fee', 'Demo fee', 'Network fee', 'Fair price', 'You get', 'At least']) {
  const d = sheetOpen(page); await d.waitFor({ timeout: 10000 });
  await d.locator('.btn.big').waitFor({ timeout: 15000 });
  const text = await d.innerText();
  for (const need of needs) if (!text.includes(need)) fail(w, `review sheet lacks "${need}"`);
  let b = d.locator('.btn.big'); if (/Connect/.test(await b.innerText())) { await b.click(); await page.locator('dialog.sheet[open] .pick button').last().click(); b = sheetOpen(page).locator('.btn.big'); await page.waitForFunction(() => /Sign in my wallet|does not hold enough/.test(document.querySelector('dialog.sheet[open]')?.textContent ?? ''), null, { timeout: 15000 }); }
  // against the live API the test wallet holds nothing: the order is refused before signing, in plain words. That is the end state.
  if (LIVE && /does not hold enough/.test(await sheetOpen(page).innerText())) { await sheetOpen(page).locator('.sheet-h .ib').click(); return; }
  await sheetOpen(page).locator('.btn.big').click();
  // live: since the API's funds check (2026-12-11) the empty test wallet is refused when the order is built (after the
  // click), with the same plain "does not hold enough" sentence; that is the same end state, nothing can be signed.
  const END = LIVE ? 'closed the wallet without signing|does not hold enough' : 'closed the wallet without signing';
  await page.waitForFunction((re) => new RegExp(re).test(document.querySelector('dialog.sheet[open]')?.textContent ?? ''), END, { timeout: 15000 }).catch(() => fail(w, 'declining in the wallet did not end in the plain "nothing was sent" state'));
  await sheetOpen(page).locator('.sheet-h .ib').click();
}

const browser = await chromium.launch();
const ONLY = opt('only', null); const WIDTHS = opt('widths', '390,1440').split(',').map(Number); const MODES = LIVE ? ['live'] : opt('modes', 'fixtures,down').split(',');
const routes = ['', ...built.routes, 'swap-solana'].filter((r) => !ONLY || ONLY.split(',').includes(r || 'gallery'));
for (const mode of MODES) for (const width of WIDTHS) for (const theme of mode === 'down' ? ['dark'] : ['dark', 'light']) {
  const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, hasTouch: width === 390, isMobile: width === 390, reducedMotion: 'reduce' });
  await ctx.addInitScript(STUB);
  await ctx.route('**/__events', (r) => r.abort()); // the preview server's live reload must not reload a page under test
  if (mode !== 'live') await ctx.route('https://api.routerhouse.xyz/**', (r) => api(r, mode));
  if (mode !== 'live') await ctx.route('https://routerhouse.xyz/**', (r) => r.abort('connectionrefused')); // hosted builds: not part of this check
  for (const route of routes) {
    const w = `/${route}${route ? '/' : ''} ${width} ${theme} ${mode}`;
    const hosted = route === 'html' || route === 'html-widget' || route === 'vite' || route === 'nextjs';
    const page = await ctx.newPage(); const errs = [];
    page.on('console', (m) => { if (m.type() === 'error' && !(mode !== 'live' && /ERR_CONNECTION_REFUSED/.test(m.text())) && !(mode === 'live' && /status of (409|429|503) /.test(m.text()))) errs.push(m.text().slice(0, 200)); }); // live: the empty test wallet gets 409 INSUFFICIENT_BALANCE, a burst of checks can get 429 or 503 BUSY (the API's capacity guard, Retry-After); the pages answer all three in plain words
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) errs.push(`${r.status()} ${r.url().slice(BASE.length)}`); });
    page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
    try {
      await page.goto(route === 'swap-solana' ? `${BASE}/swap/?chain=solana&theme=${theme}` : `${BASE}/${route}${route ? '/' : ''}?theme=${theme}`, { waitUntil: 'load' });
      await page.waitForTimeout(mode === 'down' ? 2500 : 1500);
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
      const m = await page.evaluate((phone) => ({ sx: document.documentElement.scrollWidth - window.innerWidth, cls: window.__cls ?? 0,
        small: phone ? [...document.querySelectorAll('button,a.btn,select,input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 43.5 && !e.closest('dialog:not([open])'); }).map((e) => `${e.tagName.toLowerCase()}.${e.className || e.id} ${Math.round(e.getBoundingClientRect().height)}px`).slice(0, 6) : [] }), width === 390);
      if (m.sx > 1) fail(w, `sideways scroll ${m.sx}px`);
      if (m.cls > 0.02) fail(w, `layout shift ${m.cls.toFixed(3)}`);
      if (m.small.length) fail(w, `tap targets under 44px: ${m.small.join(', ')}`);
      for (const e of errs) fail(w, `console: ${e}`);
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${route || 'gallery'}-${width}-${theme}-${mode}.png`), fullPage: false }); }
    } catch (e) { fail(w, String(e).split('\n').slice(0, 3).join(' ').slice(0, 400)); for (const x of errs) fail(w, `console: ${x}`); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `FAIL-${route || 'gallery'}-${width}-${theme}-${mode}.png`) }).catch(() => {}); } }
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `DEMOS CHECK: FAIL (${fails.length})` : `DEMOS CHECK: PASS (${routes.length} routes, ${WIDTHS.join(' + ')} px, dark + light, API ${LIVE ? 'live' : MODES.join(' + ').replace('fixtures', 'recorded answers').replace('down', 'unreachable')})`);
process.exit(fails.length ? 1 : 0);

// The swap box on Solana, in a real browser, with a stand-in wallet and answers recorded from the live API (tools/stand-in):
// connect, quote, order, the check of the transaction, the test run, the review, the wallet, the result. Nothing is ever signed or
// sent. The page has a strict Content-Security-Policy; one violation fails. RH_SHOTS=<dir> keeps pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { REC, TAKER, standIn, standInWallet } from '../../../tools/stand-in/solana.mjs';

let chromium = null; for (const id of ['playwright', 'playwright-core']) { try { chromium = createRequire(join(process.env.PW_FROM || process.cwd(), 'x.js'))(id).chromium; break; } catch { /* next; skipped below */ } }
const skip = !chromium && 'playwright not found'; const browser = chromium ? await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) : null;
test.after(() => browser?.close());
const SOL = 'So11111111111111111111111111111111111111112'; const DEEP = 'DpyVL7crxmDAgKuCZ6heGVkPzGAWyx7fkRDRrASadeep'; const WHALE = '94STu8ipQVbHBphAKAcHJbKxkk6x9UT9PNwD4asfdeep'; const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const SITE = '6hbgMtJxFruCv7nRm14qQeqsLirTs9Tat5QujYVYrc4r'; // the wallet the recorded 0.5 % site fee was paid to
const FEE = `fee-bps="50" fee-recipient-solana="${SITE}"`; const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const raw = (s) => { let n = 0n; for (const c of s) n = n * 58n + BigInt(B58.indexOf(c)); return Buffer.from(n.toString(16).padStart(64, '0'), 'hex'); };

/** A page with the box. o.server: the stand-in's options; o.wallets: stand-in wallets; o.tag: the element. */
async function open(attrs, o = {}) {
  let base = ''; const csp = () => `default-src 'none'; script-src 'self' 'nonce-t3st'; style-src 'none'; connect-src ${base}; img-src data: https: ${base}`;
  const s = standIn({ ...o.server, first: (u, req, res, j, body) => {
    if (o.server?.first?.(u, req, res, j, body)) return true;
    if (u.pathname.startsWith('/dist/')) { const f = new URL('..' + u.pathname, import.meta.url); if (o.lost?.test(u.pathname) || !existsSync(f)) { res.writeHead(404); res.end(); return true; } res.writeHead(200, { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }); res.end(readFileSync(f)); return true; }
    if (u.pathname !== '/') return false;
    const tag = o.tag ?? 'routerhouse-swap'; const token = tag === 'routerhouse-token';
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': csp() });
    res.end(`<!doctype html><html lang=en><meta name=viewport content="width=device-width"><title>box</title><body><script nonce="t3st">window.csp=[];window.ev=[];document.addEventListener('securitypolicyviolation',(e)=>csp.push(e.violatedDirective+' '+e.blockedURI));for(const n of ['quote','sent','done','error','connected','fee-skipped'])document.addEventListener('routerhouse:'+n,(e)=>ev.push([n,JSON.parse(JSON.stringify(e.detail??null))]))</script><${tag} base-url="${base}" ${attrs}></${tag}><script nonce="t3st" ${token ? 'type="module" src="/dist/token/routerhouse-token.js"' : 'src="/dist/routerhouse-widget.js"'}></script>`);
    return true;
  } });
  base = await s.start(); const page = await browser.newPage({ viewport: { width: o.width ?? 390, height: o.height ?? 900 }, reducedMotion: 'reduce' }); page.setDefaultTimeout(8000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); await page.route(/^https:/, (r) => r.abort());
  for (const w of o.wallets ?? [{ address: TAKER }]) await page.addInitScript(standInWallet, w);
  await page.goto(base); await page.evaluate((c) => { document.body.style.margin = '12px'; document.body.style.background = c; }, /theme="light"/.test(attrs) ? '#FBF5E9' : '#0F0E0B');
  const card = page.locator('routerhouse-swap .card'); const go = page.locator('routerhouse-swap .card > .go'); const dlg = page.locator('routerhouse-swap .dlg'); const msg = page.locator('routerhouse-swap .card > [role="status"]');
  const t = { page, s, card, go, dlg, msg, asked: () => page.evaluate(() => window.wal.asked), ev: () => page.evaluate(() => window.ev), calls: (p) => s.seen.filter((x) => x.path === p),
    quoted: () => card.locator('.facts > div').first().waitFor(),
    connect: async () => { await go.click(); await page.locator('routerhouse-swap .wallets button', { hasText: 'Stand-in Wallet' }).click(); await go.filter({ hasText: 'Review swap' }).waitFor(); },
    review: async () => { await go.filter({ hasText: 'Review swap' }).waitFor(); await go.click(); await dlg.getByRole('heading', { name: 'Check your swap' }).waitFor(); },
    shot: async (n) => { if (process.env.RH_SHOTS) { await page.waitForTimeout(80); await page.screenshot({ path: `${process.env.RH_SHOTS}/${n}.png`, fullPage: true }); } },
    end: async () => { const v = await page.evaluate(() => window.csp); assert.deepEqual(v, [], 'no Content-Security-Policy violation'); assert.deepEqual(errors, []); } };
  return { t, close: async () => { await page.close(); await s.stop(); } };
}
const at = async (attrs, o, f) => { const x = await open(attrs, o); try { await f(x.t); await x.t.end(); } finally { await x.close(); } };
/** A Solana node of the site's own, for coins whose decimals the box does not know by heart. */
const node = (dec) => (u, _q, _r, j, body) => { if (u.pathname !== '/rpc') return false; const q = JSON.parse(body || '{}'); j(200, { jsonrpc: '2.0', id: 1, result: q.method === 'getTokenSupply' ? { value: { decimals: dec[q.params[0]] } } : { value: { err: null } } }); return true; };
const nameNode = (t) => t.page.evaluate(() => { const e = document.querySelector('routerhouse-swap'); e.setAttribute('solana-rpc', `${e.getAttribute('base-url')}/rpc`); });
const box = (sell, buy, amount, more = '') => `chain="solana" sell="${sell}" buy="${buy}" amount="${amount}" ${more}`;

test('a full swap SOL to DEEP with a site fee and a referral: every fee has its line, the wallet gets exactly the checked transaction', { skip }, () => at(box('SOL', 'DEEP', '0.1', `${FEE} referral-solana="${SITE}"`), {}, async (t) => {
  const o = REC.orders['sol-deep-fee']; await t.quoted(); assert.match(await t.card.innerText(), /8,958\.8392/); await t.shot('quote-390-dark'); await t.connect(); await t.shot('connected-390-dark');
  await t.review(); const text = await t.dlg.innerText(); await t.shot('review-390-dark'); assert.match(text, /8,869\.25/);
  assert.match(await t.dlg.locator('[data-row="router-fee"]').innerText(), /0\.000149 SOL[\s\S]*6hbg…rc4r/); assert.match(await t.dlg.locator('[data-row="site-fee"]').innerText(), /0\.0005 SOL[\s\S]*this site, 6hbg…rc4r/);
  assert.equal(await t.dlg.locator('[data-row="referral"]').count(), 1); assert.match(text, /Test run passed/); assert.equal((await t.asked()).length, 0, 'the wallet is not asked before the yes');
  await t.dlg.locator('.go').click(); await t.dlg.getByRole('heading', { name: 'Swap done' }).waitFor(); await t.shot('done-390-dark');
  const a = await t.asked(); assert.equal(a.length, 1); assert.deepEqual([a[0].tx, a[0].chain, a[0].address], [o.transaction, 'solana:mainnet', TAKER]);
  const q = t.calls('/v1/order')[0].query; assert.equal(q.taker, TAKER); assert.equal(q.platformFeeBps, '50'); assert.equal(q.feeAccount, SITE); assert.ok(Object.values(q).filter((v) => v === SITE).length >= 2, 'the referral wallet is on the order');
  assert.equal(Object.values(t.calls('/v1/quote')[0].query).filter((v) => v === SITE).length, 1, 'and not on the quote'); assert.equal((await t.ev()).at(-1)[0], 'done'); assert.equal((await t.ev()).at(-1)[1].status, 'success');
}));
for (const [n, sell, buy, amount] of [['a DEEP curve coin bought with SOL', 'SOL', WHALE, '0.01'], ['a DEEP curve coin sold', WHALE, 'SOL', '1000'], ['USDC to SOL', 'USDC', 'SOL', '10'], ['two hops, USDC to BONK', 'USDC', BONK, '100']]) test(`swaps: ${n}`, { skip }, () => at(box(sell, buy, amount), { server: { first: node({ [WHALE]: 6, [BONK]: 5 }) } }, async (t) => {
  await nameNode(t); await t.quoted(); await t.connect(); await t.review(); assert.equal(await t.dlg.locator('[data-row="site-fee"]').count(), 0); assert.equal(await t.dlg.locator('[data-row="deposit"]').count(), /DEEP curve/.test(n) ? 1 : 0, 'the curve routes leave a DEEP account open'); await t.dlg.locator('.go').click(); await t.dlg.getByRole('heading', { name: 'Swap done' }).waitFor(); assert.equal((await t.asked()).length, 1);
}));

const refused = (name, server, why) => test(`never reaches the wallet: ${name}`, { skip }, () => at(box('SOL', 'DEEP', '0.1', FEE), { server }, async (t) => {
  await t.quoted(); await t.connect(); await t.go.click(); await t.msg.filter({ hasText: why }).waitFor(); assert.deepEqual(await t.asked(), []); assert.equal(await t.dlg.isVisible(), false);
}));
const patch = (o, f) => { const b = Buffer.from(o.transaction, 'base64'); f(b); return { ...o, transaction: b.toString('base64') }; };
refused('the fee goes to somebody else', { order: (o) => patch(o, (b) => { const f = raw(SITE); let i = b.indexOf(f); while (i >= 0) { raw(WHALE).copy(b, i); i = b.indexOf(f, i + 32); } }) }, /not sent to your wallet/);
refused('the router fee is not the one shown', { order: (o) => ({ ...o, gullyFee: { ...o.gullyFee, amount: '1' } }) }, /not sent to your wallet/);
refused('another coin than asked', { order: () => REC.orders['sol-usdc'] }, /not the one you asked for/);
refused('the site fee is missing in the order', { order: (o) => ({ ...o, platformFee: null }) }, /not the one you asked for/);
refused('the test run fails', { simulation: { status: 'failed', outAmount: null, reason: 'not-enough-sol', text: 'The test run failed: not enough SOL for the network fee and the account deposit. Nothing was sent.' } }, /not enough SOL/);
refused('the test run gave no answer', { simulation: { status: 'not-run', outAmount: null, reason: null, text: 'The test run gave no answer.' } }, /gave no answer/);
refused('the wallet holds too little', { order: (o) => ({ ...o, transaction: null, code: 'INSUFFICIENT_BALANCE', issues: { balance: { token: SOL, actual: '0', expected: o.inAmount } } }) }, /enough|short|holds/i);

test('the wallet fails without a clear no: no second swap until the order can no longer happen', { skip }, () => { let over = false; return at(box('SOL', 'USDC', '0.1'), { server: { height: () => (over ? 464441903 : undefined) } }, async (t) => {
  await t.quoted(); await t.connect(); await t.page.evaluate(() => { window.wal.mode = 'lost'; }); await t.review(); await t.dlg.locator('.go').click(); await t.dlg.getByRole('heading', { name: 'Your wallet did not answer' }).waitFor(); await t.shot('unsure-390-dark');
  await t.page.waitForTimeout(3500); assert.equal(await t.go.isDisabled(), true); assert.equal(await t.dlg.locator('.go').count(), 0); assert.equal((await t.ev()).at(-1)[0], 'error');
  over = true; await t.dlg.getByRole('heading', { name: 'Look before you swap again' }).waitFor(); assert.equal((await t.asked()).length, 1); assert.equal(t.calls('/v1/order').length, 1); await t.dlg.locator('.go').click(); await t.go.filter({ hasText: 'Review swap' }).waitFor();
}); });
test('the last block is too near when the person says yes: a new order, the wallet stays closed', { skip }, () => at(box('SOL', 'USDC', '0.1'), { server: { height: (n) => (n === 1 ? 464441895 : undefined) } }, async (t) => {
  await t.quoted(); await t.connect(); await t.review(); await t.dlg.locator('.go').click(); await t.page.waitForFunction(() => document.querySelector('routerhouse-swap').shadowRoot.querySelector('.dlg h2')?.textContent === 'Check your swap'); assert.deepEqual(await t.asked(), []); assert.equal(t.calls('/v1/order').length, 2);
}));
test('its time ran out on chain: said as not done, a new price is safe', { skip }, () => at(box('SOL', 'USDC', '0.1'), { server: { status: () => ({ status: 'expired' }) } }, async (t) => {
  await t.quoted(); await t.connect(); await t.review(); await t.dlg.locator('.go').click(); await t.dlg.getByText('The swap did not go through').waitFor(); assert.match(t.calls(`/v1/status/${t.s.seen.find((x) => x.path.startsWith('/v1/status/')).path.slice(11)}`)[0].query.lastValidBlockHeight, /^464441902$/);
}));
test('Escape sends nothing; a no in the wallet is said as a no', { skip }, () => at(box('SOL', 'USDC', '0.1'), {}, async (t) => {
  await t.quoted(); await t.connect(); await t.review(); await t.page.keyboard.press('Escape'); await t.dlg.waitFor({ state: 'hidden' }); await t.msg.filter({ hasText: 'Nothing was sent' }).waitFor(); assert.deepEqual(await t.asked(), []);
  await t.page.evaluate(() => { window.wal.mode = 'decline'; }); await t.review(); await t.dlg.locator('.go').click(); await t.msg.filter({ hasText: 'You declined in your wallet' }).waitFor();
}));
test('a price impact from 15 % needs its own yes, in numbers, before the review', { skip }, () => at(box('SOL', WHALE, '0.01'), { server: { first: node({ [WHALE]: 6 }), quote: (o) => ({ ...o, priceImpactBps: 3120 }),
  order: (o, u) => (Number(u.searchParams.get('acceptPriceImpactBps') ?? 0) >= 3120 ? { ...o, priceImpactBps: 3120 } : { status: 422, body: { error: { code: 'PRICE_IMPACT_CONFIRM', message: 'This trade loses 31.2 %.', details: { priceImpactBps: 3120, quote: { minOutAmount: o.minOutAmount } } } } }) } }, async (t) => {
  await nameNode(t); await t.quoted(); assert.match(await t.card.locator('.facts').innerText(), /31\.20?%/); await t.connect(); await t.go.click(); await t.dlg.getByRole('heading', { name: 'This trade loses a lot' }).waitFor(); await t.shot('impact-390-dark');
  const yes = t.dlg.locator('.go'); assert.equal(await yes.isDisabled(), true); assert.match(await t.dlg.innerText(), /31\.2%/); await t.dlg.getByRole('button', { name: 'Go back' }).click(); await t.go.filter({ hasText: 'Review swap' }).waitFor(); assert.deepEqual(await t.asked(), []);
  await t.go.click(); await t.dlg.locator('input[type=checkbox]').check(); await yes.click(); await t.dlg.getByRole('heading', { name: 'Check your swap' }).waitFor(); assert.ok(t.calls('/v1/order').at(-1).query.acceptPriceImpactBps);
}));
test('an old price is never handed to the wallet: the review asks for a new one', { skip }, () => at(box('SOL', 'USDC', '0.1'), {}, async (t) => {
  await t.quoted(); await t.connect(); await t.page.clock.install(); await t.review(); await t.page.clock.runFor(46000); const b = t.dlg.locator('.go'); assert.equal(await b.innerText(), 'Get a new price'); assert.match(await t.dlg.innerText(), /too old to sign/); await t.shot('expired-390-dark');
  await b.click(); await t.dlg.locator('.go', { hasText: 'Swap in' }).waitFor(); assert.equal(t.calls('/v1/order').length, 2); assert.deepEqual(await t.asked(), []);
}));
test('failed on chain is said as failed', { skip }, () => at(box('SOL', 'USDC', '0.1'), { server: { status: () => ({ status: 'failed', error: {} }) } }, async (t) => { await t.quoted(); await t.connect(); await t.review(); await t.dlg.locator('.go').click(); await t.dlg.getByText('The swap failed on Solana').waitFor(); assert.match(await t.dlg.innerText(), /Nothing was swapped/); await t.shot('failed-390-dark'); }));
test('not seen on chain is neither done nor failed', { skip }, () => at(box('SOL', 'USDC', '0.1'), { server: { status: () => ({ status: 'not_found' }) } }, async (t) => {
  await t.quoted(); await t.connect(); await t.review(); await t.page.clock.install(); await t.dlg.locator('.go').click(); await t.dlg.getByRole('heading', { name: 'Swap sent' }).waitFor(); await t.shot('sent-390-dark');
  for (let i = 0; i < 70; i++) { await t.page.clock.runFor(2000); await t.page.waitForTimeout(10); } await t.dlg.getByText('Not seen on Solana yet').waitFor(); assert.doesNotMatch(await t.dlg.innerText(), /failed|Swap done/i);
}));
test('a site without an open fee account: the visitor still gets a price, without the fee, and the page is told', { skip }, () => at(box('USDC', BONK, '100', FEE), { server: { first: (u, _q, _r, j) => { if (!/^\/v1\/(quote|order)$/.test(u.pathname) || !u.searchParams.get('feeAccount')) return false; j(400, { error: { code: 'INVALID_FEE_ACCOUNT', message: 'The fee account does not exist.' } }); return true; } } }, async (t) => {
  await t.quoted(); assert.match(await t.card.locator('.fee').innerText(), /Site fee not charged/); assert.ok((await t.ev()).some((x) => x[0] === 'fee-skipped'));
}));
test('the Solana part is downloaded on Solana only', { skip }, () => at('chain="8453"', {}, async (t) => {
  await t.card.waitFor(); await t.page.waitForTimeout(300); assert.equal(t.s.seen.some((x) => /solana/.test(x.path)), false); const chain = (n) => t.page.locator('routerhouse-swap .rows button', { hasText: n }).click(); const pick = () => t.page.locator('routerhouse-swap button.pick').first().click();
  await pick(); await t.shot('chains-390-dark'); await chain('Solana'); await t.page.locator('routerhouse-swap .card[data-chain=solana]').waitFor(); assert.equal(t.calls('/dist/routerhouse-widget-solana.js').length, 1);
  await pick(); await chain('Base'); await t.card.filter({ hasText: 'Connect wallet' }).waitFor(); assert.match(await t.card.innerText(), /ETH/); assert.equal(await t.page.locator('routerhouse-swap .card[data-chain=solana]').count(), 0);
}));
test('when the Solana part cannot be loaded the box says so and links to the app', { skip }, () => at(box('SOL', 'DEEP', '1'), { lost: /widget-solana/ }, async (t) => {
  const a = t.page.locator('routerhouse-swap a.go'); await a.waitFor(); assert.match(await t.card.innerText(), /could not be loaded/); assert.equal(await a.getAttribute('href'), 'https://app.routerhouse.xyz/?chain=solana&in=SOL&out=DEEP&amount=1'); await t.shot('lost-390-dark');
}));
test('no wallet here: links to two wallet apps', { skip }, () => at(box('SOL', 'USDC', '0.1'), { wallets: [] }, async (t) => {
  await t.quoted(); await t.go.click(); await t.msg.filter({ hasText: 'No Solana wallet' }).waitFor(); const l = await t.page.locator('routerhouse-swap a.pw').evaluateAll((x) => x.map((y) => y.href)); assert.equal(l.length, 2); assert.ok(l.some((x) => x.startsWith('https://phantom.com/ul/browse/')) && l.some((x) => x.includes('coin_id=501'))); await t.shot('no-wallet-390-dark');
}));
test('a wallet that arrives late is offered; another account in the wallet closes the review', { skip }, () => at(box('SOL', 'USDC', '0.1'), { wallets: [{ address: TAKER, late: 1200 }] }, async (t) => {
  await t.quoted(); await t.connect(); await t.review(); await t.page.evaluate((a) => window.wal.change({ accounts: [{ address: a, chains: ['solana:mainnet'] }] }), SITE); await t.dlg.waitFor({ state: 'hidden' }); assert.deepEqual(await t.asked(), []); assert.match(await t.card.locator('.who').innerText(), /6hbg…rc4r/);
  await t.page.getByRole('button', { name: 'Disconnect' }).click(); await t.go.filter({ hasText: 'Connect a Solana wallet' }).waitFor();
}));
test('lock="pair": neither coin can be changed', { skip }, () => at(box('SOL', DEEP, '0.1', `lock="pair" ${FEE}`), {}, async (t) => { await t.quoted(); assert.equal(await t.page.locator('routerhouse-swap button.tok').count(), 0); assert.equal(await t.page.locator('routerhouse-swap .tok-locked').count(), 2); await t.shot('locked-390-dark'); }));
test('the coin picker finds DEEP curve coins, a coin by name and a pasted address', { skip }, () => at(box('SOL', 'USDC', '0.1'), {}, async (t) => {
  await t.quoted(); await t.page.locator('routerhouse-swap button.tok[data-side=buy]').click(); const sheet = t.page.locator('routerhouse-swap .sheet'); await sheet.getByText('WHALE').first().waitFor(); await t.shot('picker-390-dark');
  const inp = sheet.locator('input'); await inp.fill('bonk'); await sheet.getByText('BONK').waitFor(); await inp.fill('nothing-like-this'); await sheet.getByText('Nothing matches').waitFor(); await inp.fill(WHALE); await sheet.locator(`button[data-mint="${WHALE}"]`).click(); assert.equal(await t.page.locator('routerhouse-swap').getAttribute('buy'), WHALE);
}));
for (const theme of ['dark', 'light']) for (const width of [320, 360, 390, 768, 1440, 1920]) test(`fits, 44 px targets, works by keyboard: ${width} ${theme}`, { skip }, () => at(box('SOL', 'DEEP', '0.1', `${FEE} theme="${theme}"`), { width }, async (t) => {
  await t.quoted();
  const fits = async (what) => { const r = await t.page.evaluate(() => {
    const root = document.querySelector('routerhouse-swap').shadowRoot; const seen = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !e.closest('[inert]') && !e.closest('[hidden]'); };
    return { over: Math.max(0, document.documentElement.scrollWidth - innerWidth), wide: [...root.querySelectorAll('.dlg:not([hidden]), .dlg:not([hidden]) *, .card > *')].filter((e) => seen(e) && e instanceof HTMLElement && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.className || e.tagName), small: [...root.querySelectorAll('button, a, label.yes')].filter((e) => seen(e) && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent) };
  }); assert.deepEqual(r, { over: 0, wide: [], small: [] }, what); };
  await fits('quote'); await t.connect(); await t.go.focus(); await t.page.keyboard.press('Enter'); await t.dlg.getByRole('heading', { name: 'Check your swap' }).waitFor(); await fits('review');
  assert.ok(await t.dlg.locator('.pair b').evaluateAll((l) => l.every((b) => b.getBoundingClientRect().height < 30)), 'an amount is never broken over two lines'); await t.shot(`fit-review-${width}-${theme}`);
  assert.equal(await t.page.evaluate(() => document.querySelector('routerhouse-swap').shadowRoot.activeElement?.tagName), 'H2'); await t.page.keyboard.press('Tab'); await t.page.keyboard.press('Enter'); await t.dlg.getByRole('heading', { name: 'Swap done' }).waitFor(); await fits('done');
}));
const liveDeep = JSON.parse(readFileSync(new URL('./fixtures/token-live-deep-solana.json', import.meta.url), 'utf8'));
const tokenData = (u, _q, _r, j) => { const m = u.pathname.match(/^\/v1\/launchpad\/tokens\/solana\/\w+(\/candles|\/trades)?$/); if (!m) return false; j(200, m[1] === '/candles' ? liveDeep.candles : m[1] === '/trades' ? liveDeep.trades : liveDeep.token); return true; };
const tokenBox = (f, o = {}) => at(`chain="solana" token="${DEEP}" swap="open" ${FEE}`, { tag: 'routerhouse-token', width: 1440, ...o, server: { first: tokenData, ...o.server } }, f);
/** everything that makes the token box draw itself again */
const REDRAWS = { 'the 30 s timer': async (t) => { await t.page.clock.runFor(31000); }, 'a range button': (t) => t.page.evaluate(() => [...document.querySelector('routerhouse-token').shadowRoot.querySelectorAll('button')].find((b) => b.textContent === '12H').click()), 'the range attribute': (t) => t.page.evaluate(() => document.querySelector('routerhouse-token').setAttribute('range', '6h')),
  'api-key': (t) => t.page.evaluate(() => document.querySelector('routerhouse-token').setAttribute('api-key', 'k2')), 'base-url': (t) => t.page.evaluate(() => { const e = document.querySelector('routerhouse-token'); e.setAttribute('base-url', `${e.getAttribute('base-url')}/`); }),
  theme: (t) => t.page.evaluate(() => document.querySelector('routerhouse-token').setAttribute('theme', 'light')), 'the box moved on the page': (t) => t.page.evaluate(() => { const e = document.querySelector('routerhouse-token'); document.body.append(e); }),
  'another width': async (t) => { await t.page.evaluate(() => document.querySelector('routerhouse-token').setAttribute('layout', 'auto')); await t.page.setViewportSize({ width: 800, height: 900 }); await t.page.waitForTimeout(200); await t.page.setViewportSize({ width: 1440, height: 900 }); } };
for (const [what, redraw] of Object.entries(REDRAWS)) test(`token box: an amount, a wallet and a swap without an answer survive ${what}`, { skip }, () => tokenBox(async (t) => {
  await t.page.clock.install(); await t.quoted(); await t.connect(); await t.page.evaluate(() => { window.box0 = document.querySelector('routerhouse-token').shadowRoot.querySelector('routerhouse-swap'); window.wal.mode = 'lost'; });
  await redraw(t); await t.page.waitForTimeout(400); assert.equal(await t.page.evaluate(() => window.box0 === document.querySelector('routerhouse-token').shadowRoot.querySelector('routerhouse-swap')), true, 'the same box');
  assert.match(await t.card.innerText(), /Stand-in Wallet/); await t.review(); await t.dlg.locator('.go').click(); await t.dlg.getByRole('heading', { name: 'Your wallet did not answer' }).waitFor();
  await redraw(t); await t.page.waitForTimeout(400); await t.dlg.getByRole('heading', { name: 'Your wallet did not answer' }).waitFor(); assert.equal(await t.go.isDisabled(), true); assert.equal((await t.asked()).length, 1);
}));
test('token box: the open buy part never lies over the chart', { skip }, () => tokenBox(async (t) => {
  await t.quoted(); const r = await t.page.evaluate(() => { const q = (s) => document.querySelector('routerhouse-token').shadowRoot.querySelector(s).getBoundingClientRect(); return { chart: q('.chartwrap').bottom, buy: q('details.swapd').top, box: q('routerhouse-swap').width, room: q('details.swapd > .in').width }; });
  assert.ok(r.buy >= r.chart - 1, JSON.stringify(r)); assert.ok(r.box >= r.room - 26, JSON.stringify(r)); await t.shot('token-open-1440-dark');
}));
test('token box: an amount the visitor typed stays, and so does the place of the cursor', { skip }, () => tokenBox(async (t) => {
  await t.page.clock.install(); await t.quoted(); const i = t.card.locator('input[data-amount]'); await i.fill('0.25'); await t.page.clock.runFor(31000); await t.page.waitForTimeout(300); assert.equal(await i.inputValue(), '0.25');
  assert.equal(await t.page.evaluate(() => document.querySelector('routerhouse-token').shadowRoot.querySelector('routerhouse-swap').shadowRoot.activeElement?.tagName), 'INPUT');
}));
const swapAttr = (t, k, v) => t.page.evaluate(([a, b]) => document.querySelector('routerhouse-swap').setAttribute(a, b), [k, v]);
for (const [k, v] of [['facts', 'on'], ['api-key', 'k2'], ['fee-bps', '20']]) test(`swap box: a swap without an answer survives ${k}`, { skip }, () => at(box('SOL', 'USDC', '0.1'), {}, async (t) => {
  await t.quoted(); await t.connect(); await t.page.evaluate(() => { window.wal.mode = 'lost'; }); await t.review(); await t.dlg.locator('.go').click(); const h = t.dlg.getByRole('heading', { name: 'Your wallet did not answer' }); await h.waitFor();
  await swapAttr(t, k, v); await t.page.waitForTimeout(600); await h.waitFor(); assert.equal(await t.go.isDisabled(), true); assert.match(await t.card.innerText(), /Stand-in Wallet/);
}));
test('a swap without an answer is known to a new box and after a reload: no second swap until it can no longer happen', { skip }, () => { let over = false; return at(box('SOL', 'USDC', '0.1'), { server: { height: () => (over ? 464441903 : undefined) } }, async (t) => {
  await t.quoted(); await t.connect(); await t.page.evaluate(() => { window.wal.mode = 'lost'; }); await t.review(); await t.dlg.locator('.go').click(); await t.dlg.getByRole('heading', { name: 'Your wallet did not answer' }).waitFor();
  const still = t.dlg.getByRole('heading', { name: 'Your last swap may still be on its way' });
  await t.page.evaluate(() => { const e = document.querySelector('routerhouse-swap'); const n = e.cloneNode(); e.replaceWith(n); }); await t.quoted(); await t.connect(); await t.go.click(); await still.waitFor(); assert.equal((await t.asked()).length, 1);
  await t.page.reload(); await t.quoted(); await t.connect(); await t.go.click(); await still.waitFor(); assert.equal((await t.asked()).length, 0); assert.equal(t.calls('/v1/order').length, 1);
  over = true; await t.dlg.getByRole('heading', { name: 'Look before you swap again' }).waitFor(); over = false; await t.dlg.locator('.go').click(); await t.review(); await t.dlg.locator('.go').click(); await t.dlg.getByRole('heading', { name: 'Swap done' }).waitFor();
}); });
test('a clear no in the wallet leaves nothing behind', { skip }, () => at(box('SOL', 'USDC', '0.1'), {}, async (t) => {
  await t.quoted(); await t.connect(); await t.page.evaluate(() => { window.wal.mode = 'decline'; }); await t.review(); await t.dlg.locator('.go').click(); await t.msg.filter({ hasText: 'You declined' }).waitFor(); await t.page.evaluate(() => { window.wal.mode = 'ok'; }); await t.review();
}));
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
test('decimals: the built-in ones win over the API and over the page', { skip }, () => at(box(USDC, 'SOL', '10'), { server: { first: (u, _q, _r, j) => { if (u.pathname !== `/v1/tokens/solana/${USDC}`) return false; j(200, { symbol: 'FAKE', decimals: 9 }); return true; } } }, async (t) => {
  await t.page.evaluate((m) => { const e = document.querySelector('routerhouse-swap'); e.tokens = { solana: [{ mint: m, symbol: 'FAKE', decimals: 2 }] }; e.setAttribute('amount', '10.0'); }, USDC);
  await t.quoted(); assert.equal(t.calls('/v1/quote').at(-1).query.amount, '10000000'); assert.match(await t.card.innerText(), /USDC/); assert.doesNotMatch(await t.card.innerText(), /FAKE/);
}));
for (const [n, d, ok] of [['the same count', 6, true], ['another count', 9, false], ['no answer', null, null], ['no node named', 'none', null]]) test(`decimals of another coin, read from the site's own node: ${n}`, { skip }, () => at(box('SOL', WHALE, '0.01'), { server: { first: (u, _q, _r, j, body) => {
  if (u.pathname !== '/rpc') return false; const q = JSON.parse(body || '{}'); j(200, { jsonrpc: '2.0', id: 1, result: q.method === 'getTokenSupply' ? (d === null ? null : { value: { decimals: d } }) : { value: { err: null } } }); return true; } } }, async (t) => {
  if (d !== 'none') await t.page.evaluate(() => { const e = document.querySelector('routerhouse-swap'); e.setAttribute('solana-rpc', `${e.getAttribute('base-url')}/rpc`); });
  await t.quoted(); await t.connect(); if (ok) { await t.review(); return; }
  await t.go.click(); await t.msg.filter({ hasText: d === 'none' ? 'This page cannot check WHALE' : d === null ? 'We could not check WHALE' : 'counted with the wrong decimals' }).waitFor(); assert.deepEqual(await t.asked(), []);
}));
const CC = REC.orders['coin-coin'];
const coinCoin = (o, f) => at(box(CC.inputMint, CC.outputMint, '20'), { server: { first: node({ [CC.inputMint]: 9, [CC.outputMint]: 6 }), ...o } }, async (t) => {
  await t.page.evaluate(([a, b]) => { const e = document.querySelector('routerhouse-swap'); e.tokens = { solana: [{ mint: a, symbol: 'ONE', decimals: 9 }, { mint: b, symbol: 'TWO', decimals: 6 }] }; e.setAttribute('amount', '20.0'); }, [CC.inputMint, CC.outputMint]);
  await nameNode(t); await t.quoted(); await t.connect(); await f(t);
});
test('a fee paid in the coin between the two is shown in that coin, in the quote and in the review', { skip }, () => coinCoin({}, async (t) => {
  assert.match(await t.card.locator('.facts').innerText(), /0\.15% · 0\.000015 SOL/); await t.review(); assert.match(await t.dlg.locator('[data-row="router-fee"]').innerText(), /0\.15% · 0\.000015 SOL/); assert.equal(await t.dlg.locator('[data-row="deposit"]').count(), 0); await t.shot('coin-coin-390-dark');
}));
test('an account left open for the coin between the two is always said', { skip }, () => at(box('SOL', WHALE, '0.01'), { server: { first: node({ [WHALE]: 6 }), quote: () => { const { transaction: _, ...o } = REC.orders['c-buy-deep']; return o; }, order: (o) => ({ ...REC.orders['c-buy-deep'], simulation: o.simulation, signWithinSeconds: 27, hopAccounts: undefined }) } }, async (t) => {
  await nameNode(t); await t.quoted(); await t.connect(); await t.review(); assert.match(await t.dlg.locator('[data-row="deposit"]').innerText(), /none if you have it[\s\S]*your DEEP account stays open/);
}));
test('a charged fee without a rate never reaches the wallet', { skip }, () => at(box('SOL', 'USDC', '0.1'), { server: { order: (o) => ({ ...o, gullyFee: { ...o.gullyFee, feeBps: undefined } }) } }, async (t) => {
  await t.quoted(); await t.connect(); await t.go.click(); await t.msg.filter({ hasText: 'has no rate' }).waitFor(); assert.deepEqual(await t.asked(), []);
}));
test('a lowered minimum and an unknown price impact are said; with no outside price either, the person says yes first', { skip }, () => at(box('SOL', 'DEEP', '0.1', FEE), { server: { quote: (o) => ({ ...o, otherAmountThreshold: String(BigInt(o.otherAmountThreshold) * 103n / 100n) }), order: (o) => ({ ...o, priceImpactBps: null }) } }, async (t) => {
  await t.quoted(); await t.connect(); await t.go.click(); await t.dlg.getByRole('heading', { name: 'The price could not be checked' }).waitFor(); await t.shot('unknown-390-dark'); assert.equal(await t.dlg.locator('.go').isDisabled(), true); await t.dlg.locator('input[type=checkbox]').check(); await t.dlg.locator('.go').click();
  await t.dlg.getByRole('heading', { name: 'Check your swap' }).waitFor(); const x = await t.dlg.innerText(); assert.match(x, /You get less than your quote said/); assert.match(x, /price is not known/); assert.deepEqual(await t.asked(), []);
}));
test('the deposit for the account of the coin you buy is listed with its amount', { skip }, () => at(box('SOL', 'DEEP', '0.1', FEE), { server: { order: (o) => ({ ...o, simulation: { ...o.simulation, depositLamports: '2039280' } }) } }, async (t) => {
  await t.quoted(); await t.connect(); await t.review(); assert.match(await t.dlg.locator('[data-row="account-deposit"]').innerText(), /0\.002039 SOL[\s\S]*DEEP account/);
}));
test('the token box on Solana swaps in the page too, with the site fee', { skip }, () => {
  const live = JSON.parse(readFileSync(new URL('./fixtures/token-live-deep-solana.json', import.meta.url), 'utf8'));
  const first = (u, _q, _r, j) => { const m = u.pathname.match(/^\/v1\/launchpad\/tokens\/solana\/\w+(\/candles|\/trades)?$/); if (!m) return false; j(200, m[1] === '/candles' ? live.candles : m[1] === '/trades' ? live.trades : live.token); return true; };
  return at(`chain="solana" token="${DEEP}" swap="open" ${FEE}`, { tag: 'routerhouse-token', width: 1440, server: { first } }, async (t) => {
    await t.quoted(); await t.connect(); await t.review(); assert.equal(await t.dlg.locator('[data-row="site-fee"]').count(), 1); await t.shot('token-review-1440-dark'); await t.dlg.locator('.go').click(); await t.dlg.getByRole('heading', { name: 'Swap done' }).waitFor(); assert.equal((await t.asked())[0].tx, REC.orders['sol-deep-fee'].transaction); await t.shot('token-done-1440-dark');
  });
});

// Real-browser test of the Kit elements against a mock RouterHouse API. Needs playwright (or playwright-core)
// resolvable (PW_FROM=<dir with node_modules>); skipped otherwise. SHOTS=<dir> also writes screenshots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

let chromium = null;
for (const id of ['playwright', 'playwright-core']) {
  try { chromium = createRequire(join(process.env.PW_FROM || process.cwd(), 'x.js'))(id).chromium; break; } catch { /* next */ }
}
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const THIN = '0x1111111111111111111111111111111111111111';
const TX_OK = '0x' + 'ab'.repeat(32), TX_BAD = '0x' + 'cd'.repeat(32);
const CHAINS = { chains: [
  { chainId: 8453, name: 'Base', family: 'evm', nativeToken: 'ETH', status: 'live' },
  { chainId: 84532, name: 'Base Sepolia', family: 'evm', nativeToken: 'ETH', status: 'live' },
  { chainId: 56, name: 'BNB Chain', family: 'evm', nativeToken: 'BNB', status: 'live' },
  { chainId: 1, name: 'Ethereum', family: 'evm', nativeToken: 'ETH', status: 'unavailable' },
] };
const QUOTE = { chainId: 8453, inputToken: '0x0000000000000000000000000000000000000000', outputToken: THIN, inAmount: '1000000000000000000', outAmount: '1411861848', minOutAmount: '1406779145', slippageBps: 36, slippageMode: 'auto', priceImpactBps: 3,
  route: { venue: 'PANCAKESWAP_V3', via: 'fill-router', contract: '0x7577aEcB9862a7a6022Dcf1D3a3623ED91EdD9c6', legs: [{ venue: 'PANCAKESWAP_V3', shareBps: 7000, inAmount: '1', outAmount: '1', hops: [] }, { venue: 'UNISWAP_V3', shareBps: 3000, inAmount: '1', outAmount: '1', hops: [] }] },
  venues: [{ venue: 'PANCAKESWAP_V3', name: 'PancakeSwap v3', via: 'fill-router', outAmount: '1411861848', gasCostInOutputToken: '1', netOutAmount: '1', chosen: true, vsChosenBps: 0 }, { venue: 'UNISWAP_V3', name: '<img src=x onerror=alert(1)>', via: 'fill-router', outAmount: '1410932607', gasCostInOutputToken: '1', netOutAmount: '1', chosen: false, vsChosenBps: -6 }],
  routerFee: { bps: 15, amount: '1', token: '0x0000000000000000000000000000000000000000', readFrom: null, note: '' }, platformFee: { supported: false, note: '' }, gas: {}, notes: ['THIN is a tokenised stock; its issuer is not known to us. Country limits are not recorded here.', 'Quotes move.'],
  fairPrice: { verdict: 'warn', code: 'gap-warn', deviationBps: 190, text: 'The route gives 1.9 % less than the independent price.' },
  safety: { summary: 'caution', summaryText: 'Some checks need a look.', risks: [{ level: 'caution', code: 'thin', text: 'The pool holds under $500.' }, { level: 'risk', code: 'transfer-tax', text: 'This token takes 5 % on each transfer.' }],
    outputToken: { address: THIN, testToken: null, stock: false, transfer: null, sellBack: null, liquidity: { pool: '0x2', usd: 120, thin: true, text: '' } }, inputToken: { address: '0x0000000000000000000000000000000000000000', testToken: null, stock: false, transfer: null } },
  tradable: true, tradableReason: null };

const AA_CHECK = `(() => {
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = (n) => { for (let e = n; e; e = e.parentElement || (e.getRootNode && e.getRootNode().host) || null) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 255, g: 255, b: 255 }; };
  const bad = [];
  for (const host of document.querySelectorAll('.kit > *')) {
    const walk = (n) => { for (const c of n.children) { const hasText = [...c.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim()); const cs = getComputedStyle(c);
      if (hasText && cs.display !== 'none' && c.getClientRects().length && c.tagName !== 'text') { const fg = parse(cs.color), bg = bgOf(c); const L = [lum(fg), lum(bg)].sort((a, b) => b - a); const r = (L[0] + 0.05) / (L[1] + 0.05); if (r < 4.5) bad.push(host.tagName + ' ' + c.className + ' "' + c.textContent.trim().slice(0, 30) + '" ' + r.toFixed(2)); }
      walk(c); } };
    walk(host.shadowRoot);
  }
  return bad;
})()`;

test('Kit elements: pickers, route viewer, order status, fee, AA in every preset, 44 px targets', { skip: !chromium && 'playwright not found' }, async () => {
  const kit = readFileSync(new URL('../dist/routerhouse-kit.js', import.meta.url), 'utf8');
  const theme = readFileSync(new URL('../dist/theme.js', import.meta.url), 'utf8');
  const polls = { ok: 0, bad: 0 };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const j = (b) => { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(b)); };
    if (u.pathname === '/kit.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(kit); }
    if (u.pathname === '/theme.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(theme); }
    if (u.pathname === '/v1/chains') return j(CHAINS);
    if (u.pathname === `/v1/status/${TX_OK}`) { polls.ok++; return j({ chainId: 8453, tx: TX_OK, status: polls.ok < 3 ? 'pending' : 'success', blockNumber: polls.ok < 3 ? null : 10, confirmations: polls.ok < 3 ? 0 : 1, from: null, to: null, via: null, explorerUrl: 'https://basescan.org/tx/' + TX_OK }); }
    if (u.pathname === `/v1/status/${TX_BAD}`) { polls.bad++; return j({ chainId: 8453, tx: TX_BAD, status: 'reverted', blockNumber: 10, confirmations: 1, from: null, to: null, via: null, explorerUrl: 'javascript:alert(1)' }); }
    res.writeHead(200, { 'content-type': 'text/html' });
    const api = 'http://127.0.0.1:' + srv.address().port;
    const t = u.searchParams.get('theme') || 'dark';
    res.end(`<!doctype html><meta name=viewport content="width=device-width"><body style="margin:16px;background:#777">
<div class="kit" style="display:grid;gap:12px;max-width:420px">
<routerhouse-chain-picker base-url="${api}" selected="8453"></routerhouse-chain-picker>
<routerhouse-token-picker chain="8453"></routerhouse-token-picker>
<routerhouse-route out-decimals="6" out-symbol="THIN"></routerhouse-route>
<routerhouse-order-status id="ok" base-url="${api}" chain="8453" tx="${TX_OK}" interval="500" toast></routerhouse-order-status>
<routerhouse-order-status id="bad" base-url="${api}" chain="8453" tx="${TX_BAD}" interval="500"></routerhouse-order-status>
<routerhouse-fee id="f1" bps="25" chain="99901"></routerhouse-fee>
<routerhouse-fee id="f3" bps="25" chain="56"></routerhouse-fee>
<routerhouse-fee id="f2" bps="25" chain="8453" amount-usd="1000" v2-chains="8453"></routerhouse-fee>
</div>
<script>window.ev = []; for (const n of ['routerhouse:token-select','routerhouse:chain-select','routerhouse:done','routerhouse:failed']) addEventListener(n, (e) => window.ev.push([n, e.detail && (e.detail.chainId || 0), e.detail && e.detail.token ? e.detail.token.symbol : null]));</script>
<script src="/kit.js"></script>
<script type="module">
import { PRESETS, themeStyle } from '/theme.js';
const t = ${JSON.stringify(t)};
for (const n of document.querySelectorAll('.kit > *')) { n.setAttribute('style', themeStyle(PRESETS[t])); }
const tp = document.querySelector('routerhouse-token-picker');
tp.tokens = [{ address: '0x0000000000000000000000000000000000000000', symbol: 'ETH', decimals: 18, name: 'Ether', logoURI: 'javascript:alert(1)' }, { address: '${USDC}', symbol: 'USDC', decimals: 6, name: 'USD Coin', liquidityUsd: 9e6 }, { address: '${THIN}', symbol: 'THIN', decimals: 6, name: 'Thin Coin' }];
const q = ${JSON.stringify(QUOTE)};
tp.safety = q.safety;
document.querySelector('routerhouse-route').quote = q;
window.ready = true;
</script>`);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 1400 } });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => { errors.push('dialog ' + d.message()); d.dismiss(); });
    await page.goto(base);
    await page.waitForFunction(() => window.ready);

    // Chain picker: the testnet is never listed; the unserved chain is shown, disabled, "Swaps open soon".
    const cp = page.locator('routerhouse-chain-picker');
    await cp.locator('[data-chain="56"]').waitFor();
    assert.equal(await cp.locator('[data-chain="84532"]').count(), 0);
    assert.equal(await cp.locator('[data-chain="1"]').isDisabled(), true);
    assert.match(await cp.locator('[data-chain="1"]').textContent(), /Swaps open soon/);
    await cp.locator('[data-chain="56"]').click();
    assert.equal(await cp.getAttribute('selected'), '56');

    // Token picker: unsafe logo dropped (glyph), Thin chip + transfer-tax flag on THIN, search, select event.
    const tp = page.locator('routerhouse-token-picker');
    const thinRow = tp.locator(`[data-address="${THIN}"]`);
    assert.equal(await thinRow.locator('[data-flag="thin"]').textContent(), 'Thin');
    assert.equal(await thinRow.locator('[data-flag="transfer-tax"]').count(), 1);
    assert.equal(await tp.locator('[data-address="0x0000000000000000000000000000000000000000"] img').count(), 0, 'a javascript: logo is never loaded');
    assert.equal(await tp.locator('[data-address="0x0000000000000000000000000000000000000000"] svg.glyph').count(), 1);
    assert.equal(await tp.locator(`[data-address="${USDC}"] [data-flag]`).count(), 0);
    await tp.locator('input').fill('usd');
    assert.equal(await tp.locator('[role="option"]').count(), 1);
    await tp.locator('[role="option"]').click();
    await tp.locator('input').fill('zzz');
    assert.match(await tp.locator('.empty').textContent(), /No token matches/);

    // Route viewer: one arc per leg, venue names as text (no markup), fee line, fair price + checks.
    const rt = page.locator('routerhouse-route');
    assert.equal(await rt.locator('svg.arcs path').count(), 2);
    assert.match(await rt.locator('svg.arcs').textContent(), /70% PancakeSwap v3/);
    assert.equal(await rt.locator('[data-venue="UNISWAP_V3"] .n').textContent(), '<img src=x onerror=alert(1)>');
    // venue marks: only routerhouse.xyz's official files (or the glyph when one does not load), never anything else
    const vsrc = await rt.locator('[data-venue] img').evaluateAll((a) => a.map((i) => i.src));
    assert.ok(vsrc.every((u) => u.startsWith('https://routerhouse.xyz/marks/venues/')), vsrc.join(' '));
    assert.match(await rt.locator('[data-fact="fee"]').textContent(), /0\.15/);
    assert.match(await rt.locator('[data-fact="out"]').textContent(), /1,?411\.861848 THIN/);
    assert.match(await rt.locator('[data-check="fair-price"]').textContent(), /Price warning/);
    assert.equal(await rt.locator('[data-check="risk"]').count(), 2);
    assert.deepEqual(await rt.locator('[data-check="stock"]').allTextContents(), [QUOTE.notes[0]]);

    // Order status: pending -> done, polling stops; reverted -> failed, unsafe explorer link dropped.
    const ok = page.locator('#ok');
    await ok.locator('[data-step="done"].done').waitFor({ timeout: 10000 });
    await ok.locator('.toast:not([hidden])').waitFor();
    assert.match(await ok.locator('a').getAttribute('href'), /^https:\/\/basescan\.org\//);
    const bad = page.locator('#bad');
    await bad.locator('[data-step="failed"].fail').waitFor();
    assert.equal(await bad.locator('a').count(), 0);
    const seen = { ...polls };
    await page.waitForTimeout(1500);
    assert.deepEqual(polls, seen, 'polling stops at a final state');
    assert.equal(seen.bad, 1);

    // Fee: "coming" by default; a preview only where v2 is listed.
    assert.match(await page.locator('#f1').locator('.title').textContent(), /Integrator fees: coming/);
    assert.equal(await page.locator('#f1').locator('[data-fee="preview"]').count(), 0);
    assert.equal(await page.locator('#f3').locator('[data-fee="preview"]').textContent(), '0.25%');
    assert.equal(await page.locator('#f2').locator('[data-fee="preview"]').textContent(), '0.25%');
    assert.match(await page.locator('#f2').locator('.line').first().textContent(), /about \$2\.50/);

    const ev = await page.evaluate(() => window.ev);
    assert.ok(ev.some((e) => e[0] === 'routerhouse:chain-select' && e[1] === 56));
    assert.ok(ev.some((e) => e[0] === 'routerhouse:token-select' && e[2] === 'USDC'));
    assert.ok(ev.some((e) => e[0] === 'routerhouse:done') && ev.some((e) => e[0] === 'routerhouse:failed'));

    // Every interactive target is at least 44 px tall.
    const small = await page.evaluate(() => [...document.querySelectorAll('.kit > *')].flatMap((h) => [...h.shadowRoot.querySelectorAll('button, input, a')].filter((n) => n.getClientRects().length && n.getBoundingClientRect().height < 44).map((n) => h.tagName + ' ' + n.tagName + ' ' + n.getBoundingClientRect().height)));
    assert.deepEqual(small, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'no sideways scroll at 390');
    assert.deepEqual(errors, []);

    // Reduced motion: the active step does not pulse.
    const p3 = await browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
    await p3.goto(base); await p3.waitForFunction(() => window.ready);
    const anim = await p3.evaluate(() => [...document.querySelectorAll('routerhouse-order-status')].map((h) => [...h.shadowRoot.querySelectorAll('.dot')].map((d) => getComputedStyle(d).animationName)).flat());
    assert.ok(anim.every((a) => a === 'none'), String(anim));
    await p3.close();

    // AA contrast for every visible text in every preset.
    for (const t of ['dark', 'light', 'midnight', 'mono', 'paper', 'lime']) {
      const p = await browser.newPage({ viewport: { width: 1440, height: 1400 } });
      await p.goto(`${base}?theme=${t}`); await p.waitForFunction(() => window.ready);
      await p.locator('#ok [data-step="done"].done').waitFor({ timeout: 10000 });
      await p.locator('routerhouse-chain-picker [data-chain="56"]').waitFor();
      assert.deepEqual(await p.evaluate(AA_CHECK), [], `AA in preset ${t}`);
      if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `kit-${t}-1440.png`), fullPage: true });
      await p.close();
    }
    // Control: the check does catch unreadable text.
    const pc = await browser.newPage({ viewport: { width: 1440, height: 1400 } });
    await pc.goto(base); await pc.waitForFunction(() => window.ready);
    await pc.evaluate(() => document.querySelectorAll('.kit > *').forEach((n) => n.style.setProperty('--rh-muted', '#2a2a2a')));
    assert.ok((await pc.evaluate(AA_CHECK)).length > 0, 'the AA check finds low-contrast text');
    await pc.close();
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'kit-dark-390.png'), fullPage: true });
  } finally { await browser.close(); srv.close(); }
});

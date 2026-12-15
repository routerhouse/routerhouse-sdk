// Regression tests for the owner's reports on the demo "Token chart + swap" (2026-12-14/15, "a very bad ux") and on the
// Token box design page ("broken layout and bad ux"). Each one failed on main first. Real browser, the LIVE API, a
// preview server on the built demos (tools/build-demos.mjs). Run: node --test tools/token-box-ux.test.mjs
// They need playwright-core (npm ci) and a browser that can reach https://api.routerhouse.xyz; without either they skip.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { runGate, launchBrowser, loadChromium } from './demos-gate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4900 + Math.floor(Math.random() * 90); const BASE = `http://127.0.0.1:${PORT}`;
const AERO = '0x940181a94A35A4569E4529A3CDfB74e38FD98631';
let server; let browser; let skip = false;

before(async () => {
  const chromium = loadChromium(); if (!chromium) { skip = 'playwright-core is not installed'; return; }
  if (!process.env.DEMOS_NO_BUILD) execFileSync(process.execPath, [join(root, 'tools/build-demos.mjs')], { cwd: root, stdio: 'ignore' });
  server = spawn(process.execPath, [join(root, 'tools/serve-demos.mjs'), String(PORT), '--static', join(root, 'demos-dist')], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE + '/robots.txt')).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }
  browser = await launchBrowser(chromium);
  const p = await browser.newPage(); await p.goto('about:blank'); let live = false;
  for (let i = 0; i < 6 && !live; i++) { live = await p.evaluate(() => fetch('https://api.routerhouse.xyz/v1/chains').then((r) => r.status < 500).catch(() => false)); if (!live) await new Promise((r) => setTimeout(r, 1500)); } // a filtered home network drops some TLS handshakes
  await p.close();
  if (!live) skip = 'the browser cannot reach https://api.routerhouse.xyz';
});
after(async () => { await browser?.close(); server?.kill(); });

async function open(w, h, path, { theme = 'dark' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce', hasTouch: w < 700, isMobile: w < 700 });
  await ctx.addInitScript((t) => { try { localStorage.setItem('rh-demo-theme', t); } catch { /* none */ } }, theme);
  const page = await ctx.newPage(); const errs = []; page.on('console', (m) => { if (m.type() === 'error' && !/status of (429|503)/.test(m.text())) errs.push(m.text()); });
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  return { page, ctx, errs };
}
// The live API answers 429 now and then for a keyless IP; a visitor reloads once. A test runs a second time only when the first run threw
// a timeout (never on an assertion), so a real layout failure still fails at once.
const T = (name, fn) => test(name, async (t) => { if (skip) return t.skip(skip); try { await fn(t); } catch (e) { if (!/Timeout/.test(String(e?.name) + String(e?.message))) throw e; await new Promise((r) => setTimeout(r, 5000)); await fn(t); } });
const priceUp = (page, ms = 12000) => page.waitForFunction(() => /\$\d/.test(document.querySelector('routerhouse-token')?.shadowRoot?.querySelector('.px')?.textContent ?? ''), null, { timeout: ms });

T('1 the Token box demo is served at /token-box/ (it was a 404; the README says it is live)', async () => {
  assert.equal((await fetch(BASE + '/token-box/')).status, 200);
  assert.equal((await fetch(BASE + '/token-box')).status === 200 || (await fetch(BASE + '/token-box')).status === 301, true);
});
T('2 the gallery lists the Token box and no longer the scatter-dot chart page', async () => {
  const html = await (await fetch(BASE + '/')).text();
  assert.match(html, /href="\.\/token-box\/"/, 'gallery card for /token-box/');
  assert.doesNotMatch(html, /every trade shows the venue|Each dot is one trade/, 'the old scatter demo text is gone');
});
T('3 /chart/ is the same component: <routerhouse-token>, no scatter chart script', async () => {
  const html = await (await fetch(BASE + '/chart/')).text();
  assert.match(html, /routerhouse-token/);
  assert.equal((await fetch(BASE + '/chart/route-tape.js')).status === 200 || /route-tape/.test(html), false);
  assert.equal(existsSync(join(root, 'examples/demo-kit/route-tape.js')), false, 'demo-kit/route-tape.js (the scatter chart) is deleted');
});
T('4 first paint: price, candles and trades on screen within 3 s, no "Reading" state, no console error', async () => {
  const { page, ctx, errs } = await open(1536, 674, `/token-box/?chain=base&token=${AERO}`);
  await priceUp(page, 3000); await page.waitForFunction(() => document.querySelector('routerhouse-token').shadowRoot.querySelector('canvas'), null, { timeout: 4000 });
  const st = await page.evaluate(() => { const r = document.querySelector('routerhouse-token').shadowRoot; return { text: r.textContent, canvases: r.querySelectorAll('canvas').length, reading: /reading/i.test(document.body.innerText) }; });
  assert.ok(st.canvases > 0, 'a chart is drawn'); assert.equal(st.reading, false);
  await page.waitForTimeout(1500); assert.deepEqual(errs, []); await ctx.close();
});
for (const [w, h] of [[1536, 674], [1280, 720]]) {
  T(`5 desktop ${w}x${h}: header, chart and trade box with its main button in ONE screen; the page does not scroll`, async () => {
    const { page, ctx } = await open(w, h, `/token-box/?chain=base&token=${AERO}`); await priceUp(page); await page.waitForTimeout(1500);
    const m = await page.evaluate(() => { const r = document.querySelector('routerhouse-token').shadowRoot; const go = r.querySelector('routerhouse-swap')?.shadowRoot?.querySelector('button.go'); const gr = go?.getBoundingClientRect(); const ch = r.querySelector('canvas')?.getBoundingClientRect();
      return { scroll: Math.max(0, Math.round(document.querySelector('main').getBoundingClientRect().bottom - innerHeight), getComputedStyle(document.body).overflowY === 'hidden' ? document.body.scrollHeight - document.body.clientHeight : document.documentElement.scrollHeight - innerHeight), goBottom: gr?.bottom ?? null, goTop: gr?.top ?? null, chartH: ch?.height ?? 0, boxW: document.querySelector('routerhouse-token').getBoundingClientRect().width, twoCols: !!r.querySelector('.terminal') }; });
    assert.ok(m.scroll <= 1, `page scrolls ${m.scroll}px`); assert.ok(m.goBottom !== null && m.goBottom <= h && m.goTop >= 0, `main button not in the first view (${m.goBottom})`);
    assert.ok(m.chartH >= 280, `chart ${m.chartH}px tall`); assert.ok(m.boxW >= 1000, `box ${m.boxW}px wide: a phone column in a wide window`); assert.ok(m.twoCols, 'two-column terminal layout');
    await ctx.close();
  });
}
T('6 the box takes its layout from its OWN width: no clipped text, nothing under 12 px, no sideways scroll at 320..1900', async () => {
  for (const w of [320, 390, 600, 768, 960, 1100, 1280, 1440, 1900]) {
    const { page, ctx } = await open(w >= 1000 ? w + 48 : Math.max(w, 320), w < 1000 ? 800 : 900, `/token-box/?chain=base&token=${AERO}&w=${w}`); await priceUp(page, 12000); await page.waitForTimeout(1200);
    const m = await page.evaluate(() => { const host = document.querySelector('routerhouse-token'); const all = []; const walk = (r) => { for (const e of r.querySelectorAll('*')) { all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } }; walk(host.shadowRoot);
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).length > 0;
      const clipped = all.filter((e) => own(e) && vis(e) && /(hidden|clip)/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis').map((e) => e.className + ':' + e.textContent.trim().slice(0, 30));
      const hr = host.getBoundingClientRect(); const out = all.filter((e) => own(e) && vis(e) && e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('[class*="legend"],.tabs')).map((e) => e.className + ':' + e.textContent.trim().slice(0, 30));
      const tiny = all.filter((e) => own(e) && vis(e) && parseFloat(getComputedStyle(e).fontSize) < 12 && !/^(svg|path)$/i.test(e.tagName)).map((e) => e.className + ' ' + getComputedStyle(e).fontSize + ':' + e.textContent.trim().slice(0, 20));
      return { clipped: clipped.slice(0, 4), out: out.slice(0, 4), tiny: tiny.slice(0, 4), sx: document.documentElement.scrollWidth - innerWidth, width: Math.round(hr.width), cols: !!host.shadowRoot.querySelector('.terminal') && getComputedStyle(host.shadowRoot.querySelector('.terminal')).gridTemplateColumns.split(' ').length };
    });
    assert.deepEqual([m.clipped, m.out, m.tiny], [[], [], []], `box ${w}: ${JSON.stringify(m)}`); assert.ok(m.sx <= 1, `sideways scroll at ${w}`);
    if (w >= 1100) assert.equal(m.cols, 2, `two columns at ${w}`); if (w < 720) assert.ok(m.cols !== 2, `one column at ${w}`);
    await ctx.close();
  }
});
T('7 phone 390: price header, chart, and the Buy bar with the main action in the first view', async () => {
  const { page, ctx } = await open(390, 800, `/token-box/?chain=base&token=${AERO}`); await priceUp(page); await page.waitForTimeout(1200);
  const m = await page.evaluate(() => { const r = document.querySelector('routerhouse-token').shadowRoot; const c = r.querySelector('canvas')?.getBoundingClientRect(); const bar = r.querySelector('[data-buybar], .swapd > summary')?.getBoundingClientRect(); return { chartH: c?.height ?? 0, barBottom: bar?.bottom ?? null, barTop: bar?.top ?? null }; });
  assert.ok(m.chartH >= 220 && m.chartH <= 800 * 0.5, `chart ${m.chartH}px (about 45 % of the height)`); assert.ok(m.barBottom !== null && m.barBottom <= 800 && m.barTop > 0, 'the Buy bar is in the first view');
  await ctx.close();
});
T('8 header: no "not read yet" stat, no "soon" button; official marks or the kit mark, never a letter or an empty circle', async () => {
  const { page, ctx, errs } = await open(1536, 674, `/token-box/?chain=base&token=${AERO}`); await priceUp(page);
  const t = await page.evaluate(() => document.querySelector('routerhouse-token').shadowRoot.querySelector('.head').textContent);
  assert.doesNotMatch(t, /not read yet/i); assert.doesNotMatch(t, /soon/i);
  const logo = await page.evaluate(() => { const l = document.querySelector('routerhouse-token').shadowRoot.querySelector('.logos .logo'); const r = l.getBoundingClientRect(); return { tag: l.tagName, ok: l.tagName === 'IMG' ? l.complete && l.naturalWidth > 0 : getComputedStyle(l).backgroundImage !== 'none' || l.children.length > 0, w: r.width }; });
  assert.ok(logo.ok, 'the token mark is an image or the kit mark'); assert.deepEqual(errs.filter((e) => /Content Security Policy/.test(e)), [], 'no logo blocked by the CSP'); await ctx.close();
});
T('9 token picker: search by name, ticker or address on the live search, chain switch, recents, deep link ?chain=&token=', async () => {
  const { page, ctx } = await open(1536, 674, `/token-box/?chain=base&token=${AERO}`); await priceUp(page);
  await page.locator('[data-picker] input').fill('virtual'); await page.waitForSelector('[data-picker] [role="option"]', { timeout: 8000 });
  assert.match(await page.locator('[data-picker] [role="option"]').first().innerText(), /VIRTUAL/i);
  await page.locator('[data-picker] [role="option"]').first().click(); await page.waitForFunction(() => /VIRTUAL/i.test(document.querySelector('routerhouse-token').shadowRoot.querySelector('.sym')?.textContent ?? ''), null, { timeout: 8000 });
  assert.match(page.url(), /token=0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b/i, 'the address is in the URL (deep link)');
  await page.locator('.chainb').click(); const chains = await page.locator('dialog.sheet[open] ul.pick li').allInnerTexts(); assert.ok(chains.length >= 3, 'the chain switch lists the live chains');
  await ctx.close();
});
T('10 fees are ONE tidy expandable row (router fee, network fee) under the buy box, not paragraphs', async () => {
  const { page, ctx } = await open(1536, 674, `/token-box/?chain=base&token=${AERO}`); await priceUp(page);
  await page.waitForFunction(() => document.querySelector('routerhouse-token').shadowRoot.querySelector('[data-fees] details.fees-d'), null, { timeout: 15000 });
  const s = await page.evaluate(() => { const d = document.querySelector('routerhouse-token').shadowRoot.querySelector('[data-fees] details.fees-d'); const open = d.open; d.open = true; return { open, text: d.textContent, h: d.getBoundingClientRect().height }; });
  assert.equal(s.open, false, 'closed by default'); assert.match(s.text, /^Fees/); assert.match(s.text, /router fee/i); await ctx.close();
});
T('11 the demo page: width presets resize a real frame; Customise is a collapsed drawer, not a form under the box', async () => {
  const { page, ctx } = await open(1536, 674, '/token-box/'); await priceUp(page);
  assert.equal(await page.locator('[data-preset]').count(), 4, 'Phone, Tablet, Laptop, Wide');
  await page.locator('[data-preset="phone"]').click(); await page.waitForTimeout(300);
  const w = await page.evaluate(() => document.querySelector('routerhouse-token').getBoundingClientRect().width); assert.ok(w < 460, `phone preset: box ${w}px`);
  assert.match(await page.locator('[data-frame-width]').innerText(), /\d+ ?px/);
  assert.equal(await page.locator('details.customise[open], aside.customise.open').count(), 0, 'Customise starts closed');
  assert.doesNotMatch(await page.locator('body').innerText(), /Check my launchpad|What you earn/); await ctx.close();
});
T('12 the demos gate is green for the Token box and /chart/ at 390, 1536x674, 1920', async () => {
  const { fails } = await runGate({ base: BASE, only: ['token-box', 'chart'], quiet: true }); assert.deepEqual(fails, []);
});

// 2026-12-15, the owner's look at the 1536x600 @1.25 shot: (a) AERO showed the house mark, not its own logo (the demos CSP did not allow the
// token-metadata image hosts); (b) a header of two rows; (c) "You sell" on a Buy; (d) a lock glyph with no explanation.
T('13 header on one row, token\'s own logo, "You pay" wording, no unexplained lock glyph', async () => {
  const { page, ctx, errs } = await open(1536, 674, `/token-box/?chain=base&token=${AERO}`); await priceUp(page);
  await page.waitForFunction(() => { const s = document.querySelector('routerhouse-token').shadowRoot; return !!s.querySelector('routerhouse-swap') || !!s.querySelector('.dock'); }, null, { timeout: 12000 });
  await page.waitForTimeout(2500);
  const m = await page.evaluate(() => {
    const s = document.querySelector('routerhouse-token').shadowRoot; const head = s.querySelector('.head'); const logo = s.querySelector('.logos .logo');
    const sw = s.querySelector('routerhouse-swap')?.shadowRoot;
    return { headH: head.getBoundingClientRect().height, stats: !!head.querySelector('.stats'), px: !!head.querySelector('.px'), logoTag: logo.tagName, logoOk: logo.tagName === 'IMG' && logo.complete && logo.naturalWidth > 0,
      labels: [...(sw?.querySelectorAll('label') ?? [])].map((l) => l.textContent.trim()), lock: !!sw?.querySelector('.tok-locked .lock') };
  });
  assert.ok(m.stats && m.px, 'name, figures and price share one row'); assert.ok(m.headH <= 64, `header is ${m.headH}px high`);
  assert.equal(m.logoTag, 'IMG', 'AERO shows its own logo, not the RouterHouse mark'); assert.ok(m.logoOk, 'the logo loaded');
  assert.ok(m.labels.includes('You pay') && !m.labels.includes('You sell'), `the pay field says "You pay" (${m.labels})`); assert.equal(m.lock, false, 'no lock glyph');
  assert.deepEqual(errs.filter((e) => /Content Security Policy|Refused to load/.test(e)), [], 'no mark blocked by the CSP'); await ctx.close();
});

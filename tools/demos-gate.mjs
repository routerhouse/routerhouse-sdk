// The `demos` gate: every demo of the gallery in a real browser against the LIVE RouterHouse API.
//   node tools/demos-gate.mjs [--base http://127.0.0.1:4890] [--only token,swap] [--sizes 390x800,1536x674,1920x1080] [--json out.json]
// Per demo and size (dark): 0 console errors and no refused request; data on screen within 3 s (never an empty "reading"
// state); no clipped or overflowing text; the main action in the first view; no broken image and no placeholder circle;
// no paused venue listed (read from the live /v1/chains/<id>/venues); chain pickers equal the live /v1/chains; no phrase
// from the banned-claims list; every fee figure named on the page equals the live API's. Exit 1 on any failure.
// The page reads of the API are made by the browser (the laptop network filters TLS for some hosts), so the same
// script runs on the RouterHouse box CI image.
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

/** chromium.launch(), falling back to any browser build in the Playwright cache when this playwright-core's own is not installed. */
export async function launchBrowser(chromium) {
  // PW_CHANNEL=msedge|chrome: a browser installed on this machine (the laptop's network filters TLS for the bundled one)
  if (process.env.PW_CHANNEL) return chromium.launch({ channel: process.env.PW_CHANNEL });
  try { return await chromium.launch(); } catch (e) {
    const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || join(process.env.LOCALAPPDATA || join(process.env.HOME || '', '.cache'), 'ms-playwright');
    const dirs = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium(_headless_shell)?-\d+$/.test(d)).sort().reverse() : [];
    for (const d of dirs) for (const exe of ['chrome-headless-shell-win64/chrome-headless-shell.exe', 'chrome-win64/chrome.exe', 'chrome-linux/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell']) {
      const executablePath = join(cache, d, exe); if (existsSync(executablePath)) { try { return await chromium.launch({ executablePath }); } catch { /* next */ } }
    }
    throw e;
  }
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BANNED = [
  [/\bon every chain\b/i, 'sweeping "on every chain"'], [/\bsix chains\b|\b6 chains\b/i, '"six chains" (Anubis has no pools)'],
  [/\bevery coin you list\b/i, '"every coin you list"'], [/\bvenues routed\b/i, '"venues routed" (the number is switched-on venues)'],
  [/\bcheapest\b|\bbest price\b/i, '"cheapest" / "best price" without a recorded comparison'], [/\bthe first\b.*\b(robinhood|elysium)\b|\bonly\b.*\b(robinhood|elysium)\b/i, '"first"/"only" on Robinhood or Elysium'],
  [/\bcompare[sd]? every venue\b.*solana|solana.*\bevery venue\b/i, 'Solana "every venue" (Raydium routes are testing, Orca off)'],
];
// the repo-wide table (gully-ops stack/routerhouse/claims.json) adds to this list when a checkout is beside this one
export function extraBanned() {
  for (const p of [process.env.CLAIMS_JSON, join(root, '../gully-ops/stack/routerhouse/claims.json')].filter(Boolean)) {
    try { if (!existsSync(p)) continue; const j = JSON.parse(readFileSync(p, 'utf8')); return (j.rules ?? j).filter((r) => r.banned !== false && r.pattern).map((r) => [new RegExp(r.pattern, r.flags ?? 'i'), r.id ?? r.pattern]); } catch { /* the built-in list stands */ }
  }
  return [];
}

// what "data on screen" and "the main action" mean for each demo (selectors pierce shadow roots)
export const DEMOS = {
  gallery: { path: '', ready: () => /\d/.test(q('#live .lq')?.textContent ?? ''), main: '.acts a.btn', chain: 8453 },
  swap: { path: 'swap/', ready: () => /[1-9]/.test(q('#out')?.textContent ?? ''), main: '#go', chain: 8453, venues: '#venues' },
  terminal: { path: 'terminal/', ready: () => /\$\d/.test(q('#price')?.textContent ?? ''), main: '#go', chain: 8453, venues: '#p-route' },
  'token-box': { path: 'token-box/', ready: () => /\$\d/.test(q('.px')?.textContent ?? ''), main: '[data-buybar], details.swapd > summary, button.go', chain: 8453, fit: true, venues: '[data-feature="markets"], [data-venues]', skip: '[data-trades], .tt, .tr' },
  chart: { path: 'chart/', ready: () => /\$\d/.test(q('.px')?.textContent ?? ''), main: '[data-buybar], details.swapd > summary, button.go', chain: 8453, fit: true, venues: '[data-feature="markets"], [data-venues]', skip: '[data-trades], .tt, .tr' },
  dca: { path: 'dca/', ready: () => document.querySelectorAll('#plans tr, #plans .btn').length > 0, main: '#plans .btn.p', chain: 8453 },
  agent: { path: 'agent/', ready: () => !!q('#in'), main: '#in', chain: 8453 },
  telegram: { path: 'telegram/', ready: () => !!q('#in'), main: '#in', chain: 8453 },
  discord: { path: 'discord/', ready: () => !!q('#log .embed'), main: '#f button[type=submit], #in', chain: 8453 },
  html: { path: 'html/', ready: () => document.querySelectorAll('#venues table.t tbody tr').length > 0, main: 'button.go, iframe', chain: 8453, venues: '#venues' },
  'html-widget': { path: 'html-widget/', ready: () => document.querySelectorAll('#venues table.t tbody tr').length > 0, main: 'button.go, iframe', chain: 8453, venues: '#venues' },
  vite: { path: 'vite/', ready: () => document.querySelectorAll('#venues table.t tbody tr').length > 0, main: 'button.go, iframe', chain: 8453, venues: '#venues' },
  nextjs: { path: 'nextjs/', ready: () => document.querySelectorAll('#venues table.t tbody tr').length > 0, main: 'button.go, iframe', chain: 8453, venues: '#venues' },
};
// in-page helper: querySelector that looks inside shadow roots
function q(sel, rootEl = document) {
  const hit = rootEl.querySelector(sel); if (hit) return hit;
  for (const e of rootEl.querySelectorAll('*')) if (e.shadowRoot) { const r = q(sel, e.shadowRoot); if (r) return r; }
  return null;
}

/** What a page says about integrator fees against the live /v1/chains answer for that chain (owner report 2026-12-26: the demo said fees
 *  were not open on BNB Chain while they were). Returns the untrue sentences. */
export function feeClaims(text, chain) {
  const open = chain?.integratorFees?.open; if (typeof open !== 'boolean') return [];
  return String(text).split(/(?<=[.!?])\s+|\n/).filter((s) => /integrator fees?/i.test(s)
    && (open ? /not (?:yet )?open|not supported|closed|\bopens? (?:with|when|once|after)\b|\bsoon\b/i.test(s) : /\b(?:is|are) open\b/i.test(s)));
}

/** Runs inside the page: everything the checks need, as plain data. */
function scan({ main, venues, skip, paused }) {
  const all = []; const walk = (r) => { for (const e of r.querySelectorAll('*')) { all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } }; walk(document);
  const vw = innerWidth, vh = innerHeight;
  // checkVisibility: what a closed <details> holds still has a box, but nobody sees it (the footer's All links, 2026-12-26)
  const vis = (e) => { if (e.checkVisibility && !e.checkVisibility()) return false; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'; };
  const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
  const name = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase()) + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '');
  const scroller = (e) => { for (let p = e.parentElement ?? e.getRootNode().host; p; p = p.parentElement ?? p.getRootNode?.().host) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX)) return true; } return false; };
  const clipped = []; const outside = [];
  for (const e of all) {
    const t = ownText(e); if (!t || !vis(e) || e.closest('svg,script,style')) continue;
    const s = getComputedStyle(e);
    if (/(hidden|clip)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) clipped.push(`${name(e)} "${t.slice(0, 40)}" (${e.scrollWidth}>${e.clientWidth})`);
    else if (/(hidden|clip)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 0 && !/(auto|scroll)/.test(s.overflowY)) clipped.push(`${name(e)} "${t.slice(0, 40)}" (h ${e.scrollHeight}>${e.clientHeight})`);
    const r = e.getBoundingClientRect(); if ((r.right > vw + 1 || r.left < -1) && !scroller(e)) outside.push(`${name(e)} "${t.slice(0, 40)}" (${Math.round(r.left)}..${Math.round(r.right)} of ${vw})`);
  }
  // an ancestor that clips its child text (a label wider than its box)
  const mainEl = main ? (() => { for (const sel of main.split(',')) { const m = q2(sel.trim()); if (m && vis(m)) return m; } return null; })() : null;
  function q2(sel) { for (const e of all) if (e.matches?.(sel)) return e; return null; }
  const mr = mainEl?.getBoundingClientRect();
  const imgs = all.filter((e) => e.tagName === 'IMG' && vis(e) && e.getBoundingClientRect().top < vh && e.getBoundingClientRect().bottom > 0);
  const broken = imgs.filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => (i.currentSrc || i.src).slice(-60));
  /* an EMPTY circle or box standing in for a mark (a `.ph` panel head with a title is not one) */ const cls = (e) => (typeof e.className === 'string' ? e.className : ''); const dots = all.filter((e) => /(^|\s)(dot|ph)(\s|$)/.test(cls(e)) && !e.childElementCount && !ownText(e)).filter((e) => vis(e) && !e.closest('.live-dot,.ldot,.ra-dot') && e.getBoundingClientRect().width >= 12).map(name);
  const text = all.filter((e) => vis(e) && !e.closest('script,style')).map(ownText).filter(Boolean).join('\n');
  const listed = [];
  if (venues && paused?.length) for (const c of all.filter((e) => e.matches?.(venues))) for (const e of [c, ...c.querySelectorAll('*')]) { const t = ownText(e); if (t && paused.includes(t) && vis(e) && !(skip && e.closest(skip))) listed.push(t + (e.parentElement ? ' in ' + e.tagName.toLowerCase() + '.' + e.className + ' < ' + e.parentElement.tagName.toLowerCase() + '.' + e.parentElement.className : '')); }
  const mn = document.querySelector('main'); const bodyHidden = getComputedStyle(document.body).overflowY === 'hidden' || getComputedStyle(document.documentElement).overflowY === 'hidden';
  // a tool page that holds its own height must not cut its content either: body overflow hidden + content taller than the body
  const cut = bodyHidden ? Math.max(0, document.body.scrollHeight - document.body.clientHeight) : 0;
  const scrollY = Math.max(cut, bodyHidden ? 0 : document.documentElement.scrollHeight - vh, mn ? Math.round(mn.getBoundingClientRect().bottom - vh) : 0); const hs = document.documentElement.scrollWidth - vw;
  const small = innerWidth < 700 ? all.filter((e) => /^(BUTTON|A|SELECT|INPUT)$/.test(e.tagName) && vis(e) && !e.closest('.sr,.skip')).filter((e) => { const r = e.getBoundingClientRect(); if (!(r.height < 43.5 || r.width < 43.5) || (e.tagName === 'A' && getComputedStyle(e).display === 'inline')) return false;
    const pa = getComputedStyle(e, '::after'); if (pa.position === 'absolute' && pa.content !== 'none') { const g = (k) => -Math.min(0, parseFloat(pa[k]) || 0); const pw = parseFloat(pa.width), ph = parseFloat(pa.height); const hw = Number.isFinite(pw) && pw > r.width ? pw : r.width + g('left') + g('right'); const hh = Number.isFinite(ph) && ph > r.height ? ph : r.height + g('top') + g('bottom'); if (hw >= 43.5 && hh >= 43.5) return false; } // a 44 px hit area drawn around it
    const lb = e.tagName === 'INPUT' ? e.closest('label') : null; return !(lb && lb.getBoundingClientRect().height >= 43.5); }).map((e) => name(e) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)).slice(0, 6) : [];
  return { clipped: [...new Set(clipped)].slice(0, 6), outside: [...new Set(outside)].slice(0, 6), main: mainEl ? { top: mr.top, bottom: mr.bottom, ok: mr.top >= 0 && mr.bottom <= vh } : null, broken: broken.slice(0, 5), dots: dots.slice(0, 5), text, listed: [...new Set(listed)], pageScroll: scrollY, sideways: hs, small };
}

/** playwright-core from PLAYWRIGHT_PATH (the CI image), the repo, or the home folder. */
export function loadChromium() {
  for (const p of [process.env.PLAYWRIGHT_PATH, root, process.env.USERPROFILE, process.env.HOME].filter(Boolean)) { for (const m of ['playwright-core', 'playwright']) { try { return createRequire(pathToFileURL(join(p, 'x.js')))(m).chromium; } catch { /* next */ } } }
  return null;
}

export async function runGate({ base = 'http://127.0.0.1:4890', only = null, sizes = ['390x800', '1536x674', '1920x1080'], theme = 'dark', quiet = false, apiOverride = null } = {}) {
  const chromium = loadChromium();
  if (!chromium) throw new Error('playwright-core not found (npm ci, or set PLAYWRIGHT_PATH)');
  const browser = await launchBrowser(chromium);
  const fails = []; const per = {};
  // Pace like a visitor (2026-12-15): a page of the Token box asks the API 5-6 times at once, the keyless per-IP limit is 2/s with a burst of 6,
  // so two such pages 400 ms apart draw a 429 from OUR OWN gate and the widget's retry (Retry-After 1 s) pushes its data past 3 s: a false red.
  // A copy of that limit's bucket (refilled at 1.5/s, under the 2/s) counts every request of the pages; each page opens only when the bucket is full,
  // as for a visitor arriving fresh. The checks and the 3 s limit are unchanged.
  const PACE = { rps: 1.5, burst: 6 }; const bucket = { tokens: PACE.burst, at: Date.now() };
  const refill = () => { const now = Date.now(); bucket.tokens = Math.min(PACE.burst, bucket.tokens + ((now - bucket.at) / 1000) * PACE.rps); bucket.at = now; };
  const visitorPace = async () => { if (apiOverride) return; for (;;) { refill(); if (bucket.tokens >= PACE.burst - 0.01) return; await new Promise((r) => setTimeout(r, Math.ceil(((PACE.burst - bucket.tokens) / PACE.rps) * 1000))); } };
  // One run asks the live API each question once (2026-12-27: these runs took a large part of the API's small capacity while the "refusing swaps"
  // alert was open). The first page that asks gets the live answer, as late or refused as it comes; the same question from a later page or size
  // gets that answer again. Only a 200 is kept. Streams and anything that is not a GET go to the API as before.
  const asked = new Map(); let live = 0;
  const once = async (route) => {
    const q = route.request(); const u = q.url(); if (q.method() !== 'GET' || /stream/.test(u) || /event-stream/.test(q.headers().accept ?? '')) { live++; return route.continue(); }
    const had = await asked.get(u); if (had) return route.fulfill(had).catch(() => {});
    live++; const p = (async () => { try { const a = await route.fetch({ timeout: 30000 }); return { status: a.status(), headers: a.headers(), body: await a.body() }; } catch { return null; } })();
    asked.set(u, p.then((a) => (a?.status === 200 ? a : null))); const a = await p; if (a?.status !== 200) asked.delete(u);
    return (a ? route.fulfill(a) : route.abort()).catch(() => {});
  };
  const fail = (demo, where, what) => { (per[demo] ??= []).push(`${where}: ${what}`); fails.push(`${demo} ${where}: ${what}`); if (!quiet) console.log(`FAIL ${demo} ${where}: ${what}`); };
  // the live facts, read once by the browser
  const ctx0 = await browser.newContext(); const p0 = await ctx0.newPage(); await p0.goto('about:blank');
  // the keyless per-IP limit answers 429 now and then: wait as a visitor's page would and ask again
  const get = async (path) => { for (let i = 0; i < 5; i++) { const r = await p0.evaluate(async (u) => { try { const x = await fetch('https://api.routerhouse.xyz' + u); return { status: x.status, body: x.ok ? await x.json() : null }; } catch { return { status: 0, body: null }; } }, path); if (r.body) return r.body; await new Promise((z) => setTimeout(z, 1500 * (i + 1))); } return null; };
  const chains = (await get('/v1/chains'))?.chains ?? [];
  const venueLists = {}; for (const c of chains.filter((x) => x.family === 'evm')) venueLists[c.chainId] = (await get(`/v1/chains/${c.chainId}/venues`))?.venues ?? [];
  await ctx0.close();
  if (!chains.length) { await browser.close(); throw new Error('the live /v1/chains answered nothing: the gate cannot compare figures'); }
  const banned = [...BANNED, ...extraBanned()];
  const ids = Object.keys(DEMOS).filter((d) => !only || only.includes(d));
  for (const id of ids) {
    const D = DEMOS[id];
    for (const size of sizes) {
      const [dim, dsf = '1'] = size.split('@'); const [w, h] = dim.split('x').map(Number); const where = `${w}x${h}${dsf !== '1' ? '@' + dsf : ''} ${theme}`;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(dsf), hasTouch: w < 700, isMobile: w < 700, reducedMotion: 'reduce' });
      await ctx.addInitScript((t) => { try { localStorage.setItem('rh-demo-theme', t); } catch { /* none */ } }, theme);
      await ctx.route('**/__events', (r) => r.abort());
      await ctx.route('https://api.routerhouse.xyz/**', apiOverride ?? once);
      await new Promise((r) => setTimeout(r, Number(process.env.GATE_PACE_MS ?? 2500)));
      await visitorPace(); ctx.on('request', (q) => { if (q.url().startsWith('https://api.routerhouse.xyz') && !asked.has(q.url())) { refill(); bucket.tokens -= 1; } });
      const page = await ctx.newPage(); const errs = [];
      page.on('console', (m) => { if (m.type() === 'error' && !/status of (429|503) /.test(m.text())) errs.push(m.text().slice(0, 220)); });
      page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
      // the console line names no address: say which one it was, ours or another host's
      page.on('response', (r) => { if (r.status() === 404) errs.push(`404 ${r.url().startsWith(base) ? r.url().slice(base.length) : r.url().slice(0, 180)}`); });
      const apiLog = []; let tStart = Date.now(); page.on('response', (r) => { if (r.url().startsWith('https://api.routerhouse.xyz')) apiLog.push(`${Date.now() - tStart} ms ${r.status()} ${r.url().replace('https://api.routerhouse.xyz', '').split('?')[0].slice(-34)}`); }); // evidence for a late page: which API answers came when (a 429 = the keyless limit, shared by every job on this IP)
      try {
        const t0 = Date.now(); tStart = t0; const res = await page.goto(`${base}/${D.path}?theme=${theme}`, { waitUntil: 'domcontentloaded' });
        if (res && res.status() >= 400) { fail(id, where, `the page answers ${res.status()}`); await ctx.close(); continue; }
        const readyFn = D.ready.toString();
        let ok = false; const stop = t0 + 3000;
        while (Date.now() < stop) { ok = await page.evaluate(`(() => { ${q.toString()} return (${readyFn})(); })()`).catch(() => false); if (ok) break; await page.waitForTimeout(100); }
        if (!ok) fail(id, where, `no data on screen within 3 s (empty or "reading" state); API answers: ${apiLog.join(', ') || 'none yet'}`);
        await page.waitForTimeout(1800);
        // lazy marks in view finish loading before they are judged (a busy box delays the fetch; a missing file still fails)
        await page.waitForFunction(() => [...document.images].every((i) => { const r = i.getBoundingClientRect(); return r.bottom <= 0 || r.top >= innerHeight || i.complete; }), null, { timeout: 4000 }).catch(() => {});
        const pausedNames = (venueLists[D.chain] ?? []).filter((v) => v.paused || v.enabled === false).map((v) => v.name);
        const s = await page.evaluate(`(() => { ${q.toString()} return (${scan.toString()})(${JSON.stringify({ main: D.main, venues: D.venues, skip: D.skip, paused: pausedNames })}); })()`);
        for (const c of s.clipped) fail(id, where, `clipped text: ${c}`);
        for (const c of s.outside) fail(id, where, `text outside the screen: ${c}`);
        if (!s.main) fail(id, where, `main action not found (${D.main})`); else if (!s.main.ok) fail(id, where, `main action not in the first view (bottom ${Math.round(s.main.bottom)} of ${h})`);
        if (s.broken.length) fail(id, where, `broken image: ${s.broken.join(', ')}`);
        if (s.dots.length) fail(id, where, `placeholder circle instead of a mark: ${s.dots.join(', ')}`);
        if (s.listed.length) fail(id, where, `paused venue listed: ${s.listed.join(', ')}`);
        if (s.sideways > 1) fail(id, where, `sideways scroll ${s.sideways}px`);
        if (s.small.length) fail(id, where, `tap targets under 44 px: ${s.small.join(', ')}`);
        for (const [re, why] of banned) if (re.test(s.text)) fail(id, where, `banned claim: ${why}`);
        // fee figures: "router fee ... 0.15 %" must be the live routerFeeBps of the chain
        const live = chains.find((c) => c.chainId === D.chain);
        for (const m of s.text.matchAll(/router fee[^\n%]{0,40}?(\d+(?:\.\d+)?)\s?%/gi)) if (live && Math.abs(Number(m[1]) - live.routerFeeBps / 100) > 0.001) fail(id, where, `router fee ${m[1]} % on the page, ${live.routerFeeBps / 100} % live`);
        for (const x of feeClaims(s.text, live)) fail(id, where, `integrator fees are ${live.integratorFees.open ? 'open' : 'not open'} on ${live.name}, the page says: "${x.slice(0, 160)}"`);
        const nm = s.text.match(/\b(\d+) (?:EVM )?chains\b/i); if (nm && Number(nm[1]) !== chains.length) fail(id, where, `"${nm[0]}" on the page, ${chains.length} live`);
        if (D.fit && w >= 1000 && s.pageScroll > 1) fail(id, where, `page scrolls ${s.pageScroll}px (the tool must fit the window)`);
        // chain picker equals the live list
        if (w >= 1000 && id !== 'gallery') {
          const btn = page.locator('.chainb').first();
          if (await btn.count() && await btn.isVisible()) {
            await btn.click(); await page.waitForTimeout(400);
            const names = await page.locator('dialog.sheet[open] ul.pick li').allInnerTexts().catch(() => []);
            const shown = names.map((n) => n.split('\n')[0].trim()).filter(Boolean).sort(); const want = chains.map((c) => c.name).sort();
            const missing = want.filter((n) => !shown.some((x) => x === n || x.startsWith(n))); const extra = shown.filter((n) => !want.some((x) => n === x || n.startsWith(x)));
            if (missing.length || extra.length) fail(id, where, `chain picker differs from the live /v1/chains (missing: ${missing.join(', ') || 'none'}; not live: ${extra.join(', ') || 'none'})`);
          }
        }
      } catch (e) { fail(id, where, String(e).split('\n')[0].slice(0, 300)); }
      for (const e of [...new Set(errs)]) fail(id, where, `console: ${e}`);
      await ctx.close();
    }
  }
  await browser.close();
  return { fails, per };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const a = process.argv.slice(2); const o = (n, d) => { const i = a.indexOf('--' + n); return i >= 0 ? a[i + 1] : d; };
  // every size in light and dark (the full matrix the owner asked for); --themes dark limits it
  const all = { fails: [], per: {} };
  for (const theme of o('themes', 'dark,light').split(',')) {
    const r = await runGate({ base: o('base', 'http://127.0.0.1:4890'), only: o('only', null)?.split(','), sizes: o('sizes', '390x800,768x1024,1280x720,1536x600@1.25,1536x674,1920x1080').split(','), theme });
    all.fails.push(...r.fails.map((f) => `${f}`)); for (const [k, v] of Object.entries(r.per)) (all.per[k] ??= []).push(...v.map((x) => `[${theme}] ${x}`));
  }
  const { fails, per } = all;
  if (o('json', null)) (await import('node:fs')).writeFileSync(o('json'), JSON.stringify(per, null, 2));
  console.log(fails.length ? `\n${fails.length} failure(s) in ${Object.keys(per).length} demo(s)` : '\nthe demos gate is green');
  process.exit(fails.length ? 1 : 0);
}

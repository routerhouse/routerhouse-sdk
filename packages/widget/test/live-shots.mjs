// Dev tool (not a test): <routerhouse-token> against the LIVE API in a real browser. node test/live-shots.mjs <outdir> [prefix] [filter]
// A local server only serves dist/ and one page; every /v1 call goes to api.routerhouse.xyz.
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const { chromium } = createRequire(join(process.env.PW_FROM || process.cwd(), 'x.js'))('playwright');
const DIST = new URL('../dist/token/', import.meta.url);
const API = process.env.API || 'https://api.routerhouse.xyz';
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/dist/')) { const f = new URL(u.pathname.slice(6), new URL('../', DIST)); if (!existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(readFileSync(f)); }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<!doctype html><meta name=viewport content="width=device-width"><body style="margin:0;padding:12px"><routerhouse-token ${u.searchParams.get('attrs')} base-url="${API}"></routerhouse-token><script type="module" src="/dist/token/routerhouse-token.js"></script>`);
});
await new Promise((r) => srv.listen(process.env.SERVE ? Number(process.env.SERVE) : 0, '127.0.0.1', r));
if (process.env.SERVE) { console.log('serving on', process.env.SERVE); await new Promise(() => {}); }
const base = `http://127.0.0.1:${srv.address().port}`;
const [out, prefix = 'v3-', filter = ''] = process.argv.slice(2);
const TK = { aero: 'chain="base" token="0x940181a94a35a4569e4529a3cdfb74e38fd98631"', deep: 'chain="solana" token="DpyVL7crxmDAgKuCZ6heGVkPzGAWyx7fkRDRrASadeep"' };
const browser = await chromium.launch();
for (const [tk, attrs] of Object.entries(TK)) for (const lay of (process.env.LAYOUTS || 'card,terminal,chart,swap').split(',')) for (const w of [1440, 390]) for (const th of ['dark', 'light']) {
  const name = `${prefix}${tk}-${lay}-${w}-${th}`; if (filter && !name.includes(filter)) continue;
  const ctx = await browser.newContext({ viewport: { width: w, height: w > 800 ? 1000 : 844 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto(`${base}/?attrs=${encodeURIComponent(attrs + ` layout="${lay}" theme="${th}"`)}`);
  await page.waitForSelector('routerhouse-token [data-chart] canvas, routerhouse-token [data-pro] canvas', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const m = await page.evaluate(() => { const r = document.querySelector('routerhouse-token').shadowRoot; const b = r.querySelector('.box'); const imgs = [...r.querySelectorAll('img')]; return { h: Math.round(b.getBoundingClientRect().height), title: (r.querySelector('h1,h2,[data-title]') || {}).textContent, imgs: imgs.length, broken: imgs.filter((i) => !i.complete || !i.naturalWidth).map((i) => i.src.slice(0, 90)), text: b.innerText.slice(0, 300).replace(/\s+/g, ' ') }; });
  await page.screenshot({ path: join(out, name + '.png'), fullPage: true });
  console.log(name, JSON.stringify(m), errs.join('|')); await ctx.close();
}
await browser.close(); srv.close();

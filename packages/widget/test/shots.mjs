// Dev tool: screenshots of every layout against the recorded API answers. node test/shots.mjs <outdir> [prefix] [filter]
import { server, chromium, AERO, DEEP } from './_harness.mjs';
import { join } from 'node:path';
const [out, prefix = 'v2-', filter = ''] = process.argv.slice(2);
const { srv } = server({ live: false }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();
const jobs = [];
for (const [tk, attrs] of [['aero', `chain="base" token="${AERO.address}"`], ['deep', `chain="solana" token="${DEEP.address}"`]])
  for (const lay of ['card', 'terminal'])
    for (const w of [1440, 390, 360]) for (const th of (w === 360 ? ['dark'] : ['dark', 'light'])) jobs.push({ tk, attrs, lay, w, th });
for (const j of jobs) {
  const name = `${prefix}${j.tk}-${j.lay}-${j.w}-${j.th}`; if (filter && !name.includes(filter)) continue;
  const page = await browser.newPage({ viewport: { width: j.w, height: j.w > 800 ? 1000 : 844 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.route('https://**/*', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="11" fill="#8a7"/></svg>' }));
  await page.goto(`${base}/?attrs=${encodeURIComponent(j.attrs + ` layout="${j.lay}" theme="${j.th}"`)}`);
  await page.waitForSelector('routerhouse-token [data-chart] canvas, routerhouse-token [data-pro] canvas', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(900);
  const m = await page.evaluate(() => { const b = document.querySelector('routerhouse-token').shadowRoot.querySelector('.box'); return { h: Math.round(b.getBoundingClientRect().height), sw: document.documentElement.scrollWidth }; });
  await page.screenshot({ path: join(out, name + '.png'), fullPage: true });
  console.log(name, JSON.stringify(m), errs.join('|'));
  await page.close();
}
await browser.close(); srv.close();

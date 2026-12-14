// Dev tool: drive the pro chart in a real browser. node test/scenario.mjs <outdir>
import { server, chromium, AERO, DEEP } from './_harness.mjs';
import { join } from 'node:path';
const out = process.argv[2];
const { srv } = server({}); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();
async function open(attrs, w, h, theme = 'dark') {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500 });
  page.errs = []; page.on('pageerror', (e) => page.errs.push(e.message)); page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && page.errs.push(m.text()));
  await page.route('https://**/*', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="11" fill="#8a7"/></svg>' }));
  await page.goto(`${base}/?attrs=${encodeURIComponent(attrs + ` theme="${theme}"`)}`);
  return page;
}
const root = (p) => p.locator('routerhouse-token');
const A = `chain="base" token="${AERO.address}"`; const D = `chain="solana" token="${DEEP.address}"`;
// 1. terminal, interactions
let p = await open(A + ' layout="terminal"', 1440, 1000);
await root(p).locator('[data-pro] canvas').first().waitFor({ timeout: 10000 }); await p.waitForTimeout(800);
await root(p).locator('[data-feature~="pro-intervals"][data-id="1h"]').click(); await p.waitForTimeout(900);
await root(p).locator('button[aria-label="Indicators"]').click(); await root(p).locator('.pmenu .pt[data-id="RSI"]').click(); await root(p).locator('.pmenu .pt[data-id="BOLL"]').click(); await root(p).locator('.pmenu .pt[data-id="VWAP"]').click(); await p.keyboard.press('Escape');
await root(p).locator('.pro').click({ position: { x: 600, y: 120 } });
await root(p).locator('[data-tool="trend"]').click();
const pl = await root(p).locator('.pplot').boundingBox();
await p.mouse.click(pl.x + 200, pl.y + 130); await p.mouse.click(pl.x + 500, pl.y + 70);
await root(p).locator('[data-tool="fib"]').click(); await p.mouse.click(pl.x + 300, pl.y + 190); await p.mouse.click(pl.x + 450, pl.y + 60); await p.mouse.click(pl.x + 450, pl.y + 60);
await p.mouse.move(pl.x + 350, pl.y + 140); await p.waitForTimeout(500);
await p.screenshot({ path: join(out, 'v2-pro-terminal-1440-dark-tools.png') });
console.log('drawings saved', await p.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('rh-token-draw'))) ?.length));
console.log('errors', JSON.stringify(p.errs));
await p.close();
// 2. card at 390: open the pro chart
p = await open(A, 390, 844);
await root(p).locator('[data-feature~="pro-open"]').waitFor(); await root(p).locator('[data-feature~="pro-open"]').click();
await root(p).locator('[data-pro] canvas').first().waitFor({ timeout: 10000 }); await p.waitForTimeout(1200);
await root(p).locator('[data-tool="trend"]').tap(); const q = await root(p).locator('.pplot').boundingBox(); await p.touchscreen.tap(q.x + 80, q.y + 200); await p.touchscreen.tap(q.x + 260, q.y + 120); await p.waitForTimeout(500);
console.log('touch drawing saved', await p.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('rh-token-draw'))) ));
await p.screenshot({ path: join(out, 'v2-pro-card-390-dark.png'), fullPage: true });
console.log('card errors', JSON.stringify(p.errs)); await p.close();
// 3. DEEP terminal light 1440 and 390
p = await open(D + ' layout="terminal"', 1440, 1000, 'light'); await root(p).locator('[data-pro] canvas').first().waitFor({ timeout: 10000 }); await p.waitForTimeout(900);
await p.screenshot({ path: join(out, 'v2-pro-deep-terminal-1440-light.png'), fullPage: true }); console.log('deep errors', JSON.stringify(p.errs)); await p.close();
p = await open(A + ' layout="terminal"', 390, 844); await root(p).locator('[data-pro] canvas').first().waitFor({ timeout: 10000 }); await p.waitForTimeout(900);
await p.screenshot({ path: join(out, 'v2-pro-terminal-390-dark.png'), fullPage: true }); console.log('390 errors', JSON.stringify(p.errs), await p.evaluate(() => document.documentElement.scrollWidth)); await p.close();
await browser.close(); srv.close();

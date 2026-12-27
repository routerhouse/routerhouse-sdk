// Regression tests for the owner's report of 2026-12-27 on the demo review sheet (/discord/) and the trading terminal
// ("bad ux, suggest a fix"), the part that needs no browser: what the sheet says (demo-kit/review-model.js) and which
// points a chart may draw (demo-kit/series.js). Each test names the fault it guards; each failed before the fix (the two
// modules did not exist: the words and the rules lived inside the drawing code). The same faults in a real browser:
// tools/demo-phone-review.test.mjs.   Run: node --test tools/demo-review.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plainVenue, checkItems, checkSummary, feeRows, feeTotal, venueRows } from '../examples/demo-kit/review-model.js';
import { priceSeries, segments, changeOf, MIN_POINTS } from '../examples/demo-kit/series.js';
import { fmt } from '../examples/demo-kit/units.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ex = (...p) => join(root, 'examples', ...p);
const fx = JSON.parse(readFileSync(join(root, 'tools/fixtures/demos-api.json'), 'utf8'));
const { candles: CANDLES } = JSON.parse(readFileSync(join(root, 'tools/fixtures/demos-candles.json'), 'utf8'));
const WETH = CANDLES['8453:0x4200000000000000000000000000000000000006'];

// the recorded live answer for ETH -> USDC on Base, in the shape core.quote() gives the pages
const ETH = { symbol: 'ETH', decimals: 18, native: true, id: '0x0000000000000000000000000000000000000000' };
const USDC = { symbol: 'USDC', decimals: 6, native: false, id: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913' };
function evmQuote(over = {}) {
  const r = fx.quotes['8453'];
  return { family: 'evm', chain: { id: 8453, name: 'Base', family: 'evm', native: 'ETH' }, tin: ETH, tout: USDC, inAmount: r.inAmount, outAmount: r.outAmount, minOut: r.minOutAmount, slippageBps: r.slippageBps, impactBps: r.priceImpactBps ?? null,
    venues: r.venues.map((v) => ({ id: v.venue, name: v.name, out: v.outAmount, net: v.netOutAmount, chosen: Boolean(v.chosen), vs: v.vsChosenBps })), chosen: r.venues.find((v) => v.chosen).name, rankingText: r.ranking?.text ?? null,
    routerFee: { bps: r.routerFee.bps, amount: r.routerFee.amount, token: ETH, note: r.routerFee.note }, demoFee: { kind: 'off', text: 'No demo fee on this swap: these demos charge none on EVM chains.' },
    network: { amount: r.gas.costNative, symbol: 'ETH', decimals: 18 }, fair: { verdict: r.fairPrice.verdict, text: r.fairPrice.text }, safety: { summary: r.safety.summary, text: r.safety.summaryText, risks: [] }, stock: null, tradable: true, reason: null, ...over };
}
const SOL = { symbol: 'SOL', decimals: 9, native: true, id: 'So11111111111111111111111111111111111111112' };
const solQuote = (over = {}) => ({ family: 'solana', chain: { id: 'solana', name: 'Solana', family: 'solana', native: 'SOL' }, tin: SOL, tout: { ...USDC, id: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' }, inAmount: '100000000', outAmount: '6000000', minOut: '5970000', slippageBps: 50, impactBps: 1, venues: [], legs: ['Raydium CPMM'], chosen: 'Raydium CPMM',
  routerFee: { bps: 15, amount: '150000', token: SOL, note: '' }, demoFee: { kind: 'charged', bps: 10, amount: '100000', token: SOL, to: '6hbgMtJxFruCv7nRm14qQeqsLirTs9Tat5QujYVYrc4r' }, network: null, fair: null, safety: null, stock: null, tradable: true, reason: null, ...over });

test('fault 2: the state of the checks is one line; anything that is not a pass opens the list by itself', () => {
  const ok = checkSummary(checkItems(evmQuote()));
  assert.equal(ok.text, '2 of 2 checks passed'); assert.equal(ok.kind, 'ok'); assert.equal(ok.open, false);
  const refused = evmQuote({ fair: { verdict: 'refuse', text: 'The price is 9 % worse than the reference.' }, tradable: false, reason: 'The price is 9 % worse than the reference.' });
  const bad = checkSummary(checkItems(refused));
  assert.equal(bad.kind, 'bad'); assert.equal(bad.open, true); assert.match(bad.text, /^2 of 3 checks failed$/);
  const warn = checkSummary(checkItems(evmQuote({ fair: { verdict: 'warn', text: 'Worse than the reference.' } })));
  assert.equal(warn.kind, 'warn'); assert.equal(warn.open, true); assert.equal(warn.text, '1 of 2 checks passed, 1 to read');
  const risk = checkSummary(checkItems(evmQuote({ safety: { summary: 'risk', text: 'Sell-back failed.', risks: [{ text: 'cannot be sold back' }] } })));
  assert.equal(risk.kind, 'bad'); assert.equal(risk.open, true);
  const impact = checkSummary(checkItems(evmQuote({ impactBps: 9954 })));
  assert.equal(impact.kind, 'bad'); assert.match(impact.text, /1 of 3 checks failed/);
});

test('fault 2: a check that did not run is never counted as passed (Solana carries no price check yet)', () => {
  const items = checkItems(solQuote()); const s = checkSummary(items);
  assert.equal(s.passed, 0); assert.equal(s.notRun, 2); assert.equal(s.kind, 'warn'); assert.equal(s.open, true); assert.equal(s.text, '0 of 2 checks passed, 2 not run');
});

test('what protects people is unchanged: every verdict keeps its own words, a refusal keeps the API\'s reason', () => {
  const q = evmQuote({ fair: { verdict: 'refuse', text: 'REASON FROM THE API' }, tradable: false, reason: 'REASON FROM THE API', stock: 'Stock-linked: trades around the clock, the stock does not.' });
  const items = checkItems(q);
  assert.deepEqual(items.map((i) => i.id), ['fair', 'token', 'stock', 'tradable']);
  assert.equal(items[0].title, 'Fair price: refused'); assert.equal(items[0].text, 'REASON FROM THE API'); assert.equal(items[3].text, 'REASON FROM THE API');
  assert.equal(checkItems(evmQuote())[0].text, fx.quotes['8453'].fairPrice.text, 'the API\'s own sentence, whole');
  assert.doesNotMatch(JSON.stringify(checkItems(evmQuote())), /\bsafe\b/i, 'never says "safe"');
});

test('fault 2 and 3: the fees are one line, in dollars when the pair has a dollar side, never guessed', () => {
  const t = feeTotal(evmQuote());
  const r = fx.quotes['8453']; const price = Number(r.outAmount) / 1e6 / (Number(r.inAmount) / 1e18);
  const want = ((Number(r.routerFee.amount) + Number(r.gas.costNative)) / 1e18) * price;
  assert.ok(Math.abs(t.usd - want) < 1e-9, `${t.usd} vs ${want}`); assert.match(t.text, /^about \$\d+\.\d\d$/);
  // no dollar side: the amounts themselves, summed per token
  const CAKE = { symbol: 'CAKE', decimals: 18, native: false, id: '0xc' };
  const noUsd = feeTotal(evmQuote({ tout: CAKE }));
  assert.equal(noUsd.usd, null); assert.equal(noUsd.text, `about ${fmt(BigInt(r.routerFee.amount) + BigInt(r.gas.costNative), 18)} ETH`);
  // Solana: the network fee is the wallet's to show; it is named, not estimated
  const sol = feeTotal(solQuote());
  assert.match(sol.text, /^under \$0\.01 \+ network fee in your wallet$|^about \$0\.\d+ \+ network fee in your wallet$/);
});

test('fault 3: the fee lines carry no small print unless asked; the long sentences are gone from the pages', () => {
  const rows = feeRows(evmQuote());
  assert.deepEqual(rows.map((x) => x.label), ['Router fee', 'Network fee']);
  for (const x of rows) assert.ok(x.note.length <= 32, `"${x.note}" is a sentence, not a note`);
  const src = ['demo-kit/ui.js', 'demo-kit/review-model.js', 'terminal/main.js', 'swap-app/main.js'].map((f) => readFileSync(ex(f), 'utf8')).join('\n');
  for (const gone of ['RouterHouse, on venues outside Gully Core pools', 'Paid to the chain from your wallet', 'The order is built again for your wallet right before you sign', 'Ranked on what you get after each route']) assert.equal(src.includes(gone), false, `"${gone}" is back`);
  assert.match(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /Swaps can lose money\./, 'the risk line stays');
});

test('fault 4: the picked route shows the very amount the summary shows as "You get"; the after-fee figure is not a second answer', () => {
  const q = evmQuote(); const rows = venueRows(q, 5); const pick = rows.find((x) => x.chosen);
  assert.equal(pick.get, fmt(q.outAmount, 6));
  assert.notEqual(pick.afterFee, pick.get, 'the fixture has a network fee, so the two figures differ: only one may be shown as the amount');
  assert.equal(pick.vs, ''); assert.match(rows.find((x) => !x.chosen).vs, /^-?\d+\.\d\d %$/);
  const ui = readFileSync(ex('demo-kit/ui.js'), 'utf8');
  assert.doesNotMatch(ui, /fmt\(v\.net,/, 'the table drew netOutAmount under a "You get" heading');
  assert.match(ui, /ranked after network fee/);
});

test('fault 5: venue names are for people; the exact name is kept beside them', () => {
  assert.deepEqual(plainVenue('Aerodrome Slipstream (Initial)'), { name: 'Aerodrome Slipstream', detail: 'Initial', exact: 'Aerodrome Slipstream (Initial)' });
  assert.deepEqual(plainVenue('Aerodrome Slipstream (Gauges V3)'), { name: 'Aerodrome Slipstream', detail: 'Gauges V3', exact: 'Aerodrome Slipstream (Gauges V3)' });
  assert.deepEqual(plainVenue('PancakeSwap v3'), { name: 'PancakeSwap v3', detail: '', exact: 'PancakeSwap v3' });
  assert.equal(plainVenue('(odd)').name, '(odd)'); assert.equal(plainVenue(null).name, '');
  for (const v of fx.quotes['8453'].venues) assert.doesNotMatch(plainVenue(v.name).name, /[()]/, v.name);
  for (const x of venueRows(evmQuote())) assert.ok(x.exact.startsWith(x.name));
});

test('fault 6: a demo fee that is not charged has no line and no explanation; a charged one names its rate and who gets it', () => {
  assert.equal(feeRows(evmQuote()).some((x) => /demo/i.test(x.label + x.value + x.note)), false);
  const sol = feeRows(solQuote()).find((x) => x.id === 'demo');
  assert.equal(sol.label, 'Demo fee 0.10 %'); assert.match(sol.note, /6hbgMt…rc4r/);
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'node_modules' || f === 'marks' || f === 'fonts' ? [] : walk(p)) : /\.(js|mjs|html)$/.test(f) ? [p] : []; });
  for (const f of walk(ex())) { const t = readFileSync(f, 'utf8'); assert.doesNotMatch(t, /integrator fees open with RouterHouse router v2/, f); assert.doesNotMatch(t, /'Not charged'/, f); }
  assert.doesNotMatch(readFileSync(ex('demo-kit/ui.js'), 'utf8'), /family === 'solana' \? h\('span', \{ class: 'muted' \}, 'demo fee/, 'the chain picker wrote the demo fee per chain by hand: it reads fees.json');
});

test('fault 7: the scrim of a sheet covers the whole page, header included', () => {
  const css = readFileSync(ex('demo-kit/demo.css'), 'utf8');
  const rules = [...css.matchAll(/dialog\.sheet::backdrop\{([^}]*)\}/g)].map((m) => m[1]);
  assert.ok(rules.length >= 2); for (const r of rules) assert.doesNotMatch(r, /transparent|gradient/, r);
});

test('fault 1: a sheet has a foot that does not scroll, clear of the phone\'s home bar, and the review puts its button there', () => {
  const css = readFileSync(ex('demo-kit/demo.css'), 'utf8'); const ui = readFileSync(ex('demo-kit/ui.js'), 'utf8');
  assert.match(css, /\.sheet-f\{[^}]*flex:none[^}]*env\(safe-area-inset-bottom/);
  assert.match(ui, /sheet\(title, body, \{ wide: true, foot \}\)/); assert.match(ui, /put\(foot, action, risk\(c\)\)/);
});

// ---- the terminal's chart ----
const NOW = Date.UTC(2026, 11, 27, 22, 30);
const retimed = () => { const shift = Math.floor(NOW / 900e3) * 900 - 900 - WETH.candles.at(-1)[0]; return { ...WETH, candles: WETH.candles.map((c) => [c[0] + shift, ...c.slice(1)]) }; };

test('fault 8: two points are not a line: under 10 points the chart collects, it does not draw', () => {
  assert.equal(MIN_POINTS, 10);
  const two = priceSeries(null, [[NOW - 20000, 1574.02], [NOW - 10000, 1588.48]], { now: NOW });
  assert.equal(two.ready, false); assert.equal(two.count, 2); assert.equal(changeOf(two), null, 'no "+0.92 %" from two points');
  const nine = priceSeries(null, Array.from({ length: 9 }, (_, i) => [NOW - (9 - i) * 10000, 1580 + i]), { now: NOW });
  assert.equal(nine.ready, false);
  const ten = priceSeries(null, Array.from({ length: 10 }, (_, i) => [NOW - (10 - i) * 10000, 1580 + i]), { now: NOW });
  assert.equal(ten.ready, true); assert.equal(segments(ten.points).length, 1);
  const chart = readFileSync(ex('demo-kit/chart.js'), 'utf8');
  assert.match(chart, /if \(pts\.length < min\)/); assert.match(chart, /Collecting prices/);
});

test('fault 8: the line starts on real history (the API\'s candles, with its time) and live quotes are added to it', () => {
  const c = retimed(); const live = [[NOW + 10000, 1586.2], [NOW + 20000, 1586.9]]; const now = NOW + 30000; // the page has been open for 30 s
  const s = priceSeries(c, live, { now });
  assert.equal(s.ready, true); assert.ok(s.count >= 90, `${s.count} points`);
  assert.ok(s.historyTo <= now && now - s.historyTo <= 15 * 60e3, 'the time the history reaches is known, to show it');
  assert.deepEqual(s.points.slice(-2).map((p) => p.slice(0, 2)), live);
  assert.equal(s.points.at(-2)[2], false, 'the live points join the history when it is fresh');
  // nothing invented: every value drawn is a close the API sent or a live quote
  const real = new Set([...c.candles.map((x) => x[4]), ...live.map((p) => p[1])]);
  for (const p of s.points) assert.ok(real.has(p[1]), `${p[1]} is in no source`);
  for (let i = 1; i < s.points.length; i++) assert.ok(s.points[i][0] > s.points[i - 1][0], 'in time order');
  // low and high are those of the line: the recorded candles carry a "high" of $82,355,363 from one odd trade, which must not show
  assert.equal(s.low, Math.min(...s.points.map((p) => p[1]))); assert.equal(s.high, Math.max(...s.points.map((p) => p[1])));
  assert.ok(Math.max(...c.candles.map((x) => x[2])) > 1e6 && s.high < 2000, `high ${s.high}`);
});

test('fault 8: no line across a hole: old history and a quote from now are two parts, not one rising stroke', () => {
  const c = retimed(); const old = { ...c, candles: c.candles.map((x) => [x[0] - 6 * 3600, ...x.slice(1)]) }; // the history stops 6 hours ago
  const s = priceSeries(old, [[NOW - 10000, 1700]], { now: NOW });
  assert.equal(s.points.at(-1)[2], true); const segs = segments(s.points); assert.equal(segs.at(-1).length, 1, 'the lone live point is a dot');
  // live points kept from an earlier visit: a pause of over 5 minutes breaks the line
  const visits = priceSeries(null, [...Array.from({ length: 6 }, (_, i) => [NOW - 4 * 3600e3 + i * 10000, 1570]), ...Array.from({ length: 6 }, (_, i) => [NOW - 60000 + i * 10000, 1590])], { now: NOW });
  assert.equal(segments(visits.points).length, 2);
  // older than 24 hours, not a number, zero, from the future: left out
  const junk = priceSeries({ interval: '15m', candles: [[(NOW - 30 * 3600e3) / 1000, 1, 1, 1, 1, 0], [NOW / 1000 - 1800, 5, 5, 5, NaN, 0], [NOW / 1000 - 2700, 5, 5, 5, 0, 0]] }, [[NOW + 3600e3, 9], [NOW - 5000, 'x']], { now: NOW });
  assert.equal(junk.count, 0);
});

test('fault 8 and 9: the terminal page has one chart with the price (no Live / History buttons), and no "Price impact" or quote-speed tiles', () => {
  const html = readFileSync(ex('terminal/index.html'), 'utf8'); const js = readFileSync(ex('terminal/main.js'), 'utf8'); const css = readFileSync(ex('terminal/terminal.css'), 'utf8');
  for (const id of ['r-live', 'r-hist', 's-imp', 's-q']) assert.equal(html.includes(`id="${id}"`), false, `#${id} is back`);
  assert.doesNotMatch(html, /Price impact|>Quote</); assert.doesNotMatch(js, /\$\{q\.ms\} ms/);
  assert.match(js, /candlesOf\(chain\.id, base\)/); assert.match(js, /priceSeries\(st\.candles/);
  // phones: the chart sits between the price and the trade box, at least 120 px tall
  const phone = css.match(/@media \(max-width:999px\)\{[\s\S]*?\.chartwrap\{order:(\d)[\s\S]*?\.drawer\{order:(\d)/);
  assert.ok(phone && Number(phone[1]) < Number(phone[2]), 'the chart comes before the trade box on a phone');
  const small = css.match(/@media \(max-width:700px\)\{\.chartwrap\{height:(\d+)px/); assert.ok(small && Number(small[1]) >= 120);
  for (const cap of js.match(/'[^']*line starts at 10\.'|`Last 24 h[^`]*`|`Live quotes since[^`]*`/g)) assert.ok(cap.length <= 80, `caption too long: ${cap}`);
});

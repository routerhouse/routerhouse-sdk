// Unit tests of the pure logic of <routerhouse-token>, against live answers recorded 2026-12-14 (test/fixtures, source api.routerhouse.xyz).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokenLogic as L } from '../dist/token.js';

const aero = JSON.parse(readFileSync(new URL('./fixtures/token-live-aero-base.json', import.meta.url), 'utf8'));
const deep = JSON.parse(readFileSync(new URL('./fixtures/token-live-deep-solana.json', import.meta.url), 'utf8'));

test('candles: rows become candles, oldest first, null rows dropped', () => {
  const cs = L.toCandles(aero.candles.candles);
  assert.equal(cs.length, aero.candles.candles.length);
  assert.ok(cs.every((c, i) => i === 0 || c.t > cs[i - 1].t));
  assert.equal(L.toCandles([[1, null, 1, 1, 1, 1], [2, 1, 2, 1, 2, 5]]).length, 1);
});

test('sparse: DEEP (few trades) is drawn as a stepped area, AERO (busy) as candles', () => {
  assert.equal(L.isSparse(L.toCandles(deep.candles.candles), 86400), true);
  assert.equal(L.isSparse(L.toCandles(aero.candles.candles), 86400), false);
});

test('market state: read from coverage.state when the API sends it, else from markets and candles', () => {
  assert.equal(L.marketState(aero.token, L.toCandles(aero.candles.candles)), 'read');
  assert.equal(L.marketState({ markets: [], market: null }, []), 'unread');
  assert.equal(L.marketState({ markets: [{}], coverage: { state: 'curve-not-read', launchpad: 'Virtuals Protocol' } }, [{}]), 'unread');
  assert.equal(L.marketState({ coverage: { state: 'no-market' } }, []), 'no-market');
  const t = L.unreadText({ state: 'curve-not-read', launchpad: 'Virtuals Protocol', requestUrl: 'https://docs.routerhouse.xyz/launchpad-adapters#request' }, 'unread');
  assert.equal(t.title, 'Virtuals Protocol curve is not read yet');
  assert.match(t.url, /^https:\/\/docs\.routerhouse\.xyz/);
  assert.equal(L.unreadText(undefined, 'no-market').title, 'No market found for this token');
  assert.equal(L.unreadText({ requestUrl: 'javascript:alert(1)' }, 'unread').url, null);
});

test('live trade bumps the last candle or opens a new one; an older trade is left to the API candles', () => {
  const cs = L.toCandles(aero.candles.candles); const last = cs[cs.length - 1];
  const x = { time: (last.t + 10) * 1000, priceUsd: last.h * 2, usd: 10 };
  const next = L.bump(cs, x);
  assert.equal(next.length, cs.length); assert.equal(next[next.length - 1].h, last.h * 2); assert.equal(cs[cs.length - 1].h, last.h);
  assert.equal(L.bump(cs, { time: (last.t + 2000) * 1000, priceUsd: 1, usd: 1 }).length, cs.length + 1);
  assert.equal(L.bump(cs, { time: (cs[0].t + 5) * 1000, priceUsd: 1 }).length, cs.length);
});

test('pressure and milestones come only from the trades', () => {
  const p = L.pressure(aero.trades.trades);
  assert.ok(p.n > 0 && p.buyPct >= 0 && p.buyPct <= 100 && Math.abs(p.buyUsd + p.sellUsd) > 0);
  assert.equal(L.pressure([]), null);
  const others = [{ usd: 20, side: 'buy' }, { usd: 25, side: 'buy' }, { usd: 30, side: 'sell' }];
  assert.match(L.milestones({ side: 'buy', usd: 500, venue: 'Uniswap v3', priceUsd: 1, time: 1000 }, others, [])[0], /Big buy \$500\.00 at Uniswap v3/);
  assert.deepEqual(L.milestones({ side: 'sell', usd: 500, priceUsd: 1, time: 1000 }, others, []), []);
});

test('formatting: unpriced, USD compact, short address; a null stays a dash', () => {
  assert.equal(L.price(null), 'unpriced'); assert.equal(L.price(0), 'unpriced');
  assert.equal(L.price(aero.token.price.usd), '$0.3372'); assert.equal(L.price(1453.8055), '$1,453.81');
  assert.equal(L.usd(aero.token.marketCap.usd), '$677.55M'); assert.equal(L.usd(null), '–');
  assert.equal(L.shortAddr(aero.address), '0x9401…8631');
});

test('marker groups: marks that would overlap are counted into one, the venue mix and side kept', () => {
  const g = L.groupMarkers([{ x: 10, venue: 'Uniswap v3', side: 'buy' }, { x: 20, venue: 'Uniswap v3', side: 'sell' }, { x: 100, venue: 'PancakeSwap v3', side: 'sell' }]);
  assert.equal(g.length, 2); assert.equal(g[0].items.length, 2); assert.equal(g[0].side, 'mix'); assert.equal(g[1].side, 'sell');
});

test('link page and chain ids', () => {
  assert.equal(L.linkPage(8453, aero.address), `https://app.routerhouse.xyz/t/base/${aero.address}/`);
  assert.equal(L.linkPage('solana', deep.address), `https://app.routerhouse.xyz/t/solana/${deep.address}/`);
  assert.equal(L.CHAIN_ID.base, 8453); assert.equal(L.rangeSeconds('6h'), 21600); assert.equal(L.rangeSeconds('x'), 86400);
});

test('24 h change from the candles when the API field is null; no window = null', () => {
  const now = 1_000_000;
  const cs = [{ t: now - 90000, o: 5, h: 5, l: 5, c: 5, v: 0 }, { t: now - 80000, o: 2, h: 3, l: 2, c: 3, v: 0 }, { t: now - 100, o: 3, h: 4, l: 3, c: 3.3, v: 0 }];
  assert.equal(Math.round(L.change24hFromCandles(cs, now) * 10) / 10, 65); // open 2 -> close 3.3, the 90000 s candle is outside 24 h
  assert.equal(L.change24hFromCandles([cs[2]], now), null);
});
test('fee ledger: USD from the bought amount at the live price; no price = no USD, bps still read from the amounts', () => {
  const base = { inAmount: '10000000000000000', outAmount: '43000000', outDecimals: 6, fees: [{ label: 'Router fee', amount: '15000000000000', onInput: true }, { label: 'App fee', bps: 30, amount: '30000000000000', onInput: true, to: '0x1111' }] };
  const l = L.feeLedger({ ...base, priceUsd: 0.5 });
  assert.equal(l.inputUsd, 21.5);
  assert.equal(l.lines[0].bps, 15); assert.ok(Math.abs(l.lines[0].usd - 0.03225) < 1e-9);
  assert.equal(l.lines[1].bps, 30); assert.equal(l.lines[1].to, '0x1111');
  const n = L.feeLedger({ ...base, priceUsd: null });
  assert.equal(n.inputUsd, null); assert.equal(n.lines[0].usd, null); assert.equal(n.lines[0].bps, 15);
});

test('history note: being read again or behind is said, and an API without these fields changes nothing', () => {
  assert.match(L.historyNote({ state: 'read', rereading: true, trades: 'live' }), /being read again/);
  assert.match(L.historyNote({ state: 'read', trades: 'behind' }), /not read yet/);
  for (const c of [aero.token.coverage, { state: 'read', trades: 'live' }, null, undefined]) assert.equal(L.historyNote(c), null);
  assert.equal(L.noTradesText({ state: 'read' }, 0), 'No trades read for this token yet.');
  assert.equal(L.noTradesText({ rereading: true }, 0), L.historyNote({ rereading: true }));
  assert.equal(L.noTradesText({ rereading: true }, 5), 'No trades match.', 'the filter hides them, they are not missing');
});

// RouterHouse demo kit, what the review sheet says, as plain data: the checks and their one-line state, the fee rows,
// the fees in one line, venue names for people. No DOM and no SDK import: ui.js draws it, tools/demo-review.test.mjs reads it.
import { fromUnits, fmt, pct, short, isStable, usd } from './units.js';
import { HIGH_IMPACT_BPS } from './impact.js';

/**
 * A venue's name for people, and the rest of its exact name. The API names pools of one venue apart with a note in
 * brackets ("Aerodrome Slipstream (Initial)", "(Gauges V3)"): the row shows the venue, the note stays readable beside it.
 */
export function plainVenue(name) {
  const s = String(name ?? '').trim();
  const m = s.match(/^(.*?\S)\s*\(([^()]*)\)$/);
  return m ? { name: m[1], detail: m[2].trim(), exact: s } : { name: s, detail: '', exact: s };
}

/**
 * The checks of one quote, in the API's own words. kind: ok | warn | bad | mute (not run / no reference).
 * Nothing is dropped or softened here: a refusal stays a refusal, "not run" is never counted as passed.
 */
export function checkItems(q) {
  const out = [];
  if (q.fair) {
    const k = q.fair.verdict === 'ok' ? 'ok' : q.fair.verdict === 'warn' ? 'warn' : q.fair.verdict === 'refuse' ? 'bad' : 'mute';
    out.push({ id: 'fair', kind: k, icon: k === 'ok' ? 'shield' : k === 'mute' ? 'info' : 'alert', title: k === 'ok' ? 'Fair price: within the limit' : k === 'warn' ? 'Fair price: worse than the reference' : k === 'bad' ? 'Fair price: refused' : 'Fair price: no reference', text: q.fair.text ?? '', subs: [] });
  } else {
    out.push({ id: 'fair', kind: 'mute', icon: 'info', title: 'Fair price: not checked', text: q.family === 'solana' ? 'Solana routes carry no independent price check yet. Compare the amount with a price you trust.' : 'This answer carries no independent price check.', subs: [] });
  }
  if (q.safety) {
    const s = q.safety.summary; const k = s === 'risk' ? 'bad' : s === 'caution' ? 'warn' : s === 'not-checked' ? 'mute' : 'ok';
    out.push({ id: 'token', kind: k, icon: k === 'ok' ? 'check' : k === 'mute' ? 'info' : 'alert', title: s === 'risk' ? 'Token checks: risk found' : s === 'caution' ? 'Token checks: caution' : s === 'not-checked' ? 'Token checks: not run' : s === 'reference-token' ? 'Token checks: well-known token' : 'Token checks: no red flags found', text: q.safety.text ?? '', subs: (q.safety.risks ?? []).slice(0, 3).map((r) => r.text) });
  } else if (q.family === 'solana') {
    out.push({ id: 'token', kind: 'mute', icon: 'info', title: 'Token checks: not run', text: 'The automatic token checks cover EVM chains today.', subs: [] });
  }
  if (q.stock) out.push({ id: 'stock', kind: 'warn', icon: 'alert', title: 'Stock-linked token', text: q.stock, subs: [] });
  if (q.impactBps >= HIGH_IMPACT_BPS) out.push({ id: 'impact', kind: 'bad', icon: 'alert', title: `High price impact: ${pct(q.impactBps)}`, text: 'This trade is large for the pools it goes through, so you get that much less than the market price. Try a smaller amount.', subs: [] });
  if (!q.tradable) out.push({ id: 'tradable', kind: 'bad', icon: 'lock', title: 'Not tradable right now', text: q.reason ?? 'RouterHouse builds no transaction for this route.', subs: [] });
  return out;
}

/**
 * The state of the checks in one line. `open` = the list opens by itself: whenever anything is not a pass.
 * kind: ok (all passed) | warn (something to read, or a check that did not run) | bad (a check failed).
 */
export function checkSummary(items) {
  const n = items.length; const count = (k) => items.filter((i) => i.kind === k).length;
  const passed = count('ok'), failed = count('bad'), warned = count('warn'), notRun = count('mute');
  const s = (x) => (x === 1 ? '' : 's');
  let kind = 'ok'; let text = `${passed} of ${n} check${s(n)} passed`;
  if (failed) { kind = 'bad'; text = `${failed} of ${n} check${s(n)} failed`; }
  else if (warned) { kind = 'warn'; text = `${passed} of ${n} check${s(n)} passed, ${warned} to read`; }
  else if (notRun) { kind = 'warn'; text = `${passed} of ${n} check${s(n)} passed, ${notRun} not run`; }
  return { kind, text, total: n, passed, failed, warned, notRun, open: kind !== 'ok', icon: kind === 'ok' ? 'shield' : 'alert' };
}

/**
 * The fee rows of one swap. A fee that is not charged has no row (a demo fee of nothing is not explained, it is left
 * out); `note` is the short line the review shows once Cost is open.
 */
export function feeRows(q) {
  const rows = []; const rf = q.routerFee ?? {}; const df = q.demoFee ?? {};
  if (rf.amount && rf.bps !== null && BigInt(rf.amount) > 0n) rows.push({ id: 'router', label: 'Router fee', value: `${pct(rf.bps)} · ${fmt(rf.amount, rf.token.decimals)} ${rf.token.symbol}`, note: 'To RouterHouse', amount: rf.amount, token: rf.token });
  else rows.push({ id: 'router', label: 'Router fee', value: 'None', note: rf.note ?? '', amount: null, token: null });
  if (df.kind === 'charged') rows.push({ id: 'demo', label: `Demo fee ${pct(df.bps)}`, value: `${fmt(df.amount, df.token.decimals)} ${df.token.symbol}`, note: `This demo's own fee, to RouterHouse (${short(df.to)})`, amount: df.amount, token: df.token });
  if (q.network) rows.push({ id: 'network', label: 'Network fee', value: `about ${fmt(q.network.amount, q.network.decimals)} ${q.network.symbol}`, note: 'To the chain, from your wallet', amount: q.network.amount, token: { symbol: q.network.symbol, decimals: q.network.decimals, native: true }, about: true });
  else rows.push({ id: 'network', label: 'Network fee', value: 'Shown by your wallet', note: 'To the chain, from your wallet', amount: null, token: null });
  return rows;
}

// the dollar price of a token of this quote, known only through a dollar stablecoin on one side (no other price is stated)
function usdPrice(q, t) {
  if (isStable(t)) return 1;
  const same = (a) => a.symbol === t.symbol || (t.native && a.symbol === 'W' + t.symbol) || (a.native && t.symbol === 'W' + a.symbol);
  const inN = Number(fromUnits(q.inAmount, q.tin.decimals)), outN = Number(fromUnits(q.outAmount, q.tout.decimals));
  if (!(inN > 0) || !(outN > 0)) return null;
  if (isStable(q.tout) && same(q.tin)) return outN / inN;
  if (isStable(q.tin) && same(q.tout)) return inN / outN;
  return null;
}

/**
 * Every fee of the swap in one line. In dollars when each fee can be valued through the pair's stablecoin; otherwise
 * the amounts themselves, one per token. A network fee only the wallet knows is named, never guessed.
 */
export function feeTotal(q) {
  const rows = feeRows(q).filter((r) => r.amount);
  const unknownNet = !q.network;
  const tail = unknownNet ? ' + network fee in your wallet' : '';
  if (!rows.length) return { usd: null, text: unknownNet ? 'Network fee only, shown by your wallet' : 'None' };
  const priced = rows.map((r) => { const p = usdPrice(q, r.token); return p === null ? null : Number(fromUnits(r.amount, r.token.decimals)) * p; });
  if (priced.every((v) => v !== null)) { const sum = priced.reduce((a, b) => a + b, 0); return { usd: sum, text: `about ${sum < 0.01 ? 'under $0.01' : usd(sum)}${tail}`.replace('about under', 'under') }; }
  const by = new Map();
  for (const r of rows) { const k = `${r.token.symbol}:${r.token.decimals}`; const cur = by.get(k) ?? { token: r.token, sum: 0n, about: false }; cur.sum += BigInt(r.amount); cur.about ||= Boolean(r.about); by.set(k, cur); }
  return { usd: null, text: [...by.values()].map((g) => `${g.about ? 'about ' : ''}${fmt(g.sum, g.token.decimals)} ${g.token.symbol}`).join(' + ') + tail };
}

/**
 * The venues compared, as rows. `get` is what that route pays out: for the picked route the very figure the summary
 * shows as "You get". The ranking is on the amount after each route's network fee (`vs`); that second amount is not
 * shown as another "You get" (2026-12-27: 158.8869 above and 158.8842 in the table read as two answers).
 */
export function venueRows(q, max = 8) {
  return (q.venues ?? []).slice(0, max).map((v) => ({ ...plainVenue(v.name), chosen: Boolean(v.chosen), get: fmt(v.out, q.tout.decimals), afterFee: fmt(v.net, q.tout.decimals), vs: v.chosen || v.vs === null || v.vs === undefined ? '' : pct(v.vs) }));
}

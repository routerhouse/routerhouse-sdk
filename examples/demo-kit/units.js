// RouterHouse demo kit, amounts: base units to the numbers people read. No imports, so the parts built on it
// (review-model.js, series.js) run and are tested without a browser.
export function toUnits(v, dec) {
  const s = String(v ?? '').trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const [w, f = ''] = s.split('.');
  if (f.length > dec && /[1-9]/.test(f.slice(dec))) return null;
  const n = BigInt(w || '0') * 10n ** BigInt(dec) + BigInt((f + '0'.repeat(dec)).slice(0, dec) || '0');
  return n > 0n ? n : null;
}
export function fromUnits(raw, dec) {
  const b = BigInt(raw ?? 0); const d = 10n ** BigInt(dec);
  const frac = (b % d).toString().padStart(dec, '0').replace(/0+$/, '');
  return `${b / d}${frac ? '.' + frac : ''}`;
}
/** A number people read: 4 significant decimals under 1, 2 to 4 above, thousands separators. */
export function fmt(raw, dec, max) {
  const n = Number(fromUnits(raw, dec));
  if (!Number.isFinite(n)) return '0';
  if (n === 0) return '0';
  const digits = max ?? (n >= 1000 ? 2 : n >= 1 ? 4 : n >= 0.01 ? 5 : 8);
  return n.toLocaleString('en-US', { maximumFractionDigits: digits });
}
export const pct = (bps, d = 2) => `${(Number(bps) / 100).toFixed(d)} %`;
export const short = (a) => (a && a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a ?? '');
const STABLE = new Set(['USDC', 'USDT', 'USDG', 'DAI']);
export const isStable = (t) => STABLE.has(t.symbol);
export const usd = (v) => '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: v >= 100 ? 2 : v >= 1 ? 2 : 4, minimumFractionDigits: v >= 1 ? 2 : 0 });

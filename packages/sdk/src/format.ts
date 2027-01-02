/** Small formatting helpers shared by the widget, the CLI and apps. */
export function formatUnits(v: bigint | string, decimals: number, maxFrac = 6): string {
  const x = typeof v === 'bigint' ? v : BigInt(v);
  const neg = x < 0n; const a = neg ? -x : x;
  const base = 10n ** BigInt(decimals);
  const whole = a / base; let frac = (a % base).toString().padStart(decimals, '0').slice(0, maxFrac).replace(/0+$/, '');
  return (neg ? '-' : '') + whole.toString() + (frac ? '.' + frac : '');
}

export function parseUnits(s: string, decimals: number): bigint {
  const t = s.trim();
  if (!/^\d*(\.\d*)?$/.test(t) || t === '' || t === '.') throw new Error(`Not an amount: "${s}"`);
  const [w, f = ''] = t.split('.');
  if (f.length > decimals) throw new Error(`Too many decimals (max ${decimals})`);
  return BigInt(w || '0') * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0');
}

export function bps(n: number | null | undefined): string {
  return n === null || n === undefined ? 'n/a' : `${(n / 100).toFixed(2)}%`;
}

/** The lines of a quote or order that say a token is a tokenised stock: who issues it and where it is not offered, in the
 *  API's own words (`notes`). Show them before the person confirms. Empty when neither token is one. */
export function stockNotes(q: { notes?: string[] | null }): string[] {
  return (q.notes ?? []).filter((n) => / (is a tokenised|follows a) stock/.test(n));
}

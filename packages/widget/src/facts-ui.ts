// The coin facts card and its figures (loaded when a card is first drawn: the token box and any swap box with facts off never pay for it).
import { THIN_USD, type CoinFacts } from './facts.js';

/** $ figures: compact for big numbers ($1.2M, $10K), 4 significant digits for small prices ($0.00001234). */
export function usd(x: number | null | undefined, { compact = false } = {}): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '';
  if (compact && Math.abs(x) >= 1000) {
    const u: Array<[number, string]> = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    for (const [v, s] of u) if (Math.abs(x) >= v) { const n = x / v; return '$' + (n >= 100 ? n.toFixed(0) : n.toFixed(2).replace(/\.?0+$/, '')) + s; }
  }
  if (compact && Math.abs(x) >= 100) return '$' + Math.round(x).toLocaleString('en-US');
  if (Math.abs(x) >= 1) return '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (x === 0) return '$0';
  return '$' + Number(x.toPrecision(4)).toLocaleString('en-US', { maximumSignificantDigits: 4, maximumFractionDigits: 20 });
}

export function pct(x: number | null): string {
  if (x === null || !Number.isFinite(x)) return '';
  return (x > 0 ? '+' : '') + x.toFixed(2) + '%';
}

const SVGNS = 'http://www.w3.org/2000/svg';
/** A small price line (no axis): the points scaled into a 120 x 32 box. Two points at least, else null. */
export function sparkline(points: Array<[number, number]>, up: boolean | null): SVGElement | null {
  const ps = points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (ps.length < 2) return null;
  const W = 120; const H = 32; const pad = 2;
  const t0 = ps[0][0]; const t1 = ps[ps.length - 1][0];
  let lo = Infinity; let hi = -Infinity;
  for (const p of ps) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
  const sx = (t: number) => (t1 === t0 ? 0 : ((t - t0) / (t1 - t0)) * W);
  const sy = (v: number) => (hi === lo ? H / 2 : pad + (1 - (v - lo) / (hi - lo)) * (H - 2 * pad));
  const d = ps.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join(' ');
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'spark' + (up === null ? '' : up ? ' up' : ' down'));
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Price over the last 24 hours');
  const path = document.createElementNS(SVGNS, 'path');
  path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.5'); path.setAttribute('vector-effect', 'non-scaling-stroke'); path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

/** The share link: RouterHouse's card page (Open Graph tags for chat apps) that opens the hosted swap page. */
export function shareUrl(baseUrl: string, chainId: number, address: string, lock: string): string {
  return `${baseUrl.replace(/\/$/, '')}/s/swap?chain=${chainId}&buy=${address}&lock=${lock === 'pair' ? 'pair' : 'buy'}`;
}

type El = <K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, unknown>, ...kids: Array<Node | string | null>) => HTMLElementTagNameMap[K];

/** The facts card. `share` returns a promise that resolves to a short status text ("Link copied"). */
export function factsCard(el: El, f: CoinFacts, opts: { share?: () => Promise<string> } = {}): HTMLElement {
  const sym = f.symbol ?? 'Token';
  const ch = f.change24hPct;
  const logo = f.logo ? el('img', { src: f.logo, alt: '', width: 28, height: 28, class: 'clogo', decoding: 'async', referrerPolicy: 'no-referrer' }) : el('span', { class: 'clogo none', 'aria-hidden': 'true' });
  if (logo instanceof HTMLImageElement) logo.addEventListener('error', () => logo.replaceWith(el('span', { class: 'clogo none', 'aria-hidden': 'true' })), { once: true });
  const head = el('div', { class: 'chead' }, logo,
    el('div', { class: 'cname' }, el('strong', {}, '$' + sym), f.name ? el('span', { class: 'muted' }, f.name) : null),
    el('div', { class: 'cprice' }, el('strong', { 'data-fact': 'price' }, f.unpriced ? 'Unpriced' : usd(f.priceUsd)),
      ch === null ? null : el('span', { class: 'chg ' + (ch >= 0 ? 'up' : 'down'), 'data-fact': 'change' }, pct(ch) + ' 24h')));
  const spark = sparkline(f.chart?.points ?? [], ch === null ? null : ch >= 0);
  const row = (a: string, b: Node | string, key: string) => el('div', { class: 'crow', 'data-fact': key }, el('span', { class: 'muted' }, a), typeof b === 'string' ? el('span', {}, b) : b);
  const liq = f.liquidity
    ? el('span', {}, usd(f.liquidity.usd, { compact: true }), f.liquidity.thin ? el('span', { class: 'chip warn', title: `Under $${THIN_USD} in the pool: small trades move the price a lot.` }, 'Thin') : null)
    : el('span', { class: 'muted' }, 'not read');
  const rows = el('div', { class: 'crows' },
    row('Market cap', f.marketCapUsd === null ? el('span', { class: 'muted' }, f.unpriced ? 'unpriced' : 'not read') : usd(f.marketCapUsd, { compact: true }), 'mcap'),
    row('Liquidity', liq, 'liquidity'));
  const chips = el('div', { class: 'cchips' });
  if (f.curve?.onCurve) chips.append(el('span', { class: 'chip on', 'data-fact': 'curve', title: f.curve.text ?? '' }, 'On curve' + (f.curve.venue ? ' · ' + f.curve.venue : '')));
  if (f.testToken) chips.append(el('span', { class: 'chip bad', 'data-fact': 'test', title: f.testToken }, 'Test token'));
  const status = el('span', { class: 'muted', role: 'status' });
  if (opts.share) chips.append(el('button', { type: 'button', class: 'share', 'data-fact': 'share', onclick: async () => { status.textContent = await opts.share!(); } }, 'Share'), status);
  const card = el('div', { class: 'coin', part: 'coin', 'data-coin': f.address },
    head,
    spark ? el('div', { class: 'cspark', title: f.chart.text }, spark) : el('div', { class: 'cspark empty muted' }, 'No price history yet'),
    rows, chips.childNodes.length ? chips : null);
  return card;
}

export const FACTS_CSS = `
.coin { display: grid; gap: 8px; background: var(--rh-surface-2); border: 1px solid var(--rh-line); border-radius: var(--rh-r); padding: 12px; }
.chead { display: flex; align-items: center; gap: 8px; min-width: 0; }
.clogo { width: 28px; height: 28px; border-radius: 50%; flex: none; background: var(--rh-line); }
.cname { display: grid; min-width: 0; flex: 1; line-height: 18px; }
.cname span { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cprice { display: grid; justify-items: end; font-family: var(--rh-mono); line-height: 18px; }
.chg { font-size: 12px; }
.chg.up, .spark.up { color: var(--rh-up); }
.chg.down, .spark.down { color: var(--rh-down); }
.spark { color: var(--rh-accent-text); display: block; width: 100%; height: 32px; }
.cspark.empty { font-size: 12px; height: 32px; display: flex; align-items: center; }
.crows { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px; line-height: 16px; }
.crow { display: grid; gap: 2px; }
.crow > span:last-child { font-family: var(--rh-mono); display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.cchips { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; font-size: 12px; }
.chip { font-size: 11px; line-height: 16px; padding: 0 6px; border-radius: 999px; border: 1px solid var(--rh-line-2); font-family: var(--rh-text, system-ui, sans-serif); }
.chip.warn { border-color: var(--rh-warn); color: var(--rh-warn); }
.chip.bad { border-color: var(--rh-down); color: var(--rh-down); }
.chip.on { border-color: var(--rh-accent); color: var(--rh-accent-text); }
.share { height: 28px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--rh-line); background: var(--rh-surface); cursor: pointer; font-size: 12px; }
@media (pointer: coarse) { .share { height: 44px; padding: 0 16px; } }
.lock { font-size: 12px; color: var(--rh-muted); display: inline-flex; align-items: center; gap: 4px; }
.tok-locked { display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 10px; border: 1px dashed var(--rh-line-2); border-radius: 8px; font-weight: 600; white-space: nowrap; }
.tok-locked img { width: 20px; height: 20px; border-radius: 50%; }
.fee { font-size: 12px; line-height: 16px; color: var(--rh-muted); display: flex; justify-content: space-between; gap: 8px; }
`;

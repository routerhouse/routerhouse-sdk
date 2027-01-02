// <routerhouse-route>: shows a /v1/quote answer: the chosen route as split arcs (one per leg, thickness by share), the
// venue comparison with logos, the router fee line, the fair-price verdict and the safety checks in the API's words.
// Set `.quote` (a Quote object); `out-decimals` and `out-symbol` format the output amounts (defaults 18 / no symbol).
import { formatUnits, bps, stockNotes, type Quote } from '@routerhouse/sdk';
import { Base, el, logo, paint, svg } from './dom.js';
import { routeArcs } from './logic.js';
import { venueIconUrl } from '../token-icons.js';

const CSS = `
.arcs { width: 100%; height: auto; display: block; color: var(--rh-accent-text); }
.arcs .lbl { fill: var(--rh-ink-2); font-family: var(--rh-mono); font-size: 11px; }
.arcs .end { fill: var(--rh-surface-2); stroke: var(--rh-line-2); }
.venues { display: grid; gap: 2px; font-size: 12px; line-height: 16px; }
.vh { display: flex; justify-content: space-between; gap: 8px; padding: 0 8px 4px; color: var(--rh-muted); }
.rank { margin: 4px 8px 0; color: var(--rh-muted); }
.v { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 8px; min-height: 32px; padding: 4px 8px; border-radius: 8px; }
.v.on { background: var(--rh-surface-2); }
.v .n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.v .a, .v .d { font-family: var(--rh-mono); text-align: right; }
.facts { display: grid; gap: 4px; font-size: 12px; line-height: 16px; color: var(--rh-ink-2); }
.row { display: flex; justify-content: space-between; gap: 8px; }
.row span:last-child { font-family: var(--rh-mono); text-align: right; }
.empty { font-size: 13px; color: var(--rh-muted); }
`;

export class RouterHouseRouteElement extends Base {
  static observedAttributes = ['out-decimals', 'out-symbol', 'max-venues', 'theme', 'accent'];
  private root!: ShadowRoot;
  private _quote: Quote | null = null;
  private ready = false;

  constructor() { super(); this.root = this.attachShadow({ mode: 'open' }); }
  get quote(): Quote | null { return this._quote; }
  set quote(q: Quote | null) { this._quote = q ?? null; if (this.ready) this.render(); }
  connectedCallback() { this.ready = true; this.render(); }
  attributeChangedCallback(name: string) { if (this.ready && name !== 'theme' && name !== 'accent') this.render(); }

  private render() {
    const q = this._quote;
    if (!q) { paint(this.root, CSS, el('div', { class: 'box', part: 'box' }, el('div', { class: 'empty', role: 'status' }, 'No route yet. Enter an amount to compare venues.'))); return; }
    const dec = Number(this.getAttribute('out-decimals') ?? 18);
    const sym = this.getAttribute('out-symbol') ?? '';
    const amt = (v: string) => { try { return formatUnits(v, Number.isInteger(dec) && dec >= 0 && dec <= 36 ? dec : 18, 6) + (sym ? ` ${sym}` : ''); } catch { return v; } };
    const maxV = Math.max(1, Number(this.getAttribute('max-venues') ?? 5) || 5);
    const names = new Map(q.venues.map((v) => [v.venue, v.name]));

    // Split arcs: built node by node (createElementNS), labels via text nodes.
    const W = 320, H = q.route.legs.length > 1 ? 112 : 64;
    const arcs = routeArcs(q.route.legs, W, H);
    const pic = svg('svg', { class: 'arcs', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': arcs.length > 1 ? `Split across ${arcs.length} venues` : `One route via ${names.get(q.route.venue) ?? q.route.venue}` });
    for (const a of arcs) {
      pic.append(svg('path', { d: a.d, fill: 'none', stroke: 'currentColor', 'stroke-width': a.width, 'stroke-linecap': 'round', opacity: 0.9 }));
      pic.append(svg('text', { x: W / 2, y: a.labelY, 'text-anchor': 'middle', class: 'lbl' }, `${(a.shareBps / 100).toFixed(a.shareBps % 100 ? 1 : 0)}% ${names.get(a.venue) ?? a.venue}`));
    }
    pic.append(svg('circle', { cx: 16, cy: H / 2, r: 6, class: 'end' }), svg('circle', { cx: W - 16, cy: H / 2, r: 6, class: 'end' }));

    // The router ranks on netOutAmount (amount out minus that route's network fee); the list is sorted and labelled on
    // that figure, so a venue with a higher raw amount can sit below the pick and the page says why.
    const net = (v: { outAmount: string; netOutAmount?: string | null }) => { try { return BigInt(v.netOutAmount ?? v.outAmount); } catch { return 0n; } };
    const sorted = [...q.venues].sort((a, b) => (net(b) > net(a) ? 1 : net(b) < net(a) ? -1 : 0));
    const venues = el('div', { class: 'venues', role: 'table', 'aria-label': 'Venues compared, after network fee' },
      el('div', { class: 'vh', role: 'row' }, el('span', { role: 'columnheader' }, `${q.venues.length} route${q.venues.length === 1 ? '' : 's'} compared`), el('span', { role: 'columnheader' }, 'after network fee')),
      ...sorted.slice(0, maxV).map((v) => el('div', { class: 'v' + (v.chosen ? ' on' : ''), role: 'row', 'data-venue': v.venue },
        logo(venueIconUrl(q.chainId, v.venue) ?? venueIconUrl(q.chainId, v.name), 20),
        el('span', { class: 'n', role: 'cell' }, v.name),
        el('span', { class: 'a', role: 'cell' }, amt(String(net(v)))),
        el('span', { class: 'd muted', role: 'cell' }, v.chosen ? 'route' : v.vsChosenBps === null ? '' : `${(v.vsChosenBps / 100).toFixed(2)}%`))));

    const rank = (q as { ranking?: { text?: string } }).ranking?.text;
    if (rank) venues.append(el('p', { class: 'rank', 'data-fact': 'ranking' }, rank));
    const row = (a: string, b: string, key: string) => el('div', { class: 'row', 'data-fact': key }, el('span', {}, a), el('span', {}, b));
    const facts = el('div', { class: 'facts' },
      row('You get (about)', amt(q.outAmount), 'out'),
      row('At least', amt(q.minOutAmount), 'min'),
      row('Router fee', q.routerFee.bps === 0 ? 'none (Gully Core pools)' : q.routerFee.bps === null ? 'not read' : bps(q.routerFee.bps), 'fee'));
    if (q.priceImpactBps !== null && q.priceImpactBps !== undefined) facts.append(row('Price impact', bps(q.priceImpactBps), 'impact'));
    const fp = q.fairPrice;
    for (const n of stockNotes(q)) facts.append(el('div', { class: 'check warn', 'data-check': 'stock' }, n));
    if (fp) facts.append(el('div', { class: 'check ' + (fp.verdict === 'refuse' ? 'bad' : fp.verdict === 'warn' ? 'warn' : ''), 'data-check': 'fair-price' },
      el('strong', {}, fp.verdict === 'ok' ? 'Fair price' : fp.verdict === 'warn' ? 'Price warning' : fp.verdict === 'refuse' ? 'Price refused' : 'No reference price'), fp.text));
    const sf = q.safety;
    if (sf) {
      facts.append(el('div', { class: 'check ' + (sf.summary === 'risk' ? 'bad' : sf.summary === 'caution' ? 'warn' : ''), 'data-check': 'safety' }, el('strong', {}, 'Checks'), sf.summaryText));
      for (const r of (sf.risks ?? []).slice(0, 4)) facts.append(el('div', { class: 'check ' + (r.level === 'risk' ? 'bad' : r.level === 'caution' ? 'warn' : ''), 'data-check': 'risk' }, r.text));
    }
    if (q.tradable === false) facts.append(el('div', { class: 'check bad', 'data-check': 'not-tradable' }, el('strong', {}, 'Not tradable'), q.tradableReason ?? 'No transaction is built for this route.'));
    paint(this.root, CSS, el('div', { class: 'box', part: 'box' }, pic, venues, facts));
  }
}

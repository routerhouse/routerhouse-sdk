// <routerhouse-token chain="base" token="0x..">: a live chart and our swap box in one tag. It never signs: the swap box is
// <routerhouse-swap>, which sends every transaction to the visitor's own wallet. Only chain + token are required.
// DOM calls and textContent only (no innerHTML with network data); styles are a constructed stylesheet (strict-CSP friendly).
import { RouterHouse, RouterHouseError } from '@routerhouse/sdk';
import { defineRouterHouseSwap } from '../element.js';
import { routerHouseChainMark, routerHouseVenueMark } from '../marks.js';
import { TOKEN_CSS } from './css.js';
import { h, icon, info, ICONS, type Kid } from './dom.js';
import { unreadText, historyNote, noTradesText, toCandles, bump, isSparse, marketState, pressure, milestones, usd, price, shortAddr, groupMarkers, rangeSeconds, linkPage, CHAIN_ID, change24hFromCandles, feeLedger, fmtUnits, type Candle, type Trade, type Safety } from './logic.js';
import type { ChartHandle } from './chart.js';
import type { ProHandle } from './pro.js';

const venueImg = (v: string | null | undefined): HTMLElement => { const u = v ? routerHouseVenueMark(v) : null; return u ? h('img', { src: u, alt: '', width: 16, height: 16, referrerpolicy: 'no-referrer' }) : h('span', { class: 'dot' }); };
const pt = (ms: number, sec = false) => new Date(ms).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) });

let sheetCache: CSSStyleSheet | null | undefined;
function sheet(): CSSStyleSheet | null {
  if (sheetCache !== undefined) return sheetCache;
  try { const s = new CSSStyleSheet(); s.replaceSync(TOKEN_CSS); sheetCache = 'adoptedStyleSheets' in Document.prototype ? s : null; } catch { sheetCache = null; }
  return sheetCache;
}

const Base: typeof HTMLElement = typeof HTMLElement !== 'undefined' ? HTMLElement : (class {} as unknown as typeof HTMLElement);
type TokenAnswer = { chainId?: number | string; address?: string; symbol?: string | null; name?: string | null; decimals?: number | null; logo?: string | null; price?: { usd?: number; text?: string } | null; marketCap?: { usd?: number; text?: string } | null; liquidity?: { usd?: number; thin?: boolean; text?: string } | null; volume24h?: { usd?: number; trades?: number; text?: string } | null; change24hPct?: number | null; holders?: { count?: number } | null; market?: { venue?: string } | null; markets?: Market[]; curve?: { onCurve?: boolean; venue?: string | null; progressPct?: number | null; text?: string | null }; notes?: string[]; coverage?: Record<string, unknown> };
const STAT_FEATURES = 'mcap liquidity volume24h holders';
/** Starting sell side per chain (native coin, an amount to quote at once): the visitor changes it. */
const DEFAULT_SELL: Record<string, [string, string]> = { '8453': ['ETH', '0.01'], '4663': ['ETH', '0.01'], '56': ['BNB', '0.05'] };
type Market = { kind?: string; venue?: string; pool?: string; quote?: { symbol?: string }; routed?: boolean; trades24h?: number; volume24hUsd?: number };
type Chain = import('@routerhouse/sdk').LaunchpadChain;

export class RouterHouseTokenElement extends Base {
  static observedAttributes = ['chain', 'token', 'layout', 'theme', 'accent', 'range', 'trades', 'markers', 'sell', 'amount', 'fee-bps', 'fee-recipient', 'fee-recipient-solana', 'referral', 'referral-solana', 'solana-rpc', 'api-key', 'base-url', 'swap', 'logos', 'fit'];
  private root: ShadowRoot;
  private client!: RouterHouse;
  private box!: HTMLElement;
  private tokenA: TokenAnswer | null = null;
  private candles: Candle[] = [];
  private tradesA: Trade[] = [];
  private safety: Safety | null = null;
  private state: 'loading' | 'ok' | 'unknown' | 'down' | 'unread' = 'loading';
  private seen = new Set<string>();
  private fresh: Trade | null = null;
  private chart: ChartHandle | null = null;
  private pro: ProHandle | null = null;
  private t1: ReturnType<typeof setInterval> | undefined;
  private t2: ReturnType<typeof setInterval> | undefined;
  private range = '24h';
  private filter: 'all' | 'buy' | 'sell' | 'big' = 'all';
  private lastPrice = 0;
  private ac = new AbortController();
  private liveAt = 0;
  private ms: 'read' | 'unread' | 'no-market' = 'read';
  private quoteText = '';
  private lastQuote: { inAmount: string; outAmount: string; fees: Array<{ label: string; amount?: string; bps?: number | null; onInput: boolean; to?: string }> } | null = null;

  constructor() { super(); this.root = this.attachShadow({ mode: 'open' }); }

  get chainKey(): Chain | null { return (CHAIN_ID[(this.getAttribute('chain') ?? 'base').toLowerCase()] as Chain | undefined) ?? null; }
  get address(): string { return (this.getAttribute('token') ?? '').trim(); }
  /** layout="auto": the box's OWN width decides (>= 1100 px two columns, else the card; at 720+ the buy box opens by itself). */
  private autoL: 'card' | 'terminal' = 'card'; private ro: ResizeObserver | null = null; private wide = false;
  private measure(): boolean {
    const w = this.getBoundingClientRect().width; const l = w >= 1100 ? 'terminal' : 'card'; const wide = w >= 720;
    const changed = l !== this.autoL || wide !== this.wide; this.autoL = l; this.wide = wide; this.setAttribute('data-l', this.getAttribute('layout') === 'auto' ? l : (this.getAttribute('layout') ?? 'card')); return changed;
  }
  get layout(): 'card' | 'terminal' | 'chart' | 'swap' { const l = this.getAttribute('layout'); if (l === 'auto') return this.autoL; return l === 'terminal' || l === 'chart' || l === 'swap' ? l : 'card'; }
  private get reduced(): boolean { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; }

  private on = false;
  connectedCallback() {
    if (this.on) return; this.on = true;
    if (this.getAttribute('layout') === 'auto' || this.hasAttribute('fit')) {
      this.measure();
      if (typeof ResizeObserver !== 'undefined' && !this.ro) { this.ro = new ResizeObserver(() => { if (this.getAttribute('layout') === 'auto' && this.measure() && this.box && this.state === 'ok') this.paint(); }); this.ro.observe(this); }
    }
    this.range = this.getAttribute('range') ?? (this.layout !== 'terminal' && this.getBoundingClientRect().width < 480 ? '12h' : '24h');
    this.connect();
    this.state = 'loading';
    this.paint();
    void this.load();
  }
  private connect() { this.client = new RouterHouse({ apiKey: this.getAttribute('api-key') ?? undefined, baseUrl: this.getAttribute('base-url') ?? undefined }); this.ac = new AbortController(); }
  disconnectedCallback() { queueMicrotask(() => { if (!this.isConnected && this.on) this.end(); }); } // moved on the page: nothing starts again
  private end() { this.on = false; this.ro?.disconnect(); this.ro = null; this.ac.abort(); clearInterval(this.t1); clearInterval(this.t2); this.chart?.destroy(); this.chart = null; this.pro?.destroy(); this.pro = null; }
  attributeChangedCallback(name: string) {
    if (!this.isConnected || !this.box) return;
    if (name === 'chain' || name === 'token') { this.end(); this.connectedCallback(); return; }
    if (name === 'api-key' || name === 'base-url') { this.ac.abort(); clearInterval(this.t1); clearInterval(this.t2); this.connect(); if (this.state === 'ok' || this.state === 'unread') this.feed(); else this.state = 'loading'; void this.load(); return; } // the same coin: what is on the screen stays until the new answer is here
    if (name === 'range') this.range = this.getAttribute('range') ?? '24h';
    this.paint();
  }

  // ---------- data ----------
  private valid(): boolean { const k = this.chainKey; if (k === null) return false; return k === 'solana' ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(this.address) : /^0x[0-9a-fA-F]{40}$/.test(this.address); }
  private async load() {
    if (!this.valid()) { this.state = 'unknown'; this.paint(); return; }
    const chain = this.chainKey as Chain; const signal = this.ac.signal;
    try {
      const [tk, cs, tr, pv] = await Promise.all([
        this.client.launchpadToken(chain, this.address, signal),
        this.client.launchpadCandles(chain, this.address, { interval: '15m', limit: 96, signal }).catch(() => null),
        this.client.launchpadTrades(chain, this.address, { limit: 30, signal }).catch(() => null),
        this.pausedVenueNames(signal)]);
      this.paused = pv;
      this.tokenA = tk as TokenAnswer; this.candles = toCandles(cs?.candles);
      this.tradesA = (tr?.trades ?? []) as Trade[]; this.tradesA.forEach((x) => x.id && this.seen.add(x.id));
      this.ms = marketState(this.tokenA as never, this.candles); this.state = this.ms === 'read' ? 'ok' : 'unread'; this.liveAt = Date.now();
      this.paint();
      this.dispatchEvent(new CustomEvent('routerhouse:token', { detail: this.tokenA, bubbles: true, composed: true }));
      void this.loadSafety();
      this.poll();
    } catch (e) {
      if (signal.aborted) return;
      if (this.tokenA && (this.state === 'ok' || this.state === 'unread')) { this.poll(); return; } // keep the last answer, ask again
      this.state = e instanceof RouterHouseError && (e.status === 404 || e.code === 'TOKEN_NOT_FOUND') ? 'unknown' : 'down'; this.paint();
    }
  }
  /** Venues the router has paused, from the live /v1/chains/<id>/venues (never a list kept here): their pools are not offered in Markets. */
  private paused = new Set<string>();
  private async pausedVenueNames(signal: AbortSignal): Promise<Set<string>> {
    const id = this.chainKey === null ? null : CHAIN_ID[String(this.chainKey)]; if (typeof id !== 'number') return new Set();
    try {
      const key = this.getAttribute('api-key');
      const ask = () => fetch(`${this.client.baseUrl}/v1/chains/${id}/venues`, { headers: { accept: 'application/json', ...(key ? { 'x-api-key': key } : {}) }, signal });
      let r = await ask(); if (r.status === 429) { await new Promise((z) => setTimeout(z, 1200)); r = await ask(); }
      const j = r.ok ? ((await r.json()) as { venues?: Array<{ name?: string; paused?: boolean }> }) : null;
      return new Set((j?.venues ?? []).filter((v) => v.paused === true && v.name).map((v) => (v.name as string).toLowerCase()));
    } catch { return new Set(); }
  }
  private async loadSafety() {
    try {
      const key = this.getAttribute('api-key');
      const r = await fetch(`${this.client.baseUrl}/v1/safety/${this.chainKey}/${this.address}`, { headers: { accept: 'application/json', ...(key ? { 'x-api-key': key } : {}) }, signal: this.ac.signal });
      if (r.ok) { this.safety = (await r.json()) as Safety; this.paintSafety(); }
    } catch (e) { console.warn('routerhouse-token: safety line not drawn', e); }
  }
  private async pollTrades() {
    try {
      const tr = await this.client.launchpadTrades(this.chainKey as Chain, this.address, { limit: 30, signal: this.ac.signal });
      const list = (tr.trades ?? []) as Trade[]; const fresh = list.filter((x) => x.id && !this.seen.has(x.id)).reverse();
      list.forEach((x) => x.id && this.seen.add(x.id)); this.tradesA = list; this.liveAt = Date.now();
      for (const x of fresh) { this.fresh = x; this.candles = bump(this.candles, x); const lc = this.candles[this.candles.length - 1]; if (lc) this.chart?.update(lc); this.pro?.onTrade(x); this.announce(x); this.dispatchEvent(new CustomEvent('routerhouse:trade', { detail: x, bubbles: true, composed: true })); }
      this.paintLive(fresh.length > 0);
    } catch { this.paintLive(false); }
  }
  private poll() {
    this.t1 = setInterval(() => { if (!document.hidden) void this.pollTrades(); }, 8000);
    this.t2 = setInterval(() => { if (!document.hidden) void this.pollSlow(); }, 30000);
  }
  private async pollSlow() {
    try {
      const [tk, cs] = await Promise.all([this.client.launchpadToken(this.chainKey as Chain, this.address, this.ac.signal), this.client.launchpadCandles(this.chainKey as Chain, this.address, { interval: '15m', limit: 96, signal: this.ac.signal })]);
      this.tokenA = tk as TokenAnswer; this.candles = toCandles(cs.candles);
      if (this.pro) this.paintHead(); else this.paint(); // the pro chart keeps its zoom and drawings: only the header moves
    } catch { /* keep the last answer */ }
  }
  private announce(x: Trade) {
    if (this.reduced) return;
    const box = this.box.querySelector('.toasts'); if (!box) return;
    const add = (text: string, m = false) => { const t = h('div', { class: 'toast' + (m ? ' m' : ''), role: 'status' }, venueImg(x.venue), h('span', {}, text)); box.append(t); setTimeout(() => t.remove(), 2600); };
    add(`${x.side === 'buy' ? 'Buy' : 'Sell'} ${x.usd ? usd(x.usd) : ''}${x.venue ? ' at ' + x.venue : ''}`);
    if (!historyNote(this.tokenA?.coverage)) for (const m of milestones(x, this.tradesA, this.candles)) add(m, true); // no "New high" over a history with holes
  }

  // ---------- paint ----------
  private ensureRoot() {
    if (this.box) return;
    this.box = h('div', { class: 'box', part: 'box', 'data-feature': 'theme' });
    if (sheet()) { this.root.adoptedStyleSheets = [sheet()!]; this.root.replaceChildren(this.box); }
    else { const s = document.createElement('style'); s.textContent = TOKEN_CSS; this.root.replaceChildren(s, this.box); }
  }
  private paint() {
    this.ensureRoot(); const typing = this.buy?.sw.shadowRoot?.activeElement as HTMLElement | null | undefined;
    const turned = new Map(Array.from(this.box.querySelectorAll('details')).filter((d) => d.dataset.first !== String(d.open)).map((d) => [d.className + (d.dataset.feature ?? ''), d.open])); // what the visitor opened or closed
    const st = this.state; const kids: Kid[] = [h('div', { class: 'toasts', 'aria-live': 'polite', 'data-feature': 'toasts milestones' })];
    if (st === 'loading') kids.push(h('div', { class: 'skeleton', 'aria-label': 'Loading', role: 'status', 'data-feature': 'loading' }), this.by());
    else if (st === 'unknown') kids.push(this.stateBox('Token not found', 'Check the chain and address.'), this.by());
    else if (st === 'down') kids.push(this.stateBox('The data is not reachable right now', 'Retry in a moment.', () => { this.state = 'loading'; this.paint(); void this.load(); }), this.by());
    else kids.push(...this.body());
    this.chart?.destroy(); this.chart = null; this.pro?.destroy(); this.pro = null;
    this.box.replaceChildren(...(kids.filter(Boolean) as Node[]));
    for (const d of Array.from(this.box.querySelectorAll('details'))) { d.dataset.first = String(d.open); const o = turned.get(d.className + (d.dataset.feature ?? '')); if (o !== undefined) d.open = o; }
    if (typing?.isConnected) typing.focus({ preventScroll: true });
    this.box.dataset.state = st;
    if (st === 'ok') void (this.layout === 'terminal' ? this.mountPro(false) : this.mountChart());
    this.paintSafety();
  }
  private stateBox(title: string, text: string, retry?: () => void): HTMLElement {
    return h('div', { class: 'state', role: 'status', 'data-feature': 'errors empty-anim' }, icon(ICONS.ghost, 64), h('strong', {}, title), h('span', { class: 'small' }, text), retry ? h('button', { class: 'btn', type: 'button', onclick: retry }, 'Try again') : null);
  }
  private by(): HTMLElement { return h('div', { class: 'by', 'data-feature': 'attribution' }, 'Routed by ', h('a', { href: 'https://routerhouse.xyz/', target: '_blank', rel: 'noopener noreferrer' }, 'RouterHouse'), h('div', { class: 'sp' }), 'Chart: ', this.layout === 'terminal' ? h('a', { href: 'https://github.com/klinecharts/KLineChart', target: '_blank', rel: 'noopener noreferrer' }, 'KLineChart') : h('a', { href: 'https://www.tradingview.com/lightweight-charts/', target: '_blank', rel: 'noopener noreferrer' }, 'Lightweight Charts')); }
  private header(inline?: HTMLElement): HTMLElement {
    const t = this.tokenA!; const ch = t.change24hPct ?? (historyNote(t.coverage) ? null : change24hFromCandles(this.candles)); const p = t.price?.usd ?? null;
    const logo = t.logo && this.getAttribute('logos') !== 'off' && /^https:\/\//.test(t.logo) ? h('img', { class: 'logo', src: t.logo, alt: '', referrerpolicy: 'no-referrer' }) : h('div', { class: 'logo kit' });
    (logo as HTMLImageElement).onerror = () => logo.replaceWith(h('div', { class: 'logo kit' }));
    const cm = this.chainKey === null ? null : routerHouseChainMark(this.chainKey);
    const test = (t.notes ?? []).some((n) => /^Test token/.test(n));
    const old = this.lastPrice; this.lastPrice = p ?? 0;
    const pxEl = h('div', { class: 'px', 'data-feature': 'price-roll', 'aria-label': 'Price' }, price(p));
    if (old && p && old !== p && !this.reduced) { pxEl.classList.add(p > old ? 'tick-up' : 'tick-down'); setTimeout(() => pxEl.classList.remove('tick-up', 'tick-down'), 700); }
    return h('div', {}, h('div', { class: 'head' },
      h('div', { class: 'logos', 'data-feature': 'header-marks' }, logo, cm ? h('img', { class: 'chainmk', src: cm, alt: '', referrerpolicy: 'no-referrer' }) : null),
      h('div', { style: 'min-width:0' }, h('div', { class: 'sym' }, t.symbol ?? shortAddr(this.address), ' ', h('span', { class: 'nm' }, t.name && t.name !== t.symbol ? t.name : ''), test ? h('span', { class: 'chip warn', 'data-feature': 'test-token' }, 'Test token') : null),
        h('div', { class: 'row small muted' }, h('span', { class: 'mono' }, shortAddr(this.address)), h('button', { class: 'ibtn', type: 'button', 'aria-label': 'Copy address', 'data-feature': 'copy-address', onclick: () => void navigator.clipboard?.writeText(this.address) }, icon(ICONS.copy, 14)))),
      inline ?? null, h('div', { class: 'sp' }), h('div', {}, pxEl, ch == null ? null : h('div', { class: 'small mono ' + (ch >= 0 ? 'up' : 'down'), 'data-feature': 'change24h', style: 'text-align:right' }, `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}% 24 h`, info(t.price?.text)))));
  }
  private stats(): HTMLElement {
    const t = this.tokenA!; const dl = h('dl', { class: 'stats' });
    const add = (k: string, v: string, feat: string, tip?: string) => dl.append(h('div', { 'data-feature': feat }, h('dt', {}, k), h('dd', {}, v, info(tip))));
    add('Market cap', usd(t.marketCap?.usd), 'mcap', t.marketCap?.text);
    add('Liquidity', usd(t.liquidity?.usd) + (t.liquidity?.thin ? ' (thin)' : ''), 'liquidity', t.liquidity?.text);
    add('24 h vol.', usd(t.volume24h?.usd), 'volume24h', t.volume24h?.text);
    if (t.holders?.count != null) add('Holders', t.holders.count.toLocaleString('en-US'), 'holders'); // hidden when the API does not read them
    return dl;
  }
  private live(): HTMLElement {
    if (this.tokenA?.coverage?.trades === 'behind') return h('span', { class: 'chip warn', 'data-live': '', 'data-feature': 'live-poll' }, 'Trades behind');
    const age = Math.round((Date.now() - this.liveAt) / 1000);
    return h('span', { class: 'chip ok', 'data-live': '', 'data-feature': 'live-poll' }, h('span', { class: 'dot' }), `Live · ${age < 5 ? 'now' : age + ' s ago'}`);
  }
  private paintHead() { const px = this.box.querySelector('.px'); const p = this.tradesA[0]?.priceUsd; if (px && p) { px.firstChild!.textContent = price(p); px.classList.add('tick'); setTimeout(() => px.classList.remove('tick'), 700); } }
  /** The pulsing dot on the last close; it flashes when a trade just landed. */
  private paintLast(flash: boolean) {
    const d = this.box.querySelector<HTMLElement>('[data-last]'); const pt0 = this.chart?.lastPoint(); if (!d) return;
    if (!pt0) { d.hidden = true; return; }
    d.hidden = false; d.style.setProperty('left', `${pt0.x}px`); d.style.setProperty('top', `${pt0.y}px`);
    if (flash && !this.reduced) { d.classList.remove('flash'); void d.offsetWidth; d.classList.add('flash'); }
  }
  private paintLive(newTrade: boolean) {
    const l = this.box.querySelector('[data-live]'); if (l) l.replaceWith(this.live());
    if (newTrade) { this.paintStrip(); this.paintTrades(); this.paintPress(); this.paintHead(); this.pro?.refreshTrades(); }
    this.paintLast(newTrade);
  }
  private body(): Kid[] {
    const lay = this.layout; const t = this.tokenA!; const unread = this.state === 'unread'; const term = lay === 'terminal';
    const head = term ? [this.header(this.stats()), this.curve(t)] : [this.header(), this.stats(), this.curve(t)]; // the terminal keeps name, figures and price on ONE row
    const chart = unread ? this.unread() : term ? h('div', { class: 'chartwrap prowrap', 'data-prowrap': '' }, h('div', { 'data-pro': '' }, h('div', { class: 'skeleton', role: 'status', 'aria-label': 'Loading the chart' }))) : h('div', { class: 'chartwrap' }, this.toolbar(), h('div', { class: 'cb' }, h('div', { class: 'chartbox', 'data-chart': '', 'data-feature': 'candles area volume-bars', role: 'img', 'aria-label': `${t.symbol ?? 'Token'} price chart in US dollars` }), h('i', { class: 'last', 'data-last': '', hidden: true })), h('div', { class: 'vstrip', 'data-strip': '', role: 'group', 'aria-label': 'Where each trade filled: official venue marks' }));
    const note = unread ? null : historyNote(t.coverage);
    const mid = h('div', { class: 'mid', 'data-mid': '' }); mid.append(...(note ? [h('div', { class: 'small muted', role: 'status', 'data-history': '' }, note)] : []), ...(term ? [this.live()] : []), this.pressBox(), this.routeStrip());
    const swap = this.swapBox();
    if (lay === 'chart') return [...head, chart, mid, this.by()];
    if (lay === 'swap') return [...head, swap, this.by()];
    if (term) return [h('div', { class: 'terminal' }, h('div', { class: 'main' }, ...head, chart, mid, this.tradesFold(true)), h('div', { class: 'dock' }, swap, this.marketsFold(true), h('div', { 'data-safety': '' }), this.by()))];
    const d = h('details', { class: 'fold swapd', ...(this.getAttribute('swap') === 'open' || this.wide ? { open: true } : {}) }, h('summary', {}, h('span', {}, `Buy ${t.symbol ?? ''}`), h('span', { class: 'qs mono', 'data-qs': '' }, this.quoteText)), h('div', { class: 'in' }, swap));
    return [...head, chart, mid, d, this.tradesFold(false), this.marketsFold(false), h('div', { 'data-safety': '' }), this.by()];
  }
  private toolbar(): HTMLElement {
    return h('div', { class: 'toolbar' }, h('div', { class: 'tabs', role: 'group', 'aria-label': 'Range' }, ...(['6h', '12h', '24h'] as const).map((r) => h('button', { type: 'button', 'aria-pressed': String(this.range === r), 'data-feature': 'ranges', onclick: () => { this.range = r; this.paint(); } }, r.toUpperCase()))),
      h('div', { class: 'sp' }), this.live(),
      h('button', { class: 'ibtn', type: 'button', 'aria-label': 'Open pro chart', title: 'Open pro chart', 'data-feature': 'pro-open', onclick: () => void this.mountPro(true) }, icon(ICONS.ind, 16), h('span', { class: 'lbl' }, 'Pro')),
      h('button', { class: 'ibtn', type: 'button', 'aria-label': 'Copy share link', title: 'Copy share link', 'data-feature': 'share', onclick: () => void navigator.clipboard?.writeText(linkPage(this.chainKey ?? 'base', this.address)) }, icon(ICONS.share, 16)));
  }
  private unread(): HTMLElement {
    const sym = this.tokenA?.symbol ?? this.address; const u = unreadText(this.tokenA?.coverage, this.ms);
    const href = u.url ?? `mailto:team@routerhouse.xyz?subject=${encodeURIComponent('Request: read the launchpad of ' + sym)}&body=${encodeURIComponent('Token: ' + this.address)}`;
    return h('div', { class: 'state', 'data-feature': 'unread-state' }, icon(ICONS.ghost, 64), h('strong', {}, u.title), 
      this.ms === 'no-market' ? null : h('a', { class: 'btn', href, target: u.url ? '_blank' : null, rel: 'noopener noreferrer' }, 'Request it'));
  }
  private curve(t: TokenAnswer): Kid {
    const c = t.curve as ({ onCurve?: boolean; venue?: string | null; progressPct?: number | null; canBuy?: boolean; canSell?: boolean; graduatesTo?: string | null } | undefined); if (!c?.onCurve) return null; const p = Math.max(0, Math.min(100, c.progressPct ?? 0));
    const flag = (k: string, v: boolean | undefined) => (typeof v === 'boolean' ? h('span', { class: 'chip flag ' + (v ? 'ok' : 'warn') }, `${k} ${v ? 'open' : 'closed'}`) : null); // only when the API sends the field
    return h('div', { 'data-feature': 'curve-progress', style: 'display:grid;gap:4px' }, h('div', { class: 'row small' }, h('span', { class: 'chip curve' }, 'On curve'), h('strong', {}, c.venue ?? 'Launch curve'), flag('Buy', c.canBuy), flag('Sell', c.canSell), h('div', { class: 'sp' }), h('span', { class: 'mono' }, c.progressPct == null ? '' : `${p.toFixed(1)}% to ${c.graduatesTo ?? 'graduation'}`)),
      c.progressPct == null ? null : h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Progress to graduation', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(p)) }, h('i', { style: `width:${p}%` })));
  }
  private pressBox(): HTMLElement { const d = h('div', { 'data-press': '', 'data-feature': 'pressure' }); this.fillPress(d); return d; }
  private fillPress(d: Element) {
    const p = pressure(this.tradesA); d.replaceChildren(); if (!p) return;
    d.append(h('div', { class: 'prow' }, h('span', { class: 'up mono small' }, `Buys ${usd(p.buyUsd)}`),
      h('div', { class: 'pbar', role: 'img', 'aria-label': `Buy pressure ${p.buyPct} percent of the last ${p.n} trades by USD` }, h('i', { class: 'b', style: `width:${p.buyPct}%` }), h('i', { class: 's', style: `width:${100 - p.buyPct}%` })),
      h('span', { class: 'down mono small' }, `Sells ${usd(p.sellUsd)}`), info(`Last ${p.n} trades, by USD`) ?? ''));
  }
  private paintPress() { const d = this.box.querySelector('[data-press]'); if (d) this.fillPress(d); const r = this.box.querySelector('[data-route]'); if (r) r.replaceWith(this.routeStrip()); }
  private routeStrip(): HTMLElement {
    const x = this.fresh ?? this.tradesA[0]; const d = h('div', { class: 'rt', 'data-route': '', 'data-feature': 'route-strip pool-venue' });
    if (!x) return d;
    const sym = this.tokenA?.symbol ?? 'token'; const q = x.quoteSymbol ?? 'quote'; const buy = x.side === 'buy';
    d.append(h('div', { class: 'route', role: 'img', 'aria-label': `${buy ? 'Bought' : 'Sold'} ${sym}: ${buy ? q : sym} to ${buy ? sym : q} through ${x.venue ?? 'a pool'}` }, h('span', { class: 'n' }, buy ? q : sym), h('span', { class: 'ln' }), venueImg(x.venue), h('span', { class: 'ln' }), h('span', { class: 'n' }, buy ? sym : q)),
      h('span', { class: 'mono small ' + (buy ? 'up' : 'down') }, x.usd ? usd(x.usd) : ''), info(`Newest fill: ${buy ? 'bought' : 'sold'} at ${x.venue ?? 'a pool'}, ${pt(x.time ?? 0, true)} PT`) ?? '');
    return d;
  }
  private tradesFold(open: boolean): HTMLElement | null {
    if (this.getAttribute('trades') === 'off') return null;
    const body = h('div', { class: 'in', 'data-trades': '' }); const f = h('details', { class: 'fold', ...(open ? { open: true } : {}), 'data-feature': 'trades-tape' }, h('summary', {}, 'Latest trades ', h('span', { class: 'muted small' }, String(this.tradesA.length))), body);
    this.fillTrades(body); return f;
  }
  private marketsFold(open: boolean): HTMLElement | null {
    const ms = (this.tokenA?.markets ?? []).filter((m) => m.venue && !this.paused.has(m.venue.toLowerCase())).slice().sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0)); if (ms.length < 1) return null;
    const rows = ms.slice(0, 8).map((m) => h('div', { class: 'tr mk' }, venueImg(m.venue), h('span', {}, m.venue), h('span', { class: 'muted' }, m.quote?.symbol ?? ''), h('div', { class: 'sp' }), h('span', { class: 'mono' }, m.volume24hUsd ? usd(m.volume24hUsd) : '–'), h('span', { class: 'mono muted' }, m.trades24h ? `${m.trades24h}` : '–')));
    return h('details', { class: 'fold', ...(open ? { open: true } : {}), 'data-feature': 'markets' }, h('summary', {}, 'Markets ', h('span', { class: 'muted small' }, String(ms.length)), h('div', { class: 'sp' }), info('Pools read for this token: 24 h volume in USD and trades')), h('div', { class: 'in' }, ...rows, ms.length > 8 ? h('div', { class: 'small muted' }, `+${ms.length - 8} more`) : null));
  }
  private fillTrades(body: Element) {
    const keep = (x: Trade) => this.filter === 'all' || (this.filter === 'buy' && x.side === 'buy') || (this.filter === 'sell' && x.side === 'sell') || (this.filter === 'big' && (x.usd ?? 0) >= 100);
    const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Filter trades' }, ...([['all', 'All'], ['buy', 'Buys'], ['sell', 'Sells'], ['big', 'Over $100']] as const).map(([v, n]) => h('button', { type: 'button', 'data-feature': 'trade-filters', 'aria-pressed': String(this.filter === v), onclick: () => { this.filter = v; this.fillTrades(body); } }, n)));
    const rows = this.tradesA.filter(keep).slice(0, this.layout === 'terminal' ? 14 : 10).map((x) => h('div', { class: 'tr tt ' + (x.side === 'buy' ? 'tb' : 'ts') + (x === this.fresh ? ' fresh' : '') }, venueImg(x.venue), h('span', { class: x.side === 'buy' ? 'up' : 'down' }, x.side === 'buy' ? 'Buy' : 'Sell'), h('span', { class: 'mono' }, x.usd ? usd(x.usd) : '–'), h('span', { class: 'mono muted px2' }, x.priceUsd ? price(x.priceUsd) : '–'), h('span', { class: 'muted vn' }, x.venue ?? ''), h('span', { class: 'mono muted' }, pt(x.time ?? 0)),
      x.explorerUrl && /^https:\/\//.test(x.explorerUrl) ? h('a', { href: x.explorerUrl, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Open this trade on the explorer' }, 'tx') : h('span', {})));
    const head = h('div', { class: 'tr tt th small muted', 'aria-hidden': 'true' }, h('span', {}), h('span', {}, 'Side'), h('span', {}, 'USD'), h('span', { class: 'px2' }, 'Price'), h('span', { class: 'vn' }, 'Venue'), h('span', {}, 'PT'), h('span', {}));
    body.replaceChildren(tabs, ...(rows.length ? [head, ...rows] : [h('div', { class: 'small muted' }, noTradesText(this.tokenA?.coverage, this.tradesA.length))]));
  }
  private paintTrades() { const b = this.box.querySelector('[data-trades]'); if (b) this.fillTrades(b); }
  private paintSafety() {
    const slot = this.box.querySelector('[data-safety]'); const s = this.safety; if (!slot || !s?.summary) return;
    const ok = s.summary.found === 0;
    slot.replaceChildren(h('details', { class: 'fold', ...(this.layout === 'terminal' ? { open: true } : {}), 'data-feature': 'safety' }, h('summary', {}, h('span', { class: 'chip ' + (ok ? 'ok' : 'warn') }, `${s.summary.passed} passed, ${s.summary.found} found`), h('span', { class: 'muted small' }, 'Safety checks')),
      h('div', { class: 'in' }, ...s.checks.map((c) => h('details', { class: 'ck' }, h('summary', {}, h('b', {}, h('i', { class: c.state === 'passed' ? '' : c.state }), c.label)), h('p', {}, c.text))), info(s.summary.text))));
  }
  /** The wallet that gets the referral share on this token's chain: Solana has its own address (`referral-solana`). */
  private refOf(): string | null {
    const r = this.getAttribute('referral');
    return this.chainKey === 'solana' ? this.getAttribute('referral-solana') ?? (r?.startsWith('0x') ? null : r) : r; // a 0x wallet earns nothing on Solana: not sent
  }
  /** The one swap box of this coin. Every redraw puts the same one back: an amount, a wallet, an open review or a swap on its way stays. */
  private buy: { of: string; sw: HTMLElement; all: HTMLElement; out: HTMLAnchorElement; name: HTMLElement; told: Map<string, string | null> } | null = null;
  /** Hands this element's attributes on; one that did not change here is left alone, so what the visitor typed stays. */
  private feed() {
    const b = this.buy; if (!b) return; const own = this.getAttribute('sell'); const dflt = this.chainKey === 'solana' ? ['SOL', '0.1'] : DEFAULT_SELL[String(this.chainKey)];
    const now: Record<string, string | null> = { sell: own ?? dflt?.[0] ?? 'ETH', amount: this.getAttribute('amount') ?? (own ? null : dflt?.[1] ?? null) };
    for (const a of ['fee-bps', 'fee-recipient', 'fee-recipient-solana', 'referral', 'referral-solana', 'solana-rpc', 'api-key', 'base-url', 'theme', 'accent', 'logos']) now[a] = this.getAttribute(a);
    for (const a in now) { const v = now[a] || null; if ((b.told.get(a) ?? null) === v) continue; b.told.set(a, v); if (v) b.sw.setAttribute(a, v); else b.sw.removeAttribute(a); }
    const ref = this.refOf(); b.out.href = `https://app.routerhouse.xyz/?chain=${this.chainKey}&buy=${this.address}${ref ? '&ref=' + encodeURIComponent(ref) : ''}`; b.name.textContent = `Open ${this.tokenA?.symbol ?? 'it'} in the RouterHouse app`;
  }
  /** The swap box: <routerhouse-swap>, locked to this token, on every chain (Solana loads its own part of it). */
  private swapBox(): HTMLElement {
    defineRouterHouseSwap(); const of = `${this.chainKey}:${this.address}`;
    if (this.buy?.of !== of) {
      const sw = document.createElement('routerhouse-swap'); for (const [k, v] of [['chain', String(this.chainKey)], ['buy', this.address], ['lock', 'buy'], ['compact', ''], ['facts', 'off'], ['share', 'off']]) sw.setAttribute(k, v);
      sw.addEventListener('routerhouse:quote', (e) => { if (this.buy?.sw === sw) this.onQuote((e as CustomEvent).detail as Record<string, unknown>); });
      const name = h('span', {}); const out = h('a', { class: 'lnk', target: '_blank', rel: 'noopener noreferrer' }, name, icon(ICONS.out, 14)) as HTMLAnchorElement;
      const all = h('div', { 'data-feature': 'swap-box integrator-fee referral wallet-connect wallet-solana simulate approvals fair-price stock-rules slippage', style: 'display:grid;gap:8px' }, sw, h('div', { class: 'fees', 'data-fees': '', 'data-feature': 'fees-breakdown' }), out);
      this.buy = { of, sw, all, out, name, told: new Map() };
    }
    this.feed(); return this.buy!.all;
  }
  private onQuote(q: Record<string, unknown>) {
    try {
      if (this.chainKey === 'solana') {
        const line = (label: string, f: { amount: string; feeBps: number; mode?: string } | null | undefined) => (f ? [{ label, amount: f.amount, bps: f.feeBps, onInput: f.mode !== 'outputMint' }] : []);
        type F = Parameters<typeof line>[1]; const r = q.gullyFee as (F & { status?: string }) | null; const sold = this.getAttribute('sell');
        this.setQuote({ inAmount: String(q.inAmount), outAmount: String(q.outAmount), fees: [...line('Router fee', r?.status === 'charged' ? r : null), ...line('App fee', q.platformFee as F)] }, !sold || sold === 'SOL' ? { sym: 'SOL', dec: 9 } : null);
        return;
      }
      const rf = q.routerFee as { bps: number | null; amount: string; token: string } | undefined; const pf = q.platformFee as { supported: boolean; bps?: number; amount?: string; token?: string; recipient?: string } | undefined;
      const inT = String(q.inputToken ?? '').toLowerCase();
      const fees: Array<{ label: string; amount?: string; bps?: number | null; onInput: boolean; to?: string }> = [];
      if (rf) fees.push({ label: 'Router fee', amount: rf.amount, bps: rf.bps, onInput: String(rf.token).toLowerCase() === inT });
      if (pf?.supported) fees.push({ label: 'App fee', amount: pf.amount, bps: pf.bps, onInput: String(pf.token).toLowerCase() === inT, to: pf.recipient });
      const native = /^0x(0{40}|e{40})$/i.test(inT); const sym = this.getAttribute('sell') ?? DEFAULT_SELL[String(this.chainKey)]?.[0] ?? null;
      const g = q.gas as { costNative?: string } | undefined; const cn = String(g?.costNative ?? ''); this.gasLine = cn ? `≈ ${/^\d+$/.test(cn) ? fmtUnits(cn, 18, 6) : String(Number(Number(cn).toPrecision(3)))} ${DEFAULT_SELL[String(this.chainKey)]?.[0] ?? ''}`.trim() : '';
      this.setQuote({ inAmount: String(q.inAmount), outAmount: String(q.outAmount), fees }, native && sym ? { sym, dec: 18 } : null);
    } catch (e) { console.warn('routerhouse-token: quote line not drawn', e); }
  }
  /** One place for a fresh quote: the Buy bar of the Card and the fee lines (USD, before signing). */
  private setQuote(q: { inAmount: string; outAmount: string; fees: Array<{ label: string; amount?: string; bps?: number | null; onInput: boolean; to?: string }> }, input: { sym: string; dec: number } | null) {
    this.lastQuote = q; const t = this.tokenA; const dec = t?.decimals ?? 18;
    const out = fmtUnits(q.outAmount, dec); this.quoteText = (input ? `${fmtUnits(q.inAmount, input.dec)} ${input.sym} ≈ ` : '≈ ') + `${out} ${t?.symbol ?? ''}`;
    this.box.querySelectorAll('[data-qs]').forEach((n) => { n.textContent = this.quoteText; });
    const led = feeLedger({ inAmount: q.inAmount, outAmount: q.outAmount, outDecimals: dec, priceUsd: t?.price?.usd ?? null, fees: q.fees });
    const ref = this.refOf(); const lines: Node[] = [];
    for (const l of led.lines) lines.push(h('div', { class: 'fl' }, h('span', {}, l.label, l.to ? h('span', { class: 'muted mono' }, ` to ${shortAddr(l.to)}`) : null), h('span', { class: 'mono' }, (l.usd === null ? '' : l.usd < 0.01 ? '<$0.01 ' : '≈ ' + usd(l.usd) + ' '), l.bps === null ? '' : h('span', { class: 'muted' }, `${(l.bps / 100).toFixed(2)}%`))));
    if (ref && (this.chainKey === 'solana' ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ : /^0x[0-9a-f]{40}$/i).test(ref)) lines.push(h('div', { class: 'fl' }, h('span', {}, 'Referral'), h('span', { class: 'mono muted' }, ref.length > 14 ? ref.slice(0, 12) + '…' : ref)));
    const total = led.lines.reduce((a: number, l: { usd: number | null }) => (a === -1 || l.usd === null ? -1 : a + l.usd), 0);
    const gas = this.gasLine;
    const body = [...lines, ...(gas ? [h('div', { class: 'fl' }, h('span', {}, 'Network fee'), h('span', { class: 'mono' }, gas))] : [])];
    this.box.querySelectorAll('[data-fees]').forEach((n) => (n as HTMLElement).replaceChildren(...(body.length ? [h('details', { class: 'fees-d' }, h('summary', {}, 'Fees', h('span', { class: 'sp' }), h('span', { class: 'muted' }, total > 0 ? `≈ ${usd(total)}` : (led.lines[0]?.bps != null ? `${(led.lines[0].bps / 100).toFixed(2)}% router fee` : ''))), h('div', { class: 'in' }, ...body.map((x) => x.cloneNode(true))))] : [])));
  }
  private gasLine = '';

  // ---------- chart ----------
  private paintStrip() {
    const strip = this.box.querySelector('[data-strip]'); if (!strip) return;
    if (!this.chart || this.getAttribute('markers') === 'off') { strip.replaceChildren(); return; }
    const pts = this.tradesA.filter((x) => x.time && x.venue).map((x) => ({ x: this.chart!.xOf(Math.floor(x.time! / 1000 / 900) * 900) ?? NaN, venue: x.venue as string, side: x.side ?? 'buy', t: x })).filter((p) => Number.isFinite(p.x));
    strip.replaceChildren(...groupMarkers(pts).map((g) => {
      const lab = g.items.length === 1 ? `${g.items[0].side === 'buy' ? 'Bought' : 'Sold'} ${g.items[0].t.usd ? usd(g.items[0].t.usd) : ''} at ${g.venues[0][0]} · ${pt(g.items[0].t.time ?? 0, true)} PT` : `${g.items.length} trades: ${g.venues.map(([n, c]) => `${c} at ${n}`).join(', ')}`;
      return h('button', { class: `vm ${g.side}${g.items.some((p) => p.t === this.fresh) ? ' fresh' : ''}`, type: 'button', style: `left:${g.x}px`, title: lab, 'aria-label': lab, 'data-feature': 'venue-markers' }, ...g.venues.slice(0, 3).map(([n]) => venueImg(n)), g.items.length > 1 ? h('b', {}, String(g.items.length)) : null);
    }));
  }
  /** The Pro chart (KLineChart, lazy). Terminal mounts it by default; the Card opens it from the toolbar, full screen. */
  private async mountPro(openFull: boolean): Promise<void> {
    const t = this.tokenA; if (!t || this.state !== 'ok') return;
    let slot = this.box.querySelector<HTMLElement>('[data-pro]');
    if (!slot) { const wrap = this.box.querySelector<HTMLElement>('.chartwrap'); if (!wrap) return; this.chart?.destroy(); this.chart = null; slot = h('div', { 'data-pro': '' }, h('div', { class: 'skeleton', role: 'status', 'aria-label': 'Loading the pro chart' })); wrap.replaceChildren(slot); }
    try {
      const { mountPro } = await import('./pro.js');
      if (!this.isConnected || !this.box.contains(slot)) return;
      const term = this.layout === 'terminal'; slot.replaceChildren();
      const cm = this.chainKey === null ? null : routerHouseChainMark(this.chainKey);
      this.pro = mountPro(slot, { host: this, client: this.client, chain: this.chainKey as Chain, address: this.address, symbol: t.symbol ?? shortAddr(this.address), price: t.price?.usd ?? null, marketCap: t.marketCap?.usd ?? null,
        trades: () => this.tradesA, venueMark: venueImg, shareUrl: linkPage(this.chainKey ?? 'base', this.address), chainMark: cm, closable: !term, signal: this.ac.signal, reduced: this.reduced, height: term ? 620 : 440,
        onClose: () => { this.pro?.destroy(); this.pro = null; this.paint(); } });
      this.dispatchEvent(new CustomEvent('routerhouse:chart', { detail: { pro: true }, bubbles: true, composed: true }));
      if (openFull) this.pro.fullscreen(true);
    } catch (e) { console.warn('routerhouse-token: pro chart not loaded', e); this.pro = null; if (this.layout === 'terminal') slot.replaceChildren(this.stateBox('The chart could not load', 'The rest of the box works.')); else this.paint(); }
  }
  private mountChart(): Promise<void> {
    const box = this.box.querySelector<HTMLElement>('[data-chart]'); if (!box || this.state !== 'ok') return Promise.resolve();
    return import('./chart.js').then(({ mountChart }) => {
      if (!this.isConnected || !this.box.contains(box)) return;
      const win = rangeSeconds(this.range); const sparse = isSparse(this.candles, win);
      const hd = mountChart(box, this, this.reduced); this.chart = hd;
      hd.setData(this.candles, { area: sparse });
      if (sparse) { box.classList.add('sparse'); box.dataset.note = 'Stepped line'; }
      const end = (this.candles[this.candles.length - 1]?.t ?? Date.now() / 1000) + 900; hd.setWindow(end - win, end);
      hd.onRange(() => { this.paintStrip(); this.paintLast(false); }); this.paintStrip(); this.paintLast(false);
      this.dispatchEvent(new CustomEvent('routerhouse:chart', { detail: { sparse }, bubbles: true, composed: true }));
    }).catch(() => { box.replaceChildren(this.stateBox('The chart could not load', 'The rest of the box works.')); });
  }
}

export function defineRouterHouseToken(tag = 'routerhouse-token') {
  if (typeof customElements !== 'undefined' && !customElements.get(tag)) customElements.define(tag, RouterHouseTokenElement);
}

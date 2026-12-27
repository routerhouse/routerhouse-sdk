/*! KLineChart 10.1.1 | Apache-2.0 | Copyright (c) 2019 lihu | includes TradingView Lightweight Charts code, Copyright (c) 2019 TradingView, Inc. | https://github.com/klinecharts/KLineChart/blob/main/LICENSE */
// The Pro chart of <routerhouse-token>: KLineChart (Apache-2.0, NOTICE kept in the bundle) behind a left tool rail and a top bar in the
// RouterHouse Blueprint kit. Loaded only when it is opened (Terminal: by default; Card: "Open pro chart"). Data: the launchpad candles
// route (six intervals, USD), the live trades the box already polls. Nothing here signs or sends anything.
import { init, dispose, utils, registerIndicator, registerOverlay, type Chart, type KLineData } from 'klinecharts';
import type { LaunchpadChain, RouterHouse } from '@routerhouse/sdk';
import { h, icon, ICONS, info } from './dom.js';
import { PRO_CSS } from './procss.js';
import { bump, groupMarkers, heikin, intervalSec, INTERVALS, isSparse, measureText, pricePrecision, rebase, toCandles, usd, price, vwapSeries, DRAWINGS_KEY, type Candle, type Interval, type Trade } from './logic.js';

export interface ProCtx {
  host: HTMLElement;
  client: RouterHouse;
  chain: LaunchpadChain;
  address: string;
  symbol: string;
  /** Today's price and market cap in USD: market cap on the chart = price x (marketCap / price), the supply of today. */
  price: number | null;
  marketCap: number | null;
  trades: () => Trade[];
  venueMark: (v: string | null | undefined) => HTMLElement;
  shareUrl: string;
  chainMark: string | null;
  closable: boolean;
  onClose?: () => void;
  signal: AbortSignal;
  reduced: boolean;
  /** Pixel height of the pro chart when it is not full screen. */
  height: number;
}
export interface ProHandle { destroy(): void; onTrade(x: Trade): void; refreshTrades(): void; fullscreen(on: boolean): void }

type CType = 'candles' | 'hollow' | 'ha' | 'bars' | 'line' | 'area' | 'baseline';
const TYPES: Array<[CType, string]> = [['candles', 'Candles'], ['hollow', 'Hollow candles'], ['ha', 'Heikin Ashi'], ['bars', 'Bars'], ['line', 'Line'], ['area', 'Area'], ['baseline', 'Baseline']];
const PERIOD: Record<Interval, { span: number; type: 'minute' | 'hour' | 'day' }> = { '1m': { span: 1, type: 'minute' }, '5m': { span: 5, type: 'minute' }, '15m': { span: 15, type: 'minute' }, '1h': { span: 1, type: 'hour' }, '4h': { span: 4, type: 'hour' }, '1d': { span: 1, type: 'day' } };
interface Prefs { iv: Interval; type: CType | null; scale: 'auto' | 'log' | 'pct'; mc: boolean; ind: string[] }
const PREF_KEY = 'rh-token-pro';
const IND: Array<[string, string, boolean]> = [['MA', 'MA', true], ['EMA', 'EMA', true], ['VWAP', 'RH_VWAP', true], ['BOLL', 'BOLL', true], ['VOL', 'VOL', false], ['RSI', 'RSI', false], ['MACD', 'MACD', false]];
const TOOLS: Array<[string, string, string, string, string]> = [ // id, overlay, icon, label, key
  ['trend', 'segment', ICONS.trend, 'Trend line', 't'], ['hline', 'horizontalStraightLine', ICONS.hline, 'Horizontal line', 'h'], ['ray', 'rayLine', ICONS.ray, 'Ray', 'r'],
  ['rect', 'rect', ICONS.rect, 'Rectangle', 'b'], ['fib', 'fibonacciLine', ICONS.fib, 'Fibonacci', 'f'], ['measure', 'rhMeasure', ICONS.measure, 'Measure', 'm'], ['note', 'rhNote', ICONS.text, 'Text', 'x']];
/** Feature ids carried by the controls built from helpers (checked against TOKEN-BOX-COVERAGE by test/token-coverage.test.mjs). */
const PRO_FEATURES = 'pro-intervals pro-scale pro-indicators pro-compare pro-types';
void PRO_FEATURES;
const OURS = new Set(TOOLS.map((t) => t[1]));

const store = {
  get<T>(k: string, fb: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fb; } catch { return fb; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: nothing is saved */ } },
};

let registered = false;
let COL = { up: '#5BC26A', down: '#FF5C73', accent: '#FD7716' };
function register() {
  if (registered) return; registered = true;
  registerIndicator({ name: 'RH_VWAP', shortName: 'VWAP', series: 'price', precision: 8, figures: [{ key: 'vwap', title: 'VWAP: ', type: 'line' }], calc: (list) => vwapSeries(list).map((v) => ({ vwap: v })) });
  registerIndicator({ name: 'RH_CMP', shortName: 'Compare', series: 'price', precision: 8, figures: [{ key: 'cmp', title: '', type: 'line' }],
    calc: (list, ind) => { const m = (ind.extendData as { map?: Map<number, number> } | undefined)?.map; return list.map((k) => (m?.has(k.timestamp) ? { cmp: m.get(k.timestamp) as number } : {})); } });
  registerIndicator({ name: 'RH_BASE', shortName: '', series: 'price', figures: [], calc: (list) => list.map(() => ({})),
    draw: ({ ctx, chart, xAxis, yAxis, bounding }) => {
      const list = chart.getDataList(); const r = chart.getVisibleRange(); const a = Math.max(0, r.from); const b = Math.min(list.length, r.to);
      if (b - a < 2) return true;
      const base = list[a].close; const by = yAxis.convertToPixel(base); const pts: Array<[number, number]> = [];
      for (let i = a; i < b; i++) pts.push([xAxis.convertTimestampToPixel(list[i].timestamp), yAxis.convertToPixel(list[i].close)]);
      const fill = (clipY0: number, clipY1: number, color: string) => {
        ctx.save(); ctx.beginPath(); ctx.rect(0, clipY0, bounding.width, clipY1 - clipY0); ctx.clip(); ctx.beginPath(); ctx.moveTo(pts[0][0], by);
        for (const p of pts) ctx.lineTo(p[0], p[1]); ctx.lineTo(pts[pts.length - 1][0], by); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.restore();
      };
      fill(0, by, COL.up + '33'); fill(by, bounding.height, COL.down + '33');
      ctx.save(); ctx.lineWidth = 1.5; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = COL.accent; ctx.stroke();
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(bounding.width, by); ctx.strokeStyle = '#8888'; ctx.stroke(); ctx.restore();
      return true;
    } });
  registerOverlay({ name: 'rhNote', totalStep: 2, needDefaultPointFigure: true, needDefaultXAxisFigure: true, needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, overlay }) => (coordinates.length ? [{ type: 'text', attrs: { x: coordinates[0].x, y: coordinates[0].y, text: String(overlay.extendData ?? 'Note'), baseline: 'bottom' }, ignoreEvent: false }] : []) });
  registerOverlay({ name: 'rhMeasure', totalStep: 3, needDefaultPointFigure: true, needDefaultXAxisFigure: true, needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, overlay, chart }) => {
      if (coordinates.length < 2) return [];
      const [a, b] = coordinates; const p = overlay.points; const v0 = p[0].value ?? 0; const v1 = p[1].value ?? 0; const up = v1 >= v0;
      const dp = chart.getSymbol()?.pricePrecision ?? 4;
      const label = measureText(v0, v1, p[0].timestamp ?? 0, p[1].timestamp ?? 0, (p[1].dataIndex ?? 0) - (p[0].dataIndex ?? 0), (n) => n.toFixed(dp));
      return [
        { type: 'rect', attrs: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) }, styles: { style: 'stroke_fill', color: (up ? COL.up : COL.down) + '22', borderColor: up ? COL.up : COL.down } },
        { type: 'text', attrs: { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 4, text: label, align: 'center', baseline: 'bottom' }, ignoreEvent: true },
      ];
    } });
}

export function mountPro(slot: HTMLElement, ctx: ProCtx): ProHandle {
  register();
  const cs = getComputedStyle(ctx.host); const v = (n: string, fb: string) => cs.getPropertyValue(n).trim() || fb;
  const c = { up: v('--rh-up', '#5BC26A'), down: v('--rh-down', '#FF5C73'), accent: v('--rh-accent', '#FD7716'), ink: v('--rh-ink', '#FEF4E3'), muted: v('--rh-muted', '#B5AA94'), line: v('--rh-line', '#332F25'), line2: v('--rh-line-2', '#48422F'), surface: v('--rh-surface', '#181611'), surface2: v('--rh-surface-2', '#211E17'), warn: v('--rh-warn', '#F5B547'), mono: v('--rh-mono', 'monospace') };
  COL = { up: c.up, down: c.down, accent: c.accent };
  const sk = DRAWINGS_KEY(String(ctx.chain), ctx.address);
  const saved = store.get<Partial<Prefs>>(PREF_KEY, {});
  const st: Prefs = { iv: (saved.iv as Interval) ?? '15m', type: saved.type ?? null, scale: saved.scale ?? 'auto', mc: false, ind: saved.ind ?? ['VOL'] };
  const supply = ctx.price && ctx.marketCap ? ctx.marketCap / ctx.price : null;
  let raw: Candle[] = []; let cmp: { address: string; symbol: string; raw: Candle[] } | null = null;
  let push: ((d: KLineData) => void) | null = null; let tool = ''; let pending: string | null = null; let magnet = false; const undo: string[] = [];
  let destroyed = false; let first = true; let loadSeq = 0;
  const k = () => (st.mc && supply ? supply : 1);
  const fmt = (n: number) => (st.mc ? usd(n) : price(n));
  const typeNow = (): CType => st.type ?? (isSparse(raw, 86400, intervalSec(st.iv)) ? 'area' : 'candles');

  // ---------- DOM ----------
  const sheet = new CSSStyleSheet(); let usedSheet = false;
  try { sheet.replaceSync(PRO_CSS); usedSheet = true; } catch { /* old browser: a style element below */ }
  const root = slot.getRootNode() as ShadowRoot;
  if (usedSheet && 'adoptedStyleSheets' in root) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  else { const s = document.createElement('style'); s.textContent = PRO_CSS; slot.append(s); }
  const btn = (label: string, props: Record<string, unknown> = {}, ...kids: Array<Node | string | null>) => h('button', { type: 'button', 'aria-label': label, title: label, ...props }, ...kids);
  const ibtn = (label: string, path: string, on: () => void, extra: Record<string, unknown> = {}) => btn(label, { class: 'pb', onclick: on, ...extra }, icon(path, 20));
  const note = h('span', { class: 'pnote small muted', role: 'status', 'aria-live': 'polite' });
  const say = (t: string) => { note.textContent = t; setTimeout(() => { if (note.textContent === t) note.textContent = ''; }, 1800); };
  const legend = h('div', { class: 'plegend mono small', 'data-feature': 'crosshair' });
  const plot = h('div', { class: 'pplot', role: 'img', 'aria-label': `${ctx.symbol} pro chart in US dollars` });
  const strip = h('div', { class: 'vstrip', 'data-pstrip': '', role: 'group', 'aria-label': 'Where each trade filled: official venue marks', 'data-feature': 'venue-markers' });
  const pro = h('div', { class: 'pro', tabindex: '0', 'data-pro-root': '', 'data-feature': 'pro-engine', 'aria-label': `${ctx.symbol} pro chart` });
  const menus: HTMLElement[] = [];
  const closeMenus = () => menus.forEach((m) => { m.hidden = true; });
  const menu = (label: string, path: string, body: HTMLElement, feat: string) => {
    const panel = h('div', { class: 'pmenu', role: 'group', 'aria-label': label }, body); panel.hidden = true; menus.push(panel); panel.addEventListener('click', (e) => e.stopPropagation());
    const b = btn(label, { class: 'pb wide', 'data-feature': feat, 'aria-expanded': 'false', onclick: (e: Event) => { e.stopPropagation(); const open = panel.hidden; closeMenus(); panel.hidden = !open; b.setAttribute('aria-expanded', String(open)); } }, icon(path, 18), h('span', { class: 'lbl' }, label));
    return h('div', { class: 'pdd' }, b, panel);
  };
  const group = (label: string, items: Array<[string, string]>, get: () => string, set: (id: string) => void, feat: string) => {
    const bs = items.map(([id, t]) => btn(t, { class: 'pt', 'aria-pressed': 'false', 'data-id': id, 'data-feature': feat, onclick: () => set(id) }, t));
    const g = h('div', { class: 'ptabs', role: 'group', 'aria-label': label }, ...bs);
    return { el: g, sync: () => bs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === get()))) };
  };
  const ivG = group('Interval', INTERVALS.map((i) => [i[0], i[0]] as [string, string]), () => st.iv, (id) => setIv(id as Interval), 'pro-intervals');
  const scG = group('Scale', [['auto', 'Auto'], ['log', 'Log'], ['pct', '%']], () => st.scale, (id) => setScale(id as Prefs['scale']), 'pro-scale');
  const mcG = group('Value', [['price', 'Price'], ['mcap', 'Market cap']], () => (st.mc ? 'mcap' : 'price'), (id) => setMc(id === 'mcap'), 'pro-scale');
  const typeBtns = TYPES.map(([id, t]) => btn(t, { class: 'pt', 'aria-pressed': 'false', 'data-id': id, onclick: () => { setType(id); closeMenus(); } }, t));
  const sel = { value: 'candles' as string };
  const typeLbl = h('span', { class: 'lbl' }, 'Candles');
  const typeMenu = menu('Chart type', ICONS.candle, h('div', { class: 'plist' }, ...typeBtns), 'pro-types');
  typeMenu.querySelector('.lbl')?.replaceWith(typeLbl);
  const indBtns = IND.map(([id]) => btn(id, { class: 'pt', 'aria-pressed': 'false', 'data-id': id, onclick: () => toggleInd(id) }, id));
  const indBody = h('div', { class: 'plist' }, ...indBtns);
  const cmpIn = h('input', { class: 'pin', type: 'text', placeholder: ctx.chain === 'solana' ? 'Mint address' : '0x address, same chain', 'aria-label': 'Token to compare', spellcheck: 'false' }) as HTMLInputElement;
  const cmpBody = h('div', { class: 'plist' }, cmpIn, h('div', { class: 'row' }, btn('Compare', { class: 'btn small', onclick: () => void setCompare(cmpIn.value.trim()) }, 'Compare'), btn('Clear', { class: 'ibtn', onclick: () => void setCompare('') }, 'Clear')));
  const keys = h('div', { class: 'plist small mono' }, ...['1-6 interval', 't trend', 'h horizontal', 'r ray', 'b rectangle', 'f fibonacci', 'm measure', 'x text', 'c chart type', 'l log', 'p percent', 'e full screen', 'Ctrl+Z undo', 'Esc cancel'].map((t) => h('div', {}, t)));
  const keysPanel = h('div', { class: 'pmenu', role: 'group', 'aria-label': 'Keyboard shortcuts' }, keys); keysPanel.hidden = true; menus.push(keysPanel); keysPanel.addEventListener('click', (e) => e.stopPropagation());
  const top = h('div', { class: 'ptop' },
    ctx.closable ? ibtn('Close pro chart', ICONS.close, () => ctx.onClose?.()) : null,
    h('div', { class: 'psym' }, ctx.chainMark ? h('img', { src: ctx.chainMark, alt: '', width: 18, height: 18, referrerpolicy: 'no-referrer' }) : null, h('strong', {}, ctx.symbol)),
    ivG.el, typeMenu,
    menu('Indicators', ICONS.ind, indBody, 'pro-indicators'), menu('Compare', ICONS.trend, cmpBody, 'pro-compare'),
    h('div', { class: 'sp' }), note,
    ibtn('Save a picture', ICONS.camera, () => shot(), { 'data-feature': 'screenshot' }), ibtn('Share', ICONS.share, () => void share(), { 'data-feature': 'share' }),
    h('div', { class: 'pdd' }, btn('Keyboard shortcuts', { class: 'pb', 'data-feature': 'pro-shortcuts', 'aria-haspopup': 'true', onclick: (e: Event) => { e.stopPropagation(); const o = keysPanel.hidden; closeMenus(); keysPanel.hidden = !o; } }, '?'), keysPanel),
    ibtn('Full screen', ICONS.expand, () => toggleFull(), { 'data-feature': 'fullscreen pro-fullscreen' }));
  const toolBtns = TOOLS.map(([id, , path, label, key]) => ibtn(`${label} (${key})`, path, () => pick(id), { 'aria-pressed': 'false', 'data-tool': id, 'data-feature': 'pro-drawing' }));
  const magBtn = ibtn('Snap to price (magnet)', ICONS.magnet, () => { magnet = !magnet; magBtn.setAttribute('aria-pressed', String(magnet)); say(magnet ? 'Snap on' : 'Snap off'); }, { 'aria-pressed': 'false' });
  const rail = h('div', { class: 'prail', role: 'toolbar', 'aria-label': 'Drawing tools', 'aria-orientation': 'vertical' },
    ibtn('Pointer (Esc)', ICONS.pointer, () => pick(''), { 'data-tool': '' }), ...toolBtns, magBtn, ibtn('Undo (Ctrl+Z)', ICONS.undo, () => undoLast(), { 'data-feature': 'pro-undo' }), ibtn('Remove all drawings', ICONS.trash, () => clearAll()));
  const bottom = h('div', { class: 'pbottom' }, scG.el, supply ? mcG.el : null, supply ? info('Market cap = price x today\'s supply. Supply history is not in the API.') : null);
  pro.append(top, rail, h('div', { class: 'pmain' }, legend, plot, strip, bottom));
  // kit tooltip for the tool rail (the native title bubble is dropped)
  const tip = h('div', { class: 'ptip', role: 'tooltip' }); tip.hidden = true; pro.append(tip);
  rail.querySelectorAll<HTMLElement>('.pb').forEach((b) => { const lab = b.getAttribute('aria-label') ?? ''; b.removeAttribute('title');
    const show = () => { tip.textContent = lab; tip.hidden = false; const r = b.getBoundingClientRect(); const p = pro.getBoundingClientRect(); tip.style.setProperty('left', `${r.right - p.left + 6}px`); tip.style.setProperty('top', `${r.top - p.top + r.height / 2 - 12}px`); };
    const hide = () => { tip.hidden = true; }; b.addEventListener('mouseenter', show); b.addEventListener('focus', show); b.addEventListener('mouseleave', hide); b.addEventListener('blur', hide); });
  slot.append(pro);
  pro.style.setProperty('--ph', `${ctx.height}px`);
  { const w0 = pro.getBoundingClientRect().width; if (w0 > 0) { pro.classList.toggle('narrow', w0 < 640); pro.classList.toggle('compact', w0 < 1000); } } // the width classes are set before the first paint: the toolbar labels must not change when the observer first fires

  // ---------- chart ----------
  const styles = (type: CType) => ({
    grid: { horizontal: { color: c.line, style: 'dashed', dashedValue: [2, 4] }, vertical: { color: c.line, style: 'dashed', dashedValue: [2, 4] } },
    candle: {
      type: ({ candles: 'candle_solid', hollow: 'candle_up_stroke', ha: 'candle_solid', bars: 'ohlc', line: 'area', area: 'area', baseline: 'area' } as const)[type],
      bar: { upColor: c.up, downColor: c.down, noChangeColor: c.muted, upBorderColor: c.up, downBorderColor: c.down, noChangeBorderColor: c.muted, upWickColor: c.up, downWickColor: c.down, noChangeWickColor: c.muted },
      area: { lineColor: c.accent, lineSize: 2, smooth: false, backgroundColor: type === 'area' ? [{ offset: 0, color: c.accent + '55' }, { offset: 1, color: c.accent + '00' }] : 'rgba(0,0,0,0)', point: { show: !ctx.reduced, color: c.accent, rippleColor: c.accent + '55', animation: !ctx.reduced } },
      priceMark: { last: { show: true, line: { style: 'dashed', dashedValue: [3, 3] }, text: { family: c.mono, size: 11 } }, high: { color: c.muted, textFamily: c.mono }, low: { color: c.muted, textFamily: c.mono } },
      tooltip: { showRule: 'none' },
    },
    indicator: { lines: [{ color: c.accent, size: 1.5 }, { color: '#8FA8F0', size: 1.5 }, { color: c.warn, size: 1.5 }, { color: c.up, size: 1.5 }, { color: c.down, size: 1.5 }], tooltip: { title: { color: c.muted, family: c.mono }, legend: { color: c.ink, family: c.mono } }, lastValueMark: { show: false } },
    xAxis: { axisLine: { color: c.line }, tickLine: { color: c.line }, tickText: { color: c.muted, family: c.mono, size: 11 } },
    yAxis: { axisLine: { color: c.line }, tickLine: { color: c.line }, tickText: { color: c.muted, family: c.mono, size: 11 } },
    separator: { color: c.line2 },
    crosshair: { horizontal: { line: { color: c.line2, style: 'dashed' }, text: { color: c.ink, backgroundColor: c.surface2, borderColor: c.line2, family: c.mono, size: 11 } }, vertical: { line: { color: c.line2, style: 'dashed' }, text: { color: c.ink, backgroundColor: c.surface2, borderColor: c.line2, family: c.mono, size: 11 } } },
    overlay: { point: { color: c.accent, borderColor: c.surface, activeColor: c.accent, activeBorderColor: c.ink, radius: 4, activeRadius: 6 }, line: { color: c.accent, size: 1.5 }, rect: { color: c.accent + '22', borderColor: c.accent }, polygon: { color: c.accent + '22', borderColor: c.accent }, text: { color: c.ink, family: c.mono, size: 12, backgroundColor: c.surface2, borderColor: c.line2 } },
  });
  const formatDate = utils.formatDate;
  const chart: Chart = init(plot, { styles: styles(typeNow()) as never, locale: 'en-US', timezone: 'America/Los_Angeles', formatter: { formatDate: ({ dateTimeFormat, timestamp, template, type }: { dateTimeFormat: Intl.DateTimeFormat; timestamp: number; template: string; type: string }) => type === 'xAxis' ? formatDate(dateTimeFormat, timestamp, template) : new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(timestamp) }, decimalFold: { threshold: 30 } } as never) as Chart;
  const view = (): KLineData[] => {
    const src = typeNow() === 'ha' ? heikin(raw) : raw; const m = k();
    return src.map((x) => ({ timestamp: x.t * 1000, open: x.o * m, high: x.h * m, low: x.l * m, close: x.c * m, volume: x.v }));
  };
  const prec = () => pricePrecision((ctx.price ?? raw[raw.length - 1]?.c ?? 1) * k());
  const fetchC = async (address: string) => toCandles((await ctx.client.launchpadCandles(ctx.chain, address, { interval: st.iv, limit: 800, signal: ctx.signal })).candles);
  const lastBar = (): KLineData | undefined => { const d = chart.getDataList(); return d[d.length - 1]; };
  const showLegend = (b: KLineData | undefined) => {
    if (!b) { legend.replaceChildren(); return; }
    const prev = chart.getDataList()[chart.getDataList().findIndex((x) => x.timestamp === b.timestamp) - 1]; const ch = prev ? ((b.close - prev.close) / prev.close) * 100 : ((b.close - b.open) / (b.open || 1)) * 100; const cls = b.close >= b.open ? 'up' : 'down';
    legend.replaceChildren(h('strong', {}, ctx.symbol), h('span', { class: 'muted' }, ` ${st.iv} `), ...(['open', 'high', 'low', 'close'] as const).flatMap((n) => [h('span', { class: 'muted' }, n[0].toUpperCase() + ' '), h('span', { class: cls }, fmt(b[n]).replace('$', '') + ' ')]), h('span', { class: 'muted' }, 'V '), h('span', {}, usd(b.volume ?? 0) + ' '), h('span', { class: ch >= 0 ? 'up' : 'down' }, `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%`));
  };
  chart.setSymbol({ ticker: ctx.symbol, pricePrecision: prec(), volumePrecision: 0 });
  chart.setPeriod(PERIOD[st.iv]);
  chart.setDataLoader({
    getBars: ({ type, callback }) => {
      if (type !== 'init') { callback([], false); return; }
      const seq = ++loadSeq;
      void (async () => {
        try { raw = await fetchC(ctx.address); if (cmp) { try { cmp.raw = await fetchC(cmp.address); } catch { cmp = null; say('Compare token not read'); } } } catch { raw = []; say('Candles not reachable'); }
        if (destroyed || seq !== loadSeq) { callback([], false); return; }
        callback(view(), false); after();
      })();
    },
    subscribeBar: ({ callback }) => { push = callback; }, unsubscribeBar: () => { push = null; },
  });
  chart.subscribeAction('onCrosshairChange', (d: unknown) => { const b = (d as { kLineData?: KLineData } | undefined)?.kLineData; showLegend(b ?? lastBar()); });
  const redrawStrip = () => { drawStrip(); };
  chart.subscribeAction('onVisibleRangeChange', redrawStrip); chart.subscribeAction('onZoom', redrawStrip); chart.subscribeAction('onScroll', redrawStrip);

  function after() {
    chart.removeIndicator({ name: 'RH_CMP' });
    if (cmp) { const map = rebase(raw, cmp.raw); chart.createIndicator({ name: 'RH_CMP', shortName: `vs ${cmp.symbol}`, paneId: 'candle_pane', extendData: { map } } as never, true); }
    if (first) { first = false; applyInd(); applyType(); applyScale(); restore(); }
    showLegend(lastBar()); drawStrip();
  }
  function applyType() {
    const t = typeNow(); chart.setStyles(styles(t) as never); sel.value = t;
    chart.removeIndicator({ name: 'RH_BASE' }); if (t === 'baseline') chart.createIndicator({ name: 'RH_BASE', paneId: 'candle_pane' } as never, true);
  }
  function applyScale() { chart.overrideYAxis({ name: st.scale === 'log' ? 'logarithm' : st.scale === 'pct' ? 'percentage' : 'normal', paneId: 'candle_pane' } as never); }
  function applyInd() {
    const subs: string[] = [];
    for (const [id, name, main] of IND) { chart.removeIndicator({ name }); if (st.ind.includes(id)) { const pid = chart.createIndicator(main ? ({ name, paneId: 'candle_pane', ...(name === 'MA' ? { calcParams: [20, 50] } : name === 'EMA' ? { calcParams: [12, 26] } : {}) } as never) : (name === 'RSI' ? ({ name, calcParams: [14] } as never) : name === 'VOL' ? ({ name, calcParams: [] } as never) : name), main); if (!main && pid) subs.push(pid); } }
    subPanes = subs; layoutPanes();
  }
  let subPanes: string[] = [];
  /** The candle pane keeps at least half of the plot; indicator panes share the rest (never squeeze the candles). */
  function layoutPanes() {
    const hgt = plot.clientHeight || ctx.height - 120; const sub = subPanes.length ? Math.max(56, Math.min(110, Math.floor((hgt * 0.45) / subPanes.length))) : 0;
    chart.setPaneOptions({ id: 'candle_pane', minHeight: Math.max(140, Math.floor(hgt * 0.5)) });
    for (const id of subPanes) chart.setPaneOptions({ id, height: sub, minHeight: 48 });
  }
  function sync() { ivG.sync(); scG.sync(); mcG.sync(); sel.value = typeNow(); typeLbl.textContent = TYPES.find((x) => x[0] === sel.value)?.[1] ?? 'Candles'; typeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === sel.value))); indBtns.forEach((b) => b.setAttribute('aria-pressed', String(st.ind.includes(b.dataset.id as string)))); rail.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.tool === tool && tool !== ''))); }
  const persist = () => store.set(PREF_KEY, { iv: st.iv, type: st.type, scale: st.scale, ind: st.ind });
  function setIv(i: Interval) { if (st.iv === i) return; st.iv = i; persist(); sync(); chart.setPeriod(PERIOD[i]); }
  function setType(t: CType) { const redo = (t === 'ha') !== (typeNow() === 'ha'); st.type = t; persist(); applyType(); sync(); if (redo) chart.resetData(); }
  function setScale(s: Prefs['scale']) { st.scale = s; persist(); applyScale(); sync(); }
  function setMc(on: boolean) { st.mc = on; sync(); chart.setSymbol({ ticker: ctx.symbol, pricePrecision: prec(), volumePrecision: 0 }); chart.resetData(); }
  function toggleInd(id: string) { st.ind = st.ind.includes(id) ? st.ind.filter((x) => x !== id) : [...st.ind, id]; persist(); applyInd(); sync(); }
  async function setCompare(addr: string) {
    if (!addr) { cmp = null; chart.removeIndicator({ name: 'RH_CMP' }); say('Compare cleared'); return; }
    try {
      const [o, t] = await Promise.all([fetchC(addr), ctx.client.launchpadToken(ctx.chain, addr, ctx.signal)]);
      cmp = { address: addr, symbol: (t as { symbol?: string | null }).symbol ?? 'token', raw: o }; closeMenus(); chart.resetData(); say(`Compared with ${cmp.symbol}`);
    } catch (e) { say((e as { status?: number }).status === 404 ? 'Token not found on this chain' : 'Could not read this token. Try again'); }
  }

  // ---------- drawing ----------
  const handlers = () => ({
    onDrawEnd: (e: { overlay: { id: string } }) => { pending = null; undo.push(e.overlay.id); saveDraw(); pick(''); return false; },
    onPressedMoveEnd: () => { saveDraw(); return false; }, onRemoved: () => { queueMicrotask(saveDraw); return false; },
  });
  function pick(id: string) {
    if (pending) { chart.removeOverlay({ id: pending }); pending = null; }
    tool = id; sync(); if (!id) return;
    const def = TOOLS.find((t) => t[0] === id); if (!def) return;
    let extend: string | undefined; if (id === 'note') { extend = (typeof prompt === 'function' ? prompt('Text', '') : '') || 'Note'; }
    const r = chart.createOverlay({ name: def[1], paneId: 'candle_pane', mode: magnet ? 'weak_magnet' : 'normal', ...(extend ? { extendData: extend } : {}), ...handlers() } as never);
    pending = (Array.isArray(r) ? r[0] : r) ?? null;
  }
  function saveDraw() { store.set(sk, chart.getOverlays().filter((o) => OURS.has(o.name)).map((o) => ({ name: o.name, points: o.points.map((p) => ({ timestamp: p.timestamp, value: p.value })), extendData: o.extendData }))); }
  function restore() { for (const o of store.get<Array<{ name: string; points: Array<{ timestamp: number; value: number }>; extendData?: unknown }>>(sk, [])) { const id = chart.createOverlay({ ...o, paneId: 'candle_pane', ...handlers() } as never); const i = Array.isArray(id) ? id[0] : id; if (i) undo.push(i); } }
  function undoLast() { const id = undo.pop(); if (id) { chart.removeOverlay({ id }); saveDraw(); say('Undone'); } else say('Nothing to undo'); }
  function clearAll() { chart.removeOverlay({ paneId: 'candle_pane' } as never); undo.length = 0; saveDraw(); say('Drawings removed'); }

  // ---------- fills under the chart ----------
  function drawStrip() {
    if (destroyed) return;
    const sec = intervalSec(st.iv); const w = plot.clientWidth;
    const pts = ctx.trades().filter((x) => x.time && x.venue).map((x) => { const p = chart.convertToPixel({ timestamp: Math.floor(x.time! / 1000 / sec) * sec * 1000 }, { paneId: 'candle_pane' }) as { x?: number }; return { x: p.x ?? NaN, venue: x.venue as string, side: x.side ?? 'buy', t: x }; }).filter((p) => Number.isFinite(p.x) && p.x >= 0 && p.x <= w);
    strip.replaceChildren(...groupMarkers(pts).map((g) => {
      const lab = g.items.length === 1 ? `${g.items[0].side === 'buy' ? 'Bought' : 'Sold'} ${g.items[0].t.usd ? usd(g.items[0].t.usd) : ''} at ${g.venues[0][0]}` : `${g.items.length} trades: ${g.venues.map(([n, ct]) => `${ct} at ${n}`).join(', ')}`;
      return h('button', { class: `vm ${g.side}`, type: 'button', style: `left:${g.x}px`, title: lab, 'aria-label': lab }, ...g.venues.slice(0, 3).map(([n]) => ctx.venueMark(n)), g.items.length > 1 ? h('b', {}, String(g.items.length)) : null);
    }));
  }

  // ---------- full screen, share, picture ----------
  const isFull = () => document.fullscreenElement === pro || pro.classList.contains('expand');
  function toggleFull() { fullscreen(!isFull()); }
  function fullscreen(on: boolean) {
    if (on) { if (pro.requestFullscreen) void pro.requestFullscreen().catch(() => pro.classList.add('expand')); else pro.classList.add('expand'); }
    else if (document.fullscreenElement === pro) void document.exitFullscreen(); else pro.classList.remove('expand');
    setTimeout(() => chart.resize(), 60);
  }
  const onFs = () => { pro.classList.toggle('full', document.fullscreenElement === pro); setTimeout(() => { chart.resize(); layoutPanes(); drawStrip(); }, 60); };
  document.addEventListener('fullscreenchange', onFs);
  function shot() { try { const url = chart.getConvertPictureUrl(true, 'jpeg', c.surface); const a = document.createElement('a'); a.href = url; a.download = `${ctx.symbol}-${st.iv}.jpg`; a.click(); say('Picture saved'); } catch { say('Picture not saved'); } }
  async function share() { try { if (navigator.share) { await navigator.share({ title: `${ctx.symbol} on RouterHouse`, url: ctx.shareUrl }); return; } await navigator.clipboard?.writeText(ctx.shareUrl); say('Link copied'); } catch { /* cancelled */ } }

  // ---------- keys, layout ----------
  pro.addEventListener('click', () => closeMenus());
  pro.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement; if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || e.altKey) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'z') { e.preventDefault(); undoLast(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const n = Number(key); if (n >= 1 && n <= 6) { setIv(INTERVALS[n - 1][0]); return; }
    const td = TOOLS.find((x) => x[4] === key); if (td) { pick(td[0]); return; }
    if (key === 'escape') { if (pending || tool) pick(''); closeMenus(); } else if (key === 'c') { const i = TYPES.findIndex((x) => x[0] === typeNow()); setType(TYPES[(i + 1) % TYPES.length][0]); }
    else if (key === 'l') setScale(st.scale === 'log' ? 'auto' : 'log'); else if (key === 'p') setScale(st.scale === 'pct' ? 'auto' : 'pct'); else if (key === 'e') toggleFull();
  });
  const ro = new ResizeObserver((es) => { for (const en of es) { if (en.target === pro) { pro.classList.toggle('narrow', en.contentRect.width < 640); pro.classList.toggle('compact', en.contentRect.width < 1000); } } chart.resize(); drawStrip(); });
  ro.observe(pro);
  sync();

  return {
    destroy() {
      destroyed = true; ro.disconnect(); document.removeEventListener('fullscreenchange', onFs);
      if (document.fullscreenElement === pro) void document.exitFullscreen();
      try { dispose(plot); } catch { /* already gone */ }
      pro.remove(); if (usedSheet && 'adoptedStyleSheets' in root) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => s !== sheet);
    },
    onTrade(x) {
      if (!raw.length) return; raw = bump(raw, x, intervalSec(st.iv)); const v2 = view(); const b = v2[v2.length - 1]; if (b && push) { push(b); showLegend(b); }
      drawStrip();
    },
    refreshTrades: drawStrip,
    fullscreen,
  };
}

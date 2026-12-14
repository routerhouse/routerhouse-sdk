// The chart: TradingView Lightweight Charts (Apache-2.0, attribution kept in the bundle), loaded only when the box
// is on screen with something to draw. Candles, or a stepped area with trade points when candles are sparse.
import { createChart, CandlestickSeries, AreaSeries, HistogramSeries, LineType, CrosshairMode, ColorType, createSeriesMarkers, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import type { Candle, Trade } from './logic.js';

export interface ChartHandle {
  setData(cs: Candle[], opts: { area: boolean }): void;
  setWindow(fromSec: number, toSec: number): void;
  /** Screen x (px) of a unix-seconds time, or null when it is off the visible range. */
  xOf(sec: number): number | null;
  /** Move the last candle (a live trade landed in the current bucket, or opened a new one). */
  update(c: Candle): void;
  /** Pixel position of the last close inside the chart box, or null when off screen. */
  lastPoint(): { x: number; y: number } | null;
  setMarkers(trades: Trade[]): void;
  onRange(fn: () => void): void;
  destroy(): void;
}

const css = (host: HTMLElement, name: string, fb: string) => getComputedStyle(host).getPropertyValue(name).trim() || fb;

export function mountChart(box: HTMLElement, host: HTMLElement, _reduced: boolean): ChartHandle {
  const c = { up: css(host, '--rh-up', '#5BC26A'), down: css(host, '--rh-down', '#FF5C73'), ink: css(host, '--rh-muted', '#B5AA94'), line: css(host, '--rh-line', '#332F25'), accent: css(host, '--rh-accent', '#FD7716'), mono: css(host, '--rh-mono', 'monospace') };
  const chart: IChartApi = createChart(box, {
    autoSize: true,
    layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: c.ink, fontFamily: c.mono, fontSize: 11, attributionLogo: false },
    grid: { vertLines: { color: c.line, style: 3 }, horzLines: { color: c.line, style: 3 } },
    rightPriceScale: { borderColor: c.line, scaleMargins: { top: 0.08, bottom: 0.22 } },
    timeScale: { borderColor: c.line, timeVisible: true, secondsVisible: false, rightOffset: 2 },
    crosshair: { mode: CrosshairMode.Normal },
    handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true },
    localization: { priceFormatter: (p: number) => (p >= 1 ? p.toFixed(2) : p.toPrecision(4)) },
  });
  let main: ISeriesApi<'Candlestick'> | ISeriesApi<'Area'> | null = null;
  let vol: ISeriesApi<'Histogram'> | null = null;
  let mk: { setMarkers(m: Array<{ time: UTCTimestamp; position: 'belowBar' | 'aboveBar'; color: string; shape: 'circle'; size: number }>): void } | null = null;
  const rangeFns: Array<() => void> = [];
  chart.timeScale().subscribeVisibleTimeRangeChange(() => rangeFns.forEach((f) => f()));
  const t = (s: number) => s as UTCTimestamp;
  let last: Candle | null = null; let isArea = false;
  return {
    setData(cs, { area }) {
      if (main) { chart.removeSeries(main); main = null; }
      if (vol) { chart.removeSeries(vol); vol = null; }
      mk = null; last = cs[cs.length - 1] ?? null; isArea = area;
      if (area) {
        const s = chart.addSeries(AreaSeries, { lineColor: c.accent, topColor: c.accent + '33', bottomColor: c.accent + '00', lineWidth: 2, lineType: LineType.WithSteps, priceLineColor: c.accent });
        s.setData(cs.map((x) => ({ time: t(x.t), value: x.c }))); main = s;
      } else {
        const s = chart.addSeries(CandlestickSeries, { upColor: c.up, downColor: c.down, borderVisible: false, wickUpColor: c.up, wickDownColor: c.down, priceLineColor: c.accent });
        s.setData(cs.map((x) => ({ time: t(x.t), open: x.o, high: x.h, low: x.l, close: x.c }))); main = s;
        vol = chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'vol', color: c.ink + '55' });
        chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
        vol.setData(cs.map((x) => ({ time: t(x.t), value: x.v, color: (x.c >= x.o ? c.up : c.down) + '55' })));
      }
    },
    update(x) {
      if (!main) return; last = x;
      if (isArea) (main as ISeriesApi<'Area'>).update({ time: t(x.t), value: x.c });
      else { (main as ISeriesApi<'Candlestick'>).update({ time: t(x.t), open: x.o, high: x.h, low: x.l, close: x.c }); vol?.update({ time: t(x.t), value: x.v, color: (x.c >= x.o ? c.up : c.down) + '55' }); }
    },
    lastPoint() {
      if (!main || !last) return null;
      const x = chart.timeScale().timeToCoordinate(t(last.t)); const y = main.priceToCoordinate(last.c);
      return x === null || y === null ? null : { x: x as number, y: y as number };
    },
    setWindow(from, to) { try { chart.timeScale().setVisibleRange({ from: t(from), to: t(to) }); } catch { chart.timeScale().fitContent(); } },
    xOf(sec) { const x = chart.timeScale().timeToCoordinate(t(sec)); return x === null ? null : (x as number); },
    setMarkers(trades) {
      if (!main) return;
      const items = trades.filter((x) => x.time && x.priceUsd).map((x) => ({ time: t(Math.floor(x.time! / 1000 / 900) * 900), position: (x.side === 'buy' ? 'belowBar' : 'aboveBar') as 'belowBar' | 'aboveBar', color: x.side === 'buy' ? c.up : c.down, shape: 'circle' as const, size: 0.5 }))
        .sort((a, b) => (a.time as number) - (b.time as number));
      if (!mk) mk = createSeriesMarkers(main as ISeriesApi<'Candlestick'>, items) as unknown as typeof mk; else mk!.setMarkers(items);
    },
    onRange(fn) { rangeFns.push(fn); },
    destroy() { chart.remove(); },
  };
}

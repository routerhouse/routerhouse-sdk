// Zayden's price chart (our own product, askzayden.xyz) in the token box. It reads the same RouterHouse trades and candles this box
// reads, so it only needs the chain and the address; it brings its own periods, candle sizes, indicators and drawing. Loaded only
// where Zayden lets a page put it in a frame (zaydenOn in logic.ts). If the frame stays silent, the box shows its own charts.
import { h } from './dom.js';
import { zaydenLook } from './logic.js';
import type { ProHandle } from './pro.js';

export const ZAYDEN = 'https://askzayden.xyz';
/** How long the frame may stay silent before the box shows its own chart. */
export const SILENT_MS = 8000;

export function mountZayden(slot: HTMLElement, o: { host: HTMLElement; chain: string; address: string; symbol: string; period: string; height: number; onSilent: () => void }): ProHandle {
  const css = getComputedStyle(o.host);
  const { look, theme } = zaydenLook((n) => css.getPropertyValue(n));
  const q = new URLSearchParams({ period: o.period, theme, ...(look ? { look } : {}) });
  const frame = h('iframe', { class: 'zc', src: `${ZAYDEN}/embed/pro/chart/${o.chain}/${encodeURIComponent(o.address)}?${q}`, title: `${o.symbol} price chart in US dollars`, allow: 'fullscreen; clipboard-write', referrerpolicy: 'origin' }) as HTMLIFrameElement;
  frame.style.height = `${o.height}px`;
  let heard = false;
  const hear = (e: MessageEvent) => { // only the frame itself, on Zayden's own address
    if (e.source !== frame.contentWindow || e.origin !== ZAYDEN) return;
    const m = e.data as { zaydenChart?: unknown; height?: unknown } | null;
    if (m?.zaydenChart !== 'height' || typeof m.height !== 'number' || !(m.height > 0 && m.height < 4000)) return;
    heard = true; frame.style.height = `${Math.ceil(m.height)}px`;
  };
  const off = () => { removeEventListener('message', hear); clearTimeout(timer); };
  const timer = setTimeout(() => { if (!heard) { off(); o.onSilent(); } }, SILENT_MS);
  addEventListener('message', hear);
  slot.replaceChildren(frame);
  return { destroy() { off(); frame.remove(); }, onTrade() { /* it reads the trades itself */ }, refreshTrades() { /* same */ }, fullscreen() { /* its own button */ } };
}

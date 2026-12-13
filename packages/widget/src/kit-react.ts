// React wrappers of the Kit elements. Attributes go through as attributes; objects (tokens, safety, quote) and event
// handlers are set on the element in effects.
import { createElement, useEffect, useRef } from 'react';
import type { Quote, Safety } from '@routerhouse/sdk';
import { defineRouterHouseKit, type KitToken } from './kit.js';

type Common = { theme?: 'dark' | 'light'; accent?: 'ember' | 'lime' | 'rail'; className?: string; style?: Record<string, string | number> };
type Handler = (e: CustomEvent) => void;

function useKit(tag: string, attrs: Record<string, string | number | boolean | undefined>, props: Record<string, unknown>, events: Record<string, Handler | undefined>, common: Common) {
  defineRouterHouseKit();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { const n = ref.current as unknown as Record<string, unknown> | null; if (n) for (const [k, v] of Object.entries(props)) if (v !== undefined) n[k] = v; });
  useEffect(() => {
    const n = ref.current; if (!n) return;
    const ls = Object.entries(events).filter(([, f]) => f).map(([k, f]) => { const h = (e: Event) => f!(e as CustomEvent); n.addEventListener(k, h); return () => n.removeEventListener(k, h); });
    return () => ls.forEach((x) => x());
  }, Object.values(events));
  const a: Record<string, string> = {};
  for (const [k, v] of Object.entries({ ...attrs, theme: common.theme, accent: common.accent }) as Array<[string, string | number | boolean | undefined]>) if (v !== undefined && v !== false) a[k] = v === true ? '' : String(v);
  return createElement(tag, { ref, class: common.className, style: common.style, ...a });
}

export function RouterHouseTokenPicker(p: Common & { chain?: number; selected?: string; placeholder?: string; tokens?: KitToken[]; safety?: Safety | null; onSelect?: Handler }) {
  return useKit('routerhouse-token-picker', { chain: p.chain, selected: p.selected, placeholder: p.placeholder }, { tokens: p.tokens, safety: p.safety }, { 'routerhouse:token-select': p.onSelect }, p);
}
export function RouterHouseChainPicker(p: Common & { selected?: number; apiKey?: string; baseUrl?: string; onSelect?: Handler; onChains?: Handler }) {
  return useKit('routerhouse-chain-picker', { selected: p.selected, 'api-key': p.apiKey, 'base-url': p.baseUrl }, {}, { 'routerhouse:chain-select': p.onSelect, 'routerhouse:chains': p.onChains }, p);
}
export function RouterHouseRoute(p: Common & { quote: Quote | null; outDecimals?: number; outSymbol?: string; maxVenues?: number }) {
  return useKit('routerhouse-route', { 'out-decimals': p.outDecimals, 'out-symbol': p.outSymbol, 'max-venues': p.maxVenues }, { quote: p.quote }, {}, p);
}
export function RouterHouseOrderStatus(p: Common & { tx?: string; chain?: number; apiKey?: string; baseUrl?: string; interval?: number; timeout?: number; doneAfter?: number; toast?: boolean; onStatus?: Handler; onDone?: Handler; onFailed?: Handler; onTimeout?: Handler }) {
  return useKit('routerhouse-order-status', { tx: p.tx, chain: p.chain, 'api-key': p.apiKey, 'base-url': p.baseUrl, interval: p.interval, timeout: p.timeout, 'done-after': p.doneAfter, toast: p.toast },
    {}, { 'routerhouse:status': p.onStatus, 'routerhouse:done': p.onDone, 'routerhouse:failed': p.onFailed, 'routerhouse:status-timeout': p.onTimeout }, p);
}
/** Integrator fee preview: open on Base, BNB Chain, Robinhood Chain by default; `v2Chains` replaces that list (e.g. from chains()). */
export function RouterHouseFee(p: Common & { bps?: number; chain?: number; amountUsd?: number; v2Chains?: number[] }) {
  return useKit('routerhouse-fee', { bps: p.bps, chain: p.chain, 'amount-usd': p.amountUsd, 'v2-chains': p.v2Chains?.join(',') }, {}, {}, p);
}

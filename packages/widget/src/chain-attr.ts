// The `chain` attribute as a chain id: a number, or one of the names base, bnb, robinhood, elysium, anubis. Not set = Base (8453).
// Anything else is 0, "no chain". It never becomes another chain: that would offer a trade nobody asked for (2026-12-27).
import { CHAIN_IDS } from '@routerhouse/sdk';

export function chainAttr(e: Element): number {
  const v = e.getAttribute('chain') ?? '8453';
  return Number((CHAIN_IDS as Record<string, number>)[v.toLowerCase()] ?? v) || 0;
}
/** What the box says instead of a swap form; the wrong value goes to the browser console. */
export function notAvailable(what: string, value: string | null | false): string {
  const text = `This ${what} is not available in this box yet`;
  if (value !== false) console.warn('RouterHouse:', text, value);
  return text;
}

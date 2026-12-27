// The `chain` attribute as a chain id: a number, or one of the names base, bnb, robinhood, elysium, anubis. Not set = Base (8453).
// Anything else is 0, "no chain". It never becomes another chain: that would offer a trade nobody asked for (2026-12-27).
import { CHAIN_IDS } from '@routerhouse/sdk';

export function chainAttr(e: Element): number {
  const v = (e.getAttribute('chain') ?? '8453').trim().toLowerCase();
  return Number((CHAIN_IDS as Record<string, number>)[v] ?? v) || 0;
}
/** What the box says instead of a swap form. */
export const notAvailable = (what: string) => `This ${what} is not available in this box yet`;
export const warnUnknown = (tag: string, what: string, value: string | null) => console.warn(`<${tag}>: unknown ${what} "${value}". No swap form is shown. Docs: https://docs.routerhouse.xyz/widget/`);

import { createElement, useEffect, useRef } from 'react';
import type { TokenInfo } from '@routerhouse/sdk';
import { defineRouterHouseSwap } from './element.js';
import { defineRouterHouseBuy } from './buy.js';

export interface RouterHouseSwapProps {
  /** A chain id, or 'solana'. */
  chain?: number | 'solana'; sell?: string; buy?: string; amount?: string; apiKey?: string; baseUrl?: string;
  theme?: 'dark' | 'light'; accent?: 'ember' | 'lime' | 'rail';
  /** 'buy': the visitor cannot change the token bought (nor the chain); 'pair': nor the token sold. */
  lock?: 'buy' | 'pair';
  /** Coin facts card (price, market cap, liquidity, 24 h chart): on with a lock, 'on' / 'off' to force. */
  facts?: 'on' | 'off';
  /** Share button on the facts card ('off' hides it). */
  share?: 'on' | 'off';
  /** Site fee in basis points (50 = 0.5 %), taken from the coin sold (or from the SOL bought) in the same transaction. */
  feeBps?: number; feeRecipient?: string;
  /** On Solana the site fee goes to this Solana wallet. */
  feeRecipientSolana?: string;
  /** Your 0x wallet: 10 % of RouterHouse's own router fee on swaps made in the box is booked to it. The visitor pays nothing extra. */
  referral?: string;
  /** The same on Solana: your Solana wallet. */
  referralSolana?: string;
  /** Your own Solana node for the test run before the wallet opens (optional). */
  solanaRpc?: string;
  tokens?: Record<number, TokenInfo[]>;
  onQuote?(e: CustomEvent): void; onSent?(e: CustomEvent): void; onDone?(e: CustomEvent): void; onError?(e: CustomEvent): void; onFacts?(e: CustomEvent): void;
  className?: string; style?: Record<string, string | number>;
}

function useEvents(ref: { current: HTMLElement | null }, pairs: Array<[string, ((e: CustomEvent) => void) | undefined]>) {
  useEffect(() => {
    const n = ref.current; if (!n) return;
    const ls = pairs.filter(([, f]) => f).map(([k, f]) => { const h = (e: Event) => f!(e as CustomEvent); n.addEventListener(k, h); return () => n.removeEventListener(k, h); });
    return () => ls.forEach((x) => x());
  }, pairs.map(([, f]) => f));
}
const attrsOf = (o: Record<string, string | number | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));

/** React wrapper of <routerhouse-swap>. */
export function RouterHouseSwap(p: RouterHouseSwapProps) {
  defineRouterHouseSwap();
  const ref = useRef<HTMLElement & { tokens?: Record<number, TokenInfo[]> }>(null);
  useEffect(() => { if (ref.current && p.tokens) { ref.current.tokens = p.tokens; ref.current.setAttribute('chain', String(p.chain ?? 8453)); } }, [p.tokens]);
  useEvents(ref, [['routerhouse:quote', p.onQuote], ['routerhouse:sent', p.onSent], ['routerhouse:done', p.onDone], ['routerhouse:error', p.onError], ['routerhouse:facts', p.onFacts]]);
  const attrs = attrsOf({ chain: p.chain, sell: p.sell, buy: p.buy, amount: p.amount, 'api-key': p.apiKey, 'base-url': p.baseUrl, theme: p.theme, accent: p.accent, lock: p.lock, facts: p.facts, share: p.share, 'fee-bps': p.feeBps, 'fee-recipient': p.feeRecipient, 'fee-recipient-solana': p.feeRecipientSolana, referral: p.referral, 'referral-solana': p.referralSolana, 'solana-rpc': p.solanaRpc });
  return createElement('routerhouse-swap', { ref, class: p.className, style: p.style, ...attrs });
}

export interface RouterHouseBuyProps {
  /** A chain id, or 'solana'. */
  chain?: number | 'solana'; buy: string; sell?: string; amount?: string; apiKey?: string; baseUrl?: string;
  theme?: 'dark' | 'light'; accent?: 'ember' | 'lime' | 'rail'; label?: string; share?: 'on' | 'off';
  feeBps?: number; feeRecipient?: string;
  /** On Solana the site fee goes to this Solana wallet. */
  feeRecipientSolana?: string;
  /** Your 0x wallet: 10 % of RouterHouse's own router fee on swaps made in the box is booked to it. The visitor pays nothing extra. */
  referral?: string;
  /** The same on Solana: your Solana wallet. */
  referralSolana?: string;
  /** Your own Solana node for the test run before the wallet opens (optional). */
  solanaRpc?: string;
  onOpen?(e: CustomEvent): void; onSent?(e: CustomEvent): void;
  className?: string; style?: Record<string, string | number>;
}

/** React wrapper of <routerhouse-buy>: a "Buy $SYMBOL" button that opens the swap sheet with the pair locked. */
export function RouterHouseBuy(p: RouterHouseBuyProps) {
  defineRouterHouseBuy();
  const ref = useRef<HTMLElement>(null);
  useEvents(ref, [['routerhouse:open', p.onOpen], ['routerhouse:sent', p.onSent]]);
  const attrs = attrsOf({ chain: p.chain, buy: p.buy, sell: p.sell, amount: p.amount, 'api-key': p.apiKey, 'base-url': p.baseUrl, theme: p.theme, accent: p.accent, label: p.label, share: p.share, 'fee-bps': p.feeBps, 'fee-recipient': p.feeRecipient, 'fee-recipient-solana': p.feeRecipientSolana, referral: p.referral, 'referral-solana': p.referralSolana, 'solana-rpc': p.solanaRpc });
  return createElement('routerhouse-buy', { ref, class: p.className, style: p.style, ...attrs });
}
export { RouterHouseSwapElement, defineRouterHouseSwap, discoverWallets } from './element.js';
export { RouterHouseBuyElement, defineRouterHouseBuy } from './buy.js';

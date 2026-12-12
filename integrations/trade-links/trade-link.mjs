// A "Trade on RouterHouse" link for token pages, explorers, bots and trackers. Pure function, no network.
// The link opens the RouterHouse app with the chain and pair filled in; the visitor's own wallet signs there.
// Format read from the live app (app.routerhouse.xyz /site/swap.js, pairFromQuery) on 2026-12-12:
//   https://app.routerhouse.xyz/?chain=<slug>&in=<symbol|address>&out=<symbol|address>[&amount=<decimal>]
const APP = 'https://app.routerhouse.xyz/';
export const CHAIN_SLUGS = { 8453: 'base', 56: 'bnb', 4663: 'robinhood', 99901: 'elysium', 6714: 'anubis', solana: 'solana' };
const EVM = /^0x[0-9a-fA-F]{40}$/;
const SOL = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SYMBOL = /^[A-Za-z0-9.]{1,12}$/;

/**
 * @param {{ chain: number|string, buy: string, sell?: string, amount?: string, utmSource?: string }} p
 *   chain: a chain id (8453, 56, 4663, 99901, 6714) or "solana"; buy / sell: a token address (or a symbol the app
 *   lists, such as ETH or USDC); sell defaults to the chain's native coin in the app; amount is a decimal string
 *   of the sell token.
 * @returns {string} the link
 */
export function tradeLink({ chain, buy, sell, amount, utmSource }) {
  const slug = CHAIN_SLUGS[chain] ?? (Object.values(CHAIN_SLUGS).includes(chain) ? chain : null);
  if (!slug) throw new Error(`unknown chain: ${chain}`);
  const token = (v, name) => {
    const ok = slug === 'solana' ? SOL.test(v) || SYMBOL.test(v) : EVM.test(v) || SYMBOL.test(v);
    if (!ok) throw new Error(`${name} is not a token address or symbol on ${slug}: ${v}`);
    return v;
  };
  const q = new URLSearchParams({ chain: slug });
  if (sell) q.set('in', token(sell, 'sell'));
  q.set('out', token(buy, 'buy'));
  if (amount !== undefined) {
    if (!/^\d+(\.\d+)?$/.test(String(amount))) throw new Error(`amount must be a decimal string: ${amount}`);
    q.set('amount', String(amount));
  }
  if (utmSource) {
    if (!/^[a-z0-9_-]{1,40}$/.test(utmSource)) throw new Error('utmSource: lowercase letters, digits, - and _ only');
    q.set('utm_source', utmSource);
  }
  return `${APP}?${q}`;
}

/** URL template for sites that fill placeholders themselves (explorers, trackers). */
export function tradeLinkTemplate(chain, { utmSource } = {}) {
  const slug = CHAIN_SLUGS[chain];
  if (!slug) throw new Error(`unknown chain: ${chain}`);
  return `${APP}?chain=${slug}&out={tokenAddress}${utmSource ? `&utm_source=${utmSource}` : ''}`;
}

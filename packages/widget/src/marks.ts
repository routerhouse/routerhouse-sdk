// Official chain and venue marks as served by routerhouse.xyz (each owner's own file, unchanged; SOURCES.md +
// SHA256SUMS on that host). Pure functions, no state: the swap widget imports only what it draws.
export const MARKS_BASE = 'https://routerhouse.xyz';
const CHAIN_FILES: Record<number, string> = { 1: 'ethereum', 56: 'bnb', 4663: 'robinhood', 6714: 'anubis', 8453: 'base', 99901: 'elysium' };
const VENUE_FILES: Array<[RegExp, string]> = [[/uniswap/i, 'uniswap.svg'], [/pancake/i, 'pancakeswap.svg'], [/aerodrome|slipstream/i, 'aerodrome.png'], [/ramses/i, 'ramses.png'], [/gully/i, 'gully-core.svg'], [/peddle/i, 'peddleswap.png'], [/elyspump/i, 'elyspump.svg'], [/deep/i, 'deep.png'], [/raydium/i, 'raydium.png'], [/meteora/i, 'meteora.svg']];
/** routerhouse.xyz's file for a chain id ('solana' too), or null. */
export const routerHouseChainMark = (chainId: number | 'solana'): string | null => chainId === 'solana' ? `${MARKS_BASE}/chains/solana.svg` : CHAIN_FILES[chainId] ? `${MARKS_BASE}/chains/${CHAIN_FILES[chainId]}.svg` : null;
/** routerhouse.xyz's file for a venue id or name (UNISWAP_V3, "PancakeSwap v3", DeepSwap, ...), or null. */
export const routerHouseVenueMark = (venue: string): string | null => { const f = VENUE_FILES.find(([re]) => re.test(venue)); return f ? `${MARKS_BASE}/marks/venues/${f[1]}` : null; };

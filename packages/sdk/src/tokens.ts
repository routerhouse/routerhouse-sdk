import type { Address } from './types.js';
import { FALLBACK_CHAINS, type ChainIdentity } from './chains.generated.js';

export interface TokenInfo { address: Address; symbol: string; decimals: number }

const NATIVE_ADDR: Address = '0x0000000000000000000000000000000000000000';

/**
 * A few tokens per chain so a widget or CLI can start without a token list. Read from the Gully Core price service's
 * quote-token table (2026-12-08); Robinhood USDG from Tendra's mainnet record. A chain the API serves but this table
 * does not list still works: its native coin resolves from the chain list, and any token works by address.
 */
export const DEFAULT_TOKENS: Record<number, TokenInfo[]> = {
  8453: [
    { address: '0x0000000000000000000000000000000000000000', symbol: 'ETH', decimals: 18 },
    { address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', symbol: 'USDC', decimals: 6 },
    { address: '0x4200000000000000000000000000000000000006', symbol: 'WETH', decimals: 18 },
  ],
  56: [
    { address: '0x0000000000000000000000000000000000000000', symbol: 'BNB', decimals: 18 },
    { address: '0x55d398326f99059ff775485246999027b3197955', symbol: 'USDT', decimals: 18 },
    { address: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', symbol: 'USDC', decimals: 18 },
    { address: '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c', symbol: 'WBNB', decimals: 18 },
  ],
  4663: [
    { address: '0x0000000000000000000000000000000000000000', symbol: 'ETH', decimals: 18 },
    { address: '0x5fc5360d0400a0fd4f2af552add042d716f1d168', symbol: 'USDG', decimals: 6 },
    { address: '0x0bd7d308f8e1639fab988df18a8011f41eacad73', symbol: 'WETH', decimals: 18 },
  ],
  99901: [
    { address: '0x0000000000000000000000000000000000000000', symbol: 'HYPE', decimals: 18 },
    { address: '0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65', symbol: 'USDC', decimals: 6 },
    { address: '0xba876237b0f021a6c6d852d6c26e107997cc5e81', symbol: 'WHYPE', decimals: 18 },
  ],
  6714: [
    { address: '0x0000000000000000000000000000000000000000', symbol: 'gasDAI', decimals: 18 },
    { address: '0x83fd06f0846d9d90b3016bf670efe2e0b11cde14', symbol: 'DAI', decimals: 18 },
  ],
};

/**
 * Chain names from the generated fallback list. Prefer the live list (`client.getChains()` with `chainName(id, chains)`):
 * a chain the API adds shows up there without an SDK update.
 */
export const CHAIN_NAMES: Readonly<Record<number, string>> = Object.fromEntries(FALLBACK_CHAINS.map((c) => [c.chainId, c.name]));

function find(chainId: number, chains?: readonly ChainIdentity[]): ChainIdentity | undefined {
  return (chains ?? FALLBACK_CHAINS).find((c) => c.chainId === chainId) ?? FALLBACK_CHAINS.find((c) => c.chainId === chainId);
}

/** The chain's name from `chains` (the live list) or the fallback, or "Chain <id>" when neither knows it. */
export function chainName(chainId: number, chains?: readonly ChainIdentity[]): string {
  return find(chainId, chains)?.name ?? `Chain ${chainId}`;
}

/** Tokens to offer on a chain: the default list, or the native coin alone for a chain only the chain list knows. */
export function tokensFor(chainId: number, chains?: readonly ChainIdentity[]): TokenInfo[] {
  const list = DEFAULT_TOKENS[chainId];
  if (list?.length) return list;
  const c = find(chainId, chains);
  return c && c.family === 'evm' ? [{ address: NATIVE_ADDR, symbol: c.nativeToken, decimals: 18 }] : [];
}

/**
 * Resolve "ETH", "usdc", "native" or an address on a chain. The native coin also resolves by the symbol the chain list
 * gives; pass the live list (`await client.getChains()`) to cover chains added after this SDK was built.
 */
export function resolveToken(chainId: number, s: string, chains?: readonly ChainIdentity[]): TokenInfo | null {
  const list = DEFAULT_TOKENS[chainId] ?? [];
  const lower = s.toLowerCase();
  if (/^0x[0-9a-fA-F]{40}$/.test(s)) {
    const hit = list.find((t) => t.address.toLowerCase() === lower);
    if (hit) return hit;
    return lower === NATIVE_ADDR ? tokensFor(chainId, chains).find((t) => t.address === NATIVE_ADDR) ?? null : null;
  }
  const hit = list.find((t) => t.symbol.toLowerCase() === lower);
  if (hit) return hit;
  const c = find(chainId, chains);
  if (c && c.family === 'evm' && (lower === 'native' || lower === c.nativeToken.toLowerCase())) {
    return { address: NATIVE_ADDR, symbol: c.nativeToken, decimals: 18 };
  }
  return null;
}

/** A few Solana mints so a CLI or widget can start without a token list (decimals read from mainnet 2026-12-09). */
export interface SolanaTokenInfo { mint: string; symbol: string; decimals: number }
export const SOLANA_TOKENS: SolanaTokenInfo[] = [
  { mint: 'So11111111111111111111111111111111111111112', symbol: 'SOL', decimals: 9 },
  { mint: 'DpyVL7crxmDAgKuCZ6heGVkPzGAWyx7fkRDRrASadeep', symbol: 'DEEP', decimals: 6 },
  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', decimals: 6 },
];
/** Resolve "SOL", "deep" or a known base58 mint on Solana. Unknown mints need their decimals from the caller. */
export function resolveSolanaToken(s: string): SolanaTokenInfo | null {
  const lower = s.toLowerCase();
  return SOLANA_TOKENS.find((t) => t.symbol.toLowerCase() === lower || t.mint === s) ?? null;
}

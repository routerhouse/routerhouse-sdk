// The words and sums of the Solana swap box, without a page: tested in Node.
import { formatUnits, bps } from '@routerhouse/sdk';

export interface SolToken { mint: string; symbol: string; decimals: number; logo?: string | null; program?: string | null; note?: string }
export const SOL = 'So11111111111111111111111111111111111111112';
export const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
/** What the picker opens with; everything else comes from the search, a pasted mint, or DEEP's open curves and pools. */
export const SOL_TOKENS: readonly SolToken[] = [
  { mint: SOL, symbol: 'SOL', decimals: 9 },
  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', decimals: 6 },
  { mint: 'DpyVL7crxmDAgKuCZ6heGVkPzGAWyx7fkRDRrASadeep', symbol: 'DEEP', decimals: 6 },
  { mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', symbol: 'USDT', decimals: 6 },
];
export const isMint = (v: string | null | undefined): v is string => !!v && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
/** Base units to text with at most `n` digits after the point; a small amount keeps its first digits. */
export function amt(raw: bigint | string, dec: number, n = 6): string {
  const s = formatUnits(raw, dec, dec); const [a, f = ''] = s.split('.');
  const lead = a === '0' ? (/^0*/.exec(f)?.[0].length ?? 0) : 0;
  const cut = f.slice(0, Math.max(n, lead + 3)).replace(/0+$/, '');
  return a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (cut ? `.${cut}` : '');
}
export const pc = (b: number) => (b > 0 && b < 1 ? 'under 0.01%' : bps(Math.round(b)));

export type SolFee = { state: 'none' | 'over' | 'norecipient' | 'ok' | 'skipped'; bps: number; text: string; to?: string; mode?: 'inputMint' | 'outputMint'; inSol?: boolean };
/** The site's own fee on Solana. In SOL it goes to the site's wallet; for a pair without SOL to that wallet's account of the coin sold. */
export function solSiteFee(feeBps: string | null, to: string | null, sell: string, buy: string, maxBps = 1000): SolFee {
  const n = Number(feeBps ?? ''); if (!Number.isFinite(n) || n <= 0) return { state: 'none', bps: 0, text: '' };
  const t = `Site fee ${pc(n)}`;
  if (!Number.isInteger(n) || n > maxBps) return { state: 'over', bps: n, text: `${t} refused: whole numbers up to ${maxBps} (${pc(maxBps)}).` };
  if (!isMint(to)) return { state: 'norecipient', bps: n, text: `${t} not sent: fee-recipient-solana is not a Solana wallet.` };
  return { state: 'ok', bps: n, to, mode: sell !== SOL && buy === SOL ? 'outputMint' : 'inputMint', inSol: sell === SOL || buy === SOL, text: `${t}, paid to ${short(to)} in the same transaction` };
}

/** The wallet apps whose own docs give a link that opens a page on Solana in them (Phantom's browser; Trust's coin_id 501). */
export const phoneLinks = (u: string) => [
  { id: 'trust', name: 'Trust Wallet', href: `https://link.trustwallet.com/open_url?coin_id=501&url=${encodeURIComponent(u)}` },
  { id: 'phantom', name: 'Phantom', href: `https://phantom.com/ul/browse/${encodeURIComponent(u)}?ref=${encodeURIComponent(new URL(u).origin)}` },
];

/** Price impact in words. From 1 % a warning, from 15 % the person has to say yes. */
export function impactOf(q: { priceImpactBps?: number | null; priceImpact?: { verdict?: string } | null }): { bps: number | null; text: string; level: '' | 'warn' | 'bad' } {
  const b = q.priceImpactBps; if (b === null || b === undefined || !Number.isFinite(Number(b)) || q.priceImpact?.verdict === 'unknown') return { bps: null, text: 'not known', level: 'warn' };
  const n = Math.max(0, Number(b)); return { bps: n, text: n === 0 ? 'under 0.01%' : pc(n), level: n >= 1500 ? 'bad' : n >= 100 ? 'warn' : '' };
}

/** A failed test run, in words. */
export function simWords(err: unknown): string {
  const s = JSON.stringify(err ?? ''); const c = Number(/"Custom":(\d+)/.exec(s)?.[1] ?? NaN);
  if (c === 1 || /InsufficientFunds|AccountNotFound/i.test(s)) return 'Your wallet does not hold enough for this swap and its network fee.';
  if (c === 17) return 'Your account of this token is frozen by its issuer.';
  if (/BlockhashNotFound/.test(s)) return 'This price has expired. Ask for a new one.';
  return 'A test run of this swap failed just now, so it was not sent to your wallet. Try again: the price may have moved.';
}

/** True only when the wallet says the person refused. "Transaction rejected" can also be the network, after sending. */
export function saidNo(e: unknown): boolean {
  const x = e as { code?: unknown; message?: unknown } | null | undefined;
  return x?.code === 4001 || /\buser (has )?(reject|den|declin|cancel)|(reject|deni|declin|cancel)\w* by (the )?user/i.test(String(x?.message ?? ''));
}
/** From here a trade needs the person's own yes to the loss. */
export const IMPACT_ASK_BPS = 1500;
/** How long the review may wait for a yes, in ms: the time the order says, less what the wallet and the last check need. */
export const reviewMs = (signWithinSeconds: unknown): number => { const s = Number(signWithinSeconds); return (Number.isFinite(s) && s > 0 ? Math.min(45, Math.max(1, s - 4)) : 20) * 1000; };

const WORDS: Record<string, string> = {
  NO_ROUTE: 'No route for this pair and amount.', ROUTE_NOT_FOUND: 'No route for this pair and amount.', INSUFFICIENT_BALANCE: 'Your wallet does not hold enough for this swap.',
  RATE_LIMITED: 'Too many requests just now. Try again in a moment.', BUSY: 'Busy just now. Try again in a moment.', NETWORK: 'The quote cannot be reached. Check your connection.', TIMEOUT: 'The answer took too long. Try again.',
};
export function errWords(e: unknown): string {
  const x = e as { code?: unknown; message?: string; name?: string };
  if (saidNo(e)) return 'You declined in your wallet. Nothing was sent.';
  return WORDS[String(x?.code)] ?? (x?.message ? String(x.message).slice(0, 240) : 'Something went wrong. Nothing was sent.');
}

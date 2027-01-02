// The phone wallets with their official marks, for a site that draws its own list. The swap box itself takes the links from
// phone-links.ts and loads the marks only when it shows them (marks-load.ts).
import { WALLET_MARKS } from './wallet-marks.js';
import { phoneLinks, type PhoneLink } from './phone-links.js';

export interface PhoneWallet extends PhoneLink { mark: string }

/** the phone wallets for an EVM chain id, each with its link to `url` (null = copy the link instead) */
export const phoneWallets = (chainId: number, url: string): PhoneWallet[] => phoneLinks(chainId, url).map((w) => ({ ...w, mark: WALLET_MARKS[w.id] ?? '' }));

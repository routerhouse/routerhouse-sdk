// npm: the wallet marks are in the package. The script builds swap this file (scripts/bundle.mjs): the marks are big and only shown in the phone list.
import { WALLET_MARKS } from './wallet-marks.js';
export const loadMarks = (): Promise<Record<string, string>> => Promise.resolve(WALLET_MARKS);

// Token script: the wallet marks are a chunk of their own.
export const loadMarks = (): Promise<Record<string, string>> => import('./wallet-marks.js').then((m) => m.WALLET_MARKS);

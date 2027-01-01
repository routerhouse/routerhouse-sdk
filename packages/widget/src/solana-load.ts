// npm: the Solana part of the box is a file of its own, loaded the first time a box is on Solana.
export const loadSolana = (): Promise<typeof import('./solana-box.js')> => import('./solana-box.js');

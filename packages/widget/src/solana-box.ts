// The Solana part of the swap box as its own file (dist/solana-box.js): a bundler loads it only when a box is on Solana.
export { mountSolana } from './solana/box.js';
export type { SolHost, SolPanel } from './solana/box.js';

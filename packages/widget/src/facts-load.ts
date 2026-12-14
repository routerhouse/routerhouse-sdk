// How the swap box gets the coin facts card (src/facts-ui.ts): on demand, as its own chunk. The one-file swap script
// (scripts/bundle.mjs) swaps this file for facts-load-static.ts, which holds the card in the same file (no chunk there).
export const loadFactsUi = (): Promise<typeof import('./facts-ui.js')> => import('./facts-ui.js');

// Script tag: the Solana part sits beside the widget and is loaded the first time a box is on Solana.
import { loadPart } from './part-load.js';
export const loadSolana = () => loadPart<typeof import('./solana-box.js')>('solana');

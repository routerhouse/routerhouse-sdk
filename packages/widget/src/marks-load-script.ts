// Script tag: the wallet marks are a file beside the widget, loaded when the phone list opens.
import { loadPart } from './part-load.js';
export const loadMarks = (): Promise<Record<string, string>> => loadPart<typeof import('./wallet-marks.js')>('marks').then((m) => m.WALLET_MARKS);

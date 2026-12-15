import * as ui from './facts-ui.js';
export const loadFactsUi = (): Promise<typeof ui> => Promise.resolve(ui);

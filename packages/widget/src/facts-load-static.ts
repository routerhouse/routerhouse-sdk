// Only what the swap box uses, by name: a whole-module import makes the bundler keep a getter per export.
import { FACTS_CSS, factsCard, shareUrl } from './facts-ui.js';
export const loadFactsUi = async () => ({ FACTS_CSS, factsCard, shareUrl });

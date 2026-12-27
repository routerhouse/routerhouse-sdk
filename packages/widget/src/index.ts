export { RouterHouseSwapElement, defineRouterHouseSwap, discoverWallets, siteFee } from './element.js';
export { RouterHouseBuyElement, defineRouterHouseBuy } from './buy.js';
export { readFacts, readToken, type CoinFacts } from './facts.js';
export { usd, pct, shareUrl } from './facts-ui.js';
export { phoneWallets, type PhoneWallet } from './phone.js';
import { defineRouterHouseSwap } from './element.js';
import { defineRouterHouseBuy } from './buy.js';
defineRouterHouseSwap();
defineRouterHouseBuy();

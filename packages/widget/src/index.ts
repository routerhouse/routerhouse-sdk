export { RouterHouseSwapElement, defineRouterHouseSwap, discoverWallets, siteFee } from './element.js';
export { RouterHouseBuyElement, defineRouterHouseBuy } from './buy.js';
export { readFacts, usd, pct, shareUrl, type CoinFacts } from './facts.js';
export { phoneWallets, type PhoneWallet } from './phone.js';
import { defineRouterHouseSwap } from './element.js';
import { defineRouterHouseBuy } from './buy.js';
defineRouterHouseSwap();
defineRouterHouseBuy();

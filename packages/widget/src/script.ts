// The script build: defines the elements, without the exports nobody can reach from a script tag (src/index.ts, for npm).
import { defineRouterHouseSwap } from './element.js';
import { defineRouterHouseBuy } from './buy.js';
defineRouterHouseSwap();
defineRouterHouseBuy();

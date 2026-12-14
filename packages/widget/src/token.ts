// Entry of the token box: `import '@routerhouse/widget/token'`, or the script tag (an ES module with a lazy chart chunk beside it).
export { RouterHouseTokenElement, defineRouterHouseToken } from './token/element.js';
export * as tokenLogic from './token/logic.js';
import { defineRouterHouseToken } from './token/element.js';
defineRouterHouseToken();

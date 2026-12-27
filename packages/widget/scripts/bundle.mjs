// The widget's three browser bundles (swap script, kit script, token box ES module with lazy chunks), built with esbuild.
// The only step beyond the plain CLI build: the CSS template strings in src/styles.ts, src/facts-ui.ts, src/token/css.ts and
// src/token/procss.ts are minified by esbuild's CSS minifier before bundling (smaller scripts, same rules).
import { build, transform } from 'esbuild';
import { readFileSync } from 'node:fs';

const cssPlugin = {
  name: 'minify-css-templates',
  setup(b) {
    b.onLoad({ filter: /src[\\/](styles|facts-ui|buy|token[\\/]css|token[\\/]procss)\.ts$/ }, async (a) => {
      const src = readFileSync(a.path, 'utf8').replace(/\r\n/g, '\n');
      const m = src.match(/^((?:export )?const \w+ = `)([\s\S]*?)(`;)$/m);
      if (!m || /\$\{|\\/.test(m[2])) throw new Error(`${a.path}: expected one plain CSS template (no \${} and no backslashes)`);
      const { code } = await transform(m[2], { loader: 'css', minify: true });
      return { contents: src.replace(m[0], () => m[1] + code.trim().replace(/(--[\w-]+): +/g, '$1:') + m[3]), loader: 'ts' };
    });
  },
};
// the one-file swap script holds the facts card inline (a lazy chunk cannot exist in an IIFE)
const inlineFacts = { name: 'inline-facts', setup(b) { b.onResolve({ filter: /facts-load\.js$/ }, (a) => ({ path: new URL('../src/facts-load-static.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') })); } };
// The boxes never open the order stream (a WebSocket for servers with a key), so its code stays out of the browser files. The SDK is
// bundled from its source for this; the client's own method then says so.
const sdkPart = (p) => new URL(p, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const noStream = { name: 'no-order-stream', setup(b) {
  b.onResolve({ filter: /^@routerhouse\/sdk$/ }, () => ({ path: sdkPart('../../sdk/src/index.ts'), sideEffects: false }));
  b.onResolve({ filter: /^\.\/stream\.js$/ }, () => ({ path: 'stream', namespace: 'no-stream' }));
  b.onLoad({ filter: /.*/, namespace: 'no-stream' }, () => ({ contents: "export const openOrderStream = () => { throw new Error('RouterHouse: use @routerhouse/sdk for the order stream'); };", loader: 'js' }));
} };
// private member names of the widget's own classes (never read from outside, never an API field): shortened in the bundles
const PRIVATE = ['curQuote', 'curFacts', 'tokenList', 'unknown', 'named', 'mount', 'loaded', 'refOf', 'connect', 'pick', 'render', 'root', 'account', 'amountRaw', 'chooseWallet', 'factsFor', 'factsOn', 'feeParams', 'loadChains', 'loadFacts', 'lockedToken', 'openSheet', 'paintFacts', 'resolving', 'showQuote', 'unresolved', 'updateButton', 'ui', 'busy', 'timer', 'extra', 'fetchFn', 'specCache', 'chainCache', 'once', 'ask', 'say', 'onGo', 'emit', 'wallet',
  // the token box (never a name a lazy chunk exports: solanaBox, mountChart, mountPro)
  'paintStrip', 'paintLive', 'paintTrades', 'paintPress', 'paintSafety', 'paintHead', 'paintLast', 'pollSlow', 'pollTrades', 'marketsFold', 'tradesFold', 'routeStrip', 'pressBox', 'quoteText', 'gasLine', 'pausedVenueNames', 'loadSafety', 'swapBox', 'stateBox', 'ensureRoot', 'fillPress', 'fillTrades', 'announce', 'tokenA', 'tradesA', 'lastPrice', 'lastQuote', 'liveAt', 'autoL', 'apiGet'];
const common = { mangleProps: new RegExp(`^(${PRIVATE.join('|')})$`), bundle: true, minify: true, target: 'es2020', plugins: [cssPlugin, noStream], logLevel: 'warning' };
await build({ ...common, plugins: [cssPlugin, noStream, inlineFacts], entryPoints: ['src/index.ts'], format: 'iife', legalComments: 'inline', outfile: 'dist/routerhouse-widget.js' });
await build({ ...common, entryPoints: ['src/kit.ts'], format: 'iife', legalComments: 'inline', outfile: 'dist/routerhouse-kit.js' });
await build({ ...common, entryPoints: ['src/token.ts'], format: 'esm', splitting: true, legalComments: 'linked', outdir: 'dist/token', entryNames: 'routerhouse-token', chunkNames: 'chunk-[hash]' });

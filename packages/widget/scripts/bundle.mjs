// The widget's three browser bundles (swap script, kit script, token box ES module with lazy chunks), built with esbuild.
// The only step beyond the plain CLI build: the CSS template strings in src/styles.ts, src/facts-ui.ts, src/token/css.ts and
// src/token/procss.ts are minified by esbuild's CSS minifier before bundling (smaller scripts, same rules).
import { build, transform } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const cssPlugin = {
  name: 'minify-css-templates',
  setup(b) {
    b.onLoad({ filter: /src[\\/](styles|facts-ui|buy|token[\\/]css|token[\\/]procss|solana[\\/]css)\.ts$/ }, async (a) => {
      const src = readFileSync(a.path, 'utf8').replace(/\r\n/g, '\n');
      const m = src.match(/^((?:export )?const \w+ = `)([\s\S]*?)(`;)$/m);
      if (!m || /\$\{|\\/.test(m[2])) throw new Error(`${a.path}: expected one plain CSS template (no \${} and no backslashes)`);
      const { code } = await transform(m[2], { loader: 'css', minify: true });
      return { contents: src.replace(m[0], () => m[1] + code.trim() + m[3]), loader: 'ts' };
    });
  },
};
// the one-file swap script holds the facts card inline (a lazy chunk cannot exist in an IIFE)
const inlineFacts = { name: 'inline-facts', setup(b) { b.onResolve({ filter: /facts-load\.js$/ }, (a) => ({ path: new URL('../src/facts-load-static.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') })); } };
// private member names of the widget's own classes (never read from outside, never an API field): shortened in the bundles
const PRIVATE = ['refOf', 'connect', 'pick', 'render', 'root', 'account', 'amountRaw', 'chooseWallet', 'factsFor', 'factsOn', 'feeParams', 'loadChains', 'loadFacts', 'lockedToken', 'openSheet', 'paintFacts', 'resolving', 'showQuote', 'unresolved', 'updateButton', 'ui', 'busy', 'timer', 'extra', 'fetchFn', 'specCache', 'chainCache', 'once', 'ask', 'say', 'onGo', 'emit', 'wallet'];
const common = { mangleProps: new RegExp(`^(${PRIVATE.join('|')})$`), bundle: true, minify: true, target: 'es2020', plugins: [cssPlugin], logLevel: 'warning' };
// The Solana part: a file of its own, only downloaded on Solana. No shortened names here: it calls wallets by their real field names
// (`connect`, `account`), and what it shares with the widget (SolHost, SolPanel) may not use one of the PRIVATE names either.
{
  const host = readFileSync('src/solana/box.ts', 'utf8').match(/export interface SolHost \{[\s\S]*?\n\}\nexport interface SolPanel .*/)[0];
  const clash = [...host.matchAll(/(\w+)\??(?:<[^>]*>)?[(:]/g)].map((m) => m[1]).filter((n) => PRIVATE.includes(n));
  if (clash.length) throw new Error(`src/solana/box.ts: SolHost / SolPanel use names the widget bundle shortens: ${clash.join(', ')}`);
}
const part = { bundle: true, minify: true, target: 'es2020', plugins: [cssPlugin], logLevel: 'warning', entryPoints: ['src/solana-box.ts'], legalComments: 'none' };
const parts = { solana: 'src/solana-box.ts', marks: 'src/wallet-marks.ts' }; const sri = {};
for (const [n, from] of Object.entries(parts)) {
  await build({ ...part, entryPoints: [from], format: 'iife', globalName: `RouterHouse_${n}`, outfile: `dist/routerhouse-widget-${n}.js` });
  sri[n] = 'sha384-' + createHash('sha384').update(readFileSync(`dist/routerhouse-widget-${n}.js`)).digest('base64');
}
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const swap = (from, to) => ({ name: to, setup(b) { b.onResolve({ filter: new RegExp(`/${from}\\.js$`) }, () => ({ path: new URL(`../src/${to}.ts`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') })); } });
const besideToken = { name: 'solana-beside', setup(b) { b.onResolve({ filter: /solana-box\.js$/ }, () => ({ path: './routerhouse-token-solana.js', external: true })); } };
await build({ ...common, plugins: [cssPlugin, inlineFacts, swap('solana-load', 'solana-load-script'), swap('marks-load', 'marks-load-script')], define: { __RH_PARTS__: JSON.stringify({ v: version, sri }) }, entryPoints: ['src/script.ts'], format: 'iife', legalComments: 'inline', outfile: 'dist/routerhouse-widget.js' });
await build({ ...common, entryPoints: ['src/kit.ts'], format: 'iife', legalComments: 'inline', outfile: 'dist/routerhouse-kit.js' });
await build({ ...common, plugins: [cssPlugin, besideToken, swap('marks-load', 'marks-load-chunk')], entryPoints: ['src/token.ts'], format: 'esm', splitting: true, legalComments: 'linked', outdir: 'dist/token', entryNames: 'routerhouse-token', chunkNames: 'chunk-[hash]' });
await build({ ...part, format: 'esm', outfile: 'dist/token/routerhouse-token-solana.js' });

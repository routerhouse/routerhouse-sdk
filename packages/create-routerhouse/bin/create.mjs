#!/usr/bin/env node
// create-routerhouse: writes a small starter that uses RouterHouse by Gully Core. No dependencies; never asks for a key
// or a private key. Usage: npm create routerhouse@latest my-app [-- --template node|web|backend|nextjs|vite|bot|telegram|discord|python|go] [--chain base]
import { mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, basename, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Version ranges written into new projects. Kept equal to the packages in this repo by test/create.test.mjs. */
export const RANGES = { sdk: '^0.4.0', widget: '0.4' };
/**
 * Which RouterHouse packages are on npm. A new project installs only published versions: until a package is
 * published, its template uses plain fetch (node) or the widget file copied from app.routerhouse.xyz (web). Flip a
 * flag in the release that publishes the package (test/create.test.mjs checks the templates follow it).
 */
export const PUBLISHED = { sdk: true, widget: true };
export const WIDGET_FILE = 'routerhouse-widget-0.1.0.js';
export const WIDGET_URL = `https://app.routerhouse.xyz/vendor/routerhouse-widget/${WIDGET_FILE}`;
/** node + web are written here; the rest are copies of the repo's examples (templates/, kept equal by a test). */
export const FOLDER_TEMPLATES = ['backend', 'nextjs', 'vite', 'bot', 'telegram', 'discord', 'python', 'go'];
export const TEMPLATES = ['node', 'web', ...FOLDER_TEMPLATES];
const TEMPLATE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');
export const API = 'https://api.routerhouse.xyz';

/**
 * Used only when https://api.routerhouse.xyz/v1/chains cannot be reached while the project is created. The live list
 * always wins, so a chain RouterHouse adds can be picked without a new version of this package. test/create.test.mjs
 * keeps this equal to @routerhouse/sdk's generated FALLBACK_CHAINS.
 */
export const FALLBACK_CHAINS = [
  { chainId: 1, name: 'Ethereum', family: 'evm', nativeToken: 'ETH' },
  { chainId: 56, name: 'BNB Chain', family: 'evm', nativeToken: 'BNB' },
  { chainId: 4663, name: 'Robinhood Chain', family: 'evm', nativeToken: 'ETH' },
  { chainId: 6714, name: 'Anubis', family: 'evm', nativeToken: 'gasDAI' },
  { chainId: 8453, name: 'Base', family: 'evm', nativeToken: 'ETH' },
  { chainId: 99901, name: 'Kinetiq Elysium', family: 'evm', nativeToken: 'HYPE' },
];

export const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
export const LINKS = { site: 'https://routerhouse.xyz', docs: 'https://docs.routerhouse.xyz' };
/** The mark for --help and --version: the Roofline kit file (gully-ops sites/_shared/family-strip/marks/routerhouse-mark-on-dark.svg) rendered to six lines of ASCII by ink coverage: a rendering of the kit file, not a redraw. */
export const MARK = ['    .+@@+.', '  -#@+..+@#-', ' %#- =@@= -#%', '    .#@@#.', '  :=#:**:#=:', ' :@@ .@@. @@:'];
/** The banner only on a colour terminal: never with NO_COLOR, TERM=dumb or a pipe. FORCE_COLOR=1 turns it on (screenshots). */
export function bannerOn(stream, env) {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false;
  if (env.FORCE_COLOR && env.FORCE_COLOR !== '0') return true;
  if (env.TERM === 'dumb') return false;
  return stream?.isTTY === true;
}
/** Six lines in the kit colours (cream ink, the route dot in ember): mark, name, version, site and docs. '' when off. */
export function banner(on, version = VERSION) {
  if (!on) return '';
  const c = (rgb, s, bold = false) => `\x1b[${bold ? '1;' : ''}38;2;${rgb}m${s}\x1b[0m`;
  const ink = '254;244;227', ember = '253;119;22', muted = '181;170;148';
  const beside = [`${c(ink, 'Router', true)}${c(ember, 'House', true)} ${c(muted, 'create-routerhouse')}`, c(muted, `by Gully Core · v${version}`), '', `${c(muted, 'site')}  ${c(ember, LINKS.site)}`, `${c(muted, 'docs')}  ${c(ember, LINKS.docs)}`, ''];
  return MARK.map((row, i) => `  ${c(i === 3 ? ember : ink, row.padEnd(13), true)}${beside[i] ? `  ${beside[i]}` : ''}`).join('\n') + '\n';
}
/** `create-routerhouse --version`: the version and where the docs are, on one line. */
export const versionLine = (version = VERSION) => `create-routerhouse ${version} · ${LINKS.docs}`;

const ORANGE = (s) => (process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[1;38;2;253;119;22m${s}\x1b[0m` : s);

export function parse(argv) {
  const o = { dir: undefined, template: 'node', chain: 'base', help: false, version: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '-v' || a === '--version') o.version = true;
    else if (a === '--template' || a === '-t') o.template = argv[++i];
    else if (a === '--chain') o.chain = argv[++i];
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else if (!o.dir) o.dir = a;
    else throw new Error(`unexpected argument "${a}"`);
  }
  return o;
}

/** "base", "bnb", "robinhood", "elysium", "anubis", a full name ("kinetiq-elysium") or a chain id. */
export function findChain(v, chains = FALLBACK_CHAINS) {
  const x = String(v ?? '').toLowerCase().trim();
  const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return chains.find((c) => {
    const words = c.name.toLowerCase().split(/\s+/);
    const short = words[0] === 'kinetiq' && words[1] ? words[1] : words[0];
    return String(c.chainId) === x || short === x || slug(c.name) === slug(x) || (x === 'bsc' && c.chainId === 56);
  }) ?? null;
}

/** The chain list from the API, or the built-in list when the API cannot be reached (never fails). */
export async function loadChains(fetchFn = globalThis.fetch) {
  try {
    const r = await fetchFn(`${API}/v1/chains`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    const list = (j.chains ?? []).filter((c) => c.family === 'evm' && c.status !== 'unavailable');
    return list.length ? list : FALLBACK_CHAINS;
  } catch { return FALLBACK_CHAINS; }
}

function sdkNode(common, name, chain) {
  return {
    ...common,
    'package.json': JSON.stringify({ name, private: true, type: 'module', scripts: { quote: 'node quote.mjs' }, dependencies: { '@routerhouse/sdk': RANGES.sdk } }, null, 2) + '\n',
    '.env.example': 'ROUTERHOUSE_API_KEY=\n# CHAIN=8453   SELL=native   BUY=0x...   BUY_DECIMALS=18\n',
    'quote.mjs': `// Quote a swap on ${chain.name} (or CHAIN=<id>) and list every venue RouterHouse compared. Reads only, never signs.
// SELL / BUY: a symbol, "native" or a 0x address (with SELL_DECIMALS / BUY_DECIMALS for tokens the SDK does not list).
import { RouterHouse, RouterHouseError, resolveToken, tokensFor, chainName, parseUnits, formatUnits } from '@routerhouse/sdk';

const rh = new RouterHouse({ apiKey: process.env.ROUTERHOUSE_API_KEY });
const chainId = Number(process.env.CHAIN ?? ${chain.chainId});
const chains = await rh.getChains();
if (!chains.some((c) => c.chainId === chainId)) {
  console.error(\`RouterHouse does not serve chain \${chainId}. Served: \${chains.map((c) => \`\${c.name} \${c.chainId}\`).join(', ')}\`);
  process.exit(1);
}
const pick = (v, dec) => resolveToken(chainId, v, chains) ?? (/^0x[0-9a-fA-F]{40}$/.test(v) && dec ? { address: v, symbol: v.slice(0, 8), decimals: Number(dec) } : null);
const tin = pick(process.env.SELL ?? 'native', process.env.SELL_DECIMALS);
const tout = process.env.BUY ? pick(process.env.BUY, process.env.BUY_DECIMALS) : tokensFor(chainId, chains).find((t) => t.address !== tin?.address);
if (!tin || !tout) {
  console.log(\`Name the tokens to quote on \${chainName(chainId, chains)}: BUY=0x... BUY_DECIMALS=18 npm run quote\`);
  process.exit(0);
}
try {
  const q = await rh.quote({ chainId, inputToken: tin.address, outputToken: tout.address, amount: parseUnits(process.env.AMOUNT ?? '0.01', tin.decimals), slippageBps: 'auto' });
  console.log(\`\${formatUnits(q.inAmount, tin.decimals)} \${tin.symbol} -> about \${formatUnits(q.outAmount, tout.decimals)} \${tout.symbol} on \${chainName(chainId, chains)}\`);
  for (const v of q.venues) console.log(\`\${v.chosen ? '>' : ' '} \${v.name}: \${formatUnits(v.netOutAmount ?? v.outAmount, tout.decimals)} after network fee\`);
  if (q.ranking) console.log(q.ranking.text);
  if (q.fairPrice) console.log(\`fair price: \${q.fairPrice.verdict}\`);
  if (q.safety) console.log(\`checks: \${q.safety.summary}\`);
} catch (e) {
  if (e instanceof RouterHouseError) { console.log(\`\${e.code}: \${e.message}\${e.retryAfter ? \` (retry after \${e.retryAfter} s)\` : ''}\`); process.exit(e.code === 'NO_ROUTE' ? 0 : 1); }
  throw e;
}
`,
  };
}

/** The node template while @routerhouse/sdk is not on npm: the same quote with plain fetch, no dependencies. */
function fetchNode(common, name, chain) {
  return {
    ...common,
    'package.json': JSON.stringify({ name, private: true, type: 'module', scripts: { quote: 'node quote.mjs' } }, null, 2) + '\n',
    '.env.example': 'ROUTERHOUSE_API_KEY=\n# CHAIN=8453   SELL=0x0000000000000000000000000000000000000000   BUY=0x...   AMOUNT=1000000000000000\n',
    'quote.mjs': `// Quote a swap on ${chain.name} (or CHAIN=<id>) and list every venue RouterHouse compared. Reads only, never signs.
// Node 18+, no dependencies. SELL / BUY: 0x addresses (0x000...000 = the native coin); AMOUNT in the smallest unit.
const API = process.env.ROUTERHOUSE_API ?? 'https://api.routerhouse.xyz';
const key = process.env.ROUTERHOUSE_API_KEY;
const get = async (path) => { const r = await fetch(API + path, { headers: key ? { 'x-api-key': key } : {} }); const j = await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error(j?.error?.message ?? r.status), { code: j?.error?.code ?? \`HTTP_\${r.status}\`, retryAfter: Number(r.headers.get('retry-after')) || 0 }); return j; };
const chainId = Number(process.env.CHAIN ?? ${chain.chainId});
const { chains } = await get('/v1/chains');
if (!chains.some((c) => c.chainId === chainId)) { console.error(\`RouterHouse does not serve chain \${chainId}. Served: \${chains.map((c) => \`\${c.name} \${c.chainId}\`).join(', ')}\`); process.exit(1); }
const sell = process.env.SELL ?? '0x0000000000000000000000000000000000000000';
const buy = process.env.BUY;
if (!buy) { console.log(\`Name the token to buy: BUY=0x... npm run quote   (tokens: \${API}/v1/chains/\${chainId}/venues lists the venues)\`); process.exit(0); }
try {
  const q = await get(\`/v1/quote?chainId=\${chainId}&inputToken=\${sell}&outputToken=\${buy}&amount=\${process.env.AMOUNT ?? '1000000000000000'}\`);
  console.log(\`\${q.inAmount} in -> about \${q.outAmount} out (smallest units) via \${q.route.venue}\`);
  for (const v of q.venues) console.log(\`\${v.chosen ? '>' : ' '} \${v.name}: \${v.netOutAmount ?? v.outAmount} after network fee\`);
  if (q.ranking) console.log(q.ranking.text);
  if (q.fairPrice) console.log(\`fair price: \${q.fairPrice.verdict}\`);
  if (q.safety) console.log(\`checks: \${q.safety.summary}\`);
} catch (e) { console.log(\`\${e.code}: \${e.message}\${e.retryAfter ? \` (retry after \${e.retryAfter} s)\` : ''}\`); process.exit(e.code === 'NO_ROUTE' ? 0 : 1); }
`,
  };
}

/** A copy of one of the repo's examples (templates/<name>); _gitignore / _env.example get their dot back, package.json the name. */
export function folderFiles(template, name) {
  const base = join(TEMPLATE_DIR, template); const out = {};
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { walk(p); continue; }
    const rel = relative(base, p).split(/[\\/]/).join('/').replace(/(^|\/)_(gitignore|env\.example)$/, '$1.$2');
    let body = readFileSync(p, 'utf8');
    if (rel === 'package.json') { const j = JSON.parse(body); j.name = name; body = JSON.stringify(j, null, 2) + '\n'; }
    out[rel] = body; } };
  walk(base);
  return out;
}

function files(template, name, chain) {
  const common = {
    '.gitignore': 'node_modules\n.env\n',
    'README.md': `# ${name}

Made with \`create-routerhouse\`. RouterHouse by Gully Core: one swap API across chains (https://docs.routerhouse.xyz).

- Free to integrate. Optional key: a Railhaus key (https://app.railhaus.xyz/dashboard/keys) in \`ROUTERHOUSE_API_KEY\`;
  without one a small per-IP limit applies. Never commit your key.
- RouterHouse never signs: transactions go to your user's own wallet.
- Routes at outside venues pass through the fill router contract (https://docs.routerhouse.xyz/fees/).
- The chains come from the API (\`GET /v1/chains\`); a chain RouterHouse adds works here without changing code.
`,
  };
  if (template === 'node' && PUBLISHED.sdk) return sdkNode(common, name, chain);
  if (template === 'node') return fetchNode(common, name, chain);
  return {
    ...common,
    'package.json': JSON.stringify({ name, private: true, type: 'module', scripts: { start: PUBLISHED.widget ? 'node serve.mjs' : 'node get-widget.mjs && node serve.mjs' } }, null, 2) + '\n',
    ...(PUBLISHED.widget ? {} : { 'get-widget.mjs': `// Copies the RouterHouse widget file here once (until @routerhouse/widget is on npm). Node 18+.
import { existsSync, writeFileSync } from 'node:fs';
if (!existsSync('${WIDGET_FILE}')) {
  const r = await fetch('${WIDGET_URL}');
  if (!r.ok) { console.error('widget download failed: ' + r.status); process.exit(1); }
  writeFileSync('${WIDGET_FILE}', Buffer.from(await r.arrayBuffer()));
}
` }),
    'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${name}</title>
  <script src="${PUBLISHED.widget ? `https://unpkg.com/@routerhouse/widget@${RANGES.widget}/dist/routerhouse-widget.js` : `./${WIDGET_FILE}`}" defer></script>
</head>
<body>
  <!-- The chain menu lists every chain RouterHouse serves (read from the API). -->
  <routerhouse-swap chain="${chain.chainId}"></routerhouse-swap>
</body>
</html>
`,
    'serve.mjs': `// Serves this folder on http://127.0.0.1:5173 (node only, no packages).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([\\\\/])+/, '') || 'index.html';
  if (p.startsWith('..')) { res.writeHead(403).end(); return; }
  try { const b = await readFile(join(process.cwd(), p)); res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }).end(b); }
  catch { res.writeHead(404).end('not found'); }
}).listen(5173, '127.0.0.1', () => console.log('http://127.0.0.1:5173'));
`,
  };
}

/** Writes the starter. `chains` is the list to pick --chain from (the API's, from loadChains()). */
export function create(opts, cwd = process.cwd(), chains = FALLBACK_CHAINS) {
  if (!opts.dir) throw new Error('name a folder: npm create routerhouse@latest my-app');
  if (!TEMPLATES.includes(opts.template)) throw new Error(`unknown template "${opts.template}" (${TEMPLATES.join(', ')})`);
  const chain = findChain(opts.chain, chains);
  if (!chain) throw new Error(`unknown chain "${opts.chain}" (served: ${chains.map((c) => `${c.name} ${c.chainId}`).join(', ')})`);
  const dir = resolve(cwd, opts.dir);
  const name = basename(dir).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[._-]+/, '') || 'routerhouse-app';
  if (existsSync(dir) && readdirSync(dir).length) throw new Error(`${dir} is not empty`);
  mkdirSync(dir, { recursive: true });
  const fs = FOLDER_TEMPLATES.includes(opts.template) ? folderFiles(opts.template, name) : files(opts.template, name, chain);
  for (const [f, body] of Object.entries(fs)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), body); }
  return { dir, name, chain, files: Object.keys(fs) };
}

const HELP = `create-routerhouse: start a RouterHouse by Gully Core project

  npm create routerhouse@latest my-app                       Node script that quotes a swap (template node)
  npm create routerhouse@latest my-app -- --template web     a page with the swap widget
  npm create routerhouse@latest my-app -- --template backend    Node server: quote, order for your user's wallet, webhooks
  npm create routerhouse@latest my-app -- --template nextjs     Next.js page: widget + server quote route + webhook route
  npm create routerhouse@latest my-app -- --template vite       Vite page: widget + the routes compared (hosted builds, hash-checked)
  npm create routerhouse@latest my-app -- --template bot        Node price-watch bot (quotes only)
  npm create routerhouse@latest my-app -- --template telegram   Telegram bot: menu, chain picker, quotes, unsigned orders
  npm create routerhouse@latest my-app -- --template discord    Discord bot: /quote and /venues, signed interactions
  npm create routerhouse@latest my-app -- --template python|go  quote + webhook check, standard library only
  options: --template ${TEMPLATES.join('|')}, --chain <short name or id> (node and web; any chain RouterHouse serves; default base)
           --version, --help

  Site: ${LINKS.site}
  Docs: ${LINKS.docs}`;

async function main() {
  let o;
  try { o = parse(process.argv.slice(2)); } catch (e) { console.error(`error: ${e.message}\n\n${HELP}`); return 2; }
  if (o.version || o.help) {
    const b = banner(bannerOn(process.stdout, process.env));
    if (b) console.log(b);
    console.log(o.version ? versionLine() : HELP);
    return 0;
  }
  try {
    const r = create(o, process.cwd(), await loadChains());
    console.log(`${ORANGE('╱╲ RouterHouse')} project ready: ${r.dir} (${r.chain.name})`);
    const NEXT = { node: PUBLISHED.sdk ? 'npm install && npm run quote' : 'npm run quote', web: 'npm start', backend: 'npm start', nextjs: 'npm install && npm run dev', vite: 'npm install && npm run dev', bot: 'npm start', telegram: 'npm start   (a dry run until TELEGRAM_BOT_TOKEN is set)', discord: 'npm start   (needs DISCORD_PUBLIC_KEY)', python: 'python quote.py', go: 'go run .' };
    console.log(`next: cd ${o.dir} && ${NEXT[o.template]}`);
    return 0;
  } catch (e) { console.error(`error: ${e.message}`); return 1; }
}

const self = fileURLToPath(import.meta.url);
let isMain = false;
try { isMain = !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(self); } catch { /* not main */ }
if (!isMain && process.argv[1]) isMain = /(?:^|[\\/])create-routerhouse$/.test(process.argv[1]);
if (isMain) main().then((c) => { process.exitCode = c; });

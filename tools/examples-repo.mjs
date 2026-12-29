// Builds the public repo github.com/routerhouse/examples from examples/ in this repo: one folder per example, each
// with a branded README (banner from tools/brand/github.mjs, link buttons, a screenshot, run lines), plus a gallery
// README at the root and the art under brand/.
//
//   node tools/examples-repo.mjs --out <dir>                 write the tree into <dir> (a checkout of routerhouse/examples)
//   node tools/examples-repo.mjs --out <dir> --shots <dir>   also copy screenshots (<demo>-1440-<dark|light>-fixtures.png,
//                                                            as tools/demos-check.mjs --shots writes them)
//   node tools/examples-repo.mjs --out <dir> --probe         link "Live demo" only for demo pages that answer 200 now
//   node tools/examples-repo.mjs --out <dir> --check         exit 1 when <dir> differs from what would be written
//
// The examples repo is never edited by hand: .github/workflows/examples-repo.yml runs this on each SDK release and
// opens a pull request there. Rules kept here:
// - Only published install lines. Nothing is on npm yet, so the browser examples load the hosted, hash-pinned builds
//   (routerhouse.xyz/sdk/<version>/) and the rest use plain fetch / the standard library.
// - "Live demo" links only to a demo page that answered 200 when the tree was built (--probe); otherwise "soon".
// - Screenshots are taken with recorded API answers (tools/fixtures/demos-api.json) and say so.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { banner, button, BUTTONS } from './brand/github.mjs';
import { shownVersion } from './npm-state.mjs';
import { COMMUNITY, mdLine } from './links.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
export const REPO = 'https://github.com/routerhouse/examples';
const RAW = 'https://raw.githubusercontent.com/routerhouse/examples/main/';
const SDK = 'https://github.com/routerhouse/routerhouse-sdk';
const DEMO = 'https://demo.routerhouse.xyz';

// One row per example. demo = path on demo.routerhouse.xyz, shot = screenshot name from demos-check, kind = how it runs.
// preview: true marks an example whose main feature is not open yet (it says what is and is not live).
export const EXAMPLES = [
  { dir: 'swap-app', name: 'Swap app', head: ['A whole swap page,', 'every venue compared.'], line: 'Quote while you type, review, then the visitor signs in their own wallet. EVM and Solana.', demo: '/swap/', shot: 'swap', kind: 'browser' },
  { dir: 'terminal', name: 'Trading terminal', head: ['Price chart with a', 'trade drawer.'], line: 'Live quote line, Trade / Route / Orders drawer, the visitor signs.', demo: '/terminal/', shot: 'terminal', kind: 'browser' },
  { dir: 'token-chart', name: 'Token chart + swap', head: ['The token box as', 'one tag, ten lines.'], line: 'The smallest page that embeds the Token box: chart and swap for one token, with the tag to copy.', demo: '/chart/', shot: null, kind: 'browser' },
  { dir: 'token-box', name: 'Token box', head: ['A live chart and the', 'swap box in one tag.'], line: 'One script tag and one element: chart with the venue of every trade, safety, swap.', demo: '/token-box/', shot: null, kind: 'browser' },
  { dir: 'html-hosted', name: 'Plain HTML, hosted build', head: ['A swap box with', 'nothing to install.'], line: 'The widget and the SDK from routerhouse.xyz/sdk/<version>/, pinned by hash.', demo: '/html/', shot: 'html', kind: 'browser' },
  { dir: 'html-widget', name: 'One-script swap widget', head: ['One script,', 'one element.'], line: 'A swap box in a plain page, served from your own site.', demo: '/html-widget/', shot: 'html-widget', kind: 'browser' },
  { dir: 'vite-swap', name: 'Vite starter', head: ['Vite page with', 'every route shown.'], line: 'The swap widget plus a table of every route the router compared.', demo: '/vite/', shot: 'vite', kind: 'node' },
  { dir: 'nextjs-swap', name: 'Next.js swap page', head: ['Next.js with your', 'key on the server.'], line: 'Widget, a server quote route and a webhook route.', demo: '/nextjs/', shot: null, kind: 'node' },
  { dir: 'node-backend', name: 'Node backend', head: ['Quotes and orders', 'from your server.'], line: 'Quote, unsigned order for your user, coin facts, stocks, webhooks, Solana.', demo: null, shot: null, kind: 'node' },
  { dir: 'node-bot', name: 'Price-watch bot', head: ['A line when', 'your level is crossed.'], line: 'Quotes on a timer. Quotes only, no orders, no key.', demo: null, shot: null, kind: 'node' },
  { dir: 'telegram-bot', name: 'Telegram bot', head: ['A trading bot', 'you can copy.'], line: 'Chain picker, quotes with routes compared, unsigned orders, a Swap in app link.', demo: '/telegram/', shot: 'telegram', kind: 'node' },
  { dir: 'telegram-web', name: 'Telegram bot, in the browser', head: ['The bot\'s own code,', 'run in a page.'], line: 'A chat that runs telegram-bot/bot.mjs against the live API.', demo: '/telegram/', shot: 'telegram', kind: 'browser' },
  { dir: 'discord-bot', name: 'Discord bot', head: ['Slash commands', 'over HTTP.'], line: '/quote and /venues as embeds with link buttons, Ed25519-checked.', demo: '/discord/', shot: 'discord', kind: 'node' },
  { dir: 'discord-web', name: 'Discord bot, in the browser', head: ['Slash commands,', 'drawn as Discord would.'], line: 'Runs discord-bot/bot.mjs in a page.', demo: '/discord/', shot: 'discord', kind: 'browser' },
  { dir: 'agent-chat', name: 'AI agent chat', head: ['Plain English', 'in, one order out.'], line: 'The MCP server\'s fixed parser, no model. The visitor signs.', demo: '/agent/', shot: 'agent', kind: 'browser' },
  { dir: 'dca-dashboard', name: 'DCA dashboard', head: ['Recurring buys,', 'priced now.'], line: 'Plans priced with real quotes. Scheduled buying is not open yet: a plan is a preview.', demo: '/dca/', shot: 'dca', kind: 'browser', preview: true },
  { dir: 'python', name: 'Python', head: ['RouterHouse', 'in Python.'], line: 'Quote on any chain, unsigned order, webhook check. Standard library.', demo: null, shot: null, kind: 'python' },
  { dir: 'go', name: 'Go', head: ['RouterHouse', 'in Go.'], line: 'Quote, unsigned order, webhook check. Standard library.', demo: null, shot: null, kind: 'go' },
];
// shared folders the examples import from (kept as they are)
const SHARED = ['demo-kit', 'fixtures'];

// what running an example leaves behind; tests are kept (they read ../fixtures, which this repo has too)
const SKIP = /(^|\/)(node_modules|\.next|__pycache__|dist)(\/|$)|\.gitkeep$|routerhouse-widget-[\d.]+\.js$|(^|\/)next-env\.d\.ts$|(^|\/)\.env(\.local)?$|\.tsbuildinfo$|(^|\/)routerhouse-example-go$/;
function listFiles(dir) {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); const rel = relative(dir, p).replace(/\\/g, '/'); if (SKIP.test(rel)) continue; if (statSync(p).isDirectory()) walk(p); else out.push(rel); } };
  walk(dir);
  return out;
}

const bannerOf = (e) => ({ id: `ex-${e.dir}`, name: e.dir, head: e.head, line: e.line });
const ROOT_BANNER = { id: 'examples', name: 'github.com/routerhouse/examples', head: ['Swap apps you', 'can copy today.'], line: 'Pages, bots and servers on the RouterHouse swap API. Your user signs in their own wallet.' };

function picture(base, alt, { narrow = true, attrs = 'width="100%"' } = {}) {
  const u = (m, n) => `${RAW}brand/${base}-${m}${n ? '-narrow' : ''}.svg`;
  return [
    '<picture>',
    ...(narrow ? [`  <source media="(prefers-color-scheme: dark) and (max-width: 600px)" srcset="${u('dark', true)}">`, `  <source media="(max-width: 600px)" srcset="${u('light', true)}">`] : []),
    `  <source media="(prefers-color-scheme: dark)" srcset="${u('dark')}">`,
    `  <img alt="${alt}" src="${u('light')}" ${attrs}>`,
    '</picture>',
  ].join('\n');
}
// every link in tools/links.mjs except the SDK's npm button
const LINKS = BUTTONS.map((b) => b.id).filter((id) => id !== 'npm');
function buttons() {
  const by = Object.fromEntries(BUTTONS.map((b) => [b.id, b]));
  return ['<p align="center">', ...LINKS.map((id) => `  <a href="${by[id].href}">${picture(`buttons/${id}`, by[id].label, { narrow: false, attrs: 'height="40"' }).split('\n').map((x) => x.trim()).join('')}</a>`), '</p>'].join('\n');
}
function shot(e, alt) {
  const u = (m) => `${RAW}brand/shots/${e.shot}-${m}.png`;
  return ['<picture>', `  <source media="(prefers-color-scheme: dark)" srcset="${u('dark')}">`, `  <img alt="${alt}" src="${u('light')}" width="100%">`, '</picture>'].join('\n');
}

const RUN = {
  browser: (e) => ['```sh', `git clone ${REPO}.git`, 'cd examples', `npx serve .        # then open /${e.dir}/`, '```', '', '`demo-kit/sdk.js` loads the RouterHouse SDK from the hosted, version-pinned build (`routerhouse.xyz/sdk/<version>/`): nothing to install.'],
  node: (e) => ['```sh', `git clone ${REPO}.git`, `cd examples/${e.dir}`, '```', '', shownVersion() ? `Then follow the steps below. The RouterHouse packages are on npm (version ${shownVersion()}): \`npm i @routerhouse/sdk\` adds the SDK to your own app.` : 'Then follow the steps below. No RouterHouse npm package is needed (none is on npm yet).'],
  python: (e) => ['```sh', `git clone ${REPO}.git`, `cd examples/${e.dir}`, 'python quote.py all', '```'],
  go: (e) => ['```sh', `git clone ${REPO}.git`, `cd examples/${e.dir}`, 'go run . all', '```'],
};

/** The example's own README with the repo-specific lines taken out (they point into routerhouse-sdk). */
export function body(s) {
  return s.replace(/\r\n/g, '\n')
    .replace(/^# .*\n+/, '')
    .replace(/^Live: https:\/\/demo\.routerhouse\.xyz\/.*\n\n?/m, '')
    .replace(/^## Run it\n\n(?:.*\n)*?(?=^## |(?![\s\S]))/m, '')
    .replace(/ In the repo, `node tools\/serve-demos\.mjs`[^.]*\./g, '')
    .replace(/git clone https:\/\/github\.com\/routerhouse\/routerhouse-sdk\.git/g, `git clone ${REPO}.git`)
    .replace(/cd routerhouse-sdk\/examples/g, 'cd examples')
    .replace(/`\.\.\/demos\/README\.md`/g, `[the demos list](${SDK}/blob/main/examples/demos/README.md)`)
    .replace(/\(generated from `packages\/mcp\/src\/parse\.ts`/g, `(generated from [\`packages/mcp/src/parse.ts\`](${SDK}/blob/main/packages/mcp/src/parse.ts)`)
    .trim();
}

export function readme(e, live) {
  const demoUrl = e.demo ? DEMO + e.demo : null;
  const demoLine = demoUrl && live.has(e.demo) ? `**Live demo:** ${demoUrl}` : e.demo ? '**Live demo:** soon (demo.routerhouse.xyz is not open yet)' : null;
  const src = readFileSync(join(root, 'examples', e.dir, 'README.md'), 'utf8');
  return [
    '<!-- GENERATED by routerhouse-sdk tools/examples-repo.mjs. Do not edit here: change examples/ in routerhouse-sdk. -->',
    `<a href="https://routerhouse.xyz">`,
    picture(`banner/ex-${e.dir}`, `RouterHouse by Gully Core: ${e.name}. ${e.head.join(' ')} ${e.line}`),
    '</a>',
    '',
    buttons(),
    '',
    `# ${e.name}`,
    '',
    e.line,
    ...(e.preview ? ['', '> **Preview.** Part of this example is not open yet; the page says which part.'] : []),
    ...(demoLine ? ['', demoLine] : []),
    ...(e.shot ? ['', shot(e, `${e.name}: screenshot taken with recorded API answers`), '', '<sub>Screenshot taken with recorded API answers.</sub>'] : []),
    '',
    '## Run it',
    '',
    ...RUN[e.kind](e),
    '',
    body(src),
    '',
    '## Rules every example keeps',
    '',
    '- Quotes and **unsigned** orders only. The user signs in their own wallet; nothing here holds a key.',
    '- Never ask for a private key or a seed phrase. Swaps can lose money.',
    '',
    `Source of truth: [\`examples/${e.dir}\`](${SDK}/tree/main/examples/${e.dir}) in routerhouse-sdk. MIT. RouterHouse by Gully Core.`,
    '',
  ].join('\n');
}

/** Public words for the live features. The public snapshot names a feature by id and state only (gully-ops, 2026-12-28). */
export const FEATURE_WORDS = {
  solana: 'Solana quotes and orders (`chainId=solana`)',
  'venue-compare': 'Every quote lists the venues the router compared',
  'net-out-ranking': "Routes ranked on what is left after the route's network fee (`netOutAmount`)",
  'fair-price-safety': 'Every quote and order says whether a fair-price reference exists and what the token checks found',
  'fair-price-source': 'Every fair-price answer names its reference',
  'market-closed': 'A stock token whose market is closed answers `MARKET_CLOSED` with the next open',
  'batch-order': '`batch=true` answers approvals and swap as one wallet batch',
  'private-mode': 'Private mode (`private=1` or `X-RouterHouse-Private`)',
  webhooks: 'Signed order webhooks (EVM chains)',
  'stocks-quote-only': "Tokenised stocks: every quote is checked against the stock's reference price",
  'orca-off': 'Orca Whirlpools is not routed on Solana',
  'order-stream': 'WebSocket order stream (`wss://api.routerhouse.xyz/v1/stream`, EVM chains)',
  'exact-out': 'Exact output (`amountOut`) on EVM chains',
  recipients: 'Pay up to 50 recipients from the output in one wallet batch (EVM chains)',
  'hosted-mcp': 'Hosted MCP server for AI agents (https://mcp.routerhouse.xyz/mcp), unsigned orders only',
};

/** What is live, from the RouterHouse feature manifest in .stack/snapshot.json (generated from the live API, gully-ops
 *  stack/routerhouse). A live feature without public words stops the build. */
export function liveSoon(snap = JSON.parse(readFileSync(join(root, '.stack/snapshot.json'), 'utf8'))) {
  const f = (snap.routerhouse?.features ?? []).filter((x) => x.state === 'live');
  const none = f.filter((x) => !FEATURE_WORDS[x.id]);
  if (none.length) throw new Error(`FEATURE_WORDS has no words for: ${none.map((x) => x.id).join(', ')}`);
  const cell = (t) => String(t).replace(/\|/g, '\\|');
  return [
    '## Live today',
    '',
    'From the RouterHouse feature manifest, which is generated from the live API ([`GET /v1/chains`](https://api.routerhouse.xyz/v1/chains), [OpenAPI](https://api.routerhouse.xyz/openapi.json)) at each release.',
    '',
    '| | Feature |',
    '|---|---|',
    ...f.map((x) => `| **Live** | ${cell(FEATURE_WORDS[x.id])} |`),
    '',
  ];
}

export function rootReadme(live) {
  const card = (e) => {
    const img = e.shot ? `<img alt="${e.name}" src="${RAW}brand/shots/${e.shot}-dark.png" width="100%">` : `<img alt="${e.name}" src="${RAW}brand/banner/ex-${e.dir}-dark.svg" width="100%">`;
    const demo = e.demo && live.has(e.demo) ? ` · <a href="${DEMO}${e.demo}">live demo</a>` : '';
    return `<td width="50%" valign="top"><a href="${e.dir}/">${img}</a><br><b><a href="${e.dir}/">${e.name}</a></b>${e.preview ? ' (preview)' : ''}${demo}<br><sub>${e.line}</sub></td>`;
  };
  const rows = [];
  for (let i = 0; i < EXAMPLES.length; i += 2) rows.push(`<tr>\n  ${card(EXAMPLES[i])}\n  ${EXAMPLES[i + 1] ? card(EXAMPLES[i + 1]) : '<td></td>'}\n</tr>`);
  return [
    '<!-- GENERATED by routerhouse-sdk tools/examples-repo.mjs. Do not edit here: change examples/ in routerhouse-sdk. -->',
    '<a href="https://routerhouse.xyz">',
    picture('banner/examples', `RouterHouse by Gully Core: examples. ${ROOT_BANNER.head.join(' ')} ${ROOT_BANNER.line}`),
    '</a>',
    '',
    buttons(),
    '',
    '# RouterHouse examples',
    '',
    'Swap pages, bots and servers on the [RouterHouse](https://routerhouse.xyz) swap API. Each folder runs on its own:',
    'the browser examples load the hosted, hash-pinned SDK build (nothing to install) and the rest use plain `fetch` or the',
    'standard library. Every example quotes and builds **unsigned** orders; the user signs in their own wallet.',
    '',
    '**Use this template** (the green button above) to start a repo from these files, or copy one folder.',
    '',
    '<table>',
    ...rows,
    '</table>',
    '',
    '<sub>Screenshots are taken with recorded API answers. "Live demo" links appear once a page answers on demo.routerhouse.xyz.</sub>',
    '',
    ...liveSoon(),
    '## Shared folders',
    '',
    '- `demo-kit/`: what the browser examples share (chains and tokens, one `quote()`, wallets, review sheet, styles). No framework, no wallet library.',
    '- `fixtures/webhook.json`: one test vector for `RouterHouse-Signature`; every example\'s webhook check is tested against it.',
    '',
    '## Chains',
    '',
    'Base 8453, BNB Chain 56, Robinhood Chain 4663, Kinetiq Elysium 99901, Anubis 6714 and Solana (`chainId=solana`). The',
    'live list: https://api.routerhouse.xyz/v1/chains',
    '',
    '## Links',
    '',
    `${mdLine(['docs', 'api'])} · [SDKs](${SDK}) · ${mdLine(COMMUNITY.map((l) => l.id))}`,
    '',
    `These files are generated from [\`examples/\`](${SDK}/tree/main/examples) in routerhouse-sdk on each release; pull requests go there. Security problems: team@gullylabs.xyz. MIT. RouterHouse by Gully Core.`,
    '',
  ].join('\n');
}

/** Every file of the repo except screenshots: { path: content }. */
export function tree(live = new Set()) {
  const out = {};
  for (const d of [...EXAMPLES.map((e) => e.dir), ...SHARED]) {
    for (const f of listFiles(join(root, 'examples', d))) {
      if (f === 'README.md' && EXAMPLES.some((e) => e.dir === d)) continue;
      out[`${d}/${f}`] = readFileSync(join(root, 'examples', d, f));
    }
  }
  for (const e of EXAMPLES) out[`${e.dir}/README.md`] = readme(e, live);
  out['README.md'] = rootReadme(live);
  out['LICENSE'] = readFileSync(join(root, 'LICENSE'));
  out['.gitignore'] = 'node_modules/\n.next/\ndist/\n__pycache__/\n.env\n.env.local\n*.tsbuildinfo\n';
  for (const m of ['dark', 'light']) {
    for (const b of [ROOT_BANNER, ...EXAMPLES.map(bannerOf)]) {
      out[`brand/banner/${b.id}-${m}.svg`] = banner(b, m);
      out[`brand/banner/${b.id}-${m}-narrow.svg`] = banner(b, m, true);
    }
    for (const b of BUTTONS) if (LINKS.includes(b.id)) out[`brand/buttons/${b.id}-${m}.svg`] = button(b, m);
  }
  return out;
}

async function probe() {
  const live = new Set();
  for (const p of new Set(EXAMPLES.map((e) => e.demo).filter(Boolean))) {
    try { const r = await fetch(DEMO + p, { redirect: 'manual', signal: AbortSignal.timeout(10000) }); if (r.status === 200) live.add(p); } catch { /* not live */ }
  }
  return live;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = opt('out');
  if (!out) { console.error('usage: node tools/examples-repo.mjs --out <dir> [--shots <dir>] [--probe] [--check]'); process.exit(2); }
  const live = args.includes('--probe') ? await probe() : new Set();
  const files = tree(live);
  if (args.includes('--check')) {
    const bad = Object.entries(files).filter(([f, s]) => !existsSync(join(out, f)) || !readFileSync(join(out, f)).equals(Buffer.from(s)));
    if (bad.length) { console.error(`examples repo differs: ${bad.map(([f]) => f).join(', ')}`); process.exit(1); }
    console.log(`examples repo matches (${Object.keys(files).length} files)`);
  } else {
    // remove example files that no longer exist (never .git, .github or brand/shots)
    const keep = new Set(Object.keys(files));
    const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); const rel = relative(out, p).replace(/\\/g, '/'); if (/^(\.git|\.github|brand\/shots)(\/|$)/.test(rel)) continue; if (statSync(p).isDirectory()) walk(p); else if (!keep.has(rel)) rmSync(p); } };
    if (existsSync(out)) walk(out);
    for (const [f, s] of Object.entries(files)) { mkdirSync(dirname(join(out, f)), { recursive: true }); writeFileSync(join(out, f), s); }
    const shots = opt('shots');
    if (shots) for (const n of new Set(EXAMPLES.map((e) => e.shot).filter(Boolean))) for (const m of ['dark', 'light']) {
      const src = join(shots, `${n}-1440-${m}-fixtures.png`);
      if (existsSync(src)) { mkdirSync(join(out, 'brand/shots'), { recursive: true }); copyFileSync(src, join(out, `brand/shots/${n}-${m}.png`)); }
    }
    console.log(`examples repo: ${Object.keys(files).length} files -> ${out}${live.size ? ` (live demos: ${[...live].join(' ')})` : ''}`);
  }
}

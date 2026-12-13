// The shared parts of every package README: the banner + badges at the top (<!-- rh:head -->), and the "For AI
// agents", links and support sections at the bottom (<!-- rh:foot -->). Edit them here, then run
// `node tools/readmes.mjs`; tools/readmes.test.mjs fails when a README differs (`--check` prints which).
// Images are absolute https URLs (npm shows READMEs from the registry, not from GitHub): the art in brand/github/
// (made by tools/brand/github.mjs) is served from raw.githubusercontent.com on main. Each picture has a dark and a
// light file and a narrow file for phones, picked with <picture> media queries; npm shows the <img> fallback.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const REPO = 'https://github.com/routerhouse/routerhouse-sdk';
export const ART = 'https://raw.githubusercontent.com/routerhouse/routerhouse-sdk/main/brand/github/';

/** A <picture> with dark/light and phone variants of brand/github/<base>-{dark,light}[-narrow].svg. */
export function picture(base, alt, { narrow = true, attrs = 'width="100%"', indent = '' } = {}) {
  const u = (m, n) => `${ART}${base}-${m}${n ? '-narrow' : ''}.svg`;
  return [
    `${indent}<picture>`,
    ...(narrow ? [
      `${indent}  <source media="(prefers-color-scheme: dark) and (max-width: 600px)" srcset="${u('dark', true)}">`,
      `${indent}  <source media="(max-width: 600px)" srcset="${u('light', true)}">`,
    ] : []),
    `${indent}  <source media="(prefers-color-scheme: dark)" srcset="${u('dark')}">`,
    `${indent}  <img alt="${alt}" src="${u('light')}" ${attrs}>`,
    `${indent}</picture>`,
  ].join('\n');
}

/** Link buttons (brand/github/buttons). */
export const LINKS = [
  ['website', 'https://routerhouse.xyz', 'Website: routerhouse.xyz'],
  ['app', 'https://app.routerhouse.xyz', 'Open the app'],
  ['docs', 'https://docs.routerhouse.xyz/', 'Docs'],
  ['api', 'https://docs.routerhouse.xyz/api-reference/', 'API reference'],
  ['status', 'https://status.routerhouse.xyz', 'Status'],
  ['demos', 'https://demo.routerhouse.xyz', 'Live demos'],
  ['x', 'https://x.com/RouterHouse', 'RouterHouse on X'],
  ['telegram', 'https://t.me/Router_House', 'Telegram channel'],
  ['bot', 'https://t.me/routerhousebot', 'Telegram bot'],
  ['discord', 'https://discord.gg/nN5ZBJpZVm', 'RouterHouse on Discord'],
  ['medium', 'https://medium.com/@routerhouse', 'RouterHouse on Medium'],
  ['facebook', 'https://www.facebook.com/routerhouseapp/', 'RouterHouse on Facebook'],
  ['github', 'https://github.com/routerhouse', 'RouterHouse on GitHub'],
  ['npm', 'https://www.npmjs.com/org/routerhouse', 'npm: soon, nothing is published yet'],
];
export function buttons(indent = '') {
  return [`${indent}<p align="center">`, ...LINKS.map(([id, href, alt]) =>
    `${indent}  <a href="${href}">${picture(`buttons/${id}`, alt, { narrow: false, attrs: 'height="40"' }).split('\n').map((x) => x.trim()).join('')}</a>`), `${indent}</p>`].join('\n');
}

/** How it works, chains and features (repo and organization READMEs). */
export function art() {
  return [
    picture('how-it-works', 'How RouterHouse works: 1 your app asks for a quote, 2 RouterHouse compares every venue on the chain ranked after fees, 3 you get one unsigned order simulated first, 4 your user signs in their own wallet.'),
    '',
    picture('chains', 'Live on six chains: Base, BNB Chain, Robinhood Chain, Kinetiq Elysium, Solana, Anubis.'),
    '',
    picture('features', 'What RouterHouse does today: every venue compared, ranked on what you receive after fees, price and token checks, your user signs, webhooks, free to integrate.'),
  ].join('\n');
}

/**
 * What is live and what is not, for the repo README and the organization profile (<!-- rh:live -->). Every "Live" row
 * was checked against api.routerhouse.xyz (GET /v1/chains, /openapi.json) on 2026-12-12. Move a row from "Soon" to
 * "Live" only when the API, the app or the service answers it.
 */
export const LIVE = [
  ['Live', 'Chains', 'Base, BNB Chain, Robinhood Chain, Kinetiq Elysium, Solana and Anubis (`GET /v1/chains`)'],
  ['Live', 'Venue comparison', 'Every quote lists the venues it compared, ranked on `netOutAmount`: what you receive after that route\'s network fee'],
  ['Live', 'Price and token checks', 'A fair-price check and token safety checks on every quote, before anyone signs'],
  ['Live', 'Unsigned orders', 'Simulated first; your user signs in their own wallet. `batch=true` returns approvals and the swap as one batch'],
  ['Live', 'Tokenised stock orders', 'Robinhood Chain, BNB Chain and Base, with a reference-price guard (`/v1/stocks`)'],
  ['Live', 'Exact output', '`amountOut` / `swapMode=ExactOut`: ask for the amount to receive (EVM chains)'],
  ['Live', 'Multi-recipient payouts', '`recipients` on `/v1/order`: up to 50 wallets paid from one swap (EVM chains)'],
  ['Live', 'Order stream', '`wss://api.routerhouse.xyz/v1/stream`: your own orders as they happen (API key)'],
  ['Live', 'Webhooks', 'Signed `order.filled`, `order.failed` and `order.expired` events, retries and a delivery log'],
  ['Live', 'Launchpad data API', '`/v1/launchpad/*`: a token\'s trades, candles and holders, with `coverage` per chain'],
  ['Live', 'Solana', 'DEEP (DeepSwap, DEEP Curve), Raydium and Meteora; the Solana integrator fee; sell all and get the account deposit back (`closeInputAccount`)'],
  ['Live', 'Live demos', 'Working swap apps on [demo.routerhouse.xyz](https://demo.routerhouse.xyz): your own wallet signs'],
  ['Live', 'Telegram bot', '[@routerhousebot](https://t.me/routerhousebot): quotes, chains and live status'],
  ['Live', 'Founding integrators', 'The first 25 apps: 30 days of router fees paid back as a rebate and a 20 % referral share for the first year (both booked from day one, paid when payouts open)'],
  ['Soon', 'Ethereum and Arbitrum', 'Swaps open after the RouterHouse router is switched on there'],
  ['Soon', 'Gasless Solana sells', 'Running in the RouterHouse Solana service today. An option for it on api.routerhouse.xyz comes next'],
  ['Soon', 'EVM integrator fee', 'Opens with the RouterHouse router v2 (the SDK answers `NOT_OPEN_YET` meanwhile)'],
  ['Soon', 'Cross-chain orders', 'Built, not open'],
  ['Soon', 'Signed limit orders and DCA', 'Built, not open'],
  ['Soon', 'x402 pay per call', 'Built, switched off'],
  ['Soon', 'RouterHouse Wallet', 'Not open yet'],
  ['Soon', 'npm packages', 'Nothing is published yet; use the hosted builds (`https://routerhouse.xyz/sdk/manifest.json`) or a clone'],
];
export function live() {
  return ['| | Feature | What |', '|---|---|---|', ...LIVE.map(([s, f, w]) => `| **${s}** | ${f} | ${w} |`)].join('\n');
}

/** One row per README. `npm` = the npm name (null: not an npm package), `tag` = npm dist-tag for the badge. */
export const PAGES = [
  { file: 'README.md', id: 'repo', npm: null, name: 'routerhouse-sdk', line: 'SDKs, CLI, widget and starters for the RouterHouse swap API', art: true },
  { file: 'packages/sdk/README.md', id: 'sdk', npm: '@routerhouse/sdk', line: 'TypeScript client for the RouterHouse swap API', skillInPackage: true },
  { file: 'packages/react/README.md', id: 'react', npm: '@routerhouse/react', line: 'React hooks for quotes and orders' },
  { file: 'packages/widget/README.md', id: 'widget', npm: '@routerhouse/widget', line: 'A swap box for any page: one script tag or React' },
  { file: 'packages/react-native/README.md', id: 'react-native', npm: '@routerhouse/react-native', line: 'The SDK plus a native swap sheet' },
  { file: 'packages/cli/README.md', id: 'cli', npm: 'routerhouse', line: 'Quotes, venues and unsigned orders from your terminal' },
  { file: 'packages/create-routerhouse/README.md', id: 'create-routerhouse', npm: 'create-routerhouse', line: 'Start a RouterHouse app in one command' },
  { file: 'packages/mcp/README.md', id: 'mcp', npm: '@routerhouse/mcp', line: 'Quotes and unsigned orders for AI agents' },
  { file: 'packages/stealth/README.md', id: 'stealth', npm: null, name: '@routerhouse/stealth', line: 'Experimental, switched off, not published: stealth addresses' },
  { file: 'clients/python/README.md', id: 'python', npm: null, line: 'Python client for the RouterHouse swap API' },
  { file: 'clients/go/README.md', id: 'go', npm: null, line: 'Go client for the RouterHouse swap API' },
];

const enc = encodeURIComponent;
const badge = (alt, img, href) => `<a href="${href}"><img alt="${alt}" src="${img}"></a>`;

export function head(p) {
  const name = p.name ?? p.npm ?? p.file.split('/')[1];
  const b = [];
  if (p.npm) {
    const tag = p.tag ? `/${p.tag}` : '';
    b.push(badge(p.tag ? `npm (${p.tag})` : 'npm', `https://img.shields.io/npm/v/${enc(p.npm)}${tag}?label=npm${p.tag ? `%20${p.tag}` : ''}&color=FD7716`, `https://www.npmjs.com/package/${p.npm}`));
  }
  b.push(badge('MIT license', 'https://img.shields.io/badge/license-MIT-0F0E0B', `${REPO}/blob/main/LICENSE`));
  // CI badge from the repo's current home; GitHub redirects it after the move to the routerhouse organization
  b.push(badge('CI', 'https://github.com/routerhouse/routerhouse-sdk/actions/workflows/ci.yml/badge.svg', `${REPO}/actions/workflows/ci.yml`));
  // a static badge: shields.io cannot reach the API from its servers (it showed "down" while the API answered 200)
  b.push(badge('Status page', 'https://img.shields.io/badge/status-status.routerhouse.xyz-0F0E0B', 'https://status.routerhouse.xyz'));
  return [
    '<!-- rh:head (shared: edit tools/readmes.mjs, then node tools/readmes.mjs) -->',
    '<a href="https://routerhouse.xyz">',
    picture(`banner/${p.id}`, `RouterHouse by Gully Core: ${name}. ${p.line}.`, { indent: '  ' }),
    '</a>',
    '',
    buttons(),
    '<p align="center">',
    ...b.map((x) => `  ${x}`),
    '</p>',
    '<!-- /rh:head -->',
  ].join('\n');
}

export function foot(p) {
  const skill = p.skillInPackage
    ? '- Agent skill: `npx skills add docs.routerhouse.xyz`. It also ships inside this package (`skills/routerhouse/SKILL.md`), so `npx skills sync` links it from `node_modules`.'
    : '- Agent skill: `npx skills add docs.routerhouse.xyz` (the same file is in the repo: [`skills/routerhouse`](' + REPO + '/tree/main/skills/routerhouse)).';
  return [
    '<!-- rh:foot (shared: edit tools/readmes.mjs, then node tools/readmes.mjs) -->',
    '## For AI agents',
    '',
    '- Build **unsigned** orders only. The user\'s own wallet signs and sends. RouterHouse never signs, and nothing here holds a key.',
    '- Never ask for, store or print a private key, seed phrase or wallet password.',
    '- Before the user signs, show the minimum out, the router fee, the fair-price verdict and the safety checks. Never',
    '  claim a route gives the top price: say it is the route RouterHouse chose from the venues it compared.',
    '- A feature that is not open yet answers `NOT_OPEN_YET`. Report it; do not work around it.',
    skill,
    `- Rules for agents in this repo: [AGENTS.md](${REPO}/blob/main/AGENTS.md). Plain-text docs for models: https://docs.routerhouse.xyz/llms.txt`,
    '- MCP server, hosted (nothing to install): `https://mcp.routerhouse.xyz/mcp` (Streamable HTTP). Tools: `chains`, `venues`, `quote`, `explain_route`, `build_order` (unsigned orders only), `order_status`, `parse_order`. It never signs and never sends.',
    '- MCP server on your own computer (stdio): `npx routerhouse mcp` ([`@routerhouse/mcp`](https://www.npmjs.com/package/@routerhouse/mcp)). npm: soon. Until then, from a clone: `npm ci && npm run build && node packages/cli/dist/cli.js mcp`.',
    '',
    '## Support and security',
    '',
    `Questions: [Discord](https://discord.gg/nN5ZBJpZVm), the [Telegram channel](https://t.me/Router_House) or a [GitHub issue](${REPO}/issues). Security problems:`,
    'write to team@gullylabs.xyz, not a public issue. Service health: https://status.routerhouse.xyz. Live demos: https://demo.routerhouse.xyz.',
    '',
    'MIT. RouterHouse by Gully Core.',
    '<!-- /rh:foot -->',
  ].join('\n');
}

const block = (s, tag, body) => {
  const re = new RegExp(`<!-- rh:${tag}[^>]*-->[\\s\\S]*?<!-- /rh:${tag} -->`);
  if (!re.test(s)) throw new Error(`no <!-- rh:${tag} --> block`);
  return s.replace(re, () => body);
};

export function render(p, s) {
  let out = block(block(s.replace(/\r\n/g, '\n'), 'head', head(p)), 'foot', foot(p));
  if (p.art) out = block(out, 'art', ['<!-- rh:art (shared: tools/readmes.mjs) -->', art(), '<!-- /rh:art -->'].join('\n'));
  if (p.art) out = block(out, 'live', ['<!-- rh:live (shared: tools/readmes.mjs) -->', '## Live today and soon', '', live(), '<!-- /rh:live -->'].join('\n'));
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let drift = 0;
  for (const p of PAGES) {
    const f = new URL(p.file, ROOT);
    const cur = readFileSync(f, 'utf8');
    const next = render(p, cur);
    if (cur.replace(/\r\n/g, '\n') === next) continue;
    if (process.argv.includes('--check')) { console.error(`${p.file}: shared parts differ (node tools/readmes.mjs)`); drift++; } else writeFileSync(f, next);
  }
  if (drift) process.exit(1);
}

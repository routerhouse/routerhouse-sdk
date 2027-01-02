// Size budgets per package (npx size-limit, after npm run build). Sizes are minified + gzip, measured by
// esbuild as a user's bundler would see them. `import` entries check tree-shaking: a site that imports one function
// must not pay for the rest. Peer dependencies (react) are left out of the measure. Raise a budget only on purpose.
module.exports = [
  { name: '@routerhouse/sdk (everything)', path: 'packages/sdk/dist/index.js', import: '*', limit: '14.5 kB', gzip: true },
  { name: '@routerhouse/sdk: RouterHouse client only', path: 'packages/sdk/dist/index.js', import: '{ RouterHouse }', limit: '6 kB', gzip: true },
  { name: '@routerhouse/sdk: verifyWebhook only (tree-shaking)', path: 'packages/sdk/dist/index.js', import: '{ verifyWebhook }', limit: '1 kB', gzip: true },
  { name: '@routerhouse/sdk: executeOrder + eip1193Sender', path: 'packages/sdk/dist/index.js', import: '{ RouterHouse, executeOrder, eip1193Sender }', limit: '8.5 kB', gzip: true },
  { name: '@routerhouse/sdk/viem', path: 'packages/sdk/dist/viem.js', import: '{ executeOrderWithViem }', limit: '4.5 kB', gzip: true },
  { name: '@routerhouse/sdk/ethers', path: 'packages/sdk/dist/ethers.js', import: '{ executeOrderWithEthers }', limit: '4.5 kB', gzip: true },
  // @routerhouse/sdk/extra (2026-12-20): reads kept out of the core bundle (new tokens, token sources, launchpad check/request, bridge). Budget = measured size.
  { name: '@routerhouse/sdk/extra', path: 'packages/sdk/dist/extra.js', import: '*', limit: '549 B', gzip: true },
  // @routerhouse/sdk/quote-stream (2026-12-25): the quote stream (Server-Sent Events), its own entry so the core bundle does not grow. Measured 2.24 kB with the query builder and the error classes it shares.
  { name: '@routerhouse/sdk/quote-stream', path: 'packages/sdk/dist/quote-stream.js', import: '{ quoteStream }', limit: '2.5 kB', gzip: true },
  { name: '@routerhouse/sdk/solana', path: 'packages/sdk/dist/solana.js', import: '{ executeSolanaOrder }', limit: '2.5 kB', gzip: true },
  // 7 kB on purpose (2026-12-12): the hooks bundle the client, which gained the four launchpad data methods (6.55 kB).
  { name: '@routerhouse/react', path: 'packages/react/dist/index.js', import: '*', ignore: ['react', 'react/jsx-runtime'], limit: '7 kB', gzip: true },
  // 24 kB on purpose (owner-approved 2026-12-11): the official wallet marks for phone wallets are inlined (percent-encoded
  // data URLs, byte-identical when decoded), so no request goes to another host. It was 21 kB before the phone wallets.
  { name: '@routerhouse/widget <routerhouse-swap> script', path: 'packages/widget/dist/routerhouse-widget.js', limit: '24 kB', gzip: true },
  // 2027-01-01: loaded only when a box is on Solana (order check, wallets, review); a page on other chains never downloads it. First budget of this file, measured 20.4 kB.
  { name: '@routerhouse/widget Solana part (lazy)', path: 'packages/widget/dist/routerhouse-widget-solana.js', limit: '20.5 kB', gzip: true },
  { name: '@routerhouse/widget wallet marks (lazy)', path: 'packages/widget/dist/routerhouse-widget-marks.js', limit: '3.5 kB', gzip: true },
  { name: '@routerhouse/widget kit script', path: 'packages/widget/dist/routerhouse-kit.js', limit: '16 kB', gzip: true },
  // Token box (2026-12-14): the script holds the swap box too; the chart chunks (Lightweight Charts, KLineChart, both Apache-2.0) are lazy and kept out of this measure (they have their own budgets in test/token-browser.test.mjs).
  { name: '@routerhouse/widget <routerhouse-token> script', path: 'packages/widget/dist/token/routerhouse-token.js', limit: '34 kB', gzip: true, modifyEsbuildConfig: (c) => ({ ...c, external: [...(c.external || []), './chunk-*.js', './routerhouse-token-solana.js'] }) },
];

// The SDK against the OpenAPI spec it ships with (openapi/openapi.json; tools/live-check.mjs compares that file with
// the live API). Fails when the spec gains a path, a parameter or a response field the SDK does not know, or loses one
// the SDK still sends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const spec = JSON.parse(readFileSync(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));
const types = readFileSync(new URL('../packages/sdk/src/types.ts', import.meta.url), 'utf8');
// The client surface: the RouterHouse class (client.ts) and what is kept out of the core bundle (@routerhouse/sdk/extra, @routerhouse/sdk/quote-stream, @routerhouse/sdk/solana).
const client = readFileSync(new URL('../packages/sdk/src/client.ts', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../packages/sdk/src/extra.ts', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../packages/sdk/src/quote-stream.ts', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../packages/sdk/src/solana.ts', import.meta.url), 'utf8');
const errors = readFileSync(new URL('../packages/sdk/src/errors.ts', import.meta.url), 'utf8');
const xchainTs = readFileSync(new URL('../packages/sdk/src/xchain.ts', import.meta.url), 'utf8');

/** The field names of `export interface Name ... { }` in types.ts (top level only). */
function fields(name) {
  const m = types.match(new RegExp(`export interface ${name}(?: extends [^{]+)? \\{([\\s\\S]*?)\\n\\}`));
  assert.ok(m, `types.ts has no interface ${name}`);
  const out = new Set();
  let depth = 0;
  for (const line of m[1].split('\n')) {
    const k = depth === 0 ? line.match(/^\s{2}([A-Za-z]\w*)\??:/) : null;
    if (k) out.add(k[1]);
    depth += (line.match(/[{(]/g) ?? []).length - (line.match(/[})]/g) ?? []).length;
  }
  return out;
}
const props = (schema) => new Set(Object.keys((schema.allOf ? schema.allOf.at(-1) : schema).properties ?? {}));

const MAP = { TokenFacts: 'TokenFacts', Price: 'Price', Portfolio: 'Portfolio', TokenChecks: 'TokenChecks', PriceAlert: 'PriceAlert', PriceAlertInput: 'PriceAlertInput', WebhookEndpoint: 'WebhookEndpoint', WebhookDelivery: 'WebhookDelivery', WebhookEvent: 'WebhookEvent', OrderState: 'OrderState', Quote: 'Quote', Order: 'Order', Chain: 'Chain', Venue: 'Venue', VenueList: 'VenueList', Status: 'TxStatus', Transaction: 'Transaction', Approval: 'ApprovalStep', VenueQuote: 'VenueQuote', FairPrice: 'FairPrice', ReferenceSide: 'ReferenceSide', ReferenceSource: 'ReferenceSource', MarketClosed: 'MarketClosed', Safety: 'Safety', WrapperFacts: 'WrapperFacts', StockList: 'StockList', StockQuote: 'StockQuote', ExactOut: 'ExactOut', FundsIssue: 'FundsIssue', SolanaVenueRow: 'SolanaVenueRow', TokenSearch: 'TokenSearchResult', SolanaTokenFacts: 'SolanaTokenFacts', LaunchpadCoverage: 'LaunchpadCoverage', LaunchpadToken: 'LaunchpadToken', LaunchpadTrades: 'LaunchpadTrades', LaunchpadCandles: 'LaunchpadCandles', LaunchpadCheck: 'LaunchpadCheck', LaunchpadRequestBody: 'LaunchpadRequestBody', LaunchpadRequestReceipt: 'LaunchpadRequestReceipt', LaunchpadCoverageState: 'LaunchpadCoverageState' };

// Cross-chain (not open yet: the spec names its schemas, no paths): typed in xchain.ts. Every field the API names
// must be there, so the day the paths open the SDK already reads them.
const XCHAIN_MAP = { XchainQuote: ['XchainQuote'], XchainOrder: ['XchainOrder'], XchainStatus: ['XchainStatus'], XchainOrderRequest: ['XchainOrderParams', 'XchainQuoteParams'] };
function xfields(name) {
  const m = xchainTs.match(new RegExp(`export interface ${name}(?: extends [^{]+)? \\{([\\s\\S]*?)\\n\\}`));
  assert.ok(m, `xchain.ts has no interface ${name}`);
  const out = new Set();
  let depth = 0;
  for (const line of m[1].split('\n')) {
    if (depth === 0) for (const k of line.matchAll(/(?:^\s{2}|;\s*)([A-Za-z]\w*)\??:/g)) out.add(k[1]);
    depth += (line.match(/[{(]/g) ?? []).length - (line.match(/[})]/g) ?? []).length;
  }
  return out;
}

test('cross-chain schemas of the spec are typed in xchain.ts', () => {
  for (const [schema, ifaces] of Object.entries(XCHAIN_MAP)) {
    const s = spec.components.schemas[schema];
    if (!s) continue;
    const have = new Set(ifaces.flatMap((i) => [...xfields(i)]));
    for (const p of props(s)) assert.ok(have.has(p), `${schema}.${p} is in the spec but not in xchain.ts ${ifaces.join('/')}`);
  }
});

test('every response field in the spec is typed in the SDK', () => {
  for (const [schema, iface] of Object.entries(MAP)) {
    const s0 = spec.components.schemas[schema];
    const s = Array.isArray(s0?.type) ? { properties: s0.properties } : s0;
    assert.ok(s, `spec has no schema ${schema}`);
    const have = new Set([...fields(iface), ...(iface === 'Order' ? fields('Quote') : [])]);
    for (const p of props(s)) assert.ok(have.has(p), `${schema}.${p} is in the spec but not in types.ts ${iface}`);
  }
});

// Every operation (path + method) of the spec -> the code in client.ts that calls it. A new path or method in the
// spec fails here until the SDK has a client method for it.
const OPS = {
  getChains: 'chains(', getSolanaHeight: 'solanaHeight(', getVenues: 'venues(', getQuote: '/v1/quote?', getQuoteStream: 'quoteStream(', getOrder: '/v1/order?', getStocks: 'stocks(', getStockQuote: 'stockQuote(', getStockPerpImplied: 'stockPerpImplied(',
  getTokenFacts: 'tokenFacts(', getPublicFigure: 'publicFigure(', getStatus: 'status(', getPrices: 'prices(', getPortfolio: 'portfolio(',
  getTokenChecks: 'tokenChecks(', listAlerts: "this.get('/v1/alerts', signal)", createAlert: "this.get('/v1/alerts', signal, 'POST'",
  getAlert: "get: (id: string, signal?: AbortSignal): Promise<PriceAlert", updateAlert: "/v1/alerts/${encodeURIComponent(id)}`, signal, 'PATCH'",
  deleteAlert: "/v1/alerts/${encodeURIComponent(id)}`, signal, 'DELETE'", listFollows: "this.get('/v1/follows', signal)", followWallet: "this.get('/v1/follows', signal, 'POST'",
  unfollowWallet: "/v1/follows/${encodeURIComponent(id)}`, signal, 'DELETE'", getWalletSwaps: 'walletSwaps(', getLeaderboard: 'leaderboard(', getTrackedOrder: 'orderState(',
  listWebhooks: "'/v1/webhooks'", createWebhook: "'/v1/webhooks'", getWebhook: 'update:', updateWebhook: 'update:', deleteWebhook: 'update:',
  rotateWebhookSecret: 'rotate-secret', testWebhook: '/test`', listWebhookDeliveries: '/deliveries$', listAllWebhookDeliveries: '/v1/webhooks/deliveries$',
  resendWebhookDelivery: '/resend`',
  getDeepMarkets: 'deepMarkets(', getSolanaTokenMark: 'solanaTokenMark(', searchDocs: 'searchDocs(',
  searchTokens: 'searchTokens(', getSolanaTokenFacts: 'solanaTokenFacts(', orderStream: 'orderStream(',
  getLaunchpadCoverage: 'launchpadCoverage(', getLaunchpadToken: 'launchpadToken(', getLaunchpadTrades: 'launchpadTrades(', getLaunchpadCandles: 'launchpadCandles(',
  tokenSources: 'tokenSources(', newTokens: 'newTokens(', checkLaunchpad: 'checkLaunchpad(', requestLaunchpad: "'/v1/launchpad/requests', signal, 'POST'",
  getBridge: 'bridge(', getBridgeQuote: 'bridgeQuote(', getBridgeOrder: 'bridgeOrder(', getBridgeOrderStatus: 'bridgeOrderStatus(',
};

// Built but NOT OPEN YET: paths the SDK calls that the live spec does not list (yet). Each must still be ABSENT from the
// spec: when the API opens one, this test fails so the feature moves out of "not open yet" (README, types, errors).
const NOT_OPEN_PATHS = ['/v1/xchain/pairs', '/v1/xchain/quote', '/v1/xchain/order', '/v1/xchain/orders/', '/v1/orders/limit', '/v1/orders/dca', '/v1/orders/typed-data'];
const NOT_OPEN_PARAMS = [];
const signedOrders = readFileSync(new URL('../packages/sdk/src/signedOrders.ts', import.meta.url), 'utf8');

test('every operation in the spec has a client method', () => {
  const ops = [];
  for (const [path, o] of Object.entries(spec.paths)) for (const [m, op] of Object.entries(o)) if (m !== 'parameters') ops.push([op.operationId, `${m.toUpperCase()} ${path}`]);
  assert.ok(ops.length >= 30, 'the scan found the operations');
  for (const [id, where] of ops) {
    assert.ok(OPS[id], `${where} (${id}) is in the spec but has no client method: add one and map it in OPS`);
    assert.ok(client.includes(OPS[id]), `client.ts lacks ${OPS[id]} for ${id}`);
  }
  for (const id of Object.keys(OPS)) assert.ok(ops.some(([o]) => o === id), `${id} left the spec: drop it from OPS and the client`);
});

test('the client calls no path the spec lacks, except the features that are not open yet', () => {
  const tmpl = (p) => p.replace(/\{[^}]+\}/g, '');
  const known = Object.keys(spec.paths).map(tmpl);
  const called = [...`${client}\n${signedOrders}`.matchAll(/['\`](\/v1\/[a-z0-9/-]*)/g)].map((m) => m[1]);
  for (const c of new Set(called)) {
    if (NOT_OPEN_PATHS.some((n) => c.startsWith(n))) continue;
    assert.ok(known.some((k) => k === c || k.startsWith(c) || c.startsWith(k.replace(/\/$/, '') + '/') || c === k.replace(/\/$/, '')), `client calls ${c}, which the spec does not list (and it is not in NOT_OPEN_PATHS)`);
  }
  for (const n of NOT_OPEN_PATHS) assert.ok(!known.some((k) => k.startsWith(n)), `${n} is in the live spec now: the feature opened, move it out of NOT_OPEN_PATHS and "Not open yet"`);
  const params = new Set(Object.values(spec.paths).flatMap((o) => Object.values(o).flatMap((x) => x.parameters ?? []).map((x) => x.name)));
  for (const n of NOT_OPEN_PARAMS) assert.ok(!params.has(n), `?${n} is in the live spec now: it opened, move it out of NOT_OPEN_PARAMS and "Not open yet"`);
  assert.ok(errors.includes("'NOT_OPEN_YET'") && signedOrders.includes("rethrowNotOpenYet('signedOrders'") && client.includes("rethrowNotOpenYet('crossChain'") && client.includes("rethrowNotOpenYet('evmIntegratorFee'"), 'every not-open feature maps to NOT_OPEN_YET');
});

/** the parameter names a piece of the client sends: q.set('name', …) and put(q, values, 'name', 'name') */
const sentIn = (src) => [...[...src.matchAll(/q\.set\('(\w+)'/g)].map((m) => m[1]), ...[...src.matchAll(/^\s*put\(q, (.*?)\);/gm)].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]))];

test('every query parameter of every operation is sent by the SDK', () => {
  const sentAll = new Set(sentIn(`${client}\n${signedOrders}`).concat([...client.matchAll(/[?&](\w+)=\$\{/g)].map((m) => m[1])));
  for (const [path, o] of Object.entries(spec.paths)) for (const [m, op] of Object.entries(o)) {
    if (m === 'parameters') continue;
    for (const par of [...(o.parameters ?? []), ...(op.parameters ?? [])]) {
      // ?endpointId on /v1/webhooks/deliveries: the SDK asks the same list as /v1/webhooks/{id}/deliveries.
      if (par.in === 'query' && !(path === '/v1/webhooks/deliveries' && par.name === 'endpointId')) assert.ok(sentAll.has(par.name), `${m.toUpperCase()} ${path} ?${par.name} is not sent by the SDK`);
    }
  }
});

test('every component schema of the spec is typed (or listed here with the reason it is not)', () => {
  const NOT_TYPED = { Error: 'RouterHouseError carries it', PaymentRequired: 'x402: surfaced as RouterHouseError PAYMENT', ChainList: 'wrapper { chains: Chain[] }, read by chains()', WebhookEndpointWithSecret: 'interface extends WebhookEndpoint (checked via WebhookEndpoint)' };
  const checked = new Set([...Object.keys(MAP), ...Object.keys(XCHAIN_MAP), 'SolanaQuote', 'SolanaOrder']);
  for (const name of Object.keys(spec.components.schemas)) assert.ok(checked.has(name) || NOT_TYPED[name], `schema ${name} is in the spec but the SDK does not type it`);
  for (const name of ['SolanaQuote', 'SolanaOrder']) {
    const have = new Set([...fields(name), ...(name === 'SolanaOrder' ? fields('SolanaQuote') : [])]);
    for (const f of props(spec.components.schemas[name])) assert.ok(have.has(f), `${name}.${f} is in the spec but not in types.ts`);
  }
});

test('LIVE=1: this spec file is the live API spec', { skip: !process.env.LIVE }, async () => {
  const live = await (await fetch((process.env.ROUTERHOUSE_BASE_URL || 'https://api.routerhouse.xyz') + '/openapi.json', { signal: AbortSignal.timeout(20000) })).json();
  assert.deepEqual(Object.keys(live.paths).sort(), Object.keys(spec.paths).sort(), 'live paths differ: refresh openapi/openapi.json');
  assert.equal(JSON.stringify(live), JSON.stringify(spec), 'openapi/openapi.json differs from the live spec: refresh it');
});

test('every query parameter in the spec is sent by the SDK', () => {
  // Solana parameters (solanaQuery) are checked against the API's own spec in gully-ops l3/routerhouse-api; this copy
  // of the spec predates the webhooks release and is refreshed together with the webhook client methods.
  const solanaBody = client.slice(client.indexOf('function solanaQuery'), client.indexOf('const isSolana'));
  const solanaOnly = new Set(sentIn(solanaBody));
  const sent = sentIn(client.replace(solanaBody, ''));
  // also the parameters written into the path itself (`&ref=${…}`: the referral rides on the order only), as the test above reads them
  const all = new Set([...sent, ...solanaOnly, ...[...client.matchAll(/[?&](\w+)=\$\{/g)].map((m) => m[1])]);
  assert.ok(['inputMint', 'outputMint', 'dexes', 'feeAccount'].every((x) => solanaOnly.has(x)), 'solanaQuery sends the Solana parameters');
  for (const p of ['/v1/quote', '/v1/order', '/v1/stocks/quote']) {
    for (const par of spec.paths[p].get.parameters) assert.ok(all.has(par.name), `${p} ?${par.name} is not sent by the SDK`);
  }
  const webhookParams = Object.entries(spec.paths).filter(([k]) => k.startsWith('/v1/webhooks')).flatMap(([, o]) => Object.values(o).flatMap((x) => x.parameters ?? []));
  const readParams = ['/v1/prices', '/v1/portfolio/{address}', '/v1/wallets/{address}/swaps', '/v1/leaderboard'].flatMap((p) => spec.paths[p].get.parameters ?? []);
  for (const par of readParams.filter((x) => x.in === 'query')) assert.ok(all.has(par.name), `?${par.name} is not sent by the SDK`);
  const docsParams = [...spec.paths['/v1/docs/search'].get.parameters, ...spec.paths['/v1/tokens/search'].get.parameters, ...Object.entries(spec.paths).filter(([k]) => k.startsWith('/v1/launchpad/')).flatMap(([, o]) => Object.values(o).flatMap((x) => x.parameters ?? [])), ...Object.entries(spec.paths).filter(([k]) => k.startsWith('/v1/bridge') || k === '/v1/tokens/new').flatMap(([, o]) => o.get.parameters ?? [])];
  for (const s of sent) assert.ok([...webhookParams, ...readParams, ...docsParams, ...spec.paths['/v1/order'].get.parameters, ...spec.paths['/v1/stocks/quote'].get.parameters, ...spec.paths['/v1/status/{tx}'].get.parameters].some((x) => x.name === s), `client.ts sends ?${s}, which the spec does not list`);
});

test('the API key header matches the spec', () => {
  assert.equal(spec.components.securitySchemes.apiKey.name.toLowerCase(), 'x-api-key');
  assert.ok(client.includes("'x-api-key'"));
});

test('error codes the spec names are typed', () => {
  const named = new Set(spec.components.schemas.Error.properties.error.properties.code.examples ?? []);
  // codes the spec names in response descriptions (e.g. "422 FAIR_PRICE_REFUSED")
  for (const path of Object.values(spec.paths)) for (const op of Object.values(path)) for (const r of Object.values(op.responses ?? {})) for (const m of String(r.description ?? '').matchAll(/\b([A-Z][A-Z_]{4,})\b/g)) named.add(m[1]);
  assert.ok(named.has('FAIR_PRICE_REFUSED'), 'the scan found the codes');
  for (const c of named) if (!['CORS'].includes(c)) assert.ok(errors.includes(`'${c}'`), `error code ${c} (named by the spec) is not in RouterHouseErrorCode`);
});

test('every error code the spec names has an error class (ERROR_CLASSES), in TypeScript, Python and Go', async () => {
  const named = new Set(spec.components.schemas.Error.properties.error.properties.code.examples ?? []);
  for (const path of Object.values(spec.paths)) for (const op of Object.values(path)) for (const r of Object.values(op.responses ?? {})) for (const m of String(r.description ?? '').matchAll(/\b([A-Z][A-Z_]{4,})\b/g)) named.add(m[1]);
  const { ERROR_CLASSES } = await import('../packages/sdk/dist/index.js');
  const py = readFileSync(new URL('../clients/python/routerhouse/_errors.py', import.meta.url), 'utf8');
  const go = readFileSync(new URL('../clients/go/errors.go', import.meta.url), 'utf8');
  for (const c of named) {
    if (['CORS'].includes(c)) continue;
    assert.ok(ERROR_CLASSES[c], `error code ${c} (named by the spec) has no class in ERROR_CLASSES`);
    assert.ok(py.includes(`"${c}"`), `error code ${c} has no class in clients/python/routerhouse/_errors.py`);
    assert.ok(go.includes(`"${c}"`), `error code ${c} has no kind in clients/go/errors.go`);
  }
});

// Writes API collections from openapi/openapi.json (kept equal to the live spec by tools/live-check.mjs):
//   collections/postman/RouterHouse.postman_collection.json   Postman v2.1 (also imports into Insomnia, Hoppscotch, Bruno)
//   collections/bruno/                                        a Bruno collection folder (open it in Bruno)
//   node tools/gen-collections.mjs            write
//   node tools/gen-collections.mjs --check    exit 1 when the files differ from the spec (also a test)
// Required parameters carry a working example (a small Base quote); optional ones are listed switched off.
import { readFileSync, rmSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bru, checkSpec, line, writeInside } from './api-safe.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPEC = JSON.parse(readFileSync(join(root, 'openapi/openapi.json'), 'utf8'));
const OUT = join(root, 'collections');

/** Example values by parameter name. {{name}} is a collection variable the user fills in. */
const EXAMPLE = {
  chainId: '8453', inputToken: '0x0000000000000000000000000000000000000000', outputToken: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  amount: '1000000000000000', taker: '{{taker}}', tx: '{{tx}}', orderId: '{{orderId}}', id: '{{webhookId}}', deliveryId: '{{deliveryId}}',
  figure: 'improvement', token: '{{stockToken}}', slippageBps: 'auto', days: '7', limit: '20', side: 'buy', amountUsd: '100', batch: 'true', private: '1',
};
const VARS = [
  ['baseUrl', 'https://api.routerhouse.xyz'], ['apiKey', ''], ['taker', '0x0000000000000000000000000000000000000001'], ['tx', ''], ['orderId', ''],
  ['webhookId', ''], ['deliveryId', ''], ['stockToken', ''],
];
const TAGS = { chains: 'Chains and venues', swap: 'Quote and order', stocks: 'Stocks (quotes)', public: 'Public figures', status: 'Status', webhooks: 'Webhooks (needs a key)' };
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
/** An example goes into a URL: one the API sends is used only when it needs no escaping. */
const plain = (v) => (/^[\w.:,-]*$/.test(String(v)) ? String(v) : '');
const ex = (p) => own(EXAMPLE, p.name) ?? (p.schema?.default !== undefined ? plain(p.schema.default) : p.schema?.enum ? plain(p.schema.enum[0]) : '');

export function operations(spec = SPEC) {
  checkSpec(spec);
  const ops = [];
  for (const [path, item] of Object.entries(spec.paths)) for (const [method, op] of Object.entries(item)) {
    if (!op || typeof op !== 'object' || !op.operationId) continue;
    const params = op.parameters ?? [];
    const body = op.requestBody?.content?.['application/json']?.schema;
    ops.push({
      id: op.operationId, method: method.toUpperCase(), path, tag: (op.tags ?? ['other'])[0], name: line(op.summary ?? op.operationId), description: op.description ?? '',
      auth: Array.isArray(op.security) && op.security.length > 0,
      pathParams: params.filter((p) => p.in === 'path').map((p) => ({ name: p.name, value: ex(p) })),
      query: params.filter((p) => p.in === 'query').map((p) => ({ name: p.name, value: ex(p), required: !!p.required, description: line(p.description).replace(/\s+/g, ' ') })),
      body: body ? bodyExample(body) : null,
    });
  }
  return ops;
}
function bodyExample(s) {
  const o = {};
  for (const [k, v] of Object.entries(s.properties ?? {})) {
    if (!(s.required ?? []).includes(k) && k !== 'events') continue;
    o[k] = v.format === 'uri' ? 'https://example.com/routerhouse-webhook' : v.type === 'array' ? (v.items?.enum ?? []) : v.type === 'boolean' ? true : v.enum ? v.enum[0] : '';
  }
  return o;
}

export function postman(spec = SPEC) {
  const folders = {};
  for (const o of operations(spec)) {
    (folders[o.tag] ??= []).push({
      name: o.name,
      request: {
        method: o.method,
        description: o.description,
        header: [{ key: 'Accept', value: 'application/json' }, ...(o.body ? [{ key: 'Content-Type', value: 'application/json' }] : [])],
        ...(o.auth ? { auth: { type: 'apikey', apikey: [{ key: 'key', value: 'X-API-Key', type: 'string' }, { key: 'value', value: '{{apiKey}}', type: 'string' }, { key: 'in', value: 'header', type: 'string' }] } } : { auth: { type: 'noauth' } }),
        url: {
          raw: `{{baseUrl}}${o.path.replace(/\{(\w+)\}/g, ':$1')}${o.query.some((q) => q.required) ? '?' + o.query.filter((q) => q.required).map((q) => `${q.name}=${q.value}`).join('&') : ''}`,
          host: ['{{baseUrl}}'],
          path: o.path.split('/').filter(Boolean).map((s) => s.replace(/^\{(\w+)\}$/, ':$1')),
          ...(o.query.length ? { query: o.query.map((q) => ({ key: q.name, value: q.value, description: q.description, ...(q.required ? {} : { disabled: true }) })) } : {}),
          ...(o.pathParams.length ? { variable: o.pathParams.map((p) => ({ key: p.name, value: p.value })) } : {}),
        },
        ...(o.body ? { body: { mode: 'raw', raw: JSON.stringify(o.body, null, 2), options: { raw: { language: 'json' } } } } : {}),
      },
    });
  }
  return {
    info: {
      name: 'RouterHouse API',
      description: `${spec.info.description ?? spec.info.title}\n\nGenerated from ${spec.servers[0].url}/openapi.json (spec ${spec.info.version}). No key is needed for quotes and orders (keyless limit applies); set the apiKey variable to a Railhaus key for more and for webhooks. Orders are unsigned: the taker's own wallet signs.`,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: VARS.map(([key, value]) => ({ key, value })),
    item: Object.entries(folders).map(([tag, item]) => ({ name: own(TAGS, tag) ?? tag, item })),
  };
}

export function bruno(spec = SPEC) {
  const files = {
    'bruno.json': JSON.stringify({ version: '1', name: 'RouterHouse API', type: 'collection', ignore: ['node_modules', '.git'] }, null, 2) + '\n',
    'environments/RouterHouse.bru': `vars {\n${VARS.map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n}\n`,
    'README.md': `# RouterHouse API (Bruno)\n\nOpen this folder in Bruno (Open Collection) and pick the "RouterHouse" environment. Generated from the live OpenAPI spec by \`tools/gen-collections.mjs\`; do not edit by hand.\n\nQuotes and orders need no key. Set \`apiKey\` (a Railhaus key) for higher limits and for webhooks. Orders are unsigned: the taker's own wallet signs.\n`,
  };
  const seq = {};
  for (const o of operations(spec)) {
    const dir = (own(TAGS, o.tag) ?? o.tag).replace(/[^A-Za-z0-9 ()-]/g, '');
    const n = (seq[dir] = (seq[dir] ?? 0) + 1);
    const url = `{{baseUrl}}${o.path.replace(/\{(\w+)\}/g, ':$1')}${o.query.some((q) => q.required) ? '?' + o.query.filter((q) => q.required).map((q) => `${q.name}=${q.value}`).join('&') : ''}`;
    let t = `meta {\n  name: ${bru(o.name)}\n  type: http\n  seq: ${n}\n}\n\n${o.method.toLowerCase()} {\n  url: ${url}\n  body: ${o.body ? 'json' : 'none'}\n  auth: ${o.auth ? 'apikey' : 'none'}\n}\n`;
    if (o.query.length) t += `\nparams:query {\n${o.query.map((q) => `  ${q.required ? '' : '~'}${q.name}: ${q.value}`).join('\n')}\n}\n`;
    if (o.pathParams.length) t += `\nparams:path {\n${o.pathParams.map((p) => `  ${p.name}: ${p.value}`).join('\n')}\n}\n`;
    t += `\nheaders {\n  Accept: application/json\n}\n`;
    if (o.auth) t += `\nauth:apikey {\n  key: X-API-Key\n  value: {{apiKey}}\n  placement: header\n}\n`;
    if (o.body) t += `\nbody:json {\n${JSON.stringify(o.body, null, 2).split('\n').map((l) => '  ' + l).join('\n')}\n}\n`;
    files[`${dir}/${o.id}.bru`] = t;
  }
  return files;
}

export function expected() {
  const files = { 'postman/RouterHouse.postman_collection.json': JSON.stringify(postman(), null, 2) + '\n' };
  for (const [k, v] of Object.entries(bruno())) files['bruno/' + k] = v;
  return files;
}
export function actual() {
  const files = {};
  const walk = (d) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else files[relative(OUT, p).replace(/\\/g, '/')] = readFileSync(p, 'utf8').replace(/\r\n/g, '\n'); } };
  if (existsSync(OUT)) walk(OUT);
  return files;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const want = expected();
  if (process.argv.includes('--check')) {
    const have = actual();
    const diff = [...new Set([...Object.keys(want), ...Object.keys(have)])].filter((k) => want[k] !== have[k]);
    if (diff.length) { console.error(`collections differ from the spec: ${diff.join(', ')} (run node tools/gen-collections.mjs)`); process.exit(1); }
    console.log(`collections match the spec (${Object.keys(want).length} files)`);
  } else {
    rmSync(OUT, { recursive: true, force: true });
    for (const [k, v] of Object.entries(want)) writeInside(OUT, k, v);
    console.log(`wrote ${Object.keys(want).length} collection files`);
  }
}
